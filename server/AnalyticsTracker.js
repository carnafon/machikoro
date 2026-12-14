import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GAMES_REGISTRY } from '../shared/gamesRegistry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'analytics.json');

const BOT_UA_RE = /(bot|crawler|spider|slurp|headless|curl|wget|pingdom|uptimerobot|render-health|go-http-client|python-requests)/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getDayKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function getHourKey(date = new Date()) {
  return `${getDayKey(date)} ${pad2(date.getUTCHours())}:00`;
}

function detectDeviceAndOS(ua = '') {
  const s = String(ua || '');
  let device = 'desktop';
  if (/(ipad|tablet|playbook|silk)|(android(?!.*mobile))/i.test(s)) {
    device = 'tablet';
  } else if (/(mobi|iphone|ipod|android|blackberry|iemobile|opera mini)/i.test(s)) {
    device = 'mobile';
  }

  let os = 'Otro';
  if (/android/i.test(s)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(s)) os = 'iOS';
  else if (/windows/i.test(s)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(s)) os = 'macOS';
  else if (/linux/i.test(s)) os = 'Linux';

  return { device, os };
}

function normalizeReferrer(refererHeader, queryRoom) {
  if (queryRoom) return 'Invitación (?room=)';
  if (!refererHeader) return 'Directo';
  try {
    const u = new URL(refererHeader);
    const host = (u.hostname || '').replace(/^www\./, '').toLowerCase();
    if (!host || host.includes('tabletop-ander-games') || host === 'localhost' || host === '127.0.0.1') {
      return 'Interno / Directo';
    }
    if (host.includes('google.')) return 'Google';
    if (host.includes('whatsapp') || host.includes('wa.me')) return 'WhatsApp';
    if (host.includes('t.co') || host.includes('twitter') || host.includes('x.com')) return 'X / Twitter';
    if (host.includes('instagram')) return 'Instagram';
    if (host.includes('facebook') || host.includes('fb.')) return 'Facebook';
    if (host.includes('discord')) return 'Discord';
    if (host.includes('reddit')) return 'Reddit';
    return host.slice(0, 40);
  } catch {
    return 'Directo';
  }
}

export class AnalyticsTracker {
  constructor() {
    this.startedAt = new Date().toISOString();
    this.salt = crypto.randomBytes(16).toString('hex');
    this.saveTimer = null;
    this.activeWsCount = 0;

    this.state = {
      firstTrackedAt: this.startedAt,
      totalPageViews: 0,
      totalWsConnections: 0,
      totalGamesStarted: 0,
      totalRoomsCreated: 0,
      peakConcurrentUsers: 0,
      // Keep hashed unique visitor IDs (capped to 10,000 recent distinct hashes)
      allTimeVisitorHashes: [],
      daily: {}, // 'YYYY-MM-DD' -> { views, gamesStarted, roomsCreated, uniqueHashes: [] }
      hourly: {}, // 'YYYY-MM-DD HH:00' -> { views, gamesStarted }
      byGame: {}, // gameType -> { roomsCreated, gamesStarted, totalPlayers }
      devices: { mobile: 0, tablet: 0, desktop: 0 },
      os: {},
      referrers: {},
      recentEvents: [] // max 50 items
    };

    this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(DATA_FILE)) return;
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.state = {
          ...this.state,
          ...raw,
          devices: { mobile: 0, tablet: 0, desktop: 0, ...(raw.devices || {}) },
          os: { ...(raw.os || {}) },
          referrers: { ...(raw.referrers || {}) },
          daily: { ...(raw.daily || {}) },
          hourly: { ...(raw.hourly || {}) },
          byGame: { ...(raw.byGame || {}) },
          allTimeVisitorHashes: Array.isArray(raw.allTimeVisitorHashes) ? raw.allTimeVisitorHashes.slice(-10000) : [],
          recentEvents: Array.isArray(raw.recentEvents) ? raw.recentEvents.slice(0, 50) : []
        };
        if (raw._salt) this.salt = raw._salt;
      }
    } catch {
      // Ignore corrupt/missing analytics file and start clean
    }
  }

  _scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 10000);
  }

  flush() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DATA_FILE}.tmp`;
      const payload = { ...this.state, _salt: this.salt };
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch {
      // Best-effort persistence (never crash game server)
    }
  }

  _hashVisitor(ip, ua) {
    const cleanIp = String(ip || 'unknown').split(',')[0].trim();
    return crypto
      .createHash('sha256')
      .update(`${this.salt}|${cleanIp}|${String(ua || '').slice(0, 80)}`)
      .digest('hex')
      .slice(0, 14);
  }

  _ensureBuckets(now = new Date()) {
    const dKey = getDayKey(now);
    const hKey = getHourKey(now);
    if (!this.state.daily[dKey]) {
      this.state.daily[dKey] = { views: 0, gamesStarted: 0, roomsCreated: 0, uniqueHashes: [] };
    }
    if (!this.state.hourly[hKey]) {
      this.state.hourly[hKey] = { views: 0, gamesStarted: 0 };
    }
    // Prune hourly > 48 entries and daily > 60 entries
    const hKeys = Object.keys(this.state.hourly).sort();
    while (hKeys.length > 48) {
      delete this.state.hourly[hKeys.shift()];
    }
    const dKeys = Object.keys(this.state.daily).sort();
    while (dKeys.length > 60) {
      delete this.state.daily[dKeys.shift()];
    }
    return { dKey, hKey };
  }

  _pushEvent(type, detail) {
    this.state.recentEvents.unshift({
      ts: new Date().toISOString(),
      type,
      detail
    });
    if (this.state.recentEvents.length > 50) {
      this.state.recentEvents.length = 50;
    }
  }

  recordPageView(req) {
    const ua = req.headers['user-agent'] || '';
    if (BOT_UA_RE.test(ua)) return;

    const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
    const visitorHash = this._hashVisitor(ip, ua);
    const { dKey, hKey } = this._ensureBuckets();

    this.state.totalPageViews += 1;
    this.state.daily[dKey].views += 1;
    this.state.hourly[hKey].views += 1;

    if (!this.state.daily[dKey].uniqueHashes.includes(visitorHash)) {
      this.state.daily[dKey].uniqueHashes.push(visitorHash);
    }
    if (!this.state.allTimeVisitorHashes.includes(visitorHash)) {
      this.state.allTimeVisitorHashes.push(visitorHash);
      if (this.state.allTimeVisitorHashes.length > 10000) {
        this.state.allTimeVisitorHashes.shift();
      }
    }

    const { device, os } = detectDeviceAndOS(ua);
    this.state.devices[device] = (this.state.devices[device] || 0) + 1;
    this.state.os[os] = (this.state.os[os] || 0) + 1;

    const ref = normalizeReferrer(req.headers.referer || req.headers.referrer, req.query?.room);
    this.state.referrers[ref] = (this.state.referrers[ref] || 0) + 1;

    const suffix = req.query?.room ? ` (invitación ${String(req.query.room).slice(0, 14)})` : '';
    this._pushEvent('visit', `Visita desde ${os} (${device === 'mobile' ? 'Móvil' : device === 'tablet' ? 'Tablet' : 'PC'}) · ${ref}${suffix}`);
    this._scheduleSave();
  }

  recordWsConnect() {
    this.activeWsCount += 1;
    this.state.totalWsConnections += 1;
    if (this.activeWsCount > this.state.peakConcurrentUsers) {
      this.state.peakConcurrentUsers = this.activeWsCount;
    }
    this._scheduleSave();
  }

  recordWsDisconnect() {
    this.activeWsCount = Math.max(0, this.activeWsCount - 1);
  }

  recordRoomCreated(gameType) {
    const { dKey } = this._ensureBuckets();
    this.state.totalRoomsCreated += 1;
    this.state.daily[dKey].roomsCreated += 1;
    if (!this.state.byGame[gameType]) {
      this.state.byGame[gameType] = { roomsCreated: 0, gamesStarted: 0, totalPlayers: 0 };
    }
    this.state.byGame[gameType].roomsCreated += 1;
    const gName = GAMES_REGISTRY[gameType]?.name || gameType;
    this._pushEvent('room', `Mesa creada para ${gName}`);
    this._scheduleSave();
  }

  recordGameStarted(gameType, humanCount = 1, totalSeats = 4) {
    const { dKey, hKey } = this._ensureBuckets();
    this.state.totalGamesStarted += 1;
    this.state.daily[dKey].gamesStarted += 1;
    this.state.hourly[hKey].gamesStarted += 1;
    if (!this.state.byGame[gameType]) {
      this.state.byGame[gameType] = { roomsCreated: 0, gamesStarted: 0, totalPlayers: 0 };
    }
    this.state.byGame[gameType].gamesStarted += 1;
    this.state.byGame[gameType].totalPlayers += Math.max(1, Number(humanCount) || 1);
    const gName = GAMES_REGISTRY[gameType]?.name || gameType;
    this._pushEvent('game', `Partida iniciada: ${gName} (${humanCount} humano${humanCount === 1 ? '' : 's'} / ${totalSeats} asientos)`);
    this._scheduleSave();
  }

  getSnapshot(roomManager, wss) {
    const now = new Date();
    const todayKey = getDayKey(now);
    const todayBucket = this.state.daily[todayKey] || { views: 0, gamesStarted: 0, roomsCreated: 0, uniqueHashes: [] };

    // Last 24 hours continuous series
    const hourlySeries = [];
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600 * 1000);
      const k = getHourKey(d);
      const b = this.state.hourly[k] || { views: 0, gamesStarted: 0 };
      hourlySeries.push({
        key: k,
        label: `${pad2(d.getUTCHours())}h`,
        views: b.views || 0,
        gamesStarted: b.gamesStarted || 0
      });
    }

    // Last 14 days continuous series + 7d/30d sums
    const dailySeries = [];
    let views7d = 0;
    let views30d = 0;
    let games7d = 0;
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400 * 1000);
      const k = getDayKey(d);
      const b = this.state.daily[k] || { views: 0, gamesStarted: 0, roomsCreated: 0, uniqueHashes: [] };
      views30d += b.views || 0;
      if (i < 7) {
        views7d += b.views || 0;
        games7d += b.gamesStarted || 0;
      }
      if (i < 14) {
        dailySeries.push({
          key: k,
          label: `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}`,
          views: b.views || 0,
          uniqueVisitors: (b.uniqueHashes || []).length,
          gamesStarted: b.gamesStarted || 0
        });
      }
    }

    const roomStats = roomManager ? roomManager.getStats() : { totalPlayers: 0, byGame: {}, activeRooms: 0, publicRooms: [] };
    const liveSockets = wss ? wss.clients.size : this.activeWsCount;

    // Combine registered games with recorded traffic stats
    const gamesRanking = Object.values(GAMES_REGISTRY)
      .map((def) => {
        const rec = this.state.byGame[def.id] || { roomsCreated: 0, gamesStarted: 0, totalPlayers: 0 };
        const livePlayers = roomStats.byGame?.[def.id] || 0;
        return {
          id: def.id,
          name: def.name,
          icon: def.icon,
          accent: def.accent,
          gamesStarted: rec.gamesStarted || 0,
          roomsCreated: rec.roomsCreated || 0,
          totalPlayers: rec.totalPlayers || 0,
          livePlayers
        };
      })
      .sort((a, b) => b.gamesStarted - a.gamesStarted || b.livePlayers - a.livePlayers || b.roomsCreated - a.roomsCreated);

    const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;

    return {
      ok: true,
      generatedAt: now.toISOString(),
      firstTrackedAt: this.state.firstTrackedAt,
      serverStartedAt: this.startedAt,
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: memMb,
      totalRegisteredGames: Object.keys(GAMES_REGISTRY).length,
      live: {
        onlineSockets: liveSockets,
        playersInRooms: roomStats.totalPlayers || 0,
        activeRooms: roomStats.activeRooms || 0,
        peakConcurrentUsers: Math.max(this.state.peakConcurrentUsers, liveSockets)
      },
      totals: {
        pageViews: this.state.totalPageViews,
        uniqueVisitors: this.state.allTimeVisitorHashes.length,
        wsConnections: this.state.totalWsConnections,
        gamesStarted: this.state.totalGamesStarted,
        roomsCreated: this.state.totalRoomsCreated
      },
      today: {
        date: todayKey,
        views: todayBucket.views || 0,
        uniqueVisitors: (todayBucket.uniqueHashes || []).length,
        gamesStarted: todayBucket.gamesStarted || 0,
        roomsCreated: todayBucket.roomsCreated || 0
      },
      periods: {
        views7d,
        views30d,
        games7d
      },
      hourlySeries,
      dailySeries,
      gamesRanking,
      devices: this.state.devices,
      os: this.state.os,
      referrers: this.state.referrers,
      recentEvents: this.state.recentEvents.slice(0, 30)
    };
  }
}
