import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { SEVEN_WONDERS_LIST, SEVEN_WONDERS_CARDS } from '../shared/classicGamesData.js';

const AI_NAMES = ['César (IA)', 'Cleopatra (IA)', 'Pericles (IA)', 'Hammurabi (IA)', 'Alejandro (IA)', 'Nefertiti (IA)'];

function calcScienceVP(sciMap, wildSci = 0) {
  let best = 0;
  const base = [sciMap.compass || 0, sciMap.gear || 0, sciMap.tablet || 0];
  const tryDist = (rem, arr) => {
    if (rem === 0) {
      const sets = Math.min(arr[0], arr[1], arr[2]);
      const score = arr[0] * arr[0] + arr[1] * arr[1] + arr[2] * arr[2] + sets * 7;
      if (score > best) best = score;
      return;
    }
    for (let i = 0; i < 3; i++) {
      const next = [...arr];
      next[i] += 1;
      tryDist(rem - 1, next);
    }
  };
  tryDist(wildSci, base);
  return best;
}

export class SevenWondersGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('sevenwonders', roomId, isPublic, 7);
    this.age = 1; // 1..3
    this.ageTurn = 1; // 1..6
    this.pendingPicks = {}; // seatIndex -> { cardUid, action: 'build'|'wonder'|'sell' }
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(3, Math.min(7, Math.max(humans.length, totalSeats || 4))) : Math.max(3, Math.min(7, humans.length));
    if (targetCount < 3) return { ok: false, error: '7 Wonders necesita al menos 3 jugadores.' };

    const wonders = shuffle(SEVEN_WONDERS_LIST);
    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      const w = wonders[i];
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        wonder: w,
        wonderStage: 0,
        coins: 3,
        resources: { [w.resource]: 1 },
        wildRes: 0,
        shields: 0,
        militaryVP: 0,
        cardVP: 0,
        science: { compass: 0, gear: 0, tablet: 0 },
        wildSci: 0,
        built: [],
        hand: []
      });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      const w = wonders[i];
      this.players.push({
        id: `sw-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        wonder: w,
        wonderStage: 0,
        coins: 3,
        resources: { [w.resource]: 1 },
        wildRes: 0,
        shields: 0,
        militaryVP: 0,
        cardVP: 0,
        science: { compass: 0, gear: 0, tablet: 0 },
        wildSci: 0,
        built: [],
        hand: []
      });
    }

    this.age = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.dealAge(1);
    this.pushLog(`🏛️ ¡Comienza 7 Wonders (${targetCount} civilizaciones)! Era I: elige 1 carta para Construir, levantar tu Maravilla o vender por +3 monedas.`, '#d97706');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  dealAge(ageNum) {
    this.age = ageNum;
    this.ageTurn = 1;
    this.pendingPicks = {};
    this.phase = 'draft';
    const basePool = SEVEN_WONDERS_CARDS.filter((c) => c.age === ageNum);
    const needed = this.players.length * 7;
    const deck = [];
    let uid = ageNum * 1000;
    while (deck.length < needed) {
      for (const c of shuffle(basePool)) {
        if (deck.length >= needed) break;
        deck.push({ ...c, uid: `sw-${uid++}` });
      }
    }
    const shuffled = shuffle(deck);
    for (const p of this.players) p.hand = shuffled.splice(0, 7);
  }

  tradeCostFor(player, costObj) {
    if (!costObj || Object.keys(costObj).length === 0) return 0;
    let coinsNeeded = costObj.coins || 0;
    let missing = 0;
    const left = this.players[(player.seatIndex + this.players.length - 1) % this.players.length];
    const right = this.players[(player.seatIndex + 1) % this.players.length];
    let wildLeft = player.wildRes || 0;

    for (const [res, qty] of Object.entries(costObj)) {
      if (res === 'coins') continue;
      const have = player.resources[res] || 0;
      let deficit = Math.max(0, qty - have);
      if (deficit > 0 && wildLeft > 0) {
        const useW = Math.min(deficit, wildLeft);
        deficit -= useW;
        wildLeft -= useW;
      }
      if (deficit > 0) {
        const neighborsHave = (left.resources[res] || 0) + (right.resources[res] || 0);
        if (neighborsHave < deficit) return Infinity; // cannot buy even from neighbors
        coinsNeeded += deficit * 2;
      }
    }
    return coinsNeeded;
  }

  totalScore(p) {
    return (p.cardVP || 0) + (p.militaryVP || 0) + Math.floor((p.coins || 0) / 3) + calcScienceVP(p.science || {}, p.wildSci || 0);
  }

  pickCard(playerId, cardUid, action = 'build') {
    if (this.phase !== 'draft') return { ok: false, error: 'No es fase de draft.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return { ok: false, error: 'Jugador no encontrado.' };
    if (this.pendingPicks[p.seatIndex]) return { ok: false, error: 'Ya elegiste tu carta este turno.' };

    const card = p.hand.find((c) => c.uid === cardUid);
    if (!card) return { ok: false, error: 'Carta no encontrada en tu mano.' };

    if (action === 'build') {
      if (p.built.some((b) => b.id === card.id)) return { ok: false, error: 'Ya tienes ese edificio construido.' };
      const costCoins = this.tradeCostFor(p, card.cost);
      if (costCoins > p.coins) return { ok: false, error: 'No tienes recursos ni monedas suficientes (puedes venderla por +3🪙).' };
    } else if (action === 'wonder') {
      if (p.wonderStage >= 3) return { ok: false, error: 'Tu Maravilla ya está completa.' };
      const stageDef = p.wonder.stages[p.wonderStage];
      const costCoins = this.tradeCostFor(p, stageDef.cost);
      if (costCoins > p.coins) return { ok: false, error: 'No tienes recursos ni monedas para esta fase de Maravilla.' };
    }

    this.pendingPicks[p.seatIndex] = { cardUid, action };
    if (Object.keys(this.pendingPicks).length >= this.players.length) {
      this.resolveSimultaneousTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveSimultaneousTurn() {
    for (const p of this.players) {
      const pick = this.pendingPicks[p.seatIndex];
      const idx = p.hand.findIndex((c) => c.uid === pick.cardUid);
      const [card] = p.hand.splice(idx, 1);

      if (pick.action === 'sell') {
        p.coins += 3;
      } else if (pick.action === 'wonder') {
        const st = p.wonder.stages[p.wonderStage];
        p.coins -= this.tradeCostFor(p, st.cost);
        p.wonderStage += 1;
        if (st.vp) p.cardVP += st.vp;
        if (st.shields) p.shields += st.shields;
        if (st.coins) p.coins += st.coins;
        if (st.wildRes) p.wildRes += 1;
        if (st.wildSci) p.wildSci += 1;
        this.pushLog(`🏛️ ${p.name} construye Fase ${p.wonderStage} de ${p.wonder.name}!`, p.wonder.color);
      } else {
        p.coins -= this.tradeCostFor(p, card.cost);
        p.built.push({ id: card.id, name: card.name, type: card.type, color: card.color });
        const ef = card.effect || {};
        if (ef.res) for (const [r, q] of Object.entries(ef.res)) p.resources[r] = (p.resources[r] || 0) + q;
        if (ef.vp) p.cardVP += ef.vp;
        if (ef.coins) p.coins += ef.coins;
        if (ef.shields) p.shields += ef.shields;
        if (ef.sci) p.science[ef.sci] = (p.science[ef.sci] || 0) + 1;
        if (ef.wildSci) p.wildSci += 1;
      }
    }

    this.pendingPicks = {};
    this.ageTurn += 1;

    if (this.ageTurn > 6) {
      // End of Age: Military Conflict against left & right neighbors!
      const winPts = this.age === 1 ? 1 : this.age === 2 ? 3 : 5;
      for (const p of this.players) {
        const left = this.players[(p.seatIndex + this.players.length - 1) % this.players.length];
        const right = this.players[(p.seatIndex + 1) % this.players.length];
        let delta = 0;
        if (p.shields > left.shields) delta += winPts;
        else if (p.shields < left.shields) delta -= 1;
        if (p.shields > right.shields) delta += winPts;
        else if (p.shields < right.shields) delta -= 1;
        p.militaryVP += delta;
      }
      this.pushLog(`⚔️ Fin de la Era ${this.age}: ¡Conflicto Militar resuelto (+${winPts}/-1 PV contra vecinos)!`, '#ef4444');

      if (this.age >= 3) {
        const ranked = this.players.map((p) => ({ seat: p.seatIndex, name: p.name, score: this.totalScore(p) })).sort((a, b) => b.score - a.score);
        this.finishGame(ranked[0].seat, `🏆 ¡${ranked[0].name} (${this.players[ranked[0].seat].wonder.name}) lidera el Mundo Antiguo con ${ranked[0].score} PV!`);
        return;
      }
      this.dealAge(this.age + 1);
      this.pushLog(`🏛️ ¡Comienza la Era ${this.age}!`, '#d97706');
      return;
    }

    // Pass hands (left on Ages 1 & 3, right on Age 2)
    const dir = this.age === 2 ? -1 : 1;
    const prevHands = this.players.map((p) => p.hand);
    this.players.forEach((p, idx) => {
      const fromIdx = (idx - dir + this.players.length) % this.players.length;
      p.hand = prevHands[fromIdx];
    });
    this.turnNumber += 1;
  }

  stepAI() {
    if (this.phase !== 'draft') return false;
    const pending = this.players.find((p) => p.isAI && !this.pendingPicks[p.seatIndex]);
    if (!pending || !pending.hand.length) return false;

    // Prefer wonder stage if affordable, else highest-value buildable card, else sell!
    if (pending.wonderStage < 3) {
      const wCost = this.tradeCostFor(pending, pending.wonder.stages[pending.wonderStage].cost);
      if (wCost <= pending.coins && Math.random() < 0.45) {
        this.pickCard(pending.id, pending.hand[0].uid, 'wonder');
        return true;
      }
    }
    const buildable = pending.hand.filter((c) => !pending.built.some((b) => b.id === c.id) && this.tradeCostFor(pending, c.cost) <= pending.coins);
    if (buildable.length > 0) {
      buildable.sort((a, b) => (b.effect?.vp || 2) + (b.effect?.shields || 0) * 2 - ((a.effect?.vp || 2) + (a.effect?.shields || 0) * 2));
      this.pickCard(pending.id, buildable[0].uid, 'build');
    } else {
      this.pickCard(pending.id, pending.hand[0].uid, 'sell');
    }
    return true;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.players.find((p) => p.id === viewerId);
    return {
      gameType: 'sevenwonders',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: 0,
      turnNumber: this.turnNumber,
      age: this.age,
      ageTurn: this.ageTurn,
      pickedSeats: Object.keys(this.pendingPicks).map(Number),
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        wonder: p.wonder || null,
        wonderStage: p.wonderStage || 0,
        coins: p.coins ?? 3,
        resources: p.resources || {},
        shields: p.shields || 0,
        militaryVP: p.militaryVP || 0,
        science: p.science || {},
        score: this.totalScore(p),
        builtCount: (p.built || []).length,
        built: p.built || [],
        hand: p.id === viewerId ? (p.hand || []).map((c) => ({ ...c, tradeCoins: this.tradeCostFor(p, c.cost), alreadyBuilt: (p.built || []).some((b) => b.id === c.id) })) : []
      })),
      nextWonderCost: viewer && viewer.wonder && viewer.wonderStage < 3 ? this.tradeCostFor(viewer, viewer.wonder.stages[viewer.wonderStage].cost) : Infinity,
      log: this.log,
      chat: this.chat
    };
  }
}
