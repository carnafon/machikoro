import { BaseTableGame, DEFAULT_SEAT_COLORS } from './BaseTableGame.js';
import { OCA_GEESE, OCA_SPECIALS } from '../shared/classicGamesData.js';

const AI_NAMES = ['PatoBot (IA)', 'PlumaIA (IA)', 'PuenteBot (IA)', 'JardínIA (IA)', 'GansoBot (IA)'];

export class OcaGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('oca', roomId, isPublic, 6);
    this.lastDie = null;
    this.lastEventText = '';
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
      this.players.push({ ...h, seatIndex: i, isAI: false, square: 1, skipTurns: 0 });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `oca-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        square: 1,
        skipTurns: 0
      });
    }

    this.turnIndex = 0;
    this.turnNumber = 1;
    this.lastDie = null;
    this.lastEventText = '';
    this.phase = 'playing';
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🦆 ¡Comienza El Juego de la Oca (${targetCount} jugadores)! Llega exacto a la casilla 63.`, '#facc15');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  roll(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'La partida no está activa.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    if (p.skipTurns > 0) {
      p.skipTurns -= 1;
      this.lastEventText = `⏳ ${p.name} cumple penalización (le quedan ${p.skipTurns} turnos).`;
      this.pushLog(this.lastEventText, '#94a3b8');
      this.advanceTurn();
      return { ok: true };
    }

    const die = Math.floor(Math.random() * 6) + 1;
    this.lastDie = die;
    let nextSq = p.square + die;
    if (nextSq > 63) {
      nextSq = 63 - (nextSq - 63); // Bounce back from 63!
    }
    p.square = nextSq;
    let extraTurn = false;
    let msg = `🎲 ${p.name} saca ${die} y cae en la casilla ${nextSq}.`;

    // Check Geese!
    const gooseIdx = OCA_GEESE.indexOf(nextSq);
    if (gooseIdx !== -1) {
      const targetGoose = gooseIdx + 1 < OCA_GEESE.length ? OCA_GEESE[gooseIdx + 1] : 63;
      p.square = targetGoose;
      extraTurn = targetGoose < 63;
      msg = `🦆 ¡De oca a oca y tiro porque me toca! ${p.name} salta de ${nextSq} → ${targetGoose}!`;
    } else if (OCA_SPECIALS[nextSq]) {
      const sp = OCA_SPECIALS[nextSq];
      if (sp.type === 'bridge') {
        p.square = sp.target;
        extraTurn = true;
        msg = `🌉 ¡De puente a puente! ${p.name} salta a la casilla ${sp.target} y vuelve a tirar.`;
      } else if (sp.type === 'dice') {
        p.square = sp.target;
        extraTurn = true;
        msg = `🎲 ¡De dado a dado! ${p.name} vuela a la casilla ${sp.target} y vuelve a tirar.`;
      } else if (sp.type === 'inn' || sp.type === 'well' || sp.type === 'prison') {
        // Rescue anyone currently stuck in the well!
        if (sp.type === 'well') {
          this.players.forEach((other) => {
            if (other.id !== p.id && other.square === 31 && other.skipTurns > 0) other.skipTurns = 0;
          });
        }
        p.skipTurns = sp.skip;
        msg = `${sp.label}: ${p.name} pierde ${sp.skip} turno(s).`;
      } else if (sp.type === 'maze') {
        p.square = sp.target;
        msg = `🌀 ¡Laberinto! ${p.name} se pierde y retrocede a la casilla 30.`;
      } else if (sp.type === 'death') {
        p.square = 1;
        msg = `💀 ¡LA CALAVERA! ${p.name} vuelve a empezar desde la casilla 1!`;
      }
    }

    this.lastEventText = msg;
    this.pushLog(msg, p.color);

    if (p.square === 63) {
      this.finishGame(p.seatIndex, `🏆 ¡${p.name} entra en el Jardín de la Oca (casilla 63) y gana!`);
      return { ok: true };
    }

    if (!extraTurn) this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceTurn() {
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI) return false;
    this.roll(p.id);
    return true;
  }

  getStateForPlayer(_viewerId) {
    return {
      gameType: 'oca',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      lastDie: this.lastDie,
      lastEventText: this.lastEventText,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        square: p.square || 1,
        skipTurns: p.skipTurns || 0
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
