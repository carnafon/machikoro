import {
  ESTABLISHMENTS,
  LANDMARKS,
  getLandmarkCost
} from '../shared/cards.js';
import { SEAT_LAYOUTS } from '../shared/boardLayout.js';

const AI_NAMES = ['Iker (IA)', 'Amaia (IA)', 'Mikel (IA)', 'Maite (IA)', 'Unai (IA)'];
const MAX_PLAYERS = 5;
const MARKET_SLOTS = 5;
const INITIAL_COINS = 5;
const SETUP_ROUNDS = 3;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildDeck(deckType) {
  const cards = [];
  for (const card of Object.values(ESTABLISHMENTS)) {
    if (card.deck === deckType) {
      for (let i = 0; i < card.copies; i++) {
        cards.push(card.id);
      }
    }
  }
  return shuffle(cards);
}

export class MachiKoroGame {
  constructor(roomId, isPublic = true) {
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'setup_buy' | 'roll' | 'reroll_decision' | 'swap_decision' | 'buy' | 'finished'
    this.phase = 'lobby';
    this.players = []; // Array of up to 5 players
    this.hostPlayerId = null;

    // 3 Official Machi Bilbao Decks & Market Rows (5 unique stacks each)
    this.decks = { low: [], high: [], landmarks: [] };
    this.market = {
      low: [],       // [{ cardId, count }]
      high: [],      // [{ cardId, count }]
      landmarks: []  // [{ cardId, count: 1 }]
    };

    // Turn state
    this.turnIndex = 0;
    this.setupRound = 1; // 1..3
    this.setupTurnsTaken = 0;
    this.turnNumber = 1;
    this.lastRoll = null; // { dice: [], sum, isDouble, playerSeat }
    this.rerollUsed = false;
    this.extraTurnPending = false;
    this.winnerSeat = null;
    this.winReason = '';

    // Log & Chat
    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  // === LOBBY MANAGEMENT ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    // 1. Check if this player is reconnecting with their sessionToken!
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
      // Allow joining an ongoing game by taking over an AI seat!
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) {
        return { ok: false, error: `La partida ya está en curso y los ${MAX_PLAYERS} asientos tienen jugadores humanos.` };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🎮 ${aiSeat.name} se unió a la partida en ${SEAT_LAYOUTS[aiSeat.seatIndex].label}.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= MAX_PLAYERS) {
      return { ok: false, error: `La mesa ya tiene el máximo de ${MAX_PLAYERS} jugadores.` };
    }

    const seatIndex = this.players.length;
    const cleanName = (name || `Jugador ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || SEAT_LAYOUTS[seatIndex].defaultColor,
      isAI: false,
      connected: true,
      disconnectedAt: null,
      coins: INITIAL_COINS,
      establishments: {}, // cardId -> count
      landmarks: []       // landmarkId[]
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`🪑 ${cleanName} se sentó en la mesa (${SEAT_LAYOUTS[seatIndex].label}).`, player.color);
    return { ok: true, seatIndex, rejoined: false };
  }

  markPlayerDisconnected(playerId) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;
    player.disconnectedAt = Date.now();

    // If game is in progress, let AI play temporarily if they stay disconnected > 15s
    // In lobby, keep their seat reserved for 90s so they can switch to WhatsApp to share the link!
    if (this.phase === 'lobby' && this.hostPlayerId === playerId) {
      const otherConnected = this.players.find((p) => !p.isAI && p.connected && p.id !== playerId);
      if (otherConnected) {
        this.hostPlayerId = otherConnected.id;
      }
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
      // During active gameplay, if a disconnected human hasn't returned in 25s, let AI take their turns
      for (const p of this.players) {
        if (!p.isAI && !p.connected && p.disconnectedAt && now - p.disconnectedAt > 25000) {
          p.isAI = true;
          this.pushLog(`🤖 IA cubre temporalmente a ${p.name} hasta que vuelva.`, p.color);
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

  getPlayerById(playerId) {
    return this.players.find((p) => p.id === playerId) || null;
  }

  // === START / REMATCH ===

  startGame(requesterId, fillWithBots = true, totalSeats = 5) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }

    // Keep human players and fill up to desired seat count (min 2, max 5)
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores en la mesa.' };

    const targetCount = Math.max(2, Math.min(MAX_PLAYERS, fillWithBots ? Math.max(humans.length, totalSeats) : humans.length));
    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (activa bots IA o invita a un amigo).' };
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
        coins: INITIAL_COINS,
        establishments: {},
        landmarks: []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: SEAT_LAYOUTS[seatIndex].defaultColor,
        isAI: true,
        connected: true,
        disconnectedAt: null,
        coins: INITIAL_COINS,
        establishments: {},
        landmarks: []
      });
    }

    // Prepare 3 Machi Bilbao decks
    this.decks = {
      low: buildDeck('low'),
      high: buildDeck('high'),
      landmarks: shuffle(Object.keys(LANDMARKS))
    };
    this.market = { low: [], high: [], landmarks: [] };
    this.refillMarketRow('low');
    this.refillMarketRow('high');
    this.refillMarketRow('landmarks');

    this.phase = 'setup_buy';
    this.turnIndex = 0;
    this.setupRound = 1;
    this.setupTurnsTaken = 0;
    this.turnNumber = 1;
    this.lastRoll = null;
    this.rerollUsed = false;
    this.extraTurnPending = false;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];

    this.pushLog('🌉 ¡Comienza Machi Bilbao! 3 rondas iniciales de construcción con 5 monedas.', '#facc15');
    this.pushLog(`🏗️ Ronda inicial 1/3 · Turno de ${this.currentPlayer().name}.`, this.currentPlayer().color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  refillMarketRow(rowKey) {
    const row = this.market[rowKey];
    const deck = this.decks[rowKey];
    while (row.length < MARKET_SLOTS && deck.length > 0) {
      const cardId = deck.pop();
      const existing = row.find((slot) => slot.cardId === cardId);
      if (existing) {
        existing.count += 1;
      } else {
        row.push({ cardId, count: 1 });
      }
    }
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  hasGlobalLandmark(landmarkId) {
    return this.players.some((p) => p.landmarks.includes(landmarkId));
  }

  playerHasLandmark(player, landmarkId) {
    return player.landmarks.includes(landmarkId);
  }

  countIcon(player, iconId) {
    let total = 0;
    for (const [cardId, qty] of Object.entries(player.establishments)) {
      if (ESTABLISHMENTS[cardId]?.icon === iconId) total += qty;
    }
    return total;
  }

  // === DICE ROLLING ===

  rollDice(playerId, diceCount = 1) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'roll' && this.phase !== 'reroll_decision') {
      return { ok: false, error: 'No puedes tirar los dados ahora.' };
    }

    const isReroll = this.phase === 'reroll_decision';
    if (isReroll && this.rerollUsed) {
      return { ok: false, error: `Ya usaste tu relanzamiento de ${LANDMARKS.radio_tower.name}.` };
    }

    const count = diceCount === 2 ? 2 : 1;
    const dice = [];
    for (let i = 0; i < count; i++) {
      dice.push(1 + Math.floor(Math.random() * 6));
    }
    const sum = dice.reduce((a, b) => a + b, 0);
    const isDouble = dice.length === 2 && dice[0] === dice[1];

    this.lastRoll = {
      dice,
      sum,
      isDouble,
      playerSeat: active.seatIndex,
      rollId: Date.now() + Math.random()
    };

    if (isReroll) {
      this.rerollUsed = true;
    }

    this.emitEvent('dice_roll', {
      playerSeat: active.seatIndex,
      dice,
      sum,
      isDouble,
      isReroll
    });

    this.pushLog(
      `🎲 ${active.name} ${isReroll ? 'relanzó' : 'tiró'} ${count === 2 ? `${dice[0]} + ${dice[1]} = ${sum}` : sum}${isDouble ? ' (¡DOBLES!)' : ''}.`,
      active.color
    );

    // If player owns Radio Tower and hasn't rerolled yet, let them decide!
    if (!isReroll && this.playerHasLandmark(active, 'radio_tower')) {
      this.phase = 'reroll_decision';
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.resolveRollEffects();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  keepRoll(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId || this.phase !== 'reroll_decision') {
      return { ok: false, error: 'No hay una tirada pendiente de confirmar.' };
    }
    this.resolveRollEffects();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveRollEffects() {
    const active = this.currentPlayer();
    const { dice, sum, isDouble } = this.lastRoll;

    // Extra turn from Amusement Park (Feria de Aste Nagusia) on doubles
    if (isDouble && this.hasGlobalLandmark('amusement_park')) {
      this.extraTurnPending = true;
      const lm = LANDMARKS.amusement_park;
      this.pushLog(`${lm.emoji} ¡${lm.name}! ${active.name} gana un turno extra por sacar dobles.`, '#f59e0b');
    }

    // Temple (Basílica de Begoña) global landmark: on doubles, every rival gives active player 1 coin
    if (isDouble && this.hasGlobalLandmark('temple')) {
      const lm = LANDMARKS.temple;
      for (const rival of this.players) {
        if (rival.seatIndex === active.seatIndex) continue;
        const paid = Math.min(rival.coins, 1);
        if (paid > 0) {
          rival.coins -= paid;
          active.coins += paid;
          this.emitEvent('coin_transfer', {
            fromSeat: rival.seatIndex,
            toSeat: active.seatIndex,
            amount: paid,
            reason: lm.name
          });
        }
      }
      this.pushLog(`${lm.emoji} ${lm.name}: los rivales entregan 1 moneda a ${active.name}.`, '#f59e0b');
    }

    const hasShoppingMall = this.hasGlobalLandmark('shopping_mall');
    const hasFarmersMarket = this.hasGlobalLandmark('farmers_market');
    const hasForge = this.hasGlobalLandmark('forge');
    const hasFrenchRest = this.hasGlobalLandmark('french_restaurant');

    let activeReceivedAnyCoins = false;

    // 1. RED CARDS (Restaurants) — counter-clockwise order from active player
    const n = this.players.length;
    for (let offset = 1; offset < n; offset++) {
      const rivalIdx = (this.turnIndex - offset + n) % n;
      const rival = this.players[rivalIdx];
      let totalDue = 0;

      for (const [cardId, qty] of Object.entries(rival.establishments)) {
        const card = ESTABLISHMENTS[cardId];
        if (!card || card.color !== 'red' || !card.rolls.includes(sum)) continue;
        const perCard =
          card.effect.amount +
          (hasShoppingMall ? 1 : 0) +
          (hasFrenchRest ? 1 : 0);
        totalDue += perCard * qty;
      }

      if (totalDue > 0 && active.coins > 0) {
        const paid = Math.min(active.coins, totalDue);
        active.coins -= paid;
        rival.coins += paid;
        this.emitEvent('coin_transfer', {
          fromSeat: active.seatIndex,
          toSeat: rival.seatIndex,
          amount: paid,
          reason: 'Hostelería'
        });
        this.pushLog(`🍻 ${active.name} paga ${paid}🪙 a ${rival.name} en bares y pintxos.`, '#ef4444');
      }
    }

    // 2. BLUE CARDS (Primary Industries) — ALL players collect from bank
    for (const player of this.players) {
      let gain = 0;
      for (const [cardId, qty] of Object.entries(player.establishments)) {
        const card = ESTABLISHMENTS[cardId];
        if (!card || card.color !== 'blue' || !card.rolls.includes(sum)) continue;
        const bonus =
          (card.icon === 'wheat' && hasFarmersMarket ? 1 : 0) +
          (card.icon === 'gear' && hasForge ? 1 : 0);
        gain += (card.effect.amount + bonus) * qty;
      }
      if (gain > 0) {
        player.coins += gain;
        if (player.seatIndex === active.seatIndex) activeReceivedAnyCoins = true;
        this.emitEvent('coin_transfer', {
          fromSeat: -1,
          toSeat: player.seatIndex,
          amount: gain,
          reason: 'Sector Primario'
        });
        this.pushLog(`🌾 ${player.name} cobra +${gain}🪙 del sector primario.`, '#3b82f6');
      }
    }

    // 3. GREEN CARDS (Shops & Factories) — ACTIVE player only
    let greenGain = 0;
    for (const [cardId, qty] of Object.entries(active.establishments)) {
      const card = ESTABLISHMENTS[cardId];
      if (!card || card.color !== 'green' || !card.rolls.includes(sum)) continue;
      const eff = card.effect;
      const bonus =
        (card.icon === 'bread' && hasShoppingMall ? 1 : 0) +
        (card.icon === 'factory' && hasForge ? 1 : 0);

      if (eff.type === 'bank_gain') {
        greenGain += (eff.amount + bonus) * qty;
      } else if (eff.type === 'per_card_id') {
        const matchQty = active.establishments[eff.targetCardId] || 0;
        greenGain += (eff.amount * matchQty + bonus) * qty;
      } else if (eff.type === 'per_card_ids') {
        const matchQty = (eff.targetCardIds || []).reduce((acc, tid) => acc + (active.establishments[tid] || 0), 0);
        greenGain += (eff.amount * matchQty + bonus) * qty;
      } else if (eff.type === 'per_icon') {
        const iconQty = this.countIcon(active, eff.targetIcon);
        greenGain += (eff.amount * iconQty + bonus) * qty;
      }
    }
    if (greenGain > 0) {
      active.coins += greenGain;
      activeReceivedAnyCoins = true;
      this.emitEvent('coin_transfer', {
        fromSeat: -1,
        toSeat: active.seatIndex,
        amount: greenGain,
        reason: 'Comercios'
      });
      this.pushLog(`🏪 ${active.name} gana +${greenGain}🪙 de sus comercios verdes.`, '#22c55e');
    }

    // 4. PURPLE CARDS (Major Establishments) — ACTIVE player only
    let needsSwap = false;
    for (const [cardId, qty] of Object.entries(active.establishments)) {
      const card = ESTABLISHMENTS[cardId];
      if (!card || card.color !== 'purple' || !card.rolls.includes(sum)) continue;

      if (card.effect.type === 'steal_all') {
        for (const rival of this.players) {
          if (rival.seatIndex === active.seatIndex) continue;
          const paid = Math.min(rival.coins, card.effect.amount * qty);
          if (paid > 0) {
            rival.coins -= paid;
            active.coins += paid;
            activeReceivedAnyCoins = true;
            this.emitEvent('coin_transfer', {
              fromSeat: rival.seatIndex,
              toSeat: active.seatIndex,
              amount: paid,
              reason: card.name
            });
          }
        }
        this.pushLog(`${card.emoji} ${active.name} activa ${card.name} y cobra a todos los rivales.`, '#a855f7');
      } else if (card.effect.type === 'steal_half_over_10') {
        let totalStolen = 0;
        for (let copy = 0; copy < qty; copy++) {
          for (const rival of this.players) {
            if (rival.seatIndex === active.seatIndex) continue;
            if (rival.coins >= 10) {
              const paid = Math.floor(rival.coins / 2);
              if (paid > 0) {
                rival.coins -= paid;
                active.coins += paid;
                totalStolen += paid;
                activeReceivedAnyCoins = true;
                this.emitEvent('coin_transfer', {
                  fromSeat: rival.seatIndex,
                  toSeat: active.seatIndex,
                  amount: paid,
                  reason: card.name
                });
              }
            }
          }
        }
        if (totalStolen > 0) {
          this.pushLog(`${card.emoji} ${active.name} activa ${card.name} y cobra ${totalStolen}🪙 a los rivales con 10+🪙.`, '#a855f7');
        }
      } else if (card.effect.type === 'bank_gain_doubles_bonus') {
        const gain = (card.effect.amount + (isDouble ? card.effect.doublesBonus : 0)) * qty;
        active.coins += gain;
        activeReceivedAnyCoins = true;
        this.emitEvent('coin_transfer', {
          fromSeat: -1,
          toSeat: active.seatIndex,
          amount: gain,
          reason: card.name
        });
        this.pushLog(`${card.emoji} ${active.name} cobra +${gain}🪙 de ${card.name}.`, '#a855f7');
      } else if (card.effect.type === 'swap_establishment') {
        const mySwappable = Object.keys(active.establishments).some((id) => ESTABLISHMENTS[id]?.color !== 'purple');
        const anyRivalSwappable = this.players.some(
          (p) =>
            p.seatIndex !== active.seatIndex &&
            Object.keys(p.establishments).some((id) => p.establishments[id] > 0 && ESTABLISHMENTS[id]?.color !== 'purple')
        );
        if (mySwappable && anyRivalSwappable) {
          needsSwap = true;
        }
      }
    }

    // Landmark roll bonuses (Funicular de Artxanda, Puente Zubizuri, Casa de Misericordia)
    if (sum >= 10 && this.playerHasLandmark(active, 'observatory')) {
      const lm = LANDMARKS.observatory;
      active.coins += 5;
      activeReceivedAnyCoins = true;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: 5, reason: lm.name });
      this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} gana +5🪙 por sacar ${sum}.`, '#f59e0b');
    }

    if (sum >= 7 && this.hasGlobalLandmark('soda_plant')) {
      const lm = LANDMARKS.soda_plant;
      const cups = this.countIcon(active, 'cup');
      if (cups > 0) {
        active.coins += cups;
        activeReceivedAnyCoins = true;
        this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: cups, reason: lm.name });
        this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} cobra +${cups}🪙.`, '#f59e0b');
      }
    }

    if (dice.length === 2 && !activeReceivedAnyCoins && this.hasGlobalLandmark('charterhouse')) {
      const lm = LANDMARKS.charterhouse;
      active.coins += 3;
      activeReceivedAnyCoins = true;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: 3, reason: lm.name });
      this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} recibe +3🪙 al no cobrar nada.`, '#f59e0b');
    }

    // Zero-coin welfare rule (+1 coin, or +3 if Ayuntamiento de Bilbao built!)
    if (active.coins === 0) {
      const aid = this.hasGlobalLandmark('city_hall') ? 3 : 1;
      active.coins += aid;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: aid, reason: 'Ayuda Municipal' });
      this.pushLog(`⚖️ ${active.name} tenía 0🪙 y recibe +${aid}🪙 del Ayuntamiento.`, '#94a3b8');
    }

    this.phase = needsSwap ? 'swap_decision' : 'buy';
  }

  // === BUSINESS CENTER SWAP ===

  performSwap(playerId, myCardId, targetSeat, theirCardId, skip = false) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId || this.phase !== 'swap_decision') {
      return { ok: false, error: 'No hay un intercambio pendiente.' };
    }

    if (!skip) {
      const target = this.players[targetSeat];
      if (!target || target.seatIndex === active.seatIndex) {
        return { ok: false, error: 'Rival no válido.' };
      }
      if (!active.establishments[myCardId] || !target.establishments[theirCardId]) {
        return { ok: false, error: 'Carta no disponible para intercambiar.' };
      }
      if (ESTABLISHMENTS[myCardId]?.color === 'purple' || ESTABLISHMENTS[theirCardId]?.color === 'purple') {
        return { ok: false, error: 'No puedes intercambiar Grandes Emblemas morados.' };
      }

      active.establishments[myCardId] -= 1;
      if (active.establishments[myCardId] <= 0) delete active.establishments[myCardId];
      target.establishments[theirCardId] -= 1;
      if (target.establishments[theirCardId] <= 0) delete target.establishments[theirCardId];

      active.establishments[theirCardId] = (active.establishments[theirCardId] || 0) + 1;
      target.establishments[myCardId] = (target.establishments[myCardId] || 0) + 1;

      this.emitEvent('card_swapped', {
        seatA: active.seatIndex,
        cardA: myCardId,
        seatB: target.seatIndex,
        cardB: theirCardId
      });
      this.pushLog(
        `🏢 ${active.name} cambió ${ESTABLISHMENTS[myCardId].name} por ${ESTABLISHMENTS[theirCardId].name} de ${target.name}.`,
        '#a855f7'
      );
    }

    this.phase = 'buy';
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === BUYING ESTABLISHMENTS OR LANDMARKS ===

  buyCard(playerId, rowKey, cardId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'buy' && this.phase !== 'setup_buy') {
      return { ok: false, error: 'No es fase de construcción.' };
    }

    if (this.phase === 'setup_buy' && rowKey === 'landmarks') {
      return { ok: false, error: 'En las rondas iniciales solo puedes comprar establecimientos (1–6 o 7–12).' };
    }

    const row = this.market[rowKey];
    if (!row) return { ok: false, error: 'Fila de mercado inválida.' };
    const slotIdx = row.findIndex((s) => s.cardId === cardId);
    if (slotIdx === -1) return { ok: false, error: 'Esa carta ya no está en el mercado.' };

    if (rowKey === 'landmarks') {
      const lm = LANDMARKS[cardId];
      const cost = getLandmarkCost(cardId, active.landmarks.length);
      if (active.coins < cost) return { ok: false, error: `Necesitas ${cost} monedas para este monumento.` };

      active.coins -= cost;
      active.landmarks.push(cardId);
      row.splice(slotIdx, 1);
      this.refillMarketRow('landmarks');

      this.emitEvent('coin_transfer', { fromSeat: active.seatIndex, toSeat: -1, amount: cost, reason: lm.name });
      this.emitEvent('card_built', { seat: active.seatIndex, cardId, isLandmark: true });
      this.pushLog(`🏛️ ¡${active.name} construyó el monumento ${lm.emoji} ${lm.name} (${cost}🪙)!`, '#facc15');

      // Apply instant landmark effects
      this.applyInstantLandmark(active, cardId);

      // Check victory conditions!
      if (cardId === 'launch_pad') {
        this.finishGame(active.seatIndex, `¡${active.name} inauguró el ${lm.emoji} ${lm.name} y ganó al instante!`);
        return { ok: true };
      }
      if (active.landmarks.length >= 3) {
        this.finishGame(active.seatIndex, `🏆 ¡${active.name} completó 3 Monumentos y conquista Machi Bilbao!`);
        return { ok: true };
      }

      this.advanceTurn(true);
      return { ok: true };
    }

    // Regular Establishment purchase
    const card = ESTABLISHMENTS[cardId];
    if (!card) return { ok: false, error: 'Establecimiento inválido.' };
    if (active.coins < card.cost) return { ok: false, error: `Necesitas ${card.cost} monedas.` };

    active.coins -= card.cost;
    active.establishments[cardId] = (active.establishments[cardId] || 0) + 1;

    row[slotIdx].count -= 1;
    if (row[slotIdx].count <= 0) {
      row.splice(slotIdx, 1);
      this.refillMarketRow(rowKey);
    }

    this.emitEvent('coin_transfer', { fromSeat: active.seatIndex, toSeat: -1, amount: card.cost, reason: card.name });
    this.emitEvent('card_built', { seat: active.seatIndex, cardId, isLandmark: false });
    this.pushLog(`🏗️ ${active.name} construyó ${card.emoji} ${card.name} (${card.cost}🪙).`, active.color);

    this.advanceTurn(true);
    return { ok: true };
  }

  passBuy(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'buy' && this.phase !== 'setup_buy') {
      return { ok: false, error: 'No puedes pasar ahora.' };
    }

    if (this.phase === 'buy' && this.hasGlobalLandmark('airport')) {
      const lm = LANDMARKS.airport;
      active.coins += 5;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: 5, reason: lm.name });
      this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} no construyó y cobra +5🪙.`, '#f59e0b');
    } else {
      this.pushLog(`⏭️ ${active.name} ahorra sus monedas.`, '#94a3b8');
    }

    this.advanceTurn(false);
    return { ok: true };
  }

  applyInstantLandmark(active, landmarkId) {
    const lm = LANDMARKS[landmarkId];
    if (landmarkId === 'loan_office') {
      active.coins += 6;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: 6, reason: lm.name });
      this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} recibe +6🪙.`, '#f59e0b');
    } else if (landmarkId === 'tv_station') {
      const rivals = this.players.filter((p) => p.seatIndex !== active.seatIndex);
      rivals.sort((a, b) => b.coins - a.coins);
      const richest = rivals[0];
      if (richest && richest.coins > 0) {
        const stolen = Math.min(richest.coins, 5);
        richest.coins -= stolen;
        active.coins += stolen;
        this.emitEvent('coin_transfer', { fromSeat: richest.seatIndex, toSeat: active.seatIndex, amount: stolen, reason: lm.name });
        this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} robó ${stolen}🪙 a ${richest.name}.`, '#f59e0b');
      }
    } else if (landmarkId === 'museum') {
      const totalLM = this.players.reduce((acc, p) => acc + p.landmarks.length, 0);
      const gain = totalLM * 3;
      active.coins += gain;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: gain, reason: lm.name });
      this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} recibe +${gain}🪙.`, '#f59e0b');
    } else if (landmarkId === 'park') {
      const total = this.players.reduce((acc, p) => acc + p.coins, 0);
      const share = Math.ceil(total / this.players.length);
      for (const p of this.players) {
        p.coins = share;
      }
      this.pushLog(`${lm.emoji} ${lm.name}: todas las monedas se repartieron por igual (${share}🪙 cada uno).`, '#10b981');
    } else if (landmarkId === 'publisher') {
      let totalTaken = 0;
      for (const rival of this.players) {
        if (rival.seatIndex === active.seatIndex) continue;
        const due = this.countIcon(rival, 'bread') + this.countIcon(rival, 'cup');
        const paid = Math.min(rival.coins, due);
        if (paid > 0) {
          rival.coins -= paid;
          active.coins += paid;
          totalTaken += paid;
          this.emitEvent('coin_transfer', { fromSeat: rival.seatIndex, toSeat: active.seatIndex, amount: paid, reason: lm.name });
        }
      }
      if (totalTaken > 0) {
        this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} recaudó ${totalTaken}🪙 de los rivales.`, '#f59e0b');
      }
    } else if (landmarkId === 'exhibit_hall') {
      const uniqueTypes = Object.keys(active.establishments).length;
      const gain = uniqueTypes * 2;
      if (gain > 0) {
        active.coins += gain;
        this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: gain, reason: lm.name });
        this.pushLog(`${lm.emoji} ${lm.name}: ${active.name} gana +${gain}🪙.`, '#f59e0b');
      }
    }
  }

  advanceTurn() {
    const active = this.currentPlayer();

    if (this.phase === 'setup_buy') {
      this.setupTurnsTaken += 1;
      const totalSetupTurns = this.players.length * SETUP_ROUNDS;
      if (this.setupTurnsTaken >= totalSetupTurns) {
        this.turnIndex = 0;
        this.phase = 'roll';
        this.rerollUsed = false;
        this.extraTurnPending = false;
        this.pushLog(`🔔 ¡Fin de construcción inicial! Empieza el juego: turno de ${this.currentPlayer().name}.`, '#38bdf8');
      } else {
        this.turnIndex = (this.turnIndex + 1) % this.players.length;
        this.setupRound = Math.floor(this.setupTurnsTaken / this.players.length) + 1;
      }
      this.lastActivity = Date.now();
      return;
    }

    // Metro Bilbao (Fosterito) passive income at end of own turn
    if (this.playerHasLandmark(active, 'tech_startup')) {
      const lm = LANDMARKS.tech_startup;
      active.coins += 2;
      this.emitEvent('coin_transfer', { fromSeat: -1, toSeat: active.seatIndex, amount: 2, reason: lm.name });
    }

    if (this.extraTurnPending) {
      this.extraTurnPending = false;
      this.rerollUsed = false;
      this.phase = 'roll';
      this.pushLog(`🎡 ¡Turno extra para ${active.name}!`, active.color);
    } else {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.turnNumber += 1;
      this.rerollUsed = false;
      this.phase = 'roll';
    }
    this.lastActivity = Date.now();
  }

  finishGame(seatIndex, reason) {
    this.phase = 'finished';
    this.winnerSeat = seatIndex;
    this.winReason = reason;
    this.pushLog(reason, '#facc15');
    this.emitEvent('victory', { winnerSeat: seatIndex, reason });
  }

  // === SMART AI BOT TURN STEP ===

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    if (this.phase === 'setup_buy') {
      // Buy best affordable 1-6 starter card (prefer variety & cheap engines)
      const candidates = [...this.market.low, ...this.market.high]
        .map((s) => ({ ...s, card: ESTABLISHMENTS[s.cardId], rowKey: ESTABLISHMENTS[s.cardId].deck }))
        .filter((s) => s.card.cost <= active.coins)
        .sort((a, b) => {
          if (diff === 'hard') return this.scoreCardForAI(active, b.card) - this.scoreCardForAI(active, a.card);
          const score = (c) => (c.deck === 'low' ? 10 : 3) + c.rolls.length * 4 - c.cost;
          return score(b.card) - score(a.card);
        });
      if (candidates.length > 0) {
        const pick = diff === 'easy' ? candidates[Math.floor(Math.random() * Math.min(3, candidates.length))] : candidates[0];
        this.buyCard(active.id, pick.rowKey, pick.cardId);
      } else {
        this.passBuy(active.id);
      }
      return true;
    }

    if (this.phase === 'roll') {
      const diceChoice = this.chooseBestDiceCount(active);
      this.rollDice(active.id, diceChoice);
      return true;
    }

    if (this.phase === 'reroll_decision') {
      const sum = this.lastRoll.sum;
      if (diff === 'hard') {
        const net = this.estimateRollNetForAI(active, sum);
        if (net < 2) {
          this.rollDice(active.id, this.chooseBestDiceCount(active));
        } else {
          this.keepRoll(active.id);
        }
        return true;
      }
      const triggersMine = Object.keys(active.establishments).some((id) => {
        const c = ESTABLISHMENTS[id];
        return c && c.color !== 'red' && c.rolls.includes(sum);
      });
      if (!triggersMine && (diff !== 'easy' || Math.random() < 0.6)) {
        this.rollDice(active.id, this.chooseBestDiceCount(active));
      } else {
        this.keepRoll(active.id);
      }
      return true;
    }

    if (this.phase === 'swap_decision') {
      if (diff === 'easy' && Math.random() < 0.45) {
        this.performSwap(active.id, null, null, null, true);
        return true;
      }
      const myIds = Object.keys(active.establishments)
        .filter((id) => ESTABLISHMENTS[id]?.color !== 'purple')
        .sort((a, b) =>
          diff === 'hard'
            ? this.scoreCardForAI(active, ESTABLISHMENTS[a]) - this.scoreCardForAI(active, ESTABLISHMENTS[b])
            : ESTABLISHMENTS[a].cost - ESTABLISHMENTS[b].cost
        );
      let bestTarget = null;
      let bestTargetVal = -Infinity;
      for (const r of this.players) {
        if (r.seatIndex === active.seatIndex) continue;
        const leaderBias = diff === 'hard' ? r.landmarks.length * 4 + (r.coins >= 10 ? 2 : 0) : 0;
        for (const id of Object.keys(r.establishments)) {
          if (ESTABLISHMENTS[id]?.color === 'purple') continue;
          const val = (diff === 'hard' ? this.scoreCardForAI(active, ESTABLISHMENTS[id]) : ESTABLISHMENTS[id].cost) + leaderBias;
          if (val > bestTargetVal) {
            bestTargetVal = val;
            bestTarget = { seat: r.seatIndex, cardId: id };
          }
        }
      }
      const myWorstVal = myIds[0]
        ? diff === 'hard'
          ? this.scoreCardForAI(active, ESTABLISHMENTS[myIds[0]])
          : ESTABLISHMENTS[myIds[0]].cost
        : Infinity;
      if (myIds[0] && bestTarget && bestTargetVal > myWorstVal) {
        this.performSwap(active.id, myIds[0], bestTarget.seat, bestTarget.cardId, false);
      } else {
        this.performSwap(active.id, null, null, null, true);
      }
      return true;
    }

    if (this.phase === 'buy') {
      const lmPriority = { launch_pad: 100, amusement_park: 40, airport: 34, radio_tower: 28, harbor: 22, city_hall: 18 };
      const affordableLM = this.market.landmarks
        .map((s) => ({ id: s.cardId, cost: getLandmarkCost(s.cardId, active.landmarks.length) }))
        .filter((s) => s.cost <= active.coins)
        .sort((a, b) => {
          if (a.id === 'launch_pad') return -1;
          if (b.id === 'launch_pad') return 1;
          if (diff === 'hard') return (lmPriority[b.id] || 10) - (lmPriority[a.id] || 10) || a.cost - b.cost;
          return a.cost - b.cost;
        });

      // On easy, occasionally buy an establishment instead of rushing a landmark
      if (affordableLM.length > 0 && (diff !== 'easy' || active.landmarks.length >= 2 || Math.random() < 0.72)) {
        this.buyCard(active.id, 'landmarks', affordableLM[0].id);
        return true;
      }

      const cheapestLM = Math.min(
        ...this.market.landmarks.map((s) => getLandmarkCost(s.cardId, active.landmarks.length))
      );
      const estCount = Object.values(active.establishments).reduce((a, b) => a + b, 0);
      if (diff === 'hard') {
        if ((active.coins >= cheapestLM - 5 && this.hasGlobalLandmark('airport')) || (active.coins >= cheapestLM - 4 && estCount >= 5)) {
          this.passBuy(active.id);
          return true;
        }
      } else if (diff === 'normal' && active.coins >= cheapestLM - 4 && this.hasGlobalLandmark('airport')) {
        this.passBuy(active.id);
        return true;
      }

      const pool = [
        ...this.market.low.map((s) => ({ rowKey: 'low', cardId: s.cardId, card: ESTABLISHMENTS[s.cardId] })),
        ...this.market.high.map((s) => ({ rowKey: 'high', cardId: s.cardId, card: ESTABLISHMENTS[s.cardId] }))
      ].filter((s) => s.card.cost <= active.coins);

      if (pool.length > 0 && (diff === 'easy' || active.coins < cheapestLM - 3 || estCount < 5)) {
        pool.sort((a, b) => this.scoreCardForAI(active, b.card) - this.scoreCardForAI(active, a.card));
        const pick = diff === 'easy' ? pool[Math.floor(Math.random() * Math.min(4, pool.length))] : pool[0];
        this.buyCard(active.id, pick.rowKey, pick.cardId);
      } else {
        this.passBuy(active.id);
      }
      return true;
    }

    return false;
  }

  estimateRollNetForAI(player, n) {
    let v = 0;
    for (const [id, qty] of Object.entries(player.establishments)) {
      const c = ESTABLISHMENTS[id];
      if (!c || c.color === 'red' || !c.rolls.includes(n)) continue;
      v += (c.effect.amount || 3) * qty;
    }
    for (const r of this.players) {
      if (r.seatIndex === player.seatIndex) continue;
      for (const [id, qty] of Object.entries(r.establishments)) {
        const c = ESTABLISHMENTS[id];
        if (c?.color === 'red' && c.rolls.includes(n)) v -= c.effect.amount * qty;
      }
    }
    return v;
  }

  chooseBestDiceCount(player) {
    const diff = this.aiDifficulty || 'normal';
    let ev1 = 0;
    let ev2 = 0;
    const prob2 = { 2: 1 / 36, 3: 2 / 36, 4: 3 / 36, 5: 4 / 36, 6: 5 / 36, 7: 6 / 36, 8: 5 / 36, 9: 4 / 36, 10: 3 / 36, 11: 2 / 36, 12: 1 / 36 };

    for (let r = 1; r <= 6; r++) ev1 += this.estimateRollNetForAI(player, r) / 6;
    for (let r = 2; r <= 12; r++) ev2 += this.estimateRollNetForAI(player, r) * prob2[r];
    if (this.hasGlobalLandmark('amusement_park')) ev2 += diff === 'hard' ? 1.2 : 0.8;
    const optimal = ev2 > ev1 + 0.15 ? 2 : 1;
    if (diff === 'easy' && Math.random() < 0.22) return optimal === 2 ? 1 : 2;
    return optimal;
  }

  scoreCardForAI(player, card) {
    const diff = this.aiDifficulty || 'normal';
    const playerCount = Math.max(2, this.players.length);
    let s = (card.effect.amount || 3) * card.rolls.length - card.cost * 0.45;
    if (card.color === 'blue') s += diff === 'hard' ? 1.4 * playerCount : 2.2;
    if (card.color === 'red' && diff === 'hard') s += 0.9 * (playerCount - 1);
    if (card.id === 'winery') s += ((player.establishments.vineyard || 0) + (player.establishments.apple_orchard || 0)) * 4;
    if (card.id === 'furniture_factory') s += this.countIcon(player, 'gear') * 4.5;
    if (card.id === 'flower_shop') s += (player.establishments.flower_garden || 0) * 4;
    if (card.id === 'fruit_market') s += this.countIcon(player, 'wheat') * 2.5;
    if (card.id === 'food_warehouse') s += this.countIcon(player, 'cup') * 2.5;
    const noise = diff === 'hard' ? 0.15 : diff === 'easy' ? 4.5 : 1.2;
    return s + Math.random() * noise;
  }

  // === LOGGING, CHAT & SERIALIZATION ===

  pushLog(text, color = '#38bdf8') {
    this.log.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      color
    });
    if (this.log.length > 30) this.log.length = 30;
  }

  addChat(playerId, text) {
    const p = this.getPlayerById(playerId);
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

  getState() {
    return {
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      setupRound: this.setupRound,
      setupTotalRounds: SETUP_ROUNDS,
      turnNumber: this.turnNumber,
      lastRoll: this.lastRoll,
      rerollUsed: this.rerollUsed,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      deckCounts: {
        low: this.decks.low.length,
        high: this.decks.high.length,
        landmarks: this.decks.landmarks.length
      },
      market: this.market,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected !== false,
        coins: p.coins,
        establishments: p.establishments,
        landmarks: p.landmarks
      })),
      log: this.log.slice(0, 16),
      chat: this.chat
    };
  }
}
