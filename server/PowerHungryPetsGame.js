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

    // 'lobby' | 'playing' | 'mouse_decision' | 'digger_decision' | 'round_summary' | 'finished'
    this.phase = 'lobby';
    this.players = []; // 2 to 6 players
    this.hostPlayerId = null;

    this.round = 1;
    this.tokensToWin = 2;
    this.turnIndex = 0;
    this.drawPile = [];
    this.setAsideCard = null;
    this.removedFaceUp = [];
    this.pendingAction = null; // { type: 'mouse_trapper' | 'grave_digger', playerId, seatIndex, peekedCard? }
    this.privateHints = new Map(); // playerId -> string
    this.aiKnownHands = new Map(); // seatIndex -> value (known cards from swaps / King steals)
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
        if (this.pendingAction && this.pendingAction.playerId === oldId) {
          this.pendingAction.playerId = playerId;
        }
        if (this.privateHints.has(oldId)) {
          this.privateHints.set(playerId, this.privateHints.get(oldId));
          this.privateHints.delete(oldId);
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
      const oldAiId = aiSeat.id;
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      if (this.pendingAction && this.pendingAction.playerId === oldAiId) {
        this.pendingAction.playerId = playerId;
      }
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

    this.pendingAction = null;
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
    const twoPNote = this.removedFaceUp.length > 0 ? ` + ${this.removedFaceUp.length} cartas boca arriba fuera` : '';
    this.pushLog(`🐾 Ronda ${this.round} iniciada (1 carta secreta apartada${twoPNote}).`, '#ec4899');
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
    if (this.phase !== 'playing') return { ok: false, error: 'Resuelve primero la acción pendiente o espera a la siguiente ronda.' };

    const cardIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) return { ok: false, error: 'Esa carta no está en tu mano.' };
    const card = active.hand[cardIdx];

    const def = PETS_CARDS[card.value];
    const validRivals = this.getValidRivalTargets(active.seatIndex);

    // Validate target if needed and any valid target exists
    let target = null;
    if (def.target === 'rival' || def.target === 'rival_and_guess') {
      if (validRivals.length > 0) {
        target = validRivals.find((p) => p.seatIndex === Number(targetSeat));
        if (!target) return { ok: false, error: 'Elige un rival activo (sin escudo de Tortuga).' };
      }
    }

    if (def.target === 'rival_and_guess' && target) {
      const gVal = Number(guessValue);
      if (Number.isNaN(gVal) || gVal === 1 || gVal < 0 || gVal > 10) {
        return { ok: false, error: 'Adivina un número válido (0 o del 2 al 10).' };
      }
    }

    // Play the card face up into active player's discard pile
    active.hand.splice(cardIdx, 1);
    active.discard.push(card);
    this.emitEvent('pets_played', { seat: active.seatIndex, value: card.value, targetSeat: target?.seatIndex ?? null });

    // Resolve official Power Hungry Pets card ability (0–10)
    if (card.value === 10) {
      this.pushLog(`👑 ${active.name} puso boca arriba al Rey Gato (10)... ¡eliminado al instante!`, '#ef4444');
      this.eliminatePlayer(active, 'puso boca arriba al Rey Gato (10)');
    } else if (card.value === 0) {
      this.pushLog(`🤖 ${active.name} jugó 0 (Robot Aspirador) sin efecto.`, active.color);
    } else if (card.value === 4) {
      active.protected = true;
      this.pushLog(`🐢 ${active.name} activa Tortuga Escudo (4): inmune al 1, 3, 5, 7, 8 y 9 hasta su próximo turno.`, '#4ade80');
    } else if (card.value === 2) {
      // 2 — Mouse Trapper: peek top card of Draw Pile and put it back anywhere in secret
      if (this.drawPile.length === 0) {
        this.privateHints.set(active.id, '🐭 El mazo está vacío: Ratón Trampero (2) no tiene efecto.');
        this.pushLog(`🐭 ${active.name} jugó Ratón Trampero (2), pero no quedan cartas en el mazo.`, '#94a3b8');
      } else {
        const peekedCard = this.drawPile.pop();
        this.pendingAction = {
          type: 'mouse_trapper',
          playerId: active.id,
          seatIndex: active.seatIndex,
          peekedCard,
          remainingCount: this.drawPile.length
        };
        this.phase = 'mouse_decision';
        this.pushLog(`🐭 ${active.name} jugó Ratón Trampero (2) y espía en secreto la carta superior del mazo...`, '#60a5fa');
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else if (card.value === 6) {
      // 6 — Doggy Grave Digger: secretly peek set-aside card and optionally swap with hand card
      if (!this.setAsideCard || active.hand.length === 0) {
        this.privateHints.set(active.id, '🐶 Ya no queda carta oculta apartada en la mesa.');
        this.pushLog(`🐶 ${active.name} jugó Perro Excavador (6), pero no queda carta apartada.`, '#94a3b8');
      } else {
        this.pendingAction = {
          type: 'grave_digger',
          playerId: active.id,
          seatIndex: active.seatIndex
        };
        this.phase = 'digger_decision';
        this.pushLog(`🐶 ${active.name} jugó Perro Excavador (6) y mira en secreto la carta oculta apartada...`, '#fbbf24');
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else if (card.value === 7) {
      // 7 — Jittery Juggler: all non-eliminated, non-shielded players (including active) put card into Draw Pile, shuffle, and deal 1 new card each
      const affected = this.players.filter((p) => !p.eliminated && !p.protected && p.hand.length > 0);
      const shielded = this.players.filter((p) => !p.eliminated && p.protected);

      for (const p of affected) {
        this.drawPile.push(p.hand.pop());
      }
      this.drawPile = shuffle(this.drawPile);
      for (const p of affected) {
        const dealt = this.drawPile.pop();
        if (dealt) p.hand.push(dealt);
        this.aiKnownHands.delete(p.seatIndex);
        if (!p.isAI && dealt) {
          const dDef = PETS_CARDS[dealt.value];
          this.privateHints.set(
            p.id,
            `🐹 ¡Hámster Malabarista (7) barajó las manos! Tu nueva carta es ${dDef.emoji} ${dealt.value} (${dDef.name}).`
          );
        }
      }

      this.emitEvent('pets_juggled', { seat: active.seatIndex, affectedSeats: affected.map((p) => p.seatIndex) });
      const shieldNote =
        shielded.length > 0
          ? ` (salvo ${shielded.map((p) => p.name).join(', ')} con 🐢 Escudo)`
          : '';
      this.pushLog(
        `🐹 ¡${active.name} jugó Hámster Malabarista (7)! Todos devuelven su carta al mazo, se baraja y reciben una nueva${shieldNote}.`,
        '#f472b6'
      );
    } else if (card.value === 9) {
      // 9 — Not A Pet!: any non-eliminated, non-shielded rival holding 10 (King Cat) MUST swap it with your hand card
      if (active.hand[0]?.value === 10) {
        this.privateHints.set(active.id, '🪴 Como ya tienes al Rey Gato (10), ¡No es Mascota! (9) no tiene efecto.');
        this.pushLog(`🪴 ${active.name} jugó ¡No es Mascota! (9), pero nadie sin escudo entregó al Rey Gato.`, '#94a3b8');
      } else {
        const kingHolder = this.players.find(
          (p) => p.seatIndex !== active.seatIndex && !p.eliminated && p.hand[0]?.value === 10
        );
        if (kingHolder && !kingHolder.protected && active.hand.length > 0) {
          const given = active.hand[0];
          const king = kingHolder.hand[0];
          active.hand[0] = king;
          kingHolder.hand[0] = given;

          // Everyone saw the swap, so the whole table knows active now holds King Cat (10)
          this.aiKnownHands.set(active.seatIndex, 10);
          if (active.isAI) {
            this.aiKnownHands.set(kingHolder.seatIndex, given.value);
          } else {
            this.aiKnownHands.delete(kingHolder.seatIndex);
          }

          const gDef = PETS_CARDS[given.value];
          this.privateHints.set(
            active.id,
            `🪴 ¡GOLPE REAL! Le robaste al 👑 10 (Rey Gato) a ${kingHolder.name} a cambio de ${gDef.emoji} ${given.value}.`
          );
          this.privateHints.set(
            kingHolder.id,
            `🪴 ¡${active.name} jugó ¡No es Mascota! (9) y te robó al Rey Gato (10)! Ahora tienes ${gDef.emoji} ${given.value} (${gDef.name}).`
          );
          this.emitEvent('pets_king_stolen', { fromSeat: kingHolder.seatIndex, toSeat: active.seatIndex });
          this.pushLog(
            `🪴 ¡GOLPE REAL! ${active.name} jugó ¡No es Mascota! (9) y le ROBÓ al 👑 Rey Gato (10) a ${kingHolder.name}!`,
            '#facc15'
          );
        } else {
          if (kingHolder && kingHolder.protected) {
            this.privateHints.set(
              kingHolder.id,
              '🐢 ¡Tu Tortuga Escudo bloqueó ¡No es Mascota! (9) y protegió a tu Rey Gato (10)!'
            );
          }
          this.pushLog(`🪴 ${active.name} jugó ¡No es Mascota! (9), pero nadie sin escudo entregó al Rey Gato.`, '#94a3b8');
        }
      }
    } else if (card.value === 8) {
      if (target && active.hand.length > 0 && target.hand.length > 0) {
        const myCard = active.hand[0];
        const theirCard = target.hand[0];
        active.hand[0] = theirCard;
        target.hand[0] = myCard;

        this.aiKnownHands.delete(active.seatIndex);
        this.aiKnownHands.delete(target.seatIndex);
        if (active.isAI) this.aiKnownHands.set(target.seatIndex, myCard.value);
        if (target.isAI) this.aiKnownHands.set(active.seatIndex, theirCard.value);

        const gotDef = PETS_CARDS[theirCard.value];
        const gaveDef = PETS_CARDS[myCard.value];
        this.privateHints.set(
          active.id,
          `🦀 Intercambiaste con ${target.name}: ahora tienes ${gotDef.emoji} ${theirCard.value} (${gotDef.name}).`
        );
        this.privateHints.set(
          target.id,
          `🦀 ${active.name} usó Cangrejo (8) contigo: ahora tienes ${gaveDef.emoji} ${myCard.value} (${gaveDef.name}).`
        );
        this.pushLog(`🦀 ${active.name} intercambió su carta secreta con ${target.name} (Cangrejo 8).`, '#c084fc');
      } else {
        this.pushLog(`🦀 ${active.name} jugó Cangrejo (8), pero todos los rivales tienen escudo.`, '#94a3b8');
      }
    } else if (card.value === 5) {
      // 5 — Snake Sorcerer: force a non-eliminated, non-shielded rival to play their card face up without its action and draw a new card
      if (target && target.hand.length > 0) {
        const discarded = target.hand.pop();
        target.discard.push(discarded);
        const dDef = PETS_CARDS[discarded.value];
        this.pushLog(
          `🐍 ${active.name} obligó a ${target.name} a poner boca arriba ${dDef.emoji} ${discarded.value} (${dDef.name}) sin activar su efecto.`,
          '#2dd4bf'
        );

        if (discarded.value === 10) {
          this.eliminatePlayer(target, 'fue obligado a poner boca arriba al Rey Gato (10)');
        } else {
          let drewSetAside = false;
          let replacement = this.drawPile.pop() || null;
          if (!replacement && this.setAsideCard) {
            replacement = this.setAsideCard;
            this.setAsideCard = null;
            drewSetAside = true;
          }
          if (replacement) {
            target.hand.push(replacement);
            const rDef = PETS_CARDS[replacement.value];
            this.privateHints.set(
              target.id,
              `🐍 ${active.name} te hizo descartar tu carta. Robaste ${drewSetAside ? 'la carta oculta apartada: ' : ''}${rDef.emoji} ${replacement.value} (${rDef.name}).`
            );
          }
        }
        this.aiKnownHands.delete(target.seatIndex);
      } else {
        this.pushLog(`🐍 ${active.name} jugó Serpiente Maga (5), pero todos los rivales tienen escudo.`, '#94a3b8');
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
          this.pushLog(`🤝 ¡Empate en el duelo! Ambos tienen la misma carta y sobreviven.`, '#94a3b8');
          this.privateHints.set(active.id, `🐰 Empate: ${target.name} también tiene un ${theirVal}.`);
          this.privateHints.set(target.id, `🐰 Empate: ${active.name} también tiene un ${myVal}.`);
          if (active.isAI) this.aiKnownHands.set(target.seatIndex, theirVal);
          if (target.isAI) this.aiKnownHands.set(active.seatIndex, myVal);
        }
      } else {
        this.pushLog(`🐰 ${active.name} jugó Conejo (3), pero todos los rivales tienen escudo.`, '#94a3b8');
      }
    } else if (card.value === 1) {
      if (target && target.hand.length > 0) {
        const gVal = Number(guessValue);
        const actual = target.hand[0].value;
        const gDef = PETS_CARDS[gVal];
        this.pushLog(`🐟 ${active.name} adivina que ${target.name} tiene ${gDef.emoji} ${gVal} (${gDef.name})...`, '#38bdf8');
        if (actual === gVal) {
          this.eliminatePlayer(target, `le adivinaron su ${gDef.emoji} ${actual} (${gDef.name})`);
        } else {
          this.pushLog(`💨 Fallo: ${target.name} no tenía el ${gVal}.`, '#94a3b8');
        }
      } else {
        this.pushLog(`🐟 ${active.name} jugó Pez Bola Cristal (1), pero todos los rivales tienen escudo.`, '#94a3b8');
      }
    }

    this.advanceOrFinishRound();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveMouseTrapper(playerId, depthFromTop = 0) {
    if (this.phase !== 'mouse_decision' || !this.pendingAction || this.pendingAction.type !== 'mouse_trapper') {
      return { ok: false, error: 'No hay ninguna acción pendiente de Ratón Trampero.' };
    }
    if (this.pendingAction.playerId !== playerId) {
      return { ok: false, error: 'Solo quien jugó Ratón Trampero puede colocar la carta.' };
    }

    const active = this.players[this.pendingAction.seatIndex];
    const peeked = this.pendingAction.peekedCard;
    const maxDepth = this.drawPile.length; // 0 = top (next drawn), maxDepth = bottom
    const depth = Math.max(0, Math.min(maxDepth, Math.floor(Number(depthFromTop) || 0)));
    const insertIdx = this.drawPile.length - depth;
    this.drawPile.splice(insertIdx, 0, peeked);

    const pDef = PETS_CARDS[peeked.value];
    let posLabel = 'arriba del todo (próxima carta a robar)';
    if (maxDepth === 0) {
      posLabel = 'de vuelta arriba (única carta del mazo)';
    } else if (depth === maxDepth) {
      posLabel = 'al fondo del mazo';
    } else if (depth > 0) {
      posLabel = `en la posición #${depth + 1} desde arriba`;
    }

    if (active) {
      this.privateHints.set(
        active.id,
        `🐭 Espiaste ${pDef.emoji} ${peeked.value} (${pDef.name}) y la colocaste ${posLabel}.`
      );
      this.pushLog(`🐭 ${active.name} devolvió la carta al mazo en secreto.`, '#60a5fa');
    }

    this.pendingAction = null;
    this.phase = 'playing';
    this.advanceOrFinishRound();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveGraveDigger(playerId, doSwap = false) {
    if (this.phase !== 'digger_decision' || !this.pendingAction || this.pendingAction.type !== 'grave_digger') {
      return { ok: false, error: 'No hay ninguna acción pendiente de Perro Excavador.' };
    }
    if (this.pendingAction.playerId !== playerId) {
      return { ok: false, error: 'Solo quien jugó Perro Excavador puede decidir el intercambio.' };
    }

    const active = this.players[this.pendingAction.seatIndex];
    if (active && active.hand.length > 0 && this.setAsideCard) {
      if (Boolean(doSwap)) {
        const prev = active.hand[0];
        active.hand[0] = this.setAsideCard;
        this.setAsideCard = prev;
        this.aiKnownHands.delete(active.seatIndex);
        const newDef = PETS_CARDS[active.hand[0].value];
        this.privateHints.set(
          active.id,
          `🐶 ¡Cambiaste por la carta oculta! Ahora tienes ${newDef.emoji} ${active.hand[0].value} (${newDef.name}).`
        );
      } else {
        const seenDef = PETS_CARDS[this.setAsideCard.value];
        const keptDef = PETS_CARDS[active.hand[0].value];
        this.privateHints.set(
          active.id,
          `🐶 Viste ${seenDef.emoji} ${this.setAsideCard.value} (${seenDef.name}) apartada y decidiste quedarte tu ${keptDef.emoji} ${active.hand[0].value}.`
        );
      }
      this.pushLog(`🐶 ${active.name} inspeccionó la carta apartada con Perro Excavador (6) en secreto.`, '#fbbf24');
    }

    this.pendingAction = null;
    this.phase = 'playing';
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
        // Official Power Hungry Pets tiebreaker: highest single face-up card played in front of the player (then next highest)
        const compareFaceUpDesc = (a, b) => {
          const da = a.discard.map((c) => c.value).sort((x, y) => y - x);
          const db = b.discard.map((c) => c.value).sort((x, y) => y - x);
          const len = Math.max(da.length, db.length);
          for (let i = 0; i < len; i++) {
            const va = da[i] ?? -1;
            const vb = db[i] ?? -1;
            if (vb !== va) return vb - va;
          }
          return 0;
        };

        const sorted = [...alive].sort((a, b) => {
          const va = a.hand[0]?.value ?? -1;
          const vb = b.hand[0]?.value ?? -1;
          if (vb !== va) return vb - va;
          return compareFaceUpDesc(a, b);
        });
        roundWinner = sorted[0];
        const wVal = roundWinner.hand[0]?.value ?? 0;
        const tiedTop = sorted.filter((p) => (p.hand[0]?.value ?? -1) === wVal);
        if (tiedTop.length > 1) {
          const bestPlayed = Math.max(-1, ...roundWinner.discard.map((c) => c.value));
          const bpTxt = bestPlayed >= 0 ? ` con su carta jugada más alta (${PETS_CARDS[bestPlayed].emoji} ${bestPlayed})` : '';
          reason = `👑 ¡Empate en mano con ${PETS_CARDS[wVal].emoji} ${wVal}! Desempate por carta jugada: gana ${roundWinner.name}${bpTxt}.`;
        } else {
          reason = `👑 ¡Duelo final de mazo vacío! ${roundWinner.name} gana la ronda con ${PETS_CARDS[wVal].emoji} ${wVal} (${PETS_CARDS[wVal].name}).`;
        }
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
    this.emitEvent('pets_round_won', { round: this.round, winnerSeat: roundWinner.seatIndex, reason });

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

    // Handle 2-step pending decisions for AI (or disconnected humans taken over by AI)
    if (this.phase === 'mouse_decision' && this.pendingAction?.type === 'mouse_trapper') {
      const actor = this.players[this.pendingAction.seatIndex];
      if (!actor || !actor.isAI) return false;
      const val = this.pendingAction.peekedCard.value;
      const maxD = this.drawPile.length;
      const aliveCount = this.players.filter((p) => !p.eliminated).length;
      let depth = 0;
      if (maxD > 0) {
        if (val >= 8) {
          // Try to time the card so the AI itself draws it on its next turn, or bury it at the bottom
          depth = aliveCount <= maxD + 1 ? Math.min(maxD, Math.max(1, aliveCount - 1)) : maxD;
        } else if (val <= 2) {
          // Leave weak cards on top for the next rival
          depth = 0;
        } else {
          depth = Math.random() < 0.5 ? 0 : maxD;
        }
      }
      this.resolveMouseTrapper(actor.id, depth);
      return true;
    }

    if (this.phase === 'digger_decision' && this.pendingAction?.type === 'grave_digger') {
      const actor = this.players[this.pendingAction.seatIndex];
      if (!actor || !actor.isAI) return false;
      const myVal = actor.hand[0]?.value ?? -1;
      const asideVal = this.setAsideCard?.value ?? -1;
      let doSwap = false;
      if (myVal === 10) {
        doSwap = false;
      } else if (asideVal === 10) {
        doSwap = true;
      } else if (asideVal === 0 && this.drawPile.length <= 3 && myVal <= 6) {
        doSwap = true;
      } else {
        doSwap = asideVal > myVal;
      }
      this.resolveGraveDigger(actor.id, doSwap);
      return true;
    }

    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI || active.eliminated || active.hand.length === 0) return false;

    const hand = active.hand;
    const validRivals = this.getValidRivalTargets(active.seatIndex);

    // Never willingly play 10 (King Cat) if another card exists!
    const safeCards = hand.filter((c) => c.value !== 10);
    const pool = safeCards.length > 0 ? safeCards : hand;

    // Smart card selection:
    // 1) If we hold 9 (Not A Pet!) and know an unshielded rival has 10, steal it immediately!
    const card9 = pool.find((c) => c.value === 9);
    const knownKingRival = validRivals.find((r) => this.aiKnownHands.get(r.seatIndex) === 10);
    if (card9 && knownKingRival && !hand.some((c) => c.value === 10)) {
      this.playCard(active.id, card9.uid);
      return true;
    }

    // 2) If we hold 5 (Snake Sorcerer) and know an unshielded rival has 10, eliminate them!
    const card5 = pool.find((c) => c.value === 5);
    if (card5 && knownKingRival) {
      this.playCard(active.id, card5.uid, knownKingRival.seatIndex);
      return true;
    }

    // 3) If we hold 1 (Crystal Bowl) and know a rival's card (!= 1), snipe them!
    const card1 = pool.find((c) => c.value === 1);
    const knownSnipeRival = validRivals.find((r) => {
      const kv = this.aiKnownHands.get(r.seatIndex);
      return kv !== undefined && kv !== 1;
    });
    if (card1 && knownSnipeRival) {
      this.playCard(active.id, card1.uid, knownSnipeRival.seatIndex, this.aiKnownHands.get(knownSnipeRival.seatIndex));
      return true;
    }

    // Otherwise prefer playing lower utility card while keeping high card (avoid wasting 7 if holding 9/10)
    const ranked = [...pool].sort((a, b) => {
      const hasHigh = hand.some((c) => c.value >= 9);
      const score = (c) => {
        if (c.value === 7 && hasHigh) return 50; // keep our 9/10 instead of shuffling it away
        if (c.value === 9 && hand.some((x) => x.value === 10)) return 45; // 9 does nothing if holding 10
        if (c.value === 0 && this.drawPile.length <= 3) return 40; // maybe keep 0 late to ambush King Cat
        return c.value;
      };
      return score(a) - score(b);
    });

    const chosen = ranked[0];
    const other = hand.find((c) => c.uid !== chosen.uid) || chosen;

    let targetSeat = validRivals.length > 0 ? validRivals[Math.floor(Math.random() * validRivals.length)].seatIndex : null;
    let guessValue = null;

    if (chosen.value === 1 && targetSeat !== null) {
      // Pick from unseen card numbers (0 or 2..10, now including 9 since there's no fake trap!)
      const seen = {};
      for (const p of this.players) {
        for (const c of p.discard) seen[c.value] = (seen[c.value] || 0) + 1;
      }
      for (const c of this.removedFaceUp) seen[c.value] = (seen[c.value] || 0) + 1;
      const candidates = [];
      for (const v of [0, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        const left = PETS_CARDS[v].copies - (seen[v] || 0) - (other.value === v ? 1 : 0);
        for (let k = 0; k < Math.max(0, left); k++) candidates.push(v);
      }
      guessValue =
        candidates.length > 0
          ? candidates[Math.floor(Math.random() * candidates.length)]
          : [2, 3, 4, 5, 8, 9, 10][Math.floor(Math.random() * 7)];
    } else if (chosen.value === 3 && targetSeat !== null && other.value <= 2 && ranked.length > 1) {
      // Avoid dueling with a tiny card if we have another safe card
      const alt = ranked[1];
      this.playCard(active.id, alt.uid, targetSeat, alt.value === 1 ? 3 : null);
      return true;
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

    // Privacy-safe pendingAction payload (secrets ONLY sent to the active decision-maker!)
    let pendingAction = null;
    if (this.pendingAction) {
      const actor = this.players[this.pendingAction.seatIndex];
      const isActor = Boolean(viewer && viewer.id === this.pendingAction.playerId);
      if (this.pendingAction.type === 'mouse_trapper') {
        pendingAction = {
          type: 'mouse_trapper',
          seatIndex: this.pendingAction.seatIndex,
          playerName: actor?.name || '',
          remainingCount: this.drawPile.length,
          ...(isActor ? { peekedValue: this.pendingAction.peekedCard.value } : {})
        };
      } else if (this.pendingAction.type === 'grave_digger') {
        pendingAction = {
          type: 'grave_digger',
          seatIndex: this.pendingAction.seatIndex,
          playerName: actor?.name || '',
          ...(isActor && actor?.hand[0] && this.setAsideCard
            ? { myCardValue: actor.hand[0].value, setAsideValue: this.setAsideCard.value }
            : {})
        };
      }
    }

    return {
      gameType: 'powerhungrypets',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      round: this.round,
      tokensToWin: this.tokensToWin,
      turnIndex: this.turnIndex,
      drawCount: this.drawPile.length + (this.pendingAction?.type === 'mouse_trapper' ? 1 : 0),
      hasSetAside: Boolean(this.setAsideCard),
      removedFaceUp: this.removedFaceUp.map((c) => c.value),
      pendingAction,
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
