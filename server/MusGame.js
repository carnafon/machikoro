import { BaseTableGame, shuffle } from './BaseTableGame.js';
import { MUS_SUITS, MUS_RANKS, MUS_TARGET_PIEDRAS } from '../shared/classicGamesData.js';

const AI_NAMES = ['Manolo (IA)', 'Paco (IA)', 'Carmen (IA)'];
const PAIR_COLORS = ['#ef4444', '#38bdf8']; // Pair 0 (seats 0&2) Rojo, Pair 1 (seats 1&3) Azul

// 8-Reyes Mus helpers: 3 counts as Rey (12), 2 counts as As (1)
function musRank(r) {
  if (r === 3) return 12;
  if (r === 2) return 1;
  return r;
}
function musValue(r) {
  const mr = musRank(r);
  if (mr >= 10) return 10;
  return mr;
}
function compareGrande(hA, hB) {
  const a = hA.map((c) => musRank(c.rank)).sort((x, y) => y - x);
  const b = hB.map((c) => musRank(c.rank)).sort((x, y) => y - x);
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
function compareChica(hA, hB) {
  const a = hA.map((c) => musRank(c.rank)).sort((x, y) => x - y);
  const b = hB.map((c) => musRank(c.rank)).sort((x, y) => x - y);
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
}
function evalPares(hand) {
  const cnt = {};
  for (const c of hand) {
    const r = musRank(c.rank);
    cnt[r] = (cnt[r] || 0) + 1;
  }
  const groups = Object.entries(cnt)
    .map(([r, n]) => ({ r: Number(r), n }))
    .filter((g) => g.n >= 2)
    .sort((a, b) => b.n - a.n || b.r - a.r);
  if (groups.length === 0) return { type: 0, label: 'Sin Pares', score: 0, tie: [0] };
  if (groups[0].n === 4) return { type: 3, label: 'Duples (4 iguales)', score: 3, tie: [groups[0].r, groups[0].r] };
  if (groups.length === 2) return { type: 3, label: 'Duples', score: 3, tie: [groups[0].r, groups[1].r] };
  if (groups[0].n === 3) return { type: 2, label: 'Medias', score: 2, tie: [groups[0].r] };
  return { type: 1, label: 'Pares', score: 1, tie: [groups[0].r] };
}
function evalJuego(hand) {
  const sum = hand.reduce((acc, c) => acc + musValue(c.rank), 0);
  if (sum < 31) return { hasJuego: false, sum, order: sum, pts: 1, label: `Punto (${sum})` };
  const orderMap = { 31: 100, 32: 99, 40: 98, 37: 97, 36: 96, 35: 95, 34: 94, 33: 93 };
  return { hasJuego: true, sum, order: orderMap[sum] || 90, pts: sum === 31 ? 3 : 2, label: `Juego (${sum})` };
}

export class MusGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('mus', roomId, isPublic, 4);
    this.deck = [];
    this.pairScores = [0, 0]; // Pair 0 (seats 0 & 2) vs Pair 1 (seats 1 & 3)
    this.manoSeat = 0;
    this.lance = 'mus'; // 'mus' | 'discard' | 'grande' | 'chica' | 'pares' | 'juego'
    this.musVotes = {};
    this.discardedSeats = new Set();
    this.lancePot = 0;
    this.pendingBet = null; // { amount, ordago, bettorPair, lance }
    this.passedCount = 0;
    this.agreedBets = {}; // lance -> { amount, ordago }
    this.lastShowdown = null;
  }

  makeDeck() {
    const d = [];
    let id = 1;
    for (const s of MUS_SUITS) {
      for (const r of MUS_RANKS) {
        d.push({ uid: `m-${id++}`, suit: s.id, suitEmoji: s.emoji, suitColor: s.color, rank: r, label: `${r}${s.emoji}` });
      }
    }
    return shuffle(d);
  }

  startGame(requesterId, fillWithBots = true) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    if (!fillWithBots && humans.length !== 4) return { ok: false, error: 'El Mus requiere 4 jugadores (2 parejas).' };

    this.players = [];
    humans.slice(0, 4).forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, pair: i % 2, color: PAIR_COLORS[i % 2], isAI: false, hand: [] });
    });
    let aiIdx = 0;
    while (this.players.length < 4) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `mus-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        pair: seatIndex % 2,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: PAIR_COLORS[seatIndex % 2],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hand: []
      });
    }

    this.pairScores = [0, 0];
    this.manoSeat = 0;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.lastShowdown = null;
    this.startNewHand();
    this.pushLog(`🃏 ¡Comienza El Mus (8 Reyes · a ${MUS_TARGET_PIEDRAS} piedras)! Pareja A (${this.players[0].name} & ${this.players[2].name}) vs Pareja B (${this.players[1].name} & ${this.players[3].name}).`, '#22c55e');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startNewHand() {
    this.deck = this.makeDeck();
    for (const p of this.players) p.hand = this.deck.splice(0, 4);
    this.phase = 'playing';
    this.lance = 'mus';
    this.turnIndex = this.manoSeat;
    this.musVotes = {};
    this.discardedSeats = new Set();
    this.pendingBet = null;
    this.passedCount = 0;
    this.agreedBets = {};
    this.turnNumber += 1;
  }

  musAction(playerId, action, payload = {}) {
    if (this.phase !== 'playing') return { ok: false, error: 'No hay mano activa.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    if (this.lance === 'mus') {
      if (action === 'mus') {
        this.musVotes[p.seatIndex] = true;
        this.pushLog(`🗣️ ${p.name}: "¡Mus!"`, p.color);
        if (Object.keys(this.musVotes).length >= 4) {
          this.lance = 'discard';
          this.discardedSeats = new Set();
          this.turnIndex = this.manoSeat;
          this.pushLog(`🔄 ¡Hay Mus! Todos eligen qué cartas descartar (1 a 4).`, '#facc15');
        } else {
          this.turnIndex = (this.turnIndex + 1) % 4;
        }
      } else {
        this.pushLog(`✋ ${p.name}: "¡No hay Mus! Se corta."`, '#f97316');
        this.beginLance('grande');
      }
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.lance === 'discard') {
      const uids = Array.isArray(payload.uids) ? payload.uids : [];
      if (uids.length === 0) return { ok: false, error: 'Selecciona al menos 1 carta para descartar.' };
      const kept = p.hand.filter((c) => !uids.includes(c.uid));
      const need = 4 - kept.length;
      if (this.deck.length < need) this.deck = this.makeDeck();
      p.hand = [...kept, ...this.deck.splice(0, need)];
      this.discardedSeats.add(p.seatIndex);
      this.pushLog(`🃏 ${p.name} descarta ${need} carta(s).`, p.color);
      if (this.discardedSeats.size >= 4) {
        this.lance = 'mus';
        this.musVotes = {};
        this.turnIndex = this.manoSeat;
        this.pushLog(`🗣️ Cartas repartidas. Nueva ronda de ¿Mus?`, '#94a3b8');
      } else {
        this.turnIndex = (this.turnIndex + 1) % 4;
      }
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // Betting lances: grande, chica, pares, juego
    if (this.pendingBet) {
      if (action === 'quiero') {
        if (this.pendingBet.ordago) {
          this.pushLog(`🔥 ¡${p.name} QUIERE EL ÓRDAGO en ${this.lance.toUpperCase()}!`, '#ef4444');
          this.resolveOrdago(this.lance);
          return { ok: true };
        }
        this.agreedBets[this.lance] = { amount: this.pendingBet.amount };
        this.pushLog(`✅ ${p.name}: "¡Quiero!" (${this.pendingBet.amount} piedras en juego en ${this.lance}).`, '#4ade80');
        this.pendingBet = null;
        this.nextLance();
      } else if (action === 'no_quiero') {
        const winPair = this.pendingBet.bettorPair;
        const pts = Math.max(1, this.pendingBet.prevAmount || 1);
        this.pairScores[winPair] += pts;
        this.pushLog(`🙅 ${p.name}: "No quiero". Pareja ${winPair === 0 ? 'A (Roja)' : 'B (Azul)'} suma +${pts} piedra(s) en ${this.lance}.`, PAIR_COLORS[winPair]);
        this.pendingBet = null;
        if (!this.checkMatchWin()) this.nextLance();
      } else if (action === 'envido' || action === 'ordago') {
        const isOrdago = action === 'ordago';
        const prevAmt = this.pendingBet.amount;
        const nextAmt = isOrdago ? MUS_TARGET_PIEDRAS : prevAmt + 2;
        this.pendingBet = { amount: nextAmt, prevAmount: prevAmt, ordago: isOrdago, bettorPair: p.pair };
        this.turnIndex = (p.seatIndex + 1) % 4;
        this.pushLog(`🔥 ${p.name}: "${isOrdago ? '¡ÓRDAGO!' : `¡Subo a ${nextAmt} piedras!`}"`, '#f59e0b');
      }
    } else {
      if (action === 'paso') {
        this.passedCount += 1;
        this.pushLog(`👋 ${p.name}: "Paso" (${this.lance}).`, '#94a3b8');
        if (this.passedCount >= 4) {
          this.agreedBets[this.lance] = { amount: 1, paso: true };
          this.nextLance();
        } else {
          this.turnIndex = (this.turnIndex + 1) % 4;
        }
      } else if (action === 'envido' || action === 'ordago') {
        const isOrdago = action === 'ordago';
        const amt = isOrdago ? MUS_TARGET_PIEDRAS : Math.max(2, Number(payload.amount) || 2);
        this.pendingBet = { amount: amt, prevAmount: 1, ordago: isOrdago, bettorPair: p.pair };
        this.turnIndex = (p.seatIndex + 1) % 4;
        this.pushLog(`💰 ${p.name} en ${this.lance.toUpperCase()}: "${isOrdago ? '¡ÓRDAGO!' : `¡Envido ${amt}!`}"`, '#facc15');
      }
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  beginLance(name) {
    this.lance = name;
    this.pendingBet = null;
    this.passedCount = 0;
    this.turnIndex = this.manoSeat;

    if (name === 'pares') {
      const p0Has = this.players.some((p) => p.pair === 0 && evalPares(p.hand).type > 0);
      const p1Has = this.players.some((p) => p.pair === 1 && evalPares(p.hand).type > 0);
      if (!p0Has || !p1Has) {
        if (p0Has || p1Has) this.agreedBets.pares = { amount: 0, autoOnly: p0Has ? 0 : 1 };
        this.pushLog(`🎲 Pares: ${!p0Has && !p1Has ? 'Nadie tiene pares.' : `Solo Pareja ${p0Has ? 'A' : 'B'} tiene pares.`}`, '#94a3b8');
        return this.beginLance('juego');
      }
    }
    if (name === 'juego') {
      const p0J = this.players.some((p) => p.pair === 0 && evalJuego(p.hand).hasJuego);
      const p1J = this.players.some((p) => p.pair === 1 && evalJuego(p.hand).hasJuego);
      if ((p0J && !p1J) || (!p0J && p1J)) {
        this.agreedBets.juego = { amount: 0, autoOnly: p0J ? 0 : 1 };
        this.pushLog(`🔥 Juego: Solo Pareja ${p0J ? 'A' : 'B'} tiene juego (se lleva los tantos).`, '#94a3b8');
        return this.resolveShowdown();
      }
      this.pushLog(`🔥 Lance de ${p0J && p1J ? 'JUEGO' : 'PUNTO (al no haber juego)'}!`, '#eab308');
      return;
    }
    this.pushLog(`📣 Lance de ${name.toUpperCase()} — habla ${this.players[this.turnIndex].name}.`, '#38bdf8');
  }

  nextLance() {
    if (this.lance === 'grande') this.beginLance('chica');
    else if (this.lance === 'chica') this.beginLance('pares');
    else if (this.lance === 'pares') this.beginLance('juego');
    else this.resolveShowdown();
  }

  bestPairForLance(lance) {
    // Compare best player of pair 0 vs pair 1 (tie goes to mano's pair!)
    const manoPair = this.manoSeat % 2;
    if (lance === 'grande' || lance === 'chica') {
      const cmp = lance === 'grande' ? compareGrande : compareChica;
      const best0 = cmp(this.players[0].hand, this.players[2].hand) >= 0 ? this.players[0] : this.players[2];
      const best1 = cmp(this.players[1].hand, this.players[3].hand) >= 0 ? this.players[1] : this.players[3];
      const diff = cmp(best0.hand, best1.hand);
      return diff > 0 ? 0 : diff < 0 ? 1 : manoPair;
    }
    if (lance === 'pares') {
      const scoreP = (p) => { const e = evalPares(p.hand); return e.type * 1000 + (e.tie[0] || 0) * 20 + (e.tie[1] || 0); };
      const s0 = Math.max(scoreP(this.players[0]), scoreP(this.players[2]));
      const s1 = Math.max(scoreP(this.players[1]), scoreP(this.players[3]));
      return s0 > s1 ? 0 : s1 > s0 ? 1 : manoPair;
    }
    const j0 = Math.max(evalJuego(this.players[0].hand).order, evalJuego(this.players[2].hand).order);
    const j1 = Math.max(evalJuego(this.players[1].hand).order, evalJuego(this.players[3].hand).order);
    return j0 > j1 ? 0 : j1 > j0 ? 1 : manoPair;
  }

  resolveOrdago(lance) {
    const winPair = this.bestPairForLance(lance);
    this.pairScores[winPair] = MUS_TARGET_PIEDRAS;
    const names = this.players.filter((p) => p.pair === winPair).map((p) => p.name).join(' & ');
    this.finishGame(winPair, `🏆 ¡ÓRDAGO GANADO EN ${lance.toUpperCase()}! Gana la Pareja ${winPair === 0 ? 'A (Roja)' : 'B (Azul)'}: ${names}!`);
  }

  resolveShowdown() {
    const details = [];
    for (const lance of ['grande', 'chica', 'pares', 'juego']) {
      const bet = this.agreedBets[lance];
      if (!bet) continue;
      const winPair = bet.autoOnly !== undefined ? bet.autoOnly : this.bestPairForLance(lance);
      let pts = bet.amount || 0;
      if (lance === 'pares') {
        const pairMembers = this.players.filter((p) => p.pair === winPair);
        pts += pairMembers.reduce((s, p) => s + evalPares(p.hand).score, 0);
      } else if (lance === 'juego') {
        const pairMembers = this.players.filter((p) => p.pair === winPair);
        const anyJuego = pairMembers.some((p) => evalJuego(p.hand).hasJuego);
        pts += anyJuego ? pairMembers.reduce((s, p) => s + (evalJuego(p.hand).hasJuego ? evalJuego(p.hand).pts : 0), 0) : 1;
      }
      this.pairScores[winPair] += pts;
      details.push(`${lance.toUpperCase()}: Pareja ${winPair === 0 ? 'A' : 'B'} +${pts}`);
    }
    this.lastShowdown = {
      summary: details.join(' · '),
      hands: this.players.map((p) => ({ name: p.name, pair: p.pair, cards: p.hand.map((c) => c.label).join(' '), juego: evalJuego(p.hand).label }))
    };
    this.pushLog(`🏁 Reparto de piedras: ${details.join(' | ')} (Marcador A: ${this.pairScores[0]} - B: ${this.pairScores[1]})`, '#4ade80');
    if (!this.checkMatchWin()) {
      this.manoSeat = (this.manoSeat + 1) % 4;
      this.startNewHand();
    }
  }

  checkMatchWin() {
    if (this.pairScores[0] >= MUS_TARGET_PIEDRAS || this.pairScores[1] >= MUS_TARGET_PIEDRAS) {
      const w = this.pairScores[0] >= this.pairScores[1] ? 0 : 1;
      const names = this.players.filter((p) => p.pair === w).map((p) => p.name).join(' & ');
      this.finishGame(w, `🏆 ¡Pareja ${w === 0 ? 'A (Roja)' : 'B (Azul)'} (${names}) gana el Mus (${this.pairScores[0]}–${this.pairScores[1]} piedras)!`);
      return true;
    }
    return false;
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;

    if (this.lance === 'mus') {
      const hasGood = evalJuego(p.hand).sum >= 31 || evalPares(p.hand).type >= 2;
      this.musAction(p.id, hasGood ? 'no_mus' : 'mus');
      return true;
    }
    if (this.lance === 'discard') {
      const bad = p.hand.filter((c) => musRank(c.rank) > 4 && musRank(c.rank) < 10);
      const toDrop = bad.length ? bad : [p.hand[0]];
      this.musAction(p.id, 'discard', { uids: toDrop.map((c) => c.uid) });
      return true;
    }
    if (this.pendingBet) {
      const strength = this.lance === 'juego' ? evalJuego(p.hand).order / 100 : this.lance === 'pares' ? evalPares(p.hand).type / 3 : 0.55;
      if (this.pendingBet.ordago) {
        this.musAction(p.id, strength >= 0.85 ? 'quiero' : 'no_quiero');
      } else {
        this.musAction(p.id, strength >= 0.45 ? 'quiero' : 'no_quiero');
      }
      return true;
    }
    const wantBet = (this.lance === 'juego' && evalJuego(p.hand).sum === 31) || (this.lance === 'pares' && evalPares(p.hand).type >= 2) || Math.random() < 0.25;
    this.musAction(p.id, wantBet ? 'envido' : 'paso', { amount: 2 });
    return true;
  }

  getStateForPlayer(viewerId) {
    return {
      gameType: 'mus',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      manoSeat: this.manoSeat,
      lance: this.lance,
      pairScores: this.pairScores,
      targetPiedras: MUS_TARGET_PIEDRAS,
      pendingBet: this.pendingBet,
      lastShowdown: this.lastShowdown,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        pair: p.pair ?? p.seatIndex % 2,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : [],
        paresLabel: p.id === viewerId && (p.hand || []).length === 4 ? evalPares(p.hand).label : null,
        juegoLabel: p.id === viewerId && (p.hand || []).length === 4 ? evalJuego(p.hand).label : null
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
