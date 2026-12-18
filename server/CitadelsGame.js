import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { CITADELS_ROLES, CITADELS_DISTRICTS } from '../shared/classicGamesData.js';

const AI_NAMES = ['DuqueBot (IA)', 'CondesaIA (IA)', 'BarónBot (IA)', 'ObispoIA (IA)', 'MercaderBot (IA)', 'CaballeroIA (IA)'];
const TARGET_DISTRICTS = 7;

export class CitadelsGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('citadels', roomId, isPublic, 7);
    this.deck = [];
    this.crownSeat = 0;
    this.availableRoles = [];
    this.hiddenDiscardedRole = null;
    this.draftOrder = [];
    this.draftCursor = 0;
    this.activeRank = 0;
    this.murderedRank = null;
    this.robbedRank = null;
    this.thiefSeat = null;
    this.firstFinisherSeat = null;
    this.hasTakenIncome = false;
    this.hasUsedPower = false;
    this.buildsLeft = 1;
  }

  makeDeck() {
    const d = [];
    let uid = 1;
    for (const def of CITADELS_DISTRICTS) {
      for (let i = 0; i < def.count; i++) d.push({ uid: `cit-${uid++}`, ...def });
    }
    return shuffle(d);
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(2, Math.min(7, Math.max(humans.length, totalSeats || 4))) : Math.max(2, Math.min(7, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    this.deck = this.makeDeck();
    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, gold: 2, hand: this.deck.splice(0, 4), city: [], role: null, roleRevealed: false });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `cit-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        gold: 2,
        hand: this.deck.splice(0, 4),
        city: [],
        role: null,
        roleRevealed: false
      });
    }

    this.crownSeat = 0;
    this.firstFinisherSeat = null;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.startRound();
    this.pushLog(`🏰 ¡Comienza Ciudadelas! Construye ${TARGET_DISTRICTS} distritos usando los 8 personajes secretos.`, '#8b5cf6');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startRound() {
    for (const p of this.players) {
      p.role = null;
      p.roleRevealed = false;
    }
    // Discard 1 hidden role so players can't be 100% certain (official 7p rule: handed to 7th player to pick from 2!)
    const roles = shuffle(CITADELS_ROLES.map((r) => ({ ...r })));
    this.hiddenDiscardedRole = roles.pop() || null;
    this.availableRoles = roles.sort((a, b) => a.rank - b.rank);
    this.draftOrder = this.players.map((_, i) => (this.crownSeat + i) % this.players.length);
    this.draftCursor = 0;
    this.turnIndex = this.draftOrder[0];
    this.murderedRank = null;
    this.robbedRank = null;
    this.thiefSeat = null;
    this.activeRank = 0;
    this.phase = 'draft_role';
    this.pushLog(`👑 Nueva ronda de elección secreta de personajes (empieza ${this.players[this.turnIndex].name}).`, '#eab308');
  }

  pickRole(playerId, rank) {
    if (this.phase !== 'draft_role') return { ok: false, error: 'No es fase de elección de personajes.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'Espera tu turno para elegir personaje.' };

    const rIdx = this.availableRoles.findIndex((r) => r.rank === Number(rank));
    if (rIdx === -1) return { ok: false, error: 'Personaje no disponible.' };
    const [role] = this.availableRoles.splice(rIdx, 1);
    p.role = role;
    this.draftCursor += 1;

    if (this.draftCursor >= this.draftOrder.length) {
      this.activeRank = 0;
      this.advanceToNextRole();
    } else {
      // Official 7-player Citadels rule: 7th player receives the hidden discarded role to choose between 2 cards!
      if (this.players.length === 7 && this.draftCursor === 6 && this.hiddenDiscardedRole) {
        this.availableRoles.push(this.hiddenDiscardedRole);
        this.availableRoles.sort((a, b) => a.rank - b.rank);
        this.hiddenDiscardedRole = null;
      }
      this.turnIndex = this.draftOrder[this.draftCursor];
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceToNextRole() {
    for (let rk = this.activeRank + 1; rk <= 8; rk++) {
      const holder = this.players.find((p) => p.role?.rank === rk);
      if (!holder) continue;
      this.activeRank = rk;
      holder.roleRevealed = true;

      if (rk === this.murderedRank) {
        this.pushLog(`🗡️ ¡El ${holder.role.name} (${holder.name}) fue ASESINADO y pierde su turno!`, '#ef4444');
        continue;
      }

      if (rk === this.robbedRank && this.thiefSeat !== null) {
        const thief = this.players[this.thiefSeat];
        if (thief && thief.id !== holder.id && holder.gold > 0) {
          const stolen = holder.gold;
          thief.gold += stolen;
          holder.gold = 0;
          this.pushLog(`🧤 ¡El Ladrón (${thief.name}) roba ${stolen} oro al ${holder.role.name} (${holder.name})!`, '#f59e0b');
        }
      }

      if (rk === 4) this.crownSeat = holder.seatIndex; // King takes Crown!
      if (rk === 6) holder.gold += 1; // Merchant bonus +1 gold!
      if (rk === 7) { // Architect draws 2 extra cards!
        if (this.deck.length < 2) this.deck.push(...this.makeDeck());
        for (let i = 0; i < 2; i++) if (this.deck.length) holder.hand.push(this.deck.pop());
      }
      if (holder.role.districtColor) {
        const bonus = holder.city.filter((d) => d.color === holder.role.districtColor).length;
        if (bonus > 0) holder.gold += bonus;
      }

      this.turnIndex = holder.seatIndex;
      this.hasTakenIncome = false;
      this.hasUsedPower = false;
      this.buildsLeft = rk === 7 ? 3 : 1;
      this.phase = 'turn';
      this.pushLog(`${holder.role.icon} Turno #${rk}: ${holder.role.name} (${holder.name}).`, holder.role.color);
      return;
    }

    // End of round! Check if someone reached TARGET_DISTRICTS
    if (this.firstFinisherSeat !== null) {
      const ranked = this.players.map((p) => ({ seat: p.seatIndex, name: p.name, score: this.scorePlayer(p) })).sort((a, b) => b.score - a.score);
      this.finishGame(ranked[0].seat, `🏆 ¡${ranked[0].name} construye la ciudad más gloriosa de Ciudadelas con ${ranked[0].score} puntos!`);
      return;
    }
    this.turnNumber += 1;
    this.startRound();
  }

  takeIncome(playerId, choice = 'gold') {
    if (this.phase !== 'turn') return { ok: false, error: 'No es fase de acción.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.hasTakenIncome) return { ok: false, error: 'Ya cogiste tus ingresos de este turno.' };

    if (choice === 'cards') {
      if (this.deck.length < 2) this.deck = this.makeDeck();
      const c1 = this.deck.pop();
      const c2 = this.deck.pop();
      const best = c1 && c2 ? (c1.vp >= c2.vp ? c1 : c2) : c1 || c2;
      if (best) p.hand.push(best);
      this.pushLog(`🃏 ${p.name} roba cartas y se queda 1 distrito.`, p.color);
    } else {
      p.gold += 2;
      this.pushLog(`🪙 ${p.name} cobra +2 monedas de oro.`, '#eab308');
    }
    this.hasTakenIncome = true;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  useRolePower(playerId, { targetRank = null, targetSeat = null, districtUid = null } = {}) {
    if (this.phase !== 'turn') return { ok: false, error: 'No es fase de acción.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId || !p.role) return { ok: false, error: 'No es tu turno.' };
    if (this.hasUsedPower) return { ok: false, error: 'Ya usaste tu habilidad este turno.' };

    const rk = p.role.rank;
    if (rk === 1) { // Assassin
      const tr = Number(targetRank);
      if (!Number.isInteger(tr) || tr < 2 || tr > 8) return { ok: false, error: 'Elige un personaje (2–8) para asesinar.' };
      this.murderedRank = tr;
      const rName = CITADELS_ROLES.find((r) => r.rank === tr)?.name;
      this.pushLog(`🗡️ El Asesino (${p.name}) condena al ${rName}!`, '#ef4444');
    } else if (rk === 2) { // Thief
      const tr = Number(targetRank);
      if (!Number.isInteger(tr) || tr < 3 || tr > 8 || tr === this.murderedRank) return { ok: false, error: 'Elige un personaje vivo (3–8) para robar.' };
      this.robbedRank = tr;
      this.thiefSeat = p.seatIndex;
      const rName = CITADELS_ROLES.find((r) => r.rank === tr)?.name;
      this.pushLog(`🧤 El Ladrón (${p.name}) acecha al ${rName}...`, '#f59e0b');
    } else if (rk === 3) { // Magician
      const target = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.id !== p.id);
      if (target) {
        const tmp = p.hand;
        p.hand = target.hand;
        target.hand = tmp;
        this.pushLog(`🧙 El Mago (${p.name}) intercambia toda su mano con ${target.name}!`, '#a855f7');
      } else {
        const n = p.hand.length;
        const drawN = Math.max(1, n);
        if (this.deck.length < drawN) this.deck.push(...this.makeDeck());
        p.hand = this.deck.splice(0, drawN);
        this.pushLog(`🧙 El Mago (${p.name}) renueva su mano del mazo.`, '#a855f7');
      }
    } else if (rk === 8) { // Warlord destroy
      const target = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.id !== p.id);
      if (!target) return { ok: false, error: 'Elige un rival objetivo.' };
      if (target.role?.rank === 5 && target.roleRevealed) return { ok: false, error: 'El Obispo es inmune al Condotiero.' };
      if (target.city.length >= TARGET_DISTRICTS) return { ok: false, error: 'No puedes destruir una ciudad ya terminada.' };
      const dIdx = target.city.findIndex((d) => d.uid === districtUid);
      const dist = dIdx !== -1 ? target.city[dIdx] : target.city[0];
      if (!dist || dist.id === 'keep') return { ok: false, error: 'Ese distrito no puede destruirse.' };
      const destroyCost = Math.max(0, dist.cost - 1);
      if (p.gold < destroyCost) return { ok: false, error: `Necesitas ${destroyCost} oro para destruir ${dist.name}.` };
      p.gold -= destroyCost;
      target.city.splice(target.city.indexOf(dist), 1);
      this.pushLog(`⚔️ ¡El Condotiero (${p.name}) destruye ${dist.name} de ${target.name} por ${destroyCost} oro!`, '#ef4444');
    } else {
      return { ok: false, error: 'El poder de tu personaje se aplica automáticamente.' };
    }

    this.hasUsedPower = true;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  buildDistrict(playerId, cardUid) {
    if (this.phase !== 'turn') return { ok: false, error: 'No es tu turno.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (!this.hasTakenIncome) return { ok: false, error: 'Primero cobra 2 oro o roba carta.' };
    if (this.buildsLeft <= 0) return { ok: false, error: 'Ya no puedes construir más distritos este turno.' };

    const cIdx = p.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const card = p.hand[cIdx];
    if (p.city.some((d) => d.id === card.id)) return { ok: false, error: 'No puedes construir dos distritos iguales.' };
    if (p.gold < card.cost) return { ok: false, error: `Necesitas ${card.cost} oro para construir ${card.name}.` };

    p.gold -= card.cost;
    p.hand.splice(cIdx, 1);
    p.city.push(card);
    this.buildsLeft -= 1;
    this.pushLog(`🏗️ ${p.name} construye ${card.name} (${card.cost}🪙) [${p.city.length}/${TARGET_DISTRICTS}].`, p.color);

    if (p.city.length >= TARGET_DISTRICTS && this.firstFinisherSeat === null) {
      this.firstFinisherSeat = p.seatIndex;
      this.pushLog(`🔔 ¡${p.name} completó ${TARGET_DISTRICTS} distritos! +4 pts extra y fin al acabar esta ronda.`, '#facc15');
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurn(playerId) {
    if (this.phase !== 'turn') return { ok: false, error: 'No es tu turno.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (!this.hasTakenIncome) return { ok: false, error: 'Primero cobra 2 oro o roba carta.' };
    this.advanceToNextRole();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  scorePlayer(p) {
    let pts = (p.city || []).reduce((s, d) => s + (d.vp || d.cost), 0);
    const colors = new Set((p.city || []).map((d) => d.color));
    if (colors.size >= 5) pts += 3;
    if ((p.city || []).length >= TARGET_DISTRICTS) {
      pts += p.seatIndex === this.firstFinisherSeat ? 4 : 2;
    }
    return pts;
  }

  stepAI() {
    const diff = this.aiDifficulty || 'normal';
    if (this.phase === 'draft_role') {
      const p = this.currentPlayer();
      if (!p || !p.isAI || !this.availableRoles.length) return false;
      let pick = this.availableRoles[Math.floor(Math.random() * this.availableRoles.length)];
      if (diff === 'hard') {
        // Strategic AI prefers Merchant/Architect/King/Thief based on gold & hand!
        const scored = this.availableRoles.map((r) => {
          let sc = 0;
          if (r.rank === 7 && p.gold >= 4) sc += 5;
          if (r.rank === 6) sc += 4 + p.city.filter((d) => d.color === 'trade').length * 2;
          if (r.rank === 4) sc += 3 + p.city.filter((d) => d.color === 'noble').length * 2;
          if (r.rank === 2 && p.gold <= 2) sc += 4;
          if (r.rank === 3 && p.hand.length <= 1) sc += 4;
          if (r.rank === 1) sc += 2;
          return { r, sc };
        }).sort((a, b) => b.sc - a.sc);
        pick = scored[0].r;
      }
      this.pickRole(p.id, pick.rank);
      return true;
    }
    if (this.phase === 'turn') {
      const p = this.currentPlayer();
      if (!p || !p.isAI) return false;
      if (!this.hasTakenIncome) {
        const wantCards = diff === 'easy' ? Math.random() < 0.45 : p.hand.length < 2;
        this.takeIncome(p.id, wantCards ? 'cards' : 'gold');
        return true;
      }
      if (!this.hasUsedPower && p.role) {
        if (p.role.rank === 1) {
          const targetR = diff === 'hard' ? [7, 6, 4, 2][Math.floor(Math.random() * 4)] : 4 + Math.floor(Math.random() * 4);
          this.useRolePower(p.id, { targetRank: targetR });
          return true;
        }
        if (p.role.rank === 2) {
          const targetR = [6, 7, 4, 8].find((r) => r !== this.murderedRank) || 6;
          this.useRolePower(p.id, { targetRank: targetR });
          return true;
        }
        if (p.role.rank === 3 && diff === 'hard' && p.hand.length <= 1) {
          const richestHand = this.players.filter((pl) => pl.id !== p.id).sort((a, b) => b.hand.length - a.hand.length)[0];
          if (richestHand && richestHand.hand.length >= 3) {
            this.useRolePower(p.id, { targetSeat: richestHand.seatIndex });
            return true;
          }
        }
      }
      if (this.buildsLeft > 0) {
        const buildable = p.hand
          .filter((c) => c.cost <= p.gold && !p.city.some((d) => d.id === c.id))
          .sort((a, b) => (diff === 'easy' ? a.vp - b.vp : b.vp - a.vp));
        if (buildable.length > 0) {
          this.buildDistrict(p.id, buildable[0].uid);
          return true;
        }
      }
      this.endTurn(p.id);
      return true;
    }
    return false;
  }

  getStateForPlayer(viewerId) {
    return {
      gameType: 'citadels',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      crownSeat: this.crownSeat,
      activeRank: this.activeRank,
      targetDistricts: TARGET_DISTRICTS,
      availableRoles: this.phase === 'draft_role' && this.currentPlayer()?.id === viewerId ? this.availableRoles : [],
      hasTakenIncome: this.hasTakenIncome,
      hasUsedPower: this.hasUsedPower,
      buildsLeft: this.buildsLeft,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        gold: p.gold ?? 2,
        score: this.scorePlayer(p),
        city: p.city || [],
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : [],
        role: p.roleRevealed || p.id === viewerId || this.phase === 'finished' ? p.role : null
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
