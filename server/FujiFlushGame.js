import {
  FUJI_DECK_COUNTS,
  FUJI_SEAT_COLORS,
  getFujiStartingHandSize
} from '../shared/fujiCards.js';

const AI_NAMES = ['Kenzo (IA)', 'Mika (IA)', 'Riku (IA)', 'Yumi (IA)', 'Sora (IA)', 'Taro (IA)', 'Aoi (IA)'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class FujiFlushGame {
  constructor(roomId, isPublic = true) {
    this.gameType = 'fujiflush';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'playing' | 'finished'
    this.phase = 'lobby';
    this.players = []; // Up to 8 players
    this.hostPlayerId = null;

    this.drawPile = [];
    this.discardPile = [];
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';
    this.lastActionSummary = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  // === LOBBY & RECONNECT ===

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
        if (this.hostPlayerId === oldId || !this.hostPlayerId) {
          this.hostPlayerId = playerId;
        }
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) {
        return { ok: false, error: 'La mesa de Fuji Flush ya está llena de jugadores humanos.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🗻 ${aiSeat.name} entró a la partida de Fuji Flush.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= 8) {
      return { ok: false, error: 'La mesa de Fuji Flush ya tiene el máximo de 8 jugadores.' };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Jugador ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || FUJI_SEAT_COLORS[seatIndex % FUJI_SEAT_COLORS.length],
      isAI: false,
      connected: true,
      disconnectedAt: null,
      hand: [],
      playedCard: null
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} se sentó en la mesa de Fuji Flush.`, player.color);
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
          this.pushLog(`🤖 IA cubre temporalmente a ${p.name} hasta que vuelva.`, p.color);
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

  // === START / DEAL 90 CARDS ===

  startGame(requesterId, fillWithBots = true, totalSeats = 5) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }

    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(3, Math.min(8, Math.max(humans.length, totalSeats || 5)))
      : Math.max(2, Math.min(8, humans.length));

    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (activa Bots IA o invita amigos).' };
    }

    // Build official 90-card Fuji Flush deck (2..20)
    const deck = [];
    let uid = 1;
    for (const [valStr, copies] of Object.entries(FUJI_DECK_COUNTS)) {
      const value = Number(valStr);
      for (let i = 0; i < copies; i++) {
        deck.push({ uid: `f-${uid++}`, value });
      }
    }
    this.drawPile = shuffle(deck);
    this.discardPile = [];

    const handSize = getFujiStartingHandSize(targetCount);

    this.players = [];
    humans.forEach((h, i) => {
      const hand = this.drawPile.splice(0, handSize).sort((a, b) => a.value - b.value);
      this.players.push({
        id: h.id,
        sessionToken: h.sessionToken || h.id,
        seatIndex: i,
        name: h.name,
        color: h.color,
        isAI: false,
        connected: h.connected !== false,
        disconnectedAt: h.disconnectedAt || null,
        hand,
        playedCard: null
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const hand = this.drawPile.splice(0, handSize).sort((a, b) => a.value - b.value);
      this.players.push({
        id: `fuji-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: FUJI_SEAT_COLORS[seatIndex % FUJI_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hand,
        playedCard: null
      });
    }

    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';
    this.lastActionSummary = '¡Comienza Fuji Flush! Juega una carta del 2 al 20.';
    this.log = [];

    this.pushLog(`🗻 ¡Comienza Fuji Flush! ${targetCount} jugadores · ${handSize} cartas iniciales cada uno.`, '#ef4444');
    this.pushLog(`🎯 Turno de ${this.currentPlayer().name}: juega tu primera carta.`, this.currentPlayer().color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  drawCard() {
    if (this.drawPile.length === 0 && this.discardPile.length > 0) {
      this.drawPile = shuffle(this.discardPile);
      this.discardPile = [];
      this.pushLog('♻️ El mazo de robo se agotó: se baraja el descarte.', '#94a3b8');
    }
    return this.drawPile.pop() || null;
  }

  /**
   * Computes total combined value for every active card number on the table.
   * Returns Map<value, { count, total, seats }>
   */
  getTableGroups() {
    const groups = new Map();
    for (const p of this.players) {
      if (!p.playedCard) continue;
      const v = p.playedCard.value;
      if (!groups.has(v)) groups.set(v, { value: v, count: 0, total: 0, seats: [] });
      const g = groups.get(v);
      g.count += 1;
      g.total += v;
      g.seats.push(p.seatIndex);
    }
    return groups;
  }

  // === START-OF-TURN SURVIVAL CHECK ===

  resolveTurnStart() {
    const active = this.currentPlayer();
    if (!active || !active.playedCard) return;

    const survivingCard = active.playedCard;

    // Check Official Fuji Flush Victory (including Shared Alliance Victory!)
    if (active.hand.length === 0) {
      const teammates = this.players.filter(
        (p) =>
          p.seatIndex !== active.seatIndex &&
          p.playedCard &&
          p.playedCard.value === survivingCard.value &&
          p.hand.length === 0
      );

      this.discardPile.push(survivingCard);
      active.playedCard = null;
      for (const tm of teammates) {
        this.discardPile.push(tm.playedCard);
        tm.playedCard = null;
      }

      const winners = [active, ...teammates];
      this.winnerSeat = active.seatIndex;
      this.winnerSeats = winners.map((w) => w.seatIndex);
      this.phase = 'finished';
      this.winReason =
        winners.length > 1
          ? `🤝 ¡VICTORIA COMPARTIDA! ${winners.map((w) => w.name).join(' y ')} sobrevivieron juntos con su ${survivingCard.value} sin cartas en mano!`
          : `🏆 ¡${active.name} pasó su última carta (${survivingCard.value}) sin ser barrida y GANA FUJI FLUSH!`;

      this.lastActionSummary = this.winReason;
      this.pushLog(this.winReason, '#facc15');
      this.emitEvent('victory', { winnerSeat: active.seatIndex, winnerSeats: this.winnerSeats, reason: this.winReason });
      return;
    }

    // Card survived! Discard permanently WITHOUT drawing a replacement
    this.discardPile.push(survivingCard);
    active.playedCard = null;
    this.emitEvent('fuji_survived', { seat: active.seatIndex, value: survivingCard.value });
    this.pushLog(
      `✅ ¡${active.name} logró pasar su ${survivingCard.value}! Descarta sin robar (${active.hand.length} en mano).`,
      '#4ade80'
    );
  }

  // === PLAY CARD & FLUSH ===

  playCard(playerId, cardUid) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La partida no está activa.' };

    const cardIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) return { ok: false, error: 'Esa carta no está en tu mano.' };

    const [played] = active.hand.splice(cardIdx, 1);
    active.playedCard = played;

    const groups = this.getTableGroups();
    const myGroup = groups.get(played.value);
    const myStrength = myGroup.total;
    const isAlliance = myGroup.count > 1;

    this.emitEvent('fuji_played', {
      seat: active.seatIndex,
      value: played.value,
      groupCount: myGroup.count,
      groupTotal: myStrength
    });

    if (isAlliance) {
      this.pushLog(
        `🔥 ¡ALIANZA! ${active.name} juega un ${played.value} y suma con ${myGroup.count - 1} rival(es) → Fuerza ${myStrength}!`,
        '#facc15'
      );
    } else {
      this.pushLog(`🃏 ${active.name} juega un ${played.value} sobre la mesa.`, active.color);
    }

    // Flush all OTHER groups whose combined total is strictly LESS than myStrength
    const flushedPlayers = [];
    for (const other of this.players) {
      if (!other.playedCard || other.playedCard.value === played.value) continue;
      const otherGroup = groups.get(other.playedCard.value);
      if (otherGroup && otherGroup.total < myStrength) {
        const lostVal = other.playedCard.value;
        this.discardPile.push(other.playedCard);
        other.playedCard = null;
        const drawn = this.drawCard();
        if (drawn) {
          other.hand.push(drawn);
          other.hand.sort((a, b) => a.value - b.value);
        }
        flushedPlayers.push({ name: other.name, seat: other.seatIndex, lostVal });
        this.emitEvent('fuji_flushed', {
          bySeat: active.seatIndex,
          flushedSeat: other.seatIndex,
          flushedValue: lostVal,
          byStrength: myStrength
        });
      }
    }

    if (flushedPlayers.length > 0) {
      const names = flushedPlayers.map((f) => `${f.name} (${f.lostVal})`).join(', ');
      this.lastActionSummary = `🌊 ${active.name} (${myStrength}) barre a ${names}!`;
      this.pushLog(`🌊 ¡BARRIDO! Fuerza ${myStrength} elimina a: ${names}. Roban 1 carta.`, '#38bdf8');
    } else {
      this.lastActionSummary = isAlliance
        ? `🔥 ${active.name} une fuerzas con ${played.value} (Total: ${myStrength})`
        : `🃏 ${active.name} jugó un ${played.value}`;
    }

    if (active.hand.length === 0) {
      this.pushLog(
        `🚨 ¡ALERTA! ${active.name} jugó su ÚLTIMA carta (${played.value}) — ¡bárrela antes de su turno o ganará!`,
        '#ef4444'
      );
    }

    // Advance turn & check survival for the next player
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.resolveTurnStart();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SMART TACTICAL AI BOT ===

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    if (active.hand.length === 0) return false;

    const groups = this.getTableGroups();

    // Score every card in bot's hand
    let bestCard = active.hand[0];
    let bestScore = -9999;

    for (const card of active.hand) {
      const v = card.value;
      const existing = groups.get(v);
      const resultingStrength = existing ? existing.total + v : v;
      const allianceCount = existing ? existing.count + 1 : 1;

      let score = 0;

      // 1. Huge priority: flush a rival who has 0 cards in hand (about to win!)
      for (const other of this.players) {
        if (other.seatIndex === active.seatIndex || !other.playedCard || other.playedCard.value === v) continue;
        const og = groups.get(other.playedCard.value);
        if (og.total < resultingStrength) {
          score += other.hand.length === 0 ? 120 : 18;
        }
      }

      // 2. Teaming up is awesome (sheds low/mid cards safely!)
      if (allianceCount > 1) {
        score += 24 + resultingStrength * 0.8;
        // Careful: don't help a rival with 0 cards win if we still have many cards!
        const helpingZeroHandRival = existing.seats.some((s) => this.players[s].hand.length === 0);
        if (helpingZeroHandRival && active.hand.length > 1) {
          score -= 80;
        }
      }

      // 3. If playing our LAST card, strongly prefer highest resulting strength!
      if (active.hand.length === 1) {
        score += resultingStrength * 5;
      } else {
        // Otherwise slightly prefer saving giant unique cards (16-20) for late game unless flushing a threat
        if (v >= 16) score -= 12;
        if (v <= 5 && allianceCount === 1) score += 6; // test for swarm alliances!
      }

      score += Math.random() * 6;
      if (score > bestScore) {
        bestScore = score;
        bestCard = card;
      }
    }

    this.playCard(active.id, bestCard.uid);
    return true;
  }

  // === LOG, CHAT & PRIVATE STATE SERIALIZATION ===

  pushLog(text, color = '#ef4444') {
    this.log.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      color
    });
    if (this.log.length > 30) this.log.length = 30;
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

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    const groups = this.getTableGroups();

    return {
      gameType: 'fujiflush',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      lastActionSummary: this.lastActionSummary,
      drawCount: this.drawPile.length,
      discardCount: this.discardPile.length,
      topDiscard: this.discardPile.length > 0 ? this.discardPile[this.discardPile.length - 1].value : null,
      myHand: viewer ? viewer.hand.map((c) => ({ uid: c.uid, value: c.value })) : [],
      players: this.players.map((p) => {
        const val = p.playedCard?.value ?? null;
        const g = val !== null ? groups.get(val) : null;
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected !== false,
          handCount: p.hand.length,
          playedValue: val,
          groupCount: g ? g.count : 0,
          groupTotal: g ? g.total : 0
        };
      }),
      log: this.log.slice(0, 16),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
