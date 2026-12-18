import { MachiKoroGame } from './MachiKoroGame.js';
import { TrioGame } from './TrioGame.js';
import { FujiFlushGame } from './FujiFlushGame.js';
import { LittleTavernGame } from './LittleTavernGame.js';
import { PowerHungryPetsGame } from './PowerHungryPetsGame.js';
import { CamelUpGame } from './CamelUpGame.js';
import { DeadOfWinterGame } from './DeadOfWinterGame.js';
import { CatanGame } from './CatanGame.js';
import { IberiaGame } from './IberiaGame.js';
import { KingOfTokyoGame } from './KingOfTokyoGame.js';
import { VirusGame } from './VirusGame.js';
import { MunchkinGame } from './MunchkinGame.js';
import { BangGame } from './BangGame.js';
import { SushiGoGame } from './SushiGoGame.js';
import { ForbiddenIslandGame } from './ForbiddenIslandGame.js';
import { HitsterGame } from './HitsterGame.js';
import { AwkwardGuestsGame } from './AwkwardGuestsGame.js';
import { SplendorGame } from './SplendorGame.js';
import { CodenamesGame } from './CodenamesGame.js';
import { ExplodingKittensGame } from './ExplodingKittensGame.js';
import { DixitGame } from './DixitGame.js';
import { MusGame } from './MusGame.js';
import { ParchisGame } from './ParchisGame.js';
import { DominoGame } from './DominoGame.js';
import { OcaGame } from './OcaGame.js';
import { ContinentalGame } from './ContinentalGame.js';
import { KaboomGame } from './KaboomGame.js';
import { ImpostorGame } from './ImpostorGame.js';
import { SevenWondersGame } from './SevenWondersGame.js';
import { CitadelsGame } from './CitadelsGame.js';
import { GAMES_REGISTRY, inferGameTypeFromRoomCode } from '../shared/gamesRegistry.js';

const EMPTY_PRIVATE_TTL_MS = 5 * 60 * 1000;

function generateRoomCode(gameType) {
  const prefix = GAMES_REGISTRY[gameType]?.codePrefix || 'TAG-';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function createGameInstance(gameType, roomId, isPublic) {
  if (gameType === 'trio') return new TrioGame(roomId, isPublic);
  if (gameType === 'fujiflush') return new FujiFlushGame(roomId, isPublic);
  if (gameType === 'littletavern') return new LittleTavernGame(roomId, isPublic);
  if (gameType === 'powerhungrypets') return new PowerHungryPetsGame(roomId, isPublic);
  if (gameType === 'camelup') return new CamelUpGame(roomId, isPublic);
  if (gameType === 'deadofwinter') return new DeadOfWinterGame(roomId, isPublic);
  if (gameType === 'catan') return new CatanGame(roomId, isPublic);
  if (gameType === 'iberia') return new IberiaGame(roomId, isPublic);
  if (gameType === 'kingoftokyo') return new KingOfTokyoGame(roomId, isPublic);
  if (gameType === 'virus') return new VirusGame(roomId, isPublic);
  if (gameType === 'munchkin') return new MunchkinGame(roomId, isPublic);
  if (gameType === 'bang') return new BangGame(roomId, isPublic);
  if (gameType === 'sushigo') return new SushiGoGame(roomId, isPublic);
  if (gameType === 'forbiddenisland') return new ForbiddenIslandGame(roomId, isPublic);
  if (gameType === 'hitster') return new HitsterGame(roomId, isPublic);
  if (gameType === 'awkwardguests') return new AwkwardGuestsGame(roomId, isPublic);
  if (gameType === 'splendor') return new SplendorGame(roomId, isPublic);
  if (gameType === 'codenames') return new CodenamesGame(roomId, isPublic);
  if (gameType === 'explodingkittens') return new ExplodingKittensGame(roomId, isPublic);
  if (gameType === 'dixit') return new DixitGame(roomId, isPublic);
  if (gameType === 'mus') return new MusGame(roomId, isPublic);
  if (gameType === 'parchis') return new ParchisGame(roomId, isPublic);
  if (gameType === 'domino') return new DominoGame(roomId, isPublic);
  if (gameType === 'oca') return new OcaGame(roomId, isPublic);
  if (gameType === 'continental') return new ContinentalGame(roomId, isPublic);
  if (gameType === 'kaboom') return new KaboomGame(roomId, isPublic);
  if (gameType === 'impostor') return new ImpostorGame(roomId, isPublic);
  if (gameType === 'sevenwonders') return new SevenWondersGame(roomId, isPublic);
  if (gameType === 'citadels') return new CitadelsGame(roomId, isPublic);
  const mk = new MachiKoroGame(roomId, isPublic);
  mk.gameType = 'machikoro2';
  return mk;
}

export class RoomManager {
  constructor(options = {}) {
    this.rooms = new Map(); // roomId -> { id, gameType, game, clients: Map<playerId, ws>, emptySince }
    this.onGameCompleted = typeof options.onGameCompleted === 'function' ? options.onGameCompleted : null;
    for (const gameId of Object.keys(GAMES_REGISTRY)) {
      this.ensurePublicRoom(gameId);
    }
  }

  makeRoomRecord(id, type, isPublic) {
    const def = GAMES_REGISTRY[type] || GAMES_REGISTRY.machikoro2;
    const game = createGameInstance(type, id, isPublic);
    game.aiDifficulty = 'normal';
    return {
      id,
      gameType: type,
      game,
      clients: new Map(),
      spectators: new Map(), // playerId -> { ws, name }
      targetSeats: def.defaultBotsTotal || 4,
      aiDifficulty: 'normal', // 'easy' | 'normal' | 'hard'
      turnTimerSec: 0,        // 0 (off) | 30 | 60
      turnKey: '',
      turnDeadlineAt: null,
      lastAiStepAt: 0,
      emptySince: null,
      matchStartedAt: null,
      sessionScores: {},       // key -> { key, name, color, isAI, wins, gamesPlayed }
      sessionGamesPlayed: 0,
      lastFinishedSig: ''
    };
  }

  ensurePublicRoom(gameType = 'machikoro2') {
    const type = GAMES_REGISTRY[gameType] ? gameType : 'machikoro2';
    const maxP = GAMES_REGISTRY[type].maxPlayers;

    // 1. Prefer an open public lobby for this game
    for (const room of this.rooms.values()) {
      if (room.gameType === type && room.game.isPublic && room.game.phase === 'lobby' && room.game.players.length < maxP) {
        return room;
      }
    }
    // 2. Otherwise join an ongoing public table of this game with an AI seat available
    for (const room of this.rooms.values()) {
      if (room.gameType === type && room.game.isPublic && room.game.phase !== 'finished' && room.game.players.some((p) => p.isAI)) {
        return room;
      }
    }
    // 3. Create a fresh public table for this game
    const codePrefix = GAMES_REGISTRY[type]?.codePrefix || 'TAG-';
    const basePrefix = type === 'trio' ? 'TRIO-' : `${codePrefix}MESA-`;
    let idx = 1;
    while (this.rooms.has(`${basePrefix}${idx}`)) idx++;
    const id = `${basePrefix}${idx}`;
    const room = this.makeRoomRecord(id, type, true);
    this.rooms.set(id, room);
    return room;
  }

  createPrivateRoom(gameType = 'machikoro2') {
    const type = GAMES_REGISTRY[gameType] ? gameType : 'machikoro2';
    let code = generateRoomCode(type);
    while (this.rooms.has(code)) {
      code = generateRoomCode(type);
    }
    const room = this.makeRoomRecord(code, type, false);
    this.rooms.set(code, room);
    return room;
  }

  setRoomConfig(room, requesterId, { targetSeats, aiDifficulty, turnTimerSec } = {}) {
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (room.game.phase !== 'lobby' && room.game.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar la configuración antes de iniciar la partida.' };
    }
    if (requesterId && room.game.hostPlayerId && requesterId !== room.game.hostPlayerId && room.game.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede cambiar la configuración de la mesa.' };
    }
    const def = GAMES_REGISTRY[room.gameType] || {};
    const minP = def.minPlayers || 2;
    const maxP = def.maxPlayers || 4;
    const humanCount = (room.game.players || []).filter((p) => !p.isAI).length;

    if (targetSeats !== undefined && targetSeats !== null) {
      const n = Math.max(minP, Math.min(maxP, Math.max(humanCount, Number(targetSeats) || def.defaultBotsTotal || 4)));
      room.targetSeats = n;
    }
    if (aiDifficulty && ['easy', 'normal', 'hard'].includes(aiDifficulty)) {
      room.aiDifficulty = aiDifficulty;
      room.game.aiDifficulty = aiDifficulty;
    }
    if (turnTimerSec !== undefined && turnTimerSec !== null) {
      const t = [0, 30, 60].includes(Number(turnTimerSec)) ? Number(turnTimerSec) : 0;
      room.turnTimerSec = t;
    }
    room.game.lastActivity = Date.now();
    return { ok: true };
  }

  // === HOST WAITING-ROOM CONTROLS (KICK, TRANSFER HOST, REORDER SEATS) ===

  kickPlayer(room, requesterId, targetPlayerId) {
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (room.game.phase !== 'lobby') {
      return { ok: false, error: 'Solo puedes expulsar jugadores en la sala de espera.' };
    }
    if (!requesterId || room.game.hostPlayerId !== requesterId) {
      return { ok: false, error: 'Solo el anfitrión puede expulsar jugadores.' };
    }
    if (!targetPlayerId || targetPlayerId === requesterId) {
      return { ok: false, error: 'No puedes expulsarte a ti mismo.' };
    }
    const idx = (room.game.players || []).findIndex((p) => p.id === targetPlayerId);
    if (idx < 0) return { ok: false, error: 'Jugador no encontrado en la mesa.' };
    const [removed] = room.game.players.splice(idx, 1);
    room.game.players.forEach((p, i) => {
      p.seatIndex = i;
    });
    const kickedWs = room.clients.get(targetPlayerId) || null;
    room.clients.delete(targetPlayerId);
    if (typeof room.game.pushLog === 'function') {
      room.game.pushLog(`🚪 ${removed.name} fue retirado de la mesa por el anfitrión.`, '#f87171');
    }
    room.game.lastActivity = Date.now();
    return { ok: true, kickedWs, kickedName: removed.name };
  }

  transferHost(room, requesterId, targetPlayerId) {
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!requesterId || room.game.hostPlayerId !== requesterId) {
      return { ok: false, error: 'Solo el anfitrión actual puede ceder la corona.' };
    }
    if (!targetPlayerId || targetPlayerId === requesterId) {
      return { ok: false, error: 'Ya eres el anfitrión de la mesa.' };
    }
    const target = (room.game.players || []).find((p) => p.id === targetPlayerId && !p.isAI);
    if (!target) return { ok: false, error: 'El nuevo anfitrión debe ser un jugador humano en la mesa.' };
    room.game.hostPlayerId = target.id;
    if (typeof room.game.pushLog === 'function') {
      room.game.pushLog(`👑 ${target.name} es ahora el anfitrión de la mesa.`, '#facc15');
    }
    room.game.lastActivity = Date.now();
    return { ok: true, newHostName: target.name };
  }

  movePlayerSeat(room, requesterId, fromIndex, toIndex) {
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (room.game.phase !== 'lobby') {
      return { ok: false, error: 'Solo puedes reordenar asientos en la sala de espera.' };
    }
    if (!requesterId || room.game.hostPlayerId !== requesterId) {
      return { ok: false, error: 'Solo el anfitrión puede cambiar el orden de asientos.' };
    }
    const players = room.game.players || [];
    const a = Number(fromIndex);
    const b = Number(toIndex);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= players.length || b >= players.length || a === b) {
      return { ok: false, error: 'Movimiento de asiento inválido.' };
    }
    const tmp = players[a];
    players[a] = players[b];
    players[b] = tmp;
    players.forEach((p, i) => {
      p.seatIndex = i;
    });
    room.game.lastActivity = Date.now();
    return { ok: true };
  }

  // === GAME NIGHT: SESSION SCOREBOARD & SWITCH GAME IN SAME ROOM ===

  extractWinningSeats(room) {
    const g = room.game;
    const winSeats = new Set();
    if (!g || g.phase !== 'finished') return winSeats;

    if (Array.isArray(g.winnerSeats) && g.winnerSeats.length > 0) {
      for (const s of g.winnerSeats) {
        if (typeof s === 'number' && s >= 0) winSeats.add(s);
      }
      return winSeats;
    }
    if (room.gameType === 'forbiddenisland') {
      if (g.coopWon) {
        for (const p of g.players || []) winSeats.add(p.seatIndex);
      }
      return winSeats;
    }
    if (room.gameType === 'hitster' && g.teamMode && g.winnerTeamId) {
      for (const p of g.players || []) {
        if (p.teamId === g.winnerTeamId) winSeats.add(p.seatIndex);
      }
      return winSeats;
    }
    if (room.gameType === 'mus') {
      const winPair = typeof g.winnerSeat === 'number' ? g.winnerSeat : g.pairScores?.[0] >= g.pairScores?.[1] ? 0 : 1;
      for (const p of g.players || []) {
        if (p.pair === winPair) winSeats.add(p.seatIndex);
      }
      return winSeats;
    }
    if (room.gameType === 'codenames') {
      const reason = String(g.winReason || '').toLowerCase();
      const winTeam = reason.includes('azul') ? 'blue' : reason.includes('rojo') ? 'red' : null;
      if (winTeam) {
        for (const p of g.players || []) {
          if (p.team === winTeam) winSeats.add(p.seatIndex);
        }
        return winSeats;
      }
    }
    if (typeof g.winnerSeat === 'number' && g.winnerSeat >= 0) {
      winSeats.add(g.winnerSeat);
    }
    return winSeats;
  }

  recordSessionResult(room) {
    const g = room?.game;
    if (!g) return;
    if (g.phase !== 'finished') {
      room.lastFinishedSig = '';
      return;
    }
    const sig = `${room.gameType}|${g.winReason || ''}|${g.turnNumber || 0}|${g.round || 0}|${(g.players || []).length}`;
    if (sig === room.lastFinishedSig) return;
    room.lastFinishedSig = sig;
    room.sessionGamesPlayed = (room.sessionGamesPlayed || 0) + 1;

    const winners = this.extractWinningSeats(room);
    for (const p of g.players || []) {
      const cleanName = String(p.name || 'Jugador').trim();
      const key = p.isAI ? `ai:${cleanName}` : p.sessionToken || `h:${cleanName.toLowerCase()}`;
      if (!room.sessionScores[key]) {
        room.sessionScores[key] = {
          key,
          name: cleanName,
          color: p.color || '#38bdf8',
          isAI: Boolean(p.isAI),
          wins: 0,
          gamesPlayed: 0
        };
      } else {
        room.sessionScores[key].name = cleanName;
        if (p.color) room.sessionScores[key].color = p.color;
      }
      room.sessionScores[key].gamesPlayed += 1;
      if (winners.has(p.seatIndex)) {
        room.sessionScores[key].wins += 1;
      }
    }

    if (this.onGameCompleted) {
      const humans = (g.players || []).filter((p) => !p.isAI).length;
      const total = (g.players || []).length;
      const durSec = room.matchStartedAt ? Math.round((Date.now() - room.matchStartedAt) / 1000) : 0;
      room.matchStartedAt = null;
      try {
        this.onGameCompleted(room.gameType, Math.max(1, humans), total, durSec);
      } catch {
        // Never fail game state broadcast on analytics error
      }
    }
  }

  getSessionNightPayload(room) {
    const standings = Object.values(room.sessionScores || {})
      .sort((a, b) => b.wins - a.wins || Number(a.isAI) - Number(b.isAI) || b.gamesPlayed - a.gamesPlayed)
      .slice(0, 12);
    return {
      gamesPlayed: room.sessionGamesPlayed || 0,
      standings
    };
  }

  switchRoomGame(room, requesterId, nextGameType) {
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    const nextDef = GAMES_REGISTRY[nextGameType];
    if (!nextDef) return { ok: false, error: 'Juego no reconocido.' };
    if (room.game.phase !== 'lobby' && room.game.phase !== 'finished') {
      return { ok: false, error: 'Termina la partida actual antes de cambiar de juego.' };
    }
    if (requesterId && room.game.hostPlayerId && requesterId !== room.game.hostPlayerId) {
      return { ok: false, error: 'Solo el anfitrión puede cambiar de juego en esta mesa.' };
    }

    // Make sure finished game is accounted in the session scoreboard before resetting!
    this.recordSessionResult(room);

    const prevGame = room.game;
    const prevHostId = prevGame.hostPlayerId;
    const prevChat = Array.isArray(prevGame.chat) ? prevGame.chat.slice(-50) : [];
    const humans = (prevGame.players || [])
      .filter((p) => !p.isAI && room.clients.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        sessionToken: p.sessionToken || p.id,
        connected: p.connected !== false,
        disconnectedAt: p.disconnectedAt || null
      }));

    // Ensure host is seated first if the new game has fewer max seats!
    humans.sort((a, b) => (a.id === prevHostId ? -1 : b.id === prevHostId ? 1 : 0));

    const nextGame = createGameInstance(nextGameType, room.id, prevGame.isPublic);
    nextGame.aiDifficulty = room.aiDifficulty || 'normal';
    if (Array.isArray(nextGame.chat)) {
      nextGame.chat = [...prevChat];
    }

    const overflowMoved = [];
    for (const h of humans) {
      const added = nextGame.addHumanPlayer(h.id, h.name, h.color, h.sessionToken);
      if (added.ok) {
        const seated = nextGame.players.find((p) => p.id === h.id);
        if (seated) {
          seated.connected = h.connected;
          seated.disconnectedAt = h.disconnectedAt;
        }
      } else {
        // Overflow human politely becomes spectator in the new game instead of being kicked
        const ws = room.clients.get(h.id);
        if (ws) {
          room.clients.delete(h.id);
          room.spectators.set(h.id, { ws, name: h.name });
          overflowMoved.push(h.name);
        }
      }
    }

    if (prevHostId && nextGame.players.some((p) => p.id === prevHostId)) {
      nextGame.hostPlayerId = prevHostId;
    } else if (nextGame.players[0]) {
      nextGame.hostPlayerId = nextGame.players[0].id;
    }

    room.gameType = nextGameType;
    room.game = nextGame;
    room.turnKey = '';
    room.turnDeadlineAt = null;
    room.lastFinishedSig = '';
    room.targetSeats = Math.max(
      nextDef.minPlayers || 2,
      Math.min(nextDef.maxPlayers || 4, Math.max(nextGame.players.length, nextDef.defaultBotsTotal || nextDef.minPlayers || 2))
    );

    const hostName = nextGame.players.find((p) => p.id === nextGame.hostPlayerId)?.name || 'El anfitrión';
    if (typeof nextGame.pushLog === 'function') {
      nextGame.pushLog(`🎲 Noche de Juegos: ${hostName} cambió la mesa a ${nextDef.icon} ${nextDef.name}.`, '#38bdf8');
      for (const nm of overflowMoved) {
        nextGame.pushLog(`👁️ ${nm} pasó a espectador (máx. ${nextDef.maxPlayers} jug. en ${nextDef.name}).`, '#94a3b8');
      }
    }
    return { ok: true, gameType: nextGameType, def: nextDef };
  }

  broadcastRoomSwitched(room) {
    this.syncTurnDeadline(room, Date.now());
    const events = room.game.drainEvents();
    for (const [pid, ws] of room.clients.entries()) {
      if (ws.readyState === 1) {
        const p = (room.game.players || []).find((pl) => pl.id === pid);
        ws.send(
          JSON.stringify({
            type: 'room_switched',
            gameType: room.gameType,
            roomId: room.id,
            seatIndex: p ? p.seatIndex : -1,
            spectator: false,
            state: this.getStatePayloadFor(room, pid),
            events
          })
        );
      }
    }
    for (const [spid, spec] of room.spectators.entries()) {
      if (spec.ws && spec.ws.readyState === 1) {
        spec.ws.send(
          JSON.stringify({
            type: 'room_switched',
            gameType: room.gameType,
            roomId: room.id,
            seatIndex: -1,
            spectator: true,
            state: this.getStatePayloadFor(room, spid),
            events
          })
        );
      }
    }
  }

  joinRoom({
    gameType,
    mode,
    roomCode,
    playerId,
    ws,
    name,
    color,
    sessionToken,
    variant,
    munchkinExpansions,
    bangMode,
    codenamesMode,
    hitsterPacks,
    hitsterConfig,
    targetSeats,
    aiDifficulty,
    turnTimerSec,
    spectate
  }) {
    let room = null;
    const resolvedType = GAMES_REGISTRY[gameType]
      ? gameType
      : inferGameTypeFromRoomCode(roomCode) || 'machikoro2';

    const applyHitsterOptions = (game, forceLocal = false) => {
      if (resolvedType !== 'hitster') return;
      if (Array.isArray(hitsterPacks) && hitsterPacks.length > 0) {
        game.setPacks(null, hitsterPacks);
      }
      if (hitsterConfig && typeof hitsterConfig === 'object') {
        game.setConfig(null, { ...hitsterConfig, ...(forceLocal ? { playMode: 'local' } : {}) });
      } else if (forceLocal) {
        game.setConfig(null, { playMode: 'local' });
      }
    };

    const applyUniversalConfig = (targetRoom) => {
      this.setRoomConfig(targetRoom, null, { targetSeats, aiDifficulty, turnTimerSec });
    };

    if (mode === 'create' || mode === 'solo' || mode === 'local') {
      room = this.createPrivateRoom(resolvedType);
      if (resolvedType === 'trio' && variant === 'spicy') {
        room.game.variant = 'spicy';
      }
      if (resolvedType === 'munchkin' && Array.isArray(munchkinExpansions)) {
        room.game.setExpansions(null, munchkinExpansions);
      }
      if (resolvedType === 'bang' && bangMode) {
        room.game.setMode(null, bangMode);
      }
      if (resolvedType === 'codenames' && codenamesMode) {
        room.game.setMode(null, codenamesMode);
      }
      applyHitsterOptions(room.game, mode === 'local');
      applyUniversalConfig(room);
    } else if ((mode === 'private' || mode === 'rejoin' || mode === 'spectate') && roomCode) {
      const normalized = String(roomCode).trim().toUpperCase().replace(/\s+/g, '');
      room = this.rooms.get(normalized);
      if (!room) {
        return {
          ok: false,
          error: `No existe ninguna mesa activa con el código "${normalized}". Comprueba el código o crea una mesa nueva.`
        };
      }
    } else {
      room = this.ensurePublicRoom(resolvedType);
      // If first human joining an empty public lobby, apply their selected room config!
      if (room.game.phase === 'lobby' && room.game.players.length === 0) {
        if (resolvedType === 'trio' && variant === 'spicy') room.game.variant = 'spicy';
        if (resolvedType === 'munchkin' && Array.isArray(munchkinExpansions)) room.game.setExpansions(null, munchkinExpansions);
        if (resolvedType === 'bang' && bangMode) room.game.setMode(null, bangMode);
        if (resolvedType === 'codenames' && codenamesMode) room.game.setMode(null, codenamesMode);
        applyHitsterOptions(room.game, false);
        if (resolvedType === 'hitster') room.game.playMode = 'online';
        applyUniversalConfig(room);
      }
    }

    const cleanName = (name || 'Espectador').trim().slice(0, 18);

    // Explicit Spectator Mode!
    if (mode === 'spectate' || spectate) {
      room.spectators.set(playerId, { ws, name: cleanName });
      room.emptySince = null;
      if (typeof room.game.pushLog === 'function') {
        room.game.pushLog(`👁️ ${cleanName} entró como espectador.`, '#94a3b8');
      }
      return { ok: true, room, seatIndex: -1, rejoined: false, spectator: true };
    }

    const res = room.game.addHumanPlayer(playerId, name, color, sessionToken);
    if (!res.ok) {
      // Automatic Spectator fallback when table is full/in-progress (except rejoin attempts)!
      if (mode !== 'rejoin' && room.game.phase !== 'lobby') {
        room.spectators.set(playerId, { ws, name: cleanName });
        room.emptySince = null;
        if (typeof room.game.pushLog === 'function') {
          room.game.pushLog(`👁️ Mesa llena: ${cleanName} se une como espectador.`, '#94a3b8');
        }
        return { ok: true, room, seatIndex: -1, rejoined: false, spectator: true };
      }
      return res;
    }

    room.spectators.delete(playerId);
    for (const [oldPid, oldWs] of room.clients.entries()) {
      if (!room.game.players.some((p) => p.id === oldPid) && oldWs !== ws) {
        room.clients.delete(oldPid);
      }
    }

    room.clients.set(playerId, ws);
    room.emptySince = null;

    if (mode === 'local' && resolvedType === 'hitster') {
      room.game.playMode = 'local';
      room.game.startGame(playerId, false, room.game.targetPlayers || 4);
      room.matchStartedAt = Date.now();
    } else if (mode === 'solo') {
      const chosenTotal = resolvedType === 'hitster'
        ? room.game.targetPlayers || 4
        : room.targetSeats || GAMES_REGISTRY[room.gameType]?.defaultBotsTotal || 4;
      if (resolvedType === 'hitster') room.game.playMode = 'online';
      room.game.startGame(playerId, true, chosenTotal);
      room.matchStartedAt = Date.now();
    }

    return { ok: true, room, seatIndex: res.seatIndex, rejoined: Boolean(res.rejoined), spectator: false };
  }

  leaveRoom(roomId, playerId) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.spectators.has(playerId)) {
      room.spectators.delete(playerId);
    } else {
      room.clients.delete(playerId);
      room.game.markPlayerDisconnected(playerId);
    }

    if (room.clients.size === 0 && room.spectators.size === 0) {
      room.emptySince = Date.now();
    }
  }

  getStatePayloadFor(room, playerId) {
    const base = typeof room.game.getStateForPlayer === 'function'
      ? room.game.getStateForPlayer(playerId)
      : { gameType: room.gameType, ...room.game.getState() };
    return {
      ...base,
      roomConfig: {
        targetSeats: room.targetSeats,
        aiDifficulty: room.aiDifficulty,
        turnTimerSec: room.turnTimerSec
      },
      turnDeadlineAt: room.turnDeadlineAt,
      spectatorCount: room.spectators.size,
      isSpectator: room.spectators.has(playerId),
      sessionNight: this.getSessionNightPayload(room)
    };
  }

  broadcastState(room) {
    this.recordSessionResult(room);
    this.syncTurnDeadline(room, Date.now());
    const events = room.game.drainEvents();
    for (const [pid, ws] of room.clients.entries()) {
      if (ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: 'state',
            gameType: room.gameType,
            state: this.getStatePayloadFor(room, pid),
            events
          })
        );
      }
    }
    for (const [spid, spec] of room.spectators.entries()) {
      if (spec.ws && spec.ws.readyState === 1) {
        spec.ws.send(
          JSON.stringify({
            type: 'state',
            gameType: room.gameType,
            state: this.getStatePayloadFor(room, spid),
            events
          })
        );
      }
    }
  }

  broadcast(room, message) {
    const payload = JSON.stringify(message);
    for (const ws of room.clients.values()) {
      if (ws.readyState === 1) ws.send(payload);
    }
    for (const spec of room.spectators.values()) {
      if (spec.ws && spec.ws.readyState === 1) spec.ws.send(payload);
    }
  }

  computeTurnKey(room) {
    const g = room.game;
    if (!g || g.phase === 'lobby' || g.phase === 'finished') return '';
    return `${g.phase}|${g.turnIndex ?? ''}|${g.turnNumber ?? ''}|${g.activeTeam ?? ''}|${g.rollsUsed ?? ''}|${g.draftCursor ?? ''}|${g.pendingDiscardSeat ?? ''}`;
  }

  syncTurnDeadline(room, now) {
    const g = room.game;
    if (!room.turnTimerSec || !g || g.phase === 'lobby' || g.phase === 'finished') {
      room.turnKey = '';
      room.turnDeadlineAt = null;
      return false;
    }
    const key = this.computeTurnKey(room);
    if (key !== room.turnKey) {
      room.turnKey = key;
      room.turnDeadlineAt = now + room.turnTimerSec * 1000;
      return true;
    }
    return false;
  }

  enforceTurnTimer(room, now) {
    const g = room.game;
    if (!room.turnTimerSec || !g || g.phase === 'lobby' || g.phase === 'finished') {
      room.turnKey = '';
      room.turnDeadlineAt = null;
      return false;
    }
    if (this.syncTurnDeadline(room, now)) {
      return true;
    }
    if (room.turnDeadlineAt && now >= room.turnDeadlineAt) {
      // Auto-advance stalled human turn cleanly via temporary AI fallback!
      const active = g.players?.[g.turnIndex];
      let moved = false;
      let autoActorName = null;
      if (active && !active.isAI && typeof g.stepAI === 'function') {
        active.isAI = true;
        try {
          moved = Boolean(g.stepAI());
        } finally {
          active.isAI = false;
        }
        if (moved) autoActorName = active.name;
      }
      if (!moved && typeof g.stepAI === 'function') {
        // Simultaneous-turn, team-based, or draft-order games (Citadels draft, Codenames, Sushi Go, etc.)
        const flipped = [];
        for (const p of g.players || []) {
          if (!p.isAI) {
            p.isAI = true;
            flipped.push(p);
          }
        }
        try {
          moved = Boolean(g.stepAI());
        } finally {
          for (const p of flipped) p.isAI = false;
        }
      }
      if (moved && typeof g.pushLog === 'function') {
        g.pushLog(
          autoActorName
            ? `⏱️ Tiempo agotado (${room.turnTimerSec}s): jugada automática para ${autoActorName}.`
            : `⏱️ Tiempo agotado (${room.turnTimerSec}s): jugada automática realizada.`,
          '#f59e0b'
        );
      }
      room.turnKey = this.computeTurnKey(room);
      room.turnDeadlineAt = room.turnKey ? now + room.turnTimerSec * 1000 : null;
      return true;
    }
    return false;
  }

  stepAllAIAndCleanup() {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      const cleaned = room.game.cleanupStaleDisconnected();
      if (cleaned && (room.clients.size > 0 || room.spectators.size > 0)) {
        this.broadcastState(room);
      }

      if (room.clients.size === 0 && room.spectators.size === 0 && room.emptySince) {
        const emptyFor = now - room.emptySince;
        if (!room.game.isPublic && emptyFor > EMPTY_PRIVATE_TTL_MS) {
          this.rooms.delete(id);
          continue;
        }
        if (room.game.isPublic && room.game.phase !== 'lobby' && emptyFor > 90000) {
          const fresh = this.makeRoomRecord(room.id, room.gameType, true);
          this.rooms.set(id, fresh);
          continue;
        }
      }

      if (room.clients.size === 0 && room.spectators.size === 0) continue;

      const aiCooldown = room.aiDifficulty === 'easy' ? 1100 : room.aiDifficulty === 'hard' ? 450 : 750;
      let changed = false;
      if (now - (room.lastAiStepAt || 0) >= aiCooldown) {
        if (room.game.stepAI()) {
          room.lastAiStepAt = now;
          changed = true;
        }
      }
      if (this.enforceTurnTimer(room, now)) {
        changed = true;
      }
      if (changed) {
        this.broadcastState(room);
      }
    }
  }

  getJoinableRooms(filterGameType = null) {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.game.isPublic) continue;
      if (filterGameType && room.gameType !== filterGameType) continue;
      const maxP = GAMES_REGISTRY[room.gameType]?.maxPlayers || 4;
      const humans = room.game.getReservedHumanCount();
      const canJoin =
        (room.game.phase === 'lobby' && room.game.players.length < maxP) ||
        (room.game.phase !== 'finished' && room.game.players.some((p) => p.isAI));
      const canSpectate = room.game.phase !== 'lobby' && room.game.phase !== 'finished';
      if (!canJoin && !canSpectate && humans === 0) continue;
      let modeLabel = '';
      if (room.gameType === 'bang') modeLabel = room.game.mode === 'dice' ? '🎲 Dados' : '🃏 Cartas';
      else if (room.gameType === 'codenames') modeLabel = room.game.mode === 'pictures' ? '🖼️ Imágenes' : '📝 Palabras';
      else if (room.gameType === 'trio') modeLabel = room.game.variant === 'spicy' ? '🌶️ Picante' : '🃏 Simple';
      list.push({
        id: room.id,
        gameType: room.gameType,
        phase: room.game.phase,
        humans,
        maxPlayers: maxP,
        targetSeats: room.targetSeats,
        spectatorCount: room.spectators.size,
        modeLabel,
        canJoin,
        canSpectate
      });
    }
    return list;
  }

  getStats() {
    let totalPlayers = 0;
    const byGame = {};
    for (const gid of Object.keys(GAMES_REGISTRY)) byGame[gid] = 0;
    for (const room of this.rooms.values()) {
      const count = room.clients.size + room.spectators.size;
      totalPlayers += count;
      if (byGame[room.gameType] !== undefined) {
        byGame[room.gameType] += count;
      }
    }
    return {
      totalPlayers,
      byGame,
      activeRooms: this.rooms.size,
      publicRooms: this.getJoinableRooms()
    };
  }
}
