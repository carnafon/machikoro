import { BaseTableGame } from './BaseTableGame.js';
import { PARCHIS_COLORS, PARCHIS_SAFE_SQUARES } from '../shared/classicGamesData.js';

const AI_NAMES = ['FichaBot (IA)', 'DadoIA (IA)', 'SeguroBot (IA)'];

export class ParchisGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('parchis', roomId, isPublic, 4);
    this.lastDie = null;
    this.bonusSteps = 0; // +20 on capture, +10 on reaching Meta!
    this.sixStreak = 0;
    this.lastMovedPawn = null;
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

    const colorSlots = targetCount === 2 ? [0, 2] : [0, 1, 2, 3];
    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      const col = PARCHIS_COLORS[colorSlots[i]];
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        color: col.hex,
        parchisColor: col,
        // progress: -1 = Casa, 0..63 = circuit steps from startSq, 64..70 = pasillo, 71 = META!
        pawns: [0, -1, -1, -1] // Start with 1 pawn on Salida (official fast Spanish start!)
      });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      const col = PARCHIS_COLORS[colorSlots[i]];
      this.players.push({
        id: `par-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: col.hex,
        parchisColor: col,
        isAI: true,
        connected: true,
        disconnectedAt: null,
        pawns: [0, -1, -1, -1]
      });
    }

    this.turnIndex = 0;
    this.turnNumber = 1;
    this.lastDie = null;
    this.bonusSteps = 0;
    this.sixStreak = 0;
    this.lastMovedPawn = null;
    this.phase = 'roll';
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🎲 ¡Comienza El Parchís (${targetCount} jugadores)! Saca con 5, come para contar 20 y mete tus 4 fichas en Meta.`, '#eab308');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  boardSquareFor(player, progress) {
    if (progress < 0 || progress > 63) return null;
    return ((player.parchisColor.startSq - 1 + progress) % 68) + 1;
  }

  pawnsOnSquare(sq) {
    const list = [];
    for (const pl of this.players) {
      pl.pawns.forEach((prog, pi) => {
        if (this.boardSquareFor(pl, prog) === sq) list.push({ seat: pl.seatIndex, pawnIdx: pi, player: pl });
      });
    }
    return list;
  }

  isBlocked(sq) {
    const occ = this.pawnsOnSquare(sq);
    return occ.length >= 2;
  }

  getLegalMoves(player, steps) {
    const legal = [];
    const pawns = player.pawns;
    // Check if exit with 5 is possible
    if (steps === 5 && this.bonusSteps === 0) {
      const homeIdx = pawns.findIndex((pr) => pr === -1);
      if (homeIdx !== -1 && !this.isBlocked(player.parchisColor.startSq)) {
        legal.push({ pawnIdx: homeIdx, type: 'exit', nextProg: 0 });
      }
    }
    pawns.forEach((prog, pi) => {
      if (prog < 0 || prog >= 71) return;
      const target = prog + steps;
      if (target > 71) return; // exact roll required for Meta (71)
      // Check barriers along path on main circuit
      let blocked = false;
      for (let s = prog + 1; s <= Math.min(target, 63); s++) {
        const sq = this.boardSquareFor(player, s);
        if (sq && this.isBlocked(sq)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        legal.push({ pawnIdx: pi, type: target === 71 ? 'goal' : 'move', nextProg: target });
      }
    });
    return legal;
  }

  rollDie(playerId) {
    if (this.phase !== 'roll') return { ok: false, error: 'Ahora debes mover una ficha.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const die = Math.floor(Math.random() * 6) + 1;
    this.lastDie = die;
    this.bonusSteps = 0;

    if (die === 6) {
      this.sixStreak += 1;
      if (this.sixStreak >= 3) {
        if (this.lastMovedPawn !== null && p.pawns[this.lastMovedPawn] >= 0 && p.pawns[this.lastMovedPawn] <= 63) {
          p.pawns[this.lastMovedPawn] = -1;
          this.pushLog(`😱 ¡Tres 6 seguidos! La última ficha de ${p.name} vuelve a Casa.`, '#ef4444');
        } else {
          this.pushLog(`😱 ¡Tres 6 seguidos! ${p.name} pierde el turno.`, '#ef4444');
        }
        this.endTurn();
        return { ok: true };
      }
    } else {
      this.sixStreak = 0;
    }

    const effectiveSteps = die === 6 && p.pawns.every((pr) => pr >= 0) ? 7 : die;
    const moves = this.getLegalMoves(p, effectiveSteps);
    if (moves.length === 0) {
      this.pushLog(`🎲 ${p.name} saca ${die} pero no tiene movimientos legales.`, '#94a3b8');
      if (die === 6) {
        this.pushLog(`🔁 ${p.name} vuelve a tirar por sacar 6.`, p.color);
        this.phase = 'roll';
      } else {
        this.endTurn();
      }
    } else {
      this.phase = 'move';
      this.pushLog(`🎲 ${p.name} saca un ${die}${effectiveSteps === 7 ? ' (vale 7 con todas fuera)' : ''}!`, p.color);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  movePawn(playerId, pawnIdx) {
    if (this.phase !== 'move') return { ok: false, error: 'Primero tira el dado.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const steps = this.bonusSteps > 0 ? this.bonusSteps : this.lastDie === 6 && p.pawns.every((pr) => pr >= 0) ? 7 : this.lastDie;
    const moves = this.getLegalMoves(p, steps);
    const chosen = moves.find((m) => m.pawnIdx === Number(pawnIdx));
    if (!chosen) return { ok: false, error: 'Esa ficha no puede moverse ahí.' };

    p.pawns[chosen.pawnIdx] = chosen.nextProg;
    this.lastMovedPawn = chosen.pawnIdx;
    this.bonusSteps = 0;

    if (chosen.type === 'exit') {
      this.pushLog(`🚪 ${p.name} saca ficha #${chosen.pawnIdx + 1} de Casa a la casilla ${p.parchisColor.startSq}!`, p.color);
    } else if (chosen.type === 'goal') {
      this.pushLog(`🏁 ¡${p.name} mete la ficha #${chosen.pawnIdx + 1} en META! (+10 casillas de premio)`, '#4ade80');
      if (p.pawns.every((pr) => pr === 71)) {
        this.finishGame(p.seatIndex, `🏆 ¡${p.name} (${p.parchisColor.name}) metió sus 4 fichas en Meta y gana El Parchís!`);
        return { ok: true };
      }
      if (this.getLegalMoves(p, 10).length > 0) {
        this.bonusSteps = 10;
        this.phase = 'move';
        this.lastActivity = Date.now();
        return { ok: true };
      }
    } else {
      const sq = this.boardSquareFor(p, chosen.nextProg);
      if (sq && !PARCHIS_SAFE_SQUARES.has(sq)) {
        const enemy = this.pawnsOnSquare(sq).find((o) => o.seat !== p.seatIndex);
        if (enemy) {
          enemy.player.pawns[enemy.pawnIdx] = -1;
          this.pushLog(`💥 ¡${p.name} COME la ficha de ${enemy.player.name} en la casilla ${sq} y cuenta 20!`, '#f97316');
          if (this.getLegalMoves(p, 20).length > 0) {
            this.bonusSteps = 20;
            this.phase = 'move';
            this.lastActivity = Date.now();
            return { ok: true };
          }
        }
      }
    }

    if (this.lastDie === 6) {
      this.pushLog(`🔁 ${p.name} repite tirada por sacar 6.`, p.color);
      this.phase = 'roll';
    } else {
      this.endTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurn() {
    this.sixStreak = 0;
    this.bonusSteps = 0;
    this.lastMovedPawn = null;
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.phase = 'roll';
  }

  stepAI() {
    if (this.phase !== 'roll' && this.phase !== 'move') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;
    if (this.phase === 'roll') {
      this.rollDie(p.id);
      return true;
    }
    const steps = this.bonusSteps > 0 ? this.bonusSteps : this.lastDie === 6 && p.pawns.every((pr) => pr >= 0) ? 7 : this.lastDie;
    const moves = this.getLegalMoves(p, steps);
    if (!moves.length) {
      this.endTurn();
      return true;
    }
    // Prefer goal > exit > capture > furthest pawn
    const best =
      moves.find((m) => m.type === 'goal') ||
      moves.find((m) => m.type === 'exit') ||
      moves.sort((a, b) => b.nextProg - a.nextProg)[0];
    this.movePawn(p.id, best.pawnIdx);
    return true;
  }

  getStateForPlayer(_viewerId) {
    const active = this.currentPlayer();
    const steps = this.bonusSteps > 0 ? this.bonusSteps : this.lastDie === 6 && active?.pawns?.every((pr) => pr >= 0) ? 7 : this.lastDie;
    const legalMoves = this.phase === 'move' && active ? this.getLegalMoves(active, steps || 0) : [];
    return {
      gameType: 'parchis',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      lastDie: this.lastDie,
      bonusSteps: this.bonusSteps,
      legalMoves,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        colorId: p.parchisColor?.id || 'yellow',
        colorName: p.parchisColor?.name || '',
        startSq: p.parchisColor?.startSq || 5,
        entrySq: p.parchisColor?.entrySq || 68,
        isAI: p.isAI,
        connected: p.connected,
        pawns: p.pawns || [-1, -1, -1, -1],
        inGoal: (p.pawns || []).filter((x) => x === 71).length
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
