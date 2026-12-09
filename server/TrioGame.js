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

    // AI exact memory of publicly revealed cards (keyed by unique card.uid — never loses or corrupts info!)
    this.aiKnownCards = new Map(); // card.uid -> value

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
    this.aiKnownCards.clear();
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
    this.aiKnownCards.set(card.uid, card.value);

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
    this.aiKnownCards.set(card.uid, card.value);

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
      } else {
        const owner = this.players[r.targetSeat];
        owner.hand = owner.hand.filter((c) => !wonUids.has(c.uid));
      }
    }
    for (const uid of wonUids) {
      this.aiKnownCards.delete(uid);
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

  // === TIMED RESOLUTION + EXACT-MEMORY DEDUCTIVE AI BOT ===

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

    // Fair knowledge predicate: AI knows ONLY its own hand + cards publicly revealed earlier in this match.
    const isKnownToAI = (card, ownerSeat) =>
      ownerSeat === active.seatIndex || this.aiKnownCards.has(card.uid);

    const wonValues = new Set();
    for (const p of this.players) {
      for (const v of p.trios) wonValues.add(v);
    }

    // Total known copies of `val` across won trios, known center cards, and known hand cards (fair info only).
    const getTotalKnownCount = (val) => {
      if (wonValues.has(val)) return 3;
      let count = 0;
      for (const c of this.center) {
        if (c && this.aiKnownCards.has(c.uid) && c.value === val) count++;
      }
      for (const p of this.players) {
        for (const c of p.hand) {
          if (isKnownToAI(c, p.seatIndex) && c.value === val) count++;
        }
      }
      return count;
    };

    // Build deduplicated list of all immediately legal actions
    const actions = [];
    this.center.forEach((c, idx) => {
      if (c && !revealedUids.has(c.uid)) {
        actions.push({
          type: 'center',
          centerIndex: idx,
          uid: c.uid,
          isSelf: false,
          knownVal: this.aiKnownCards.has(c.uid) ? c.value : null
        });
      }
    });
    for (const p of this.players) {
      const avail = p.hand.filter((c) => !revealedUids.has(c.uid));
      if (avail.length === 0) continue;
      const isSelf = p.seatIndex === active.seatIndex;
      const minCard = avail[0];
      actions.push({
        type: 'hand',
        targetSeat: p.seatIndex,
        side: 'min',
        uid: minCard.uid,
        cardIdx: p.hand.indexOf(minCard),
        isSelf,
        knownVal: isKnownToAI(minCard, p.seatIndex) ? minCard.value : null
      });
      // Only add 'max' when it refers to a distinct card (prevents double-counting 1-card hands!)
      if (avail.length > 1) {
        const maxCard = avail[avail.length - 1];
        actions.push({
          type: 'hand',
          targetSeat: p.seatIndex,
          side: 'max',
          uid: maxCard.uid,
          cardIdx: p.hand.indexOf(maxCard),
          isSelf,
          knownVal: isKnownToAI(maxCard, p.seatIndex) ? maxCard.value : null
        });
      }
    }

    if (actions.length === 0) return false;

    const unknownActions = actions.filter((a) => a.knownVal === null);

    // Multi-step accessible known copies of `val` (handles duplicates in the same hand like [3, 3, 9] or [4, 4, 4]!)
    // Ordered public-first (center -> rivals -> self) so AI never leaks its own hand unnecessarily.
    const getAccessibleKnownSteps = (val) => {
      const centerSteps = [];
      const rivalSteps = [];
      const selfSteps = [];

      this.center.forEach((c, idx) => {
        if (c && !revealedUids.has(c.uid) && this.aiKnownCards.has(c.uid) && c.value === val) {
          centerSteps.push({ type: 'center', centerIndex: idx, uid: c.uid, isSelf: false });
        }
      });

      for (const p of this.players) {
        const avail = p.hand.filter((c) => !revealedUids.has(c.uid));
        if (avail.length === 0) continue;
        const isSelf = p.seatIndex === active.seatIndex;
        const bucket = isSelf ? selfSteps : rivalSteps;

        let l = 0;
        let r = avail.length - 1;
        while (l <= r && isKnownToAI(avail[l], p.seatIndex) && avail[l].value === val) {
          bucket.push({ type: 'hand', targetSeat: p.seatIndex, side: 'min', uid: avail[l].uid, isSelf });
          l++;
        }
        while (r >= l && isKnownToAI(avail[r], p.seatIndex) && avail[r].value === val) {
          bucket.push({ type: 'hand', targetSeat: p.seatIndex, side: 'max', uid: avail[r].uid, isSelf });
          r--;
        }
      }

      return [...centerSteps, ...rivalSteps, ...selfSteps];
    };

    // If AI holds a copy of `val` trapped strictly inside its own hand (inaccessible from both min & max),
    // it is mathematically impossible to collect 3 copies of `val` right now.
    const isBlockedInOwnHand = (val) => {
      const accessibleSelfUids = new Set(
        getAccessibleKnownSteps(val)
          .filter((s) => s.isSelf)
          .map((s) => s.uid)
      );
      return active.hand.some(
        (c) => !revealedUids.has(c.uid) && c.value === val && !accessibleSelfUids.has(c.uid)
      );
    };

    // Local sorted-hand segment bounds for an unknown card at `cardIdx` inside `p.hand`
    const getHandSegmentStats = (p, cardIdx) => {
      let leftKnownIdx = -1;
      let lb = 1;
      for (let i = cardIdx - 1; i >= 0; i--) {
        if (isKnownToAI(p.hand[i], p.seatIndex)) {
          leftKnownIdx = i;
          lb = p.hand[i].value;
          break;
        }
      }
      let rightKnownIdx = p.hand.length;
      let ub = 12;
      for (let i = cardIdx + 1; i < p.hand.length; i++) {
        if (isKnownToAI(p.hand[i], p.seatIndex)) {
          rightKnownIdx = i;
          ub = p.hand[i].value;
          break;
        }
      }
      const segLen = Math.max(1, rightKnownIdx - leftKnownIdx - 1);
      const posInSeg = cardIdx - leftKnownIdx;
      const expectedVal = lb + ((ub - lb) * posInSeg) / (segLen + 1);
      return { lb, ub, segLen, posInSeg, expectedVal };
    };

    // Exact mathematical feasibility check (sorted-hand bounds + 3-copies-per-value pigeonhole deduction)
    const canUnknownActionMatch = (action, val) => {
      if (action.knownVal !== null) return false;
      if (getTotalKnownCount(val) >= 3) return false;
      if (action.type === 'center') return true;

      const p = this.players[action.targetSeat];
      const idx = action.cardIdx;
      const { lb, ub } = getHandSegmentStats(p, idx);
      if (val < lb || val > ub) return false;

      // Count known copies strictly OUTSIDE p.hand[0..idx] (left pigeonhole) and p.hand[idx..end] (right pigeonhole)
      const countKnownBase = (v) => {
        if (wonValues.has(v)) return 3;
        let cnt = 0;
        for (const c of this.center) {
          if (c && this.aiKnownCards.has(c.uid) && c.value === v) cnt++;
        }
        for (const q of this.players) {
          if (q.seatIndex === p.seatIndex) continue;
          for (const c of q.hand) {
            if (isKnownToAI(c, q.seatIndex) && c.value === v) cnt++;
          }
        }
        return cnt;
      };

      // All `idx + 1` cards in p.hand[0..idx] must have value in [1..val]
      let leftCapacity = 0;
      for (let v = 1; v <= val; v++) {
        let out = countKnownBase(v);
        if (out < 3) {
          for (let i = idx + 1; i < p.hand.length; i++) {
            if (isKnownToAI(p.hand[i], p.seatIndex) && p.hand[i].value === v) out++;
          }
        }
        leftCapacity += Math.max(0, 3 - out);
      }
      if (leftCapacity < idx + 1) return false;

      // All `p.hand.length - idx` cards in p.hand[idx..end] must have value in [val..12]
      let rightCapacity = 0;
      for (let v = val; v <= 12; v++) {
        let out = countKnownBase(v);
        if (out < 3) {
          for (let i = 0; i < idx; i++) {
            if (isKnownToAI(p.hand[i], p.seatIndex) && p.hand[i].value === v) out++;
          }
        }
        rightCapacity += Math.max(0, 3 - out);
      }
      if (rightCapacity < p.hand.length - idx) return false;

      return true;
    };

    // Probability-based heuristic ranking of viable unknown candidates for `val`
    const scoreUnknownCandidate = (action, val) => {
      if (action.type === 'center') {
        return 72 - Math.abs(val - 6.5) * 4 + Math.random() * 1.5;
      }
      const p = this.players[action.targetSeat];
      const { lb, ub, expectedVal } = getHandSegmentStats(p, action.cardIdx);
      const windowSize = ub - lb + 1;
      return 100 - Math.abs(val - expectedVal) * 14 + (12 - windowSize) * 3.5 + Math.random() * 1.5;
    };

    const pickBestUnknownFor = (candidates, val) => {
      let best = null;
      let bestScore = -Infinity;
      for (const a of candidates) {
        const s = scoreUnknownCandidate(a, val);
        if (s > bestScore) {
          bestScore = s;
          best = a;
        }
      }
      return { action: best, score: bestScore };
    };

    const isWinningTrioFor = (player, val) => {
      if (val === 7) return true;
      if (this.variant === 'simple') return player.trios.length >= 2;
      return player.trios.some((t) => getLinkedTrioNumbers(t).includes(val));
    };

    const getValuePriority = (val) => {
      let score = 0;
      if (val === 7) score += 1000;
      else if (isWinningTrioFor(active, val)) score += 920;

      // Defensive priority: steal a Trio that would let a rival win immediately!
      for (const p of this.players) {
        if (p.seatIndex !== active.seatIndex && isWinningTrioFor(p, val)) {
          score += 240;
          break;
        }
      }

      // In Spicy mode, prefer values with more live linked partners remaining
      if (this.variant === 'spicy' && val !== 7) {
        const liveLinks = getLinkedTrioNumbers(val).filter((n) => !wonValues.has(n)).length;
        score += liveLinks * 12;
      }

      // Slight preference for clearing cards from own hand (unblocks interior cards!)
      const ownCopies = active.hand.filter((c) => !revealedUids.has(c.uid) && c.value === val).length;
      score += ownCopies * 15;

      return score;
    };

    // Exploration helper: pick the highest-value unknown card (synergizes with AI's singletons & high-priority numbers)
    const pickBestExploration = () => {
      if (unknownActions.length === 0) {
        return actions.find((a) => !a.isSelf) || actions[0];
      }

      // Precompute singletons we currently have accessible (and not self-blocked)
      const singletons = [];
      for (let v = 1; v <= 12; v++) {
        if (wonValues.has(v) || isBlockedInOwnHand(v)) continue;
        const steps = getAccessibleKnownSteps(v);
        if (steps.length === 1) {
          singletons.push({ val: v, prio: getValuePriority(v) });
        }
      }

      let best = null;
      let bestScore = -Infinity;
      for (const a of unknownActions) {
        // Center cards are slightly favored because their knowledge stays permanently valid until won
        let score = a.type === 'center' ? 52 : 48;

        // Synergy with known accessible singletons (e.g., if AI holds 1 or 12 at its edge, probe rival min/max!)
        for (const s of singletons) {
          if (canUnknownActionMatch(a, s.val)) {
            score += Math.max(0, scoreUnknownCandidate(a, s.val) * 0.12);
            if (s.prio >= 900) score += 16;
            else if (s.prio >= 200) score += 8;
          }
        }

        // Small jitter so symmetrical center slots / equal rivals vary naturally
        score += Math.random() * 5;
        if (score > bestScore) {
          bestScore = score;
          best = a;
        }
      }
      return best || unknownActions[0];
    };

    let chosen = null;

    if (targetVal !== null) {
      // === MID-TURN: already revealed 1 or 2 cards of `targetVal` ===
      const needed = 3 - this.turnReveals.length;
      const steps = getAccessibleKnownSteps(targetVal);
      const blocked = isBlockedInOwnHand(targetVal);
      const viableUnknowns = blocked ? [] : unknownActions.filter((a) => canUnknownActionMatch(a, targetVal));

      if (steps.length >= needed) {
        // 100% guaranteed Trio completion!
        chosen = steps[0];
      } else if (needed === 2 && steps.length === 1) {
        if (blocked || viableUnknowns.length === 0) {
          // Trio of targetVal is mathematically impossible right now -> gather useful info on an unknown card
          chosen = pickBestExploration();
        } else if (!steps[0].isSelf) {
          // Known copy is already public (center/rival): reveal it to make the pair, then probe unknown on step 3
          chosen = steps[0];
        } else {
          // Known copy is secret in AI's own hand: probe the unknown FIRST so we don't leak our hand on a miss!
          chosen = pickBestUnknownFor(viableUnknowns, targetVal).action;
        }
      } else if (!blocked && viableUnknowns.length > 0) {
        // Hunt for `targetVal` among mathematically viable unknown candidates
        chosen = pickBestUnknownFor(viableUnknowns, targetVal).action;
      } else {
        // Mathematically impossible to complete `targetVal`: learn an unknown card instead of making an illogical pick
        chosen = pickBestExploration();
      }
    } else {
      // === TURN START (reveal #1) ===
      // 1. Check for 100% GUARANTEED Trios (3+ accessible known copies, including duplicates in same hand!)
      let bestTrioStep = null;
      let bestTrioPrio = -Infinity;
      for (let v = 1; v <= 12; v++) {
        if (wonValues.has(v)) continue;
        const steps = getAccessibleKnownSteps(v);
        if (steps.length >= 3) {
          const prio = getValuePriority(v);
          if (prio > bestTrioPrio) {
            bestTrioPrio = prio;
            bestTrioStep = steps[0];
          }
        }
      }

      if (bestTrioStep) {
        chosen = bestTrioStep;
      } else {
        // 2. Check for viable known pairs (2 accessible known copies, not self-blocked, >= 1 feasible unknown).
        //    Strategic dominance: probe the BEST unknown candidate FIRST!
        //    - If it matches `v`, AI immediately chains the 2 known copies for a 100% guaranteed Trio!
        //    - If it doesn't match `v`, AI leaked ZERO private cards AND still gets reveal #2 to chain or explore!
        let bestPairProbe = null;
        let bestPairScore = -Infinity;
        for (let v = 1; v <= 12; v++) {
          if (wonValues.has(v) || isBlockedInOwnHand(v)) continue;
          const steps = getAccessibleKnownSteps(v);
          if (steps.length !== 2) continue;
          const viable = unknownActions.filter((a) => canUnknownActionMatch(a, v));
          if (viable.length === 0) continue;
          const { action: probeAction, score: probeScore } = pickBestUnknownFor(viable, v);
          const totalScore = getValuePriority(v) + probeScore;
          if (totalScore > bestPairScore) {
            bestPairScore = totalScore;
            bestPairProbe = probeAction;
          }
        }

        if (bestPairProbe) {
          chosen = bestPairProbe;
        } else {
          // 3. Pure smart exploration: never waste reveal #1 on a known singleton or expose own hand!
          chosen = pickBestExploration();
        }
      }
    }

    if (!chosen) chosen = actions[0];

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
