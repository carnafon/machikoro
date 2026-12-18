import {
  CATAN_RESOURCES,
  CATAN_RESOURCE_IDS,
  CATAN_TERRAINS,
  CATAN_COSTS,
  CATAN_DEV_CARDS,
  CATAN_SEAT_COLORS,
  CATAN_TOPOLOGY
} from '../shared/catanBoard.js';

const AI_NAMES = ['Bot Marco', 'Bot Isabel', 'Bot Vasco'];
const DISCONNECT_GRACE_MS = 3 * 60 * 1000;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function emptyHand() {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function totalCards(res) {
  return CATAN_RESOURCE_IDS.reduce((s, r) => s + (res[r] || 0), 0);
}

function pipWeight(num) {
  if (!num) return 0;
  return 6 - Math.abs(7 - num);
}

export class CatanGame {
  constructor(roomId, isPublic = false) {
    this.gameType = 'catan';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.phase = 'lobby'; // lobby | setup_settlement | setup_road | roll | move_robber | main | road_building | finished
    this.players = [];
    this.hostPlayerId = null;

    this.hexes = []; // [{ id, q, r, x, z, terrain, number }]
    this.vertices = {}; // vertexId -> { seatIndex, type: 'settlement' | 'city' }
    this.edges = {}; // edgeId -> { seatIndex }
    this.robberHexId = 0;

    this.devDeck = [];
    this.turnIndex = 0;
    this.setupStep = 0;
    this.setupOrder = [];
    this.lastSetupVertex = null;
    this.freeRoadsLeft = 0;
    this.lastRoll = null; // { d1, d2, sum }
    this.longestRoadSeat = null;
    this.longestRoadLen = 4; // Must reach >= 5 to claim
    this.largestArmySeat = null;
    this.largestArmySize = 2; // Must reach >= 3 to claim

    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
    this.lastActivity = Date.now();
  }

  // === LOBBY & CONNECTION ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    const cleanName = String(name || 'Colono').trim().slice(0, 18) || 'Colono';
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
        this.pushLog(`🔄 ${existing.name} ha vuelto a Catán.`, existing.color);
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) return { ok: false, error: 'La partida de Catán ya comenzó y está llena.' };
      aiSeat.id = playerId;
      aiSeat.sessionToken = token;
      aiSeat.name = cleanName;
      aiSeat.color = color || aiSeat.color;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      this.pushLog(`🏝️ ${cleanName} toma el mando de un Bot en Catán.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex };
    }

    if (this.players.length >= 4) {
      return { ok: false, error: 'Catán admite hasta 4 jugadores.' };
    }

    const seatIndex = this.players.length;
    const assignedColor = color || CATAN_SEAT_COLORS[seatIndex % CATAN_SEAT_COLORS.length];
    this.players.push({
      id: playerId,
      seatIndex,
      sessionToken: token,
      name: cleanName,
      color: assignedColor,
      isAI: false,
      connected: true,
      disconnectedAt: null,
      resources: emptyHand(),
      devCards: [],
      knightsPlayed: 0,
      vpCards: 0,
      playedDevThisTurn: false
    });
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.pushLog(`🏝️ ${cleanName} desembarcó en la isla de Catán.`, assignedColor);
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
      ? Math.max(2, Math.min(4, Math.max(totalSeats, this.players.length)))
      : Math.max(2, this.players.length);

    if (this.players.length < 2 && !fillWithBots) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (o activa Bots IA).' };
    }

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `ai-cat-${seatIndex}-${Date.now()}`,
        seatIndex,
        sessionToken: null,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: CATAN_SEAT_COLORS[seatIndex % CATAN_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        resources: emptyHand(),
        devCards: [],
        knightsPlayed: 0,
        vpCards: 0,
        playedDevThisTurn: false
      });
    }

    this.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.resources = emptyHand();
      p.devCards = [];
      p.knightsPlayed = 0;
      p.vpCards = 0;
      p.playedDevThisTurn = false;
    });

    // Generate official 19-hex Catan board
    const terrainPool = shuffle([
      'forest', 'forest', 'forest', 'forest',
      'pasture', 'pasture', 'pasture', 'pasture',
      'fields', 'fields', 'fields', 'fields',
      'hills', 'hills', 'hills',
      'mountains', 'mountains', 'mountains',
      'desert'
    ]);
    const numbersPool = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);

    let numIdx = 0;
    this.hexes = CATAN_TOPOLOGY.hexes.map((h, i) => {
      const terrain = terrainPool[i];
      const number = terrain === 'desert' ? null : numbersPool[numIdx++];
      if (terrain === 'desert') this.robberHexId = h.id;
      return { id: h.id, q: h.q, r: h.r, x: h.x, z: h.z, terrain, number };
    });

    this.vertices = {};
    this.edges = {};

    // Build official 25-card Development Deck
    this.devDeck = shuffle([
      ...Array(14).fill('knight'),
      ...Array(5).fill('vp'),
      ...Array(2).fill('road_building'),
      ...Array(2).fill('year_of_plenty'),
      ...Array(2).fill('monopoly')
    ]);

    // Snake setup order: 0,1,2,3, 3,2,1,0
    const fwd = this.players.map((p) => p.seatIndex);
    this.setupOrder = [...fwd, ...[...fwd].reverse()];
    this.setupStep = 0;
    this.turnIndex = this.setupOrder[0];
    this.lastSetupVertex = null;
    this.freeRoadsLeft = 0;
    this.lastRoll = null;
    this.longestRoadSeat = null;
    this.longestRoadLen = 4;
    this.largestArmySeat = null;
    this.largestArmySize = 2;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];

    this.phase = 'setup_settlement';
    this.pushLog('🏝️ ¡Comienza Catán! Fase inicial: coloca tu primer Poblado y Carretera.', '#22c55e');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  // === RULES HELPERS ===

  hasResources(player, cost) {
    return Object.entries(cost).every(([r, amt]) => (player.resources[r] || 0) >= amt);
  }

  spendResources(player, cost) {
    for (const [r, amt] of Object.entries(cost)) {
      player.resources[r] -= amt;
    }
  }

  getValidSettlementVertices(seatIndex, isSetup = false) {
    const valid = [];
    for (const v of CATAN_TOPOLOGY.vertices) {
      if (this.vertices[v.id]) continue;
      // Distance rule: no adjacent vertex occupied
      if (v.neighbors.some((nid) => this.vertices[nid])) continue;
      if (!isSetup) {
        // Must touch at least one of player's roads
        const hasRoad = v.edgeIds.some((eid) => this.edges[eid]?.seatIndex === seatIndex);
        if (!hasRoad) continue;
      }
      valid.push(v.id);
    }
    return valid;
  }

  getValidRoadEdges(seatIndex, mustTouchVertex = null) {
    const valid = [];
    for (const e of CATAN_TOPOLOGY.edges) {
      if (this.edges[e.id]) continue;
      if (mustTouchVertex !== null) {
        if (e.v1 === mustTouchVertex || e.v2 === mustTouchVertex) valid.push(e.id);
        continue;
      }
      // Connected to player's settlement/city OR road (not blocked by enemy settlement)
      const connectsAt = (vid) => {
        const occ = this.vertices[vid];
        if (occ) return occ.seatIndex === seatIndex;
        return CATAN_TOPOLOGY.vertices[vid].edgeIds.some((eid) => this.edges[eid]?.seatIndex === seatIndex);
      };
      if (connectsAt(e.v1) || connectsAt(e.v2)) valid.push(e.id);
    }
    return valid;
  }

  getPlayerTradeRatio(seatIndex, resourceId) {
    let ratio = 4;
    for (const [vidStr, occ] of Object.entries(this.vertices)) {
      if (occ.seatIndex !== seatIndex) continue;
      const port = CATAN_TOPOLOGY.vertices[Number(vidStr)]?.port;
      if (!port) continue;
      if (port.type === 'any') ratio = Math.min(ratio, 3);
      if (port.type === resourceId) ratio = Math.min(ratio, 2);
    }
    return ratio;
  }

  computeLongestRoadForSeat(seatIndex) {
    const myEdges = Object.entries(this.edges)
      .filter(([, e]) => e.seatIndex === seatIndex)
      .map(([id]) => Number(id));
    if (myEdges.length === 0) return 0;

    const adj = new Map();
    for (const eid of myEdges) {
      const e = CATAN_TOPOLOGY.edges[eid];
      if (!adj.has(e.v1)) adj.set(e.v1, []);
      if (!adj.has(e.v2)) adj.set(e.v2, []);
      adj.get(e.v1).push({ to: e.v2, eid });
      adj.get(e.v2).push({ to: e.v1, eid });
    }

    let best = 0;
    const used = new Set();
    const dfs = (v, depth) => {
      if (depth > best) best = depth;
      for (const next of adj.get(v) || []) {
        if (used.has(next.eid)) continue;
        used.add(next.eid);
        const blocker = this.vertices[next.to];
        if (blocker && blocker.seatIndex !== seatIndex) {
          if (depth + 1 > best) best = depth + 1;
        } else {
          dfs(next.to, depth + 1);
        }
        used.delete(next.eid);
      }
    };

    for (const startV of adj.keys()) {
      dfs(startV, 0);
    }
    return best;
  }

  updateAwardsAndCheckWin() {
    // Longest Road (>= 5)
    for (const p of this.players) {
      const len = this.computeLongestRoadForSeat(p.seatIndex);
      if (len > this.longestRoadLen) {
        this.longestRoadLen = len;
        if (this.longestRoadSeat !== p.seatIndex) {
          this.longestRoadSeat = p.seatIndex;
          this.pushLog(`🛣️ ¡${p.name} consigue la Gran Ruta Comercial (${len} carreteras, +2 PV)!`, '#facc15');
        }
      }
    }

    // Largest Army (>= 3)
    for (const p of this.players) {
      if (p.knightsPlayed > this.largestArmySize) {
        this.largestArmySize = p.knightsPlayed;
        if (this.largestArmySeat !== p.seatIndex) {
          this.largestArmySeat = p.seatIndex;
          this.pushLog(`⚔️ ¡${p.name} consigue el Mayor Ejército (${p.knightsPlayed} caballeros, +2 PV)!`, '#facc15');
        }
      }
    }

    // Check 10 VP victory!
    for (const p of this.players) {
      const vp = this.getPlayerVP(p.seatIndex, true);
      if (vp >= 10) {
        this.winnerSeat = p.seatIndex;
        this.winReason = `🏆 ¡${p.name} coloniza Catán alcanzando ${vp} Puntos de Victoria!`;
        this.phase = 'finished';
        this.pushLog(this.winReason, '#facc15');
        return true;
      }
    }
    return false;
  }

  getPlayerVP(seatIndex, includeSecretVP = false) {
    let vp = 0;
    for (const occ of Object.values(this.vertices)) {
      if (occ.seatIndex === seatIndex) {
        vp += occ.type === 'city' ? 2 : 1;
      }
    }
    if (this.longestRoadSeat === seatIndex) vp += 2;
    if (this.largestArmySeat === seatIndex) vp += 2;
    if (includeSecretVP) {
      const p = this.players[seatIndex];
      vp += p?.vpCards || 0;
    }
    return vp;
  }

  // === PLAYER ACTIONS ===

  placeSettlement(playerId, vertexId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    const vid = Number(vertexId);

    if (this.phase === 'setup_settlement') {
      const valid = this.getValidSettlementVertices(active.seatIndex, true);
      if (!valid.includes(vid)) return { ok: false, error: 'Vértice no válido (respeta la regla de distancia).' };
      this.vertices[vid] = { seatIndex: active.seatIndex, type: 'settlement' };
      this.lastSetupVertex = vid;

      // Second setup settlement grants starting resources!
      if (this.setupStep >= this.players.length) {
        const gained = [];
        for (const hid of CATAN_TOPOLOGY.vertices[vid].hexIds) {
          const hex = this.hexes[hid];
          const res = CATAN_TERRAINS[hex?.terrain]?.resource;
          if (res) {
            active.resources[res] += 1;
            gained.push(CATAN_RESOURCES[res].emoji);
          }
        }
        this.pushLog(`🏠 ${active.name} fundó su 2.º Poblado y recibió ${gained.join(' ') || 'nada'}.`, active.color);
      } else {
        this.pushLog(`🏠 ${active.name} fundó su 1.er Poblado inicial.`, active.color);
      }

      this.phase = 'setup_road';
      this.emitEvent('catan_build', { kind: 'settlement', id: vid, seat: active.seatIndex });
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.phase !== 'main') return { ok: false, error: 'Tira los dados antes de construir.' };
    if (!this.hasResources(active, CATAN_COSTS.settlement)) {
      return { ok: false, error: 'Necesitas 🌲1 🧱1 🐑1 🌾1 para construir un Poblado.' };
    }
    const valid = this.getValidSettlementVertices(active.seatIndex, false);
    if (!valid.includes(vid)) {
      return { ok: false, error: 'El Poblado debe conectarse a tus carreteras y respetar la distancia.' };
    }

    this.spendResources(active, CATAN_COSTS.settlement);
    this.vertices[vid] = { seatIndex: active.seatIndex, type: 'settlement' };
    this.pushLog(`🏠 ${active.name} construyó un nuevo Poblado (+1 PV).`, active.color);
    this.emitEvent('catan_build', { kind: 'settlement', id: vid, seat: active.seatIndex });
    this.updateAwardsAndCheckWin();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  placeRoad(playerId, edgeId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    const eid = Number(edgeId);

    if (this.phase === 'setup_road') {
      const valid = this.getValidRoadEdges(active.seatIndex, this.lastSetupVertex);
      if (!valid.includes(eid)) return { ok: false, error: 'La carretera inicial debe tocar el poblado recién colocado.' };
      this.edges[eid] = { seatIndex: active.seatIndex };
      this.emitEvent('catan_build', { kind: 'road', id: eid, seat: active.seatIndex });

      this.setupStep += 1;
      if (this.setupStep >= this.setupOrder.length) {
        this.turnIndex = 0;
        this.phase = 'roll';
        this.pushLog('🎲 ¡Colocación inicial completada! Empiezan los turnos de Catán.', '#facc15');
      } else {
        this.turnIndex = this.setupOrder[this.setupStep];
        this.phase = 'setup_settlement';
      }
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.phase === 'road_building') {
      const valid = this.getValidRoadEdges(active.seatIndex);
      if (!valid.includes(eid)) return { ok: false, error: 'Elige una arista conectada a tu red.' };
      this.edges[eid] = { seatIndex: active.seatIndex };
      this.freeRoadsLeft -= 1;
      this.emitEvent('catan_build', { kind: 'road', id: eid, seat: active.seatIndex });
      if (this.freeRoadsLeft <= 0 || this.getValidRoadEdges(active.seatIndex).length === 0) {
        this.freeRoadsLeft = 0;
        this.phase = 'main';
      }
      this.updateAwardsAndCheckWin();
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.phase !== 'main') return { ok: false, error: 'Tira los dados antes de construir.' };
    if (!this.hasResources(active, CATAN_COSTS.road)) {
      return { ok: false, error: 'Necesitas 🌲1 🧱1 para construir una Carretera.' };
    }
    const valid = this.getValidRoadEdges(active.seatIndex);
    if (!valid.includes(eid)) return { ok: false, error: 'La carretera debe conectar con tu red.' };

    this.spendResources(active, CATAN_COSTS.road);
    this.edges[eid] = { seatIndex: active.seatIndex };
    this.pushLog(`🛣️ ${active.name} construyó una Carretera.`, active.color);
    this.emitEvent('catan_build', { kind: 'road', id: eid, seat: active.seatIndex });
    this.updateAwardsAndCheckWin();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  upgradeCity(playerId, vertexId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'main') return { ok: false, error: 'Solo puedes mejorar en tu fase principal.' };

    const vid = Number(vertexId);
    const occ = this.vertices[vid];
    if (!occ || occ.seatIndex !== active.seatIndex || occ.type !== 'settlement') {
      return { ok: false, error: 'Elige uno de tus Poblados para mejorarlo a Ciudad.' };
    }
    if (!this.hasResources(active, CATAN_COSTS.city)) {
      return { ok: false, error: 'Necesitas 🌾2 ⛰️3 para construir una Ciudad.' };
    }

    this.spendResources(active, CATAN_COSTS.city);
    occ.type = 'city';
    this.pushLog(`🏰 ${active.name} mejoró un Poblado a Ciudad (+2 PV, doble producción)!`, active.color);
    this.emitEvent('catan_build', { kind: 'city', id: vid, seat: active.seatIndex });
    this.updateAwardsAndCheckWin();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  rollDice(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'roll') return { ok: false, error: 'Ya tiraste los dados este turno.' };

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2;
    this.lastRoll = { d1, d2, sum };
    this.emitEvent('catan_roll', { d1, d2, sum, seat: active.seatIndex });

    if (sum === 7) {
      // Discard half for anyone holding > 7 cards
      for (const p of this.players) {
        const count = totalCards(p.resources);
        if (count > 7) {
          let toDrop = Math.floor(count / 2);
          while (toDrop > 0) {
            const avail = CATAN_RESOURCE_IDS.filter((r) => p.resources[r] > 0);
            const pick = avail[Math.floor(Math.random() * avail.length)];
            p.resources[pick] -= 1;
            toDrop--;
          }
          this.pushLog(`🦹 ¡Salió 7! ${p.name} descartó ${Math.floor(count / 2)} cartas por exceso.`, '#ef4444');
        }
      }
      this.phase = 'move_robber';
      this.pushLog(`🎲 ${active.name} sacó 7 (${d1}+${d2}) · ¡Mueve al Ladrón y roba 1 carta!`, '#ef4444');
    } else {
      const producedBySeat = {};
      for (const hex of this.hexes) {
        if (hex.number !== sum || hex.id === this.robberHexId) continue;
        const res = CATAN_TERRAINS[hex.terrain]?.resource;
        if (!res) continue;
        for (const vid of CATAN_TOPOLOGY.hexes[hex.id].vertexIds) {
          const occ = this.vertices[vid];
          if (!occ) continue;
          const qty = occ.type === 'city' ? 2 : 1;
          this.players[occ.seatIndex].resources[res] += qty;
          if (!producedBySeat[occ.seatIndex]) producedBySeat[occ.seatIndex] = [];
          for (let q = 0; q < qty; q++) producedBySeat[occ.seatIndex].push(CATAN_RESOURCES[res].emoji);
        }
      }
      const summary = Object.entries(producedBySeat)
        .map(([s, list]) => `${this.players[Number(s)].name}: ${list.join('')}`)
        .join(' · ');
      this.pushLog(
        `🎲 ${active.name} sacó ${sum} (${d1}+${d2})${summary ? ` → ${summary}` : ' · Nadie produjo.'}`,
        active.color
      );
      this.phase = 'main';
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  moveRobber(playerId, hexId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'move_robber') return { ok: false, error: 'No toca mover al Ladrón ahora.' };

    const hid = Number(hexId);
    if (Number.isNaN(hid) || hid < 0 || hid >= this.hexes.length || hid === this.robberHexId) {
      return { ok: false, error: 'Elige un hexágono distinto al actual para mover al Ladrón.' };
    }

    this.robberHexId = hid;
    // Steal 1 random resource from a rival adjacent to this hex
    const victims = new Set();
    for (const vid of CATAN_TOPOLOGY.hexes[hid].vertexIds) {
      const occ = this.vertices[vid];
      if (occ && occ.seatIndex !== active.seatIndex && totalCards(this.players[occ.seatIndex].resources) > 0) {
        victims.add(occ.seatIndex);
      }
    }
    const victimList = Array.from(victims);
    if (victimList.length > 0) {
      const vSeat = victimList[Math.floor(Math.random() * victimList.length)];
      const victim = this.players[vSeat];
      const pool = [];
      for (const r of CATAN_RESOURCE_IDS) {
        for (let k = 0; k < victim.resources[r]; k++) pool.push(r);
      }
      const stolen = pool[Math.floor(Math.random() * pool.length)];
      victim.resources[stolen] -= 1;
      active.resources[stolen] += 1;
      this.pushLog(`🦹 ${active.name} movió al Ladrón y robó 1 carta secreta a ${victim.name}!`, '#ef4444');
    } else {
      this.pushLog(`🦹 ${active.name} movió al Ladrón al hexágono #${hid + 1}.`, '#94a3b8');
    }

    this.phase = 'main';
    this.lastActivity = Date.now();
    return { ok: true };
  }

  tradeBank(playerId, giveRes, getRes) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'main') return { ok: false, error: 'Solo puedes comerciar tras tirar los dados.' };
    if (!CATAN_RESOURCE_IDS.includes(giveRes) || !CATAN_RESOURCE_IDS.includes(getRes) || giveRes === getRes) {
      return { ok: false, error: 'Selecciona recursos distintos para el intercambio.' };
    }
    const ratio = this.getPlayerTradeRatio(active.seatIndex, giveRes);
    if ((active.resources[giveRes] || 0) < ratio) {
      return { ok: false, error: `Necesitas ${ratio} de ${CATAN_RESOURCES[giveRes].name} para comerciar (${ratio}:1).` };
    }
    active.resources[giveRes] -= ratio;
    active.resources[getRes] += 1;
    this.pushLog(
      `🚢 ${active.name} cambió ${ratio}${CATAN_RESOURCES[giveRes].emoji} → 1${CATAN_RESOURCES[getRes].emoji} en la banca.`,
      active.color
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  buyDevCard(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'main') return { ok: false, error: 'Solo puedes comprar tras tirar los dados.' };
    if (this.devDeck.length === 0) return { ok: false, error: 'No quedan Cartas de Desarrollo.' };
    if (!this.hasResources(active, CATAN_COSTS.dev)) {
      return { ok: false, error: 'Necesitas 🐑1 🌾1 ⛰️1 para comprar una Carta de Desarrollo.' };
    }

    this.spendResources(active, CATAN_COSTS.dev);
    const cardType = this.devDeck.pop();
    if (cardType === 'vp') {
      active.vpCards += 1;
      this.pushLog(`🃏 ${active.name} compró una Carta de Desarrollo.`, active.color);
      this.updateAwardsAndCheckWin();
    } else {
      active.devCards.push(cardType);
      this.pushLog(`🃏 ${active.name} compró una Carta de Desarrollo.`, active.color);
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  playDevCard(playerId, cardType, extraRes = null) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'main' && this.phase !== 'roll') return { ok: false, error: 'No puedes jugar cartas ahora.' };
    if (active.playedDevThisTurn) return { ok: false, error: 'Solo puedes jugar 1 Carta de Desarrollo por turno.' };

    const idx = active.devCards.indexOf(cardType);
    if (idx === -1) return { ok: false, error: 'No tienes esa Carta de Desarrollo.' };

    active.devCards.splice(idx, 1);
    active.playedDevThisTurn = true;

    if (cardType === 'knight') {
      active.knightsPlayed += 1;
      this.pushLog(`⚔️ ${active.name} jugó un Caballero (${active.knightsPlayed} jugados). ¡Mueve al Ladrón!`, active.color);
      if (!this.updateAwardsAndCheckWin()) {
        this.phase = 'move_robber';
      }
    } else if (cardType === 'road_building') {
      this.freeRoadsLeft = 2;
      this.phase = 'road_building';
      this.pushLog(`🛣️ ${active.name} jugó Construcción de Carreteras (2 carreteras gratis)!`, active.color);
    } else if (cardType === 'year_of_plenty') {
      const r1 = CATAN_RESOURCE_IDS.includes(extraRes) ? extraRes : 'wheat';
      active.resources[r1] += 2;
      this.pushLog(`🎁 ${active.name} jugó Año de la Abundancia (+2 ${CATAN_RESOURCES[r1].emoji}).`, active.color);
    } else if (cardType === 'monopoly') {
      const targetR = CATAN_RESOURCE_IDS.includes(extraRes) ? extraRes : 'ore';
      let stolenTotal = 0;
      for (const p of this.players) {
        if (p.id === active.id) continue;
        stolenTotal += p.resources[targetR];
        p.resources[targetR] = 0;
      }
      active.resources[targetR] += stolenTotal;
      this.pushLog(`💰 ${active.name} jugó MONOPOLIO de ${CATAN_RESOURCES[targetR].emoji} y recaudó ${stolenTotal}!`, '#facc15');
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurn(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'main') return { ok: false, error: 'Completa primero la acción obligatoria.' };

    active.playedDevThisTurn = false;
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.phase = 'roll';
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SMART AI BOTS ===

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    const vertexScore = (vid) => {
      const hexIds = CATAN_TOPOLOGY.vertices[vid]?.hexIds || [];
      let pips = 0;
      const terrains = new Set();
      for (const hid of hexIds) {
        const h = this.hexes[hid];
        if (!h || h.terrain === 'desert') continue;
        pips += pipWeight(h.number);
        terrains.add(h.terrain);
      }
      return diff === 'hard' ? pips * 2 + terrains.size * 3.5 : pips;
    };

    if (this.phase === 'setup_settlement') {
      const valid = this.getValidSettlementVertices(active.seatIndex, true);
      valid.sort((a, b) => vertexScore(b) - vertexScore(a));
      const pick = diff === 'easy' ? valid[Math.floor(Math.random() * Math.min(4, valid.length))] : valid[0];
      this.placeSettlement(active.id, pick);
      return true;
    }

    if (this.phase === 'setup_road' || this.phase === 'road_building') {
      const valid = this.getValidRoadEdges(active.seatIndex, this.phase === 'setup_road' ? this.lastSetupVertex : null);
      if (valid.length > 0) {
        if (diff === 'hard') {
          valid.sort((a, b) => {
            const eScore = (eid) => {
              const vs = CATAN_TOPOLOGY.edges[eid]?.vertexIds || [];
              return Math.max(...vs.map((v) => (this.vertices[v] ? 0 : vertexScore(v))), 0);
            };
            return eScore(b) - eScore(a);
          });
          this.placeRoad(active.id, valid[0]);
        } else {
          this.placeRoad(active.id, valid[Math.floor(Math.random() * valid.length)]);
        }
        return true;
      }
      this.phase = 'main';
      return true;
    }

    if (this.phase === 'roll') {
      // On hard, play a Knight before rolling if the robber is sitting on one of our hexes!
      if (diff === 'hard' && active.devCards?.includes('knight')) {
        const robbedMe = (CATAN_TOPOLOGY.hexes[this.robberHexId]?.vertexIds || []).some(
          (vid) => this.vertices[vid]?.seatIndex === active.seatIndex
        );
        if (robbedMe && this.playDevCard(active.id, 'knight').ok) return true;
      }
      this.rollDice(active.id);
      return true;
    }

    if (this.phase === 'move_robber') {
      let bestHex = (this.robberHexId + 1) % this.hexes.length;
      let bestScore = -Infinity;
      const nonSelfHexes = [];
      for (const h of this.hexes) {
        if (h.id === this.robberHexId || h.terrain === 'desert') continue;
        let rivalWeight = 0;
        let selfTouch = 0;
        for (const vid of CATAN_TOPOLOGY.hexes[h.id].vertexIds) {
          const occ = this.vertices[vid];
          if (!occ) continue;
          if (occ.seatIndex === active.seatIndex) selfTouch++;
          else {
            const rPl = this.players[occ.seatIndex];
            const vpMult = diff === 'hard' ? (this.calculateVP ? this.calculateVP(rPl) : rPl?.vp || 2) * 3 : 10;
            rivalWeight += vpMult * (occ.type === 'city' ? 1.6 : 1);
          }
        }
        if (selfTouch === 0) nonSelfHexes.push(h.id);
        const sc = rivalWeight + pipWeight(h.number) * 2 - selfTouch * 40;
        if (sc > bestScore) {
          bestScore = sc;
          bestHex = h.id;
        }
      }
      if (diff === 'easy' && nonSelfHexes.length > 0 && Math.random() < 0.65) {
        bestHex = nonSelfHexes[Math.floor(Math.random() * nonSelfHexes.length)];
      }
      this.moveRobber(active.id, bestHex);
      return true;
    }

    if (this.phase === 'main') {
      // 0. On hard, play Knight/Monopoly/Year of Plenty/Road Building when helpful
      if (diff === 'hard' && active.devCards?.length > 0 && !this.devCardPlayedThisTurn) {
        for (const cardType of ['road_building', 'year_of_plenty', 'monopoly', 'knight']) {
          if (active.devCards.includes(cardType)) {
            const scarce = CATAN_RESOURCE_IDS.slice().sort((a, b) => (active.resources[a] || 0) - (active.resources[b] || 0))[0];
            if (this.playDevCard(active.id, cardType, scarce).ok) return true;
          }
        }
      }

      // 1. Upgrade highest-pip settlement to city if possible
      const mySetts = Object.entries(this.vertices)
        .filter(([, occ]) => occ.seatIndex === active.seatIndex && occ.type === 'settlement')
        .map(([vid]) => Number(vid));
      if (mySetts.length > 0 && this.hasResources(active, CATAN_COSTS.city)) {
        if (diff === 'hard') mySetts.sort((a, b) => vertexScore(b) - vertexScore(a));
        this.upgradeCity(active.id, mySetts[0]);
        return true;
      }
      // 2. Build settlement on highest-pip valid vertex if possible
      const validS = this.getValidSettlementVertices(active.seatIndex, false);
      if (validS.length > 0 && this.hasResources(active, CATAN_COSTS.settlement)) {
        if (diff === 'hard') validS.sort((a, b) => vertexScore(b) - vertexScore(a));
        const pickS = diff === 'easy' ? validS[Math.floor(Math.random() * validS.length)] : validS[0];
        this.placeSettlement(active.id, pickS);
        return true;
      }
      // 3. Build road if possible and helpful
      const validR = this.getValidRoadEdges(active.seatIndex);
      const roadChance = diff === 'hard' ? 0.85 : diff === 'easy' ? 0.45 : 0.7;
      if (validR.length > 0 && this.hasResources(active, CATAN_COSTS.road) && Math.random() < roadChance) {
        if (diff === 'hard') {
          validR.sort((a, b) => {
            const s = (eid) => Math.max(...(CATAN_TOPOLOGY.edges[eid]?.vertexIds || []).map((v) => (this.vertices[v] ? 0 : vertexScore(v))), 0);
            return s(b) - s(a);
          });
        }
        this.placeRoad(active.id, validR[0]);
        return true;
      }
      // 4. Buy dev card
      if (this.devDeck.length > 0 && this.hasResources(active, CATAN_COSTS.dev) && (diff !== 'easy' || Math.random() < 0.6)) {
        this.buyDevCard(active.id);
        return true;
      }
      // 5. Maritime bank trade aimed at the exact missing resource for City or Settlement
      for (const r of CATAN_RESOURCE_IDS) {
        const ratio = this.getPlayerTradeRatio(active.seatIndex, r);
        if (active.resources[r] >= ratio) {
          let need = null;
          if (diff === 'hard') {
            const targetCost = mySetts.length > 0 ? CATAN_COSTS.city : CATAN_COSTS.settlement;
            need = Object.entries(targetCost).find(([resKey, req]) => resKey !== r && (active.resources[resKey] || 0) < req)?.[0];
          }
          need = need || CATAN_RESOURCE_IDS.find((x) => x !== r && active.resources[x] === 0) || CATAN_RESOURCE_IDS.find((x) => x !== r);
          if (diff === 'easy' && Math.random() < 0.35) break;
          this.tradeBank(active.id, r, need);
          return true;
        }
      }
      this.endTurn(active.id);
      return true;
    }

    return false;
  }

  // === LOG, CHAT & STATE ===

  pushLog(text, color = '#22c55e') {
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

    let validVertices = [];
    let validEdges = [];
    if (isActiveViewer) {
      if (this.phase === 'setup_settlement') {
        validVertices = this.getValidSettlementVertices(viewer.seatIndex, true);
      } else if (this.phase === 'setup_road') {
        validEdges = this.getValidRoadEdges(viewer.seatIndex, this.lastSetupVertex);
      } else if (this.phase === 'road_building') {
        validEdges = this.getValidRoadEdges(viewer.seatIndex);
      } else if (this.phase === 'main') {
        if (this.hasResources(viewer, CATAN_COSTS.settlement)) {
          validVertices = this.getValidSettlementVertices(viewer.seatIndex, false);
        }
        if (this.hasResources(viewer, CATAN_COSTS.road)) {
          validEdges = this.getValidRoadEdges(viewer.seatIndex);
        }
      }
    }

    const myTradeRatios = {};
    if (viewer) {
      for (const r of CATAN_RESOURCE_IDS) {
        myTradeRatios[r] = this.getPlayerTradeRatio(viewer.seatIndex, r);
      }
    }

    return {
      gameType: 'catan',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      hexes: this.hexes,
      vertices: this.vertices,
      edges: this.edges,
      robberHexId: this.robberHexId,
      lastRoll: this.lastRoll,
      devDeckCount: this.devDeck.length,
      longestRoadSeat: this.longestRoadSeat,
      longestRoadLen: this.longestRoadLen,
      largestArmySeat: this.largestArmySeat,
      largestArmySize: this.largestArmySize,
      freeRoadsLeft: this.freeRoadsLeft,
      validVertices,
      validEdges,
      myResources: viewer ? { ...viewer.resources } : emptyHand(),
      myDevCards: viewer ? [...viewer.devCards] : [],
      myVpCards: viewer ? viewer.vpCards : 0,
      myTradeRatios,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected !== false,
        resourceCount: totalCards(p.resources),
        devCount: p.devCards.length + p.vpCards,
        knightsPlayed: p.knightsPlayed,
        vp: this.getPlayerVP(p.seatIndex, this.phase === 'finished' || p.id === viewerPlayerId)
      })),
      log: this.log.slice(0, 18),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
