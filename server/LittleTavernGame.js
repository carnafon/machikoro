import {
  TAVERN_CLANS,
  TAVERN_EVENTS,
  TAVERN_SEAT_COLORS,
  TAVERN_STARTING_COINS,
  TAVERN_SEATS_PER_TABLE,
  TAVERN_TARGET_COINS,
  calculateTableTips
} from '../shared/tavernCards.js';

const AI_NAMES = ['Greta (IA)', 'Otto (IA)', 'Lyra (IA)', 'Bardo (IA)'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildGuestDeck() {
  const deck = [];
  let uid = 1;
  for (const clan of Object.values(TAVERN_CLANS)) {
    for (let i = 0; i < clan.copies; i++) {
      deck.push({ uid: `g-${uid++}`, clanId: clan.id });
    }
  }
  return shuffle(deck);
}

function buildEventDeck() {
  const ids = Object.keys(TAVERN_EVENTS);
  const deck = [];
  for (let copy = 0; copy < 3; copy++) {
    for (const id of ids) deck.push(id);
  }
  return shuffle(deck);
}

export class LittleTavernGame {
  constructor(roomId, isPublic = true) {
    this.gameType = 'littletavern';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'choose_action' | 'place_guest' | 'round_summary' | 'finished'
    this.phase = 'lobby';
    this.players = []; // Up to 5 players
    this.hostPlayerId = null;

    this.round = 1;
    this.turnIndex = 0;
    this.guestDeck = [];
    this.eventDeck = [];
    this.activeEventId = null;
    this.drawnGuest = null; // { uid, clanId }
    this.lastRoundSummary = null; // [{ seatIndex, name, delta, totalCoins, breakdown }]
    this.nextRoundAt = 0;
    this.winnerSeat = null;
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  // === LOBBY & RECONNECT ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    if (sessionToken) {
      const existing = this.players.find((p) => p.sessionToken === sessionToken);
      if (existing) {
        const oldId = existing.id;
        existing.id = playerId;
        existing.isAI = false;
        existing.connected = true;
        existing.disconnectedAt = null;
        if (name) existing.name = name.trim().slice(0, 18);
        if (color) existing.color = color;
        if (this.hostPlayerId === oldId || !this.hostPlayerId) {
          this.hostPlayerId = playerId;
        }
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) {
        return { ok: false, error: 'La taberna ya está completa con jugadores humanos.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Posadero').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🍺 ${aiSeat.name} tomó las riendas de su mesa en Little Tavern.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= 5) {
      return { ok: false, error: 'Little Tavern admite un máximo de 5 jugadores.' };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Posadero ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || TAVERN_SEAT_COLORS[seatIndex % TAVERN_SEAT_COLORS.length],
      isAI: false,
      connected: true,
      disconnectedAt: null,
      coins: TAVERN_STARTING_COINS,
      table: [] // up to 4 { uid, clanId }
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} abrió su mesa en Little Tavern.`, player.color);
    return { ok: true, seatIndex, rejoined: false };
  }

  markPlayerDisconnected(playerId) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;
    player.disconnectedAt = Date.now();
    if (this.phase === 'lobby' && this.hostPlayerId === playerId) {
      const other = this.players.find((p) => !p.isAI && p.connected && p.id !== playerId);
      if (other) this.hostPlayerId = other.id;
    }
  }

  cleanupStaleDisconnected() {
    const now = Date.now();
    let changed = false;

    if (this.phase === 'lobby') {
      const before = this.players.length;
      this.players = this.players.filter((p) => p.connected || !p.disconnectedAt || now - p.disconnectedAt < 120000);
      if (this.players.length !== before) {
        this.players.forEach((p, i) => {
          p.seatIndex = i;
        });
        if (!this.players.some((p) => p.id === this.hostPlayerId)) {
          this.hostPlayerId = this.players[0]?.id || null;
        }
        changed = true;
      }
    } else if (this.phase !== 'finished') {
      for (const p of this.players) {
        if (!p.isAI && !p.connected && p.disconnectedAt && now - p.disconnectedAt > 25000) {
          p.isAI = true;
          this.pushLog(`🤖 IA atiende temporalmente la mesa de ${p.name}.`, p.color);
          changed = true;
        }
      }
    }
    return changed;
  }

  getHumanCount() {
    return this.players.filter((p) => !p.isAI && p.connected).length;
  }

  getReservedHumanCount() {
    return this.players.filter((p) => !p.isAI).length;
  }

  // === START GAME & ROUNDS ===

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }

    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(3, Math.min(5, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(5, humans.length));

    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (activa Bots IA o invita amigos).' };
    }

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        id: h.id,
        sessionToken: h.sessionToken || h.id,
        seatIndex: i,
        name: h.name,
        color: h.color,
        isAI: false,
        connected: h.connected !== false,
        disconnectedAt: h.disconnectedAt || null,
        coins: TAVERN_STARTING_COINS,
        table: []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `tav-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: TAVERN_SEAT_COLORS[seatIndex % TAVERN_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        coins: TAVERN_STARTING_COINS,
        table: []
      });
    }

    this.round = 1;
    this.turnIndex = 0;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.startFreshRound();

    this.pushLog(`🍺 ¡Abre Little Tavern! Todos empiezan con ${TAVERN_STARTING_COINS}🪙. ¡El primero en llegar a ${TAVERN_TARGET_COINS}🪙 gana!`, '#facc15');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startFreshRound() {
    for (const p of this.players) {
      p.table = [];
    }
    this.guestDeck = buildGuestDeck();
    this.eventDeck = buildEventDeck();
    this.activeEventId = this.eventDeck.pop();
    this.drawnGuest = null;
    this.lastRoundSummary = null;
    this.phase = 'choose_action';
    this.pushLog(`🕯️ Ronda ${this.round} · Turno de ${this.currentPlayer().name}.`, this.currentPlayer().color);
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  findNextOpenSeat(preferredSeat) {
    if (preferredSeat >= 0 && this.players[preferredSeat]?.table.length < TAVERN_SEATS_PER_TABLE) {
      return preferredSeat;
    }
    const n = this.players.length;
    for (let off = 1; off <= n; off++) {
      const idx = (preferredSeat + off) % n;
      if (this.players[idx].table.length < TAVERN_SEATS_PER_TABLE) return idx;
    }
    return -1; // All tables are full!
  }

  // === PLAYER ACTIONS ===

  drawGuest(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'choose_action') return { ok: false, error: 'Ahora debes colocar el cliente actual.' };

    if (this.guestDeck.length === 0) {
      this.guestDeck = buildGuestDeck();
    }
    this.drawnGuest = this.guestDeck.pop();
    this.phase = 'place_guest';

    const clan = TAVERN_CLANS[this.drawnGuest.clanId];
    this.emitEvent('tavern_drawn', { seat: active.seatIndex, clanId: clan.id });
    this.pushLog(`🚪 Entra un ${clan.emoji} ${clan.name} a la taberna (${clan.shortTip}).`, active.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  placeGuest(playerId, targetSeat) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'place_guest' || !this.drawnGuest) {
      return { ok: false, error: 'Primero roba un cliente del mazo.' };
    }

    const idx = Number(targetSeat);
    const target = this.players[idx];
    if (!target) return { ok: false, error: 'Mesa no válida.' };
    if (target.table.length >= TAVERN_SEATS_PER_TABLE) {
      return { ok: false, error: `La mesa de ${target.name} ya está llena (4/4).` };
    }

    const guest = this.drawnGuest;
    const clan = TAVERN_CLANS[guest.clanId];
    target.table.push(guest);
    this.drawnGuest = null;

    this.emitEvent('tavern_seated', { bySeat: active.seatIndex, targetSeat: idx, clanId: clan.id });

    if (idx === active.seatIndex) {
      this.pushLog(`🪑 ${active.name} sienta al ${clan.emoji} ${clan.name} en SU mesa (¡vuelve a jugar!).`, active.color);
    } else {
      this.pushLog(`😈 ${active.name} sienta al ${clan.emoji} ${clan.name} en la mesa de ${target.name}.`, active.color);
    }

    // Check if ALL tables now have 4 guests -> End of Round!
    const nextSeat = this.findNextOpenSeat(idx);
    if (nextSeat === -1) {
      this.scoreEndOfRound();
    } else {
      this.turnIndex = nextSeat;
      this.phase = 'choose_action';
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  useEvent(playerId, params = {}) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'choose_action') return { ok: false, error: 'Solo puedes usar un evento antes de robar cliente.' };

    const ev = TAVERN_EVENTS[this.activeEventId];
    if (!ev) return { ok: false, error: 'No hay evento disponible.' };
    if (active.coins < ev.cost) return { ok: false, error: 'Necesitas al menos 1 moneda para activar el evento.' };

    const totalSeated = this.players.reduce((acc, p) => acc + p.table.length, 0);
    if (totalSeated === 0) return { ok: false, error: 'Debe haber al menos 1 cliente sentado en la taberna.' };

    if (ev.id === 'round_bonus') {
      if (active.table.length === 0) return { ok: false, error: 'Necesitas al menos 1 cliente en tu mesa.' };
      active.coins -= ev.cost;
      const gain = active.table.length;
      active.coins += gain;
      this.pushLog(`🍻 ${active.name} activa ¡Ronda General! (-1🪙) y cobra +${gain}🪙.`, '#facc15');
    } else if (ev.id === 'kick_guest') {
      const gIdx = Number(params.myGuestIdx);
      if (!active.table[gIdx]) return { ok: false, error: 'Elige un cliente de tu mesa para expulsar.' };
      const [removed] = active.table.splice(gIdx, 1);
      active.coins -= ev.cost;
      this.pushLog(`🚪 ${active.name} echa al ${TAVERN_CLANS[removed.clanId].emoji} ${TAVERN_CLANS[removed.clanId].name} de su mesa (-1🪙).`, '#f59e0b');
    } else if (ev.id === 'swap_guests') {
      const myIdx = Number(params.myGuestIdx);
      const rSeat = Number(params.rivalSeat);
      const rIdx = Number(params.rivalGuestIdx);
      const rival = this.players[rSeat];
      if (!rival || rSeat === active.seatIndex || !active.table[myIdx] || !rival.table[rIdx]) {
        return { ok: false, error: 'Selecciona 1 cliente de tu mesa y 1 cliente rival.' };
      }
      const tmp = active.table[myIdx];
      active.table[myIdx] = rival.table[rIdx];
      rival.table[rIdx] = tmp;
      active.coins -= ev.cost;
      this.pushLog(
        `🔄 ${active.name} cambió ${TAVERN_CLANS[tmp.clanId].emoji} por ${TAVERN_CLANS[active.table[myIdx].clanId].emoji} de ${rival.name} (-1🪙).`,
        '#c084fc'
      );
    } else if (ev.id === 'steal_guest') {
      if (active.table.length >= TAVERN_SEATS_PER_TABLE) return { ok: false, error: 'Tu mesa ya está llena.' };
      const rSeat = Number(params.rivalSeat);
      const rIdx = Number(params.rivalGuestIdx);
      const rival = this.players[rSeat];
      if (!rival || rSeat === active.seatIndex || !rival.table[rIdx]) {
        return { ok: false, error: 'Elige un cliente de una mesa rival.' };
      }
      const [stolen] = rival.table.splice(rIdx, 1);
      active.table.push(stolen);
      active.coins -= ev.cost;
      this.pushLog(`🎁 ${active.name} atrajo al ${TAVERN_CLANS[stolen.clanId].emoji} de ${rival.name} a su mesa (-1🪙).`, '#10b981');
    } else if (ev.id === 'shove_guest') {
      const myIdx = Number(params.myGuestIdx);
      const rSeat = Number(params.rivalSeat);
      const rival = this.players[rSeat];
      if (!rival || rSeat === active.seatIndex || !active.table[myIdx] || rival.table.length >= TAVERN_SEATS_PER_TABLE) {
        return { ok: false, error: 'Elige 1 cliente tuyo y una mesa rival con silla libre.' };
      }
      const [pushed] = active.table.splice(myIdx, 1);
      rival.table.push(pushed);
      active.coins -= ev.cost;
      this.pushLog(`🌪️ ${active.name} empujó su ${TAVERN_CLANS[pushed.clanId].emoji} a la mesa de ${rival.name} (-1🪙).`, '#ef4444');
    }

    // Flip next Event Scroll
    if (this.eventDeck.length === 0) this.eventDeck = buildEventDeck();
    this.activeEventId = this.eventDeck.pop();
    this.emitEvent('tavern_event_used', { seat: active.seatIndex, eventId: ev.id });

    // Check if all tables became full after event
    const nextSeat = this.findNextOpenSeat(active.seatIndex);
    if (nextSeat === -1) {
      this.scoreEndOfRound();
    } else {
      this.turnIndex = nextSeat;
      this.phase = 'choose_action';
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  continueNextRound(playerId) {
    if (this.phase !== 'round_summary') return { ok: false, error: 'No estamos en resumen de ronda.' };
    this.round += 1;
    this.turnIndex = (this.round - 1) % this.players.length;
    this.startFreshRound();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  scoreEndOfRound() {
    const allTables = this.players.map((p) => p.table);
    const summary = [];

    for (const p of this.players) {
      const { total, perGuest } = calculateTableTips(p.table, allTables);
      p.coins = Math.max(0, p.coins + total);
      summary.push({
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        delta: total,
        totalCoins: p.coins,
        guests: p.table.map((g, i) => ({ clanId: g.clanId, tip: perGuest[i] }))
      });
    }

    this.lastRoundSummary = summary;
    this.emitEvent('tavern_round_scored', { round: this.round, payouts: summary.map((s) => ({ seat: s.seatIndex, delta: s.delta })) });

    const leaderCoins = Math.max(...this.players.map((p) => p.coins));
    if (leaderCoins >= TAVERN_TARGET_COINS) {
      const sorted = [...this.players].sort((a, b) => b.coins - a.coins);
      const winner = sorted[0];
      this.winnerSeat = winner.seatIndex;
      this.phase = 'finished';
      this.winReason = `🏆 ¡${winner.name} alcanzó ${winner.coins}🪙 y es el mejor posadero de Little Tavern!`;
      this.pushLog(this.winReason, '#facc15');
      this.emitEvent('victory', { winnerSeat: winner.seatIndex, reason: this.winReason });
      return;
    }

    this.phase = 'round_summary';
    this.nextRoundAt = Date.now() + 5500;
    this.pushLog(
      `💰 Fin de Ronda ${this.round}: ` + summary.map((s) => `${s.name} ${s.delta >= 0 ? '+' : ''}${s.delta}🪙`).join(' · '),
      '#facc15'
    );
  }

  // === SMART MISCHIEVOUS AI BOT ===

  stepAI() {
    if (this.phase === 'round_summary' && Date.now() >= this.nextRoundAt) {
      this.round += 1;
      this.turnIndex = (this.round - 1) % this.players.length;
      this.startFreshRound();
      return true;
    }

    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    if (this.phase === 'choose_action') {
      // Smartly use Event Scroll occasionally if profitable!
      if (active.coins >= 1 && this.activeEventId === 'kick_guest') {
        const gobIdx = active.table.findIndex((g) => g.clanId === 'goblin');
        const hasBilly = active.table.some((g) => g.clanId === 'billy');
        if (gobIdx >= 0 && !hasBilly) {
          this.useEvent(active.id, { myGuestIdx: gobIdx });
          return true;
        }
      }
      if (active.coins >= 1 && this.activeEventId === 'round_bonus' && active.table.length >= 3) {
        this.useEvent(active.id);
        return true;
      }

      this.drawGuest(active.id);
      return true;
    }

    if (this.phase === 'place_guest' && this.drawnGuest) {
      const allTables = this.players.map((p) => p.table);
      const guest = this.drawnGuest;

      // Evaluate exact tip delta for placing at our table vs hurting the richest rival!
      const openSeats = this.players.filter((p) => p.table.length < TAVERN_SEATS_PER_TABLE);
      if (openSeats.length === 0) return false;

      const evalDelta = (seatIdx) => {
        const before = calculateTableTips(allTables[seatIdx], allTables).total;
        const simTables = allTables.map((t, i) => (i === seatIdx ? [...t, guest] : t));
        const after = calculateTableTips(simTables[seatIdx], simTables).total;
        return after - before;
      };

      const canSeatSelf = active.table.length < TAVERN_SEATS_PER_TABLE;
      const selfDelta = canSeatSelf ? evalDelta(active.seatIndex) : -99;

      // Keep great guests (+2 or better, or promising 1st Elf/Romantic/Billy)
      if (
        canSeatSelf &&
        (selfDelta >= 2 ||
          (guest.clanId === 'elf' && active.table.length <= 2) ||
          (guest.clanId === 'romantic' && active.table.length <= 2) ||
          guest.clanId === 'billy')
      ) {
        this.placeGuest(active.id, active.seatIndex);
        return true;
      }

      // Otherwise dump toxic/weak guest onto the rival it hurts most (weighted by leader coins)!
      const rivals = openSeats.filter((p) => p.seatIndex !== active.seatIndex);
      if (rivals.length > 0) {
        rivals.sort((a, b) => {
          const scoreA = evalDelta(a.seatIndex) - a.coins * 0.15;
          const scoreB = evalDelta(b.seatIndex) - b.coins * 0.15;
          return scoreA - scoreB; // lowest delta (most hurtful) first!
        });
        this.placeGuest(active.id, rivals[0].seatIndex);
        return true;
      }

      this.placeGuest(active.id, openSeats[0].seatIndex);
      return true;
    }

    return false;
  }

  // === LOG, CHAT & STATE ===

  pushLog(text, color = '#10b981') {
    this.log.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      color
    });
    if (this.log.length > 30) this.log.length = 30;
  }

  addChat(playerId, text) {
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return null;
    const clean = String(text || '').trim().slice(0, 150);
    if (!clean) return null;
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sender: p.name,
      color: p.color,
      text: clean
    };
    this.chat.push(msg);
    if (this.chat.length > 40) this.chat.shift();
    return msg;
  }

  emitEvent(type, payload) {
    this.pendingEvents.push({ type, ...payload });
  }

  drainEvents() {
    const ev = this.pendingEvents;
    this.pendingEvents = [];
    return ev;
  }

  getStateForPlayer() {
    const allTables = this.players.map((p) => p.table);
    return {
      gameType: 'littletavern',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      round: this.round,
      turnIndex: this.turnIndex,
      guestDeckCount: this.guestDeck.length,
      activeEventId: this.activeEventId,
      drawnGuest: this.drawnGuest,
      lastRoundSummary: this.lastRoundSummary,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => {
        const tips = calculateTableTips(p.table, allTables);
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected !== false,
          coins: p.coins,
          table: p.table,
          currentTips: tips.total,
          perGuestTips: tips.perGuest
        };
      }),
      log: this.log.slice(0, 16),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer();
  }
}
