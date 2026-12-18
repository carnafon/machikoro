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
  constructor() {
    this.rooms = new Map(); // roomId -> { id, gameType, game, clients: Map<playerId, ws>, emptySince }
    for (const gameId of Object.keys(GAMES_REGISTRY)) {
      this.ensurePublicRoom(gameId);
    }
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
    const room = {
      id,
      gameType: type,
      game: createGameInstance(type, id, true),
      clients: new Map(),
      emptySince: null
    };
    this.rooms.set(id, room);
    return room;
  }

  createPrivateRoom(gameType = 'machikoro2') {
    const type = GAMES_REGISTRY[gameType] ? gameType : 'machikoro2';
    let code = generateRoomCode(type);
    while (this.rooms.has(code)) {
      code = generateRoomCode(type);
    }
    const room = {
      id: code,
      gameType: type,
      game: createGameInstance(type, code, false),
      clients: new Map(),
      emptySince: null
    };
    this.rooms.set(code, room);
    return room;
  }

  joinRoom({ gameType, mode, roomCode, playerId, ws, name, color, sessionToken, variant, munchkinExpansions, bangMode, codenamesMode, hitsterPacks, hitsterConfig }) {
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
    } else if ((mode === 'private' || mode === 'rejoin') && roomCode) {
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
      }
    }

    const res = room.game.addHumanPlayer(playerId, name, color, sessionToken);
    if (!res.ok) return res;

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
    } else if (mode === 'solo') {
      const defaultTotal = resolvedType === 'hitster'
        ? room.game.targetPlayers || 4
        : GAMES_REGISTRY[room.gameType]?.defaultBotsTotal || 4;
      if (resolvedType === 'hitster') room.game.playMode = 'online';
      room.game.startGame(playerId, true, defaultTotal);
    }

    return { ok: true, room, seatIndex: res.seatIndex, rejoined: Boolean(res.rejoined) };
  }

  leaveRoom(roomId, playerId) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.clients.delete(playerId);
    room.game.markPlayerDisconnected(playerId);

    if (room.clients.size === 0) {
      room.emptySince = Date.now();
    }
  }

  getStatePayloadFor(room, playerId) {
    if (typeof room.game.getStateForPlayer === 'function') {
      return room.game.getStateForPlayer(playerId);
    }
    return { gameType: room.gameType, ...room.game.getState() };
  }

  broadcastState(room) {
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
  }

  broadcast(room, message) {
    const payload = JSON.stringify(message);
    for (const ws of room.clients.values()) {
      if (ws.readyState === 1) ws.send(payload);
    }
  }

  stepAllAIAndCleanup() {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      const cleaned = room.game.cleanupStaleDisconnected();
      if (cleaned && room.clients.size > 0) {
        this.broadcastState(room);
      }

      if (room.clients.size === 0 && room.emptySince) {
        const emptyFor = now - room.emptySince;
        if (!room.game.isPublic && emptyFor > EMPTY_PRIVATE_TTL_MS) {
          this.rooms.delete(id);
          continue;
        }
        if (room.game.isPublic && room.game.phase !== 'lobby' && emptyFor > 90000) {
          room.game = createGameInstance(room.gameType, room.id, true);
          room.emptySince = null;
          continue;
        }
      }

      if (room.clients.size === 0) continue;
      if (room.game.stepAI()) {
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
      if (!canJoin && humans === 0) continue;
      list.push({
        id: room.id,
        gameType: room.gameType,
        phase: room.game.phase,
        humans,
        maxPlayers: maxP,
        canJoin
      });
    }
    return list;
  }

  getStats() {
    let totalPlayers = 0;
    const byGame = {};
    for (const gid of Object.keys(GAMES_REGISTRY)) byGame[gid] = 0;
    for (const room of this.rooms.values()) {
      totalPlayers += room.clients.size;
      if (byGame[room.gameType] !== undefined) {
        byGame[room.gameType] += room.clients.size;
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
