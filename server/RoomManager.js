import { MachiKoroGame } from './MachiKoroGame.js';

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
    this.rooms = new Map(); // roomId -> { game, clients: Map<playerId, ws> }
    this.ensurePublicRoom();
  }

  ensurePublicRoom() {
    for (const room of this.rooms.values()) {
      if (room.game.isPublic && room.game.phase === 'lobby' && room.game.players.length < 4) {
        return room;
      }
    }
    const id = `MESA-${this.rooms.size + 1}`;
    const room = {
      id,
      game: new MachiKoroGame(id, true),
      clients: new Map()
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
      clients: new Map()
    };
    this.rooms.set(code, room);
    return room;
  }

  joinRoom({ mode, roomCode, playerId, ws, name, color }) {
    let room = null;
    if (mode === 'create' || mode === 'solo') {
      room = this.createPrivateRoom();
    } else if (mode === 'private' && roomCode) {
      const normalized = String(roomCode).trim().toUpperCase();
      room = this.rooms.get(normalized);
      if (!room) {
        return { ok: false, error: `No existe ninguna mesa con el código "${normalized}".` };
      }
    } else {
      room = this.ensurePublicRoom();
    }

    const res = room.game.addHumanPlayer(playerId, name, color);
    if (!res.ok) return res;

    room.clients.set(playerId, ws);

    // Quick Solo vs 3 AI Bots starts immediately!
    if (mode === 'solo') {
      room.game.startGame(playerId, true, 4);
    }

    return { ok: true, room, seatIndex: res.seatIndex };
  }

  leaveRoom(roomId, playerId) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.clients.delete(playerId);
    room.game.removeHumanPlayer(playerId);

    if (room.clients.size === 0 && !room.game.isPublic) {
      this.rooms.delete(roomId);
    } else if (room.clients.size === 0 && room.game.isPublic && room.game.phase !== 'lobby') {
      // Reset abandoned public room cleanly
      room.game = new MachiKoroGame(room.id, true);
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

  stepAllAI() {
    for (const room of this.rooms.values()) {
      if (room.clients.size === 0) continue;
      if (room.game.stepAI()) {
        this.broadcastState(room);
      }
    }
  }

  getStats() {
    let totalPlayers = 0;
    for (const room of this.rooms.values()) {
      totalPlayers += room.clients.size;
    }
    return { totalPlayers, activeRooms: this.rooms.size };
  }
}
