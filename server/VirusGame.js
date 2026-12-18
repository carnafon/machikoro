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
      this.pushLog(`🔄 Mazo agotado: se barajan ${this.deck.length} cartas del descarte.`, '#94a3b8');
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
    const n = this.players.length;
    for (let off = 0; off < n; off++) {
      const p = this.players[(this.turnIndex + off) % n];
      if (p && this.countHealthyDistinctOrgans(p) >= 4) {
        this.finishGame(p.seatIndex, `🏆 ¡${p.name} completó 4 órganos sanos distintos y gana la partida de Virus!`);
        return true;
      }
    }
    return false;
  }

  advanceTurn() {
    if (this.checkWinner()) return;
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;

    // Official Latex Glove rule: ALL skipped players spend their turn refilling their hand to 3 cards
    let skipped = 0;
    while (skipped < this.players.length) {
      const next = this.currentPlayer();
      if (!next || !next.skipNext) break;
      next.skipNext = false;
      this.refillHand(next);
      this.pushLog(
        `🧤 ${next.name} recupera su mano (${next.hand.length} cartas) tras el Guante de Látex y pierde el turno.`,
        '#94a3b8'
      );
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.turnNumber += 1;
      skipped++;
    }

    // Anti-softlock guard: ensure the active player never starts a turn stranded with 0 cards
    const cur = this.currentPlayer();
    if (cur && cur.hand.length === 0) {
      this.refillHand(cur);
    }
  }

  discardHand(playerId, uids = []) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La partida terminó.' };

    // Anti-softlock guard if hand somehow emptied
    if (active.hand.length === 0) {
      this.refillHand(active);
      this.pushLog(`🃏 ${active.name} robó cartas para reponer su mano.`, active.color);
      this.advanceTurn();
      this.lastActivity = Date.now();
      return { ok: true };
    }

    const toDrop = Array.isArray(uids) && uids.length > 0 ? uids : active.hand.map((c) => c.uid);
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
    if (dropped === 0) return { ok: false, error: 'Elige entre 1 y 3 cartas para descartar.' };
    const beforeRefill = active.hand.length;
    this.refillHand(active);
    const drawn = active.hand.length - beforeRefill;
    this.pushLog(
      `🗑️ ${active.name} descartó ${dropped} ${dropped === 1 ? 'carta' : 'cartas'} y robó ${drawn}.`,
      active.color
    );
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
      const targetSeat = params.targetSeat !== undefined && params.targetSeat !== null ? Number(params.targetSeat) : active.seatIndex;
      const target = this.players[targetSeat];
      if (!target) return { ok: false, error: 'Jugador no válido.' };
      let organ = null;
      if (params.organUid) {
        organ = target.body.find((o) => o.uid === params.organUid);
      } else {
        const candidates = target.body.filter((o) => !o.immune && this.colorMatches(card.color, o.color));
        // Smart default priority: cure infected -> immunize vaccinated -> vaccinate healthy
        organ =
          candidates.find((o) => o.viruses.length > 0) ||
          candidates.find((o) => o.medicines.length === 1) ||
          candidates[0] ||
          null;
      }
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
      let organ = null;
      if (params.organUid) {
        organ = target.body.find((o) => o.uid === params.organUid);
      } else {
        const candidates = target.body.filter((o) => !o.immune && this.colorMatches(card.color, o.color));
        // Smart default priority: extirpate infected -> infect healthy -> break vaccine
        organ =
          candidates.find((o) => o.viruses.length > 0) ||
          candidates.find((o) => o.medicines.length === 0) ||
          candidates[0] ||
          null;
      }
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
      // Official rule: transfer as many viruses as possible from active's infected organs to FREE (no virus, no medicine, not immune) rival organs
      const infectedMine = active.body
        .filter((o) => o.viruses.length > 0)
        // Specific-color viruses first so wild virus doesn't block a color-specific transfer
        .sort((a, b) => (a.viruses[0].color === 'wild' ? 1 : 0) - (b.viruses[0].color === 'wild' ? 1 : 0));
      if (infectedMine.length === 0) return { ok: false, error: 'No tienes órganos infectados para contagiar.' };

      const preferredSeat = params.targetSeat !== undefined && params.targetSeat !== null ? Number(params.targetSeat) : null;
      const rivalsOrdered = this.players
        .filter((p) => p.seatIndex !== active.seatIndex)
        .sort((a, b) => {
          if (a.seatIndex === preferredSeat) return -1;
          if (b.seatIndex === preferredSeat) return 1;
          return this.countHealthyDistinctOrgans(b) - this.countHealthyDistinctOrgans(a);
        });

      const transfers = [];
      for (const myOrg of infectedMine) {
        const virus = myOrg.viruses[0];
        let dest = null;
        let destOwner = null;
        for (const p of rivalsOrdered) {
          // Prefer matching exact color before wild organ
          const freeOrgs = p.body.filter(
            (o) => !o.immune && o.viruses.length === 0 && o.medicines.length === 0 && this.colorMatches(virus.color, o.color)
          );
          const pick = freeOrgs.find((o) => o.color === virus.color) || freeOrgs[0];
          if (pick) {
            dest = pick;
            destOwner = p;
            break;
          }
        }
        if (dest && destOwner) {
          dest.viruses.push(myOrg.viruses.pop());
          transfers.push(`${dest.emoji} ${destOwner.name}`);
        }
      }
      if (transfers.length === 0) {
        return { ok: false, error: 'Ningún rival tiene órganos libres compatibles (sin virus ni vacunas) para contagiar.' };
      }
      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      this.pushLog(
        `☣️ ¡${active.name} usó CONTAGIO y transfirió ${transfers.length} virus (${transfers.join(', ')})!`,
        '#a855f7'
      );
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
      let organ = null;
      if (params.organUid) {
        organ = target.body.find((o) => o.uid === params.organUid);
      } else {
        const candidates = target.body.filter((o) => !o.immune && !this.hasOrganColor(active, o.color));
        // Smart default: prefer vaccinated healthy -> healthy -> infected
        organ =
          candidates.find((o) => o.viruses.length === 0 && o.medicines.length > 0) ||
          candidates.find((o) => o.viruses.length === 0) ||
          candidates[0] ||
          null;
      }
      if (!organ || organ.immune) return { ok: false, error: 'Ese órgano está inmunizado o no puede robarse.' };
      if (this.hasOrganColor(active, organ.color)) return { ok: false, error: 'Ya tienes un órgano de ese color en tu cuerpo.' };

      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      target.body = target.body.filter((o) => o.uid !== organ.uid);
      active.body.push(organ);
      this.pushLog(`🕵️ ${active.name} robó el ${organ.name} de ${target.name} con Ladrón de Órganos.`, '#f59e0b');
      this.emitEvent('virus_play', { kind: 'treatment', seat: active.seatIndex });
      return { ok: true };
    }

    if (tid === 'transplant') {
      // Official rule: swap 1 non-immune organ between ANY two different players without duplicating organ colors!
      const seatA =
        params.seatA !== undefined && params.seatA !== null ? Number(params.seatA) : active.seatIndex;
      const seatB =
        params.seatB !== undefined && params.seatB !== null ? Number(params.seatB) : Number(params.targetSeat);
      const playerA = this.players[seatA];
      const playerB = this.players[seatB];
      if (!playerA || !playerB || playerA.seatIndex === playerB.seatIndex) {
        return { ok: false, error: 'Elige dos jugadores distintos para Trasplante.' };
      }

      const uidA = params.organUidA || params.myOrganUid || null;
      const uidB = params.organUidB || params.organUid || null;

      const canSwapPair = (oA, oB) => {
        if (!oA || !oB || oA.immune || oB.immune) return false;
        const otherA = playerA.body.filter((o) => o.uid !== oA.uid).map((o) => o.color);
        const otherB = playerB.body.filter((o) => o.uid !== oB.uid).map((o) => o.color);
        return !otherA.includes(oB.color) && !otherB.includes(oA.color);
      };

      let orgA = uidA ? playerA.body.find((o) => o.uid === uidA) : null;
      let orgB = uidB ? playerB.body.find((o) => o.uid === uidB) : null;

      if (uidA && uidB) {
        if (!orgA || !orgB || orgA.immune || orgB.immune) {
          return { ok: false, error: 'Elige dos órganos no inmunizados válidos.' };
        }
        if (!canSwapPair(orgA, orgB)) {
          return { ok: false, error: 'El trasplante duplicaría un color de órgano en alguno de los cuerpos.' };
        }
      } else {
        // Find a legal pair automatically if explicit UIDs weren't both passed
        const listA = orgA ? [orgA] : playerA.body.filter((o) => !o.immune);
        const listB = orgB ? [orgB] : playerB.body.filter((o) => !o.immune);
        let found = null;
        for (const a of listA) {
          for (const b of listB) {
            if (canSwapPair(a, b)) {
              found = [a, b];
              break;
            }
          }
          if (found) break;
        }
        if (!found) {
          return { ok: false, error: 'No hay ningún trasplante legal posible entre esos dos jugadores (inmunes o colores repetidos).' };
        }
        [orgA, orgB] = found;
      }

      active.hand.splice(cIdx, 1);
      this.discardPile.push(card);
      playerA.body = playerA.body.filter((o) => o.uid !== orgA.uid);
      playerB.body = playerB.body.filter((o) => o.uid !== orgB.uid);
      playerA.body.push(orgB);
      playerB.body.push(orgA);
      this.pushLog(
        `🔄 ${active.name} trasplantó el ${orgA.name} de ${playerA.name} por el ${orgB.name} de ${playerB.name}.`,
        '#38bdf8'
      );
      this.emitEvent('virus_play', { kind: 'treatment', seat: playerB.seatIndex });
      return { ok: true };
    }

    return { ok: false, error: 'Tratamiento desconocido.' };
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    // Safety guard: never freeze if AI somehow has 0 cards
    if (active.hand.length === 0) {
      this.refillHand(active);
      this.advanceTurn();
      return true;
    }

    const myHealthy = this.countHealthyDistinctOrgans(active);
    const rivalsByLead = this.players
      .filter((p) => p.seatIndex !== active.seatIndex)
      .sort((a, b) => this.countHealthyDistinctOrgans(b) - this.countHealthyDistinctOrgans(a));
    if (diff === 'easy' && rivalsByLead.length > 1 && Math.random() < 0.65) {
      rivalsByLead.sort(() => Math.random() - 0.5);
    }
    const leader = rivalsByLead[0];
    const leaderHealthy = leader ? this.countHealthyDistinctOrgans(leader) : 0;

    // 1. Play an organ we don't have yet (ALWAYS play 4th winning organ immediately!)
    for (const c of active.hand) {
      if (c.kind === 'organ' && !this.hasOrganColor(active, c.color)) {
        if (myHealthy >= 3 || diff !== 'hard' || leaderHealthy < 3) {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
      }
    }

    // 1b. Hard AI Emergency Stop: if a rival has 3 healthy organs (1 turn from winning!), disrupt them immediately!
    if (diff === 'hard' && leader && leaderHealthy >= 3) {
      for (const c of active.hand) {
        if (c.kind === 'treatment' && c.treatmentId === 'medical_error' && leaderHealthy > myHealthy) {
          if (this.playCard(active.id, c.uid, { targetSeat: leader.seatIndex }).ok) return true;
        }
        if (c.kind === 'treatment' && c.treatmentId === 'organ_thief') {
          const steal = leader.body.find((o) => !o.immune && !this.hasOrganColor(active, o.color) && o.viruses.length === 0);
          if (steal && this.playCard(active.id, c.uid, { targetSeat: leader.seatIndex, organUid: steal.uid }).ok) return true;
        }
        if (c.kind === 'virus') {
          const vuln = leader.body.find((o) => !o.immune && o.viruses.length === 0 && o.medicines.length === 0 && this.colorMatches(c.color, o.color))
            || leader.body.find((o) => !o.immune && this.colorMatches(c.color, o.color));
          if (vuln && this.playCard(active.id, c.uid, { targetSeat: leader.seatIndex, organUid: vuln.uid }).ok) return true;
        }
      }
    }

    // Fallback: still play new organ if Hard AI couldn't stop leader
    for (const c of active.hand) {
      if (c.kind === 'organ' && !this.hasOrganColor(active, c.color)) {
        if (this.playCard(active.id, c.uid).ok) return true;
      }
    }

    // 2. Cure own infected organ, then immunize vaccinated organ, then vaccinate healthy organ
    for (const c of active.hand) {
      if (c.kind === 'medicine') {
        const infected = active.body.find((o) => !o.immune && o.viruses.length > 0 && this.colorMatches(c.color, o.color));
        if (infected && this.playCard(active.id, c.uid, { targetSeat: active.seatIndex, organUid: infected.uid }).ok) {
          return true;
        }
        const immTarget = active.body.find((o) => !o.immune && o.medicines.length === 1 && this.colorMatches(c.color, o.color));
        if (immTarget && this.playCard(active.id, c.uid, { targetSeat: active.seatIndex, organUid: immTarget.uid }).ok) {
          return true;
        }
        const vacc = active.body.find((o) => !o.immune && this.colorMatches(c.color, o.color));
        if (vacc && this.playCard(active.id, c.uid, { targetSeat: active.seatIndex, organUid: vacc.uid }).ok) {
          return true;
        }
      }
    }

    // 3. Play strong treatment (Medical Error, Organ Thief, Transplant, Contagion, Latex Glove)
    if (diff !== 'easy' || Math.random() < 0.65) {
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
          if (c.treatmentId === 'transplant') {
            const myInfected = active.body.find((o) => !o.immune && o.viruses.length > 0);
            if (myInfected) {
              for (const r of rivalsByLead) {
                const good = r.body.find((o) => !o.immune && o.viruses.length === 0);
                if (
                  good &&
                  this.playCard(active.id, c.uid, {
                    seatA: active.seatIndex,
                    organUidA: myInfected.uid,
                    seatB: r.seatIndex,
                    organUidB: good.uid
                  }).ok
                ) {
                  return true;
                }
              }
            }
          }
          if (c.treatmentId === 'contagion' && this.playCard(active.id, c.uid).ok) return true;
          if (c.treatmentId === 'latex_glove' && this.playCard(active.id, c.uid).ok) return true;
        }
      }
    }

    // 4. Infect leader's vulnerable organ (prefer extirpating infected -> healthy -> vaccinated)
    for (const c of active.hand) {
      if (c.kind === 'virus') {
        for (const r of rivalsByLead) {
          const matches = r.body.filter((o) => !o.immune && this.colorMatches(c.color, o.color));
          const targetOrg =
            matches.find((o) => o.viruses.length > 0) ||
            matches.find((o) => o.medicines.length === 0) ||
            matches[0];
          if (targetOrg && this.playCard(active.id, c.uid, { targetSeat: r.seatIndex, organUid: targetOrg.uid }).ok) {
            return true;
          }
        }
      }
    }

    // 5. Selective discard (1, 2, or 3 cards): dump duplicate organs & dead cards while keeping high-value cards
    const isKeepable = (c) => {
      if (c.kind === 'treatment' && (c.treatmentId === 'medical_error' || c.treatmentId === 'organ_thief' || c.treatmentId === 'latex_glove')) {
        return true;
      }
      if ((c.kind === 'medicine' || c.kind === 'virus') && c.color === 'wild') return true;
      return false;
    };
    const duplicateOrgans = active.hand.filter((c) => c.kind === 'organ' && this.hasOrganColor(active, c.color));
    const nonKeepable = active.hand.filter((c) => !isKeepable(c));
    let dropList = [];
    if (duplicateOrgans.length > 0 && nonKeepable.length > duplicateOrgans.length) {
      dropList = nonKeepable.map((c) => c.uid);
    } else if (nonKeepable.length > 0) {
      dropList = nonKeepable.map((c) => c.uid);
    } else {
      // All 3 cards are high-value but currently unplayable: discard 1 lowest-priority card to cycle hand
      dropList = [active.hand[active.hand.length - 1].uid];
    }
    this.discardHand(active.id, dropList);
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
