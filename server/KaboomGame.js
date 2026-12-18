import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  buildKaboomUniversePools,
  rollKaboomD12,
  scoreKaboomPlatform
} from '../shared/kaboomUniverseCards.js';

const AI_NAMES = ['Kroom (IA)', 'Zorg (IA)', 'Xena (IA)', 'Blorp (IA)', 'Nova (IA)'];
const MAX_PLATFORM = 5;
const MAX_TURN_HAND = 4; // Can expand temporarily up to 4 cards during your turn
const MAX_END_HAND = 3;  // Must discard down to 3 cards at end of turn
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
    this.pendingThreat = null; // { type: 'meteor', sourceSeat, bounces, queue: [seatIdx,...] }
    this.lastDiceRolls = []; // [{ seatIndex, playerName, dinoName, dinoEmoji, dinoId, faceId, icon, label, color, hit, killed }]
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
      `🛸 ¡Comienza KABOOM UNIVERSE (${targetCount} alienígenas · ${this.maxRounds} rondas)! Rescata 5 especies antes del ¡KABOOM! (mano máx. 4 en turno → 3 al cerrar).`,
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
      for (let i = 0; i < MAX_END_HAND; i++) {
        if (shuffledSafe.length > 0) p.hand.push(shuffledSafe.pop());
      }
    }

    // Combine remaining safe cards + all 8 Meteor Shower cards, then hide ¡KABOOM! in the bottom half
    const mainDeck = shuffle([...shuffledSafe, ...meteorPool]);
    const maxInsertIdx = Math.max(1, Math.floor(mainDeck.length * 0.48));
    const insertIdx = Math.floor(Math.random() * maxInsertIdx);
    mainDeck.splice(insertIdx, 0, kaboomCard);

    this.deck = mainDeck;
    this.discard = [];
    this.actionsLeft = 2;
    this.rescuedThisTurn = false;
    this.pendingThreat = null;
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
    if (this.actionsLeft <= 0) this.tryAdvanceTurn();
    return { ok: true };
  }

  drawFromDeck(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'Ahora no puedes robar del mazo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };
    if (p.hand.length >= MAX_TURN_HAND) {
      return { ok: false, error: 'Tu mano ya alcanzó el máximo temporal de 4 cartas en este turno. Juega una carta o termina turno.' };
    }

    if (this.deck.length === 0) {
      const recyclable = this.discard.filter((c) => c.kind !== 'kaboom');
      if (recyclable.length === 0) {
        this.finishRound('deck_empty', p);
        this.lastActivity = Date.now();
        return { ok: true };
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
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // 2. ☄️ Meteor Shower — Free event (does NOT spend an action!)
    if (card.kind === 'meteor') {
      this.discard.push(card);
      const n = this.players.length;
      const leftSeat = (p.seatIndex - 1 + n) % n;
      const rightSeat = (p.seatIndex + 1) % n;
      const candidates = [...new Set([p.seatIndex, leftSeat, rightSeat])];
      const affected = candidates.filter((s) => this.players[s]?.platform.length > 0);

      if (affected.length === 0) {
        this.pushLog(`☄️ ${p.name} robó Lluvia de Meteoritos, ¡pero nadie tenía dinosaurios en plataforma! (No gasta acción)`, '#f97316');
        this.lastActivity = Date.now();
        return { ok: true };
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
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // 3. Normal safe card — hand can temporarily expand to 4 during your turn!
    p.hand.push(card);
    this.actionsLeft -= 1;
    this.pushLog(`🃏 ${p.name} roba 1 carta del mazo (${p.hand.length} en mano · ${this.deck.length} en mazo).`, '#94a3b8');
    this.lastActivity = Date.now();

    if (this.actionsLeft <= 0) {
      this.tryAdvanceTurn();
    }
    return { ok: true };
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
    } else if (card.id === 'act_laser') {
      // Official rule: Laser Beams CANNOT be deflected with Shield — they strike immediately!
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

      const dino = target.platform[dIdx];
      if (dino.injured) {
        target.platform.splice(dIdx, 1);
        this.discard.push(dino);
        this.pushLog(`💥🔫 ¡RAYO LÁSER LETAL! ${p.name} extingue al ${dino.emoji} ${dino.name} de ${target.name}.`, '#ef4444');
      } else {
        dino.injured = true;
        this.pushLog(`🔫 ¡RAYO LÁSER! ${p.name} hiere al ${dino.emoji} ${dino.name} de ${target.name} 🩹.`, '#f43f5e');
      }
    } else {
      return { ok: false, error: 'Carta de acción no reconocida.' };
    }

    this.lastActivity = Date.now();
    if (this.phase === 'playing' && this.actionsLeft <= 0) {
      this.tryAdvanceTurn();
    }
    return { ok: true };
  }

  resolveThreat(playerId, { deflect = false, targetSeat = null } = {}) {
    if (this.phase !== 'threat_react' || !this.pendingThreat || this.pendingThreat.queue.length === 0) {
      return { ok: false, error: 'No hay ningún meteorito pendiente.' };
    }
    const pendingSeat = this.pendingThreat.queue[0];
    const p = this.players[pendingSeat];
    if (!p || p.id !== playerId) return { ok: false, error: 'Esperando la reacción de otro jugador.' };

    if (deflect) {
      const sIdx = p.hand.findIndex((c) => c.id === 'react_deflect');
      if (sIdx === -1) return { ok: false, error: 'No tienes ningún Escudo Rebote en la mano.' };
      if (this.pendingThreat.bounces >= MAX_BOUNCES) {
        return { ok: false, error: 'Límite máximo de rebotes alcanzado en este meteorito.' };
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
          const [shield] = p.hand.splice(sIdx, 1);
          this.discard.push(shield);
          this.pendingThreat.queue.shift();
          this.pushLog(`🛡️ ¡${p.name} usa Escudo Rebote y desvía el meteorito al espacio profundo!`, '#facc15');
          this.afterThreatStep();
          this.lastActivity = Date.now();
          return { ok: true };
        }
        destSeat = fallback.seatIndex;
      }

      const [shield] = p.hand.splice(sIdx, 1);
      this.discard.push(shield);
      this.pendingThreat.queue[0] = destSeat;
      this.pendingThreat.bounces += 1;
      const destName = this.players[destSeat].name;
      this.pushLog(`🛡️ ¡${p.name} activa ESCUDO REBOTE y desvía el Meteorito ☄️ hacia ${destName}!`, '#facc15');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // Accept Meteor Shower — roll Custom d12 Icon Die for every dinosaur on platform!
    this.pendingThreat.queue.shift();
    const rolls = [];
    const surviving = [];
    for (const dino of p.platform) {
      const face = rollKaboomD12();
      let hit = false;
      let killed = false;
      if (face.severity === 2) {
        // Skull: direct critical extinction!
        hit = true;
        killed = true;
        this.discard.push(dino);
      } else if (face.severity === 1) {
        // Meteor Impact: 1st hit wounds, 2nd hit extinguishes!
        hit = true;
        if (dino.injured) {
          killed = true;
          this.discard.push(dino);
        } else {
          dino.injured = true;
          surviving.push(dino);
        }
      } else {
        // Safe: escapes unharmed!
        surviving.push(dino);
      }
      rolls.push({
        seatIndex: p.seatIndex,
        playerName: p.name,
        dinoName: dino.name,
        dinoEmoji: dino.emoji,
        dinoId: dino.id,
        faceId: face.id,
        icon: face.icon,
        label: face.label,
        short: face.short,
        color: face.color,
        hit,
        killed
      });
    }
    p.platform = surviving;
    this.lastDiceRolls = rolls;
    const summary = rolls
      .map((r) => `${r.dinoEmoji}${r.icon}${r.killed ? '💥' : r.hit ? '🩹' : ''}`)
      .join(' · ');
    this.pushLog(`🎲 Dado d12 sobre ${p.name}: ${summary || 'sin dinosaurios'}`, '#f97316');

    this.afterThreatStep();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  afterThreatStep() {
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

    if (this.actionsLeft <= 0) {
      this.tryAdvanceTurn();
    }
  }

  endTurn(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes terminar el turno ahora.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    this.actionsLeft = 0;
    this.tryAdvanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  tryAdvanceTurn() {
    const p = this.currentPlayer();
    if (p && p.hand.length > MAX_END_HAND) {
      this.phase = 'discard_excess';
      this.pushLog(
        `🗑️ ${p.name} tiene ${p.hand.length} cartas al final del turno y debe elegir ${p.hand.length - MAX_END_HAND} para descartar (máx. 3).`,
        '#fde047'
      );
      return;
    }
    this.advanceTurn();
  }

  discardExcess(playerId, cardUid) {
    if (this.phase !== 'discard_excess') return { ok: false, error: 'No necesitas descartar cartas ahora.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const idx = p.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: 'Carta no encontrada en tu mano.' };

    const [removed] = p.hand.splice(idx, 1);
    this.discard.push(removed);
    this.pushLog(`🗑️ ${p.name} descarta ${removed.emoji} ${removed.name} para respetar el límite de 3 cartas.`, '#94a3b8');
    this.lastActivity = Date.now();

    if (p.hand.length <= MAX_END_HAND) {
      this.phase = 'playing';
      this.advanceTurn();
    }
    return { ok: true };
  }

  advanceTurn() {
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.actionsLeft = 2;
    this.rescuedThisTurn = false;
    this.phase = 'playing';
  }

  finishRound(reason, triggerPlayer) {
    this.pendingThreat = null;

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

    // 1. Handle AI Reaction to Meteor!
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

    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;

    // 2. Handle AI end-of-turn discard down to 3 cards!
    if (this.phase === 'discard_excess') {
      const owned = new Set(p.platform.map((d) => d.species));
      const noInjured = !p.platform.some((d) => d.injured);
      const worst =
        (noInjured && p.hand.find((c) => c.id === 'act_medkit')) ||
        p.hand.find((c) => c.kind === 'dino' && owned.has(c.species)) ||
        p.hand.find((c) => c.id !== 'react_deflect') ||
        p.hand[0];
      if (worst) this.discardExcess(p.id, worst.uid);
      return true;
    }

    if (this.phase !== 'playing') return false;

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

    // Priority 5: Draw 1 card if below temp hand limit of 4, else end turn (triggers discard to 3)
    if (p.hand.length < MAX_TURN_HAND) {
      this.drawFromDeck(p.id);
    } else {
      this.endTurn(p.id);
    }
    return true;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.players.find((p) => p.id === viewerId);
    const pendingSeat = this.pendingThreat?.queue?.[0] ?? null;
    const myPendingThreat =
      this.phase === 'threat_react' && viewer && pendingSeat === viewer.seatIndex
        ? {
            type: 'meteor',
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
      maxTurnHand: MAX_TURN_HAND,
      maxEndHand: MAX_END_HAND,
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
