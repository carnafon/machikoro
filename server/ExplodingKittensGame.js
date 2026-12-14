import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { EK_CARDS } from '../shared/classicGamesData.js';

const AI_NAMES = ['MichiBot (IA)', 'BoomIA (IA)', 'TacoBot (IA)', 'NekoIA (IA)'];

export class ExplodingKittensGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('explodingkittens', roomId, isPublic, 5);
    this.deck = [];
    this.discard = [];
    this.turnsRemaining = 1;
    this.pendingDefuseSeat = null;
    this.peekCards = []; // top 3 cards visible only to viewer who played See the Future
    this.peekViewerId = null;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };
    const targetCount = fillWithBots ? Math.max(2, Math.min(5, Math.max(humans.length, totalSeats || 4))) : Math.max(2, Math.min(5, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 jugadores.' };

    let uid = 1;
    const mk = (id) => ({ uid: `ek-${uid++}`, ...EK_CARDS[id] });

    // Build non-exploding deck
    const pool = [];
    const counts = { attack: 4, skip: 4, favor: 4, shuffle: 4, future: 5, nope: 5, cat_taco: 4, cat_melon: 4, cat_beard: 4, cat_rainbow: 4 };
    for (const [id, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) pool.push(mk(id));
    }
    let shuffled = shuffle(pool);

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({ ...h, seatIndex: i, isAI: false, alive: true, hand: [mk('defuse'), ...shuffled.splice(0, 6)] });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `ek-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        alive: true,
        hand: [mk('defuse'), ...shuffled.splice(0, 6)]
      });
    }

    // Insert extra Defuse + (N-1) Exploding Kittens into draw deck!
    shuffled.push(mk('defuse'), mk('defuse'));
    for (let i = 0; i < targetCount - 1; i++) shuffled.push(mk('explode'));
    this.deck = shuffle(shuffled);
    this.discard = [];
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.turnsRemaining = 1;
    this.pendingDefuseSeat = null;
    this.peekCards = [];
    this.peekViewerId = null;
    this.phase = 'playing';
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`💣 ¡Comienza Exploding Kittens (${targetCount} jugadores, ${targetCount - 1} Gatitos Explosivos en el mazo)!`, '#f97316');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  nextAliveSeat(fromSeat) {
    for (let step = 1; step <= this.players.length; step++) {
      const idx = (fromSeat + step) % this.players.length;
      if (this.players[idx].alive) return idx;
    }
    return fromSeat;
  }

  checkWinner() {
    const alive = this.players.filter((p) => p.alive);
    if (alive.length === 1) {
      this.finishGame(alive[0].seatIndex, `🏆 ¡${alive[0].name} sobrevivió a todos los Gatitos Explosivos y gana!`);
      return true;
    }
    return false;
  }

  playCard(playerId, cardUid, targetSeat = null) {
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes jugar cartas ahora.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId || !p.alive) return { ok: false, error: 'No es tu turno.' };

    const idx = p.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const card = p.hand[idx];
    if (card.id === 'defuse' || card.id === 'explode' || card.id === 'nope') {
      return { ok: false, error: `${card.name} se usa automáticamente cuando hace falta.` };
    }

    // Cat pair combo!
    if (card.isCat) {
      const secondIdx = p.hand.findIndex((c, i) => i !== idx && c.id === card.id);
      if (secondIdx === -1) return { ok: false, error: 'Necesitas 2 cartas de gato iguales para robar a un rival.' };
      const target = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.alive && pl.id !== p.id && pl.hand.length > 0)
        || this.players.find((pl) => pl.alive && pl.id !== p.id && pl.hand.length > 0);
      if (!target) return { ok: false, error: 'No hay rivales con cartas.' };

      const [c1] = p.hand.splice(Math.max(idx, secondIdx), 1);
      const [c2] = p.hand.splice(Math.min(idx, secondIdx), 1);
      this.discard.push(c1, c2);

      // Check if target auto-nopes
      const stolenIdx = Math.floor(Math.random() * target.hand.length);
      const [stolen] = target.hand.splice(stolenIdx, 1);
      p.hand.push(stolen);
      this.pushLog(`🐾 ${p.name} juega pareja de ${card.name} y roba 1 carta al azar a ${target.name}!`, p.color);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    p.hand.splice(idx, 1);
    this.discard.push(card);
    this.peekCards = [];
    this.peekViewerId = null;

    if (card.id === 'skip') {
      this.pushLog(`⏭️ ${p.name} juega Saltar y evita robar carta.`, '#38bdf8');
      this.advanceTurn(false);
    } else if (card.id === 'attack') {
      const nextIdx = this.nextAliveSeat(this.turnIndex);
      const nextP = this.players[nextIdx];
      const nopeIdx = nextP.hand.findIndex((c) => c.id === 'nope');
      if (nopeIdx !== -1 && nextP.isAI) {
        const [nc] = nextP.hand.splice(nopeIdx, 1);
        this.discard.push(nc);
        this.pushLog(`🚫 ¡NOPE! ${nextP.name} anuló el Ataque de ${p.name}!`, '#dc2626');
      } else {
        this.turnIndex = nextIdx;
        this.turnsRemaining = this.turnsRemaining > 1 ? this.turnsRemaining + 2 : 2;
        this.turnNumber += 1;
        this.pushLog(`⚡ ${p.name} lanza ATAQUE! ${nextP.name} debe jugar ${this.turnsRemaining} turnos seguidos.`, '#f97316');
      }
    } else if (card.id === 'shuffle') {
      this.deck = shuffle(this.deck);
      this.pushLog(`🔀 ${p.name} baraja el mazo de robo.`, '#eab308');
    } else if (card.id === 'future') {
      this.peekCards = this.deck.slice(-3).reverse();
      this.peekViewerId = p.id;
      this.pushLog(`🔮 ${p.name} espía las 3 próximas cartas del mazo...`, '#ec4899');
    } else if (card.id === 'favor') {
      const target = this.players.find((pl) => pl.seatIndex === Number(targetSeat) && pl.alive && pl.id !== p.id && pl.hand.length > 0)
        || this.players.find((pl) => pl.alive && pl.id !== p.id && pl.hand.length > 0);
      if (target) {
        const nopeIdx = target.hand.findIndex((c) => c.id === 'nope');
        if (nopeIdx !== -1 && target.isAI) {
          const [nc] = target.hand.splice(nopeIdx, 1);
          this.discard.push(nc);
          this.pushLog(`🚫 ¡NOPE! ${target.name} bloqueó el Favor de ${p.name}.`, '#dc2626');
        } else {
          const giveIdx = target.hand.findIndex((c) => c.id !== 'defuse');
          const [given] = target.hand.splice(giveIdx >= 0 ? giveIdx : 0, 1);
          p.hand.push(given);
          this.pushLog(`🎁 ${target.name} le entrega 1 carta por Favor a ${p.name}.`, '#a855f7');
        }
      }
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawCard(playerId) {
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes robar ahora.' };
    const p = this.currentPlayer();
    if (!p || p.id !== playerId || !p.alive) return { ok: false, error: 'No es tu turno.' };

    this.peekCards = [];
    this.peekViewerId = null;

    if (this.deck.length === 0) {
      this.advanceTurn(false);
      return { ok: true };
    }

    const drawn = this.deck.pop();
    if (drawn.id === 'explode') {
      const defIdx = p.hand.findIndex((c) => c.id === 'defuse');
      if (defIdx !== -1) {
        const [defCard] = p.hand.splice(defIdx, 1);
        this.discard.push(defCard);
        this.pendingDefuseSeat = p.seatIndex;
        this.pendingKitten = drawn;
        this.phase = 'defuse_insert';
        this.pushLog(`🔧 ¡${p.name} sacó un EXPLODING KITTEN pero lo DESACTIVA! Ahora elige dónde esconderlo en el mazo.`, '#22c55e');
      } else {
        p.alive = false;
        this.discard.push(drawn);
        this.pushLog(`💥 ¡BOOOOM! ${p.name} explotó sin Desactivar y queda eliminado!`, '#ef4444');
        if (!this.checkWinner()) {
          this.turnsRemaining = 1;
          this.turnIndex = this.nextAliveSeat(this.turnIndex);
          this.turnNumber += 1;
        }
      }
    } else {
      p.hand.push(drawn);
      this.pushLog(`🃏 ${p.name} roba una carta a salvo (quedan ${this.deck.length} en el mazo).`, '#94a3b8');
      this.advanceTurn(false);
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  insertKitten(playerId, depthFromTop = 0) {
    if (this.phase !== 'defuse_insert') return { ok: false, error: 'No hay gatito pendiente.' };
    const p = this.players[this.pendingDefuseSeat];
    if (!p || p.id !== playerId) return { ok: false, error: 'No es tu desactivación.' };

    const d = Math.max(0, Math.min(this.deck.length, Math.floor(Number(depthFromTop) || 0)));
    const insertIdx = this.deck.length - d;
    this.deck.splice(insertIdx, 0, this.pendingKitten);
    this.pendingKitten = null;
    this.pendingDefuseSeat = null;
    this.phase = 'playing';
    this.pushLog(`😼 ${p.name} devolvió en secreto el Gatito Explosivo al mazo.`, '#f97316');
    this.advanceTurn(false);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceTurn() {
    if (this.turnsRemaining > 1) {
      this.turnsRemaining -= 1;
    } else {
      this.turnsRemaining = 1;
      this.turnIndex = this.nextAliveSeat(this.turnIndex);
      this.turnNumber += 1;
    }
  }

  stepAI() {
    if (this.phase === 'defuse_insert') {
      const p = this.players[this.pendingDefuseSeat];
      if (!p || !p.isAI) return false;
      this.insertKitten(p.id, Math.floor(Math.random() * Math.min(4, this.deck.length + 1)));
      return true;
    }
    if (this.phase !== 'playing') return false;
    const p = this.currentPlayer();
    if (!p || !p.isAI || !p.alive) return false;

    const topIsBomb = this.deck.length > 0 && this.deck[this.deck.length - 1].id === 'explode';
    const hasDefuse = p.hand.some((c) => c.id === 'defuse');
    const danger = this.deck.length <= 8 || (topIsBomb && Math.random() < 0.45);

    if (danger || !hasDefuse) {
      const escape = p.hand.find((c) => c.id === 'attack' || c.id === 'skip' || c.id === 'shuffle');
      if (escape && Math.random() < 0.7) {
        this.playCard(p.id, escape.uid);
        return true;
      }
    }
    const favor = p.hand.find((c) => c.id === 'favor');
    if (favor && Math.random() < 0.35) {
      this.playCard(p.id, favor.uid);
      return true;
    }
    this.drawCard(p.id);
    return true;
  }

  getStateForPlayer(viewerId) {
    return {
      gameType: 'explodingkittens',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      turnsRemaining: this.turnsRemaining,
      pendingDefuseSeat: this.pendingDefuseSeat,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      deckCount: this.deck.length,
      kittensInDeck: this.deck.filter((c) => c.id === 'explode').length,
      topDiscard: this.discard[this.discard.length - 1] || null,
      peekCards: viewerId === this.peekViewerId ? this.peekCards : [],
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        alive: p.alive !== false,
        handCount: (p.hand || []).length,
        hand: p.id === viewerId ? p.hand || [] : []
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
