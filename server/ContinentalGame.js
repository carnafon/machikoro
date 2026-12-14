import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { CONTINENTAL_ROUNDS } from '../shared/classicGamesData.js';

const AI_NAMES = ['RummyBot (IA)', 'TríoIA (IA)', 'EscaleraBot (IA)', 'ComodínIA (IA)', 'CierreBot (IA)'];
const SUITS = [
  { id: 'S', emoji: '♠️', color: '#e2e8f0' },
  { id: 'H', emoji: '♥️', color: '#f87171' },
  { id: 'D', emoji: '♦️', color: '#fb923c' },
  { id: 'C', emoji: '♣️', color: '#94a3b8' }
];
const RANK_LABELS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K', 0: '🃏' };

function cardPenalty(c) {
  if (c.rank === 0) return 25;
  if (c.rank === 1) return 15;
  if (c.rank >= 10) return 10;
  return c.rank;
}

// Greedy contract finder (supports Jokers rank===0) for Continental rounds!
function findContractMelds(hand, needTrios, needRuns) {
  const pool = [...hand];
  const jokers = pool.filter((c) => c.rank === 0);
  const normals = pool.filter((c) => c.rank !== 0);
  const usedUids = new Set();
  const melds = [];

  const takeJokers = (n) => {
    const taken = [];
    for (const j of jokers) {
      if (!usedUids.has(j.uid) && taken.length < n) {
        taken.push(j);
        usedUids.add(j.uid);
      }
    }
    return taken;
  };

  // 1. Find Runs of 4+ same suit
  for (let r = 0; r < needRuns; r++) {
    let foundRun = null;
    for (const s of SUITS) {
      const suited = normals.filter((c) => c.suit === s.id && !usedUids.has(c.uid));
      const byRank = new Map();
      for (const c of suited) if (!byRank.has(c.rank)) byRank.set(c.rank, c);
      for (let start = 1; start <= 10; start++) {
        const present = [];
        let missing = 0;
        for (let rk = start; rk < start + 4; rk++) {
          if (byRank.has(rk)) present.push(byRank.get(rk));
          else missing++;
        }
        const availJokers = jokers.filter((j) => !usedUids.has(j.uid)).length;
        if (present.length >= 2 && missing <= availJokers) {
          foundRun = { type: 'run', suit: s.id, cards: [...present, ...takeJokers(missing)], minRank: start, maxRank: start + 3 };
          present.forEach((c) => usedUids.add(c.uid));
          break;
        }
      }
      if (foundRun) break;
    }
    if (!foundRun) return null;
    melds.push(foundRun);
  }

  // 2. Find Trios (3+ same rank)
  for (let t = 0; t < needTrios; t++) {
    let foundTrio = null;
    for (let rk = 1; rk <= 13; rk++) {
      const same = normals.filter((c) => c.rank === rk && !usedUids.has(c.uid));
      const availJokers = jokers.filter((j) => !usedUids.has(j.uid)).length;
      if (same.length >= 2 && 3 - Math.min(3, same.length) <= availJokers) {
        const pick = same.slice(0, 3);
        const needJ = 3 - pick.length;
        pick.forEach((c) => usedUids.add(c.uid));
        foundTrio = { type: 'trio', rank: rk, cards: [...pick, ...takeJokers(needJ)] };
        break;
      }
    }
    if (!foundTrio) return null;
    melds.push(foundTrio);
  }

  return { melds, usedUids };
}

export class ContinentalGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('continental', roomId, isPublic, 6);
    this.roundIndex = 0; // 0..6 (7 official rounds)
    this.deck = [];
    this.discard = [];
    this.tableMelds = []; // [{ id, ownerSeat, type, rank?, suit?, minRank?, maxRank?, cards }]
    this.hasDrawn = false;
  }

  makeDeck() {
    const d = [];
    let uid = 1;
    for (let copy = 0; copy < 2; copy++) {
      for (const s of SUITS) {
        for (let r = 1; r <= 13; r++) {
          d.push({ uid: `con-${uid++}`, suit: s.id, suitEmoji: s.emoji, color: s.color, rank: r, label: `${RANK_LABELS[r] || r}${s.emoji}` });
        }
      }
      d.push({ uid: `con-${uid++}`, suit: 'J', suitEmoji: '🃏', color: '#facc15', rank: 0, label: '🃏' });
      d.push({ uid: `con-${uid++}`, suit: 'J', suitEmoji: '🃏', color: '#facc15', rank: 0, label: '🃏' });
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
    const targetCount = fillWithBots ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4))) : Math.max(2, Math.min(6, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, score: 0, melded: false, hand: [] });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `con-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        score: 0,
        melded: false,
        hand: []
      });
    }

    this.roundIndex = 0;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.startRound();
    this.pushLog(`🂡 ¡Comienza El Continental (7 rondas, gana quien menos puntos sume)!`, '#0ea5e9');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startRound() {
    const spec = CONTINENTAL_ROUNDS[this.roundIndex];
    this.deck = this.makeDeck();
    for (const p of this.players) {
      p.hand = this.deck.splice(0, spec.deal).sort((a, b) => a.rank - b.rank);
      p.melded = false;
    }
    this.discard = [this.deck.pop()];
    this.tableMelds = [];
    this.turnIndex = this.roundIndex % this.players.length;
    this.hasDrawn = false;
    this.phase = 'playing';
    this.pushLog(`📣 ${spec.label} (${spec.deal} cartas por jugador).`, '#38bdf8');
  }

  drawCard(playerId, fromDiscard = false) {
    if (this.phase !== 'playing') return { ok: false, error: 'No está activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.hasDrawn) return { ok: false, error: 'Ya robaste en este turno; bájate o descarta 1 carta.' };

    if (fromDiscard && this.discard.length > 0) {
      p.hand.push(this.discard.pop());
      this.pushLog(`♻️ ${p.name} coge la carta del descarte.`, p.color);
    } else {
      if (this.deck.length === 0) {
        const top = this.discard.pop();
        this.deck = shuffle(this.discard);
        this.discard = top ? [top] : [];
      }
      if (this.deck.length > 0) p.hand.push(this.deck.pop());
      this.pushLog(`📥 ${p.name} roba del mazo.`, '#94a3b8');
    }
    p.hand.sort((a, b) => a.rank - b.rank);
    this.hasDrawn = true;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  tryMeld(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No está activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (!this.hasDrawn) return { ok: false, error: 'Primero roba una carta.' };
    if (p.melded) return { ok: false, error: 'Ya te has bajado en esta ronda.' };

    const spec = CONTINENTAL_ROUNDS[this.roundIndex];
    const found = findContractMelds(p.hand, spec.trios, spec.runs);
    if (!found) return { ok: false, error: `Aún no cumples el contrato (${spec.label}).` };

    p.hand = p.hand.filter((c) => !found.usedUids.has(c.uid));
    p.melded = true;
    found.melds.forEach((m, i) => {
      this.tableMelds.push({ id: `meld-${this.tableMelds.length + 1}-${i}`, ownerSeat: p.seatIndex, ownerName: p.name, ...m });
    });
    this.pushLog(`🎉 ¡${p.name} SE BAJA a la mesa cumpliendo ${spec.label}!`, '#4ade80');

    if (p.hand.length === 0) {
      this.finishRound(p.seatIndex);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  layoffCard(playerId, cardUid, meldId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No está activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId || !this.hasDrawn || !p.melded) return { ok: false, error: 'Debes bajarte antes de colocar cartas.' };
    const cIdx = p.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const card = p.hand[cIdx];
    const meld = this.tableMelds.find((m) => m.id === meldId);
    if (!meld) return { ok: false, error: 'Combinación no encontrada.' };

    let fits = false;
    if (meld.type === 'trio') {
      fits = card.rank === 0 || card.rank === meld.rank;
    } else if (meld.type === 'run') {
      if (card.rank === 0) fits = true;
      else if (card.suit === meld.suit && (card.rank === meld.minRank - 1 || card.rank === meld.maxRank + 1)) {
        fits = true;
        if (card.rank === meld.minRank - 1) meld.minRank -= 1;
        else meld.maxRank += 1;
      }
    }
    if (!fits) return { ok: false, error: 'Esa carta no encaja en esa combinación.' };

    p.hand.splice(cIdx, 1);
    meld.cards.push(card);
    this.pushLog(`✨ ${p.name} coloca ${card.label} en una combinación de la mesa.`, '#facc15');
    if (p.hand.length === 0) this.finishRound(p.seatIndex);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  discardCard(playerId, cardUid) {
    if (this.phase !== 'playing') return { ok: false, error: 'No está activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (!this.hasDrawn) return { ok: false, error: 'Primero roba una carta.' };

    const cIdx = p.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const [card] = p.hand.splice(cIdx, 1);
    this.discard.push(card);

    if (p.hand.length === 0) {
      this.finishRound(p.seatIndex);
      return { ok: true };
    }

    this.hasDrawn = false;
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  finishRound(closerSeat) {
    const closer = this.players[closerSeat];
    for (const p of this.players) {
      if (p.seatIndex === closerSeat) continue;
      const pen = p.hand.reduce((s, c) => s + cardPenalty(c), 0);
      p.score += pen;
    }
    this.pushLog(`🏁 ¡${closer.name} CIERRA la Ronda ${this.roundIndex + 1}! (Marcador: ${this.players.map((p) => `${p.name}: ${p.score}`).join(' · ')})`, '#4ade80');

    if (this.roundIndex >= CONTINENTAL_ROUNDS.length - 1) {
      const sorted = [...this.players].sort((a, b) => a.score - b.score);
      this.finishGame(sorted[0].seatIndex, `🏆 ¡${sorted[0].name} gana El Continental tras las 7 rondas con solo ${sorted[0].score} puntos!`);
      return;
    }
    this.roundIndex += 1;
    this.startRound();
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;
    if (!this.hasDrawn) {
      const top = this.discard[this.discard.length - 1];
      const wantTop = top && (top.rank === 0 || p.hand.some((c) => c.rank === top.rank));
      this.drawCard(p.id, Boolean(wantTop));
      return true;
    }
    if (!p.melded) {
      const res = this.tryMeld(p.id);
      if (res.ok) return true;
    }
    if (p.melded) {
      for (const c of [...p.hand]) {
        for (const m of this.tableMelds) {
          const res = this.layoffCard(p.id, c.uid, m.id);
          if (res.ok) return true;
        }
      }
    }
    if (p.hand.length > 0) {
      const nonJokers = p.hand.filter((c) => c.rank !== 0);
      const drop = (nonJokers.length ? nonJokers : p.hand).sort((a, b) => cardPenalty(b) - cardPenalty(a))[0];
      this.discardCard(p.id, drop.uid);
    }
    return true;
  }

  getStateForPlayer(viewerId) {
    const spec = CONTINENTAL_ROUNDS[this.roundIndex] || CONTINENTAL_ROUNDS[0];
    const viewer = this.players.find((p) => p.id === viewerId);
    const canMeldNow = Boolean(viewer && this.phase === 'playing' && !viewer.melded && this.hasDrawn && this.currentPlayer()?.id === viewerId && findContractMelds(viewer.hand || [], spec.trios, spec.runs));
    return {
      gameType: 'continental',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      roundSpec: spec,
      totalRounds: CONTINENTAL_ROUNDS.length,
      hasDrawn: this.hasDrawn,
      canMeldNow,
      deckCount: this.deck.length,
      topDiscard: this.discard[this.discard.length - 1] || null,
      tableMelds: this.tableMelds,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        score: p.score || 0,
        melded: Boolean(p.melded),
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
