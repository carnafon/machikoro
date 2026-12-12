import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { VIRUS_COLORS, buildVirusDeck } from '../shared/virusCards.js';

const AI_NAMES = ['Dra. Vega (IA)', 'Dr. House (IA)', 'BioBot (IA)', 'ViroIA (IA)', 'MedBot (IA)'];

export class VirusGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('virus', roomId, isPublic, 6);
    this.deck = [];
    this.discardPile = [];
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    this.deck = shuffle(buildVirusDeck());
    this.discardPile = [];

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        hand: [],
        body: [], // [{ uid, color, viruses: [], medicines: [], immune: false }]
        skipNext: false
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `vir-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hand: [],
        body: [],
        skipNext: false
      });
    }

    for (const p of this.players) this.refillHand(p);
    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🦠 ¡Comienza VIRUS! ${targetCount} médicos compiten por 4 órganos sanos distintos.`, '#10b981');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawCard() {
    if (this.deck.length === 0) {
      if (this.discardPile.length === 0) return null;
      this.deck = shuffle(this.discardPile);
      this.discardPile = [];
    }
    return this.deck.pop() || null;
  }

  refillHand(player) {
    while (player.hand.length < 3) {
      const c = this.drawCard();
      if (!c) break;
      player.hand.push(c);
    }
  }

  colorMatches(cardColor, organColor) {
    return cardColor === 'wild' || organColor === 'wild' || cardColor === organColor;
  }

  isOrganHealthy(organ) {
    return organ.viruses.length === 0;
  }

  countHealthyDistinctOrgans(player) {
    const healthy = (player?.body || []).filter((o) => this.isOrganHealthy(o));
    const colors = new Set();
    let wilds = 0;
    for (const o of healthy) {
      if (o.color === 'wild') wilds++;
      else colors.add(o.color);
    }
    return Math.min(4, colors.size + wilds);
  }

  hasOrganColor(player, color) {
    return player.body.some((o) => o.color === color);
  }

  checkWinner() {
    for (const p of this.players) {
      if (this.countHealthyDistinctOrgans(p) >= 4) {
        this.finishGame(p.seatIndex, `🏆 ¡${p.name} completó 4 órganos sanos y gana la partida de Virus!`);
        return true;
      }
    }
    return false;
  }

  advanceTurn() {
    if (this.checkWinner()) return;
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;

    // Handle Latex Glove forced refill turn
    const next = this.currentPlayer();
    if (next && next.skipNext) {
      next.skipNext = false;
      this.refillHand(next);
      this.pushLog(`🧤 ${next.name} recupera su mano tras el Guante de Látex y pasa turno.`, '#94a3b8');
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.turnNumber += 1;
    }
  }

  discardHand(playerId, uids = []) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La partida terminó.' };

    const toDrop = uids.length > 0 ? uids : active.hand.map((c) => c.uid);
    const set = new Set(toDrop);
    let dropped = 0;
    active.hand = active.hand.filter((c) => {
      if (set.has(c.uid)) {
        this.discardPile.push(c);
        dropped++;
        return false;
      }
      return true;
    });
    if (dropped === 0) return { ok: false, error: 'Elige al menos 1 carta para descartar.' };
    this.refillHand(active);
    this.pushLog(`🗑️ ${active.name} descartó ${dropped} carta(s) y robó nuevas.`, active.color);
    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  playCard(playerId, cardUid, params = {}) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La partida terminó.' };

    const cIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'No tienes esa carta en la mano.' };
    const card = active.hand[cIdx];

    if (card.kind === 'organ') {
      if (this.hasOrganColor(active, card.color)) {
        return { ok: false, error: 'Ya tienes un órgano de ese color en tu cuerpo.' };
      }
      active.hand.splice(cIdx, 1);
      active.body.push({
        uid: card.uid,
        color: card.color,
        name: card.name,
        emoji: card.emoji,
        viruses: [],
        medicines: [],
        immune: false
      });
      this.pushLog(`${card.emoji} ${active.name} coloca ${card.name} en su cuerpo.`, active.color);
      this.emitEvent('virus_play', { kind: 'organ', seat: active.seatIndex, color: card.color });
    } else if (card.kind === 'medicine') {
      const targetSeat = params.targetSeat !== undefined ? Number(params.targetSeat) : active.seatIndex;
      const target = this.players[targetSeat];
      if (!target) return { ok: false, error: 'Jugador no válido.' };
      let organ = params.organUid
        ? target.body.find((o) => o.uid === params.organUid)
        : target.body.find((o) => !o.immune && this.colorMatches(card.color, o.color));
      if (!organ) return { ok: false, error: 'No hay ningún órgano válido para aplicar esta medicina.' };
      if (organ.immune) return { ok: false, error: 'Ese órgano ya está inmunizado.' };
      if (!this.colorMatches(card.color, organ.color)) return { ok: false, error: 'Color incompatible con ese órgano.' };

      active.hand.splice(cIdx, 1);
      if (organ.viruses.length > 0) {
        const cured = organ.viruses.pop();
        this.discardPile.push(cured, card);
        this.pushLog(`💊 ${active.name} curó el ${organ.name} de ${target.name}.`, '#4ade80');
      } else {
        organ.medicines.push(card);
        if (organ.medicines.length >= 2) {
          organ.immune = true;
          this.pushLog(`🛡️ ¡${active.name} INMUNIZÓ el ${organ.name} de ${target.name}!`, '#38bdf8');
        } else {
          this.pushLog(`💉 ${active.name} vacunó el ${organ.name} de ${target.name}.`, '#4ade80');
        }
      }
      this.emitEvent('virus_play', { kind: 'medicine', seat: target.seatIndex });
    } else if (card.kind === 'virus') {
      const targetSeat = Number(params.targetSeat);
      const target = this.players[targetSeat];
      if (!target) return { ok: false, error: 'Elige un rival para infectar.' };
      let organ = params.organUid
        ? target.body.find((o) => o.uid === params.organUid)
        : target.body.find((o) => !o.immune && this.colorMatches(card.color, o.color));
      if (!organ) return { ok: false, error: 'Ese jugador no tiene un órgano compatible vulnerable.' };
      if (organ.immune) return { ok: false, error: '¡Ese órgano está inmunizado!' };
      if (!this.colorMatches(card.color, organ.color)) return { ok: false, error: 'El virus no coincide con el color de ese órgano.' };

      active.hand.splice(cIdx, 1);
      if (organ.medicines.length > 0) {
        const med = organ.medicines.pop();
        this.discardPile.push(med, card);
        this.pushLog(`🦠 ${active.name} destruyó la vacuna del ${organ.name} de ${target.name}.`, '#f87171');
      } else if (organ.viruses.length > 0) {
        // 2nd virus -> EXTIRPATE organ!
        const oldVirus = organ.viruses.pop();
        this.discardPile.push(oldVirus, card, { uid: organ.uid, kind: 'organ', color: organ.color, name: organ.name, emoji: organ.emoji });
        target.body = target.body.filter((o) => o.uid !== organ.uid);
        this.pushLog(`💥 ¡${active.name} EXTIRPÓ el ${organ.name} de ${target.name}!`, '#ef4444');
      } else {
        organ.viruses.push(card);
        this.pushLog(`🦠 ${active.name} infectó el ${organ.name} de ${target.name}.`, '#f87171');
      }
      this.emitEvent('virus_play', { kind: 'virus', seat: target.seatIndex });
    } else if (card.kind === 'treatment') {
      const res = this.resolveTreatment(active, cIdx, card, params);
      if (!res.ok) return res;
    }

    this.refillHand(active);
    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveTreatment(active, cIdx, card, params) {
    const tid = card.treatmentId;
    if (tid === 'latex_glove') {
      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      for (const p of this.players) {
        if (p.seatIndex === active.seatIndex) continue;
        this.discardPile.push(...p.hand);
        p.hand = [];
        p.skipNext = true;
      }
      this.pushLog(`🧤 ¡${active.name} lanzó GUANTE DE LÁTEX! Todos los rivales descartan su mano.`, '#c084fc');
      this.emitEvent('virus_play', { kind: 'treatment', seat: active.seatIndex });
      return { ok: true };
    }

    if (tid === 'contagion') {
      const infectedMine = active.body.filter((o) => o.viruses.length > 0);
      if (infectedMine.length === 0) return { ok: false, error: 'No tienes órganos infectados para contagiar.' };
      let moved = 0;
      for (const myOrg of infectedMine) {
        const virus = myOrg.viruses[0];
        let dest = null;
        for (const p of this.players) {
          if (p.seatIndex === active.seatIndex) continue;
          const freeOrg = p.body.find(
            (o) => !o.immune && o.viruses.length === 0 && o.medicines.length === 0 && this.colorMatches(virus.color, o.color)
          );
          if (freeOrg) {
            dest = freeOrg;
            break;
          }
        }
        if (dest) {
          dest.viruses.push(myOrg.viruses.pop());
          moved++;
        }
      }
      if (moved === 0) return { ok: false, error: 'Ningún rival tiene órganos libres compatibles para recibir el contagio.' };
      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      this.pushLog(`☣️ ¡${active.name} usó CONTAGIO y transfirió ${moved} virus a sus rivales!`, '#a855f7');
      this.emitEvent('virus_play', { kind: 'treatment', seat: active.seatIndex });
      return { ok: true };
    }

    if (tid === 'medical_error') {
      const target = this.players[Number(params.targetSeat)];
      if (!target || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un rival para Error Médico.' };
      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      const tmp = active.body;
      active.body = target.body;
      target.body = tmp;
      this.pushLog(`🩺 ¡ERROR MÉDICO! ${active.name} intercambió TODO su cuerpo con ${target.name}!`, '#ec4899');
      this.emitEvent('virus_play', { kind: 'treatment', seat: target.seatIndex });
      return { ok: true };
    }

    if (tid === 'organ_thief') {
      const target = this.players[Number(params.targetSeat)];
      if (!target || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un rival al que robar un órgano.' };
      const organ = params.organUid
        ? target.body.find((o) => o.uid === params.organUid)
        : target.body.find((o) => !o.immune && !this.hasOrganColor(active, o.color));
      if (!organ || organ.immune) return { ok: false, error: 'Ese órgano no puede robarse.' };
      if (this.hasOrganColor(active, organ.color)) return { ok: false, error: 'Ya tienes un órgano de ese color.' };

      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      target.body = target.body.filter((o) => o.uid !== organ.uid);
      active.body.push(organ);
      this.pushLog(`🕵️ ${active.name} robó el ${organ.name} de ${target.name} con Ladrón de Órganos.`, '#f59e0b');
      this.emitEvent('virus_play', { kind: 'treatment', seat: active.seatIndex });
      return { ok: true };
    }

    if (tid === 'transplant') {
      const target = this.players[Number(params.targetSeat)];
      if (!target || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un rival para Trasplante.' };
      const myOrg = params.myOrganUid
        ? active.body.find((o) => o.uid === params.myOrganUid)
        : active.body.find((o) => !o.immune);
      const theirOrg = params.organUid
        ? target.body.find((o) => o.uid === params.organUid)
        : target.body.find((o) => !o.immune);
      if (!myOrg || !theirOrg || myOrg.immune || theirOrg.immune) {
        return { ok: false, error: 'Elige 1 órgano tuyo y 1 rival no inmunizados.' };
      }
      const myOtherColors = active.body.filter((o) => o.uid !== myOrg.uid).map((o) => o.color);
      const theirOtherColors = target.body.filter((o) => o.uid !== theirOrg.uid).map((o) => o.color);
      if (myOtherColors.includes(theirOrg.color) || theirOtherColors.includes(myOrg.color)) {
        return { ok: false, error: 'El trasplante duplicaría un color de órgano en alguno de los cuerpos.' };
      }
      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      active.body = active.body.filter((o) => o.uid !== myOrg.uid);
      target.body = target.body.filter((o) => o.uid !== theirOrg.uid);
      active.body.push(theirOrg);
      target.body.push(myOrg);
      this.pushLog(`🔄 ${active.name} trasplantó su ${myOrg.name} por el ${theirOrg.name} de ${target.name}.`, '#38bdf8');
      this.emitEvent('virus_play', { kind: 'treatment', seat: target.seatIndex });
      return { ok: true };
    }

    return { ok: false, error: 'Tratamiento desconocido.' };
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    // 1. Play an organ we don't have yet (especially if it wins!)
    for (const c of active.hand) {
      if (c.kind === 'organ' && !this.hasOrganColor(active, c.color)) {
        this.playCard(active.id, c.uid);
        return true;
      }
    }

    // 2. Cure own infected organ or immunize healthy organ
    for (const c of active.hand) {
      if (c.kind === 'medicine') {
        const infected = active.body.find((o) => !o.immune && o.viruses.length > 0 && this.colorMatches(c.color, o.color));
        if (infected) {
          this.playCard(active.id, c.uid, { targetSeat: active.seatIndex, organUid: infected.uid });
          return true;
        }
        const vacc = active.body.find((o) => !o.immune && this.colorMatches(c.color, o.color));
        if (vacc) {
          this.playCard(active.id, c.uid, { targetSeat: active.seatIndex, organUid: vacc.uid });
          return true;
        }
      }
    }

    // 3. Play strong treatment (Medical Error if rival ahead, Organ Thief, Contagion, Latex Glove)
    const rivalsByLead = this.players
      .filter((p) => p.seatIndex !== active.seatIndex)
      .sort((a, b) => this.countHealthyDistinctOrgans(b) - this.countHealthyDistinctOrgans(a));
    const leader = rivalsByLead[0];

    for (const c of active.hand) {
      if (c.kind === 'treatment') {
        if (c.treatmentId === 'medical_error' && leader && this.countHealthyDistinctOrgans(leader) > this.countHealthyDistinctOrgans(active)) {
          if (this.playCard(active.id, c.uid, { targetSeat: leader.seatIndex }).ok) return true;
        }
        if (c.treatmentId === 'organ_thief') {
          for (const r of rivalsByLead) {
            const steal = r.body.find((o) => !o.immune && !this.hasOrganColor(active, o.color) && o.viruses.length === 0);
            if (steal && this.playCard(active.id, c.uid, { targetSeat: r.seatIndex, organUid: steal.uid }).ok) return true;
          }
        }
        if (c.treatmentId === 'contagion' && this.playCard(active.id, c.uid).ok) return true;
        if (c.treatmentId === 'latex_glove' && this.playCard(active.id, c.uid).ok) return true;
      }
    }

    // 4. Infect leader's vulnerable organ
    for (const c of active.hand) {
      if (c.kind === 'virus') {
        for (const r of rivalsByLead) {
          const targetOrg = r.body.find((o) => !o.immune && this.colorMatches(c.color, o.color));
          if (targetOrg && this.playCard(active.id, c.uid, { targetSeat: r.seatIndex, organUid: targetOrg.uid }).ok) {
            return true;
          }
        }
      }
    }

    // 5. Discard unusable hand to cycle
    this.discardHand(active.id, active.hand.map((c) => c.uid));
    return true;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    return {
      gameType: 'virus',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      deckCount: this.deck.length,
      myHand: viewer?.hand || [],
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        handCount: p.hand?.length || 0,
        healthyCount: this.countHealthyDistinctOrgans(p),
        skipNext: Boolean(p.skipNext),
        body: p.body || []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
