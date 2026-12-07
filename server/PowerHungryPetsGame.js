import {
  PETS_CARDS,
  PETS_SEAT_COLORS,
  getPetsTokensToWin
} from '../shared/petsCards.js';

const AI_NAMES = ['Michi (IA)', 'Toby (IA)', 'Lola (IA)', 'Kira (IA)', 'Bruno (IA)'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildPetsDeck() {
  const deck = [];
  let uid = 1;
  for (const def of Object.values(PETS_CARDS)) {
    for (let i = 0; i < def.copies; i++) {
      deck.push({ uid: `p-${uid++}`, value: def.value });
    }
  }
  return shuffle(deck);
}

export class PowerHungryPetsGame {
  constructor(roomId, isPublic = true) {
    this.gameType = 'powerhungrypets';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'playing' | 'round_summary' | 'finished'
    this.phase = 'lobby';
    this.players = []; // 2 to 6 players
    this.hostPlayerId = null;

    this.round = 1;
    this.tokensToWin = 2;
    this.turnIndex = 0;
    this.drawPile = [];
    this.setAsideCard = null;
    this.removedFaceUp = [];
    this.privateHints = new Map(); // playerId -> string
    this.aiKnownHands = new Map(); // seatIndex -> value (when AI spies!)
    this.lastRoundSummary = null;
    this.nextRoundAt = 0;
    this.winnerSeat = null;
    this.winReason = '';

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
        return { ok: false, error: 'La mesa de Power Hungry Pets está completa.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`👑 ${aiSeat.name} se unió a la lucha por el trono.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= 6) {
      return { ok: false, error: 'Power Hungry Pets admite hasta 6 jugadores.' };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Mascota ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || PETS_SEAT_COLORS[seatIndex % PETS_SEAT_COLORS.length],
      isAI: false,
      connected: true,
      disconnectedAt: null,
      tokens: 0,
      hand: [],
      discard: [],
      eliminated: false,
      protected: false
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} se sentó en el trono de Power Hungry Pets.`, player.color);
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
          this.pushLog(`🤖 IA juega temporalmente por ${p.name}.`, p.color);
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

  // === START GAME & ROUNDS ===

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
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));

    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (activa Bots IA o invita amigos).' };
    }

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        id: h.id,
        sessionToken: h.sessionToken || h.id,
        seatIndex: i,
        name: h.name,
        color: h.color,
        isAI: false,
        connected: h.connected !== false,
        disconnectedAt: h.disconnectedAt || null,
        tokens: 0,
        hand: [],
        discard: [],
        eliminated: false,
        protected: false
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `pet-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: PETS_SEAT_COLORS[seatIndex % PETS_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        tokens: 0,
        hand: [],
        discard: [],
        eliminated: false,
        protected: false
      });
    }

    this.tokensToWin = getPetsTokensToWin(this.players.length);
    this.round = 1;
    this.turnIndex = 0;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.startRound(0);

    this.pushLog(`👑 ¡Comienza Power Hungry Pets! Consigue ${this.tokensToWin} Fichas de Corona para reinar.`, '#facc15');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startRound(startingSeat = 0) {
    this.drawPile = buildPetsDeck();
    this.setAsideCard = this.drawPile.pop();
    this.removedFaceUp = [];
    if (this.players.length === 2) {
      this.removedFaceUp.push(this.drawPile.pop(), this.drawPile.pop());
    }

    this.privateHints.clear();
    this.aiKnownHands.clear();
    this.lastRoundSummary = null;

    for (const p of this.players) {
      p.hand = [this.drawPile.pop()];
      p.discard = [];
      p.eliminated = false;
      p.protected = false;
    }

    this.turnIndex = startingSeat % this.players.length;
    this.phase = 'playing';
    this.pushLog(`🐾 Ronda ${this.round} iniciada (1 carta secreta apartada).`, '#ec4899');
    this.beginTurn();
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  beginTurn() {
    const active = this.currentPlayer();
    if (!active || active.eliminated) return;
    active.protected = false;
    if (this.drawPile.length > 0 && active.hand.length < 2) {
      active.hand.push(this.drawPile.pop());
    }
  }

  getValidRivalTargets(activeSeat) {
    return this.players.filter((p) => p.seatIndex !== activeSeat && !p.eliminated && !p.protected);
  }

  eliminatePlayer(player, reason) {
    if (player.eliminated) return;
    player.eliminated = true;
    player.protected = false;
    while (player.hand.length > 0) {
      player.discard.push(player.hand.pop());
    }
    this.aiKnownHands.delete(player.seatIndex);
    this.emitEvent('pets_eliminated', { seat: player.seatIndex, reason });
    this.pushLog(`💀 ${player.name} queda ELIMINADO: ${reason}`, '#ef4444');
  }

  // === PLAY CARD ===

  playCard(playerId, cardUid, targetSeat = null, guessValue = null) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La ronda no está activa.' };

    const cardIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) return { ok: false, error: 'Esa carta no está en tu mano.' };
    const card = active.hand[cardIdx];

    // Enforce Jittery Juggler (7) mandatory play when holding 8 or 10
    const has7 = active.hand.some((c) => c.value === 7);
    const has8or10 = active.hand.some((c) => c.value === 8 || c.value === 10);
    if (has7 && has8or10 && card.value !== 7) {
      return { ok: false, error: '🐹 ¡Regla del Hámster (7)! Si tienes 8 o 10, debes jugar el 7 obligatoriamente.' };
    }

    const def = PETS_CARDS[card.value];
    const validRivals = this.getValidRivalTargets(active.seatIndex);

    // Validate target if needed and any valid target exists
    let target = null;
    if (def.target === 'rival' || def.target === 'rival_and_guess') {
      if (validRivals.length > 0) {
        target = validRivals.find((p) => p.seatIndex === Number(targetSeat));
        if (!target) return { ok: false, error: 'Elige un rival activo (sin escudo de Tortuga).' };
      }
    } else if (def.target === 'any') {
      const validAny = this.players.filter((p) => !p.eliminated && (p.seatIndex === active.seatIndex || !p.protected));
      target = validAny.find((p) => p.seatIndex === Number(targetSeat));
      if (!target) return { ok: false, error: 'Elige a un jugador válido (puedes elegirte a ti).' };
    }

    if (def.target === 'rival_and_guess' && target) {
      const gVal = Number(guessValue);
      if (Number.isNaN(gVal) || gVal === 1 || gVal < 0 || gVal > 10) {
        return { ok: false, error: 'Adivina un número válido (0 o del 2 al 10).' };
      }
    }

    // Play the card into active player's discard pile
    active.hand.splice(cardIdx, 1);
    active.discard.push(card);
    this.emitEvent('pets_played', { seat: active.seatIndex, value: card.value, targetSeat: target?.seatIndex ?? null });

    // Resolve card ability
    if (card.value === 10) {
      this.pushLog(`👑 ${active.name} jugó al Rey Gato (10)... ¡error fatal!`, '#ef4444');
      this.eliminatePlayer(active, 'jugó o descartó al Rey Gato (10)');
    } else if (card.value === 9 || card.value === 7 || card.value === 0) {
      this.pushLog(`${def.emoji} ${active.name} jugó ${card.value} (${def.name}).`, active.color);
    } else if (card.value === 4) {
      active.protected = true;
      this.pushLog(`🐢 ${active.name} activa Tortuga Escudo (4): inmune hasta su próximo turno.`, '#4ade80');
    } else if (card.value === 6) {
      if (this.setAsideCard && active.hand.length > 0) {
        const myCard = active.hand[0];
        active.hand[0] = this.setAsideCard;
        this.setAsideCard = myCard;
        this.privateHints.set(
          active.id,
          `🐶 Excavaste la carta secreta del centro: ¡ahora tienes ${PETS_CARDS[active.hand[0].value].emoji} ${active.hand[0].value} (${PETS_CARDS[active.hand[0].value].name})!`
        );
        this.pushLog(`🐶 ${active.name} usó Perro Excavador (6) e intercambió su carta con la carta secreta.`, active.color);
      }
    } else if (card.value === 8) {
      if (target && active.hand.length > 0 && target.hand.length > 0) {
        const tmp = active.hand[0];
        active.hand[0] = target.hand[0];
        target.hand[0] = tmp;
        this.aiKnownHands.set(target.seatIndex, tmp.value);
        this.pushLog(`🦀 ${active.name} intercambió su carta secreta con ${target.name} (Cangrejo 8).`, '#c084fc');
      } else {
        this.pushLog(`🦀 ${active.name} jugó Cangrejo (8), pero todos estaban protegidos.`, '#94a3b8');
      }
    } else if (card.value === 5) {
      if (target && target.hand.length > 0) {
        const discarded = target.hand.pop();
        target.discard.push(discarded);
        const dDef = PETS_CARDS[discarded.value];
        this.pushLog(`🐍 ${active.name} obligó a ${target.name} a descartar ${dDef.emoji} ${discarded.value} (${dDef.name})!`, '#2dd4bf');

        if (discarded.value === 10) {
          this.eliminatePlayer(target, 'fue obligado a descartar al Rey Gato (10)');
        } else if (discarded.value === 9 && target.seatIndex !== active.seatIndex) {
          this.pushLog(`🪴 ¡TRAMPA! Era "¡No es una Mascota! (9)" — ¡se vuelve contra ${active.name}!`, '#ef4444');
          this.eliminatePlayer(active, 'activó la trampa del 9 (¡No es una Mascota!)');
          const replacement = this.drawPile.pop() || this.setAsideCard;
          if (replacement === this.setAsideCard) this.setAsideCard = null;
          if (replacement) target.hand.push(replacement);
        } else {
          const replacement = this.drawPile.pop() || this.setAsideCard;
          if (replacement === this.setAsideCard) this.setAsideCard = null;
          if (replacement) target.hand.push(replacement);
        }
        this.aiKnownHands.delete(target.seatIndex);
      }
    } else if (card.value === 3) {
      if (target && active.hand.length > 0 && target.hand.length > 0) {
        const myVal = active.hand[0].value;
        const theirVal = target.hand[0].value;
        this.pushLog(`🐰 ¡Duelo de Conejo (3) entre ${active.name} y ${target.name}!`, '#fb923c');
        if (myVal > theirVal) {
          this.eliminatePlayer(target, `perdió el duelo (${theirVal} < ${myVal})`);
        } else if (theirVal > myVal) {
          this.eliminatePlayer(active, `perdió el duelo (${myVal} < ${theirVal})`);
        } else {
          this.pushLog(`🤝 ¡Empate en el duelo (${myVal} = ${theirVal})! Ambos sobreviven.`, '#94a3b8');
          this.privateHints.set(active.id, `🐰 Empate: ${target.name} también tiene un ${theirVal}.`);
          this.privateHints.set(target.id, `🐰 Empate: ${active.name} también tiene un ${myVal}.`);
        }
      } else {
        this.pushLog(`🐰 ${active.name} jugó Conejo (3), pero todos los rivales tienen escudo.`, '#94a3b8');
      }
    } else if (card.value === 2) {
      if (target && target.hand.length > 0) {
        const v = target.hand[0].value;
        const tDef = PETS_CARDS[v];
        this.privateHints.set(active.id, `🐭 Espiaste a ${target.name}: tiene ${tDef.emoji} ${v} (${tDef.name}).`);
        if (active.isAI) this.aiKnownHands.set(target.seatIndex, v);
        this.pushLog(`🐭 ${active.name} espió en secreto la carta de ${target.name}.`, '#60a5fa');
      } else {
        this.pushLog(`🐭 ${active.name} jugó Ratón Espía (2), pero todos tienen escudo.`, '#94a3b8');
      }
    } else if (card.value === 1) {
      if (target && target.hand.length > 0) {
        const gVal = Number(guessValue);
        const actual = target.hand[0].value;
        const gDef = PETS_CARDS[gVal];
        this.pushLog(`🐟 ${active.name} adivina que ${target.name} tiene ${gDef.emoji} ${gVal}...`, '#38bdf8');
        if (actual === gVal) {
          if (actual === 9) {
            this.pushLog(`🪴 ¡ERA EL 9 (¡No es una Mascota!)! La trampa elimina a ${active.name}.`, '#ef4444');
            this.eliminatePlayer(active, 'adivinó la trampa del 9');
          } else {
            this.eliminatePlayer(target, `le adivinaron su ${gDef.emoji} ${actual}`);
          }
        } else {
          this.pushLog(`💨 Fallo: ${target.name} no tenía el ${gVal}.`, '#94a3b8');
        }
      } else {
        this.pushLog(`🐟 ${active.name} jugó Pez Bola Cristal (1), pero todos tienen escudo.`, '#94a3b8');
      }
    }

    this.advanceOrFinishRound();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceOrFinishRound() {
    const alive = this.players.filter((p) => !p.eliminated);
    if (alive.length <= 1 || this.drawPile.length === 0) {
      this.resolveRoundEnd(alive);
      return;
    }

    // Move to next alive player
    const n = this.players.length;
    for (let off = 1; off <= n; off++) {
      const idx = (this.turnIndex + off) % n;
      if (!this.players[idx].eliminated) {
        this.turnIndex = idx;
        break;
      }
    }
    this.beginTurn();
  }

  resolveRoundEnd(alive) {
    let roundWinner = alive[0] || this.players[0];
    let reason = '';

    if (alive.length === 1) {
      reason = `🏆 ¡${roundWinner.name} es el último en pie y gana 1 Ficha de Corona!`;
    } else {
      // Deck empty showdown! Check special 0 (Royal Robovac) beating 10 (King Cat)!
      const has0 = alive.find((p) => p.hand[0]?.value === 0);
      const has10 = alive.find((p) => p.hand[0]?.value === 10);

      if (has0 && has10) {
        roundWinner = has0;
        reason = `🤖 ¡GOLPE MAESTRO! ¡${has0.name} tenía el 0 (Robot Aspirador) y derrota al 10 (Rey Gato) de ${has10.name}!`;
      } else {
        const sorted = [...alive].sort((a, b) => {
          const va = a.hand[0]?.value ?? -1;
          const vb = b.hand[0]?.value ?? -1;
          if (vb !== va) return vb - va;
          const sumA = a.discard.reduce((s, c) => s + c.value, 0);
          const sumB = b.discard.reduce((s, c) => s + c.value, 0);
          return sumB - sumA;
        });
        roundWinner = sorted[0];
        const wVal = roundWinner.hand[0]?.value ?? 0;
        reason = `👑 ¡Duelo final de mazo vacío! ${roundWinner.name} gana la ronda con ${PETS_CARDS[wVal].emoji} ${wVal} (${PETS_CARDS[wVal].name}).`;
      }
    }

    roundWinner.tokens += 1;
    this.lastRoundSummary = {
      round: this.round,
      winnerSeat: roundWinner.seatIndex,
      reason,
      reveals: this.players.map((p) => ({
        seatIndex: p.seatIndex,
        name: p.name,
        eliminated: p.eliminated,
        finalCard: p.hand[0]?.value ?? null,
        tokens: p.tokens
      }))
    };

    this.pushLog(reason, '#facc15');
    this.emitEvent('pets_round_won', { winnerSeat: roundWinner.seatIndex, reason });

    if (roundWinner.tokens >= this.tokensToWin) {
      this.phase = 'finished';
      this.winnerSeat = roundWinner.seatIndex;
      this.winReason = `👑 ¡${roundWinner.name} reunió ${roundWinner.tokens} Fichas de Corona y conquista el trono de Power Hungry Pets!`;
      this.pushLog(this.winReason, '#facc15');
      this.emitEvent('victory', { winnerSeat: roundWinner.seatIndex, reason: this.winReason });
      return;
    }

    this.phase = 'round_summary';
    this.nextRoundAt = Date.now() + 5000;
  }

  continueNextRound() {
    if (this.phase !== 'round_summary') return { ok: false, error: 'No estamos en resumen de ronda.' };
    const startSeat = this.lastRoundSummary?.winnerSeat ?? 0;
    this.round += 1;
    this.startRound(startSeat);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SMART DEDUCTION AI BOT ===

  stepAI() {
    if (this.phase === 'round_summary' && Date.now() >= this.nextRoundAt) {
      const startSeat = this.lastRoundSummary?.winnerSeat ?? 0;
      this.round += 1;
      this.startRound(startSeat);
      return true;
    }

    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI || active.eliminated || active.hand.length === 0) return false;

    const hand = active.hand;
    const validRivals = this.getValidRivalTargets(active.seatIndex);

    // Mandatory 7 check
    const card7 = hand.find((c) => c.value === 7);
    const has8or10 = hand.some((c) => c.value === 8 || c.value === 10);
    if (card7 && has8or10) {
      this.playCard(active.id, card7.uid);
      return true;
    }

    // Never willingly play 10 (King Cat) if another card exists!
    const safeCards = hand.filter((c) => c.value !== 10);
    const pool = safeCards.length > 0 ? safeCards : hand;

    // Prefer playing lower utility card while keeping high card (or 0 if hunting 10)
    pool.sort((a, b) => a.value - b.value);
    const chosen = pool[0];
    const other = hand.find((c) => c.uid !== chosen.uid) || chosen;

    let targetSeat = validRivals.length > 0 ? validRivals[Math.floor(Math.random() * validRivals.length)].seatIndex : null;
    let guessValue = null;

    if (chosen.value === 1 && targetSeat !== null) {
      // Check if AI already peeked a rival's card (avoid guessing 9!)
      const knownRival = validRivals.find((r) => {
        const kv = this.aiKnownHands.get(r.seatIndex);
        return kv !== undefined && kv !== 1 && kv !== 9;
      });
      if (knownRival) {
        targetSeat = knownRival.seatIndex;
        guessValue = this.aiKnownHands.get(knownRival.seatIndex);
      } else {
        const guesses = [2, 3, 4, 5, 8, 10];
        guessValue = guesses[Math.floor(Math.random() * guesses.length)];
      }
    } else if (chosen.value === 3 && targetSeat !== null && other.value <= 2 && pool.length > 1) {
      // Avoid dueling with a tiny card if we have another safe card
      const alt = pool[1];
      this.playCard(active.id, alt.uid, targetSeat, 3);
      return true;
    } else if (chosen.value === 5) {
      targetSeat = validRivals.length > 0 ? validRivals[0].seatIndex : active.seatIndex;
    }

    this.playCard(active.id, chosen.uid, targetSeat, guessValue);
    return true;
  }

  // === LOG, CHAT & PRIVATE STATE ===

  pushLog(text, color = '#ec4899') {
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
    const revealAll = this.phase === 'round_summary' || this.phase === 'finished';

    return {
      gameType: 'powerhungrypets',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      round: this.round,
      tokensToWin: this.tokensToWin,
      turnIndex: this.turnIndex,
      drawCount: this.drawPile.length,
      hasSetAside: Boolean(this.setAsideCard),
      removedFaceUp: this.removedFaceUp.map((c) => c.value),
      privateHint: viewer ? this.privateHints.get(viewer.id) || '' : '',
      lastRoundSummary: this.lastRoundSummary,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      myHand: viewer ? viewer.hand.map((c) => ({ uid: c.uid, value: c.value })) : [],
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected !== false,
        tokens: p.tokens,
        handCount: p.hand.length,
        discard: p.discard.map((c) => c.value),
        eliminated: p.eliminated,
        protected: p.protected,
        revealedCard: revealAll && p.hand[0] ? p.hand[0].value : null
      })),
      log: this.log.slice(0, 16),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
