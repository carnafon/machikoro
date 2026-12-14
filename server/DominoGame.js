import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';

const AI_NAMES = ['Doble6 (IA)', 'BlancaBot (IA)', 'CierreIA (IA)'];
const TARGET_SCORE = 50;

export class DominoGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('domino', roomId, isPublic, 4);
    this.boneyard = [];
    this.chain = []; // [{ a, b, uid }] oriented left->right
    this.leftEnd = null;
    this.rightEnd = null;
    this.consecutivePasses = 0;
    this.roundNumber = 1;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(2, Math.min(4, Math.max(humans.length, totalSeats || 4))) : Math.max(2, Math.min(4, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, score: 0, hand: [] });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `dom-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        score: 0,
        hand: []
      });
    }

    this.roundNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.dealRound();
    this.pushLog(`🁣 ¡Comienza El Dominó (${targetCount} jugadores, objetivo ${TARGET_SCORE} puntos)! Sale ${this.players[this.turnIndex].name}.`, '#38bdf8');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  dealRound() {
    const tiles = [];
    let uid = 1;
    for (let a = 0; a <= 6; a++) {
      for (let b = a; b <= 6; b++) {
        tiles.push({ uid: `d-${uid++}`, a, b });
      }
    }
    const deck = shuffle(tiles);
    for (const p of this.players) p.hand = deck.splice(0, 7);
    this.boneyard = deck;
    this.chain = [];
    this.leftEnd = null;
    this.rightEnd = null;
    this.consecutivePasses = 0;
    this.phase = 'playing';

    // Highest double starts!
    let starter = 0;
    let bestDouble = -1;
    this.players.forEach((p, idx) => {
      for (const t of p.hand) {
        if (t.a === t.b && t.a > bestDouble) {
          bestDouble = t.a;
          starter = idx;
        }
      }
    });
    this.turnIndex = starter;
    this.turnNumber += 1;
  }

  canPlayTile(tile) {
    if (this.chain.length === 0) return { left: true, right: true };
    return {
      left: tile.a === this.leftEnd || tile.b === this.leftEnd,
      right: tile.a === this.rightEnd || tile.b === this.rightEnd
    };
  }

  playTile(playerId, tileUid, side = 'right') {
    if (this.phase !== 'playing') return { ok: false, error: 'La partida no está activa.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const idx = p.hand.findIndex((t) => t.uid === tileUid);
    if (idx === -1) return { ok: false, error: 'Ficha no encontrada.' };
    const tile = p.hand[idx];
    const fit = this.canPlayTile(tile);

    if (this.chain.length === 0) {
      p.hand.splice(idx, 1);
      this.chain.push({ ...tile });
      this.leftEnd = tile.a;
      this.rightEnd = tile.b;
    } else if (side === 'left' && fit.left) {
      p.hand.splice(idx, 1);
      const oriented = tile.b === this.leftEnd ? { ...tile } : { uid: tile.uid, a: tile.b, b: tile.a };
      this.chain.unshift(oriented);
      this.leftEnd = oriented.a;
    } else if (fit.right) {
      p.hand.splice(idx, 1);
      const oriented = tile.a === this.rightEnd ? { ...tile } : { uid: tile.uid, a: tile.b, b: tile.a };
      this.chain.push(oriented);
      this.rightEnd = oriented.b;
    } else if (fit.left) {
      p.hand.splice(idx, 1);
      const oriented = tile.b === this.leftEnd ? { ...tile } : { uid: tile.uid, a: tile.b, b: tile.a };
      this.chain.unshift(oriented);
      this.leftEnd = oriented.a;
    } else {
      return { ok: false, error: `Esa ficha [${tile.a}|${tile.b}] no encaja con ${this.leftEnd} ni ${this.rightEnd}.` };
    }

    this.consecutivePasses = 0;
    this.pushLog(`🁣 ${p.name} coloca [${tile.a}|${tile.b}] (extremos: ${this.leftEnd} — ${this.rightEnd}).`, p.color);

    if (p.hand.length === 0) {
      this.scoreRound(p.seatIndex, false);
      return { ok: true };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawOrPass(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No está activo.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    if (p.hand.some((t) => { const f = this.canPlayTile(t); return f.left || f.right; })) {
      return { ok: false, error: 'Tienes fichas jugables en tu mano.' };
    }

    if (this.boneyard.length > 0) {
      const drawn = this.boneyard.pop();
      p.hand.push(drawn);
      this.pushLog(`📥 ${p.name} roba 1 ficha del pozo (quedan ${this.boneyard.length}).`, '#94a3b8');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.consecutivePasses += 1;
    this.pushLog(`⏭️ ${p.name} pasa turno (sin fichas jugables).`, '#94a3b8');
    if (this.consecutivePasses >= this.players.length) {
      // Blocked / Cierre! Lowest pip sum wins!
      const sums = this.players.map((pl) => ({ seat: pl.seatIndex, pips: pl.hand.reduce((s, t) => s + t.a + t.b, 0) }));
      sums.sort((a, b) => a.pips - b.pips);
      this.scoreRound(sums[0].seat, true);
      return { ok: true };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  scoreRound(winnerSeat, blocked) {
    const winner = this.players[winnerSeat];
    const gained = this.players.reduce((sum, pl) => {
      if (pl.seatIndex === winnerSeat) return sum;
      return sum + pl.hand.reduce((s, t) => s + t.a + t.b, 0);
    }, 0);
    winner.score += gained;
    this.pushLog(`🏁 ${blocked ? '¡CIERRE!' : '¡DOMINÓ!'} ${winner.name} gana la ronda ${this.roundNumber} y suma +${gained} pts (Total: ${winner.score}/${TARGET_SCORE}).`, '#4ade80');

    if (winner.score >= TARGET_SCORE) {
      this.finishGame(winner.seatIndex, `🏆 ¡${winner.name} alcanza ${winner.score} puntos y gana El Dominó!`);
      return;
    }
    this.roundNumber += 1;
    this.dealRound();
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;
    const playable = p.hand
      .map((t) => ({ t, fit: this.canPlayTile(t) }))
      .filter((x) => x.fit.left || x.fit.right)
      .sort((a, b) => b.t.a + b.t.b - (a.t.a + a.t.b));
    if (playable.length > 0) {
      const pick = playable[0];
      this.playTile(p.id, pick.t.uid, pick.fit.right ? 'right' : 'left');
      return true;
    }
    this.drawOrPass(p.id);
    return true;
  }

  getStateForPlayer(viewerId) {
    return {
      gameType: 'domino',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      roundNumber: this.roundNumber,
      targetScore: TARGET_SCORE,
      boneyardCount: this.boneyard.length,
      leftEnd: this.leftEnd,
      rightEnd: this.rightEnd,
      chain: this.chain,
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
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
