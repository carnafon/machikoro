import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { getSushiHandSize, buildSushiDeck } from '../shared/sushiCards.js';

const AI_NAMES = ['Chef Kenji (IA)', 'Yuki (IA)', 'Haru (IA)', 'Momo (IA)'];

export class SushiGoGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('sushigo', roomId, isPublic, 5);
    this.deck = [];
    this.round = 1;
    this.maxRounds = 3;
    this.picks = new Map(); // seatIndex -> [cardUid] (or 2 uids if chopsticks used)
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(5, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(5, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 comensales.' };

    this.deck = shuffle(buildSushiDeck());
    this.round = 1;
    this.picks.clear();

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        hand: [],
        played: [],
        puddings: 0,
        score: 0
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `sus-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hand: [],
        played: [],
        puddings: 0,
        score: 0
      });
    }

    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';
    this.log = [];
    this.dealRound();
    this.pushLog(`🍣 ¡Comienza SUSHI GO! 3 rondas de draft simultáneo (${targetCount} jugadores).`, '#fb7185');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  dealRound() {
    const handSize = getSushiHandSize(this.players.length);
    for (const p of this.players) {
      p.played = [];
      p.hand = [];
      for (let i = 0; i < handSize; i++) {
        if (this.deck.length === 0) this.deck = shuffle(buildSushiDeck());
        p.hand.push(this.deck.pop());
      }
    }
    this.picks.clear();
    this.phase = 'drafting';
  }

  pickCard(playerId, cardUid, secondCardUid = null) {
    if (this.phase !== 'drafting') return { ok: false, error: 'No estás en fase de selección.' };
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Jugador no encontrado.' };
    if (this.picks.has(player.seatIndex)) return { ok: false, error: 'Ya elegiste tu sushi este turno. Esperando al resto.' };

    const c1 = player.hand.find((c) => c.uid === cardUid);
    if (!c1) return { ok: false, error: 'Carta no encontrada en tu mano.' };

    const chosen = [c1.uid];
    if (secondCardUid && secondCardUid !== cardUid) {
      const hasChopsticks = player.played.some((c) => c.id === 'chopsticks');
      const c2 = player.hand.find((c) => c.uid === secondCardUid);
      if (!hasChopsticks || !c2) return { ok: false, error: 'Necesitas Palillos en mesa para elegir 2 cartas.' };
      chosen.push(c2.uid);
    }

    this.picks.set(player.seatIndex, chosen);

    // Let AI pick simultaneously if all humans have picked!
    const allHumansPicked = this.players.every((p) => p.isAI || this.picks.has(p.seatIndex));
    if (allHumansPicked) {
      for (const p of this.players) {
        if (p.isAI && !this.picks.has(p.seatIndex)) {
          this.pickForAI(p);
        }
      }
      this.resolveDraftStep();
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  pickForAI(bot) {
    if (bot.hand.length === 0) return;
    const scoreCard = (c) => {
      const hasWasabiOpen = this.countOpenWasabi(bot.played) > 0;
      const tempuras = bot.played.filter((x) => x.id === 'tempura').length;
      const sashimis = bot.played.filter((x) => x.id === 'sashimi').length;
      const dumplings = bot.played.filter((x) => x.id === 'dumpling').length;

      if (c.nigiriValue && hasWasabiOpen) return c.nigiriValue * 3.5;
      if (c.id === 'tempura') return tempuras % 2 === 1 ? 6.5 : bot.hand.length >= 3 ? 3.2 : 0.5;
      if (c.id === 'sashimi') return sashimis % 3 === 2 ? 10 : sashimis % 3 === 1 && bot.hand.length >= 3 ? 4.5 : bot.hand.length >= 5 ? 3.0 : 0.4;
      if (c.id === 'dumpling') return Math.min(5, dumplings + 1) * 1.4;
      if (c.id === 'wasabi') return bot.hand.length >= 4 && !hasWasabiOpen ? 4.2 : 0.8;
      if (c.id === 'nigiri_squid') return 3.3;
      if (c.id === 'nigiri_salmon') return 2.3;
      if (c.id === 'maki3') return 3.4;
      if (c.id === 'maki2') return 2.4;
      if (c.id === 'pudding') return this.round === 3 ? 3.5 : 2.1;
      if (c.id === 'chopsticks') return bot.hand.length >= 5 ? 2.5 : 0.3;
      return 1.2;
    };

    const sorted = [...bot.hand].sort((a, b) => scoreCard(b) - scoreCard(a));
    this.picks.set(bot.seatIndex, [sorted[0].uid]);
  }

  countOpenWasabi(played) {
    let open = 0;
    for (const c of played) {
      if (c.id === 'wasabi') open++;
      else if (c.nigiriValue && open > 0) open--;
    }
    return open;
  }

  resolveDraftStep() {
    for (const p of this.players) {
      const uids = this.picks.get(p.seatIndex) || [];
      if (uids.length === 2) {
        // Return chopsticks from played back to hand!
        const chIdx = p.played.findIndex((c) => c.id === 'chopsticks');
        if (chIdx >= 0) {
          const ch = p.played.splice(chIdx, 1)[0];
          p.hand.push(ch);
        }
      }
      for (const uid of uids) {
        const idx = p.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const card = p.hand.splice(idx, 1)[0];
          if (card.id === 'pudding') p.puddings += 1;
          p.played.push(card);
        }
      }
    }
    this.picks.clear();
    this.emitEvent('sushi_pass', { round: this.round });

    // Check if hands empty -> Score round!
    if (this.players[0].hand.length === 0) {
      this.scoreRound();
      return;
    }

    // Pass remaining hands left (clockwise)!
    const hands = this.players.map((p) => p.hand);
    for (let i = 0; i < this.players.length; i++) {
      this.players[i].hand = hands[(i - 1 + this.players.length) % this.players.length];
    }
  }

  scoreRound() {
    const makiCounts = this.players.map((p) => ({
      seat: p.seatIndex,
      maki: p.played.reduce((s, c) => s + (c.makiCount || 0), 0)
    }));
    const sortedMaki = [...makiCounts].sort((a, b) => b.maki - a.maki);
    const topMaki = sortedMaki[0]?.maki || 0;
    const firstWinners = topMaki > 0 ? sortedMaki.filter((x) => x.maki === topMaki) : [];
    const secondMaki = firstWinners.length === 1 ? sortedMaki.find((x) => x.maki < topMaki && x.maki > 0)?.maki || 0 : 0;
    const secondWinners = secondMaki > 0 ? sortedMaki.filter((x) => x.maki === secondMaki) : [];

    const roundSummary = [];
    for (const p of this.players) {
      let pts = 0;
      const tempuras = p.played.filter((c) => c.id === 'tempura').length;
      pts += Math.floor(tempuras / 2) * 5;

      const sashimis = p.played.filter((c) => c.id === 'sashimi').length;
      pts += Math.floor(sashimis / 3) * 10;

      const dumps = p.played.filter((c) => c.id === 'dumpling').length;
      const dumpTable = [0, 1, 3, 6, 10, 15];
      pts += dumpTable[Math.min(5, dumps)];

      let openWasabi = 0;
      for (const c of p.played) {
        if (c.id === 'wasabi') openWasabi++;
        else if (c.nigiriValue) {
          if (openWasabi > 0) {
            pts += c.nigiriValue * 3;
            openWasabi--;
          } else {
            pts += c.nigiriValue;
          }
        }
      }

      if (firstWinners.some((x) => x.seat === p.seatIndex)) pts += Math.floor(6 / firstWinners.length);
      if (secondWinners.some((x) => x.seat === p.seatIndex)) pts += Math.floor(3 / secondWinners.length);

      p.score += pts;
      roundSummary.push(`${p.name}: +${pts}`);
    }

    this.pushLog(`🍱 Fin Ronda ${this.round}/3 · ${roundSummary.join(' | ')}`, '#facc15');
    this.emitEvent('sushi_round_scored', { round: this.round });

    if (this.round >= this.maxRounds) {
      // Pudding final scoring (+6 most, -6 fewest if >= 3 players)
      const maxPud = Math.max(...this.players.map((p) => p.puddings));
      const minPud = Math.min(...this.players.map((p) => p.puddings));
      const most = this.players.filter((p) => p.puddings === maxPud);
      const least = this.players.filter((p) => p.puddings === minPud);
      for (const p of most) p.score += Math.floor(6 / most.length);
      if (this.players.length >= 3 && maxPud > minPud) {
        for (const p of least) p.score -= Math.floor(6 / least.length);
      }
      this.pushLog(`🍮 Puntuación final de Pudín aplicada (+6 más / -6 menos).`, '#f472b6');

      const ranked = [...this.players].sort((a, b) => b.score - a.score || b.puddings - a.puddings);
      this.finishGame(ranked[0].seatIndex, `🏆 ¡${ranked[0].name} es el Maestro del Sushi con ${ranked[0].score} puntos!`);
      return;
    }

    this.round += 1;
    this.dealRound();
  }

  stepAI() {
    if (this.phase !== 'drafting') return false;
    // If all remaining unpicked players are AI (e.g. all-AI simulation), resolve step
    const unpickedHumans = this.players.some((p) => !p.isAI && !this.picks.has(p.seatIndex));
    if (unpickedHumans) return false;
    for (const p of this.players) {
      if (!this.picks.has(p.seatIndex)) this.pickForAI(p);
    }
    this.resolveDraftStep();
    return true;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    return {
      gameType: 'sushigo',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      round: this.round,
      maxRounds: this.maxRounds,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      myHand: viewer?.hand || [],
      iPicked: viewer ? this.picks.has(viewer.seatIndex) : false,
      myHasChopsticks: Boolean(viewer?.played?.some((c) => c.id === 'chopsticks')),
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        score: p.score || 0,
        puddings: p.puddings || 0,
        picked: this.picks.has(p.seatIndex),
        handCount: p.hand?.length || 0,
        played: p.played || []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
