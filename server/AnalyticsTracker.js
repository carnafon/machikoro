import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GAMES_REGISTRY } from '../shared/gamesRegistry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CUSTOM_DATA_DIR = (process.env.ANALYTICS_DATA_DIR || '').trim();
const DATA_DIR = CUSTOM_DATA_DIR ? path.resolve(CUSTOM_DATA_DIR) : path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'analytics.json');

const LOCAL_SAVE_DEBOUNCE_MS = 5000;
const REMOTE_SAVE_DEBOUNCE_MS = 20000;

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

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
  constructor(options = {}) {
    this.startedAt = new Date().toISOString();
    this.salt = crypto.randomBytes(16).toString('hex');
    this.saveTimer = null;
    this.remoteSaveTimer = null;
    this.activeWsCount = 0;

    this.dataDir = options.dataDir ? path.resolve(options.dataDir) : DATA_DIR;
    this.dataFile = path.join(this.dataDir, 'analytics.json');

    // Pluggable cloud persistence (zero external npm dependencies, Render Free safe)
    const env = options.env || process.env;
    this.upstashUrl = String(env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
    this.upstashToken = String(env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    this.upstashKey = String(env.UPSTASH_REDIS_KEY || 'tabletop_ander:analytics:v1').trim();

    this.gistId = String(env.STATS_GIST_ID || '').trim();
    this.gistToken = String(env.STATS_GITHUB_TOKEN || env.GITHUB_GIST_TOKEN || '').trim();
    this.gistFilename = String(env.STATS_GIST_FILENAME || 'analytics.json').trim() || 'analytics.json';
    this.gistApiBase = String(env.STATS_GIST_API_BASE || 'https://api.github.com').trim().replace(/\/+$/, '');

    this.remoteMode = null;
    if (this.upstashUrl && this.upstashToken) {
      this.remoteMode = 'upstash';
    } else if (this.gistId && this.gistToken) {
      this.remoteMode = 'gist';
    }
    this.hasCustomDisk = Boolean(options.dataDir || CUSTOM_DATA_DIR);
    this.lastSyncedAt = null;
    this.lastSyncError = null;
    this._dirtyRemote = false;
    this._remoteInFlight = null;
    this._loadedFromDisk = false;
    this._remoteHydrated = !this.remoteMode;

    this.state = {
      firstTrackedAt: this.startedAt,
      totalPageViews: 0,
      totalWsConnections: 0,
      totalGamesStarted: 0,
      totalGamesCompleted: 0,
      totalHumanPlayersStarted: 0,
      totalMatchDurationSec: 0,
      completedWithDuration: 0,
      totalRoomsCreated: 0,
      peakConcurrentUsers: 0,
      // Keep hashed unique visitor IDs (capped to 10,000 recent distinct hashes)
      allTimeVisitorHashes: [],
      daily: {}, // 'YYYY-MM-DD' -> { views, gamesStarted, gamesCompleted, roomsCreated, uniqueHashes: [] }
      hourly: {}, // 'YYYY-MM-DD HH:00' -> { views, gamesStarted }
      byGame: {}, // gameType -> { roomsCreated, gamesStarted, gamesCompleted, totalPlayers, totalDurationSec }
      devices: { mobile: 0, tablet: 0, desktop: 0 },
      os: {},
      referrers: {},
      recentEvents: [] // max 50 items
    };

    this._loadLocal();
  }

  _getPersistenceInfo() {
    if (this.remoteMode === 'upstash') {
      return {
        mode: 'upstash',
        label: 'Upstash Redis (Nube)',
        persistent: true,
        lastSyncedAt: this.lastSyncedAt,
        lastError: this.lastSyncError
      };
    }
    if (this.remoteMode === 'gist') {
      return {
        mode: 'gist',
        label: 'GitHub Gist privado (Nube)',
        persistent: true,
        lastSyncedAt: this.lastSyncedAt,
        lastError: this.lastSyncError
      };
    }
    if (this.hasCustomDisk) {
      return {
        mode: 'disk',
        label: 'Disco persistente',
        persistent: true,
        lastSyncedAt: this.lastSyncedAt,
        lastError: this.lastSyncError
      };
    }
    return {
      mode: 'disk',
      label: 'Disco local (efímero en Render Free)',
      persistent: false,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastSyncError
    };
  }

  _normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const hasStatsFields =
      typeof raw.totalPageViews === 'number' ||
      typeof raw.totalGamesStarted === 'number' ||
      typeof raw.firstTrackedAt === 'string';
    if (!hasStatsFields) return null;
    return {
      firstTrackedAt: raw.firstTrackedAt || this.state.firstTrackedAt,
      totalPageViews: Number(raw.totalPageViews) || 0,
      totalWsConnections: Number(raw.totalWsConnections) || 0,
      totalGamesStarted: Number(raw.totalGamesStarted) || 0,
      totalGamesCompleted: Number(raw.totalGamesCompleted) || 0,
      totalHumanPlayersStarted: Number(raw.totalHumanPlayersStarted) || 0,
      totalMatchDurationSec: Number(raw.totalMatchDurationSec) || 0,
      completedWithDuration: Number(raw.completedWithDuration) || 0,
      totalRoomsCreated: Number(raw.totalRoomsCreated) || 0,
      peakConcurrentUsers: Number(raw.peakConcurrentUsers) || 0,
      devices: { mobile: 0, tablet: 0, desktop: 0, ...(raw.devices || {}) },
      os: { ...(raw.os || {}) },
      referrers: { ...(raw.referrers || {}) },
      daily: { ...(raw.daily || {}) },
      hourly: { ...(raw.hourly || {}) },
      byGame: { ...(raw.byGame || {}) },
      allTimeVisitorHashes: Array.isArray(raw.allTimeVisitorHashes) ? raw.allTimeVisitorHashes.slice(-10000) : [],
      recentEvents: Array.isArray(raw.recentEvents) ? raw.recentEvents.slice(0, 50) : [],
      _salt: typeof raw._salt === 'string' && raw._salt.length >= 8 ? raw._salt : null
    };
  }

  _applyLoadedState(raw) {
    const norm = this._normalizeState(raw);
    if (!norm) return false;
    const { _salt, ...clean } = norm;
    this.state = {
      ...this.state,
      ...clean
    };
    if (_salt) this.salt = _salt;
    return true;
  }

  _mergeIntoCurrent(remoteRaw) {
    const remote = this._normalizeState(remoteRaw);
    if (!remote) return false;
    const localHasTraffic =
      this.state.totalPageViews > 0 ||
      this.state.totalGamesStarted > 0 ||
      this.state.totalRoomsCreated > 0 ||
      this.state.totalWsConnections > 0;

    if (!localHasTraffic) {
      return this._applyLoadedState(remoteRaw);
    }

    // Merge local early events on top of loaded remote history so nothing is lost
    const local = this.state;
    const mergeCounterDict = (a = {}, b = {}) => {
      const out = { ...a };
      for (const [k, v] of Object.entries(b)) out[k] = (out[k] || 0) + (Number(v) || 0);
      return out;
    };

    const daily = { ...remote.daily };
    for (const [k, b] of Object.entries(local.daily || {})) {
      if (!daily[k]) {
        daily[k] = { ...b, uniqueHashes: [...(b.uniqueHashes || [])] };
      } else {
        const mergedHashes = Array.from(new Set([...(daily[k].uniqueHashes || []), ...(b.uniqueHashes || [])]));
        daily[k] = {
          views: (daily[k].views || 0) + (b.views || 0),
          gamesStarted: (daily[k].gamesStarted || 0) + (b.gamesStarted || 0),
          gamesCompleted: (daily[k].gamesCompleted || 0) + (b.gamesCompleted || 0),
          roomsCreated: (daily[k].roomsCreated || 0) + (b.roomsCreated || 0),
          uniqueHashes: mergedHashes
        };
      }
    }

    const hourly = { ...remote.hourly };
    for (const [k, b] of Object.entries(local.hourly || {})) {
      if (!hourly[k]) hourly[k] = { ...b };
      else {
        hourly[k] = {
          views: (hourly[k].views || 0) + (b.views || 0),
          gamesStarted: (hourly[k].gamesStarted || 0) + (b.gamesStarted || 0)
        };
      }
    }

    const byGame = { ...remote.byGame };
    for (const [k, g] of Object.entries(local.byGame || {})) {
      if (!byGame[k]) byGame[k] = { ...g };
      else {
        byGame[k] = {
          roomsCreated: (byGame[k].roomsCreated || 0) + (g.roomsCreated || 0),
          gamesStarted: (byGame[k].gamesStarted || 0) + (g.gamesStarted || 0),
          gamesCompleted: (byGame[k].gamesCompleted || 0) + (g.gamesCompleted || 0),
          totalPlayers: (byGame[k].totalPlayers || 0) + (g.totalPlayers || 0),
          totalDurationSec: (byGame[k].totalDurationSec || 0) + (g.totalDurationSec || 0)
        };
      }
    }

    const allTimeVisitorHashes = Array.from(
      new Set([...(remote.allTimeVisitorHashes || []), ...(local.allTimeVisitorHashes || [])])
    ).slice(-10000);

    const recentEvents = [...(local.recentEvents || []), ...(remote.recentEvents || [])]
      .sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')))
      .slice(0, 50);

    this.state = {
      firstTrackedAt:
        remote.firstTrackedAt && remote.firstTrackedAt < local.firstTrackedAt
          ? remote.firstTrackedAt
          : local.firstTrackedAt,
      totalPageViews: remote.totalPageViews + local.totalPageViews,
      totalWsConnections: remote.totalWsConnections + local.totalWsConnections,
      totalGamesStarted: remote.totalGamesStarted + local.totalGamesStarted,
      totalGamesCompleted: (remote.totalGamesCompleted || 0) + (local.totalGamesCompleted || 0),
      totalHumanPlayersStarted: (remote.totalHumanPlayersStarted || 0) + (local.totalHumanPlayersStarted || 0),
      totalMatchDurationSec: (remote.totalMatchDurationSec || 0) + (local.totalMatchDurationSec || 0),
      completedWithDuration: (remote.completedWithDuration || 0) + (local.completedWithDuration || 0),
      totalRoomsCreated: remote.totalRoomsCreated + local.totalRoomsCreated,
      peakConcurrentUsers: Math.max(remote.peakConcurrentUsers, local.peakConcurrentUsers),
      allTimeVisitorHashes,
      daily,
      hourly,
      byGame,
      devices: mergeCounterDict(remote.devices, local.devices),
      os: mergeCounterDict(remote.os, local.os),
      referrers: mergeCounterDict(remote.referrers, local.referrers),
      recentEvents
    };
    if (remote._salt) this.salt = remote._salt;
    this._dirtyRemote = true;
    return true;
  }

  _loadLocal() {
    try {
      if (!fs.existsSync(this.dataFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      if (this._applyLoadedState(raw)) {
        this._loadedFromDisk = true;
      }
    } catch {
      // Ignore corrupt/missing analytics file and start clean
    }
  }

  async _readRemote(timeoutMs = 5000) {
    if (this.remoteMode === 'upstash') {
      const res = await fetchWithTimeout(
        `${this.upstashUrl}/get/${encodeURIComponent(this.upstashKey)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${this.upstashToken}` }
        },
        timeoutMs
      );
      if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
      const json = await res.json();
      if (!json || json.result == null) return null;
      return typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
    }

    if (this.remoteMode === 'gist') {
      const headers = {
        Authorization: `Bearer ${this.gistToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'tabletop-ander-games',
        'X-GitHub-Api-Version': '2022-11-28'
      };
      const res = await fetchWithTimeout(`${this.gistApiBase}/gists/${encodeURIComponent(this.gistId)}`, { method: 'GET', headers }, timeoutMs);
      if (!res.ok) throw new Error(`GitHub Gist HTTP ${res.status}`);
      const gist = await res.json();
      const files = gist?.files || {};
      let fileObj = files[this.gistFilename];
      if (!fileObj) {
        const jsonKey = Object.keys(files).find((k) => k.toLowerCase().endsWith('.json')) || Object.keys(files)[0];
        if (jsonKey) {
          this.gistFilename = jsonKey;
          fileObj = files[jsonKey];
        }
      }
      if (!fileObj) return null;
      let content = fileObj.content || '';
      if (fileObj.truncated && fileObj.raw_url) {
        const rawRes = await fetchWithTimeout(fileObj.raw_url, { method: 'GET', headers }, timeoutMs);
        if (rawRes.ok) content = await rawRes.text();
      }
      const trimmed = String(content).trim();
      if (!trimmed || trimmed === '{}') return null;
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }

    return null;
  }

  async _writeRemote(payloadStr, timeoutMs = 5000) {
    if (this.remoteMode === 'upstash') {
      const res = await fetchWithTimeout(
        this.upstashUrl,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.upstashToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(['SET', this.upstashKey, payloadStr])
        },
        timeoutMs
      );
      if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
      return true;
    }

    if (this.remoteMode === 'gist') {
      const res = await fetchWithTimeout(
        `${this.gistApiBase}/gists/${encodeURIComponent(this.gistId)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${this.gistToken}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json',
            'User-Agent': 'tabletop-ander-games',
            'X-GitHub-Api-Version': '2022-11-28'
          },
          body: JSON.stringify({
            files: {
              [this.gistFilename]: { content: payloadStr }
            }
          })
        },
        timeoutMs
      );
      if (!res.ok) throw new Error(`GitHub Gist HTTP ${res.status}`);
      return true;
    }

    return false;
  }

  async init(timeoutMs = 5000) {
    if (!this.remoteMode) {
      if (this.hasCustomDisk) {
        console.log(`💾 Analytics persistence: custom disk (${this.dataFile})`);
      } else {
        console.log(`ℹ️ Analytics persistence: local ephemeral disk (${this.dataFile}). Set UPSTASH_REDIS_REST_* or STATS_GIST_ID + STATS_GITHUB_TOKEN for cloud persistence.`);
      }
      return;
    }

    try {
      const remoteData = await this._readRemote(timeoutMs);
      this._remoteHydrated = true;
      if (remoteData) {
        // If we loaded from disk only as cache and remote has canonical cloud state, prefer remote unless disk had extra local unsynced views
        if (this._loadedFromDisk) {
          this._applyLoadedState(remoteData);
        } else {
          this._mergeIntoCurrent(remoteData);
        }
        this.lastSyncedAt = new Date().toISOString();
        this.lastSyncError = null;
        this.flush();
        console.log(
          `☁️ Analytics restored from ${this._getPersistenceInfo().label} (${this.state.totalPageViews} views, ${this.state.totalGamesStarted} games)`
        );
      } else {
        this.lastSyncError = null;
        // Remote store is brand-new/empty: seed it with current state (local or initial)
        this._dirtyRemote = true;
        await this.flushRemote({ force: true, timeoutMs });
        console.log(`☁️ Analytics initialized new cloud store (${this._getPersistenceInfo().label})`);
      }
    } catch (err) {
      this._remoteHydrated = false;
      this.lastSyncError = err?.message || 'Error conectando con almacenamiento remoto';
      console.warn(`⚠️ Analytics remote init failed (${this.remoteMode}): ${this.lastSyncError}`);
    }
  }

  _scheduleSave() {
    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        this.flush();
      }, LOCAL_SAVE_DEBOUNCE_MS);
      this.saveTimer.unref?.();
    }

    if (this.remoteMode) {
      this._dirtyRemote = true;
      if (!this.remoteSaveTimer) {
        this.remoteSaveTimer = setTimeout(() => {
          this.remoteSaveTimer = null;
          this.flushRemote();
        }, REMOTE_SAVE_DEBOUNCE_MS);
        this.remoteSaveTimer.unref?.();
      }
    }
  }

  _serializePayload() {
    return JSON.stringify({ ...this.state, _salt: this.salt }, null, 2);
  }

  flush() {
    try {
      if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
      const tmp = `${this.dataFile}.tmp`;
      fs.writeFileSync(tmp, this._serializePayload(), 'utf8');
      fs.renameSync(tmp, this.dataFile);
      if (!this.remoteMode && this.hasCustomDisk) {
        this.lastSyncedAt = new Date().toISOString();
      }
    } catch {
      // Best-effort persistence (never crash game server)
    }
  }

  async flushRemote({ force = false, timeoutMs = 5000 } = {}) {
    if (!this.remoteMode) return false;
    if (!force && !this._dirtyRemote) return false;
    if (this._remoteInFlight) {
      if (force) {
        try {
          await this._remoteInFlight;
        } catch {
          // ignore previous error before final forced write
        }
      } else {
        return false;
      }
    }
    if (!force && !this._dirtyRemote) return false;

    this._dirtyRemote = false;

    const task = (async () => {
      try {
        // Safety guard: never overwrite cloud history if initial hydration failed!
        if (!this._remoteHydrated) {
          const remoteData = await this._readRemote(timeoutMs);
          this._remoteHydrated = true;
          if (remoteData) {
            this._mergeIntoCurrent(remoteData);
            this.flush();
          }
        }
        const payloadStr = this._serializePayload();
        await this._writeRemote(payloadStr, timeoutMs);
        this.lastSyncedAt = new Date().toISOString();
        this.lastSyncError = null;
        return true;
      } catch (err) {
        this._dirtyRemote = true;
        this.lastSyncError = err?.message || 'Error guardando en la nube';
        console.warn(`⚠️ Analytics remote sync failed (${this.remoteMode}): ${this.lastSyncError}`);
        return false;
      } finally {
        this._remoteInFlight = null;
        if (this._dirtyRemote && !this.remoteSaveTimer) {
          this.remoteSaveTimer = setTimeout(() => {
            this.remoteSaveTimer = null;
            this.flushRemote();
          }, REMOTE_SAVE_DEBOUNCE_MS);
          this.remoteSaveTimer.unref?.();
        }
      }
    })();

    this._remoteInFlight = task;
    return task;
  }

  async flushAsync({ force = true, timeoutMs = 4500 } = {}) {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.remoteSaveTimer) {
      clearTimeout(this.remoteSaveTimer);
      this.remoteSaveTimer = null;
    }
    this.flush();
    if (this.remoteMode) {
      await this.flushRemote({ force, timeoutMs });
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
      this.state.daily[dKey] = { views: 0, gamesStarted: 0, gamesCompleted: 0, roomsCreated: 0, uniqueHashes: [] };
    } else if (typeof this.state.daily[dKey].gamesCompleted !== 'number') {
      this.state.daily[dKey].gamesCompleted = 0;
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
    const humans = Math.max(1, Number(humanCount) || 1);
    this.state.totalGamesStarted += 1;
    this.state.totalHumanPlayersStarted = (this.state.totalHumanPlayersStarted || 0) + humans;
    this.state.daily[dKey].gamesStarted += 1;
    this.state.hourly[hKey].gamesStarted += 1;
    if (!this.state.byGame[gameType]) {
      this.state.byGame[gameType] = { roomsCreated: 0, gamesStarted: 0, gamesCompleted: 0, totalPlayers: 0, totalDurationSec: 0 };
    }
    this.state.byGame[gameType].gamesStarted += 1;
    this.state.byGame[gameType].totalPlayers += humans;
    const gName = GAMES_REGISTRY[gameType]?.name || gameType;
    this._pushEvent('game', `Partida iniciada: ${gName} (${humans} humano${humans === 1 ? '' : 's'} / ${totalSeats} asientos)`);
    this._scheduleSave();
  }

  recordGameCompleted(gameType, humanCount = 1, totalSeats = 4, durationSec = 0) {
    const { dKey } = this._ensureBuckets();
    this.state.totalGamesCompleted = (this.state.totalGamesCompleted || 0) + 1;
    this.state.daily[dKey].gamesCompleted = (this.state.daily[dKey].gamesCompleted || 0) + 1;
    if (!this.state.byGame[gameType]) {
      this.state.byGame[gameType] = { roomsCreated: 0, gamesStarted: 0, gamesCompleted: 0, totalPlayers: 0, totalDurationSec: 0 };
    }
    this.state.byGame[gameType].gamesCompleted = (this.state.byGame[gameType].gamesCompleted || 0) + 1;
    const dur = Math.round(Number(durationSec) || 0);
    if (dur >= 5 && dur <= 14400) {
      this.state.totalMatchDurationSec = (this.state.totalMatchDurationSec || 0) + dur;
      this.state.completedWithDuration = (this.state.completedWithDuration || 0) + 1;
      this.state.byGame[gameType].totalDurationSec = (this.state.byGame[gameType].totalDurationSec || 0) + dur;
    }
    const gName = GAMES_REGISTRY[gameType]?.name || gameType;
    const durTxt = dur >= 60 ? ` · ${Math.floor(dur / 60)}m ${dur % 60}s` : dur >= 5 ? ` · ${dur}s` : '';
    this._pushEvent('finish', `Partida completada: ${gName} (${totalSeats} jug.${durTxt})`);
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

    // Last 30 days continuous series (plus 7d/14d/30d sums)
    const dailySeries30d = [];
    let views7d = 0;
    let views30d = 0;
    let games7d = 0;
    let games30d = 0;
    let completed7d = 0;
    let completed30d = 0;
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400 * 1000);
      const k = getDayKey(d);
      const b = this.state.daily[k] || { views: 0, gamesStarted: 0, gamesCompleted: 0, roomsCreated: 0, uniqueHashes: [] };
      views30d += b.views || 0;
      games30d += b.gamesStarted || 0;
      completed30d += b.gamesCompleted || 0;
      if (i < 7) {
        views7d += b.views || 0;
        games7d += b.gamesStarted || 0;
        completed7d += b.gamesCompleted || 0;
      }
      dailySeries30d.push({
        key: k,
        label: `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}`,
        views: b.views || 0,
        uniqueVisitors: (b.uniqueHashes || []).length,
        gamesStarted: b.gamesStarted || 0,
        gamesCompleted: b.gamesCompleted || 0
      });
    }
    const dailySeries = dailySeries30d.slice(-14);

    const roomStats = roomManager ? roomManager.getStats() : { totalPlayers: 0, byGame: {}, activeRooms: 0, publicRooms: [] };
    const liveSockets = wss ? wss.clients.size : this.activeWsCount;

    // Combine registered games with recorded traffic stats
    const gamesRanking = Object.values(GAMES_REGISTRY)
      .map((def) => {
        const rec = this.state.byGame[def.id] || { roomsCreated: 0, gamesStarted: 0, gamesCompleted: 0, totalPlayers: 0, totalDurationSec: 0 };
        const livePlayers = roomStats.byGame?.[def.id] || 0;
        const started = rec.gamesStarted || 0;
        const completed = rec.gamesCompleted || 0;
        const completionPct = started > 0 ? Math.min(100, Math.round((completed / started) * 100)) : 0;
        const avgHumans = started > 0 ? Math.round(((rec.totalPlayers || 0) / started) * 10) / 10 : 0;
        return {
          id: def.id,
          name: def.name,
          icon: def.icon,
          accent: def.accent,
          gamesStarted: started,
          gamesCompleted: completed,
          completionPct,
          avgHumans,
          roomsCreated: rec.roomsCreated || 0,
          totalPlayers: rec.totalPlayers || 0,
          livePlayers
        };
      })
      .sort((a, b) => b.gamesStarted - a.gamesStarted || b.gamesCompleted - a.gamesCompleted || b.livePlayers - a.livePlayers || b.roomsCreated - a.roomsCreated);

    const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    const totalStarted = this.state.totalGamesStarted || 0;
    const totalCompleted = this.state.totalGamesCompleted || 0;
    const sumHumansFromGames = gamesRanking.reduce((acc, g) => acc + (g.totalPlayers || 0), 0);
    const totalHumans = Math.max(this.state.totalHumanPlayersStarted || 0, sumHumansFromGames);
    const avgHumansPerMatch = totalStarted > 0 ? Math.round((totalHumans / totalStarted) * 10) / 10 : 0;
    const completionRatePct = totalStarted > 0 ? Math.min(100, Math.round((totalCompleted / totalStarted) * 100)) : 0;
    const avgMatchDurationSec =
      (this.state.completedWithDuration || 0) > 0
        ? Math.round((this.state.totalMatchDurationSec || 0) / this.state.completedWithDuration)
        : 0;

    return {
      ok: true,
      generatedAt: now.toISOString(),
      firstTrackedAt: this.state.firstTrackedAt,
      serverStartedAt: this.startedAt,
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: memMb,
      totalRegisteredGames: Object.keys(GAMES_REGISTRY).length,
      persistence: this._getPersistenceInfo(),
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
        gamesStarted: totalStarted,
        gamesCompleted: totalCompleted,
        completionRatePct,
        avgHumansPerMatch,
        avgMatchDurationSec,
        roomsCreated: this.state.totalRoomsCreated
      },
      today: {
        date: todayKey,
        views: todayBucket.views || 0,
        uniqueVisitors: (todayBucket.uniqueHashes || []).length,
        gamesStarted: todayBucket.gamesStarted || 0,
        gamesCompleted: todayBucket.gamesCompleted || 0,
        roomsCreated: todayBucket.roomsCreated || 0
      },
      periods: {
        views7d,
        views30d,
        games7d,
        games30d,
        completed7d,
        completed30d
      },
      hourlySeries,
      dailySeries,
      dailySeries30d,
      gamesRanking,
      devices: this.state.devices,
      os: this.state.os,
      referrers: this.state.referrers,
      recentEvents: this.state.recentEvents.slice(0, 30)
    };
  }
}
