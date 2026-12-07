import {
  DOW_LOCATIONS,
  DOW_EXTERIOR_IDS,
  DOW_ITEM_TYPES,
  DOW_SURVIVORS,
  DOW_MAIN_OBJECTIVES,
  DOW_SECRET_OBJECTIVES,
  DOW_BETRAYER_OBJECTIVES,
  DOW_CRISES,
  DOW_CROSSROADS,
  DOW_SEAT_COLORS
} from '../shared/dowCards.js';

const AI_NAMES = ['Bot Rick', 'Bot Ellie', 'Bot Joel', 'Bot Michonne'];
const DISCONNECT_GRACE_MS = 3 * 60 * 1000;

let nextCardUid = 1;
function makeCard(type) {
  return { uid: `dow-c-${nextCardUid++}`, type };
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function rollD6() {
  return Math.floor(Math.random() * 6) + 1;
}

// Official 12-sided Exposure Die: 6 blank, 3 wound, 2 frostbite, 1 instant bite!
function rollExposureDie() {
  const r = Math.floor(Math.random() * 12);
  if (r < 6) return 'blank';
  if (r < 9) return 'wound';
  if (r < 11) return 'frostbite';
  return 'bite';
}

function buildLocationDeck(locId) {
  const weights = {
    police: ['weapon', 'weapon', 'weapon', 'weapon', 'weapon', 'tool', 'fuel', 'food', 'medicine', 'junk', 'junk', 'weapon'],
    grocery: ['food', 'food', 'food', 'food', 'food', 'food', 'medicine', 'tool', 'junk', 'junk', 'fuel', 'food'],
    hospital: ['medicine', 'medicine', 'medicine', 'medicine', 'medicine', 'food', 'tool', 'junk', 'junk', 'medicine', 'weapon', 'medicine'],
    gas: ['fuel', 'fuel', 'fuel', 'fuel', 'fuel', 'tool', 'tool', 'food', 'weapon', 'junk', 'junk', 'fuel'],
    school: ['tool', 'tool', 'tool', 'tool', 'food', 'food', 'medicine', 'weapon', 'fuel', 'junk', 'junk', 'tool'],
    library: ['food', 'medicine', 'weapon', 'fuel', 'tool', 'food', 'medicine', 'weapon', 'fuel', 'tool', 'junk', 'junk']
  };
  return shuffle((weights[locId] || weights.library).map((t) => makeCard(t)));
}

export class DeadOfWinterGame {
  constructor(roomId, isPublic = false) {
    this.gameType = 'deadofwinter';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.phase = 'lobby'; // lobby | playing | crossroad_choice | round_summary | finished
    this.players = [];
    this.hostPlayerId = null;

    this.mainObjective = DOW_MAIN_OBJECTIVES[0];
    this.round = 1;
    this.maxRounds = 5;
    this.morale = 6;
    this.foodSupply = 4;
    this.waste = 0;
    this.totalKills = 0;
    this.turnIndex = 0;
    this.turnsTakenThisRound = 0;

    this.locations = {}; // locId -> { zombies, barricades, deck }
    this.currentCrisis = null;
    this.crisisContributions = []; // [{ playerId, type }] — kept secret!
    this.activeCrossroad = null; // { card, playerId, survivorId, locId }
    this.crossroadTriggeredThisRound = false;
    this.usedCrossroadIds = new Set();

    this.lastExposure = null;
    this.lastColonyReport = null;
    this.winnerSeats = [];
    this.winnerSeat = null;
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
    this.lastActivity = Date.now();
  }

  // === LOBBY & RECONNECT ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    const cleanName = String(name || 'Superviviente').trim().slice(0, 18) || 'Superviviente';
    const token = sessionToken ? String(sessionToken).slice(0, 64) : null;

    if (token) {
      const existing = this.players.find((p) => !p.isAI && p.sessionToken === token);
      if (existing) {
        const wasHost = this.hostPlayerId === existing.id;
        const oldId = existing.id;
        existing.id = playerId;
        existing.connected = true;
        existing.disconnectedAt = null;
        if (cleanName) existing.name = cleanName;
        if (wasHost) this.hostPlayerId = playerId;
        if (this.activeCrossroad?.playerId === oldId) this.activeCrossroad.playerId = playerId;
        for (const c of this.crisisContributions) {
          if (c.playerId === oldId) c.playerId = playerId;
        }
        this.pushLog(`🔄 ${existing.name} ha vuelto a la Colonia.`, existing.color);
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) {
        return { ok: false, error: 'La partida de Dead of Winter ya está llena.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = token;
      aiSeat.name = cleanName;
      aiSeat.color = color || aiSeat.color;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      this.pushLog(`❄️ ${cleanName} toma el relevo de un Bot en la Colonia.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex };
    }

    if (this.players.length >= 5) {
      return { ok: false, error: 'La Colonia está llena (máximo 5 jugadores).' };
    }

    const seatIndex = this.players.length;
    const assignedColor = color || DOW_SEAT_COLORS[seatIndex % DOW_SEAT_COLORS.length];
    this.players.push({
      id: playerId,
      seatIndex,
      sessionToken: token,
      name: cleanName,
      color: assignedColor,
      isAI: false,
      connected: true,
      disconnectedAt: null,
      survivors: [],
      hand: [],
      dice: [],
      objective: null,
      contributedThisRound: false
    });
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.pushLog(`❄️ ${cleanName} se refugió en la Colonia.`, assignedColor);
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
          this.pushLog(`🤖 ${p.name} asumió el mando por desconexión.`, p.color);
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

  // === START GAME & ROUND SETUP ===

  startGame(requestingPlayerId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La partida ya está en marcha.' };
    }
    if (this.hostPlayerId && requestingPlayerId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la expedición.' };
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
        id: `ai-dow-${seatIndex}-${Date.now()}`,
        seatIndex,
        sessionToken: null,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DOW_SEAT_COLORS[seatIndex % DOW_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        survivors: [],
        hand: [],
        dice: [],
        objective: null,
        contributedThisRound: false
      });
    }

    // Choose Main Objective
    this.mainObjective = DOW_MAIN_OBJECTIVES[Math.floor(Math.random() * DOW_MAIN_OBJECTIVES.length)];
    this.round = 1;
    this.maxRounds = this.mainObjective.rounds;
    this.morale = this.mainObjective.startMorale;
    this.foodSupply = this.players.length + 1;
    this.waste = 0;
    this.totalKills = 0;
    this.usedCrossroadIds = new Set();
    this.lastExposure = null;
    this.lastColonyReport = null;
    this.winnerSeats = [];
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];

    // Initialize Locations
    this.locations = {
      colony: { zombies: 2, barricades: 1, deck: [] }
    };
    for (const locId of DOW_EXTERIOR_IDS) {
      this.locations[locId] = {
        zombies: 1,
        barricades: 0,
        deck: buildLocationDeck(locId)
      };
    }

    // Build Secret Objectives Pool (Official Dead of Winter: N*2 non-betrayer + 1 betrayer in 3+ players!)
    const nonBetrayers = shuffle(DOW_SECRET_OBJECTIVES);
    const pool = nonBetrayers.slice(0, this.players.length);
    if (this.players.length >= 3) {
      const betrayer = DOW_BETRAYER_OBJECTIVES[Math.floor(Math.random() * DOW_BETRAYER_OBJECTIVES.length)];
      // Replace 1 slot with a 65% chance of including a betrayer in the game (just like N+1 shuffled deck)
      if (Math.random() < 0.65) {
        pool[pool.length - 1] = betrayer;
      }
    }
    const dealtObjectives = shuffle(pool);

    // Deal 2 unique Survivors + 4 starting items + 1 Secret Objective per player
    const survPool = shuffle(DOW_SURVIVORS);
    const starterTypes = ['food', 'medicine', 'weapon', 'fuel', 'tool'];

    this.players.forEach((p, idx) => {
      p.seatIndex = idx;
      const s1 = survPool.pop();
      const s2 = survPool.pop();
      p.survivors = [s1, s2].map((s) => ({
        ...s,
        location: 'colony',
        wounds: 0,
        frostbite: 0,
        alive: true,
        movedThisRound: false
      }));
      p.hand = [
        makeCard(starterTypes[idx % starterTypes.length]),
        makeCard(starterTypes[(idx + 1) % starterTypes.length]),
        makeCard(starterTypes[(idx + 2) % starterTypes.length]),
        makeCard('food')
      ];
      p.objective = dealtObjectives[idx];
      p.contributedThisRound = false;
    });

    this.setupRound();
    this.pushLog(`❄️ ¡Comienza Dead of Winter! Objetivo: ${this.mainObjective.emoji} ${this.mainObjective.name}.`, '#38bdf8');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  setupRound() {
    this.currentCrisis = DOW_CRISES[(this.round - 1 + Math.floor(Math.random() * DOW_CRISES.length)) % DOW_CRISES.length];
    this.crisisContributions = [];
    this.activeCrossroad = null;
    this.crossroadTriggeredThisRound = false;
    this.turnIndex = 0;
    this.turnsTakenThisRound = 0;

    for (const p of this.players) {
      p.contributedThisRound = false;
      // If a player lost all survivors, recruit a new survivor in Colony
      if (!p.survivors.some((s) => s.alive)) {
        const spare = DOW_SURVIVORS[Math.floor(Math.random() * DOW_SURVIVORS.length)];
        p.survivors.push({
          ...spare,
          id: `${spare.id}-${this.round}`,
          location: 'colony',
          wounds: 0,
          frostbite: 0,
          alive: true,
          movedThisRound: false
        });
        this.pushLog(`🆘 Un nuevo superviviente (${spare.emoji} ${spare.name}) se une al grupo de ${p.name}.`, p.color);
      }

      for (const s of p.survivors) {
        s.movedThisRound = false;
      }
      const aliveCount = p.survivors.filter((s) => s.alive).length;
      p.dice = Array.from({ length: 1 + aliveCount }, () => rollD6());
    }

    this.phase = 'playing';
    this.pushLog(
      `⚠️ Ronda ${this.round}/${this.maxRounds} · Crisis: ${this.currentCrisis.emoji} ${this.currentCrisis.name} (meta: ${this.players.length} cartas).`,
      '#f59e0b'
    );
    this.applyStartOfTurnFrostbite();
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  applyStartOfTurnFrostbite() {
    const active = this.currentPlayer();
    if (!active) return;
    for (const s of active.survivors) {
      if (s.alive && s.frostbite > 0) {
        s.wounds += 1;
        this.pushLog(`🥶 ${s.name} sufre +1 herida por congelación.`, '#38bdf8');
        this.checkSurvivorDeath(active, s, 'congelación severa');
      }
    }
  }

  applyExposure(player, survivor, context) {
    const roll = rollExposureDie();
    this.lastExposure = { roll, survivorName: survivor.name, playerName: player.name, context };
    this.emitEvent('dow_exposure', { roll, seat: player.seatIndex, location: survivor.location });

    if (roll === 'blank') {
      this.pushLog(`❄️ Exposición (${survivor.name}): ¡Ileso!`, '#94a3b8');
    } else if (roll === 'wound') {
      survivor.wounds += 1;
      this.pushLog(`🩸 Exposición (${survivor.name}): ¡1 Herida! (${survivor.wounds + survivor.frostbite}/3)`, '#f87171');
      this.checkSurvivorDeath(player, survivor, 'sus heridas');
    } else if (roll === 'frostbite') {
      survivor.frostbite += 1;
      this.pushLog(`🥶 Exposición (${survivor.name}): ¡Congelación! (${survivor.wounds + survivor.frostbite}/3)`, '#38bdf8');
      this.checkSurvivorDeath(player, survivor, 'hipotermia');
    } else if (roll === 'bite') {
      this.pushLog(`🧟‍♂️ ¡MORDEDURA LETAL! ${survivor.name} fue mordido al ${context}...`, '#ef4444');
      survivor.wounds = 3;
      this.checkSurvivorDeath(player, survivor, 'una mordedura zombi');
    }
  }

  checkSurvivorDeath(player, survivor, cause) {
    if (!survivor.alive) return;
    if (survivor.wounds + survivor.frostbite >= 3) {
      survivor.alive = false;
      this.changeMorale(-1, `💀 ${survivor.name} (${player.name}) murió por ${cause} (-1 Moral)`);
    }
  }

  changeMorale(delta, reason) {
    this.morale = Math.max(0, Math.min(10, this.morale + delta));
    if (reason) this.pushLog(reason, delta < 0 ? '#ef4444' : '#4ade80');
    if (this.morale <= 0 && this.phase !== 'finished') {
      this.finishGame('morale_zero');
    }
  }

  maybeTriggerCrossroad(triggerType, player, survivor) {
    if (this.phase !== 'playing' || this.crossroadTriggeredThisRound || player.isAI) return false;
    const candidates = DOW_CROSSROADS.filter(
      (c) => c.trigger === triggerType && !this.usedCrossroadIds.has(c.id)
    );
    if (candidates.length === 0 || Math.random() > 0.55) return false;

    const card = candidates[Math.floor(Math.random() * candidates.length)];
    this.usedCrossroadIds.add(card.id);
    this.crossroadTriggeredThisRound = true;
    this.activeCrossroad = {
      card,
      playerId: player.id,
      survivorId: survivor.id,
      locId: survivor.location
    };
    this.phase = 'crossroad_choice';
    this.pushLog(`🔀 ¡ENCRUCIJADA! ${card.title} para ${player.name}.`, '#c084fc');
    return true;
  }

  // === PLAYER ACTIONS ===

  moveSurvivor(playerId, survivorId, targetLocId, useFuel = false) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Resuelve primero el evento actual.' };
    if (!DOW_LOCATIONS[targetLocId]) return { ok: false, error: 'Localización no válida.' };

    const surv = active.survivors.find((s) => s.id === survivorId && s.alive);
    if (!surv) return { ok: false, error: 'Superviviente no disponible.' };
    if (surv.location === targetLocId) return { ok: false, error: 'Ya está en esa localización.' };
    if (surv.movedThisRound) return { ok: false, error: `${surv.name} ya se movió en esta ronda.` };

    let safeTravel = false;
    if (useFuel) {
      const fIdx = active.hand.findIndex((c) => c.type === 'fuel');
      if (fIdx === -1) return { ok: false, error: 'No tienes Combustible ⛽ en tu mano.' };
      active.hand.splice(fIdx, 1);
      this.waste += 1;
      safeTravel = true;
    }

    surv.location = targetLocId;
    surv.movedThisRound = true;
    const loc = DOW_LOCATIONS[targetLocId];
    this.pushLog(
      `🏃 ${surv.emoji} ${surv.name} viajó a ${loc.emoji} ${loc.name}${safeTravel ? ' con ⛽ Combustible (viaje seguro)' : ''}.`,
      active.color
    );

    if (!safeTravel) {
      this.applyExposure(active, surv, `viajar a ${loc.name}`);
    }

    if (this.phase === 'playing' && surv.alive) {
      this.maybeTriggerCrossroad('move', active, surv);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  attackZombie(playerId, survivorId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes atacar ahora.' };

    const surv = active.survivors.find((s) => s.id === survivorId && s.alive);
    if (!surv) return { ok: false, error: 'Superviviente no disponible.' };

    const locState = this.locations[surv.location];
    if (!locState || locState.zombies <= 0) return { ok: false, error: 'No hay zombis en esta zona.' };

    const dIdx = Number(dieIndex);
    const dieVal = active.dice[dIdx];
    if (dieVal === undefined) return { ok: false, error: 'Selecciona un dado de acción.' };
    if (dieVal < surv.attack) {
      return { ok: false, error: `${surv.name} necesita un dado ≥ ${surv.attack} para atacar (elegiste ${dieVal}).` };
    }

    active.dice.splice(dIdx, 1);
    locState.zombies -= 1;
    this.totalKills += 1;
    this.emitEvent('dow_kill', { location: surv.location, seat: active.seatIndex });
    this.pushLog(
      `⚔️ ${surv.emoji} ${surv.name} eliminó 1 zombi en ${DOW_LOCATIONS[surv.location].name} (dado ${dieVal}).`,
      active.color
    );

    this.applyExposure(active, surv, 'luchar contra un zombi');

    if (this.phase === 'playing' && surv.alive) {
      if (this.checkImmediateMainObjectiveWin()) return { ok: true };
      this.maybeTriggerCrossroad('attack', active, surv);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  searchLocation(playerId, survivorId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes buscar ahora.' };

    const surv = active.survivors.find((s) => s.id === survivorId && s.alive);
    if (!surv) return { ok: false, error: 'Superviviente no disponible.' };
    if (surv.location === 'colony') return { ok: false, error: 'Muévete a un edificio exterior para buscar suministros.' };

    const locState = this.locations[surv.location];
    if (!locState || locState.deck.length === 0) return { ok: false, error: 'No quedan suministros en este edificio.' };

    const dIdx = Number(dieIndex);
    const dieVal = active.dice[dIdx];
    if (dieVal === undefined) return { ok: false, error: 'Selecciona un dado de acción.' };
    if (dieVal < surv.search) {
      return { ok: false, error: `${surv.name} necesita un dado ≥ ${surv.search} para buscar (elegiste ${dieVal}).` };
    }

    active.dice.splice(dIdx, 1);
    const drawn = locState.deck.pop();
    active.hand.push(drawn);
    this.pushLog(
      `🔍 ${surv.emoji} ${surv.name} registró ${DOW_LOCATIONS[surv.location].name} y encontró suministros (dado ${dieVal}).`,
      active.color
    );

    if (this.phase === 'playing') {
      this.maybeTriggerCrossroad('search', active, surv);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  buildBarricade(playerId, survivorId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };

    const surv = active.survivors.find((s) => s.id === survivorId && s.alive);
    if (!surv) return { ok: false, error: 'Superviviente no disponible.' };

    const locState = this.locations[surv.location];
    if (locState.barricades >= 4) return { ok: false, error: 'Esta zona ya tiene el máximo de 4 barricadas.' };

    const dIdx = Number(dieIndex);
    if (active.dice[dIdx] === undefined) return { ok: false, error: 'Selecciona un dado de acción.' };

    active.dice.splice(dIdx, 1);
    locState.barricades += 1;
    this.pushLog(`🧱 ${surv.emoji} ${surv.name} construyó una barricada en ${DOW_LOCATIONS[surv.location].name}.`, active.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  cleanWaste(playerId, survivorId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };

    const surv = active.survivors.find((s) => s.id === survivorId && s.alive);
    if (!surv || surv.location !== 'colony') return { ok: false, error: 'El superviviente debe estar en La Colonia.' };
    if (this.waste <= 0) return { ok: false, error: 'La Colonia ya está limpia de basura.' };

    const dIdx = Number(dieIndex);
    if (active.dice[dIdx] === undefined) return { ok: false, error: 'Selecciona un dado de acción.' };

    active.dice.splice(dIdx, 1);
    const removed = Math.min(3, this.waste);
    this.waste -= removed;
    this.pushLog(`🧹 ${surv.emoji} ${surv.name} limpió ${removed} de basura en La Colonia.`, active.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  useItemCard(playerId, cardUid, survivorId = null) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Acción no disponible ahora.' };

    const cIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada en tu mano.' };
    const card = active.hand[cIdx];

    if (card.type === 'food') {
      active.hand.splice(cIdx, 1);
      this.foodSupply += 1;
      this.waste += 1;
      this.pushLog(`🥫 ${active.name} añadió +1 Comida al suministro de la Colonia.`, '#4ade80');
    } else if (card.type === 'medicine') {
      const target =
        active.survivors.find((s) => s.id === survivorId && s.alive && (s.wounds > 0 || s.frostbite > 0)) ||
        active.survivors.find((s) => s.alive && (s.wounds > 0 || s.frostbite > 0));
      if (!target) return { ok: false, error: 'Ninguno de tus supervivientes tiene heridas ni congelación.' };
      active.hand.splice(cIdx, 1);
      if (target.frostbite > 0) target.frostbite -= 1;
      else target.wounds -= 1;
      this.waste += 1;
      this.pushLog(`💊 ${active.name} curó a ${target.name} con Medicina.`, '#4ade80');
    } else if (card.type === 'weapon') {
      const shooter =
        active.survivors.find((s) => s.id === survivorId && s.alive && this.locations[s.location].zombies > 0) ||
        active.survivors.find((s) => s.alive && this.locations[s.location].zombies > 0);
      if (!shooter) return { ok: false, error: 'Ninguno de tus supervivientes está junto a un zombi.' };
      active.hand.splice(cIdx, 1);
      this.locations[shooter.location].zombies -= 1;
      this.totalKills += 1;
      this.waste += 1;
      this.emitEvent('dow_kill', { location: shooter.location, seat: active.seatIndex });
      this.pushLog(`🔫 ${shooter.name} abatió 1 zombi con Arma sin exponerse!`, '#38bdf8');
      this.checkImmediateMainObjectiveWin();
    } else if (card.type === 'tool') {
      const builder =
        active.survivors.find((s) => s.id === survivorId && s.alive && this.locations[s.location].barricades < 4) ||
        active.survivors.find((s) => s.alive && this.locations[s.location].barricades < 4);
      if (!builder) return { ok: false, error: 'Tus zonas ya están al máximo de barricadas.' };
      active.hand.splice(cIdx, 1);
      this.locations[builder.location].barricades += 1;
      this.waste += 1;
      this.pushLog(`🔧 ${builder.name} montó 1 barricada gratis con Herramientas.`, '#facc15');
    } else {
      return { ok: false, error: 'Usa Combustible al mover o aporta esta carta en secreto a la Crisis.' };
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  contributeCrisis(playerId, cardUid) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'No puedes aportar a la crisis ahora.' };

    const cIdx = active.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const card = active.hand.splice(cIdx, 1)[0];

    this.crisisContributions.push({ playerId: active.id, type: card.type });
    active.contributedThisRound = true;
    this.pushLog(`📦 ${active.name} aportó 1 carta BOCA ABAJO a la Crisis (${this.crisisContributions.length} en total).`, '#f59e0b');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveCrossroad(playerId, choice) {
    if (this.phase !== 'crossroad_choice' || !this.activeCrossroad) {
      return { ok: false, error: 'No hay encrucijada activa.' };
    }
    if (this.activeCrossroad.playerId !== playerId) {
      return { ok: false, error: 'Solo el jugador activo decide esta encrucijada.' };
    }

    const active = this.players.find((p) => p.id === playerId);
    const { card, locId } = this.activeCrossroad;
    const opt = choice === 'B' ? card.optionB : card.optionA;

    if (opt.morale) this.changeMorale(opt.morale, `🔀 Encrucijada (${card.title}): ${opt.morale > 0 ? '+' : ''}${opt.morale} Moral.`);
    if (opt.food) this.foodSupply = Math.max(0, this.foodSupply + opt.food);
    if (opt.zombie && this.locations[locId]) this.locations[locId].zombies += opt.zombie;
    if (opt.colonyZombies) this.locations.colony.zombies += opt.colonyZombies;
    if (opt.barricade && this.locations[locId]) this.locations[locId].barricades = Math.min(4, this.locations[locId].barricades + 1);

    const randomPool = ['food', 'medicine', 'weapon', 'fuel', 'tool'];
    if (opt.drawItem === 'random2') {
      active.hand.push(makeCard(randomPool[Math.floor(Math.random() * 5)]), makeCard(randomPool[Math.floor(Math.random() * 5)]));
    } else if (opt.drawItem === 'med_food') {
      active.hand.push(makeCard('medicine'), makeCard('food'));
    } else if (opt.drawItem) {
      active.hand.push(makeCard(opt.drawItem));
    }

    this.activeCrossroad = null;
    if (this.phase !== 'finished') this.phase = 'playing';
    this.pushLog(`🔀 ${active.name} eligió: ${opt.label}`, '#c084fc');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurn(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Resuelve primero el evento activo.' };

    this.turnsTakenThisRound += 1;
    if (this.turnsTakenThisRound >= this.players.length) {
      this.resolveColonyPhase();
    } else {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      this.applyStartOfTurnFrostbite();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === COLONY PHASE ===

  resolveColonyPhase() {
    const report = { round: this.round, lines: [], crisis: null };

    // 1. Feed the Colony
    const colonySurvivors = this.players.reduce(
      (sum, p) => sum + p.survivors.filter((s) => s.alive && s.location === 'colony').length,
      0
    );
    const foodNeeded = Math.max(1, Math.ceil(colonySurvivors / 2));
    if (this.foodSupply >= foodNeeded) {
      this.foodSupply -= foodNeeded;
      report.lines.push(`🥫 Alimentación: consumidas ${foodNeeded} Comidas (quedan ${this.foodSupply}).`);
    } else {
      this.foodSupply = 0;
      this.changeMorale(-1, '🍽️ ¡Hambre en la Colonia! Faltó comida (-1 Moral).');
      report.lines.push('🍽️ ¡Faltó comida! La Colonia pierde -1 Moral.');
    }

    // 2. Check Waste
    if (this.waste >= 10) {
      this.changeMorale(-1, `🗑️ ¡Demasiada basura (${this.waste})! (-1 Moral).`);
      report.lines.push(`🗑️ Basura desbordada (${this.waste}): -1 Moral.`);
    }

    // 3. Reveal Secret Crisis Deck!
    const needType = this.currentCrisis.needType;
    const goal = this.players.length;
    let matching = 0;
    let sabotage = 0;
    for (const c of this.crisisContributions) {
      if (c.type === needType) matching += 1;
      else sabotage += 1;
    }
    const net = matching - sabotage;
    const passed = net >= goal;
    report.crisis = {
      name: this.currentCrisis.name,
      needType,
      goal,
      matching,
      sabotage,
      net,
      passed
    };

    if (passed) {
      if (net >= goal + 2) {
        this.changeMorale(1, `✨ ¡Crisis superada con creces (${net}/${goal})! +1 Moral.`);
        report.lines.push(`✅ Crisis "${this.currentCrisis.name}" superada (+1 Moral extra!).`);
      } else {
        this.pushLog(`✅ Crisis "${this.currentCrisis.name}" superada (${matching} válidas, ${sabotage} sabotaje).`, '#4ade80');
        report.lines.push(`✅ Crisis superada (${matching} válidas${sabotage > 0 ? `, ⚠️ ${sabotage} SABOTAJE!` : ''}).`);
      }
    } else {
      this.changeMorale(-2, `💥 ¡CRISIS FALLIDA (${net}/${goal}, ${sabotage} sabotaje)! -2 Moral.`);
      report.lines.push(`💥 Crisis fallida (${net}/${goal}${sabotage > 0 ? `, 🕵️ ¡${sabotage} SABOTAJE!` : ''}): -2 Moral.`);
    }

    // 4. Add Zombies to Colony & Occupied Locations
    if (this.phase !== 'finished') {
      const addZombiesTo = (locId, incoming) => {
        const loc = this.locations[locId];
        for (let i = 0; i < incoming; i++) {
          if (loc.barricades > 0) {
            loc.barricades -= 1;
            report.lines.push(`🧱 Una barricada frenó a un zombi en ${DOW_LOCATIONS[locId].name}.`);
          } else if (loc.zombies < DOW_LOCATIONS[locId].maxZombies) {
            loc.zombies += 1;
          } else {
            // Overrun! A survivor here dies!
            const victimPlayer = this.players.find((p) => p.survivors.some((s) => s.alive && s.location === locId));
            if (victimPlayer) {
              const victim = victimPlayer.survivors.find((s) => s.alive && s.location === locId);
              victim.wounds = 3;
              this.checkSurvivorDeath(victimPlayer, victim, `invasión zombi en ${DOW_LOCATIONS[locId].name}`);
              report.lines.push(`💀 ¡Invasión en ${DOW_LOCATIONS[locId].name}! Cayó ${victim.name}.`);
            }
          }
        }
      };

      addZombiesTo('colony', Math.max(1, Math.floor(colonySurvivors / 2)));
      for (const locId of DOW_EXTERIOR_IDS) {
        const present = this.players.reduce(
          (s, p) => s + p.survivors.filter((sv) => sv.alive && sv.location === locId).length,
          0
        );
        if (present > 0) addZombiesTo(locId, present);
      }
    }

    this.lastColonyReport = report;
    this.emitEvent('dow_colony_phase', report);

    if (this.phase === 'finished') return;

    // 5. Check Main Objective or Final Round
    if (this.isMainObjectiveMet() || this.round >= this.maxRounds) {
      this.finishGame(this.isMainObjectiveMet() ? 'main_objective' : 'out_of_rounds');
      return;
    }

    this.phase = 'round_summary';
  }

  continueNextRound() {
    if (this.phase !== 'round_summary') return { ok: false, error: 'No estamos esperando nueva ronda.' };
    this.round += 1;
    this.setupRound();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === OBJECTIVE & VICTORY CHECKS ===

  countTotalBarricades() {
    return Object.values(this.locations).reduce((sum, l) => sum + l.barricades, 0);
  }

  isMainObjectiveMet() {
    if (this.morale <= 0) return false;
    const obj = this.mainObjective;
    if (obj.id === 'samples') return this.totalKills >= obj.targetKills;
    if (obj.id === 'stockpile') return this.foodSupply >= 6;
    if (obj.id === 'fortress') return this.countTotalBarricades() >= obj.targetBarricades && this.morale >= 3;
    return false;
  }

  checkImmediateMainObjectiveWin() {
    if (this.mainObjective.id === 'samples' && this.totalKills >= this.mainObjective.targetKills) {
      this.finishGame('main_objective');
      return true;
    }
    return false;
  }

  isPersonalObjectiveMet(player, mainSucceeded) {
    const obj = player.objective;
    if (!obj) return false;
    const countItems =
      obj.needType === 'any'
        ? player.hand.length
        : player.hand.filter((c) => c.type === obj.needType).length;

    if (obj.isBetrayer) {
      return this.morale <= 0 && countItems >= obj.needCount;
    }
    return mainSucceeded && countItems >= obj.needCount;
  }

  finishGame(reasonCode) {
    const mainSucceeded = reasonCode === 'main_objective' || (reasonCode === 'out_of_rounds' && this.isMainObjectiveMet());
    const winners = this.players.filter((p) => this.isPersonalObjectiveMet(p, mainSucceeded));
    this.winnerSeats = winners.map((w) => w.seatIndex);
    this.winnerSeat = winners[0]?.seatIndex ?? null;

    if (reasonCode === 'morale_zero') {
      const betrayerWinners = winners.filter((w) => w.objective?.isBetrayer);
      this.winReason =
        betrayerWinners.length > 0
          ? `🕵️ ¡La Moral cayó a 0! El TRAIDOR ${betrayerWinners.map((b) => b.name).join(' & ')} cumplió su oscuro plan y gana la partida!`
          : '💀 La Moral de la Colonia cayó a 0. El invierno y los zombis vencen a todos...';
    } else if (mainSucceeded) {
      this.winReason =
        winners.length > 0
          ? `🏆 ¡Objetivo Principal cumplido! Ganan: ${winners.map((w) => w.name).join(', ')} (cumplieron su misión secreta).`
          : '❄️ ¡La Colonia cumplió el Objetivo Principal, pero nadie completó su objetivo secreto!';
    } else {
      this.winReason = '⏳ Se agotaron las rondas sin completar el Objetivo Principal. ¡El invierno vence!';
    }

    this.phase = 'finished';
    this.pushLog(this.winReason, mainSucceeded ? '#4ade80' : '#ef4444');
  }

  // === SMART AI BOTS (LOYAL & BETRAYER!) ===

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    const isBetrayer = Boolean(active.objective?.isBetrayer);
    const alive = active.survivors.filter((s) => s.alive);
    const surv = alive[0];

    if (surv) {
      // 1. Contribute to Crisis (once per round)
      if (!active.contributedThisRound && active.hand.length > 0) {
        const need = this.currentCrisis.needType;
        if (isBetrayer) {
          // Subtle sabotage! Drop a non-matching card if we have one
          const bad = active.hand.find((c) => c.type !== need && c.type !== active.objective.needType);
          if (bad) {
            this.contributeCrisis(active.id, bad.uid);
            return true;
          }
        } else {
          const good = active.hand.find((c) => c.type === need);
          if (good) {
            this.contributeCrisis(active.id, good.uid);
            return true;
          }
        }
      }

      // 2. Loyal bot feeds colony if food is critically low
      if (!isBetrayer && this.foodSupply <= 2) {
        const foodCard = active.hand.find((c) => c.type === 'food');
        if (foodCard) {
          this.useItemCard(active.id, foodCard.uid, surv.id);
          return true;
        }
      }

      // 3. Use action dice!
      if (active.dice.length > 0) {
        // Attack zombie in current location if die is high enough
        if (this.locations[surv.location].zombies > 0) {
          const dIdx = active.dice.findIndex((v) => v >= surv.attack);
          if (dIdx !== -1 && (!isBetrayer || Math.random() < 0.4)) {
            this.attackZombie(active.id, surv.id, dIdx);
            return true;
          }
        }
        // Move to an exterior location to search for needed items
        if (!surv.movedThisRound && surv.location === 'colony') {
          const wanted = active.objective?.needType;
          const targetMap = { weapon: 'police', food: 'grocery', medicine: 'hospital', fuel: 'gas', tool: 'school' };
          const targetLoc = targetMap[wanted] || DOW_EXTERIOR_IDS[Math.floor(Math.random() * DOW_EXTERIOR_IDS.length)];
          const hasFuel = active.hand.some((c) => c.type === 'fuel');
          this.moveSurvivor(active.id, surv.id, targetLoc, hasFuel);
          return true;
        }
        // Search if in exterior location
        if (surv.location !== 'colony' && this.locations[surv.location].deck.length > 0) {
          const dIdx = active.dice.findIndex((v) => v >= surv.search);
          if (dIdx !== -1) {
            this.searchLocation(active.id, surv.id, dIdx);
            return true;
          }
        }
        // Build barricade if loyal
        if (!isBetrayer && this.locations[surv.location].barricades < 3) {
          this.buildBarricade(active.id, surv.id, 0);
          return true;
        }
      }
    }

    this.endTurn(active.id);
    return true;
  }

  // === LOG, CHAT & PRIVATE STATE SERIALIZATION ===

  pushLog(text, color = '#38bdf8') {
    this.log.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      color
    });
    if (this.log.length > 35) this.log.length = 35;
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

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    const revealSecrets = this.phase === 'finished';
    const mainMet = this.isMainObjectiveMet();

    const locPublic = {};
    for (const [id, st] of Object.entries(this.locations)) {
      locPublic[id] = {
        zombies: st.zombies,
        barricades: st.barricades,
        deckCount: st.deck.length
      };
    }

    return {
      gameType: 'deadofwinter',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      round: this.round,
      maxRounds: this.maxRounds,
      morale: this.morale,
      foodSupply: this.foodSupply,
      waste: this.waste,
      totalKills: this.totalKills,
      totalBarricades: this.countTotalBarricades(),
      mainObjective: this.mainObjective,
      mainObjectiveMet: mainMet,
      currentCrisis: this.currentCrisis,
      crisisGoal: this.players.length,
      crisisContributedCount: this.crisisContributions.length,
      turnIndex: this.turnIndex,
      locations: locPublic,
      activeCrossroad:
        this.activeCrossroad && this.activeCrossroad.playerId === viewerPlayerId
          ? { card: this.activeCrossroad.card, locId: this.activeCrossroad.locId }
          : null,
      lastExposure: this.lastExposure,
      lastColonyReport: this.lastColonyReport,
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      myHand: viewer ? viewer.hand.map((c) => ({ ...c })) : [],
      myObjective: viewer ? viewer.objective : null,
      myObjectiveMet: viewer ? this.isPersonalObjectiveMet(viewer, mainMet) : false,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected !== false,
        handCount: p.hand.length,
        dice: [...p.dice],
        contributedThisRound: p.contributedThisRound,
        survivors: p.survivors.map((s) => ({ ...s })),
        revealedObjective: revealSecrets ? p.objective : null,
        wonMatch: revealSecrets ? this.winnerSeats.includes(p.seatIndex) : false
      })),
      log: this.log.slice(0, 18),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
