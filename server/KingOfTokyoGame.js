import {
  TOKYO_TARGET_VP,
  TOKYO_DEFAULT_MAX_HP,
  TOKYO_DICE_FACES,
  TOKYO_MONSTERS,
  TOKYO_POWER_CARDS,
  TOKYO_CARDS_BY_ID
} from '../shared/tokyoCards.js';

const AI_NAMES = ['KaijuBot', 'Rex-9000', 'MekaAI', 'GigaBot', 'NovaAI'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class KingOfTokyoGame {
  constructor(roomId, isPublic = true) {
    this.gameType = 'kingoftokyo';
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();

    // 'lobby' | 'rolling' | 'yield_decision' | 'buy' | 'finished'
    this.phase = 'lobby';
    this.players = [];
    this.hostPlayerId = null;

    this.turnIndex = 0;
    this.turnNumber = 1;

    this.dice = []; // [{ id, face, kept }]
    this.rollsUsed = 0;
    this.maxRolls = 3;
    this.dealtDamageThisTurn = false;
    this.extraTurnQueued = false;

    this.deck = [];
    this.discardPile = [];
    this.market = []; // 3 visible power cards

    // Pending Tokyo yield prompts: [{ seatIndex, zone, attackerSeat, pendingDamageIfStay }]
    this.pendingYields = [];

    this.winnerSeat = null;
    this.winReason = '';

    this.log = [];
    this.chat = [];
    this.pendingEvents = [];
  }

  // === LOBBY & RECONNECT MANAGEMENT ===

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
      const aiSeat = this.players.find((p) => p.isAI && p.alive);
      if (!aiSeat) {
        return { ok: false, error: 'La mesa de King of Tokyo ya está completa con jugadores humanos.' };
      }
      aiSeat.id = playerId;
      aiSeat.sessionToken = sessionToken || playerId;
      aiSeat.isAI = false;
      aiSeat.connected = true;
      aiSeat.disconnectedAt = null;
      aiSeat.name = (name || 'Jugador').trim().slice(0, 18);
      if (color) aiSeat.color = color;
      this.pushLog(`🦖 ${aiSeat.name} tomó el control de ${aiSeat.monster.name}.`, aiSeat.color);
      this.lastActivity = Date.now();
      return { ok: true, seatIndex: aiSeat.seatIndex, rejoined: false };
    }

    if (this.players.length >= 6) {
      return { ok: false, error: 'La mesa de King of Tokyo ya tiene el máximo de 6 monstruos.' };
    }

    const seatIndex = this.players.length;
    const monster = TOKYO_MONSTERS[seatIndex % TOKYO_MONSTERS.length];
    const cleanName = (name || `Jugador ${seatIndex + 1}`).trim().slice(0, 18);
    const player = {
      id: playerId,
      sessionToken: sessionToken || playerId,
      seatIndex,
      name: cleanName,
      color: color || monster.color,
      monster,
      isAI: false,
      connected: true,
      disconnectedAt: null,
      hp: TOKYO_DEFAULT_MAX_HP,
      maxHp: TOKYO_DEFAULT_MAX_HP,
      vp: 0,
      energy: 0,
      alive: true,
      inTokyo: null, // 'city' | 'bay' | null
      cards: [] // array of card defs (Keep cards)
    };
    this.players.push(player);
    if (!this.hostPlayerId) this.hostPlayerId = playerId;
    this.lastActivity = Date.now();
    this.pushLog(`${monster.emoji} ${cleanName} (${monster.name}) entró a la sala de Tokio.`, player.color);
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
          p.monster = TOKYO_MONSTERS[i % TOKYO_MONSTERS.length];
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
          this.pushLog(`🤖 IA cubre temporalmente a ${p.name} (${p.monster.name}).`, p.color);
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

  getMaxPlayers() {
    return 6;
  }

  // === START GAME ===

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
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));

    if (targetCount < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 monstruos (activa Bots IA o invita amigos).' };
    }

    const monsters = shuffle(TOKYO_MONSTERS);

    this.players = [];
    humans.forEach((h, i) => {
      const monster = monsters[i % monsters.length];
      this.players.push({
        id: h.id,
        sessionToken: h.sessionToken || h.id,
        seatIndex: i,
        name: h.name,
        color: h.color || monster.color,
        monster,
        isAI: false,
        connected: h.connected !== false,
        disconnectedAt: h.disconnectedAt || null,
        hp: TOKYO_DEFAULT_MAX_HP,
        maxHp: TOKYO_DEFAULT_MAX_HP,
        vp: 0,
        energy: 0,
        alive: true,
        inTokyo: null,
        cards: []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const monster = monsters[seatIndex % monsters.length];
      this.players.push({
        id: `kot-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: `${monster.name} (IA)`,
        color: monster.color,
        monster,
        isAI: true,
        connected: true,
        disconnectedAt: null,
        hp: TOKYO_DEFAULT_MAX_HP,
        maxHp: TOKYO_DEFAULT_MAX_HP,
        vp: 0,
        energy: 0,
        alive: true,
        inTokyo: null,
        cards: []
      });
      aiIdx++;
    }

    this.deck = shuffle(TOKYO_POWER_CARDS.map((c) => ({ ...c })));
    this.discardPile = [];
    this.market = [];
    this.refillMarket();

    this.turnIndex = 0;
    this.turnNumber = 1;
    this.pendingYields = [];
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];

    const bayNote = targetCount >= 5 ? ' · 🌊 Bahía de Tokio ACTIVA (5–6 monstruos)' : '';
    this.pushLog(`🦖 ¡Comienza KING OF TOKYO! ${targetCount} Kaijus luchan por 20⭐ o ser el último en pie${bayNote}.`, '#22c55e');
    this.beginTurn(0);
    this.emitEvent('kot_started', { playerCount: targetCount });
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === HELPERS ===

  currentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  hasCard(player, cardId) {
    return player.cards.some((c) => c.id === cardId);
  }

  getAlivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  isTokyoBayActive() {
    return this.getAlivePlayers().length >= 5;
  }

  getTokyoOccupant(zone) {
    return this.players.find((p) => p.alive && p.inTokyo === zone) || null;
  }

  refillMarket() {
    while (this.market.length < 3) {
      if (this.deck.length === 0) {
        if (this.discardPile.length === 0) break;
        this.deck = shuffle(this.discardPile);
        this.discardPile = [];
      }
      this.market.push(this.deck.pop());
    }
  }

  enforceBayRule() {
    if (!this.isTokyoBayActive()) {
      const bayOccupant = this.getTokyoOccupant('bay');
      if (bayOccupant) {
        if (!this.getTokyoOccupant('city')) {
          bayOccupant.inTokyo = 'city';
          this.pushLog(`🌆 ${bayOccupant.monster.emoji} ${bayOccupant.name} pasa de la Bahía a Tokyo City.`, bayOccupant.color);
        } else {
          bayOccupant.inTokyo = null;
          this.pushLog(`🌊 Quedan ≤4 monstruos vivos: ${bayOccupant.name} abandona la Bahía de Tokio.`, '#38bdf8');
        }
      }
    }
  }

  addVP(player, amount, reason = '') {
    if (!player.alive || amount === 0) return;
    player.vp = Math.max(0, player.vp + amount);
    if (amount > 0) {
      this.emitEvent('kot_vp', { seat: player.seatIndex, amount, vp: player.vp });
    }
    if (reason) {
      this.pushLog(`${player.monster.emoji} ${player.name} ${amount > 0 ? `+${amount}` : amount}⭐ (${reason})`, player.color);
    }
  }

  healPlayer(player, amount, allowInTokyo = false) {
    if (!player.alive || amount <= 0) return 0;
    if (player.inTokyo && !allowInTokyo) return 0;
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    const healed = player.hp - before;
    if (healed > 0) {
      this.emitEvent('kot_heal', { seat: player.seatIndex, amount: healed });
    }
    return healed;
  }

  applyDamage(victim, rawAmount, sourceLabel = '') {
    if (!victim.alive || rawAmount <= 0) return 0;
    let dmg = rawAmount;
    if (dmg === 1 && this.hasCard(victim, 'armor_plating')) {
      this.pushLog(`🦾 Blindaje Pesado de ${victim.name} bloqueó 1 daño.`, '#94a3b8');
      return 0;
    }
    victim.hp = Math.max(0, victim.hp - dmg);
    this.emitEvent('kot_damage', { seat: victim.seatIndex, amount: dmg, hp: victim.hp });

    if (victim.hp <= 0) {
      victim.alive = false;
      const wasZone = victim.inTokyo;
      victim.inTokyo = null;
      // Discard dead monster's Keep cards back to discard pile
      if (victim.cards.length > 0) {
        this.discardPile.push(...victim.cards);
        victim.cards = [];
      }
      this.pushLog(
        `💀 ¡${victim.monster.emoji} ${victim.name} ha sido ELIMINADO${sourceLabel ? ` por ${sourceLabel}` : ''}!${wasZone ? ' Tokio queda libre.' : ''}`,
        '#f87171'
      );
      this.emitEvent('kot_eliminated', { seat: victim.seatIndex });
      this.enforceBayRule();
    }
    return dmg;
  }

  enterTokyo(player, preferredZone = null) {
    if (!player.alive || player.inTokyo) return false;
    let zone = null;
    if (preferredZone === 'city' && !this.getTokyoOccupant('city')) {
      zone = 'city';
    } else if (preferredZone === 'bay' && this.isTokyoBayActive() && !this.getTokyoOccupant('bay')) {
      zone = 'bay';
    } else if (!this.getTokyoOccupant('city')) {
      zone = 'city';
    } else if (this.isTokyoBayActive() && !this.getTokyoOccupant('bay')) {
      zone = 'bay';
    }
    if (!zone) return false;

    player.inTokyo = zone;
    const zoneLabel = zone === 'city' ? 'Tokyo City 🗼' : 'Bahía de Tokio 🌊';
    this.addVP(player, 1);
    this.pushLog(`👑 ¡${player.monster.emoji} ${player.name} conquista ${zoneLabel} y gana +1⭐!`, '#facc15');
    this.emitEvent('kot_enter_tokyo', { seat: player.seatIndex, zone });
    return true;
  }

  checkVictory() {
    if (this.phase === 'finished') return true;
    const alive = this.getAlivePlayers();
    if (alive.length === 1) {
      const champ = alive[0];
      this.finishGame(
        champ.seatIndex,
        `👑 ¡${champ.monster.emoji} ${champ.name} (${champ.monster.name}) es el ÚLTIMO KAIJU EN PIE y reina en Tokio!`
      );
      return true;
    }
    if (alive.length === 0) {
      // Mutual destruction edge case (e.g. High Altitude Bombing): highest VP wins!
      const sorted = [...this.players].sort((a, b) => b.vp - a.vp);
      const champ = sorted[0];
      this.finishGame(
        champ.seatIndex,
        `💥 ¡Destrucción mutua total! ${champ.monster.emoji} ${champ.name} gana por puntos (${champ.vp}⭐).`
      );
      return true;
    }
    const vpWinner = alive.find((p) => p.vp >= TOKYO_TARGET_VP);
    if (vpWinner) {
      this.finishGame(
        vpWinner.seatIndex,
        `⭐ ¡${vpWinner.monster.emoji} ${vpWinner.name} (${vpWinner.monster.name}) alcanzó ${vpWinner.vp}⭐ y es el REY DE TOKIO!`
      );
      return true;
    }
    return false;
  }

  finishGame(seatIndex, reason) {
    this.phase = 'finished';
    this.pendingYields = [];
    this.winnerSeat = seatIndex;
    this.winReason = reason;
    this.pushLog(reason, '#facc15');
    this.emitEvent('victory', { winnerSeat: seatIndex, reason });
  }

  beginTurn(seatIndex) {
    if (this.checkVictory()) return;
    this.turnIndex = seatIndex;
    const active = this.currentPlayer();
    if (!active || !active.alive) {
      this.advanceToNextAliveTurn();
      return;
    }

    this.dice = [];
    this.rollsUsed = 0;
    this.maxRolls = 3 + (this.hasCard(active, 'giant_brain') ? 1 : 0);
    this.dealtDamageThisTurn = false;
    this.extraTurnQueued = false;
    this.pendingYields = [];
    this.phase = 'rolling';

    // Start-of-turn Tokyo VP bonus (+2⭐, +3⭐ with Urbavore!)
    if (active.inTokyo) {
      const bonus = 2 + (this.hasCard(active, 'urbavore') ? 1 : 0);
      this.addVP(active, bonus, active.inTokyo === 'city' ? 'Inicio en Tokyo City 🗼' : 'Inicio en Bahía de Tokio 🌊');
      if (this.checkVictory()) return;
    } else {
      this.pushLog(`🎲 Turno de ${active.monster.emoji} ${active.name} (${active.monster.name}).`, active.color);
    }
  }

  advanceToNextAliveTurn() {
    if (this.checkVictory()) return;
    const n = this.players.length;
    for (let step = 1; step <= n; step++) {
      const idx = (this.turnIndex + step) % n;
      if (this.players[idx].alive) {
        this.turnNumber += 1;
        this.beginTurn(idx);
        return;
      }
    }
  }

  // === PLAYER ACTIONS ===

  rollDice(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'rolling') return { ok: false, error: 'No estás en la fase de dados.' };
    if (this.rollsUsed >= this.maxRolls) {
      return { ok: false, error: 'Ya usaste todos tus relanzamientos. Pulsa Resolver Dados.' };
    }

    const numDice = 6 + (this.hasCard(active, 'extra_head') ? 1 : 0);

    if (this.rollsUsed === 0) {
      this.dice = [];
      for (let i = 0; i < numDice; i++) {
        const face = TOKYO_DICE_FACES[Math.floor(Math.random() * TOKYO_DICE_FACES.length)];
        this.dice.push({ id: i, face, kept: false });
      }
    } else {
      let rerolledCount = 0;
      for (const d of this.dice) {
        if (!d.kept) {
          d.face = TOKYO_DICE_FACES[Math.floor(Math.random() * TOKYO_DICE_FACES.length)];
          rerolledCount++;
        }
      }
      if (rerolledCount === 0) {
        return { ok: false, error: 'Todos los dados están bloqueados. Desbloquea alguno o pulsa Resolver Dados.' };
      }
    }

    this.rollsUsed += 1;
    this.emitEvent('kot_roll', {
      seat: active.seatIndex,
      dice: this.dice.map((d) => ({ face: d.face, kept: d.kept })),
      rollsUsed: this.rollsUsed,
      maxRolls: this.maxRolls
    });

    const summary = this.dice.map((d) => (d.face === 'claw' ? '🐾' : d.face === 'heart' ? '❤️' : d.face === 'energy' ? '⚡' : d.face)).join(' ');
    this.pushLog(`🎲 ${active.name} tirada ${this.rollsUsed}/${this.maxRolls}: ${summary}`, active.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  toggleKeepDie(playerId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'rolling') return { ok: false, error: 'Solo puedes bloquear dados durante la tirada.' };
    if (this.rollsUsed === 0) return { ok: false, error: 'Primero realiza tu primera tirada.' };
    if (this.rollsUsed >= this.maxRolls) return { ok: false, error: 'No quedan relanzamientos; pulsa Resolver Dados.' };

    const idx = Number(dieIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.dice.length) {
      return { ok: false, error: 'Dado no válido.' };
    }
    this.dice[idx].kept = !this.dice[idx].kept;
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveDice(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'rolling') return { ok: false, error: 'No estás en fase de tirada.' };
    if (this.rollsUsed === 0) return { ok: false, error: 'Debes tirar los dados al menos una vez.' };

    const counts = { '1': 0, '2': 0, '3': 0, claw: 0, heart: 0, energy: 0 };
    for (const d of this.dice) {
      counts[d.face] = (counts[d.face] || 0) + 1;
    }

    const notes = [];

    // 1. Complete Destruction check
    if (
      this.hasCard(active, 'complete_destruction') &&
      counts['1'] >= 1 &&
      counts['2'] >= 1 &&
      counts['3'] >= 1 &&
      counts.claw >= 1 &&
      counts.heart >= 1 &&
      counts.energy >= 1
    ) {
      this.addVP(active, 9, '💥 Destrucción Total');
      notes.push('+9⭐ Destrucción Total');
    }

    // 2. Victory Points from 1, 2, 3 triples+
    let diceVp = 0;
    for (const num of [1, 2, 3]) {
      const c = counts[String(num)];
      if (c >= 3) {
        diceVp += num + (c - 3);
      }
    }
    if (diceVp > 0) {
      this.addVP(active, diceVp);
      notes.push(`+${diceVp}⭐`);
    }

    // 3. Energy cubes
    if (counts.energy > 0) {
      let gainedEnergy = counts.energy;
      if (this.hasCard(active, 'friend_of_children')) gainedEnergy += 1;
      active.energy += gainedEnergy;
      notes.push(`+${gainedEnergy}⚡`);
      this.emitEvent('kot_energy', { seat: active.seatIndex, amount: gainedEnergy });
    }

    // 4. Hearts (only outside Tokyo!)
    if (counts.heart > 0) {
      if (!active.inTokyo) {
        const healAmt = counts.heart + (this.hasCard(active, 'regeneration') ? 1 : 0);
        const actual = this.healPlayer(active, healAmt, false);
        if (actual > 0) notes.push(`+${actual}❤️`);
      } else {
        notes.push('❤️ sin efecto en Tokio');
      }
    }

    // 5. Claws + Acid Attack + Spiked Tail + Urbavore + Alpha Monster + Nova Breath
    let totalDamage = counts.claw;
    if (this.hasCard(active, 'acid_attack')) totalDamage += 1;
    if (counts.claw > 0) {
      if (this.hasCard(active, 'spiked_tail')) totalDamage += 1;
      if (active.inTokyo && this.hasCard(active, 'urbavore')) totalDamage += 1;
      if (this.hasCard(active, 'alpha_monster')) {
        this.addVP(active, 1);
        notes.push('+1⭐ Alfa');
      }
    }

    if (notes.length > 0) {
      this.pushLog(`✨ ${active.name} resuelve dados: ${notes.join(' · ')}.`, active.color);
    }

    if (this.checkVictory()) {
      this.lastActivity = Date.now();
      return { ok: true };
    }

    const yieldsToAsk = [];

    if (totalDamage > 0) {
      const nova = this.hasCard(active, 'nova_breath');
      let targets = [];
      if (nova) {
        targets = this.players.filter((p) => p.alive && p.seatIndex !== active.seatIndex);
      } else if (active.inTokyo) {
        targets = this.players.filter((p) => p.alive && !p.inTokyo);
      } else {
        targets = this.players.filter((p) => p.alive && Boolean(p.inTokyo));
      }

      this.emitEvent('kot_attack', {
        attackerSeat: active.seatIndex,
        targetSeats: targets.map((t) => t.seatIndex),
        damage: totalDamage
      });

      if (targets.length > 0) {
        this.pushLog(
          `🐾 ${active.name} ataca con ${totalDamage} daño a ${targets.map((t) => t.name).join(', ')}!`,
          '#f87171'
        );
      }

      for (const t of targets) {
        const wasInTokyo = t.inTokyo;
        if (wasInTokyo && !active.inTokyo && this.hasCard(t, 'jets')) {
          // Jets allows avoiding this damage if the defender yields Tokyo!
          yieldsToAsk.push({
            seatIndex: t.seatIndex,
            zone: wasInTokyo,
            attackerSeat: active.seatIndex,
            pendingDamageIfStay: totalDamage
          });
        } else {
          const dealt = this.applyDamage(t, totalDamage, active.name);
          if (dealt > 0) this.dealtDamageThisTurn = true;
          if (dealt > 0 && t.alive && wasInTokyo && !active.inTokyo) {
            yieldsToAsk.push({
              seatIndex: t.seatIndex,
              zone: wasInTokyo,
              attackerSeat: active.seatIndex,
              pendingDamageIfStay: 0
            });
          }
        }
      }

      if (this.checkVictory()) {
        this.lastActivity = Date.now();
        return { ok: true };
      }

      // If attacker is outside Tokyo and rolled/dealt claws, automatically take an empty Tokyo spot!
      if (!active.inTokyo) {
        this.enterTokyo(active);
        if (this.checkVictory()) {
          this.lastActivity = Date.now();
          return { ok: true };
        }
      }
    }

    if (yieldsToAsk.length > 0) {
      this.pendingYields = yieldsToAsk;
      this.phase = 'yield_decision';
      const names = yieldsToAsk.map((y) => this.players[y.seatIndex].name).join(', ');
      this.pushLog(`⚠️ ${names}: ¿aguantas en Tokio o abandonas la ciudad?`, '#fbbf24');
    } else {
      this.phase = 'buy';
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  decideYield(playerId, yieldTokyo) {
    if (this.phase !== 'yield_decision') return { ok: false, error: 'No hay decisión de Tokio pendiente.' };
    const idx = this.pendingYields.findIndex((y) => this.players[y.seatIndex]?.id === playerId);
    if (idx === -1) return { ok: false, error: 'No tienes una decisión de Tokio pendiente.' };

    const prompt = this.pendingYields.splice(idx, 1)[0];
    const defender = this.players[prompt.seatIndex];
    const attacker = this.players[prompt.attackerSeat];

    if (yieldTokyo) {
      const freedZone = defender.inTokyo || prompt.zone;
      defender.inTokyo = null;
      if (prompt.pendingDamageIfStay > 0) {
        this.pushLog(
          `🚀 ${defender.monster.emoji} ${defender.name} usa Propulsores Jet, abandona Tokio y evita ${prompt.pendingDamageIfStay} de daño!`,
          '#38bdf8'
        );
      } else {
        this.pushLog(`🏃 ${defender.monster.emoji} ${defender.name} abandona Tokio para recuperarse.`, '#94a3b8');
      }
      this.emitEvent('kot_leave_tokyo', { seat: defender.seatIndex, zone: freedZone });

      if (attacker && attacker.alive && !attacker.inTokyo) {
        this.enterTokyo(attacker, freedZone);
      }
    } else {
      if (prompt.pendingDamageIfStay > 0) {
        const dealt = this.applyDamage(defender, prompt.pendingDamageIfStay, attacker?.name || 'ataque');
        if (dealt > 0) this.dealtDamageThisTurn = true;
        if (!defender.alive && attacker && attacker.alive && !attacker.inTokyo) {
          this.enterTokyo(attacker, prompt.zone);
        }
      }
      if (defender.alive) {
        this.pushLog(`🛡️ ${defender.monster.emoji} ${defender.name} resiste y SE QUEDA en Tokio!`, defender.color);
      }
    }

    if (this.checkVictory()) {
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.pendingYields.length === 0) {
      this.phase = 'buy';
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  buyCard(playerId, marketIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'buy') return { ok: false, error: 'Solo puedes comprar cartas en la fase de Mercado.' };

    const idx = Number(marketIndex);
    const card = this.market[idx];
    if (!card) return { ok: false, error: 'Carta de poder no disponible.' };
    if (active.energy < card.cost) {
      return { ok: false, error: `Necesitas ${card.cost}⚡ (tienes ${active.energy}⚡).` };
    }

    active.energy -= card.cost;
    this.market.splice(idx, 1);
    this.emitEvent('kot_buy', { seat: active.seatIndex, cardId: card.id, cardName: card.name });

    if (card.type === 'keep') {
      active.cards.push(card);
      this.pushLog(`🧬 ${active.name} compra poder PERMANENTE: ${card.icon} ${card.name} (${card.cost}⚡).`, '#a855f7');
      if (card.id === 'even_bigger') {
        active.maxHp = Math.max(active.maxHp, 12);
        this.healPlayer(active, 2, true);
      } else if (card.id === 'giant_brain') {
        this.maxRolls = 4;
      }
    } else {
      this.discardPile.push(card);
      this.pushLog(`⚡ ${active.name} activa ${card.icon} ${card.name} (${card.cost}⚡): ${card.desc}`, '#facc15');
      this.applyDiscardCardEffect(active, card);
    }

    this.refillMarket();

    if (this.checkVictory()) {
      this.lastActivity = Date.now();
      return { ok: true };
    }

    // If active died from self-damage card (e.g. Jet Fighters / Bombing), advance turn immediately
    if (!active.alive) {
      this.advanceToNextAliveTurn();
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  applyDiscardCardEffect(active, card) {
    const others = () => this.players.filter((p) => p.alive && p.seatIndex !== active.seatIndex);

    switch (card.id) {
      case 'corner_store':
        this.addVP(active, 1);
        break;
      case 'commuter_train':
        this.addVP(active, 2);
        break;
      case 'apartment_building':
        this.addVP(active, 3);
        break;
      case 'skyscraper':
        this.addVP(active, 4);
        break;
      case 'heal':
        this.healPlayer(active, 2, true);
        break;
      case 'nuclear_power_plant':
        this.addVP(active, 2);
        this.healPlayer(active, 3, true);
        break;
      case 'national_guard':
        this.addVP(active, 2);
        this.applyDamage(active, 2, card.name);
        break;
      case 'tank':
        this.addVP(active, 4);
        this.applyDamage(active, 3, card.name);
        break;
      case 'jet_fighters':
        this.addVP(active, 5);
        this.applyDamage(active, 4, card.name);
        break;
      case 'high_altitude_bombing':
        for (const p of this.getAlivePlayers()) {
          const dealt = this.applyDamage(p, 3, card.name);
          if (dealt > 0 && p.seatIndex !== active.seatIndex) this.dealtDamageThisTurn = true;
        }
        break;
      case 'gas_refinery':
        this.addVP(active, 2);
        for (const p of others()) {
          const dealt = this.applyDamage(p, 3, card.name);
          if (dealt > 0) this.dealtDamageThisTurn = true;
        }
        break;
      case 'vast_storm':
        this.addVP(active, 2);
        for (const p of others()) {
          p.energy = Math.floor(p.energy / 2);
        }
        break;
      case 'evacuation_orders':
        for (const p of others()) {
          p.vp = Math.max(0, p.vp - 5);
        }
        break;
      case 'frenzy':
        this.extraTurnQueued = true;
        break;
      default:
        break;
    }
  }

  sweepMarket(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'buy') return { ok: false, error: 'Solo puedes renovar el mercado en tu fase de compra.' };
    if (active.energy < 2) return { ok: false, error: 'Necesitas 2⚡ para renovar el mercado.' };

    active.energy -= 2;
    this.discardPile.push(...this.market);
    this.market = [];
    this.refillMarket();
    this.pushLog(`🔄 ${active.name} paga 2⚡ y renueva las 3 Cartas de Poder.`, '#38bdf8');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurn(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'buy') return { ok: false, error: 'Termina tu tirada o decisiones antes de acabar el turno.' };

    // End-of-turn Keep card triggers
    if (active.alive) {
      if (this.hasCard(active, 'herbivore') && !this.dealtDamageThisTurn) {
        this.addVP(active, 1, '🌿 Herbívoro');
      }
      if (this.hasCard(active, 'energy_hoarder') && active.energy >= 6) {
        const bonus = Math.floor(active.energy / 6);
        this.addVP(active, bonus, '🔋 Acaparador de Energía');
      }
      if (this.hasCard(active, 'solar_powered') && active.energy === 0) {
        active.energy += 1;
        this.pushLog(`☀️ Energía Solar otorga +1⚡ a ${active.name}.`, '#facc15');
      }
    }

    if (this.checkVictory()) {
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.extraTurnQueued && active.alive) {
      this.pushLog(`🔥 ¡FRENESÍ! ${active.name} juega un TURNO EXTRA consecutivo.`, '#fb923c');
      this.turnNumber += 1;
      this.beginTurn(active.seatIndex);
    } else {
      this.advanceToNextAliveTurn();
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SMART KAIJU AI BOT ===

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const diff = this.aiDifficulty || 'normal';

    // 1. Handle AI yield decisions even during a human player's turn!
    if (this.phase === 'yield_decision') {
      const aiPrompt = this.pendingYields.find((y) => this.players[y.seatIndex]?.isAI);
      if (!aiPrompt) return false;

      const bot = this.players[aiPrompt.seatIndex];
      const aliveCount = this.getAlivePlayers().length;
      const effectiveHp = bot.hp - (aiPrompt.pendingDamageIfStay || 0);

      let shouldYield = false;
      if (diff === 'hard') {
        if (bot.vp >= 16 && effectiveHp >= 4) shouldYield = false;
        else if (aiPrompt.pendingDamageIfStay >= 2 && this.hasCard(bot, 'jets') && bot.hp <= 8) shouldYield = true;
        else if (effectiveHp <= 4 || (aliveCount >= 4 && effectiveHp <= 5)) shouldYield = true;
        else shouldYield = false;
      } else if (diff === 'easy') {
        shouldYield = effectiveHp <= 6 || (effectiveHp <= 8 && Math.random() < 0.45);
      } else {
        if (bot.vp >= 17 && effectiveHp >= 3) shouldYield = false;
        else if (aiPrompt.pendingDamageIfStay >= 2 && this.hasCard(bot, 'jets') && bot.hp <= 7) shouldYield = true;
        else if (effectiveHp <= 4 || (aliveCount >= 4 && effectiveHp <= 5)) shouldYield = true;
        else if (effectiveHp <= 6 && Math.random() < 0.35) shouldYield = true;
      }
      this.decideYield(bot.id, shouldYield);
      return true;
    }

    const active = this.currentPlayer();
    if (!active || !active.isAI || !active.alive) return false;

    // 2. Rolling phase AI
    if (this.phase === 'rolling') {
      if (this.rollsUsed === 0) {
        this.rollDice(active.id);
        return true;
      }

      if (this.rollsUsed < this.maxRolls) {
        // Decide which dice to keep strategically
        const counts = { '1': 0, '2': 0, '3': 0, claw: 0, heart: 0, energy: 0 };
        for (const d of this.dice) counts[d.face]++;

        const inTokyo = Boolean(active.inTokyo);
        const lowHp = active.hp <= 5;
        const criticalHp = active.hp <= 3;

        // Check if we have a promising number set (especially 3s or 2s)
        let targetNum = null;
        if (counts['3'] >= 2) targetNum = '3';
        else if (counts['2'] >= 2) targetNum = '2';
        else if (counts['1'] >= 3 || (counts['1'] >= 2 && active.vp >= 18)) targetNum = '1';

        const tokyoOccupants = this.players.filter((p) => p.alive && p.inTokyo);
        const weakTargetExists = inTokyo
          ? this.players.some((p) => p.alive && !p.inTokyo && p.hp <= 4)
          : tokyoOccupants.some((p) => p.hp <= 4);

        let anyUnkept = false;
        for (const d of this.dice) {
          let keep = false;
          if (!inTokyo && d.face === 'heart' && (lowHp || active.hp <= active.maxHp - 2)) {
            keep = criticalHp || (lowHp && counts.heart <= 4) || active.hp <= 7;
          } else if (d.face === targetNum) {
            keep = true;
          } else if (d.face === 'claw') {
            keep = weakTargetExists || inTokyo || tokyoOccupants.length === 0 || this.hasCard(active, 'alpha_monster');
          } else if (d.face === 'energy') {
            keep = !criticalHp && (active.energy < 7 || this.hasCard(active, 'friend_of_children'));
          }
          // Never keep hearts inside Tokyo!
          if (inTokyo && d.face === 'heart') keep = false;
          if (diff === 'easy' && Math.random() < 0.22) keep = !keep;
          if (inTokyo && d.face === 'heart') keep = false;

          d.kept = keep;
          if (!keep) anyUnkept = true;
        }

        if (anyUnkept && (diff !== 'easy' || Math.random() < 0.78)) {
          this.rollDice(active.id);
          return true;
        }
      }

      this.resolveDice(active.id);
      return true;
    }

    // 3. Buy phase AI
    if (this.phase === 'buy') {
      let bestIdx = -1;
      let bestScore = -Infinity;

      this.market.forEach((card, idx) => {
        if (active.energy < card.cost) return;
        let score = 0;

        // Evaluate immediate safety (don't suicide with self-damage cards unless it wins on VP!)
        const selfDmgMap = { national_guard: 2, tank: 3, jet_fighters: 4, high_altitude_bombing: 3 };
        const selfDmg = selfDmgMap[card.id] || 0;
        const vpGainMap = {
          corner_store: 1,
          commuter_train: 2,
          apartment_building: 3,
          skyscraper: 4,
          nuclear_power_plant: 2,
          national_guard: 2,
          tank: 4,
          jet_fighters: 5,
          gas_refinery: 2,
          vast_storm: 2
        };
        const vpGain = vpGainMap[card.id] || 0;

        if (selfDmg >= active.hp) return; // Never buy a card that kills us!

        if (active.vp + vpGain >= TOKYO_TARGET_VP) {
          score += 2000; // Instant win!
        } else {
          score += vpGain * 22;
        }

        if (card.id === 'heal' || card.id === 'nuclear_power_plant') {
          if (active.hp <= 6) score += 65;
          else if (active.hp < active.maxHp) score += 18;
          else if (card.id === 'heal') score -= 40;
        }
        if (card.id === 'frenzy') score += 75;
        if (card.id === 'gas_refinery') score += 62;
        if (card.id === 'evacuation_orders') {
          const leaderVp = Math.max(...this.players.filter((p) => p.alive && p.seatIndex !== active.seatIndex).map((p) => p.vp), 0);
          score += leaderVp >= 12 ? 75 : 20;
        }

        if (card.type === 'keep') {
          const keepValues = {
            extra_head: 95,
            acid_attack: 88,
            nova_breath: 82,
            giant_brain: 74,
            even_bigger: 72,
            urbavore: 68,
            spiked_tail: 66,
            alpha_monster: 64,
            jets: 58,
            armor_plating: 55,
            regeneration: 52,
            friend_of_children: 48,
            energy_hoarder: 40,
            herbivore: 38,
            solar_powered: 34,
            complete_destruction: 26
          };
          score += keepValues[card.id] || 40;
        }

        score -= selfDmg * 10;
        const minThreshold = diff === 'hard' ? 18 : diff === 'easy' ? 40 : 25;
        if (diff === 'easy') score += (Math.random() - 0.5) * 45;
        if (score > minThreshold && score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });

      if (bestIdx >= 0) {
        this.buyCard(active.id, bestIdx);
        return true;
      }

      // Sweep market if rich in energy and nothing worth buying
      const sweepMin = diff === 'hard' ? 6 : 8;
      const sweepChance = diff === 'hard' ? 0.75 : diff === 'easy' ? 0.15 : 0.45;
      if (active.energy >= sweepMin && Math.random() < sweepChance) {
        this.sweepMarket(active.id);
        return true;
      }

      this.endTurn(active.id);
      return true;
    }

    return false;
  }

  // === LOGGING, CHAT & SERIALIZATION ===

  pushLog(text, color = '#22c55e') {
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

  getStateForPlayer(_viewerPlayerId) {
    return {
      gameType: 'kingoftokyo',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      targetVP: TOKYO_TARGET_VP,
      bayActive: this.isTokyoBayActive(),
      dice: this.dice,
      rollsUsed: this.rollsUsed,
      maxRolls: this.maxRolls,
      extraTurnQueued: this.extraTurnQueued,
      deckCount: this.deck.length,
      market: this.market,
      pendingYields: this.pendingYields,
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        monster: p.monster,
        isAI: p.isAI,
        connected: p.connected,
        hp: p.hp,
        maxHp: p.maxHp,
        vp: p.vp,
        energy: p.energy,
        alive: p.alive,
        inTokyo: p.inTokyo,
        cards: p.cards
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
