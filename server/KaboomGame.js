import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  buildKaboomUniversePools,
  scoreKaboomPlatform
} from '../shared/kaboomUniverseCards.js';

const AI_NAMES = ['Kroom (IA)', 'Zorg (IA)', 'Xena (IA)', 'Blorp (IA)', 'Nova (IA)'];
const MAX_PLATFORM = 5;
const MAX_ROUNDS = 2;
const MAX_BOUNCES = 6;

export class KaboomGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('kaboom', roomId, isPublic, 6);
    this.round = 1;
    this.maxRounds = MAX_ROUNDS;
    this.deck = [];
    this.discard = [];
    this.actionsLeft = 2;
    this.rescuedThisTurn = false;
    this.pendingThreat = null; // { type: 'meteor'|'laser', sourceSeat, targetDinoUid?, bounces, queue: [seatIdx,...] }
    this.pendingDrawsAfterThreat = 0;
    this.lastDiceRolls = []; // [{ seatIndex, playerName, dinoName, dinoId, roll, hit, killed }]
    this.lastRoundSummary = '';
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        hand: [],
        platform: [],
        kredits: 0,
        lastRoundKredits: 0
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `ku-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        hand: [],
        platform: [],
        kredits: 0,
        lastRoundKredits: 0
      });
    }

    this.round = 1;
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.lastRoundSummary = '';
    this.log = [];

    this.dealRound(1);
    this.pushLog(
      `🛸 ¡Comienza KABOOM UNIVERSE (${targetCount} alienígenas · ${this.maxRounds} rondas)! Rescata 5 especies de dinosaurios antes de que caiga ¡KABOOM!.`,
      '#06b6d4'
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  dealRound(roundNum) {
    this.round = roundNum;
    const { safePool, meteorPool, kaboomCard } = buildKaboomUniversePools();
    const shuffledSafe = shuffle(safePool);

    for (const p of this.players) {
      p.hand = [];
      p.platform = [];
      for (let i = 0; i < 3; i++) {
        if (shuffledSafe.length > 0) p.hand.push(shuffledSafe.pop());
      }
    }

    // Combine remaining safe cards + all 8 Meteor Shower cards, then hide ¡KABOOM! in the bottom half
    const mainDeck = shuffle([...shuffledSafe, ...meteorPool]);
    // Because we draw via deck.pop(), index 0 is the very bottom and length-1 is the top.
    const maxInsertIdx = Math.max(1, Math.floor(mainDeck.length * 0.48));
    const insertIdx = Math.floor(Math.random() * maxInsertIdx);
    mainDeck.splice(insertIdx, 0, kaboomCard);

    this.deck = mainDeck;
    this.discard = [];
    this.actionsLeft = 2;
    this.rescuedThisTurn = false;
    this.pendingThreat = null;
    this.pendingDrawsAfterThreat = 0;
    this.lastDiceRolls = [];
    this.phase = 'playing';
  }

  hasFiveUniqueSpecies(p) {
    return new Set((p.platform || []).map((d) => d.species)).size >= 5;
  }

  rescueDino(playerId, cardUid) {
    if (this.phase !== 'playing') return { ok: false, error: 'Ahora no puedes rescatar dinosaurios.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones en este turno.' };
    if (this.rescuedThisTurn) return { ok: false, error: 'Solo puedes rescatar 1 dinosaurio por turno.' };
    if (p.platform.length >= MAX_PLATFORM) return { ok: false, error: 'Tu plataforma ya está llena (máx. 5 dinosaurios).' };

    const idx = p.hand.findIndex((c) => c.uid === cardUid && c.kind === 'dino');
    if (idx === -1) return { ok: false, error: 'Carta de dinosaurio no encontrada en tu mano.' };

    const [dino] = p.hand.splice(idx, 1);
    p.platform.push({ ...dino, injured: false });
    this.rescuedThisTurn = true;
    this.actionsLeft -= 1;

    const uniq = new Set(p.platform.map((d) => d.species)).size;
    this.pushLog(`🛸 ${p.name} rescata un ${dino.emoji} ${dino.name} (${p.platform.length}/5 en plataforma · ${uniq}/5 especies).`, p.color);
    this.lastActivity = Date.now();

    if (this.hasFiveUniqueSpecies(p)) {
      this.finishRound('5_species', p);
      return { ok: true };
    }
    if (this.actionsLeft <= 0) this.advanceTurn();
    return { ok: true };
  }

  drawFromDeck(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'Ahora no puedes robar del mazo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    this.drawOneCard(p, true);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawOneCard(p, costsActionIfSafe = true) {
    if (this.deck.length === 0) {
      const recyclable = this.discard.filter((c) => c.kind !== 'kaboom');
      if (recyclable.length === 0) {
        this.finishRound('deck_empty', p);
        return 'ended';
      }
      this.deck = shuffle(recyclable);
      this.discard = [];
      this.pushLog('♻️ Se baraja el descarte para continuar la misión espacial.', '#94a3b8');
    }

    const card = this.deck.pop();

    // 1. ¡KABOOM! — Immediate Round End!
    if (card.kind === 'kaboom') {
      this.discard.push(card);
      this.pushLog(`💥 ¡${p.name} ha robado la carta ¡KABOOM!! ¡El gran asteroide impacta la Tierra!`, '#ec4899');
      this.finishRound('kaboom', p);
      return 'kaboom';
    }

    // 2. ☄️ Meteor Shower — Free event (does NOT cost an action!)
    if (card.kind === 'meteor') {
      this.discard.push(card);
      const n = this.players.length;
      const leftSeat = (p.seatIndex - 1 + n) % n;
      const rightSeat = (p.seatIndex + 1) % n;
      const candidates = [...new Set([p.seatIndex, leftSeat, rightSeat])];
      const affected = candidates.filter((s) => this.players[s]?.platform.length > 0);

      if (affected.length === 0) {
        this.pushLog(`☄️ ${p.name} robó Lluvia de Meteoritos, ¡pero nadie tenía dinosaurios en plataforma! (No gasta acción)`, '#f97316');
        return 'meteor_miss';
      }

      this.pendingThreat = {
        type: 'meteor',
        sourceSeat: p.seatIndex,
        bounces: 0,
        queue: affected
      };
      this.phase = 'threat_react';
      const names = affected.map((s) => this.players[s].name).join(', ');
      this.pushLog(`☄️ ¡LLUVIA DE METEORITOS robada por ${p.name}! (No gasta acción) Amenaza a: ${names}.`, '#f97316');
      return 'meteor';
    }

    // 3. Normal safe card
    p.hand.push(card);
    if (costsActionIfSafe) {
      this.actionsLeft -= 1;
      this.pushLog(`🃏 ${p.name} roba 1 carta del mazo (${this.deck.length} restantes).`, '#94a3b8');
      if (this.actionsLeft <= 0 && this.phase === 'playing') {
        this.advanceTurn();
      }
    }
    return 'safe';
  }

  playActionCard(playerId, cardUid, params = {}) {
    if (this.phase !== 'playing') return { ok: false, error: 'Ahora no puedes jugar cartas de acción.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    const idx = p.hand.findIndex((c) => c.uid === cardUid && c.kind === 'action');
    if (idx === -1) return { ok: false, error: 'Carta de acción no encontrada en tu mano.' };
    const card = p.hand[idx];

    if (card.id === 'act_medkit') {
      const injured = p.platform.filter((d) => d.injured);
      if (injured.length === 0) return { ok: false, error: 'No tienes ningún dinosaurio herido que curar.' };
      p.hand.splice(idx, 1);
      this.discard.push(card);
      injured.forEach((d) => {
        d.injured = false;
      });
      this.actionsLeft -= 1;
      this.pushLog(`🩹 ${p.name} usa Botiquín Alienígena y cura a ${injured.length} dinosaurio(s) herido(s)!`, '#10b981');
    } else if (card.id === 'act_spy') {
      p.hand.splice(idx, 1);
      this.discard.push(card);
      this.actionsLeft -= 1;
      this.pushLog(`📡 ${p.name} despliega Sonda Espacial y roba 2 cartas...`, '#3b82f6');
      const r1 = this.drawOneCard(p, false);
      if (r1 === 'kaboom' || r1 === 'ended') {
        this.lastActivity = Date.now();
        return { ok: true };
      }
      if (r1 === 'meteor') {
        this.pendingDrawsAfterThreat = 1;
        this.lastActivity = Date.now();
        return { ok: true };
      }
      const r2 = this.drawOneCard(p, false);
      if (r2 === 'kaboom' || r2 === 'ended' || r2 === 'meteor') {
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else if (card.id === 'act_abduct') {
      if (p.platform.length >= MAX_PLATFORM) {
        return { ok: false, error: 'Tu plataforma está llena (máx. 5 dinosaurios).' };
      }
      const tSeat = Number(params.targetSeat);
      const target = this.players[tSeat];
      if (!target || target.id === p.id || target.platform.length === 0) {
        return { ok: false, error: 'Elige un dinosaurio de un rival para abducir.' };
      }
      const dIdx = params.targetDinoUid
        ? target.platform.findIndex((d) => d.uid === params.targetDinoUid)
        : 0;
      if (dIdx === -1) return { ok: false, error: 'Dinosaurio objetivo no encontrado.' };

      p.hand.splice(idx, 1);
      this.discard.push(card);
      const [stolen] = target.platform.splice(dIdx, 1);
      p.platform.push(stolen);
      this.actionsLeft -= 1;
      this.pushLog(`🛸 ¡RAYO TRACTOR! ${p.name} abduce al ${stolen.emoji} ${stolen.name} de ${target.name}!`, '#06b6d4');

      if (this.hasFiveUniqueSpecies(p)) {
        this.finishRound('5_species', p);
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else if (card.id === 'act_swap') {
      if (p.platform.length === 0) return { ok: false, error: 'Necesitas al menos 1 dinosaurio propio en plataforma.' };
      const tSeat = Number(params.targetSeat);
      const target = this.players[tSeat];
      if (!target || target.id === p.id || target.platform.length === 0) {
        return { ok: false, error: 'Elige un dinosaurio rival para intercambiar.' };
      }
      const ownIdx = params.ownDinoUid ? p.platform.findIndex((d) => d.uid === params.ownDinoUid) : 0;
      const theirIdx = params.targetDinoUid ? target.platform.findIndex((d) => d.uid === params.targetDinoUid) : 0;
      if (ownIdx === -1 || theirIdx === -1) return { ok: false, error: 'Selecciona ambos dinosaurios.' };

      p.hand.splice(idx, 1);
      this.discard.push(card);
      const mine = p.platform[ownIdx];
      const theirs = target.platform[theirIdx];
      p.platform[ownIdx] = theirs;
      target.platform[theirIdx] = mine;
      this.actionsLeft -= 1;
      this.pushLog(
        `🔄 ¡INTERCAMBIO CUÁNTICO! ${p.name} cambia su ${mine.emoji} ${mine.name} por el ${theirs.emoji} ${theirs.name} de ${target.name}!`,
        '#8b5cf6'
      );

      if (this.hasFiveUniqueSpecies(p)) {
        this.finishRound('5_species', p);
        this.lastActivity = Date.now();
        return { ok: true };
      }
      if (this.hasFiveUniqueSpecies(target)) {
        this.finishRound('5_species', target);
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else if (card.id === 'act_laser') {
      const tSeat = Number(params.targetSeat);
      const target = this.players[tSeat];
      if (!target || target.id === p.id || target.platform.length === 0) {
        return { ok: false, error: 'Elige un dinosaurio rival al que disparar el Rayo Láser.' };
      }
      const dIdx = params.targetDinoUid
        ? target.platform.findIndex((d) => d.uid === params.targetDinoUid)
        : 0;
      if (dIdx === -1) return { ok: false, error: 'Dinosaurio objetivo no encontrado.' };

      p.hand.splice(idx, 1);
      this.discard.push(card);
      this.actionsLeft -= 1;

      const targetDino = target.platform[dIdx];
      const hasShield = target.hand.some((c) => c.id === 'react_deflect');
      if (hasShield) {
        this.pendingThreat = {
          type: 'laser',
          sourceSeat: p.seatIndex,
          targetDinoUid: targetDino.uid,
          bounces: 0,
          queue: [target.seatIndex]
        };
        this.phase = 'threat_react';
        this.pushLog(`🔫 ¡${p.name} dispara un Rayo Láser al ${targetDino.emoji} ${targetDino.name} de ${target.name}!`, '#f43f5e');
        this.lastActivity = Date.now();
        return { ok: true };
      }
      this.applyLaserStrike(target, targetDino.uid);
    } else {
      return { ok: false, error: 'Acción desconocida.' };
    }

    this.lastActivity = Date.now();
    if (this.phase === 'playing' && this.actionsLeft <= 0) {
      this.advanceTurn();
    }
    return { ok: true };
  }

  applyLaserStrike(victim, preferredUid = null) {
    if (!victim || victim.platform.length === 0) return;
    let idx = preferredUid ? victim.platform.findIndex((d) => d.uid === preferredUid) : -1;
    if (idx === -1) idx = 0;
    const dino = victim.platform[idx];
    if (dino.injured) {
      victim.platform.splice(idx, 1);
      this.discard.push(dino);
      this.pushLog(`💥🔫 ¡Impacto letal! El ${dino.emoji} ${dino.name} de ${victim.name} queda EXTINGUIDO.`, '#ef4444');
    } else {
      dino.injured = true;
      this.pushLog(`🔫 ¡Rayo Láser! El ${dino.emoji} ${dino.name} de ${victim.name} queda HERIDO 🩹.`, '#f43f5e');
    }
  }

  resolveThreat(playerId, { deflect = false, targetSeat = null } = {}) {
    if (this.phase !== 'threat_react' || !this.pendingThreat || this.pendingThreat.queue.length === 0) {
      return { ok: false, error: 'No hay ningún meteorito ni láser pendiente.' };
    }
    const pendingSeat = this.pendingThreat.queue[0];
    const p = this.players[pendingSeat];
    if (!p || p.id !== playerId) return { ok: false, error: 'Esperando la reacción de otro jugador.' };

    if (deflect) {
      const sIdx = p.hand.findIndex((c) => c.id === 'react_deflect');
      if (sIdx === -1) return { ok: false, error: 'No tienes ningún Escudo Rebote en la mano.' };
      if (this.pendingThreat.bounces >= MAX_BOUNCES) {
        return { ok: false, error: 'Límite máximo de rebotes alcanzado en este impacto.' };
      }
      let destSeat = Number(targetSeat);
      if (
        Number.isNaN(destSeat) ||
        destSeat === p.seatIndex ||
        !this.players[destSeat] ||
        this.players[destSeat].platform.length === 0
      ) {
        const fallback = this.players.find((r) => r.seatIndex !== p.seatIndex && r.platform.length > 0);
        if (!fallback) {
          // Deflect into deep space if no rival has dinos!
          const [shield] = p.hand.splice(sIdx, 1);
          this.discard.push(shield);
          this.pendingThreat.queue.shift();
          this.pushLog(`🛡️ ¡${p.name} usa Escudo Rebote y desvía el peligro al espacio profundo!`, '#facc15');
          this.afterThreatStep();
          this.lastActivity = Date.now();
          return { ok: true };
        }
        destSeat = fallback.seatIndex;
      }

      const [shield] = p.hand.splice(sIdx, 1);
      this.discard.push(shield);
      this.pendingThreat.queue[0] = destSeat;
      this.pendingThreat.targetDinoUid = null;
      this.pendingThreat.bounces += 1;
      const destName = this.players[destSeat].name;
      this.pushLog(
        `🛡️ ¡${p.name} activa ESCUDO REBOTE y desvía el ${this.pendingThreat.type === 'meteor' ? 'Meteorito ☄️' : 'Rayo Láser 🔫'} hacia ${destName}!`,
        '#facc15'
      );
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // Accept impact!
    this.pendingThreat.queue.shift();
    if (this.pendingThreat.type === 'meteor') {
      const rolls = [];
      const surviving = [];
      for (const dino of p.platform) {
        const roll = Math.floor(Math.random() * 12) + 1;
        const hit = roll >= 7;
        let killed = false;
        if (hit) {
          if (dino.injured) {
            killed = true;
            this.discard.push(dino);
          } else {
            dino.injured = true;
            surviving.push(dino);
          }
        } else {
          surviving.push(dino);
        }
        rolls.push({
          seatIndex: p.seatIndex,
          playerName: p.name,
          dinoName: dino.name,
          dinoEmoji: dino.emoji,
          dinoId: dino.id,
          roll,
          hit,
          killed
        });
      }
      p.platform = surviving;
      this.lastDiceRolls = rolls;
      const summary = rolls
        .map((r) => `${r.dinoEmoji} d12=${r.roll}${r.killed ? '💥' : r.hit ? '🩹' : '✅'}`)
        .join(' · ');
      this.pushLog(`🎲 Meteorito sobre ${p.name}: ${summary || 'sin dinosaurios'}`, '#f97316');
    } else {
      this.applyLaserStrike(p, this.pendingThreat.targetDinoUid);
    }

    this.afterThreatStep();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  afterThreatStep() {
    // Skip any queued seats that no longer have dinosaurs
    while (
      this.pendingThreat &&
      this.pendingThreat.queue.length > 0 &&
      this.players[this.pendingThreat.queue[0]]?.platform.length === 0
    ) {
      this.pendingThreat.queue.shift();
    }

    if (this.pendingThreat && this.pendingThreat.queue.length > 0) {
      return;
    }

    this.pendingThreat = null;
    this.phase = 'playing';

    // Resume any remaining card draws from Sonda Espacial
    const active = this.currentPlayer();
    while (this.pendingDrawsAfterThreat > 0 && this.phase === 'playing' && active) {
      this.pendingDrawsAfterThreat -= 1;
      const r = this.drawOneCard(active, false);
      if (r === 'kaboom' || r === 'ended' || r === 'meteor') return;
    }

    if (this.phase === 'playing' && this.actionsLeft <= 0) {
      this.advanceTurn();
    }
  }

  endTurn(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes terminar el turno ahora.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    this.pushLog(`⏭️ ${p.name} termina su turno.`, '#94a3b8');
    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceTurn() {
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.actionsLeft = 2;
    this.rescuedThisTurn = false;
  }

  finishRound(reason, triggerPlayer) {
    this.pendingThreat = null;
    this.pendingDrawsAfterThreat = 0;

    const breakdown = [];
    for (const p of this.players) {
      const sc = scoreKaboomPlatform(p.platform);
      p.lastRoundKredits = sc.total;
      p.kredits += sc.total;
      const bonusTxt = sc.fullSetBonus ? ' +3⭐5esp' : '';
      breakdown.push(`${p.name}: +${sc.total}🪙 (${sc.dinoCount} dinos, ${sc.uniqueSpecies} esp.${bonusTxt})`);
    }

    const cause =
      reason === '5_species'
        ? `🦖 ¡${triggerPlayer.name} reunió las 5 especies distintas!`
        : reason === 'kaboom'
          ? '💥 ¡El gran asteroide ¡KABOOM! puso fin a la ronda!'
          : '🃏 ¡Mazo agotado!';

    this.lastRoundSummary = `Fin Ronda ${this.round}/${this.maxRounds} · ${breakdown.join(' | ')}`;
    this.pushLog(`🏆 ${cause} ${this.lastRoundSummary}`, '#facc15');

    if (this.round < this.maxRounds) {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.dealRound(this.round + 1);
      this.pushLog(`🛸 ¡Comienza la RONDA ${this.round}/${this.maxRounds}! Nuevas plataformas y mazo mezclado.`, '#06b6d4');
    } else {
      const sorted = [...this.players].sort(
        (a, b) =>
          b.kredits - a.kredits ||
          scoreKaboomPlatform(b.platform).uniqueSpecies - scoreKaboomPlatform(a.platform).uniqueSpecies ||
          b.platform.length - a.platform.length
      );
      const w = sorted[0];
      this.finishGame(
        w.seatIndex,
        `🛸 ¡${w.name} conquista KABOOM UNIVERSE con ${w.kredits} Kréditos de Kroom! (${cause})`
      );
    }
  }

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;

    // 1. Handle AI Reaction to Meteor or Laser!
    if (this.phase === 'threat_react' && this.pendingThreat?.queue.length > 0) {
      const seat = this.pendingThreat.queue[0];
      const p = this.players[seat];
      if (!p || !p.isAI) return false;

      const hasShield = p.hand.some((c) => c.id === 'react_deflect');
      const shouldDeflect =
        hasShield &&
        this.pendingThreat.bounces < MAX_BOUNCES &&
        (p.platform.length >= 2 || p.platform.some((d) => d.injured));

      if (shouldDeflect) {
        const rivals = this.players
          .filter((r) => r.seatIndex !== p.seatIndex && r.platform.length > 0)
          .sort((a, b) => b.platform.length - a.platform.length || b.kredits - a.kredits);
        this.resolveThreat(p.id, { deflect: true, targetSeat: rivals[0]?.seatIndex ?? null });
      } else {
        this.resolveThreat(p.id, { deflect: false });
      }
      return true;
    }

    // 2. Normal AI turn
    const p = this.currentPlayer();
    if (!p || !p.isAI || this.phase !== 'playing') return false;

    // Priority 1: Rescue a NEW dinosaur species if allowed this turn
    if (!this.rescuedThisTurn && p.platform.length < MAX_PLATFORM) {
      const ownedSpecies = new Set(p.platform.map((d) => d.species));
      const newDino = p.hand.find((c) => c.kind === 'dino' && !ownedSpecies.has(c.species));
      const anyDino = newDino || p.hand.find((c) => c.kind === 'dino');
      if (anyDino) {
        this.rescueDino(p.id, anyDino.uid);
        return true;
      }
    }

    // Priority 2: Heal injured dinos with Medkit
    const medkit = p.hand.find((c) => c.id === 'act_medkit');
    if (medkit && p.platform.some((d) => d.injured)) {
      this.playActionCard(p.id, medkit.uid);
      return true;
    }

    // Priority 3: Abduct a needed species from a rival
    const abduct = p.hand.find((c) => c.id === 'act_abduct');
    if (abduct && p.platform.length < MAX_PLATFORM) {
      const owned = new Set(p.platform.map((d) => d.species));
      const rivals = this.players
        .filter((r) => r.seatIndex !== p.seatIndex && r.platform.length > 0)
        .sort((a, b) => b.platform.length - a.platform.length);
      if (rivals.length > 0) {
        const target = rivals[0];
        const bestDino = target.platform.find((d) => !owned.has(d.species)) || target.platform[0];
        this.playActionCard(p.id, abduct.uid, { targetSeat: target.seatIndex, targetDinoUid: bestDino.uid });
        return true;
      }
    }

    // Priority 4: Laser a leader's dinosaur (preferring injured to extinguish!)
    const laser = p.hand.find((c) => c.id === 'act_laser');
    if (laser) {
      const rivals = this.players
        .filter((r) => r.seatIndex !== p.seatIndex && r.platform.length > 0)
        .sort((a, b) => b.platform.length - a.platform.length);
      if (rivals.length > 0) {
        const target = rivals[0];
        const injuredDino = target.platform.find((d) => d.injured) || target.platform[0];
        this.playActionCard(p.id, laser.uid, { targetSeat: target.seatIndex, targetDinoUid: injuredDino.uid });
        return true;
      }
    }

    // Priority 5: Swap duplicate dino for a rival's missing species
    const swap = p.hand.find((c) => c.id === 'act_swap');
    if (swap && p.platform.length > 0) {
      const counts = {};
      p.platform.forEach((d) => {
        counts[d.species] = (counts[d.species] || 0) + 1;
      });
      const dupMine = p.platform.find((d) => counts[d.species] > 1) || p.platform.find((d) => d.injured);
      const owned = new Set(p.platform.map((d) => d.species));
      if (dupMine) {
        for (const r of this.players) {
          if (r.seatIndex === p.seatIndex) continue;
          const wanted = r.platform.find((d) => !owned.has(d.species) && !d.injured);
          if (wanted) {
            this.playActionCard(p.id, swap.uid, {
              ownDinoUid: dupMine.uid,
              targetSeat: r.seatIndex,
              targetDinoUid: wanted.uid
            });
            return true;
          }
        }
      }
    }

    // Priority 6: Spy probe (draw 2 cards) when hand is low
    const spy = p.hand.find((c) => c.id === 'act_spy');
    if (spy && p.hand.length <= 4) {
      this.playActionCard(p.id, spy.uid);
      return true;
    }

    // Default: Draw 1 card from deck
    this.drawFromDeck(p.id);
    return true;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.players.find((p) => p.id === viewerId);
    const pendingSeat = this.pendingThreat?.queue?.[0] ?? null;
    const myPendingThreat =
      this.phase === 'threat_react' && viewer && pendingSeat === viewer.seatIndex
        ? {
            type: this.pendingThreat.type,
            bounces: this.pendingThreat.bounces,
            canDeflect: viewer.hand.some((c) => c.id === 'react_deflect') && this.pendingThreat.bounces < MAX_BOUNCES,
            sourceName: this.players[this.pendingThreat.sourceSeat]?.name || 'Rival'
          }
        : null;

    return {
      roomId: this.roomId,
      gameType: 'kaboom',
      isPublic: this.isPublic,
      hostPlayerId: this.hostPlayerId,
      phase: this.phase,
      round: this.round,
      maxRounds: this.maxRounds,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      actionsLeft: this.actionsLeft,
      rescuedThisTurn: this.rescuedThisTurn,
      deckCount: this.deck.length,
      topDiscard: this.discard[this.discard.length - 1] || null,
      pendingThreatSeat: pendingSeat,
      pendingThreatType: this.pendingThreat?.type || null,
      myPendingThreat,
      lastDiceRolls: this.lastDiceRolls,
      lastRoundSummary: this.lastRoundSummary,
      myHand: viewer ? viewer.hand : [],
      players: this.players.map((p) => {
        const est = scoreKaboomPlatform(p.platform);
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected,
          handCount: p.hand.length,
          kredits: p.kredits,
          lastRoundKredits: p.lastRoundKredits,
          roundEstimate: est.total,
          uniqueSpecies: est.uniqueSpecies,
          platform: p.platform
        };
      }),
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      log: this.log.slice(0, 35),
      chat: this.chat.slice(-40)
    };
  }
}
