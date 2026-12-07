import {
  RACING_CAMELS,
  CRAZY_CAMELS,
  ALL_CAMELS_BY_ID,
  RACING_CAMEL_IDS,
  CRAZY_CAMEL_IDS,
  LEG_BET_TIERS,
  OVERALL_PAYOUTS,
  TRACK_LENGTH,
  CAMEL_SEAT_COLORS
} from '../shared/camelCards.js';

const AI_NAMES = [
  'Bot Cleopatra',
  'Bot Ramsés',
  'Bot Anubis',
  'Bot Nefertiti',
  'Bot Tutankamón',
  'Bot Horus',
  'Bot Isis'
];

const DISCONNECT_GRACE_MS = 3 * 60 * 1000;

function rollDie1to3() {
  return Math.floor(Math.random() * 3) + 1;
}

export class CamelUpGame {
  constructor(roomId, isPublic = false) {
    this.gameType = 'camelup';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.phase = 'lobby'; // lobby | playing | leg_summary | finished
    this.players = [];
    this.hostPlayerId = null;

    this.leg = 1;
    this.turnIndex = 0;
    this.track = Array.from({ length: 20 }, () => []); // 0..15 track, 16..19 finish overshoot
    this.pyramidDice = []; // remaining dice in pyramid (start with 6, leg ends after 5 rolled)
    this.rolledDice = []; // [{ dieColor, camelId, value, bySeat }]
    this.legTickets = {}; // camelId -> [5, 3, 2, 2]
    this.overallWinnerBets = []; // [{ playerId, seatIndex, camelId }]
    this.overallLoserBets = []; // [{ playerId, seatIndex, camelId }]
    this.lastRoll = null; // { dieColor, camelId, value, bySeat, tileHit }
    this.lastLegSummary = null;
    this.finalPayoutBreakdown = null;

    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
    this.lastActivity = Date.now();
  }

  // === LOBBY & CONNECTION MANAGEMENT ===

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    const cleanName = String(name || 'Jugador').trim().slice(0, 18) || 'Jugador';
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
        for (const b of this.overallWinnerBets) {
          if (b.playerId === oldId) b.playerId = playerId;
        }
        for (const b of this.overallLoserBets) {
          if (b.playerId === oldId) b.playerId = playerId;
        }
        this.pushLog(`🔄 ${existing.name} se ha reconectado al desierto.`, existing.color);
        this.lastActivity = Date.now();
        return { ok: true, seatIndex: existing.seatIndex, rejoined: true };
      }
    }

    if (this.phase !== 'lobby') {
      const aiSeat = this.players.find((p) => p.isAI);
      if (!aiSeat) {
        return { ok: false, error: 'La carrera de Camel Up ya comenzó y está llena.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = token;
      aiSeat.name = cleanName;
      aiSeat.color = color || aiSeat.color;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      this.pushLog(`🐪 ${cleanName} se une tomando el puesto de un Bot.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex };
    }

    if (this.players.length >= 8) {
      return { ok: false, error: 'La sala está llena (máximo 8 jugadores).' };
    }

    const seatIndex = this.players.length;
    const assignedColor = color || CAMEL_SEAT_COLORS[seatIndex % CAMEL_SEAT_COLORS.length];
    this.players.push(this.createPlayerObject(playerId, seatIndex, token, cleanName, assignedColor, false));
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.pushLog(`🐪 ${cleanName} llegó a las pirámides.`, assignedColor);
    this.lastActivity = Date.now();
    return { ok: true, seatIndex };
  }

  createPlayerObject(id, seatIndex, sessionToken, name, color, isAI) {
    return {
      id,
      seatIndex,
      sessionToken,
      name,
      color,
      isAI,
      connected: true,
      disconnectedAt: null,
      coins: 3,
      pyramidTickets: 0,
      legBets: [],
      overallCardsLeft: [...RACING_CAMEL_IDS],
      desertTile: null // { spaceIndex, type: 'oasis' | 'mirage' }
    };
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

  // === START RACE & LEG SETUP ===

  startGame(requestingPlayerId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'La carrera ya está en marcha.' };
    }
    if (this.hostPlayerId && requestingPlayerId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la carrera.' };
    }

    this.players = this.players.filter((p) => !p.isAI);
    const targetCount = fillWithBots
      ? Math.max(2, Math.min(8, Math.max(totalSeats, this.players.length)))
      : Math.max(2, this.players.length);

    if (this.players.length < 2 && !fillWithBots) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores (o activa Bots IA).' };
    }

    this.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.coins = 3;
      p.pyramidTickets = 0;
      p.legBets = [];
      p.overallCardsLeft = [...RACING_CAMEL_IDS];
      p.desertTile = null;
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push(
        this.createPlayerObject(
          `ai-cam-${seatIndex}-${Date.now()}`,
          seatIndex,
          null,
          AI_NAMES[aiIdx++ % AI_NAMES.length],
          CAMEL_SEAT_COLORS[seatIndex % CAMEL_SEAT_COLORS.length],
          true
        )
      );
    }

    // Initialize 16-space track (+ overshoot 16..19)
    this.track = Array.from({ length: 20 }, () => []);

    // Place 5 racing camels on spaces 0..2 (casillas 1..3) using random dice (1..3)
    const shuffledRacing = [...RACING_CAMEL_IDS].sort(() => Math.random() - 0.5);
    for (const cid of shuffledRacing) {
      const startSpace = rollDie1to3() - 1; // 0, 1 or 2
      this.track[startSpace].push(cid);
    }

    // Place 2 crazy camels on spaces 15, 14, or 13 (casillas 16, 15, 14) running backwards!
    const shuffledCrazy = [...CRAZY_CAMEL_IDS].sort(() => Math.random() - 0.5);
    for (const cid of shuffledCrazy) {
      const startSpace = TRACK_LENGTH - rollDie1to3(); // 15, 14 or 13
      this.track[startSpace].push(cid);
    }

    this.leg = 1;
    this.turnIndex = 0;
    this.overallWinnerBets = [];
    this.overallLoserBets = [];
    this.lastRoll = null;
    this.lastLegSummary = null;
    this.finalPayoutBreakdown = null;
    this.winnerSeat = null;
    this.winnerSeats = [];
    this.winReason = '';
    this.log = [];

    this.setupLeg();
    this.phase = 'playing';
    this.pushLog('🐪 ¡Arranca la gran carrera de Camel Up! Empiezas con 3🪙. ¡Haz tus apuestas!', '#facc15');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  setupLeg() {
    this.pyramidDice = [...RACING_CAMEL_IDS, 'crazy'];
    this.rolledDice = [];
    this.legTickets = {};
    for (const cid of RACING_CAMEL_IDS) {
      this.legTickets[cid] = [...LEG_BET_TIERS];
    }
    for (const p of this.players) {
      p.pyramidTickets = 0;
      p.legBets = [];
      p.desertTile = null;
    }
  }

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  // === TRACK HELPERS ===

  findCamel(camelId) {
    for (let s = 0; s < this.track.length; s++) {
      const idx = this.track[s].indexOf(camelId);
      if (idx !== -1) return { space: s, stackIdx: idx };
    }
    return null;
  }

  getRacingRanking() {
    const order = [];
    for (let s = this.track.length - 1; s >= 0; s--) {
      const stack = this.track[s];
      for (let i = stack.length - 1; i >= 0; i--) {
        if (RACING_CAMEL_IDS.includes(stack[i])) {
          order.push(stack[i]);
        }
      }
    }
    return order;
  }

  getDesertTileAt(spaceIndex) {
    for (const p of this.players) {
      if (p.desertTile && p.desertTile.spaceIndex === spaceIndex) {
        return { owner: p, tile: p.desertTile };
      }
    }
    return null;
  }

  getValidTileSpaces(playerId) {
    const valid = [];
    for (let s = 1; s < TRACK_LENGTH; s++) {
      // Cannot place on space with any camel
      if (this.track[s].length > 0) continue;
      // Cannot place on or adjacent to another player's tile
      let blocked = false;
      for (const p of this.players) {
        if (p.id === playerId || !p.desertTile) continue;
        if (Math.abs(p.desertTile.spaceIndex - s) <= 1) {
          blocked = true;
          break;
        }
      }
      if (!blocked) valid.push(s);
    }
    return valid;
  }

  // === 4 OFFICIAL PLAYER ACTIONS ===

  // 1. Shake Pyramid (Roll 1 random die from pyramid + earn 1 Pyramid Ticket = +1 coin)
  rollPyramid(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La etapa no está activa.' };
    if (this.pyramidDice.length <= 1) return { ok: false, error: 'Ya salieron los 5 dados de esta etapa.' };

    const dieIdx = Math.floor(Math.random() * this.pyramidDice.length);
    const dieColor = this.pyramidDice.splice(dieIdx, 1)[0];
    const value = rollDie1to3();

    let camelId = dieColor;
    let isCrazy = false;

    if (dieColor === 'crazy') {
      isCrazy = true;
      // Official 2nd Ed. Crazy Camel rule:
      // If ONLY ONE crazy camel is carrying racing camel(s) on top, that crazy camel MUST move!
      const isCarryingRacing = (cid) => {
        const pos = this.findCamel(cid);
        if (!pos) return false;
        const above = this.track[pos.space].slice(pos.stackIdx + 1);
        return above.some((id) => RACING_CAMEL_IDS.includes(id));
      };
      const whiteCarry = isCarryingRacing('white');
      const blackCarry = isCarryingRacing('black');
      if (whiteCarry && !blackCarry) {
        camelId = 'white';
      } else if (blackCarry && !whiteCarry) {
        camelId = 'black';
      } else {
        camelId = Math.random() < 0.5 ? 'white' : 'black';
      }
    }

    active.pyramidTickets += 1;
    const pos = this.findCamel(camelId);
    const movingGroup = this.track[pos.space].splice(pos.stackIdx);

    let dest = isCrazy ? pos.space - value : pos.space + value;
    if (isCrazy && dest < 0) {
      dest = ((dest % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    }

    let tileHit = null;
    if (dest >= 0 && dest < TRACK_LENGTH) {
      const foundTile = this.getDesertTileAt(dest);
      if (foundTile) {
        const { owner, tile } = foundTile;
        owner.coins += 1;
        tileHit = { ownerSeat: owner.seatIndex, ownerName: owner.name, type: tile.type, space: dest };

        if (tile.type === 'oasis') {
          // Oasis: +1 in camel's movement direction, lands ON TOP
          dest = isCrazy ? (dest - 1 + TRACK_LENGTH) % TRACK_LENGTH : dest + 1;
          this.track[dest].push(...movingGroup);
        } else {
          // Mirage: -1 in camel's movement direction, lands UNDERNEATH!
          dest = isCrazy ? (dest + 1) % TRACK_LENGTH : Math.max(0, dest - 1);
          this.track[dest].unshift(...movingGroup);
        }
        this.pushLog(
          `${tile.type === 'oasis' ? '🌴 Oasis (+1)' : '🏜️ Espejismo (-1)'} de ${owner.name} activado (+1🪙)!`,
          owner.color
        );
      } else {
        this.track[dest].push(...movingGroup);
      }
    } else {
      const clampedDest = Math.min(19, Math.max(0, dest));
      this.track[clampedDest].push(...movingGroup);
      dest = clampedDest;
    }

    const rollRecord = { dieColor, camelId, value, bySeat: active.seatIndex, tileHit, toSpace: dest };
    this.rolledDice.push(rollRecord);
    this.lastRoll = rollRecord;

    const cDef = ALL_CAMELS_BY_ID[camelId];
    const stackLabel = movingGroup.length > 1 ? ` (llevando ${movingGroup.length - 1} encima!)` : '';
    const spaceLabel = dest >= TRACK_LENGTH ? '🏁 ¡META!' : `Casilla ${dest + 1}`;
    this.pushLog(
      `🔺 ${active.name} agitó la pirámide: ${cDef.emoji} ${cDef.name} ${isCrazy ? 'retrocede' : 'avanza'} ${value} → ${spaceLabel}${stackLabel}`,
      cDef.hex
    );
    this.emitEvent('camel_roll', rollRecord);

    // Check if ANY racing camel crossed the Finish Line (>= 16)
    const raceFinished = this.hasRaceFinished();
    if (raceFinished) {
      this.finishRace();
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // Check if 5 dice have been rolled (1 left in pyramid) -> End of Leg!
    if (this.rolledDice.length >= 5) {
      this.scoreLeg(false);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // 2. Take Top Leg Betting Ticket
  takeLegBet(playerId, camelId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La etapa no está activa.' };
    if (!RACING_CAMEL_IDS.includes(camelId)) return { ok: false, error: 'Solo puedes apostar a los 5 camellos de carrera.' };

    const stack = this.legTickets[camelId];
    if (!stack || stack.length === 0) {
      return { ok: false, error: 'Ya no quedan boletos de etapa para ese camello.' };
    }

    const value = stack.shift();
    active.legBets.push({ camelId, value });
    const cDef = ALL_CAMELS_BY_ID[camelId];
    this.pushLog(`🎟️ ${active.name} cogió un boleto de etapa de ${cDef.emoji} ${cDef.name} (${value}🪙).`, active.color);
    this.emitEvent('camel_bet', { seat: active.seatIndex, camelId, value });

    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // 3. Place or Move Desert Tile (Oasis +1 / Mirage -1)
  placeDesertTile(playerId, spaceIndex, tileType) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La etapa no está activa.' };

    const s = Number(spaceIndex);
    const type = tileType === 'mirage' ? 'mirage' : 'oasis';
    const validSpaces = this.getValidTileSpaces(playerId);
    if (!validSpaces.includes(s)) {
      return { ok: false, error: 'Casilla no válida: debe estar libre de camellos y sin losetas adyacentes (casillas 2–16).' };
    }

    active.desertTile = { spaceIndex: s, type };
    this.pushLog(
      `${type === 'oasis' ? '🌴' : '🏜️'} ${active.name} colocó ${type === 'oasis' ? 'Oasis (+1)' : 'Espejismo (-1)'} en la Casilla ${s + 1}.`,
      active.color
    );
    this.emitEvent('camel_tile_placed', { seat: active.seatIndex, spaceIndex: s, type });

    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // 4. Place Secret Overall Winner or Overall Loser Bet Card
  placeOverallBet(playerId, targetType, camelId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'La etapa no está activa.' };
    if (!RACING_CAMEL_IDS.includes(camelId)) return { ok: false, error: 'Camello no válido.' };

    const cardIdx = active.overallCardsLeft.indexOf(camelId);
    if (cardIdx === -1) {
      return { ok: false, error: 'Ya usaste tu carta de apuesta final de ese camello.' };
    }

    active.overallCardsLeft.splice(cardIdx, 1);
    const bet = { playerId: active.id, seatIndex: active.seatIndex, camelId };
    if (targetType === 'loser') {
      this.overallLoserBets.push(bet);
      this.pushLog(`🐌 ${active.name} apostó en secreto al PERDEDOR FINAL (#${this.overallLoserBets.length}).`, active.color);
    } else {
      this.overallWinnerBets.push(bet);
      this.pushLog(`🏆 ${active.name} apostó en secreto al GANADOR FINAL (#${this.overallWinnerBets.length}).`, active.color);
    }
    this.emitEvent('camel_overall_bet', { seat: active.seatIndex, targetType: targetType === 'loser' ? 'loser' : 'winner' });

    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  continueNextLeg() {
    if (this.phase !== 'leg_summary') return { ok: false, error: 'No estamos esperando nueva etapa.' };
    this.leg += 1;
    this.setupLeg();
    this.phase = 'playing';
    this.advanceTurn();
    this.pushLog(`🐪 ¡Comienza la Etapa ${this.leg}! Todos los dados vuelven a la pirámide.`, '#facc15');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SCORING & RACE FINISH ===

  hasRaceFinished() {
    for (let s = TRACK_LENGTH; s < this.track.length; s++) {
      if (this.track[s].some((cid) => RACING_CAMEL_IDS.includes(cid))) {
        return true;
      }
    }
    return false;
  }

  scoreLeg(isRaceEnd = false) {
    const ranking = this.getRacingRanking();
    const first = ranking[0];
    const second = ranking[1];
    const payouts = [];

    for (const p of this.players) {
      let delta = p.pyramidTickets;
      for (const bet of p.legBets) {
        if (bet.camelId === first) delta += bet.value;
        else if (bet.camelId === second) delta += 1;
        else delta -= 1;
      }
      const before = p.coins;
      p.coins = Math.max(0, p.coins + delta);
      payouts.push({
        seatIndex: p.seatIndex,
        name: p.name,
        delta: p.coins - before,
        pyramidTickets: p.pyramidTickets,
        legBetsCount: p.legBets.length
      });
    }

    const fDef = ALL_CAMELS_BY_ID[first];
    const sDef = ALL_CAMELS_BY_ID[second];
    this.lastLegSummary = `💰 Fin Etapa ${this.leg}: 1.º ${fDef.emoji} ${fDef.name}, 2.º ${sDef.emoji} ${sDef.name}`;
    this.pushLog(this.lastLegSummary, '#facc15');
    this.emitEvent('camel_leg_scored', { leg: this.leg, first, second, payouts });

    if (!isRaceEnd) {
      this.phase = 'leg_summary';
    }
  }

  finishRace() {
    // 1. Score final leg first
    this.scoreLeg(true);

    // 2. Score Overall Winner & Overall Loser chronological stacks
    const ranking = this.getRacingRanking();
    const raceWinner = ranking[0];
    const raceLoser = ranking[ranking.length - 1];

    const resolveOverallStack = (bets, targetCamelId) => {
      let correctCount = 0;
      const results = [];
      for (const b of bets) {
        const p = this.players.find((pl) => pl.seatIndex === b.seatIndex);
        if (!p) continue;
        let delta = -1;
        if (b.camelId === targetCamelId) {
          delta = OVERALL_PAYOUTS[Math.min(correctCount, OVERALL_PAYOUTS.length - 1)];
          correctCount++;
        }
        p.coins = Math.max(0, p.coins + delta);
        results.push({
          seatIndex: p.seatIndex,
          name: p.name,
          camelId: b.camelId,
          delta
        });
      }
      return results;
    };

    const winnerResults = resolveOverallStack(this.overallWinnerBets, raceWinner);
    const loserResults = resolveOverallStack(this.overallLoserBets, raceLoser);

    this.finalPayoutBreakdown = {
      raceWinner,
      raceLoser,
      winnerResults,
      loserResults
    };

    const maxCoins = Math.max(...this.players.map((p) => p.coins));
    const winners = this.players.filter((p) => p.coins === maxCoins);
    this.winnerSeat = winners[0].seatIndex;
    this.winnerSeats = winners.map((w) => w.seatIndex);

    const wCamel = ALL_CAMELS_BY_ID[raceWinner];
    const lCamel = ALL_CAMELS_BY_ID[raceLoser];
    this.winReason =
      winners.length > 1
        ? `🏆 ¡Empate en la cima con ${maxCoins}🪙! (Ganó ${wCamel.emoji} ${wCamel.name}, último ${lCamel.emoji} ${lCamel.name})`
        : `🏆 ¡${winners[0].name} gana Camel Up con ${maxCoins}🪙! (Ganó ${wCamel.emoji} ${wCamel.name}, último ${lCamel.emoji} ${lCamel.name})`;

    this.phase = 'finished';
    this.pushLog(this.winReason, '#facc15');
    this.emitEvent('camel_race_finished', {
      raceWinner,
      raceLoser,
      winnerSeats: this.winnerSeats
    });
  }

  advanceTurn() {
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
  }

  // === SMART AI BOTS ===

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    const ranking = this.getRacingRanking();
    const leader = ranking[0];
    const runnerUp = ranking[1];
    const trailer = ranking[ranking.length - 1];
    const leaderPos = this.findCamel(leader)?.space ?? 0;

    // 1. Late-race smart Overall Winner / Loser bet
    if (leaderPos >= 9 && Math.random() < 0.35) {
      if (active.overallCardsLeft.includes(leader) && this.overallWinnerBets.length < 4) {
        this.placeOverallBet(active.id, 'winner', leader);
        return true;
      }
      if (active.overallCardsLeft.includes(trailer) && this.overallLoserBets.length < 4) {
        this.placeOverallBet(active.id, 'loser', trailer);
        return true;
      }
    }

    // 2. Grab valuable leg ticket (5 or 3) on current leader or runner-up
    const leaderTop = this.legTickets[leader]?.[0] || 0;
    const secondTop = this.legTickets[runnerUp]?.[0] || 0;
    if (leaderTop >= 3 && (this.rolledDice.length >= 2 || Math.random() < 0.55)) {
      this.takeLegBet(active.id, leader);
      return true;
    }
    if (secondTop === 5 && this.rolledDice.length >= 1 && Math.random() < 0.45) {
      this.takeLegBet(active.id, runnerUp);
      return true;
    }

    // 3. Place Oasis/Mirage ahead of the lead pack if tile not placed yet
    if (!active.desertTile && this.rolledDice.length <= 2 && Math.random() < 0.3) {
      const valid = this.getValidTileSpaces(active.id);
      const preferred = valid.find((s) => s >= leaderPos + 1 && s <= leaderPos + 3);
      if (preferred !== undefined) {
        const type = Math.random() < 0.65 ? 'oasis' : 'mirage';
        this.placeDesertTile(active.id, preferred, type);
        return true;
      }
    }

    // 4. Default: shake the pyramid for +1 coin & race action!
    this.rollPyramid(active.id);
    return true;
  }

  // === LOG, CHAT & STATE SERIALIZATION ===

  pushLog(text, color = '#eab308') {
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
    const revealOverall = this.phase === 'finished';

    return {
      gameType: 'camelup',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      leg: this.leg,
      turnIndex: this.turnIndex,
      track: this.track.map((stack) => [...stack]),
      ranking: this.getRacingRanking(),
      pyramidRemainingCount: this.pyramidDice.length,
      pyramidRemainingColors: [...this.pyramidDice],
      rolledDice: this.rolledDice.map((d) => ({ ...d })),
      legTickets: Object.fromEntries(
        RACING_CAMEL_IDS.map((cid) => [cid, [...(this.legTickets[cid] || [])]])
      ),
      overallWinnerCount: this.overallWinnerBets.length,
      overallLoserCount: this.overallLoserBets.length,
      myOverallCardsLeft: viewer ? [...viewer.overallCardsLeft] : [],
      myValidTileSpaces: viewer ? this.getValidTileSpaces(viewer.id) : [],
      myOverallBets: viewer
        ? {
            winner: this.overallWinnerBets.filter((b) => b.seatIndex === viewer.seatIndex).map((b) => b.camelId),
            loser: this.overallLoserBets.filter((b) => b.seatIndex === viewer.seatIndex).map((b) => b.camelId)
          }
        : { winner: [], loser: [] },
      finalPayoutBreakdown: revealOverall ? this.finalPayoutBreakdown : null,
      lastRoll: this.lastRoll,
      lastLegSummary: this.lastLegSummary,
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
        coins: p.coins,
        pyramidTickets: p.pyramidTickets,
        legBets: p.legBets.map((b) => ({ ...b })),
        overallCardsRemaining: p.overallCardsLeft.length,
        desertTile: p.desertTile ? { ...p.desertTile } : null
      })),
      log: this.log.slice(0, 18),
      chat: this.chat
    };
  }

  getState() {
    return this.getStateForPlayer(null);
  }
}
