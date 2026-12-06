import { MachiKoroGame } from './MachiKoroGame.js';

const EMPTY_PRIVATE_TTL_MS = 5 * 60 * 1000; // Keep private rooms alive 5 min (for sharing links on mobile!)

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'MK2-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class RoomManager {
  constructor() {
    this.rooms = new Map(); // roomId -> { id, game, clients: Map<playerId, ws>, emptySince }
    this.ensurePublicRoom();
  }

  ensurePublicRoom() {
    // 1. Prefer a public table currently waiting in lobby with < 4 players
    for (const room of this.rooms.values()) {
      if (room.game.isPublic && room.game.phase === 'lobby' && room.game.players.length < 4) {
        return room;
      }
    }
    // 2. Otherwise join an active public table that still has AI seats available!
    for (const room of this.rooms.values()) {
      if (room.game.isPublic && room.game.phase !== 'finished' && room.game.players.some((p) => p.isAI)) {
        return room;
      }
    }
    // 3. Otherwise create a fresh public table
    let idx = 1;
    while (this.rooms.has(`MESA-${idx}`)) idx++;
    const id = `MESA-${idx}`;
    const room = {
      id,
      game: new MachiKoroGame(id, true),
      clients: new Map(),
      emptySince: null
    };
    this.rooms.set(id, room);
    return room;
  }

  createPrivateRoom() {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }
    const room = {
      id: code,
      game: new MachiKoroGame(code, false),
      clients: new Map(),
      emptySince: null
    };
    this.rooms.set(code, room);
    return room;
  }

  joinRoom({ mode, roomCode, playerId, ws, name, color, sessionToken }) {
    let room = null;
    if (mode === 'create' || mode === 'solo') {
      room = this.createPrivateRoom();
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
      room = this.ensurePublicRoom();
    }

    const res = room.game.addHumanPlayer(playerId, name, color, sessionToken);
    if (!res.ok) return res;

    // Replace any stale socket referencing the same seat
    for (const [oldPid, oldWs] of room.clients.entries()) {
      if (!room.game.players.some((p) => p.id === oldPid) && oldWs !== ws) {
        room.clients.delete(oldPid);
      }
    }

    room.clients.set(playerId, ws);
    room.emptySince = null;

    // Quick Solo vs 3 AI Bots starts immediately!
    if (mode === 'solo') {
      room.game.startGame(playerId, true, 4);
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

  broadcastState(room) {
    const events = room.game.drainEvents();
    const payload = JSON.stringify({
      type: 'state',
      state: room.game.getState(),
      events
    });
    for (const ws of room.clients.values()) {
      if (ws.readyState === 1) ws.send(payload);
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

      // Clean up abandoned rooms ONLY after grace period!
      if (room.clients.size === 0 && room.emptySince) {
        const emptyFor = now - room.emptySince;
        if (!room.game.isPublic && emptyFor > EMPTY_PRIVATE_TTL_MS) {
          this.rooms.delete(id);
          continue;
        }
        if (room.game.isPublic && room.game.phase !== 'lobby' && emptyFor > 90000) {
          room.game = new MachiKoroGame(room.id, true);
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

  getJoinableRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.game.isPublic) continue;
      const humans = room.game.getReservedHumanCount();
      const canJoin =
        (room.game.phase === 'lobby' && room.game.players.length < 4) ||
        (room.game.phase !== 'finished' && room.game.players.some((p) => p.isAI));
      if (!canJoin && humans === 0) continue;
      list.push({
        id: room.id,
        phase: room.game.phase,
        humans,
        totalPlayers: room.game.players.length,
        canJoin
      });
    }
    return list;
  }

  getStats() {
    let totalPlayers = 0;
    for (const room of this.rooms.values()) {
      totalPlayers += room.clients.size;
    }
    return {
      totalPlayers,
      activeRooms: this.rooms.size,
      publicRooms: this.getJoinableRooms()
    };
  }
}
