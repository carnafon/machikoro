import {
  IBERIA_TRAIN_COLORS,
  IBERIA_NORMAL_COLORS,
  ROUTE_POINTS,
  IBERIA_SEAT_COLORS,
  IBERIA_CITIES,
  IBERIA_ROUTES,
  IBERIA_TICKETS
} from '../shared/iberiaMap.js';

const AI_NAMES = ['Bot AVE', 'Bot Lusitania', 'Bot Al-Ándalus', 'Bot Cantábrico'];
const DISCONNECT_GRACE_MS = 3 * 60 * 1000;
const STARTING_TRAINS = 30;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildTrainDeck() {
  const deck = [];
  for (const col of IBERIA_NORMAL_COLORS) {
    for (let i = 0; i < 12; i++) deck.push(col);
  }
  for (let i = 0; i < 14; i++) deck.push('loco');
  return shuffle(deck);
}

export class IberiaGame {
  constructor(roomId, isPublic = false) {
    this.gameType = 'iberia';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.phase = 'lobby'; // lobby | playing | choose_tickets | finished
    this.players = [];
    this.hostPlayerId = null;

    this.trainDeck = [];
    this.trainDiscard = [];
    this.faceUpCards = [];
    this.ticketDeck = [];
    this.claimedRoutes = {}; // routeId -> seatIndex

    this.turnIndex = 0;
    this.drawsLeftThisTurn = 2;
    this.pendingTickets = []; // 3 tickets offered during choose_tickets
    this.finalRoundTriggeredBy = null;
    this.finalTurnsLeft = null;

    this.longestPathSeats = [];
    this.longestPathLength = 0;
    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
    this.lastActivity = Date.now();
  }

  // === LOBBY & CONNECTION ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    const cleanName = String(name || 'Maquinista').trim().slice(0, 18) || 'Maquinista';
    const token = sessionToken ? String(sessionToken).slice(0, 64) : null;

    if (token) {
      const existing = this.players.find((p) => !p.isAI && p.sessionToken === token);
      if (existing) {
        const wasHost = this.hostPlayerId === existing.id;
        existing.id = playerId;
        existing.connected = true;
        existing.disconnectedAt = null;
        if (cleanName) existing.name = cleanName;
        if (wasHost) this.hostPlayerId = playerId;
        this.pushLog(`🔄 ${existing.name} ha vuelto a la estación.`, existing.color);
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) return { ok: false, error: 'La partida de Ticket to Ride: Iberia está llena.' };
      aiSeat.id = playerId;
      aiSeat.sessionToken = token;
      aiSeat.name = cleanName;
      aiSeat.color = color || aiSeat.color;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      this.pushLog(`🚂 ${cleanName} releva a un Bot en Iberia.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex };
    }

    if (this.players.length >= 5) {
      return { ok: false, error: 'Iberia admite hasta 5 maquinistas.' };
    }

    const seatIndex = this.players.length;
    const assignedColor = color || IBERIA_SEAT_COLORS[seatIndex % IBERIA_SEAT_COLORS.length];
    this.players.push({
      id: playerId,
      seatIndex,
      sessionToken: token,
      name: cleanName,
      color: assignedColor,
      isAI: false,
      connected: true,
      disconnectedAt: null,
      trainsLeft: STARTING_TRAINS,
      score: 0,
      hand: [],
      tickets: []
    });
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.pushLog(`🚂 ${cleanName} subió al tren de Iberia.`, assignedColor);
    this.lastActivity = Date.now();
    return { ok: true, seatIndex };
  }

  markPlayerDisconnected(playerId) {
    const p = this.players.find((pl) => pl.id === playerId && !pl.isAI);
    if (!p) return;
    p.connected = false;
    p.disconnectedAt = Date.now();
  }

  cleanupStaleDisconnected() {
    const now = Date.now();
    let changed = false;
    for (let i = this.players.length - 1; i >= 0; i--) {
      const p = this.players[i];
      if (!p.isAI && !p.connected && p.disconnectedAt && now - p.disconnectedAt > DISCONNECT_GRACE_MS) {
        if (this.phase === 'lobby') {
          const wasHost = p.id === this.hostPlayerId;
          this.players.splice(i, 1);
          this.players.forEach((pl, idx) => (pl.seatIndex = idx));
          if (wasHost) {
            const nextHuman = this.players.find((pl) => !pl.isAI);
            this.hostPlayerId = nextHuman ? nextHuman.id : null;
          }
        } else {
          p.isAI = true;
          p.connected = true;
          p.name = `${p.name} (Bot)`;
          this.pushLog(`🤖 ${p.name} tomó el relevo por desconexión.`, p.color);
        }
        changed = true;
      }
    }
    return changed;
  }

  getConnectedHumanCount() {
    return this.players.filter((p) => !p.isAI && p.connected).length;
  }

  getReservedHumanCount() {
    return this.players.filter((p) => !p.isAI).length;
  }

  // === START GAME ===

  startGame(requestingPlayerId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requestingPlayerId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }

    this.players = this.players.filter((p) => !p.isAI);
    const targetCount = fillWithBots
      ? Math.max(2, Math.min(5, Math.max(totalSeats, this.players.length)))
      : Math.max(2, this.players.length);

    if (this.players.length < 2 && !fillWithBots) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (o activa Bots IA).' };
    }

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `ai-ibe-${seatIndex}-${Date.now()}`,
        seatIndex,
        sessionToken: null,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: IBERIA_SEAT_COLORS[seatIndex % IBERIA_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        trainsLeft: STARTING_TRAINS,
        score: 0,
        hand: [],
        tickets: []
      });
    }

    this.trainDeck = buildTrainDeck();
    this.trainDiscard = [];
    this.faceUpCards = [];
    this.ticketDeck = shuffle(IBERIA_TICKETS.map((t) => ({ ...t })));
    this.claimedRoutes = {};
    this.turnIndex = 0;
    this.drawsLeftThisTurn = 2;
    this.pendingTickets = [];
    this.finalRoundTriggeredBy = null;
    this.finalTurnsLeft = null;
    this.longestPathSeats = [];
    this.longestPathLength = 0;
    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';
    this.log = [];

    this.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.trainsLeft = STARTING_TRAINS;
      p.score = 0;
      p.hand = [this.pullTrainCard(), this.pullTrainCard(), this.pullTrainCard(), this.pullTrainCard()].filter(Boolean);
      p.tickets = [this.ticketDeck.pop(), this.ticketDeck.pop()].filter(Boolean);
    });

    this.refillFaceUp();
    this.phase = 'playing';
    this.pushLog('🚂 ¡Todos a bordo en Iberia! Conecta tus Billetes de Destino entre España y Portugal.', '#ef4444');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  // === DECK & GRAPH HELPERS ===

  pullTrainCard() {
    if (this.trainDeck.length === 0 && this.trainDiscard.length > 0) {
      this.trainDeck = shuffle(this.trainDiscard);
      this.trainDiscard = [];
    }
    return this.trainDeck.pop() || null;
  }

  refillFaceUp() {
    while (this.faceUpCards.length < 5) {
      const c = this.pullTrainCard();
      if (!c) break;
      this.faceUpCards.push(c);
    }
    // Official rule: if 3+ rainbow locomotives appear face-up, sweep & redraw (max 3 retries)
    let tries = 0;
    while (this.faceUpCards.filter((c) => c === 'loco').length >= 3 && tries < 3) {
      this.trainDiscard.push(...this.faceUpCards);
      this.faceUpCards = [];
      for (let i = 0; i < 5; i++) {
        const c = this.pullTrainCard();
        if (c) this.faceUpCards.push(c);
      }
      tries++;
    }
  }

  isTicketConnected(seatIndex, fromCity, toCity) {
    const adj = new Map();
    for (const r of IBERIA_ROUTES) {
      if (this.claimedRoutes[r.id] !== seatIndex) continue;
      if (!adj.has(r.from)) adj.set(r.from, []);
      if (!adj.has(r.to)) adj.set(r.to, []);
      adj.get(r.from).push(r.to);
      adj.get(r.to).push(r.from);
    }
    const visited = new Set([fromCity]);
    const q = [fromCity];
    while (q.length > 0) {
      const cur = q.shift();
      if (cur === toCity) return true;
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    return false;
  }

  computeLongestContinuousPath(seatIndex) {
    const myRoutes = IBERIA_ROUTES.filter((r) => this.claimedRoutes[r.id] === seatIndex);
    if (myRoutes.length === 0) return 0;

    const adj = new Map();
    for (const r of myRoutes) {
      if (!adj.has(r.from)) adj.set(r.from, []);
      if (!adj.has(r.to)) adj.set(r.to, []);
      adj.get(r.from).push({ to: r.to, id: r.id, len: r.length });
      adj.get(r.to).push({ to: r.from, id: r.id, len: r.length });
    }

    let best = 0;
    const used = new Set();
    const dfs = (city, sum) => {
      if (sum > best) best = sum;
      for (const e of adj.get(city) || []) {
        if (used.has(e.id)) continue;
        used.add(e.id);
        dfs(e.to, sum + e.len);
        used.delete(e.id);
      }
    };
    for (const city of adj.keys()) dfs(city, 0);
    return best;
  }

  findPaymentForRoute(player, route, preferredColor = null) {
    const locos = player.hand.filter((c) => c === 'loco').length;
    const tryColor = (col) => {
      const have = player.hand.filter((c) => c === col).length;
      if (have + locos >= route.length) {
        const useColor = Math.min(have, route.length);
        const useLocos = route.length - useColor;
        return { color: col, useColor, useLocos };
      }
      return null;
    };

    if (route.color !== 'gray') {
      return tryColor(route.color);
    }
    if (preferredColor && IBERIA_NORMAL_COLORS.includes(preferredColor)) {
      const p = tryColor(preferredColor);
      if (p) return p;
    }
    // For gray routes, pick the normal color with the most matching cards (minimize locos spent!)
    let best = null;
    for (const col of IBERIA_NORMAL_COLORS) {
      const pay = tryColor(col);
      if (pay && (!best || pay.useLocos < best.useLocos)) best = pay;
    }
    if (!best && locos >= route.length) {
      return { color: 'loco', useColor: 0, useLocos: route.length };
    }
    return best;
  }

  // === PLAYER ACTIONS ===

  drawTrainCard(playerId, slotIndex = -1) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };

    const slot = Number(slotIndex);
    let drawn = null;
    let cost = 1;

    if (slot >= 0 && slot < this.faceUpCards.length) {
      const card = this.faceUpCards[slot];
      if (card === 'loco') {
        if (this.drawsLeftThisTurn < 2) {
          return { ok: false, error: 'Una Locomotora 🌈 boca arriba solo puede cogerse como primera carta (cuenta por 2).' };
        }
        cost = 2;
      }
      drawn = this.faceUpCards.splice(slot, 1)[0];
      this.refillFaceUp();
    } else {
      drawn = this.pullTrainCard();
      if (!drawn) return { ok: false, error: 'No quedan cartas de vagón en el mazo.' };
    }

    active.hand.push(drawn);
    this.drawsLeftThisTurn -= cost;

    const cDef = IBERIA_TRAIN_COLORS[drawn];
    this.pushLog(
      slot >= 0
        ? `🃏 ${active.name} cogió ${cDef.emoji} ${cDef.name} de la estación.`
        : `🃏 ${active.name} robó una carta del mazo.`,
      active.color
    );

    if (this.drawsLeftThisTurn <= 0 || (this.trainDeck.length === 0 && this.faceUpCards.length === 0)) {
      this.finishTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  claimRoute(playerId, routeId, preferredColor = null) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };
    if (this.drawsLeftThisTurn < 2) return { ok: false, error: 'Ya empezaste a robar cartas: coge tu 2.ª carta.' };

    const route = IBERIA_ROUTES.find((r) => r.id === routeId);
    if (!route) return { ok: false, error: 'Ruta no encontrada.' };
    if (this.claimedRoutes[route.id] !== undefined) return { ok: false, error: 'Esa ruta ya fue reclamada.' };
    if (active.trainsLeft < route.length) {
      return { ok: false, error: `Solo te quedan ${active.trainsLeft} vagones (la ruta pide ${route.length}).` };
    }

    const pay = this.findPaymentForRoute(active, route, preferredColor);
    if (!pay) {
      return { ok: false, error: 'No tienes suficientes cartas del color necesario (ni locomotoras 🌈).' };
    }

    // Spend cards to discard
    let remCol = pay.useColor;
    let remLoco = pay.useLocos;
    const nextHand = [];
    for (const c of active.hand) {
      if (remCol > 0 && c === pay.color) {
        remCol--;
        this.trainDiscard.push(c);
      } else if (remLoco > 0 && c === 'loco') {
        remLoco--;
        this.trainDiscard.push(c);
      } else {
        nextHand.push(c);
      }
    }
    active.hand = nextHand;

    this.claimedRoutes[route.id] = active.seatIndex;
    active.trainsLeft -= route.length;
    const pts = ROUTE_POINTS[route.length] || route.length;
    active.score += pts;

    const c1 = IBERIA_CITIES[route.from].name;
    const c2 = IBERIA_CITIES[route.to].name;
    this.pushLog(`🚂 ${active.name} reclamó ${c1} ↔ ${c2} (+${pts} pts · quedan ${active.trainsLeft} vagones).`, active.color);
    this.emitEvent('iberia_route_claimed', { routeId: route.id, seat: active.seatIndex, points: pts });

    if (active.trainsLeft <= 2 && this.finalRoundTriggeredBy === null) {
      this.finalRoundTriggeredBy = active.seatIndex;
      this.finalTurnsLeft = this.players.length;
      this.pushLog(`🔔 ¡ÚLTIMA RONDA! A ${active.name} le quedan ${active.trainsLeft} vagones.`, '#facc15');
    }

    this.finishTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawTickets(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };
    if (this.drawsLeftThisTurn < 2) return { ok: false, error: 'Termina primero de robar tu 2.ª carta de vagón.' };
    if (this.ticketDeck.length === 0) return { ok: false, error: 'No quedan Billetes de Destino en el mazo.' };

    this.pendingTickets = [];
    for (let i = 0; i < 3 && this.ticketDeck.length > 0; i++) {
      this.pendingTickets.push(this.ticketDeck.pop());
    }
    this.phase = 'choose_tickets';
    this.lastActivity = Date.now();
    return { ok: true };
  }

  keepTickets(playerId, keptIds = []) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'choose_tickets') return { ok: false, error: 'No estás eligiendo billetes.' };

    const kept = this.pendingTickets.filter((t) => keptIds.includes(t.id));
    if (kept.length < 1) return { ok: false, error: 'Debes quedarte con al menos 1 Billete de Destino.' };

    const returned = this.pendingTickets.filter((t) => !keptIds.includes(t.id));
    active.tickets.push(...kept);
    this.ticketDeck.unshift(...returned);
    this.pendingTickets = [];
    this.phase = 'playing';

    this.pushLog(`🎫 ${active.name} se quedó con ${kept.length} nuevos Billetes de Destino.`, active.color);
    this.finishTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  finishTurn() {
    this.drawsLeftThisTurn = 2;
    if (this.finalTurnsLeft !== null) {
      this.finalTurnsLeft -= 1;
      if (this.finalTurnsLeft <= 0) {
        this.finishGame();
        return;
      }
    }
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
  }

  finishGame() {
    // Score Destination Tickets + Longest Continuous Path (+10 pts Iberia Express)
    let maxPath = 0;
    const paths = this.players.map((p) => {
      const len = this.computeLongestContinuousPath(p.seatIndex);
      if (len > maxPath) maxPath = len;
      return len;
    });
    this.longestPathLength = maxPath;
    this.longestPathSeats = [];

    for (const p of this.players) {
      for (const t of p.tickets) {
        const done = this.isTicketConnected(p.seatIndex, t.from, t.to);
        t.completed = done;
        p.score += done ? t.points : -t.points;
      }
      if (maxPath > 0 && paths[p.seatIndex] === maxPath) {
        p.score += 10;
        this.longestPathSeats.push(p.seatIndex);
      }
    }

    const bestScore = Math.max(...this.players.map((p) => p.score));
    const winners = this.players.filter((p) => p.score === bestScore);
    this.winnerSeats = winners.map((w) => w.seatIndex);
    this.winnerSeat = winners[0].seatIndex;

    const expNames = this.longestPathSeats.map((s) => this.players[s].name).join(' & ');
    this.winReason =
      winners.length > 1
        ? `🏆 ¡Empate en Iberia con ${bestScore} pts! (Iberia Express +10: ${expNames}, ${maxPath} vagones)`
        : `🏆 ¡${winners[0].name} gana Ticket to Ride: Iberia con ${bestScore} pts! (Iberia Express +10: ${expNames}, ${maxPath} vagones)`;

    this.phase = 'finished';
    this.pushLog(this.winReason, '#facc15');
  }

  // === SMART AI BOTS ===

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    if (this.phase === 'choose_tickets') {
      const sorted = [...this.pendingTickets].sort((a, b) => a.points - b.points);
      if (diff === 'hard' && sorted.length >= 2 && active.trainsLeft >= 20 && sorted[1].points <= 10) {
        this.keepTickets(active.id, [sorted[0].id, sorted[1].id]);
      } else {
        this.keepTickets(active.id, [sorted[0].id]);
      }
      return true;
    }

    const ticketCities = new Set();
    const myOwnedCities = new Set();
    for (const r of IBERIA_ROUTES) {
      if (this.claimedRoutes[r.id] === active.seatIndex) {
        myOwnedCities.add(r.from);
        myOwnedCities.add(r.to);
      }
    }
    for (const t of active.tickets) {
      if (!this.isTicketConnected(active.seatIndex, t.from, t.to)) {
        ticketCities.add(t.from);
        ticketCities.add(t.to);
      }
    }

    if (this.drawsLeftThisTurn === 2) {
      const claimable = IBERIA_ROUTES.filter(
        (r) =>
          this.claimedRoutes[r.id] === undefined &&
          active.trainsLeft >= r.length &&
          this.findPaymentForRoute(active, r) !== null
      );
      if (claimable.length > 0 && (diff !== 'easy' || Math.random() < 0.72)) {
        claimable.sort((a, b) => {
          const score = (r) => {
            const hitFrom = ticketCities.has(r.from) ? 1 : 0;
            const hitTo = ticketCities.has(r.to) ? 1 : 0;
            const extNet = myOwnedCities.has(r.from) || myOwnedCities.has(r.to) ? 1 : 0;
            if (diff === 'hard') {
              return (hitFrom + hitTo) * 14 + (hitFrom && hitTo ? 18 : 0) + extNet * 6 + (ROUTE_POINTS[r.length] || r.length * 2) * 2.5;
            }
            return (hitFrom + hitTo) * 8 + r.length * 3;
          };
          return score(b) - score(a);
        });
        const pick = diff === 'easy' ? claimable[Math.floor(Math.random() * Math.min(3, claimable.length))] : claimable[0];
        this.claimRoute(active.id, pick.id);
        return true;
      }
    }

    // Draw train cards (on hard, prioritize colors needed by open routes touching incomplete tickets!)
    if (this.drawsLeftThisTurn === 2) {
      const locoIdx = this.faceUpCards.indexOf('loco');
      const locoProb = diff === 'hard' ? 0.65 : diff === 'easy' ? 0.2 : 0.4;
      if (locoIdx !== -1 && Math.random() < locoProb) {
        this.drawTrainCard(active.id, locoIdx);
        return true;
      }
    }

    if (diff === 'easy' && Math.random() < 0.55) {
      this.drawTrainCard(active.id, -1);
      return true;
    }

    const counts = {};
    for (const c of active.hand) counts[c] = (counts[c] || 0) + 1;

    const neededColors = new Set();
    if (diff === 'hard') {
      for (const r of IBERIA_ROUTES) {
        if (this.claimedRoutes[r.id] !== undefined || r.color === 'gray') continue;
        if (ticketCities.has(r.from) || ticketCities.has(r.to)) neededColors.add(r.color);
      }
    }

    let bestSlot = -1;
    let bestScore = -1;
    this.faceUpCards.forEach((c, idx) => {
      if (c === 'loco') return;
      const cnt = counts[c] || 0;
      const sc = cnt * 2 + (neededColors.has(c) ? 5 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestSlot = idx;
      }
    });
    this.drawTrainCard(active.id, bestScore > 0 ? bestSlot : -1);
    return true;
  }

  // === LOG, CHAT & STATE ===

  pushLog(text, color = '#ef4444') {
    this.log.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text, color });
    if (this.log.length > 35) this.log.length = 35;
  }

  addChat(playerId, text) {
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return null;
    const clean = String(text || '').trim().slice(0, 150);
    if (!clean) return null;
    const msg = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, sender: p.name, color: p.color, text: clean };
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

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    const isActiveViewer = viewer && this.currentPlayer()?.id === viewer.id;

    const myHandCounts = {};
    for (const col of [...IBERIA_NORMAL_COLORS, 'loco']) myHandCounts[col] = 0;
    if (viewer) {
      for (const c of viewer.hand) myHandCounts[c] = (myHandCounts[c] || 0) + 1;
    }

    const claimableRouteIds =
      isActiveViewer && this.phase === 'playing' && this.drawsLeftThisTurn === 2
        ? IBERIA_ROUTES.filter(
            (r) =>
              this.claimedRoutes[r.id] === undefined &&
              viewer.trainsLeft >= r.length &&
              this.findPaymentForRoute(viewer, r) !== null
          ).map((r) => r.id)
        : [];

    return {
      gameType: 'iberia',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      drawsLeftThisTurn: this.drawsLeftThisTurn,
      trainDeckCount: this.trainDeck.length,
      ticketDeckCount: this.ticketDeck.length,
      faceUpCards: [...this.faceUpCards],
      claimedRoutes: { ...this.claimedRoutes },
      claimableRouteIds,
      finalRoundActive: this.finalRoundTriggeredBy !== null,
      longestPathSeats: this.longestPathSeats,
      longestPathLength: this.longestPathLength,
      pendingTickets: isActiveViewer && this.phase === 'choose_tickets' ? this.pendingTickets : [],
      myHandCounts,
      myTickets: viewer
        ? viewer.tickets.map((t) => ({
            ...t,
            completed: this.isTicketConnected(viewer.seatIndex, t.from, t.to)
          }))
        : [],
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected !== false,
        trainsLeft: p.trainsLeft,
        score: p.score,
        handCount: p.hand.length,
        ticketCount: p.tickets.length,
        revealedTickets: this.phase === 'finished' ? p.tickets : null
      })),
      log: this.log.slice(0, 18),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
