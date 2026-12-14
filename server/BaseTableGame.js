/**
 * Shared Base Class for Tabletop Ander Games server engines.
 * Handles Lobby seating, Reconnection, Disconnect-to-AI fallback, Chat, Logs & Events cleanly.
 */

export const DEFAULT_SEAT_COLORS = [
  '#38bdf8', '#f59e0b', '#10b981', '#ec4899', '#a855f7', '#ef4444', '#22c55e', '#eab308', '#06b6d4', '#f97316'
];

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class BaseTableGame {
  constructor(gameType, roomId, isPublic = true, maxPlayers = 6) {
    this.gameType = gameType;
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.maxPlayers = maxPlayers;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    this.phase = 'lobby';
    this.players = [];
    this.hostPlayerId = null;

    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    if (sessionToken) {
      const existing = this.players.find((p) => p.sessionToken === sessionToken);
      if (existing) {
        const oldId = existing.id;
        existing.id = playerId;
        existing.isAI = false;
        existing.connected = true;
        existing.disconnectedAt = null;
        if (name) existing.name = name.trim().slice(0, 18);
        if (color) existing.color = color;
        if (this.hostPlayerId === oldId || !this.hostPlayerId) this.hostPlayerId = playerId;
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI && p.alive !== false);
      if (!aiSeat) {
        return { ok: false, error: 'La mesa ya está completa con jugadores humanos.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🪑 ${aiSeat.name} se unió a la partida.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= this.maxPlayers) {
      return { ok: false, error: `La mesa ya tiene el máximo de ${this.maxPlayers} jugadores.` };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Jugador ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
      isAI: false,
      connected: true,
      disconnectedAt: null
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} se sentó en la mesa.`, player.color);
    return { ok: true, seatIndex, rejoined: false };
  }

  markPlayerDisconnected(playerId) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;
    player.disconnectedAt = Date.now();
    if (this.phase === 'lobby' && this.hostPlayerId === playerId) {
      const other = this.players.find((p) => !p.isAI && p.connected && p.id !== playerId);
      if (other) this.hostPlayerId = other.id;
    }
  }

  cleanupStaleDisconnected() {
    const now = Date.now();
    let changed = false;
    if (this.phase === 'lobby') {
      const before = this.players.length;
      this.players = this.players.filter((p) => p.connected || !p.disconnectedAt || now - p.disconnectedAt < 120000);
      if (this.players.length !== before) {
        this.players.forEach((p, i) => {
          p.seatIndex = i;
        });
        if (!this.players.some((p) => p.id === this.hostPlayerId)) {
          this.hostPlayerId = this.players[0]?.id || null;
        }
        changed = true;
      }
    } else if (this.phase !== 'finished') {
      for (const p of this.players) {
        if (!p.isAI && !p.connected && p.disconnectedAt && now - p.disconnectedAt > 25000) {
          p.isAI = true;
          this.pushLog(`🤖 IA cubre temporalmente a ${p.name}.`, p.color);
          changed = true;
        }
      }
    }
    return changed;
  }

  getHumanCount() {
    return this.players.filter((p) => !p.isAI && p.connected).length;
  }

  getReservedHumanCount() {
    return this.players.filter((p) => !p.isAI).length;
  }

  getMaxPlayers() {
    return this.maxPlayers;
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  finishGame(seatIndex, reason, winnerSeats = null) {
    this.phase = 'finished';
    this.winnerSeat = seatIndex;
    this.winnerSeats = winnerSeats || (seatIndex !== null ? [seatIndex] : []);
    this.winReason = reason;
    this.pushLog(reason, '#facc15');
    this.emitEvent('victory', { winnerSeat: seatIndex, winnerSeats: this.winnerSeats, reason });
  }

  pushLog(text, color = '#38bdf8') {
    this.log.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      color
    });
    if (this.log.length > 36) this.log.length = 36;
  }

  addChat(playerId, text) {
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return null;
    const clean = String(text || '').trim().slice(0, 150);
    if (!clean) return null;
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sender: p.name,
      color: p.color,
      text: clean
    };
    this.chat.push(msg);
    if (this.chat.length > 40) this.chat.shift();
    return msg;
  }

  emitEvent(type, payload) {
    this.pendingEvents.push({ type, ...payload });
  }

  drainEvents() {
    const ev = this.pendingEvents;
    this.pendingEvents = [];
    return ev;
  }
}
