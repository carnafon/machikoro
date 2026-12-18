import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  SPLENDOR_GEMS,
  SPLENDOR_COLOR_IDS,
  SPLENDOR_TARGET_VP,
  SPLENDOR_NOBLES,
  buildSplendorDecks
} from '../shared/splendorCards.js';

const AI_NAMES = ['Medici (IA)', 'Borgia (IA)', 'Da Vinci (IA)'];

export class SplendorGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('splendor', roomId, isPublic, 4);
    this.bank = { white: 7, blue: 7, green: 7, red: 7, black: 7, gold: 5 };
    this.decks = { 1: [], 2: [], 3: [] };
    this.rows = { 1: [], 2: [], 3: [] }; // 4 face-up cards per tier
    this.nobles = [];
    this.finalRoundTriggered = false;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay mercaderes sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(4, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(4, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Splendor necesita al menos 2 jugadores.' };

    const gemCount = targetCount === 2 ? 4 : targetCount === 3 ? 5 : 7;
    this.bank = { white: gemCount, blue: gemCount, green: gemCount, red: gemCount, black: gemCount, gold: 5 };

    const built = buildSplendorDecks();
    this.decks = { 1: shuffle(built.tier1), 2: shuffle(built.tier2), 3: shuffle(built.tier3) };
    this.rows = { 1: [], 2: [], 3: [] };
    for (const tier of [1, 2, 3]) {
      for (let i = 0; i < 4; i++) {
        if (this.decks[tier].length > 0) this.rows[tier].push(this.decks[tier].pop());
      }
    }
    this.nobles = shuffle(SPLENDOR_NOBLES).slice(0, targetCount + 1);
    this.finalRoundTriggered = false;

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        tokens: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
        bonuses: { white: 0, blue: 0, green: 0, red: 0, black: 0 },
        cards: [],
        reserved: [],
        nobles: [],
        vp: 0
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `spl-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        tokens: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
        bonuses: { white: 0, blue: 0, green: 0, red: 0, black: 0 },
        cards: [],
        reserved: [],
        nobles: [],
        vp: 0
      });
    }

    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(`💎 ¡Comienza SPLENDOR! Alcanza ${SPLENDOR_TARGET_VP} Puntos de Prestigio para reinar en el Renacimiento.`, '#3b82f6');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  totalTokens(player) {
    return Object.values(player.tokens).reduce((s, n) => s + n, 0);
  }

  canAffordCard(player, card) {
    let goldNeeded = 0;
    for (const [col, req] of Object.entries(card.cost || {})) {
      const effective = Math.max(0, req - (player.bonuses[col] || 0));
      const paid = Math.min(player.tokens[col] || 0, effective);
      goldNeeded += effective - paid;
    }
    return goldNeeded <= (player.tokens.gold || 0);
  }

  payForCard(player, card) {
    let goldNeeded = 0;
    for (const [col, req] of Object.entries(card.cost || {})) {
      const effective = Math.max(0, req - (player.bonuses[col] || 0));
      const paid = Math.min(player.tokens[col] || 0, effective);
      player.tokens[col] -= paid;
      this.bank[col] += paid;
      goldNeeded += effective - paid;
    }
    if (goldNeeded > 0) {
      player.tokens.gold -= goldNeeded;
      this.bank.gold += goldNeeded;
    }
  }

  trimTokensTo10(player) {
    while (this.totalTokens(player) > 10) {
      // Return excess non-gold gem with highest count
      const cols = [...SPLENDOR_COLOR_IDS, 'gold'].filter((c) => player.tokens[c] > 0);
      cols.sort((a, b) => (a === 'gold' ? 1 : b === 'gold' ? -1 : player.tokens[b] - player.tokens[a]));
      const drop = cols[0];
      if (!drop) break;
      player.tokens[drop] -= 1;
      this.bank[drop] += 1;
    }
  }

  checkNoblesAndAdvance(player) {
    // Visit at most 1 Noble automatically if requirements met
    const nIdx = this.nobles.findIndex((n) =>
      Object.entries(n.req).every(([col, req]) => (player.bonuses[col] || 0) >= req)
    );
    if (nIdx >= 0) {
      const noble = this.nobles.splice(nIdx, 1)[0];
      player.nobles.push(noble);
      player.vp += noble.vp;
      this.pushLog(`👑 ¡El Noble ${noble.name} visita a ${player.name} (+${noble.vp} Prestigio)!`, '#facc15');
      this.emitEvent('splendor_noble', { seat: player.seatIndex, noble: noble.name });
    }

    if (player.vp >= SPLENDOR_TARGET_VP) {
      this.finalRoundTriggered = true;
    }

    const nextIdx = (this.turnIndex + 1) % this.players.length;
    if (this.finalRoundTriggered && nextIdx === 0) {
      const ranked = [...this.players].sort((a, b) => b.vp - a.vp || a.cards.length - b.cards.length);
      this.finishGame(ranked[0].seatIndex, `💎 ¡${ranked[0].name} gana Splendor con ${ranked[0].vp} Puntos de Prestigio!`);
      return;
    }

    this.turnIndex = nextIdx;
    this.turnNumber += 1;
  }

  takeGems(playerId, colors = []) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };

    const clean = (colors || []).filter((c) => SPLENDOR_COLOR_IDS.includes(c));
    if (clean.length === 0) return { ok: false, error: 'Elige gemas para tomar.' };

    // Case A: 2 of the same color (requires >= 4 in bank!)
    if (clean.length === 2 && clean[0] === clean[1]) {
      const col = clean[0];
      if (this.bank[col] < 4) return { ok: false, error: `Para coger 2 de ${SPLENDOR_GEMS[col].name} debe haber al menos 4 en la banca.` };
      this.bank[col] -= 2;
      active.tokens[col] += 2;
      this.trimTokensTo10(active);
      this.pushLog(`${SPLENDOR_GEMS[col].emoji} ${active.name} toma 2 gemas de ${SPLENDOR_GEMS[col].name}.`, active.color);
    } else {
      // Case B: Up to 3 distinct available colors
      const uniq = Array.from(new Set(clean)).slice(0, 3);
      for (const col of uniq) {
        if (this.bank[col] <= 0) return { ok: false, error: `No quedan gemas de ${SPLENDOR_GEMS[col].name}.` };
      }
      for (const col of uniq) {
        this.bank[col] -= 1;
        active.tokens[col] += 1;
      }
      this.trimTokensTo10(active);
      this.pushLog(
        `💎 ${active.name} toma ${uniq.map((c) => SPLENDOR_GEMS[c].emoji).join(' ')}.`,
        active.color
      );
    }

    this.emitEvent('splendor_gems', { seat: active.seatIndex });
    this.checkNoblesAndAdvance(active);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  buyCard(playerId, tier, indexOrUid, fromReserved = false) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };

    let card = null;
    if (fromReserved) {
      const idx = active.reserved.findIndex((c) => c.uid === indexOrUid);
      if (idx === -1) return { ok: false, error: 'Carta reservada no encontrada.' };
      card = active.reserved[idx];
      if (!this.canAffordCard(active, card)) return { ok: false, error: 'No tienes gemas suficientes para esa carta.' };
      active.reserved.splice(idx, 1);
    } else {
      const row = this.rows[Number(tier)];
      const idx = Number(indexOrUid);
      if (!row || !row[idx]) return { ok: false, error: 'Carta no disponible.' };
      card = row[idx];
      if (!this.canAffordCard(active, card)) return { ok: false, error: 'No tienes gemas suficientes.' };
      row.splice(idx, 1);
      if (this.decks[Number(tier)].length > 0) row.push(this.decks[Number(tier)].pop());
    }

    this.payForCard(active, card);
    active.cards.push(card);
    active.bonuses[card.bonus] += 1;
    active.vp += card.vp;
    this.pushLog(
      `✨ ${active.name} compra carta Nv.${card.tier} (${SPLENDOR_GEMS[card.bonus].emoji}${card.vp ? ` +${card.vp}⭐` : ''}).`,
      active.color
    );
    this.emitEvent('splendor_buy', { seat: active.seatIndex, tier: card.tier });
    this.checkNoblesAndAdvance(active);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  reserveCard(playerId, tier, index) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };
    if (active.reserved.length >= 3) return { ok: false, error: 'Máximo 3 cartas reservadas.' };

    const row = this.rows[Number(tier)];
    const idx = Number(index);
    if (!row || !row[idx]) return { ok: false, error: 'Carta no disponible.' };
    const card = row.splice(idx, 1)[0];
    if (this.decks[Number(tier)].length > 0) row.push(this.decks[Number(tier)].pop());
    active.reserved.push(card);

    if (this.bank.gold > 0) {
      this.bank.gold -= 1;
      active.tokens.gold += 1;
      this.trimTokensTo10(active);
    }
    this.pushLog(`🔖 ${active.name} reserva una carta de Nivel ${card.tier} (+1🪙 Oro).`, '#facc15');
    this.checkNoblesAndAdvance(active);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    const nobleNeedScore = (bonusCol) => {
      if (diff !== 'hard' || !bonusCol) return 0;
      let sc = 0;
      for (const n of this.nobles || []) {
        const req = n.req?.[bonusCol] || 0;
        if (req > (active.bonuses[bonusCol] || 0)) {
          sc += 12;
        }
      }
      return sc;
    };

    const missingGemsFor = (card) =>
      Object.entries(card.cost || {}).reduce(
        (s, [col, req]) => s + Math.max(0, req - (active.bonuses[col] || 0) - (active.tokens[col] || 0)),
        0
      );

    // 1. Buy best affordable card (hard weights Noble synergy + VP efficiency; easy picks more casually)
    const affordable = [];
    for (const c of active.reserved) {
      if (this.canAffordCard(active, c)) {
        const sc = c.vp * 14 + nobleNeedScore(c.bonus) + 4;
        affordable.push({ fromReserved: true, uid: c.uid, sc });
      }
    }
    for (const tier of [3, 2, 1]) {
      this.rows[tier].forEach((c, idx) => {
        if (this.canAffordCard(active, c)) {
          const sc = c.vp * 14 + nobleNeedScore(c.bonus) + (4 - tier) * 2;
          affordable.push({ fromReserved: false, tier, idx, sc });
        }
      });
    }
    if (affordable.length > 0) {
      affordable.sort((a, b) => b.sc - a.sc);
      const chosen = diff === 'easy' ? affordable[Math.floor(Math.random() * affordable.length)] : affordable[0];
      if (chosen.fromReserved) this.buyCard(active.id, 0, chosen.uid, true);
      else this.buyCard(active.id, chosen.tier, chosen.idx, false);
      return true;
    }

    // 1b. On hard, proactively reserve a high-VP (3+ VP) card when almost affordable or blocking a rival!
    if (diff === 'hard' && active.reserved.length < 3 && this.bank.gold > 0) {
      for (const tier of [3, 2]) {
        for (let idx = 0; idx < this.rows[tier].length; idx++) {
          const c = this.rows[tier][idx];
          if ((c.vp || 0) >= 3 && missingGemsFor(c) <= 2) {
            if (this.reserveCard(active.id, tier, idx).ok) return true;
          }
        }
      }
    }

    // 2. Pick gems aimed at best target card (hard weights VP + Noble progress / missing gems!)
    const allOpen = [...active.reserved, ...this.rows[1], ...this.rows[2], ...this.rows[3]];
    if (diff === 'hard') {
      allOpen.sort((a, b) => {
        const val = (card) => {
          const miss = Math.max(1, missingGemsFor(card));
          return ((card.vp || 0) * 6 + nobleNeedScore(card.bonus) + 5) / miss;
        };
        return val(b) - val(a);
      });
    } else {
      allOpen.sort((a, b) => missingGemsFor(a) - missingGemsFor(b));
    }

    const goal = diff === 'easy' ? allOpen[Math.floor(Math.random() * Math.min(4, allOpen.length))] : allOpen[0];

    // On hard, take 2 of the same color if goal needs >=2 of it and bank >=4
    if (diff === 'hard' && goal) {
      for (const [col, req] of Object.entries(goal.cost || {})) {
        const need = req - (active.bonuses[col] || 0) - (active.tokens[col] || 0);
        if (need >= 2 && (this.bank[col] || 0) >= 4) {
          if (this.takeGems(active.id, [col, col]).ok) return true;
        }
      }
    }

    const desired = [];
    if (goal && diff !== 'easy') {
      for (const [col, req] of Object.entries(goal.cost || {})) {
        const need = req - (active.bonuses[col] || 0) - (active.tokens[col] || 0);
        if (need > 0 && this.bank[col] > 0) desired.push(col);
      }
    }
    for (const col of shuffle(SPLENDOR_COLOR_IDS)) {
      if (desired.length >= 3) break;
      if (!desired.includes(col) && this.bank[col] > 0) desired.push(col);
    }

    if (desired.length > 0) {
      this.takeGems(active.id, desired.slice(0, 3));
      return true;
    }

    // Fallback reserve
    for (const tier of [1, 2, 3]) {
      if (this.rows[tier].length > 0 && active.reserved.length < 3) {
        this.reserveCard(active.id, tier, 0);
        return true;
      }
    }
    return false;
  }

  getStateForPlayer(_viewerPlayerId) {
    return {
      gameType: 'splendor',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      targetVP: SPLENDOR_TARGET_VP,
      finalRoundTriggered: this.finalRoundTriggered,
      bank: this.bank,
      rows: this.rows,
      deckCounts: { 1: this.decks[1].length, 2: this.decks[2].length, 3: this.decks[3].length },
      nobles: this.nobles,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        tokens: p.tokens || { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
        bonuses: p.bonuses || { white: 0, blue: 0, green: 0, red: 0, black: 0 },
        cardsCount: p.cards?.length || 0,
        reserved: p.reserved || [],
        nobles: p.nobles || [],
        vp: p.vp || 0
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
