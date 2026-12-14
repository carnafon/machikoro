import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';

const AI_NAMES = ['MemoriaBot (IA)', 'EspíaIA (IA)', 'CaboBot (IA)', 'BombaIA (IA)', 'ReyNegro (IA)'];
const SUITS = [
  { id: 'S', emoji: '♠️', isBlack: true, color: '#e2e8f0' },
  { id: 'C', emoji: '♣️', isBlack: true, color: '#cbd5e1' },
  { id: 'H', emoji: '♥️', isBlack: false, color: '#f87171' },
  { id: 'D', emoji: '♦️', isBlack: false, color: '#fb923c' }
];
const RLABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

function kaboomPoints(c) {
  if (c.rank === 13) return c.isBlack ? 0 : 13; // Rey Negro = 0 pts! Rey Rojo = 13!
  return c.rank;
}
function cardPower(c) {
  if (c.rank === 7 || c.rank === 8) return 'peek_own';
  if (c.rank === 9 || c.rank === 10) return 'peek_rival';
  if (c.rank === 11 || c.rank === 12) return 'blind_swap';
  if (c.rank === 13) return 'peek_and_swap';
  return null;
}

export class KaboomGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('kaboom', roomId, isPublic, 6);
    this.deck = [];
    this.discard = [];
    this.drawnCard = null;
    this.pendingPower = null; // { type, ownerSeat }
    this.kaboomCallerSeat = null;
    this.finalTurnsLeft = 0;
    this.revealedAll = false;
    this.tempPeek = null; // { viewerId, text }
  }

  makeDeck() {
    const d = [];
    let uid = 1;
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) {
        const c = { uid: `kab-${uid++}`, suit: s.id, suitEmoji: s.emoji, isBlack: s.isBlack, color: s.color, rank: r, label: `${RLABEL[r] || r}${s.emoji}` };
        c.pts = kaboomPoints(c);
        c.power = cardPower(c);
        d.push(c);
      }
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

    this.deck = this.makeDeck();
    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      const cards = this.deck.splice(0, 4);
      this.players.push({ ...h, seatIndex: i, isAI: false, cards, knownSlots: [2, 3] }); // Peek bottom 2 cards at start!
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      const cards = this.deck.splice(0, 4);
      this.players.push({
        id: `kab-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        cards,
        knownSlots: [2, 3]
      });
    }

    this.discard = [this.deck.pop()];
    this.drawnCard = null;
    this.pendingPower = null;
    this.kaboomCallerSeat = null;
    this.finalTurnsLeft = 0;
    this.revealedAll = false;
    this.tempPeek = null;
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.phase = 'draw';
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`💥 ¡Comienza El Kaboom! Memoriza tus 2 cartas inferiores (Rey Negro=0, A=1). ¡Llama ¡KABOOM! cuando tengas la suma más baja!`, '#ec4899');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  draw(playerId, fromDiscard = false) {
    if (this.phase !== 'draw') return { ok: false, error: 'Resuelve tu carta actual primero.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    if (fromDiscard && this.discard.length > 0) {
      this.drawnCard = this.discard.pop();
    } else {
      if (this.deck.length === 0) {
        const top = this.discard.pop();
        this.deck = shuffle(this.discard);
        this.discard = top ? [top] : [];
      }
      this.drawnCard = this.deck.pop();
    }
    this.tempPeek = null;
    this.phase = 'decide';
    this.lastActivity = Date.now();
    return { ok: true };
  }

  swapWithSlot(playerId, slotIndex) {
    if (this.phase !== 'decide' || !this.drawnCard) return { ok: false, error: 'Primero roba una carta.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    const slot = Number(slotIndex);
    if (!Number.isInteger(slot) || slot < 0 || slot >= p.cards.length) return { ok: false, error: 'Ranura inválida.' };

    const old = p.cards[slot];
    p.cards[slot] = this.drawnCard;
    if (!p.knownSlots.includes(slot)) p.knownSlots.push(slot);
    this.discard.push(old);
    this.drawnCard = null;
    this.pushLog(`🔄 ${p.name} cambia su carta #${slot + 1} (descarta ${old.label}).`, p.color);
    this.finishTurn();
    return { ok: true };
  }

  discardDrawn(playerId) {
    if (this.phase !== 'decide' || !this.drawnCard) return { ok: false, error: 'Primero roba una carta.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const card = this.drawnCard;
    this.drawnCard = null;
    this.discard.push(card);

    if (card.power) {
      this.pendingPower = { type: card.power, ownerSeat: p.seatIndex, cardLabel: card.label };
      this.phase = 'power';
      this.pushLog(`⚡ ${p.name} descarta ${card.label} y activa poder especial!`, '#facc15');
    } else {
      this.pushLog(`🗑️ ${p.name} descarta ${card.label}.`, '#94a3b8');
      this.finishTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  usePower(playerId, { mySlot = 0, targetSeat = null, targetSlot = 0, skip = false } = {}) {
    if (this.phase !== 'power' || !this.pendingPower) return { ok: false, error: 'No hay poder activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const type = this.pendingPower.type;
    this.pendingPower = null;

    if (!skip) {
      if (type === 'peek_own') {
        const s = Math.max(0, Math.min(3, Number(mySlot) || 0));
        if (!p.knownSlots.includes(s)) p.knownSlots.push(s);
        this.tempPeek = { viewerId: p.id, text: `👁️ Tu carta #${s + 1} es ${p.cards[s].label} (${p.cards[s].pts} pts)` };
        this.pushLog(`👁️ ${p.name} espía su propia carta #${s + 1}.`, '#38bdf8');
      } else if (type === 'peek_rival') {
        const rival = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.id !== p.id) || this.players.find((pl) => pl.id !== p.id);
        const s = Math.max(0, Math.min(3, Number(targetSlot) || 0));
        if (rival) {
          this.tempPeek = { viewerId: p.id, text: `🔎 Carta #${s + 1} de ${rival.name}: ${rival.cards[s].label} (${rival.cards[s].pts} pts)` };
          this.pushLog(`🔎 ${p.name} espía la carta #${s + 1} de ${rival.name}.`, '#a855f7');
        }
      } else if (type === 'blind_swap' || type === 'peek_and_swap') {
        const rival = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.id !== p.id) || this.players.find((pl) => pl.id !== p.id);
        const ms = Math.max(0, Math.min(3, Number(mySlot) || 0));
        const ts = Math.max(0, Math.min(3, Number(targetSlot) || 0));
        if (rival) {
          const tmp = p.cards[ms];
          p.cards[ms] = rival.cards[ts];
          rival.cards[ts] = tmp;
          p.knownSlots = p.knownSlots.filter((x) => x !== ms);
          rival.knownSlots = rival.knownSlots.filter((x) => x !== ts);
          this.pushLog(`🔀 ${p.name} intercambia su carta #${ms + 1} con la #${ts + 1} de ${rival.name}!`, '#f97316');
        }
      }
    }

    this.finishTurn();
    return { ok: true };
  }

  callKaboom(playerId) {
    if (this.phase !== 'draw') return { ok: false, error: 'Llama ¡KABOOM! al inicio de tu turno.' };
    if (this.kaboomCallerSeat !== null) return { ok: false, error: 'Ya se cantó ¡KABOOM!.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    this.kaboomCallerSeat = p.seatIndex;
    this.finalTurnsLeft = this.players.length - 1;
    this.pushLog(`💥 ¡${p.name} GRITA ¡KABOOM!! Cada rival tiene 1 último turno antes de destapar todas las cartas.`, '#ec4899');
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  finishTurn() {
    if (this.kaboomCallerSeat !== null) {
      this.finalTurnsLeft -= 1;
      if (this.finalTurnsLeft <= 0) {
        this.resolveKaboom();
        return;
      }
    }
    this.phase = 'draw';
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.lastActivity = Date.now();
  }

  resolveKaboom() {
    this.revealedAll = true;
    const totals = this.players.map((p) => ({
      seat: p.seatIndex,
      name: p.name,
      raw: p.cards.reduce((s, c) => s + c.pts, 0)
    }));
    const minRaw = Math.min(...totals.map((t) => t.raw));
    totals.forEach((t) => {
      t.final = t.seat === this.kaboomCallerSeat && t.raw > minRaw ? t.raw + 10 : t.raw;
    });
    totals.sort((a, b) => a.final - b.final);
    totals.forEach((t) => {
      this.players[t.seat].finalScore = t.final;
    });
    const w = totals[0];
    const caller = this.players[this.kaboomCallerSeat];
    const callerNote = caller && totals.find((t) => t.seat === caller.seatIndex).raw > minRaw ? ` (${caller.name} falló el Kaboom: +10 penalización)` : '';
    this.finishGame(w.seat, `💥 ¡KABOOM DESTAPADO! Gana ${w.name} con solo ${w.final} puntos${callerNote}!`);
  }

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;

    if (this.phase === 'draw') {
      const estSum = p.cards.reduce((s, c, idx) => s + (p.knownSlots.includes(idx) ? c.pts : 5), 0);
      if (this.kaboomCallerSeat === null && this.turnNumber >= this.players.length * 2 && estSum <= 11) {
        this.callKaboom(p.id);
        return true;
      }
      const top = this.discard[this.discard.length - 1];
      this.draw(p.id, Boolean(top && top.pts <= 3));
      return true;
    }
    if (this.phase === 'decide' && this.drawnCard) {
      let worstSlot = -1;
      let worstPts = this.drawnCard.pts;
      p.cards.forEach((c, idx) => {
        const val = p.knownSlots.includes(idx) ? c.pts : 6;
        if (val > worstPts) {
          worstPts = val;
          worstSlot = idx;
        }
      });
      if (worstSlot !== -1) this.swapWithSlot(p.id, worstSlot);
      else this.discardDrawn(p.id);
      return true;
    }
    if (this.phase === 'power' && this.pendingPower) {
      const unknownSlot = [0, 1, 2, 3].find((s) => !p.knownSlots.includes(s)) ?? 0;
      const rival = this.players.find((pl) => pl.id !== p.id);
      this.usePower(p.id, { mySlot: unknownSlot, targetSeat: rival?.seatIndex, targetSlot: 0 });
      return true;
    }
    return false;
  }

  getStateForPlayer(viewerId) {
    return {
      gameType: 'kaboom',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      deckCount: this.deck.length,
      topDiscard: this.discard[this.discard.length - 1] || null,
      drawnCard: this.currentPlayer()?.id === viewerId ? this.drawnCard : null,
      pendingPower: this.pendingPower,
      kaboomCallerSeat: this.kaboomCallerSeat,
      revealedAll: this.revealedAll,
      tempPeek: this.tempPeek?.viewerId === viewerId ? this.tempPeek.text : null,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        finalScore: p.finalScore ?? null,
        cards: (p.cards || []).map((c, idx) => {
          const visible = this.revealedAll || (p.id === viewerId && (p.knownSlots || []).includes(idx));
          return visible ? { ...c, hidden: false } : { uid: c.uid, hidden: true, label: '🂠', pts: null };
        })
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
