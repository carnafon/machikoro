import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { DIXIT_CARDS } from '../shared/classicGamesData.js';

const AI_NAMES = ['PoetaIA (IA)', 'MusaBot (IA)', 'FábulaIA (IA)', 'BardoBot (IA)', 'OníricoIA (IA)'];
const TARGET_SCORE = 25;

export class DixitGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('dixit', roomId, isPublic, 6);
    this.deck = [];
    this.storytellerSeat = 0;
    this.clue = '';
    this.submissions = []; // { seatIndex, card }
    this.votes = {}; // voterSeat -> cardId
    this.lastRoundSummary = null;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(3, Math.min(6, Math.max(humans.length, totalSeats || 4))) : Math.max(3, Math.min(6, humans.length));
    if (targetCount < 3) return { ok: false, error: 'Dixit necesita al menos 3 jugadores.' };

    this.deck = shuffle(DIXIT_CARDS.map((c) => ({ ...c })));
    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, score: 0, hand: this.deck.splice(0, 6) });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `dix-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        score: 0,
        hand: this.deck.splice(0, 6)
      });
    }

    this.storytellerSeat = 0;
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.clue = '';
    this.submissions = [];
    this.votes = {};
    this.lastRoundSummary = null;
    this.phase = 'storyteller';
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🎨 ¡Comienza Dixit! Primer Cuentacuentos: ${this.players[0].name}. Objetivo: ${TARGET_SCORE} puntos.`, '#c084fc');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  giveClue(playerId, cardId, clueText) {
    if (this.phase !== 'storyteller') return { ok: false, error: 'No es momento de dar pista.' };
    const st = this.players[this.storytellerSeat];
    if (!st || st.id !== playerId) return { ok: false, error: 'Solo el Cuentacuentos da la pista.' };
    const cleanClue = String(clueText || '').trim().slice(0, 48);
    if (!cleanClue) return { ok: false, error: 'Escribe una pista creativa (1 palabra o frase breve).' };

    const cIdx = st.hand.findIndex((c) => c.id === cardId);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const [card] = st.hand.splice(cIdx, 1);

    this.clue = cleanClue;
    this.submissions = [{ seatIndex: st.seatIndex, card }];
    this.votes = {};
    this.phase = 'submit';
    this.pushLog(`📖 ${st.name} dice: "${cleanClue}". ¡Los demás eligen una carta para despistar!`, '#c084fc');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  submitDecoy(playerId, cardId) {
    if (this.phase !== 'submit') return { ok: false, error: 'No es fase de entregar cartas.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || p.seatIndex === this.storytellerSeat) return { ok: false, error: 'El Cuentacuentos ya jugó su carta.' };
    if (this.submissions.some((s) => s.seatIndex === p.seatIndex)) return { ok: false, error: 'Ya entregaste tu carta.' };

    const cIdx = p.hand.findIndex((c) => c.id === cardId);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const [card] = p.hand.splice(cIdx, 1);
    this.submissions.push({ seatIndex: p.seatIndex, card });

    if (this.submissions.length >= this.players.length) {
      this.submissions = shuffle(this.submissions);
      this.phase = 'vote';
      this.pushLog(`🗳️ ¡Todas las cartas están sobre la mesa! Votad cuál pertenece a ${this.players[this.storytellerSeat].name}.`, '#38bdf8');
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  voteCard(playerId, cardId) {
    if (this.phase !== 'vote') return { ok: false, error: 'No es fase de votación.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || p.seatIndex === this.storytellerSeat) return { ok: false, error: 'El Cuentacuentos no vota.' };
    if (this.votes[p.seatIndex]) return { ok: false, error: 'Ya has votado.' };

    const sub = this.submissions.find((s) => s.card.id === cardId);
    if (!sub) return { ok: false, error: 'Carta inválida.' };
    if (sub.seatIndex === p.seatIndex) return { ok: false, error: 'No puedes votar por tu propia carta.' };

    this.votes[p.seatIndex] = cardId;
    if (Object.keys(this.votes).length >= this.players.length - 1) {
      this.scoreRound();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  scoreRound() {
    const stSub = this.submissions.find((s) => s.seatIndex === this.storytellerSeat);
    const stCardId = stSub.card.id;
    const voters = this.players.filter((p) => p.seatIndex !== this.storytellerSeat);
    const correctVoters = voters.filter((v) => this.votes[v.seatIndex] === stCardId);

    const deltas = {};
    this.players.forEach((p) => { deltas[p.seatIndex] = 0; });

    if (correctVoters.length === 0 || correctVoters.length === voters.length) {
      for (const v of voters) deltas[v.seatIndex] += 2;
      this.pushLog(`🎭 ${correctVoters.length === 0 ? '¡Nadie acertó!' : '¡Todos acertaron!'} El Cuentacuentos suma 0 y los demás +2 pts.`, '#f59e0b');
    } else {
      deltas[this.storytellerSeat] += 3;
      for (const v of correctVoters) deltas[v.seatIndex] += 3;
      this.pushLog(`✨ ¡Pista perfecta! ${this.players[this.storytellerSeat].name} y ${correctVoters.map((v) => v.name).join(', ')} ganan +3 pts.`, '#4ade80');
    }

    // Decoy bonus: +1 per vote received on your decoy card!
    for (const [voterSeat, votedCardId] of Object.entries(this.votes)) {
      const ownerSub = this.submissions.find((s) => s.card.id === votedCardId);
      if (ownerSub && ownerSub.seatIndex !== this.storytellerSeat && Number(voterSeat) !== ownerSub.seatIndex) {
        deltas[ownerSub.seatIndex] += 1;
      }
    }

    for (const p of this.players) {
      p.score += deltas[p.seatIndex] || 0;
      if (this.deck.length === 0) this.deck = shuffle(DIXIT_CARDS.map((c) => ({ ...c })));
      if (p.hand.length < 6 && this.deck.length > 0) p.hand.push(this.deck.pop());
    }

    this.lastRoundSummary = {
      clue: this.clue,
      storytellerName: this.players[this.storytellerSeat].name,
      storytellerCard: stSub.card,
      deltas
    };

    const top = [...this.players].sort((a, b) => b.score - a.score);
    if (top[0].score >= TARGET_SCORE) {
      this.finishGame(top[0].seatIndex, `🏆 ¡${top[0].name} conquista Dixit con ${top[0].score} puntos de imaginación!`);
      return;
    }

    this.storytellerSeat = (this.storytellerSeat + 1) % this.players.length;
    this.turnIndex = this.storytellerSeat;
    this.turnNumber += 1;
    this.clue = '';
    this.submissions = [];
    this.votes = {};
    this.phase = 'storyteller';
  }

  stepAI() {
    if (this.phase === 'storyteller') {
      const st = this.players[this.storytellerSeat];
      if (!st || !st.isAI || !st.hand.length) return false;
      const card = st.hand[Math.floor(Math.random() * st.hand.length)];
      const clue = card.clues[Math.floor(Math.random() * card.clues.length)];
      this.giveClue(st.id, card.id, clue);
      return true;
    }
    if (this.phase === 'submit') {
      const pending = this.players.find((p) => p.isAI && p.seatIndex !== this.storytellerSeat && !this.submissions.some((s) => s.seatIndex === p.seatIndex));
      if (!pending || !pending.hand.length) return false;
      const card = pending.hand[Math.floor(Math.random() * pending.hand.length)];
      this.submitDecoy(pending.id, card.id);
      return true;
    }
    if (this.phase === 'vote') {
      const pending = this.players.find((p) => p.isAI && p.seatIndex !== this.storytellerSeat && !this.votes[p.seatIndex]);
      if (!pending) return false;
      const options = this.submissions.filter((s) => s.seatIndex !== pending.seatIndex);
      const clueLower = this.clue.toLowerCase();
      const matching = options.find((s) => s.card.clues.some((c) => clueLower.includes(c)));
      const pick = matching && Math.random() < 0.65 ? matching : options[Math.floor(Math.random() * options.length)];
      this.voteCard(pending.id, pick.card.id);
      return true;
    }
    return false;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.players.find((p) => p.id === viewerId);
    return {
      gameType: 'dixit',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.storytellerSeat,
      turnNumber: this.turnNumber,
      storytellerSeat: this.storytellerSeat,
      targetScore: TARGET_SCORE,
      clue: this.clue,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      lastRoundSummary: this.lastRoundSummary,
      tableCards: this.phase === 'vote' ? this.submissions.map((s) => ({ ...s.card, isMine: viewer && s.seatIndex === viewer.seatIndex })) : [],
      submittedSeats: this.submissions.map((s) => s.seatIndex),
      votedSeats: Object.keys(this.votes).map(Number),
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        score: p.score || 0,
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
