import { BaseTableGame, shuffle } from './BaseTableGame.js';
import {
  ISLAND_TREASURES,
  ISLAND_ROLES,
  ISLAND_GRID_SLOTS,
  ISLAND_TILES_DEF,
  WATER_LEVEL_DRAW_COUNT,
  buildIslandTreasureDeck
} from '../shared/islandCards.js';

const AI_NAMES = ['Explorador IA', 'Piloto IA', 'Ingeniera IA'];

export class ForbiddenIslandGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('forbiddenisland', roomId, isPublic, 4);
    this.tiles = []; // [{ id, name, row, col, state: 'dry'|'flooded'|'sunk', treasure?, isHelipad?, emoji }]
    this.treasureDeck = [];
    this.treasureDiscard = [];
    this.floodDeck = [];
    this.floodDiscard = [];
    this.waterLevel = 1; // index into WATER_LEVEL_DRAW_COUNT; >= 10 -> Skull Defeat!
    this.capturedTreasures = { earth: false, wind: false, fire: false, ocean: false };
    this.actionsLeft = 3;
    this.pilotFlewThisTurn = false;
    this.coopWon = false;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay aventureros sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(4, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(4, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 aventureros.' };

    const shuffledTiles = shuffle(ISLAND_TILES_DEF);
    this.tiles = ISLAND_GRID_SLOTS.map(([row, col], idx) => ({
      ...shuffledTiles[idx],
      row,
      col,
      state: 'dry'
    }));

    const roles = shuffle(ISLAND_ROLES);
    this.players = [];
    humans.forEach((h, i) => {
      const role = roles[i];
      this.players.push({
        ...h,
        seatIndex: i,
        color: role.color,
        isAI: false,
        role,
        tileId: role.startTile,
        hand: []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const role = roles[seatIndex];
      this.players.push({
        id: `isl-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: `${role.name} (IA)`,
        color: role.color,
        isAI: true,
        connected: true,
        disconnectedAt: null,
        role,
        tileId: role.startTile,
        hand: []
      });
      aiIdx++;
    }

    this.treasureDeck = shuffle(buildIslandTreasureDeck());
    this.treasureDiscard = [];
    this.floodDeck = shuffle(this.tiles.map((t) => t.id));
    this.floodDiscard = [];
    this.waterLevel = 1;
    this.capturedTreasures = { earth: false, wind: false, fire: false, ocean: false };
    this.actionsLeft = 3;
    this.pilotFlewThisTurn = false;
    this.coopWon = false;

    // Deal 2 non-Waters-Rise starting treasure cards each
    for (const p of this.players) {
      let dealt = 0;
      const putBack = [];
      while (dealt < 2 && this.treasureDeck.length > 0) {
        const c = this.treasureDeck.pop();
        if (c.kind === 'waters_rise') putBack.push(c);
        else {
          p.hand.push(c);
          dealt++;
        }
      }
      this.treasureDeck.push(...putBack);
      this.treasureDeck = shuffle(this.treasureDeck);
    }

    // Flood 6 initial island tiles
    for (let i = 0; i < 6; i++) {
      const tid = this.floodDeck.pop();
      if (tid) {
        const tile = this.getTile(tid);
        if (tile) tile.state = 'flooded';
        this.floodDiscard.push(tid);
      }
    }

    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`🏝️ ¡Comienza LA ISLA PROHIBIDA (Cooperativo)! Capturad los 4 Tesoros y escapad en el Helipuerto 🚁.`, '#0ea5e9');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  getTile(tileId) {
    return this.tiles.find((t) => t.id === tileId) || null;
  }

  isAdjacent(t1, t2, allowDiagonal = false) {
    if (!t1 || !t2) return false;
    const dr = Math.abs(t1.row - t2.row);
    const dc = Math.abs(t1.col - t2.col);
    if (dr === 0 && dc === 0) return false;
    return allowDiagonal ? dr <= 1 && dc <= 1 : dr + dc === 1;
  }

  allTreasuresCaptured() {
    return Object.values(this.capturedTreasures).every(Boolean);
  }

  checkDefeatConditions() {
    if (this.phase === 'finished') return true;
    const heli = this.getTile('fools_landing');
    if (!heli || heli.state === 'sunk') {
      this.coopWon = false;
      this.finishGame(null, '🌊 ¡DERROTA! El Helipuerto de los Locos se hundió en el océano.', []);
      return true;
    }
    if (this.waterLevel >= WATER_LEVEL_DRAW_COUNT.length) {
      this.coopWon = false;
      this.finishGame(null, '💀 ¡DERROTA! El nivel del agua alcanzó la Calavera y tragó la isla.', []);
      return true;
    }
    for (const tid of ['earth', 'wind', 'fire', 'ocean']) {
      if (this.capturedTreasures[tid]) continue;
      const aliveTiles = this.tiles.filter((t) => t.treasure === tid && t.state !== 'sunk');
      if (aliveTiles.length === 0) {
        this.coopWon = false;
        this.finishGame(null, `🌊 ¡DERROTA! Ambas losetas de ${ISLAND_TREASURES[tid].name} se hundieron antes de capturarlo.`, []);
        return true;
      }
    }
    return false;
  }

  movePlayer(playerId, targetTileId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing' || this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    const fromTile = this.getTile(active.tileId);
    const toTile = this.getTile(targetTileId);
    if (!toTile || toTile.state === 'sunk') return { ok: false, error: 'Esa loseta está hundida.' };
    if (toTile.id === fromTile?.id) return { ok: false, error: 'Ya estás en esa loseta.' };

    const isExplorer = active.role.id === 'explorer';
    const isDiver = active.role.id === 'diver';
    const isPilot = active.role.id === 'pilot';

    let valid = this.isAdjacent(fromTile, toTile, isExplorer);
    if (!valid && isDiver) {
      // Diver can swim up to distance 2 across flooded/sunk tiles!
      const dist = Math.abs(fromTile.row - toTile.row) + Math.abs(fromTile.col - toTile.col);
      if (dist <= 2) valid = true;
    }
    if (!valid && isPilot && !this.pilotFlewThisTurn) {
      valid = true;
      this.pilotFlewThisTurn = true;
      this.pushLog(`✈️ ${active.name} usa su habilidad de Piloto para volar a ${toTile.name}!`, '#38bdf8');
    }

    if (!valid) return { ok: false, error: 'Solo puedes moverte a una loseta adyacente.' };

    active.tileId = toTile.id;
    this.actionsLeft -= 1;
    this.pushLog(`${active.role.emoji} ${active.name} se mueve a ${toTile.name}.`, active.color);
    this.emitEvent('island_action', { kind: 'move', tileId: toTile.id });
    this.autoEndIfNoActions();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  shoreUp(playerId, targetTileId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing' || this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    const cur = this.getTile(active.tileId);
    const target = this.getTile(targetTileId);
    if (!target || target.state !== 'flooded') return { ok: false, error: 'Solo puedes drenar losetas inundadas.' };

    const isExplorer = active.role.id === 'explorer';
    if (target.id !== cur.id && !this.isAdjacent(cur, target, isExplorer)) {
      return { ok: false, error: 'Solo puedes drenar tu loseta o una adyacente.' };
    }

    target.state = 'dry';
    this.actionsLeft -= 1;
    this.pushLog(`🪣 ${active.name} drena ${target.name} (ahora seca).`, '#22c55e');

    // Engineer bonus: automatically also dries 1 more adjacent flooded tile for free!
    if (active.role.id === 'engineer') {
      const bonusTile = this.tiles.find(
        (t) => t.state === 'flooded' && (t.id === cur.id || this.isAdjacent(cur, t, false))
      );
      if (bonusTile) {
        bonusTile.state = 'dry';
        this.pushLog(`🔧 Habilidad de Ingeniero: ${active.name} drena gratis también ${bonusTile.name}!`, '#4ade80');
      }
    }

    this.emitEvent('island_action', { kind: 'shore', tileId: target.id });
    this.autoEndIfNoActions();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  giveCard(playerId, cardUid, targetSeat) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing' || this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    const target = this.players[Number(targetSeat)];
    if (!target || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un compañero válido.' };
    if (active.role.id !== 'messenger' && active.tileId !== target.tileId) {
      return { ok: false, error: 'Debéis estar en la misma loseta para pasar cartas (salvo el Mensajero).' };
    }
    const idx = active.hand.findIndex((c) => c.uid === cardUid && c.kind === 'treasure');
    if (idx === -1) return { ok: false, error: 'Solo puedes pasar cartas de Tesoro.' };

    const card = active.hand.splice(idx, 1)[0];
    target.hand.push(card);
    if (target.hand.length > 6) this.treasureDiscard.push(target.hand.shift());
    this.actionsLeft -= 1;
    this.pushLog(`🤝 ${active.name} entrega ${card.emoji} ${card.name} a ${target.name}.`, '#facc15');
    this.autoEndIfNoActions();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  captureTreasure(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing' || this.actionsLeft <= 0) return { ok: false, error: 'No te quedan acciones.' };

    const tile = this.getTile(active.tileId);
    if (!tile || !tile.treasure) return { ok: false, error: 'Debes estar en una loseta de Tesoro.' };
    const tid = tile.treasure;
    if (this.capturedTreasures[tid]) return { ok: false, error: 'Ese Tesoro ya fue capturado.' };

    const matching = active.hand.filter((c) => c.kind === 'treasure' && c.treasure === tid);
    if (matching.length < 4) return { ok: false, error: `Necesitas 4 cartas de ${ISLAND_TREASURES[tid].name} (tienes ${matching.length}).` };

    let removed = 0;
    active.hand = active.hand.filter((c) => {
      if (removed < 4 && c.kind === 'treasure' && c.treasure === tid) {
        this.treasureDiscard.push(c);
        removed++;
        return false;
      }
      return true;
    });

    this.capturedTreasures[tid] = true;
    this.actionsLeft -= 1;
    this.pushLog(`🏆 ¡${active.name} CAPTURA EL TESORO: ${ISLAND_TREASURES[tid].emoji} ${ISLAND_TREASURES[tid].name}!`, '#facc15');
    this.emitEvent('island_treasure', { treasure: tid, tileId: tile.id });
    this.autoEndIfNoActions();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  useSpecialCard(playerId, cardUid, targetTileId = null) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player || this.phase !== 'playing') return { ok: false, error: 'No puedes usar cartas ahora.' };
    const idx = player.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: 'Carta no encontrada.' };
    const card = player.hand[idx];

    if (card.kind === 'sandbags') {
      const tile = this.getTile(targetTileId) || this.tiles.find((t) => t.state === 'flooded');
      if (!tile || tile.state !== 'flooded') return { ok: false, error: 'No hay losetas inundadas para secar.' };
      player.hand.splice(idx, 1);
      this.treasureDiscard.push(card);
      tile.state = 'dry';
      this.pushLog(`🧱 ${player.name} usa Sacos de Arena y salva ${tile.name}!`, '#4ade80');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'helicopter') {
      // Check WINNING ESCAPE! All 4 treasures captured + everyone on Fools' Landing!
      const allOnHeli = this.players.every((p) => p.tileId === 'fools_landing');
      if (this.allTreasuresCaptured() && allOnHeli) {
        player.hand.splice(idx, 1);
        this.coopWon = true;
        this.finishGame(
          player.seatIndex,
          `🚁 ¡VICTORIA COOPERATIVA! ¡Habéis capturado los 4 Tesoros y despegado de La Isla Prohibida!`,
          this.players.map((p) => p.seatIndex)
        );
        this.lastActivity = Date.now();
        return { ok: true };
      }
      const dest = this.getTile(targetTileId);
      if (!dest || dest.state === 'sunk') return { ok: false, error: 'Elige una loseta destino válida para el Helicóptero.' };
      player.hand.splice(idx, 1);
      this.treasureDiscard.push(card);
      player.tileId = dest.id;
      this.pushLog(`🚁 ${player.name} usa Ascenso en Helicóptero hacia ${dest.name}!`, '#38bdf8');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    return { ok: false, error: 'Esa carta no es especial.' };
  }

  endTurn(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };
    this.finishTurnPhase();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  autoEndIfNoActions() {
    if (this.actionsLeft <= 0 && this.phase === 'playing') {
      // Check automatic helicopter victory if everyone on helipad with all 4 treasures & anyone holds a helicopter card
      if (this.allTreasuresCaptured() && this.players.every((p) => p.tileId === 'fools_landing')) {
        const heliHolder = this.players.find((p) => p.hand.some((c) => c.kind === 'helicopter'));
        if (heliHolder) {
          this.coopWon = true;
          this.finishGame(
            heliHolder.seatIndex,
            '🚁 ¡VICTORIA COOPERATIVA! ¡Despegue perfecto desde el Helipuerto con los 4 Tesoros!',
            this.players.map((p) => p.seatIndex)
          );
          return;
        }
      }
      this.finishTurnPhase();
    }
  }

  finishTurnPhase() {
    const active = this.currentPlayer();

    // 1. Draw 2 Treasure Deck cards
    for (let i = 0; i < 2; i++) {
      if (this.treasureDeck.length === 0 && this.treasureDiscard.length > 0) {
        this.treasureDeck = shuffle(this.treasureDiscard);
        this.treasureDiscard = [];
      }
      const card = this.treasureDeck.pop();
      if (!card) break;
      if (card.kind === 'waters_rise') {
        this.waterLevel += 1;
        this.treasureDiscard.push(card);
        // Shuffle flood discard back on TOP of flood deck!
        this.floodDeck.push(...shuffle(this.floodDiscard));
        this.floodDiscard = [];
        this.pushLog(`🌊 ¡LAS AGUAS SUBEN! Nivel de agua: ${this.waterLevel}/10.`, '#ef4444');
        if (this.checkDefeatConditions()) return;
      } else {
        active.hand.push(card);
      }
    }
    // Cap hand at 5 (keep treasures over duplicates when full)
    while (active.hand.length > 5) {
      const idx = active.hand.findIndex((c) => c.kind === 'treasure' && this.capturedTreasures[c.treasure]);
      const drop = active.hand.splice(idx >= 0 ? idx : 0, 1)[0];
      if (drop) this.treasureDiscard.push(drop);
    }

    // 2. Flood Island Tiles according to Water Meter
    const floodCount = WATER_LEVEL_DRAW_COUNT[Math.min(this.waterLevel, WATER_LEVEL_DRAW_COUNT.length - 1)] || 2;
    const floodedNames = [];
    for (let i = 0; i < floodCount; i++) {
      if (this.floodDeck.length === 0) {
        if (this.floodDiscard.length === 0) break;
        this.floodDeck = shuffle(this.floodDiscard);
        this.floodDiscard = [];
      }
      const tid = this.floodDeck.pop();
      const tile = this.getTile(tid);
      if (!tile || tile.state === 'sunk') continue;

      if (tile.state === 'dry') {
        tile.state = 'flooded';
        this.floodDiscard.push(tid);
        floodedNames.push(`🌊 ${tile.name}`);
      } else {
        tile.state = 'sunk';
        floodedNames.push(`💥 ${tile.name} HUNDIDA`);
        // Swim any stranded players to nearest non-sunk tile
        for (const p of this.players) {
          if (p.tileId === tile.id) {
            const safe = this.tiles.find((t) => t.state !== 'sunk' && this.isAdjacent(tile, t, p.role.id === 'explorer'))
              || this.tiles.find((t) => t.state !== 'sunk');
            if (safe) p.tileId = safe.id;
          }
        }
      }
    }
    if (floodedNames.length > 0) {
      this.pushLog(`⛈️ Marea (${floodCount}): ${floodedNames.join(', ')}`, '#38bdf8');
    }
    if (this.checkDefeatConditions()) return;

    // 3. Advance turn
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.actionsLeft = 3;
    this.pilotFlewThisTurn = false;
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    const cur = this.getTile(active.tileId);

    // 1. Capture treasure if ready!
    if (cur?.treasure && !this.capturedTreasures[cur.treasure]) {
      const cnt = active.hand.filter((c) => c.kind === 'treasure' && c.treasure === cur.treasure).length;
      if (cnt >= 4) {
        this.captureTreasure(active.id);
        return true;
      }
    }

    // 2. Escape if all 4 captured & on Helipad with helicopter!
    if (this.allTreasuresCaptured() && this.players.every((p) => p.tileId === 'fools_landing')) {
      const heli = active.hand.find((c) => c.kind === 'helicopter');
      if (heli) {
        this.useSpecialCard(active.id, heli.uid);
        return true;
      }
    }

    // 3. Shore up Fools' Landing or critical flooded treasure tile if reachable
    const adjFlooded = this.tiles.filter(
      (t) => t.state === 'flooded' && (t.id === cur.id || this.isAdjacent(cur, t, active.role.id === 'explorer'))
    );
    const critical = adjFlooded.find((t) => t.isHelipad || (t.treasure && !this.capturedTreasures[t.treasure])) || adjFlooded[0];
    if (critical) {
      this.shoreUp(active.id, critical.id);
      return true;
    }

    // 4. Move toward a needed treasure tile (or Fools' Landing if all 4 captured)
    let goalTile = this.allTreasuresCaptured() ? this.getTile('fools_landing') : null;
    if (!goalTile) {
      for (const tid of ['earth', 'wind', 'fire', 'ocean']) {
        if (!this.capturedTreasures[tid] && active.hand.filter((c) => c.treasure === tid).length >= 3) {
          goalTile = this.tiles.find((t) => t.treasure === tid && t.state !== 'sunk');
          if (goalTile) break;
        }
      }
    }
    if (!goalTile) {
      goalTile = this.tiles.find((t) => t.state === 'flooded') || this.getTile('fools_landing');
    }

    const candidates = this.tiles.filter((t) => t.state !== 'sunk' && this.isAdjacent(cur, t, active.role.id === 'explorer'));
    if (candidates.length > 0 && goalTile && goalTile.id !== cur.id) {
      candidates.sort(
        (a, b) =>
          Math.abs(a.row - goalTile.row) + Math.abs(a.col - goalTile.col) -
          (Math.abs(b.row - goalTile.row) + Math.abs(b.col - goalTile.col))
      );
      this.movePlayer(active.id, candidates[0].id);
      return true;
    }

    this.endTurn(active.id);
    return true;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    return {
      gameType: 'forbiddenisland',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      coopWon: this.coopWon,
      waterLevel: this.waterLevel,
      floodPerTurn: WATER_LEVEL_DRAW_COUNT[Math.min(this.waterLevel, WATER_LEVEL_DRAW_COUNT.length - 1)] || 2,
      capturedTreasures: this.capturedTreasures,
      actionsLeft: this.actionsLeft,
      tiles: this.tiles,
      myHand: viewer ? viewer.hand : [],
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        role: p.role,
        tileId: p.tileId,
        hand: p.hand
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
