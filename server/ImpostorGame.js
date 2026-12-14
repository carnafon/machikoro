import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { IMPOSTOR_WORDS } from '../shared/classicGamesData.js';

const AI_NAMES = ['SospechoBot (IA)', 'CoartadaIA (IA)', 'Infiltrado (IA)', 'TestigoBot (IA)', 'FarolIA (IA)', 'SombraBot (IA)', 'LupaIA (IA)'];
const VAGUE_IMPOSTOR_CLUES = ['interesante', 'muy conocido', 'cotidiano', 'especial', 'curioso', 'clásico', 'popular', 'frecuente'];

export class ImpostorGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('impostor', roomId, isPublic, 8);
    this.secretEntry = null;
    this.impostorSeat = 0;
    this.clues = []; // { seatIndex, name, text }
    this.votes = {}; // voterSeat -> suspectSeat
    this.guessChoices = [];
    this.accusedSeat = null;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 5) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(3, Math.min(8, Math.max(humans.length, totalSeats || 5))) : Math.max(3, Math.min(8, humans.length));
    if (targetCount < 3) return { ok: false, error: 'El Impostor necesita al menos 3 jugadores.' };

    this.players = [];
    humans.slice(0, targetCount).forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, score: h.score || 0 });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const i = this.players.length;
      this.players.push({
        id: `imp-ai-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex: i,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        score: 0
      });
    }

    const pool = shuffle(IMPOSTOR_WORDS);
    this.secretEntry = pool[0];
    const sameCat = pool.filter((e) => e.category === this.secretEntry.category && e.word !== this.secretEntry.word);
    this.guessChoices = shuffle([this.secretEntry.word, ...sameCat.slice(0, 3).map((e) => e.word)]);
    this.impostorSeat = Math.floor(Math.random() * this.players.length);
    this.clues = [];
    this.votes = {};
    this.accusedSeat = null;
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.phase = 'clues';
    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🎭 ¡Comienza El Impostor! Categoría: "${this.secretEntry.category}". Uno de vosotros NO conoce la palabra secreta...`, '#f43f5e');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  giveClue(playerId, text) {
    if (this.phase !== 'clues') return { ok: false, error: 'No es fase de pistas.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId) return { ok: false, error: 'Espera tu turno para dar pista.' };
    const clean = String(text || '').trim().slice(0, 32);
    if (!clean) return { ok: false, error: 'Escribe una pista breve.' };

    this.clues.push({ seatIndex: p.seatIndex, name: p.name, color: p.color, text: clean });
    this.pushLog(`💬 ${p.name} dice: "${clean}"`, p.color);

    if (this.clues.length >= this.players.length) {
      this.phase = 'vote';
      this.votes = {};
      this.pushLog(`🗳️ ¡Todas las pistas dadas! Votad quién es EL IMPOSTOR.`, '#eab308');
    } else {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.turnNumber += 1;
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  castVote(playerId, suspectSeat) {
    if (this.phase !== 'vote') return { ok: false, error: 'No es fase de votación.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return { ok: false, error: 'Jugador no encontrado.' };
    const target = Number(suspectSeat);
    if (!Number.isInteger(target) || target < 0 || target >= this.players.length || target === p.seatIndex) {
      return { ok: false, error: 'Vota a otro jugador.' };
    }
    if (this.votes[p.seatIndex] !== undefined) return { ok: false, error: 'Ya has votado.' };

    this.votes[p.seatIndex] = target;
    this.pushLog(`🗳️ ${p.name} sospecha de ${this.players[target].name}.`, '#94a3b8');

    if (Object.keys(this.votes).length >= this.players.length) {
      this.resolveVote();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveVote() {
    const tally = {};
    for (const seat of Object.values(this.votes)) tally[seat] = (tally[seat] || 0) + 1;
    const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    this.accusedSeat = Number(sorted[0][0]);
    const accused = this.players[this.accusedSeat];
    const impostor = this.players[this.impostorSeat];

    if (this.accusedSeat === this.impostorSeat) {
      this.phase = 'impostor_guess';
      this.turnIndex = this.impostorSeat;
      this.pushLog(`🚨 ¡Atrapado! La mayoría votó a ${impostor.name}, que ERA EL IMPOSTOR. ¡Última oportunidad: si adivina la palabra secreta, roba la victoria!`, '#f97316');
    } else {
      this.players[this.impostorSeat].score += 3;
      this.finishGame(this.impostorSeat, `🎭 ¡EL IMPOSTOR GANA! Acusasteis a ${accused.name}, pero el Impostor era ${impostor.name}. Palabra: "${this.secretEntry.word}".`);
    }
  }

  impostorGuess(playerId, guessedWord) {
    if (this.phase !== 'impostor_guess') return { ok: false, error: 'No es momento de adivinar.' };
    const imp = this.players[this.impostorSeat];
    if (!imp || imp.id !== playerId) return { ok: false, error: 'Solo el Impostor puede adivinar.' };

    if (guessedWord === this.secretEntry.word) {
      imp.score += 3;
      this.finishGame(this.impostorSeat, `🤯 ¡REMONTADA DEL IMPOSTOR! ${imp.name} adivinó la palabra secreta ("${this.secretEntry.word}") y gana!`);
    } else {
      const crew = this.players.filter((p) => p.seatIndex !== this.impostorSeat);
      crew.forEach((c) => { c.score += 2; });
      this.winnerSeats = crew.map((c) => c.seatIndex);
      this.finishGame(crew[0].seatIndex, `🏆 ¡GANAN LOS INOCENTES! ${imp.name} era el Impostor y falló al decir "${guessedWord}" (era "${this.secretEntry.word}").`);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  stepAI() {
    if (this.phase === 'clues') {
      const p = this.currentPlayer();
      if (!p || !p.isAI) return false;
      const used = new Set(this.clues.map((c) => c.text.toLowerCase()));
      let word;
      if (p.seatIndex === this.impostorSeat) {
        const pool = VAGUE_IMPOSTOR_CLUES.filter((w) => !used.has(w));
        word = pool[Math.floor(Math.random() * pool.length)] || 'curioso';
      } else {
        const pool = this.secretEntry.clues.filter((w) => !used.has(w.toLowerCase()));
        word = pool[Math.floor(Math.random() * pool.length)] || this.secretEntry.category;
      }
      this.giveClue(p.id, word);
      return true;
    }
    if (this.phase === 'vote') {
      const pending = this.players.find((p) => p.isAI && this.votes[p.seatIndex] === undefined);
      if (!pending) return false;
      const suspects = this.players.filter((p) => p.seatIndex !== pending.seatIndex);
      // AI innocents notice vague impostor clues ~55% of the time!
      const vagueClue = this.clues.find((c) => c.seatIndex !== pending.seatIndex && VAGUE_IMPOSTOR_CLUES.includes(c.text.toLowerCase()));
      const pick = vagueClue && Math.random() < 0.55 ? vagueClue.seatIndex : suspects[Math.floor(Math.random() * suspects.length)].seatIndex;
      this.castVote(pending.id, pick);
      return true;
    }
    if (this.phase === 'impostor_guess') {
      const imp = this.players[this.impostorSeat];
      if (!imp || !imp.isAI) return false;
      const pick = this.guessChoices[Math.floor(Math.random() * this.guessChoices.length)];
      this.impostorGuess(imp.id, pick);
      return true;
    }
    return false;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.players.find((p) => p.id === viewerId);
    const isImpostor = Boolean(viewer && viewer.seatIndex === this.impostorSeat);
    const revealAll = this.phase === 'finished';
    return {
      gameType: 'impostor',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      category: this.secretEntry?.category || '',
      yourRole: viewer ? (isImpostor ? 'impostor' : 'crew') : null,
      secretWord: revealAll || !isImpostor ? this.secretEntry?.word || '' : null,
      impostorSeat: revealAll || this.phase === 'impostor_guess' ? this.impostorSeat : null,
      clues: this.clues,
      votedSeats: Object.keys(this.votes).map(Number),
      guessChoices: this.phase === 'impostor_guess' ? this.guessChoices : [],
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        score: p.score || 0
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
