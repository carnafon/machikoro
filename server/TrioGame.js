import {
  TRIO_CARDS,
  TRIO_SEAT_COLORS,
  TRIO_SETUP_BY_PLAYERS,
  hasConnectedTrios,
  getLinkedTrioNumbers
} from '../shared/trioCards.js';

const AI_NAMES = ['Sofía (IA)', 'Mateo (IA)', 'Nora (IA)', 'Leo (IA)', 'Alma (IA)'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class TrioGame {
  constructor(roomId, isPublic = true) {
    this.gameType = 'trio';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'playing' | 'resolving_mismatch' | 'resolving_trio' | 'finished'
    this.phase = 'lobby';
    this.variant = 'simple'; // 'simple' | 'spicy'
    this.players = []; // Up to 6 players
    this.hostPlayerId = null;

    this.center = []; // Array of { uid, value } | null
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.turnReveals = []; // [{ source: 'center'|'hand', centerIndex?, targetSeat?, side?, card }]
    this.resolveAt = 0;
    this.winnerSeat = null;
    this.winReason = '';

    // AI collective memory of previously revealed center & edge cards
    this.aiKnownCenter = new Map(); // centerIndex -> value
    this.aiKnownHandEdges = new Map(); // `${seat}:${side}` -> value

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  // === LOBBY & RECONNECT MANAGEMENT ===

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
        return { ok: false, error: 'La mesa de Trío ya está completa con jugadores humanos.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🃏 ${aiSeat.name} se unió a la partida de Trío.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= 6) {
      return { ok: false, error: 'La mesa de Trío ya tiene el máximo de 6 jugadores.' };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Jugador ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || TRIO_SEAT_COLORS[seatIndex % TRIO_SEAT_COLORS.length],
      isAI: false,
      connected: true,
      disconnectedAt: null,
      hand: [],
      trios: []
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} se sentó en la mesa de Trío.`, player.color);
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

  getMaxPlayers() {
    return 6;
  }

  setVariant(requesterId, variant) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar el modo antes de empezar.' };
    }
    if (this.hostPlayerId && requesterId !== this.hostPlayerId) {
      return { ok: false, error: 'Solo el anfitrión puede cambiar el modo de juego.' };
    }
    this.variant = variant === 'spicy' ? 'spicy' : 'simple';
    this.pushLog(
      this.variant === 'spicy'
        ? '🌶️ Modo cambiado a PICANTE (2 Tríos conectados o Trío de 7s).'
        : '🃏 Modo cambiado a SIMPLE (3 Tríos cualquiera o Trío de 7s).',
      '#a855f7'
    );
    return { ok: true };
  }

  // === START / DEAL 36 CARDS ===

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }

    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(3, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));

    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (activa Bots IA o invita amigos).' };
    }

    const setup = TRIO_SETUP_BY_PLAYERS[targetCount] || TRIO_SETUP_BY_PLAYERS[4];

    // Build official 36-card deck (3x each 1..12)
    const deck = [];
    let uid = 1;
    for (let val = 1; val <= 12; val++) {
      for (let c = 0; c < 3; c++) {
        deck.push({ uid: `t-${uid++}`, value: val });
      }
    }
    const shuffled = shuffle(deck);

    this.players = [];
    humans.forEach((h, i) => {
      const hand = shuffled.splice(0, setup.handSize).sort((a, b) => a.value - b.value);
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
        trios: []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const hand = shuffled.splice(0, setup.handSize).sort((a, b) => a.value - b.value);
      this.players.push({
        id: `trio-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: TRIO_SEAT_COLORS[seatIndex % TRIO_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hand,
        trios: []
      });
    }

    this.center = shuffled.slice(0, setup.centerSize);
    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.turnReveals = [];
    this.resolveAt = 0;
    this.winnerSeat = null;
    this.winReason = '';
    this.aiKnownCenter.clear();
    this.aiKnownHandEdges.clear();
    this.log = [];

    const modeText = this.variant === 'spicy' ? 'Modo Picante 🌶️ (2 Tríos conectados o 7s)' : 'Modo Simple (3 Tríos o 7s)';
    this.pushLog(`🃏 ¡Comienza Trío! ${targetCount} jugadores · ${modeText}.`, '#a855f7');
    this.pushLog(`🎯 Turno de ${this.currentPlayer().name}: destapa una carta de la mesa o pide Menor/Mayor.`, this.currentPlayer().color);
    this.emitEvent('trio_dealt', { playerCount: targetCount, centerCount: this.center.length });
    this.lastActivity = Date.now();
    return { ok: true };
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  getRevealedUids() {
    return new Set(this.turnReveals.map((r) => r.card.uid));
  }

  // === PLAYER ACTIONS ===

  revealCenter(playerId, centerIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Espera a que se resuelva la jugada actual.' };

    const idx = Number(centerIndex);
    const card = this.center[idx];
    if (!card) return { ok: false, error: 'Ese espacio de la mesa está vacío.' };
    if (this.getRevealedUids().has(card.uid)) {
      return { ok: false, error: 'Esa carta ya está destapada en este turno.' };
    }

    this.turnReveals.push({ source: 'center', centerIndex: idx, card });
    if (Math.random() < 0.82) this.aiKnownCenter.set(idx, card.value);

    const cardDef = TRIO_CARDS[card.value];
    this.emitEvent('trio_reveal', {
      source: 'center',
      centerIndex: idx,
      value: card.value,
      bySeat: active.seatIndex
    });
    this.pushLog(`🃏 ${active.name} destapó del centro: ${cardDef.emoji} ${card.value} (${cardDef.name}).`, active.color);

    this.evaluateTurnReveals();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  revealHand(playerId, targetSeat, side) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Espera a que se resuelva la jugada actual.' };
    if (side !== 'min' && side !== 'max') return { ok: false, error: 'Elige carta menor o mayor.' };

    const target = this.players[Number(targetSeat)];
    if (!target) return { ok: false, error: 'Jugador no válido.' };

    const revealedUids = this.getRevealedUids();
    const available = target.hand.filter((c) => !revealedUids.has(c.uid));
    if (available.length === 0) {
      return { ok: false, error: `${target.name} no tiene más cartas ocultas en la mano.` };
    }

    const card = side === 'min' ? available[0] : available[available.length - 1];
    this.turnReveals.push({ source: 'hand', targetSeat: target.seatIndex, side, card });

    if (Math.random() < 0.8) {
      this.aiKnownHandEdges.set(`${target.seatIndex}:${side}`, card.value);
    }

    const cardDef = TRIO_CARDS[card.value];
    const sideLabel = side === 'min' ? 'Menor ↓' : 'Mayor ↑';
    const ownerLabel = target.seatIndex === active.seatIndex ? 'su propia mano' : target.name;
    this.emitEvent('trio_reveal', {
      source: 'hand',
      targetSeat: target.seatIndex,
      side,
      value: card.value,
      bySeat: active.seatIndex
    });
    this.pushLog(
      `👀 ${active.name} pidió ${sideLabel} a ${ownerLabel}: ¡es un ${cardDef.emoji} ${card.value}!`,
      active.color
    );

    this.evaluateTurnReveals();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  evaluateTurnReveals() {
    const active = this.currentPlayer();
    if (this.turnReveals.length < 2) return;

    const firstVal = this.turnReveals[0].card.value;
    const latestVal = this.turnReveals[this.turnReveals.length - 1].card.value;

    if (latestVal !== firstVal) {
      // Mismatch! Hold cards face-up briefly so everyone can memorize them, then flip back
      this.phase = 'resolving_mismatch';
      this.resolveAt = Date.now() + 2100;
      this.emitEvent('trio_mismatch', { values: this.turnReveals.map((r) => r.card.value) });
      this.pushLog(`❌ No coinciden (${firstVal} ≠ ${latestVal}). ¡Memorízalas antes de que se giren!`, '#f87171');
      return;
    }

    if (this.turnReveals.length === 2) {
      this.pushLog(`✨ ¡Pareja de ${firstVal}s! ${active.name} busca la tercera carta...`, '#facc15');
      return;
    }

    // 3 MATCHING CARDS -> TRÍO WON!
    const wonValue = firstVal;
    const wonUids = new Set(this.turnReveals.map((r) => r.card.uid));

    // Remove permanently from hands & center
    for (const r of this.turnReveals) {
      if (r.source === 'center') {
        this.center[r.centerIndex] = null;
        this.aiKnownCenter.delete(r.centerIndex);
      } else {
        const owner = this.players[r.targetSeat];
        owner.hand = owner.hand.filter((c) => !wonUids.has(c.uid));
        this.aiKnownHandEdges.delete(`${r.targetSeat}:min`);
        this.aiKnownHandEdges.delete(`${r.targetSeat}:max`);
      }
    }

    active.trios.push(wonValue);
    const def = TRIO_CARDS[wonValue];
    this.emitEvent('trio_won', { seat: active.seatIndex, value: wonValue });
    this.pushLog(`🎉 ¡TRÍO DE ${def.emoji} ${wonValue} (${def.name}) para ${active.name}!`, '#4ade80');

    // Check official Trio victory conditions!
    if (wonValue === 7) {
      this.finishGame(active.seatIndex, `👑 ¡${active.name} consiguió el TRÍO DE 7 DORADO y gana al instante!`);
      return;
    }
    if (this.variant === 'simple' && active.trios.length >= 3) {
      this.finishGame(active.seatIndex, `🏆 ¡${active.name} reunió 3 Tríos (${active.trios.join(', ')}) y gana la partida!`);
      return;
    }
    if (this.variant === 'spicy') {
      const pair = hasConnectedTrios(active.trios);
      if (pair) {
        this.finishGame(
          active.seatIndex,
          `🌶️ ¡${active.name} conectó los Tríos ${pair[0]} y ${pair[1]} en Modo Picante y gana!`
        );
        return;
      }
    }

    // Check if any cards remain playable
    const remainingTotal =
      this.center.filter(Boolean).length + this.players.reduce((acc, p) => acc + p.hand.length, 0);
    if (remainingTotal < 3) {
      const sorted = [...this.players].sort((a, b) => b.trios.length - a.trios.length);
      this.finishGame(sorted[0].seatIndex, `🏆 ¡Sin más tríos posibles! Gana ${sorted[0].name} con ${sorted[0].trios.length} Tríos.`);
      return;
    }

    this.phase = 'resolving_trio';
    this.resolveAt = Date.now() + 1850;
  }

  finishGame(seatIndex, reason) {
    this.phase = 'finished';
    this.turnReveals = [];
    this.winnerSeat = seatIndex;
    this.winReason = reason;
    this.pushLog(reason, '#facc15');
    this.emitEvent('victory', { winnerSeat: seatIndex, reason });
  }

  // === TIMED RESOLUTION + SMART MEMORY AI BOT ===

  stepAI() {
    const now = Date.now();

    // 1. Finish mismatch / trio pause timers automatically (even for human turns!)
    if ((this.phase === 'resolving_mismatch' || this.phase === 'resolving_trio') && now >= this.resolveAt) {
      this.turnReveals = [];
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.turnNumber += 1;
      this.phase = 'playing';
      this.emitEvent('trio_turn_reset', { nextSeat: this.turnIndex });
      return true;
    }

    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    const revealedUids = this.getRevealedUids();
    const targetVal = this.turnReveals.length > 0 ? this.turnReveals[0].card.value : null;

    // Build list of all legal actions
    const actions = [];
    this.center.forEach((c, idx) => {
      if (c && !revealedUids.has(c.uid)) {
        actions.push({ type: 'center', centerIndex: idx, knownVal: this.aiKnownCenter.get(idx) ?? null });
      }
    });
    for (const p of this.players) {
      const avail = p.hand.filter((c) => !revealedUids.has(c.uid));
      if (avail.length === 0) continue;
      const isSelf = p.seatIndex === active.seatIndex;
      actions.push({
        type: 'hand',
        targetSeat: p.seatIndex,
        side: 'min',
        knownVal: isSelf ? avail[0].value : this.aiKnownHandEdges.get(`${p.seatIndex}:min`) ?? null
      });
      if (avail.length > 1 || !isSelf) {
        actions.push({
          type: 'hand',
          targetSeat: p.seatIndex,
          side: 'max',
          knownVal: isSelf ? avail[avail.length - 1].value : this.aiKnownHandEdges.get(`${p.seatIndex}:max`) ?? null
        });
      }
    }

    if (actions.length === 0) return false;

    let chosen = null;

    if (targetVal !== null) {
      // Looking for matching card! First check known memory matches
      chosen = actions.find((a) => a.knownVal === targetVal);
      if (!chosen) {
        // Smart deduction: low numbers (<= 5) -> ask 'min' from rivals; high numbers (>= 8) -> ask 'max'; middle -> center!
        if (targetVal <= 5) {
          const mins = actions.filter((a) => a.type === 'hand' && a.side === 'min' && a.knownVal === null);
          chosen = mins[Math.floor(Math.random() * mins.length)];
        } else if (targetVal >= 8) {
          const maxs = actions.filter((a) => a.type === 'hand' && a.side === 'max' && a.knownVal === null);
          chosen = maxs[Math.floor(Math.random() * maxs.length)];
        }
        if (!chosen) {
          const unknowns = actions.filter((a) => a.knownVal === null);
          chosen = unknowns[Math.floor(Math.random() * unknowns.length)] || actions[0];
        }
      }
    } else {
      // First reveal of turn: see if we already know >= 2 locations of ANY number (especially 7 or Spicy partner!)
      const knownGroups = new Map();
      for (const a of actions) {
        if (a.knownVal !== null) {
          if (!knownGroups.has(a.knownVal)) knownGroups.set(a.knownVal, []);
          knownGroups.get(a.knownVal).push(a);
        }
      }
      let bestPair = null;
      for (const [val, list] of knownGroups.entries()) {
        if (list.length >= 2) {
          const isPriority =
            val === 7 || (this.variant === 'spicy' && active.trios.some((t) => getLinkedTrioNumbers(t).includes(val)));
          if (!bestPair || isPriority || list.length > bestPair.length) {
            bestPair = list;
          }
        }
      }
      if (bestPair) {
        chosen = bestPair[0];
      } else {
        // Explore an unknown center card or own extreme card
        const centerUnknowns = actions.filter((a) => a.type === 'center' && a.knownVal === null);
        if (centerUnknowns.length > 0 && Math.random() < 0.55) {
          chosen = centerUnknowns[Math.floor(Math.random() * centerUnknowns.length)];
        } else {
          chosen = actions[Math.floor(Math.random() * actions.length)];
        }
      }
    }

    if (chosen.type === 'center') {
      this.revealCenter(active.id, chosen.centerIndex);
    } else {
      this.revealHand(active.id, chosen.targetSeat, chosen.side);
    }
    return true;
  }

  // === LOGGING, CHAT & PRIVATE STATE SERIALIZATION ===

  pushLog(text, color = '#a855f7') {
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

  /**
   * Returns personalized state so secret hand cards are ONLY visible to their owner!
   */
  getStateForPlayer(viewerPlayerId) {
    const revealedUids = this.getRevealedUids();
    const viewer = this.players.find((p) => p.id === viewerPlayerId);

    return {
      gameType: 'trio',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      variant: this.variant,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      center: this.center.map((card, index) => {
        if (!card) return null;
        const isRev = revealedUids.has(card.uid);
        return isRev
          ? { index, revealed: true, value: card.value }
          : { index, revealed: false };
      }),
      turnReveals: this.turnReveals.map((r) => ({
        source: r.source,
        centerIndex: r.centerIndex ?? null,
        targetSeat: r.targetSeat ?? null,
        side: r.side ?? null,
        value: r.card.value
      })),
      myHand: viewer
        ? viewer.hand.map((c) => ({
            uid: c.uid,
            value: c.value,
            revealed: revealedUids.has(c.uid)
          }))
        : [],
      players: this.players.map((p) => {
        const unrevealedCount = p.hand.filter((c) => !revealedUids.has(c.uid)).length;
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected !== false,
          handCount: p.hand.length,
          unrevealedCount,
          trios: p.trios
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
