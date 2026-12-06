import { CitySimulation } from './Simulation.js';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'MALL-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class RoomManager {
  constructor() {
    this.rooms = new Map(); // roomId -> { sim, clients: Map<playerId, ws> }
    this.ensurePublicRoom();
  }

  ensurePublicRoom() {
    for (const [id, room] of this.rooms.entries()) {
      if (room.sim.isPublic && room.sim.getHumanCount() < 4) {
        return room;
      }
    }
    const id = `PUBLIC-${this.rooms.size + 1}`;
    const room = {
      id,
      sim: new CitySimulation(id, true),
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
      sim: new CitySimulation(code, false),
      clients: new Map()
    };
    this.rooms.set(code, room);
    return room;
  }

  joinRoom({ mode, roomCode, playerId, ws, ownerName, mallName, color }) {
    let room = null;
    if (mode === 'create') {
      room = this.createPrivateRoom();
    } else if (mode === 'private' && roomCode) {
      const normalized = String(roomCode).trim().toUpperCase();
      room = this.rooms.get(normalized);
      if (!room) {
        return { ok: false, error: `No existe ninguna sala con el código "${normalized}".` };
      }
    } else {
      room = this.ensurePublicRoom();
    }

    const slotIndex = room.sim.assignHumanPlayer(playerId, ownerName, mallName, color);
    if (slotIndex === null) {
      return { ok: false, error: 'Esta ciudad ya tiene los 4 centros comerciales ocupados por jugadores.' };
    }

    room.clients.set(playerId, ws);
    return { ok: true, room, slotIndex };
  }

  leaveRoom(roomId, playerId) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.clients.delete(playerId);
    room.sim.releaseHumanPlayer(playerId);

    // Clean up empty private rooms after everyone leaves
    if (!room.sim.isPublic && room.clients.size === 0) {
      this.rooms.delete(roomId);
    }
  }

  stepAll(dtSec) {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      // Only actively tick rooms with connected players (saves CPU on free cloud tier!)
      if (room.clients.size === 0) {
        if (!room.sim.isPublic && now - room.sim.lastHumanActivity > 120000) {
          this.rooms.delete(id);
        }
        continue;
      }

      room.sim.step(dtSec);
      const delta = room.sim.getTickDelta();
      const payload = JSON.stringify({ type: 'state', data: delta });
      for (const ws of room.clients.values()) {
        if (ws.readyState === 1) {
          ws.send(payload);
        }
      }
    }
  }

  broadcast(room, message) {
    const payload = JSON.stringify(message);
    for (const ws of room.clients.values()) {
      if (ws.readyState === 1) {
        ws.send(payload);
      }
    }
  }

  getStats() {
    let totalPlayers = 0;
    const rooms = [];
    for (const room of this.rooms.values()) {
      const humans = room.clients.size;
      totalPlayers += humans;
      rooms.push({
        id: room.id,
        isPublic: room.sim.isPublic,
        players: humans,
        maxPlayers: 4
      });
    }
    return { totalPlayers, activeRooms: this.rooms.size, rooms };
  }
}
