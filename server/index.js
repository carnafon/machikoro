import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { RoomManager } from './RoomManager.js';
import { AnalyticsTracker } from './AnalyticsTracker.js';
import { renderAnalyticsDashboardHTML } from './analyticsDashboard.js';
import { GAMES_REGISTRY } from '../shared/gamesRegistry.js';
import { HITSTER_SONGS } from '../shared/hitsterSongs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.set('trust proxy', 1);
app.use(express.json());

const analytics = new AnalyticsTracker();
const roomManager = new RoomManager({
  onGameCompleted: (gameType, humans, totalPlayers, durationSec) => {
    analytics.recordGameCompleted(gameType, humans, totalPlayers, durationSec);
  }
});

// === HITSTER REAL AUDIO PREVIEW RESOLVER (Apple iTunes Search API + Deezer API Fallback) ===
const hitsterPreviewCache = new Map(); // songId -> { previewUrl, source, expiresAt }
const HITSTER_SONGS_BY_ID = new Map(HITSTER_SONGS.map((s) => [s.id, s]));

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1')
    .replace(/\./g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'de', 'la', 'el', 'en', 'un', 'una', 'los', 'las', 'del', 'al', 'es', 'y', 'a', 'o', 'por', 'con', 'que', 'mi', 'tu', 'su',
  'me', 'te', 'se', 'si', 'no', 'lo', 'le', 'para', 'como', 'mas', 'ya', 'the', 'and', 'of', 'to', 'in', 'is', 'it', 'my',
  'you', 'on', 'for', 'with', 'from', 'be', 'do', 'an', 'at', 'by', 'or', 'as', 'so', 'up', 'out', 'all', 'pt', 'part'
]);

function significantWords(str) {
  return normalizeText(str)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function extractBaseTitle(title) {
  // Strip ONLY trailing parenthetical annotations like "(Frozen)" or "(El Padrino)", NEVER leading "(I Can't Get No)"!
  let base = String(title || '').split('/')[0].trim();
  while (/\s+\([^)]+\)\s*$/.test(base)) {
    base = base.replace(/\s+\([^)]+\)\s*$/, '').trim();
  }
  return base || String(title || '').trim();
}

function isBadCover(text, allowInstrumental = false) {
  const n = normalizeText(text);
  if (/\b(karaoke|tribute|lullaby|ringtone|8 bit|made famous|music box|harmony group|canciones infantiles|cuentos infantiles|musica para los ninos|cover|parody|reggaeton version|hit mix|medley|banda musical)\b/.test(n)) {
    return true;
  }
  if (!allowInstrumental && /\b(instrumental|piano version)\b/.test(n)) {
    return true;
  }
  return false;
}

function scoreCandidate(song, trackName, artistName, collectionName, allowInst) {
  if (isBadCover(`${trackName} ${artistName} ${collectionName}`, allowInst)) return -1;

  const baseTitle = extractBaseTitle(song.title);
  const titleNorm = normalizeText(baseTitle);
  const titleWords = significantWords(baseTitle);
  const trailingParens = song.title.match(/\s+\(([^)]+)\)\s*$/);
  const movieWords = trailingParens ? significantWords(trailingParens[1]) : [];
  const artistWords = normalizeText(song.artist)
    .split(' ')
    .filter((w) => w.length >= 2 && !['the', 'and', 'los', 'las', 'del', 'disney', 'pixar', 'castellano', 'espanol', 'cast', 'elenco', 'coro', 'varios', 'artistas', 'feat'].includes(w));

  const tNorm = normalizeText(trackName);
  const aNorm = normalizeText(artistName);
  const cNorm = normalizeText(collectionName);
  const fullNorm = `${tNorm} ${aNorm} ${cNorm}`;

  // Title overlap check (strict relevance gate — prevents unrelated songs like Karol G!)
  const exactTitle = titleNorm.length >= 3 && (tNorm.includes(titleNorm) || titleNorm.includes(tNorm));
  let titleHits = 0;
  for (const w of titleWords) {
    if (tNorm.includes(w)) titleHits++;
  }
  const titleRatio = titleWords.length > 0 ? titleHits / titleWords.length : (exactTitle ? 1 : 0);

  let artistHits = 0;
  for (const w of artistWords) {
    if (aNorm.includes(w) || cNorm.includes(w)) artistHits++;
  }

  let movieHits = 0;
  for (const w of movieWords) {
    if (fullNorm.includes(w)) movieHits++;
  }

  // STRICT RELEVANCE GATE:
  if (song.pack === 'disney_es') {
    // Reject non-Spanish dubs (French, German, Portuguese, Italian)
    if (/\b(francaise|bande originale|deutscher|portugues|italiano|brasileiro|enrolados|princesse)\b/.test(`${tNorm} ${cNorm}`)) {
      return -1;
    }
    if (!exactTitle && titleRatio < 0.6) return -1;
    if (titleWords.length <= 1 && artistHits === 0 && movieHits === 0 && !/\b(disney|pixar|banda sonora|castellano|soy luna|violetta|coco|encanto|vaiana|frozen|wish|aladdin|mulan|hercules|tarzan|pocahontas)\b/.test(fullNorm)) {
      return -1;
    }
  } else if (song.pack === 'disney') {
    if (!exactTitle && titleRatio < 0.6) return -1;
    if (/\b(castellano|espanol|spanish|french|german|italian|portugues|version en espanol|francaise|bande originale)\b/.test(`${tNorm} ${cNorm}`)) {
      return -1;
    }
    if (titleWords.length <= 1 && artistHits === 0 && movieHits === 0 && !/\b(disney|pixar|soundtrack|motion picture)\b/.test(fullNorm)) {
      return -1;
    }
  } else if (song.pack === 'soundtracks' || song.pack === 'anime_gaming') {
    const okTitle = exactTitle || titleRatio >= 0.5;
    const okMovie = movieWords.length > 0 && movieHits >= Math.min(2, movieWords.length) && (artistHits > 0 || /\b(soundtrack|score|theme|motion picture|banda sonora|ost|anime|game)\b/.test(fullNorm));
    if (!okTitle && !okMovie) return -1;
  } else {
    // Standard music packs: MUST match BOTH title AND artist!
    if (!exactTitle && titleRatio < 0.55) return -1;
    if (artistWords.length > 0 && artistHits === 0) return -1;
  }

  let score = 0;
  if (exactTitle) score += 25;
  score += Math.round(titleRatio * 20);
  score += artistHits * 12;
  score += movieHits * 6;

  if (song.pack === 'disney_es') {
    if (/\b(banda sonora|castellano|espanol|spanish|disney|la magia de disney|edicion)\b/.test(cNorm)) score += 16;
    if (/\b(castellano|espanol|spanish)\b/.test(tNorm)) score += 8;
    if (/\b(instrumental|piano|lang lang|reprise|repeticion)\b/.test(`${tNorm} ${aNorm}`)) score -= 18;
  } else if (song.pack === 'disney') {
    if (/\b(soundtrack|disney|motion picture)\b/.test(cNorm)) score += 12;
    if (/\b(instrumental|piano|lang lang)\b/.test(`${tNorm} ${aNorm}`)) score -= 18;
  }

  return score > 0 ? score : 1;
}

async function searchDeezer(song, query, allowInst) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=12`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    const scored = [];
    for (const r of data.data || []) {
      if (!r.preview) continue;
      const score = scoreCandidate(song, r.title, r.artist?.name, r.album?.title, allowInst);
      if (score > 0) {
        scored.push({ previewUrl: r.preview, score, matchedTrack: `${r.title} — ${r.artist?.name}` });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0] || null;
  } catch {
    return null;
  }
}

async function searchItunes(song, query, country, allowInst) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=${country}&media=music&entity=song&limit=12`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const text = await resp.text();
    if (!text.trim().startsWith('{')) return null; // rate limit text guard
    const data = JSON.parse(text);
    const scored = [];
    for (const r of data.results || []) {
      if (!r.previewUrl) continue;
      const score = scoreCandidate(song, r.trackName, r.artistName, r.collectionName, allowInst);
      if (score > 0) {
        scored.push({ previewUrl: r.previewUrl, score, matchedTrack: `${r.trackName} — ${r.artistName}` });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0] || null;
  } catch {
    return null;
  }
}

async function resolveHitsterPreview(song) {
  const cached = hitsterPreviewCache.get(song.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const query = song.searchQuery || `${song.title} ${song.artist}`;
  const baseTitle = extractBaseTitle(song.title);
  const allowInst = ['soundtracks', 'disney', 'disney_es', 'anime_gaming', 'symphonic_metal', 'electronic'].includes(song.pack);
  const isSpanishPack = song.pack === 'spanish' || song.pack === 'disney_es';
  const country = song.pack === 'romanian' ? 'RO' : isSpanishPack ? 'ES' : 'US';

  // For Disney Castellano, Deezer hosts almost all official Spain Disney albums without strict rate limits;
  // check iTunes ES first (fast & great audio), and cleanly fall through to Deezer (primary + clean fallback query).
  const itunesHit = await searchItunes(song, query, country, allowInst);
  if (itunesHit) {
    const entry = { previewUrl: itunesHit.previewUrl, source: 'itunes', matchedTrack: itunesHit.matchedTrack, expiresAt: Date.now() + 30 * 60 * 1000 };
    hitsterPreviewCache.set(song.id, entry);
    return entry;
  }

  const deezerHit = await searchDeezer(song, query, allowInst);
  if (deezerHit) {
    const entry = { previewUrl: deezerHit.previewUrl, source: 'deezer', matchedTrack: deezerHit.matchedTrack, expiresAt: Date.now() + 10 * 60 * 1000 };
    hitsterPreviewCache.set(song.id, entry);
    return entry;
  }

  // Secondary cleaner query fallback (title only / title + artist) if custom searchQuery was too narrow
  if (baseTitle && baseTitle.toLowerCase() !== query.toLowerCase()) {
    const deezerFallback = await searchDeezer(song, baseTitle, allowInst);
    if (deezerFallback) {
      const entry = { previewUrl: deezerFallback.previewUrl, source: 'deezer', matchedTrack: deezerFallback.matchedTrack, expiresAt: Date.now() + 10 * 60 * 1000 };
      hitsterPreviewCache.set(song.id, entry);
      return entry;
    }
  }

  return null;
}

app.get('/api/hitster/preview/:songId', async (req, res) => {
  const song = HITSTER_SONGS_BY_ID.get(String(req.params.songId || ''));
  if (!song) return res.status(404).json({ ok: false, error: 'Canción no encontrada' });

  const resolved = await resolveHitsterPreview(song);
  if (!resolved) {
    return res.json({ ok: false, source: 'synth' });
  }
  res.json({ ok: true, previewUrl: resolved.previewUrl, source: resolved.source });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'tabletop-ander-games',
    games: Object.keys(GAMES_REGISTRY),
    uptimeSec: Math.round(process.uptime()),
    ...roomManager.getStats()
  });
});

app.get('/api/analytics', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json(analytics.getSnapshot(roomManager, wss));
});

const serveTrafficDashboard = (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.type('html').send(renderAnalyticsDashboardHTML());
};
app.get('/trafico', serveTrafficDashboard);
app.get('/analytics', serveTrafficDashboard);
app.get('/stats', serveTrafficDashboard);

if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      }
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    if (!req.path.includes('.')) {
      analytics.recordPageView(req);
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let nextPlayerId = 1;

function broadcastLobbyStats() {
  const payload = JSON.stringify({ type: 'lobby_stats', stats: roomManager.getStats() });
  for (const client of wss.clients) {
    if (client.readyState === 1 && !client.inRoom) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  analytics.recordWsConnect();
  const playerId = `tag-${nextPlayerId++}-${Math.random().toString(36).slice(2, 6)}`;
  let currentRoom = null;

  ws.isAlive = true;
  ws.inRoom = false;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.send(JSON.stringify({ type: 'hello', playerId, stats: roomManager.getStats() }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'ping') {
      ws.isAlive = true;
      ws.send(JSON.stringify({ type: 'pong' }));
      return;
    }

    if (msg.type === 'leave_room') {
      if (currentRoom) {
        const prev = currentRoom;
        currentRoom = null;
        ws.inRoom = false;
        roomManager.leaveRoom(prev.id, playerId);
        if (prev.clients.size > 0) roomManager.broadcastState(prev);
        broadcastLobbyStats();
      }
      ws.send(JSON.stringify({ type: 'left_room', stats: roomManager.getStats() }));
      return;
    }

    if (msg.type === 'join' || msg.type === 'rejoin') {
      if (currentRoom && currentRoom.id !== msg.roomCode) {
        roomManager.leaveRoom(currentRoom.id, playerId);
        roomManager.broadcastState(currentRoom);
        currentRoom = null;
        ws.inRoom = false;
      }

      const res = roomManager.joinRoom({
        gameType: msg.gameType,
        mode: msg.type === 'rejoin' ? 'rejoin' : msg.mode || 'public',
        roomCode: msg.roomCode,
        playerId,
        ws,
        name: msg.name,
        color: msg.color,
        sessionToken: msg.sessionToken,
        variant: msg.variant,
        munchkinExpansions: msg.munchkinExpansions,
        bangMode: msg.bangMode,
        codenamesMode: msg.codenamesMode,
        hitsterPacks: msg.hitsterPacks,
        hitsterConfig: msg.hitsterConfig,
        targetSeats: msg.targetSeats,
        aiDifficulty: msg.aiDifficulty,
        turnTimerSec: msg.turnTimerSec,
        spectate: Boolean(msg.spectate)
      });

      if (!res.ok) {
        if (msg.type === 'rejoin') {
          ws.send(JSON.stringify({ type: 'rejoin_failed' }));
        } else {
          ws.send(JSON.stringify({ type: 'error', error: res.error }));
        }
        return;
      }

      currentRoom = res.room;
      ws.inRoom = true;
      if (msg.mode === 'create' && !res.rejoined) {
        analytics.recordRoomCreated(currentRoom.gameType);
      }
      if ((msg.mode === 'solo' || msg.mode === 'local') && !res.rejoined && currentRoom.game.phase !== 'lobby') {
        const humans = (currentRoom.game.players || []).filter((p) => !p.isAI).length;
        analytics.recordGameStarted(currentRoom.gameType, Math.max(1, humans), (currentRoom.game.players || []).length);
      }

      ws.send(
        JSON.stringify({
          type: 'joined',
          gameType: currentRoom.gameType,
          playerId,
          roomId: currentRoom.id,
          seatIndex: res.seatIndex,
          rejoined: res.rejoined,
          spectator: Boolean(res.spectator),
          state: roomManager.getStatePayloadFor(currentRoom, playerId),
          events: currentRoom.game.drainEvents()
        })
      );
      roomManager.broadcastState(currentRoom);
      broadcastLobbyStats();
      return;
    }

    if (!currentRoom) return;
    // Guard against stale room reference if player was kicked by host
    if (!currentRoom.clients.has(playerId) && !currentRoom.spectators.has(playerId)) {
      currentRoom = null;
      ws.inRoom = false;
      return;
    }
    const game = currentRoom.game;
    let res = null;

    if (msg.type === 'chat') {
      const spec = currentRoom.spectators?.get(playerId);
      const chatMsg = spec
        ? { id: Date.now() + Math.random(), sender: `👁️ ${spec.name}`, color: '#94a3b8', text: String(msg.text || '').trim().slice(0, 140), ts: Date.now() }
        : game.addChat(playerId, msg.text);
      if (chatMsg && chatMsg.text) {
        if (spec && Array.isArray(game.chat)) {
          game.chat.push(chatMsg);
          if (game.chat.length > 50) game.chat.shift();
        }
        roomManager.broadcast(currentRoom, { type: 'chat', message: chatMsg });
      }
      return;
    }

    if (msg.type === 'reaction') {
      const allowed = ['👏', '🔥', '😂', '😱', '🎲', '❤️'];
      const emoji = String(msg.emoji || '');
      if (!allowed.includes(emoji)) return;
      const now = Date.now();
      if (ws.lastReactionAt && now - ws.lastReactionAt < 700) return;
      ws.lastReactionAt = now;
      const pl = (game.players || []).find((p) => p.id === playerId);
      const spec = currentRoom.spectators?.get(playerId);
      roomManager.broadcast(currentRoom, {
        type: 'reaction',
        seatIndex: pl ? pl.seatIndex : -1,
        sender: pl ? pl.name : spec ? `👁️ ${spec.name}` : 'Jugador',
        color: pl ? pl.color : '#94a3b8',
        emoji
      });
      return;
    }

    // Spectators can only chat, react, or leave!
    if (currentRoom.spectators?.has(playerId)) {
      ws.send(JSON.stringify({ type: 'error', error: 'Estás en Modo Espectador (solo observación y chat).' }));
      return;
    }

    if (msg.type === 'set_room_config') {
      res = roomManager.setRoomConfig(currentRoom, playerId, {
        targetSeats: msg.targetSeats,
        aiDifficulty: msg.aiDifficulty,
        turnTimerSec: msg.turnTimerSec
      });
    } else if (msg.type === 'switch_game') {
      const sw = roomManager.switchRoomGame(currentRoom, playerId, msg.gameType);
      if (!sw.ok) {
        ws.send(JSON.stringify({ type: 'toast', level: 'error', text: sw.error }));
      } else {
        roomManager.broadcastRoomSwitched(currentRoom);
        broadcastLobbyStats();
      }
      return;
    } else if (msg.type === 'kick_player') {
      const kr = roomManager.kickPlayer(currentRoom, playerId, msg.targetPlayerId);
      if (!kr.ok) {
        ws.send(JSON.stringify({ type: 'toast', level: 'error', text: kr.error }));
      } else {
        if (kr.kickedWs && kr.kickedWs.readyState === 1) {
          kr.kickedWs.inRoom = false;
          kr.kickedWs.send(
            JSON.stringify({
              type: 'kicked',
              text: 'El anfitrión te ha retirado de la mesa.',
              stats: roomManager.getStats()
            })
          );
        }
        roomManager.broadcastState(currentRoom);
        broadcastLobbyStats();
      }
      return;
    } else if (msg.type === 'transfer_host') {
      res = roomManager.transferHost(currentRoom, playerId, msg.targetPlayerId);
    } else if (msg.type === 'move_seat') {
      res = roomManager.movePlayerSeat(currentRoom, playerId, msg.fromIndex, msg.toIndex);
    } else if (msg.type === 'start_game') {
      const defaultTotal = currentRoom.gameType === 'hitster'
        ? game.targetPlayers || 4
        : currentRoom.targetSeats || GAMES_REGISTRY[currentRoom.gameType]?.defaultBotsTotal || 4;
      const totalSeats = Number(msg.totalSeats) || defaultTotal;
      res = game.startGame(playerId, msg.fillWithBots !== false, totalSeats);
      if (res && res.ok) {
        currentRoom.turnKey = '';
        currentRoom.turnDeadlineAt = null;
        currentRoom.matchStartedAt = Date.now();
        const humans = (game.players || []).filter((p) => !p.isAI).length;
        analytics.recordGameStarted(currentRoom.gameType, humans, (game.players || []).length || totalSeats);
      }
    } else if (currentRoom.gameType === 'virus') {
      if (msg.type === 'virus_play') res = game.playCard(playerId, msg.cardUid, msg.params || {});
      else if (msg.type === 'virus_discard') res = game.discardHand(playerId, msg.uids || []);
      else return;
    } else if (currentRoom.gameType === 'munchkin') {
      if (msg.type === 'munchkin_set_expansions') res = game.setExpansions(playerId, msg.expansions || []);
      else if (msg.type === 'munchkin_kick_door') res = game.kickDoor(playerId);
      else if (msg.type === 'munchkin_play') res = game.playCard(playerId, msg.cardUid, msg.targetSide || 'hero');
      else if (msg.type === 'munchkin_unequip') res = game.unequipCard(playerId, msg.cardUid);
      else if (msg.type === 'munchkin_sell') res = game.sellCardForLevel(playerId, msg.cardUid);
      else if (msg.type === 'munchkin_win_combat') res = game.resolveCombat(playerId);
      else if (msg.type === 'munchkin_run') res = game.runAway(playerId);
      else if (msg.type === 'munchkin_loot') res = game.lootRoom(playerId);
      else return;
    } else if (currentRoom.gameType === 'bang') {
      if (msg.type === 'bang_set_mode') res = game.setMode(playerId, msg.mode);
      else if (msg.type === 'bang_play_card') res = game.playCard(playerId, msg.cardUid, msg.targetSeat);
      else if (msg.type === 'bang_end_turn') res = game.endCardTurn(playerId);
      else if (msg.type === 'bang_roll') res = game.rollBangDice(playerId);
      else if (msg.type === 'bang_toggle_die') res = game.toggleBangDie(playerId, msg.dieIndex);
      else if (msg.type === 'bang_resolve_dice') res = game.resolveBangDice(playerId);
      else if (msg.type === 'bang_assign_die') res = game.assignBangDieTarget(playerId, msg.targetSeat, Boolean(msg.doubleWithBeer));
      else if (msg.type === 'bang_toggle_bart') res = game.toggleBartShield(playerId);
      else return;
    } else if (currentRoom.gameType === 'sushigo') {
      if (msg.type === 'sushi_pick') res = game.pickCard(playerId, msg.cardUid, msg.secondCardUid || null);
      else return;
    } else if (currentRoom.gameType === 'forbiddenisland') {
      if (msg.type === 'island_move') res = game.movePlayer(playerId, msg.tileId);
      else if (msg.type === 'island_shore') res = game.shoreUp(playerId, msg.tileId);
      else if (msg.type === 'island_give') res = game.giveCard(playerId, msg.cardUid, msg.targetSeat);
      else if (msg.type === 'island_capture') res = game.captureTreasure(playerId);
      else if (msg.type === 'island_special') res = game.useSpecialCard(playerId, msg.cardUid, msg.tileId);
      else if (msg.type === 'island_end_turn') res = game.endTurn(playerId);
      else return;
    } else if (currentRoom.gameType === 'hitster') {
      if (msg.type === 'hitster_set_packs') res = game.setPacks(playerId, msg.packs || []);
      else if (msg.type === 'hitster_set_config') res = game.setConfig(playerId, msg.config || {});
      else if (msg.type === 'hitster_join_team') res = game.setPlayerTeam(playerId, msg.targetPlayerId || playerId, msg.teamId);
      else if (msg.type === 'hitster_ready_turn') res = game.readyTurn(playerId);
      else if (msg.type === 'hitster_place') res = game.placeSong(playerId, msg.slotIndex);
      else if (msg.type === 'hitster_skip') res = game.spendTokenSkip(playerId);
      else if (msg.type === 'hitster_buy_card') res = game.spendTokenBuyCard(playerId);
      else return;
    } else if (currentRoom.gameType === 'awkwardguests') {
      if (msg.type === 'guests_investigate') res = game.investigate(playerId, msg.topic, msg.targetSeat);
      else if (msg.type === 'guests_solve') res = game.solveCrime(playerId, msg.killerId, msg.weaponId, msg.motiveId);
      else return;
    } else if (currentRoom.gameType === 'splendor') {
      if (msg.type === 'splendor_take_gems') res = game.takeGems(playerId, msg.colors || []);
      else if (msg.type === 'splendor_buy') res = game.buyCard(playerId, msg.tier, msg.indexOrUid, Boolean(msg.fromReserved));
      else if (msg.type === 'splendor_reserve') res = game.reserveCard(playerId, msg.tier, msg.index);
      else return;
    } else if (currentRoom.gameType === 'codenames') {
      if (msg.type === 'codenames_set_mode') res = game.setMode(playerId, msg.mode);
      else if (msg.type === 'codenames_clue') res = game.giveClue(playerId, msg.word, msg.count);
      else if (msg.type === 'codenames_guess') res = game.guessCard(playerId, msg.cardIndex);
      else if (msg.type === 'codenames_end') res = game.endGuessing(playerId);
      else if (msg.type === 'codenames_toggle_role') res = game.toggleRole(playerId);
      else return;
    } else if (currentRoom.gameType === 'explodingkittens') {
      if (msg.type === 'ek_play') res = game.playCard(playerId, msg.cardUid, msg.targetSeat);
      else if (msg.type === 'ek_draw') res = game.drawCard(playerId);
      else if (msg.type === 'ek_insert') res = game.insertKitten(playerId, msg.depth);
      else return;
    } else if (currentRoom.gameType === 'dixit') {
      if (msg.type === 'dixit_clue') res = game.giveClue(playerId, msg.cardId, msg.clue);
      else if (msg.type === 'dixit_submit') res = game.submitDecoy(playerId, msg.cardId);
      else if (msg.type === 'dixit_vote') res = game.voteCard(playerId, msg.cardId);
      else return;
    } else if (currentRoom.gameType === 'mus') {
      if (msg.type === 'mus_action') res = game.musAction(playerId, msg.action, msg.payload || {});
      else return;
    } else if (currentRoom.gameType === 'parchis') {
      if (msg.type === 'parchis_roll') res = game.rollDie(playerId);
      else if (msg.type === 'parchis_move') res = game.movePawn(playerId, msg.pawnIdx);
      else return;
    } else if (currentRoom.gameType === 'domino') {
      if (msg.type === 'domino_play') res = game.playTile(playerId, msg.tileUid, msg.side);
      else if (msg.type === 'domino_draw') res = game.drawOrPass(playerId);
      else return;
    } else if (currentRoom.gameType === 'oca') {
      if (msg.type === 'oca_roll') res = game.roll(playerId);
      else return;
    } else if (currentRoom.gameType === 'continental') {
      if (msg.type === 'cont_draw') res = game.drawCard(playerId, Boolean(msg.fromDiscard));
      else if (msg.type === 'cont_meld') res = game.tryMeld(playerId);
      else if (msg.type === 'cont_layoff') res = game.layoffCard(playerId, msg.cardUid, msg.meldId);
      else if (msg.type === 'cont_discard') res = game.discardCard(playerId, msg.cardUid);
      else return;
    } else if (currentRoom.gameType === 'kaboom') {
      if (msg.type === 'kab_rescue') res = game.rescueDino(playerId, msg.cardUid);
      else if (msg.type === 'kab_action') res = game.playActionCard(playerId, msg.cardUid, msg.params || {});
      else if (msg.type === 'kab_draw') res = game.drawFromDeck(playerId);
      else if (msg.type === 'kab_react') res = game.resolveThreat(playerId, msg.params || {});
      else if (msg.type === 'kab_discard_excess') res = game.discardExcess(playerId, msg.cardUid);
      else if (msg.type === 'kab_end_turn') res = game.endTurn(playerId);
      else return;
    } else if (currentRoom.gameType === 'impostor') {
      if (msg.type === 'imp_clue') res = game.giveClue(playerId, msg.text);
      else if (msg.type === 'imp_vote') res = game.castVote(playerId, msg.suspectSeat);
      else if (msg.type === 'imp_guess') res = game.impostorGuess(playerId, msg.word);
      else return;
    } else if (currentRoom.gameType === 'sevenwonders') {
      if (msg.type === 'sw_pick') res = game.pickCard(playerId, msg.cardUid, msg.action || 'build');
      else return;
    } else if (currentRoom.gameType === 'citadels') {
      if (msg.type === 'cit_pick_role') res = game.pickRole(playerId, msg.rank);
      else if (msg.type === 'cit_income') res = game.takeIncome(playerId, msg.choice || 'gold');
      else if (msg.type === 'cit_power') res = game.useRolePower(playerId, msg.params || {});
      else if (msg.type === 'cit_build') res = game.buildDistrict(playerId, msg.cardUid);
      else if (msg.type === 'cit_end') res = game.endTurn(playerId);
      else return;
    } else if (currentRoom.gameType === 'kingoftokyo') {
      // === KING OF TOKYO ACTIONS ===
      switch (msg.type) {
        case 'kot_roll':
          res = game.rollDice(playerId);
          break;
        case 'kot_toggle_keep':
          res = game.toggleKeepDie(playerId, msg.dieIndex);
          break;
        case 'kot_resolve':
          res = game.resolveDice(playerId);
          break;
        case 'kot_yield':
          res = game.decideYield(playerId, Boolean(msg.yieldTokyo));
          break;
        case 'kot_buy':
          res = game.buyCard(playerId, msg.marketIndex);
          break;
        case 'kot_sweep':
          res = game.sweepMarket(playerId);
          break;
        case 'kot_end_turn':
          res = game.endTurn(playerId);
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'catan') {
      // === CATAN ACTIONS ===
      switch (msg.type) {
        case 'catan_roll':
          res = game.rollDice(playerId);
          break;
        case 'catan_settlement':
          res = game.placeSettlement(playerId, msg.vertexId);
          break;
        case 'catan_road':
          res = game.placeRoad(playerId, msg.edgeId);
          break;
        case 'catan_city':
          res = game.upgradeCity(playerId, msg.vertexId);
          break;
        case 'catan_robber':
          res = game.moveRobber(playerId, msg.hexId);
          break;
        case 'catan_trade':
          res = game.tradeBank(playerId, msg.giveRes, msg.getRes);
          break;
        case 'catan_buy_dev':
          res = game.buyDevCard(playerId);
          break;
        case 'catan_play_dev':
          res = game.playDevCard(playerId, msg.cardType, msg.extraRes);
          break;
        case 'catan_end_turn':
          res = game.endTurn(playerId);
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'iberia') {
      // === TICKET TO RIDE: IBERIA ACTIONS ===
      switch (msg.type) {
        case 'iberia_draw_card':
          res = game.drawTrainCard(playerId, msg.slotIndex);
          break;
        case 'iberia_claim_route':
          res = game.claimRoute(playerId, msg.routeId, msg.preferredColor);
          break;
        case 'iberia_draw_tickets':
          res = game.drawTickets(playerId);
          break;
        case 'iberia_keep_tickets':
          res = game.keepTickets(playerId, msg.keptIds || []);
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'deadofwinter') {
      // === DEAD OF WINTER ACTIONS ===
      switch (msg.type) {
        case 'dow_move':
          res = game.moveSurvivor(playerId, msg.survivorId, msg.targetLocId, Boolean(msg.useFuel));
          break;
        case 'dow_attack':
          res = game.attackZombie(playerId, msg.survivorId, msg.dieIndex);
          break;
        case 'dow_search':
          res = game.searchLocation(playerId, msg.survivorId, msg.dieIndex);
          break;
        case 'dow_barricade':
          res = game.buildBarricade(playerId, msg.survivorId, msg.dieIndex);
          break;
        case 'dow_clean':
          res = game.cleanWaste(playerId, msg.survivorId, msg.dieIndex);
          break;
        case 'dow_use_card':
          res = game.useItemCard(playerId, msg.cardUid, msg.survivorId);
          break;
        case 'dow_contribute_crisis':
          res = game.contributeCrisis(playerId, msg.cardUid);
          break;
        case 'dow_crossroad_choice':
          res = game.resolveCrossroad(playerId, msg.choice);
          break;
        case 'dow_end_turn':
          res = game.endTurn(playerId);
          break;
        case 'dow_next_round':
          res = game.continueNextRound();
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'camelup') {
      // === CAMEL UP ACTIONS ===
      switch (msg.type) {
        case 'camel_roll':
          res = game.rollPyramid(playerId);
          break;
        case 'camel_leg_bet':
          res = game.takeLegBet(playerId, msg.camelId);
          break;
        case 'camel_place_tile':
          res = game.placeDesertTile(playerId, msg.spaceIndex, msg.tileType);
          break;
        case 'camel_overall_bet':
          res = game.placeOverallBet(playerId, msg.targetType, msg.camelId);
          break;
        case 'camel_next_leg':
          res = game.continueNextLeg();
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'powerhungrypets') {
      // === POWER HUNGRY PETS ACTIONS ===
      if (msg.type === 'pets_play') {
        res = game.playCard(playerId, msg.cardUid, msg.targetSeat, msg.guessValue);
      } else if (msg.type === 'pets_mouse_place') {
        res = game.resolveMouseTrapper(playerId, msg.depthFromTop);
      } else if (msg.type === 'pets_digger_decide') {
        res = game.resolveGraveDigger(playerId, Boolean(msg.doSwap));
      } else if (msg.type === 'pets_next_round') {
        res = game.continueNextRound();
      } else {
        return;
      }
    } else if (currentRoom.gameType === 'littletavern') {
      // === LITTLE TAVERN ACTIONS ===
      switch (msg.type) {
        case 'tavern_draw':
          res = game.drawGuest(playerId);
          break;
        case 'tavern_place':
          res = game.placeGuest(playerId, msg.targetSeat);
          break;
        case 'tavern_event':
          res = game.useEvent(playerId, msg.params || {});
          break;
        case 'tavern_next_round':
          res = game.continueNextRound(playerId);
          break;
        default:
          return;
      }
    } else if (currentRoom.gameType === 'fujiflush') {
      // === FUJI FLUSH ACTIONS ===
      if (msg.type === 'fuji_play') {
        res = game.playCard(playerId, msg.cardUid);
      } else {
        return;
      }
    } else if (currentRoom.gameType === 'trio') {
      // === TRIO ACTIONS ===
      switch (msg.type) {
        case 'trio_set_variant':
          res = game.setVariant(playerId, msg.variant);
          break;
        case 'trio_reveal_center':
          res = game.revealCenter(playerId, msg.centerIndex);
          break;
        case 'trio_reveal_hand':
          res = game.revealHand(playerId, msg.targetSeat, msg.side);
          break;
        default:
          return;
      }
    } else {
      // === MACHI KORO 2 ACTIONS ===
      switch (msg.type) {
        case 'roll':
          res = game.rollDice(playerId, Number(msg.diceCount) || 1);
          break;
        case 'keep_roll':
          res = game.keepRoll(playerId);
          break;
        case 'swap':
          res = game.performSwap(playerId, msg.myCardId, Number(msg.targetSeat), msg.theirCardId, Boolean(msg.skip));
          break;
        case 'buy':
          res = game.buyCard(playerId, msg.rowKey, msg.cardId);
          break;
        case 'pass':
          res = game.passBuy(playerId);
          break;
        default:
          return;
      }
    }

    if (res && !res.ok) {
      ws.send(JSON.stringify({ type: 'toast', level: 'error', text: res.error }));
    } else if (res && res.ok) {
      roomManager.broadcastState(currentRoom);
      if (msg.type === 'start_game') broadcastLobbyStats();
    }
  });

  ws.on('close', () => {
    analytics.recordWsDisconnect();
    if (currentRoom) {
      const room = currentRoom;
      roomManager.leaveRoom(room.id, playerId);
      if (room.clients.size > 0) {
        roomManager.broadcastState(room);
      }
      broadcastLobbyStats();
    }
  });
});

// 15s keep-alive ping
const pingTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 15000);

// Tick AI, turn timers & timed transitions smoothly (450ms cadence)
const tickTimer = setInterval(() => {
  roomManager.stepAllAIAndCleanup();
}, 450);

async function startServer() {
  await analytics.init();
  server.listen(PORT, HOST, () => {
    console.log(`🎲 Tabletop Ander Games server running on http://${HOST}:${PORT}`);
  });
}

startServer();

let shuttingDown = false;
async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`🛑 Received ${signal}, flushing analytics...`);
  clearInterval(pingTimer);
  clearInterval(tickTimer);
  try {
    await analytics.flushAsync({ force: false, timeoutMs: 4500 });
  } catch {
    // Best-effort flush
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
