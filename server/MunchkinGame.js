import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  MUNCHKIN_EXPANSIONS,
  buildMunchkinDecks,
  getMunchkinEquipLimits,
  canEquipMunchkinCard
} from '../shared/munchkinCards.js';

const AI_NAMES = ['BarbaroBot (IA)', 'ElfoTrol (IA)', 'MagoBot (IA)', 'PícaroIA (IA)', 'EnanoBot (IA)'];

export class MunchkinGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('munchkin', roomId, isPublic, 6);
    // Selectable expansions configured BEFORE starting from Lobby / Waiting Room!
    this.enabledExpansions = ['exp2_hacha', 'exp4_monturas']; // sensible defaults; host can toggle any of the 8!
    this.doorDeck = [];
    this.treasureDeck = [];
    this.doorDiscard = [];
    this.treasureDiscard = [];

    // 'lobby' | 'kick_door' | 'combat' | 'loot_or_trouble' | 'finished'
    this.activeDungeon = null;
    this.combat = null; // { monster, monsterBonus, heroBonus, helperSeat, escaped, extraTreasures }
  }

  setExpansions(requesterId, expansions = []) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes elegir expansiones antes de arrancar la partida.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede configurar las expansiones.' };
    }
    const validIds = new Set(MUNCHKIN_EXPANSIONS.map((e) => e.id));
    this.enabledExpansions = Array.from(new Set((expansions || []).filter((id) => validIds.has(id))));
    const names = this.enabledExpansions.length > 0
      ? this.enabledExpansions.map((id) => MUNCHKIN_EXPANSIONS.find((e) => e.id === id)?.name).join(', ')
      : 'Solo Juego Base';
    this.pushLog(`🪓 Expansiones de Munchkin actualizadas: ${names}.`, '#f97316');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 aventureros.' };

    const built = buildMunchkinDecks(this.enabledExpansions);
    this.doorDeck = shuffle(built.doors);
    this.treasureDeck = shuffle(built.treasures);
    this.doorDiscard = [];
    this.treasureDiscard = [];
    this.activeDungeon = null;
    this.combat = null;

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        level: 1,
        race: null,
        classCard: null,
        steed: null,
        equipped: { head: null, armor: null, foot: null, hand: [], bonus: [] },
        hand: []
      });
    });
    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `mun-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        level: 1,
        race: null,
        classCard: null,
        steed: null,
        equipped: { head: null, armor: null, foot: null, hand: [], bonus: [] },
        hand: []
      });
    }

    // Official starting deal: 4 Door + 4 Treasure cards each
    for (const p of this.players) {
      for (let i = 0; i < 4; i++) {
        const d = this.drawDoor();
        const t = this.drawTreasure();
        if (d) p.hand.push(d);
        if (t) p.hand.push(t);
      }
    }

    this.phase = 'kick_door';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    const expLabel = this.enabledExpansions.length > 0 ? `+ ${this.enabledExpansions.length} expansiones` : 'Juego Base';
    this.pushLog(`🪓 ¡Comienza MUNCHKIN (${expLabel})! Primero en alcanzar Nivel 10 en combate gana.`, '#f97316');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawDoor() {
    if (this.doorDeck.length === 0) {
      if (this.doorDiscard.length === 0) return null;
      this.doorDeck = shuffle(this.doorDiscard);
      this.doorDiscard = [];
    }
    return this.doorDeck.pop() || null;
  }

  drawTreasure() {
    if (this.treasureDeck.length === 0) {
      if (this.treasureDiscard.length === 0) return null;
      this.treasureDeck = shuffle(this.treasureDiscard);
      this.treasureDiscard = [];
    }
    return this.treasureDeck.pop() || null;
  }

  discardCard(card) {
    if (!card) return;
    if (card.kind === 'item' || card.kind === 'oneshot' || card.kind === 'gual') {
      this.treasureDiscard.push(card);
    } else {
      this.doorDiscard.push(card);
    }
  }

  enforceEquipmentLimits(player) {
    if (!player || !player.equipped) return;
    const eq = player.equipped;

    // 1. Enforce max hands (2 normally, or 4 with ¡Hacer Trampas a Dos Manos!)
    let limits = getMunchkinEquipLimits(player);
    while (limits.usedHands > limits.maxHands && eq.hand.length > 0) {
      // Return lowest-bonus hand item back to hand
      let minIdx = 0;
      for (let i = 1; i < eq.hand.length; i++) {
        if ((eq.hand[i].bonus || 0) < (eq.hand[minIdx].bonus || 0)) minIdx = i;
      }
      const [removed] = eq.hand.splice(minIdx, 1);
      player.hand.push(removed);
      this.pushLog(`↩️ ${player.name} supera el límite de manos y devuelve ${removed.icon} ${removed.name} a su mano.`, '#f59e0b');
      limits = getMunchkinEquipLimits(player);
    }

    // 2. Enforce max Big items (1 normally, unlimited for Enano)
    limits = getMunchkinEquipLimits(player);
    while (!limits.unlimitedBig && limits.usedBig > limits.maxBig) {
      const candidates = [];
      for (const s of ['head', 'armor', 'foot']) {
        if (eq[s]?.big) candidates.push({ loc: s, item: eq[s] });
      }
      eq.hand.forEach((item, idx) => {
        if (item.big) candidates.push({ loc: 'hand', idx, item });
      });
      eq.bonus.forEach((item, idx) => {
        if (item.big) candidates.push({ loc: 'bonus', idx, item });
      });
      if (candidates.length === 0) break;
      candidates.sort((a, b) => (a.item.bonus || 0) - (b.item.bonus || 0));
      const drop = candidates[0];
      if (drop.loc === 'hand') eq.hand.splice(drop.idx, 1);
      else if (drop.loc === 'bonus') eq.bonus.splice(drop.idx, 1);
      else eq[drop.loc] = null;
      player.hand.push(drop.item);
      this.pushLog(`↩️ ${player.name} supera el límite de Objetos Grandes y devuelve ${drop.item.icon} ${drop.item.name} a su mano.`, '#f59e0b');
      limits = getMunchkinEquipLimits(player);
    }
  }

  getGearBonus(player) {
    if (!player || !player.equipped) return 0;
    let b = 0;
    if (player.equipped.head) b += player.equipped.head.bonus || 0;
    if (player.equipped.armor) b += player.equipped.armor.bonus || 0;
    if (player.equipped.foot) b += player.equipped.foot.bonus || 0;
    for (const h of player.equipped.hand || []) b += h.bonus || 0;
    for (const x of player.equipped.bonus || []) b += x.bonus || 0;
    if (player.steed) b += player.steed.bonus || 0;
    if (player.race?.raceName === 'Enano') b += 1;
    if (player.race?.raceName === 'Orco') b += 2;
    if (player.race?.raceName === 'Gnomo') b += 2;
    if (player.race?.raceName === 'Centauro') b += 3;
    if (player.race?.raceName === 'Hombre Lagarto') b += 2;
    if (player.classCard?.className === 'Guerrero') b += 1;
    if (player.classCard?.className === 'Mago') b += 1;
    if (player.classCard?.className === 'Clérigo') b += 1;
    if (player.classCard?.className === 'Ladrón') b += 2;
    if (player.classCard?.className === 'Bardo') b += 2;
    if (player.classCard?.className === 'Explorador') b += 3;
    if (this.activeDungeon?.dungeonMod === 'magic_boost') b += 2;
    return b;
  }

  getCombatStrength(player) {
    return (player?.level || 1) + this.getGearBonus(player);
  }

  getMonsterStrength() {
    if (!this.combat) return 0;
    const dungMod = this.activeDungeon?.dungeonMod === 'strong_monsters' ? 3 : 0;
    return Math.max(1, this.combat.monster.level + this.combat.monsterBonus + dungMod);
  }

  getHeroSideStrength() {
    const active = this.currentPlayer();
    if (!active || !this.combat) return 0;
    let total = this.getCombatStrength(active) + this.combat.heroBonus;
    if (this.combat.monster?.undead && active.classCard?.className === 'Clérigo') total += 3;
    if (this.combat.helperSeat !== null) {
      const helper = this.players[this.combat.helperSeat];
      if (helper) {
        total += this.getCombatStrength(helper);
        if (this.combat.monster?.undead && helper.classCard?.className === 'Clérigo') total += 3;
      }
    }
    return total;
  }

  canHeroWinCombat() {
    const active = this.currentPlayer();
    const heroStr = this.getHeroSideStrength();
    const monStr = this.getMonsterStrength();
    const winsTies = active?.classCard?.className === 'Guerrero';
    return winsTies ? heroStr >= monStr : heroStr > monStr;
  }

  // === ACTIONS ===

  kickDoor(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'kick_door') return { ok: false, error: 'Ya pateaste la puerta en este turno.' };

    const card = this.drawDoor();
    if (!card) return { ok: false, error: 'No quedan cartas de Puerta.' };
    this.emitEvent('munchkin_door', { seat: active.seatIndex, card });

    if (card.kind === 'monster') {
      this.combat = {
        monster: card,
        monsterBonus: 0,
        heroBonus: 0,
        helperSeat: null,
        extraTreasures: 0
      };
      this.phase = 'combat';
      this.pushLog(`🚪 ¡${active.name} patea la puerta y aparece ${card.icon} ${card.name} (Nivel ${card.level})!`, '#ef4444');
    } else if (card.kind === 'curse') {
      this.doorDiscard.push(card);
      this.applyCurse(active, card);
      this.phase = 'loot_or_trouble';
    } else if (card.kind === 'dungeon') {
      this.activeDungeon = card;
      this.pushLog(`🏰 ¡Nueva Mazmorra activa: ${card.icon} ${card.name}! ${card.desc}`, '#a855f7');
      this.phase = 'loot_or_trouble';
    } else {
      active.hand.push(card);
      this.pushLog(`🚪 ${active.name} abre la puerta y guarda ${card.icon} ${card.name} en su mano.`, active.color);
      this.phase = 'loot_or_trouble';
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  applyCurse(player, card) {
    if (card.curseEffect === 'lose_level') {
      player.level = Math.max(1, player.level - 1);
      this.pushLog(`💀 ${card.name}: ${player.name} baja a Nivel ${player.level}!`, '#f87171');
    } else if (card.curseEffect === 'lose_item') {
      this.stripRandomItem(player);
      this.pushLog(`💸 ${card.name}: ${player.name} pierde 1 objeto equipado.`, '#f87171');
    }
  }

  stripRandomItem(player) {
    if (player.race?.raceName === 'Hombre Lagarto') return;
    if (player.equipped.hand.length > 0) {
      this.treasureDiscard.push(player.equipped.hand.pop());
    } else if (player.equipped.bonus.length > 0) {
      this.treasureDiscard.push(player.equipped.bonus.pop());
    } else if (player.equipped.head) {
      this.treasureDiscard.push(player.equipped.head);
      player.equipped.head = null;
    } else if (player.equipped.armor) {
      this.treasureDiscard.push(player.equipped.armor);
      player.equipped.armor = null;
    } else if (player.equipped.foot) {
      this.treasureDiscard.push(player.equipped.foot);
      player.equipped.foot = null;
    }
  }

  playCard(playerId, cardUid, targetSide = 'hero') {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Jugador no encontrado.' };
    const idx = player.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: 'No tienes esa carta.' };
    const card = player.hand[idx];
    const isTurn = this.currentPlayer()?.id === playerId;

    // Combat interference cards (anyone can play enhancers or potions during combat!)
    if (this.phase === 'combat' && this.combat) {
      if (card.kind === 'enhancer') {
        player.hand.splice(idx, 1);
        this.doorDiscard.push(card);
        this.combat.monsterBonus += card.bonus || 0;
        this.combat.extraTreasures += card.extraTreasures || 0;
        this.pushLog(`😈 ${player.name} juega ${card.icon} ${card.name} sobre el monstruo!`, '#ec4899');
        this.lastActivity = Date.now();
        return { ok: true };
      }
      if (card.kind === 'oneshot') {
        player.hand.splice(idx, 1);
        this.treasureDiscard.push(card);
        if (card.autoEscape && isTurn) {
          this.pushLog(`🧱 ${player.name} usa ${card.name} y escapa sin rasguños!`, '#38bdf8');
          this.doorDiscard.push(this.combat.monster);
          this.combat = null;
          this.endTurnInternal();
          return { ok: true };
        }
        if (targetSide === 'monster') {
          this.combat.monsterBonus += card.bonus || 0;
          this.pushLog(`🧪 ${player.name} lanza ${card.name} a favor del MONSTRUO (+${card.bonus})!`, '#f87171');
        } else {
          this.combat.heroBonus += card.bonus || 0;
          this.pushLog(`🧪 ${player.name} usa ${card.name} a favor del HÉROE (+${card.bonus})!`, '#4ade80');
        }
        this.lastActivity = Date.now();
        return { ok: true };
      }
    }

    if (!isTurn) return { ok: false, error: 'Solo puedes equipar o jugar cartas normales en tu turno.' };

    if (card.kind === 'monster' && this.phase === 'loot_or_trouble') {
      player.hand.splice(idx, 1);
      this.combat = { monster: card, monsterBonus: 0, heroBonus: 0, helperSeat: null, extraTreasures: 0 };
      this.phase = 'combat';
      this.pushLog(`⚔️ ¡${player.name} Busca Problemas y se enfrenta a ${card.icon} ${card.name} (Nivel ${card.level})!`, '#f97316');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'gual') {
      if (player.level >= 9) return { ok: false, error: 'El Nivel 10 ganador solo puede conseguirse matando a un monstruo.' };
      player.hand.splice(idx, 1);
      this.treasureDiscard.push(card);
      player.level += 1;
      this.pushLog(`⬆️ ${player.name} juega ${card.name} y sube a Nivel ${player.level}!`, '#facc15');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (this.phase === 'combat') {
      return { ok: false, error: 'No puedes cambiar tu equipo, raza o clase durante un combate.' };
    }

    if (card.kind === 'race') {
      player.hand.splice(idx, 1);
      if (player.race) this.doorDiscard.push(player.race);
      player.race = card;
      this.pushLog(`${card.icon} ${player.name} adopta la raza ${card.raceName}.`, player.color);
      this.enforceEquipmentLimits(player);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'class') {
      player.hand.splice(idx, 1);
      if (player.classCard) this.doorDiscard.push(player.classCard);
      player.classCard = card;
      this.pushLog(`${card.icon} ${player.name} adopta la clase ${card.className}.`, player.color);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'steed') {
      const check = canEquipMunchkinCard(player, card);
      if (!check.ok) return { ok: false, error: check.error };
      player.hand.splice(idx, 1);
      player.steed = card;
      this.pushLog(`${card.icon} ${player.name} cabalga a ${card.name} (+${card.bonus} Fuerza)!`, '#22c55e');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'item') {
      const check = canEquipMunchkinCard(player, card);
      if (!check.ok) return { ok: false, error: check.error };
      player.hand.splice(idx, 1);
      if (card.slot === 'head' || card.slot === 'armor' || card.slot === 'foot') {
        player.equipped[card.slot] = card;
      } else if (card.slot === 'hand') {
        player.equipped.hand.push(card);
      } else {
        player.equipped.bonus.push(card);
      }
      const handTag = card.slot === 'hand' ? ` · ${card.hands === 2 ? '2 Manos' : '1 Mano'}` : '';
      const bigTag = card.big ? ' · Grande' : '';
      this.pushLog(`🛡️ ${player.name} equipa ${card.icon} ${card.name} (+${card.bonus}${handTag}${bigTag}).`, '#38bdf8');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    if (card.kind === 'dungeon') {
      player.hand.splice(idx, 1);
      this.activeDungeon = card;
      this.pushLog(`🏰 ${player.name} abre la ${card.icon} ${card.name}!`, '#a855f7');
      this.lastActivity = Date.now();
      return { ok: true };
    }

    return { ok: false, error: 'Esa carta no se puede jugar en esta fase.' };
  }

  removeEquippedCard(player, cardUid) {
    if (!player || !player.equipped) return null;
    if (player.steed && player.steed.uid === cardUid) {
      const c = player.steed;
      player.steed = null;
      return c;
    }
    for (const s of ['head', 'armor', 'foot']) {
      if (player.equipped[s] && player.equipped[s].uid === cardUid) {
        const c = player.equipped[s];
        player.equipped[s] = null;
        return c;
      }
    }
    const hIdx = player.equipped.hand.findIndex((c) => c.uid === cardUid);
    if (hIdx !== -1) return player.equipped.hand.splice(hIdx, 1)[0];
    const bIdx = player.equipped.bonus.findIndex((c) => c.uid === cardUid);
    if (bIdx !== -1) return player.equipped.bonus.splice(bIdx, 1)[0];
    return null;
  }

  unequipCard(playerId, cardUid) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'Solo puedes desequipar objetos en tu turno.' };
    if (this.phase === 'combat') return { ok: false, error: 'No puedes desequipar objetos durante un combate.' };

    const removed = this.removeEquippedCard(active, cardUid);
    if (!removed) return { ok: false, error: 'No llevas ese objeto equipado.' };

    active.hand.push(removed);
    this.pushLog(`↩️ ${active.name} desequipa ${removed.icon} ${removed.name} y lo devuelve a su mano.`, '#94a3b8');
    this.enforceEquipmentLimits(active);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  sellCardForLevel(playerId, cardUid) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase === 'combat') return { ok: false, error: 'No puedes vender durante un combate.' };
    if (active.level >= 9) return { ok: false, error: 'No puedes comprar el Nivel 10 vendiendo objetos.' };

    let card = null;
    let fromEquipped = false;
    const idx = active.hand.findIndex((c) => c.uid === cardUid);
    if (idx !== -1) {
      card = active.hand[idx];
    } else {
      card = this.findEquippedCard(active, cardUid);
      fromEquipped = Boolean(card);
    }
    if (!card) return { ok: false, error: 'Carta no encontrada.' };

    const mult = active.race?.raceName === 'Mediano' ? 2 : 1;
    const goldVal = (card.gold || 0) * mult;
    if (goldVal < 500) return { ok: false, error: 'Solo puedes vender objetos de ≥500 de oro (o ≥250 si eres Mediano) para subir Nivel.' };

    if (fromEquipped) {
      this.removeEquippedCard(active, cardUid);
    } else {
      active.hand.splice(idx, 1);
    }
    this.discardCard(card);
    active.level += 1;
    this.pushLog(`💰 ${active.name} vendió ${card.name} (${goldVal} oro) y sube a Nivel ${active.level}!`, '#facc15');
    if (fromEquipped) this.enforceEquipmentLimits(active);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  findEquippedCard(player, cardUid) {
    if (!player || !player.equipped) return null;
    if (player.steed?.uid === cardUid) return player.steed;
    for (const s of ['head', 'armor', 'foot']) {
      if (player.equipped[s]?.uid === cardUid) return player.equipped[s];
    }
    return (
      player.equipped.hand.find((c) => c.uid === cardUid) ||
      player.equipped.bonus.find((c) => c.uid === cardUid) ||
      null
    );
  }

  resolveCombat(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'combat' || !this.combat) return { ok: false, error: 'No hay combate activo.' };

    if (!this.canHeroWinCombat()) {
      return { ok: false, error: 'No tienes fuerza suficiente para ganar. Juega pociones o intenta Huir.' };
    }

    const m = this.combat.monster;
    const diff = this.getHeroSideStrength() - this.getMonsterStrength();
    let lvlGain = m.levelsGain || 1;
    if (active.race?.raceName === 'Orco' && diff >= 10) lvlGain += 1;
    active.level = Math.min(10, active.level + lvlGain);

    const dungBonus = this.activeDungeon?.dungeonMod === 'double_treasure' || this.activeDungeon?.dungeonMod === 'strong_monsters' ? 1 : 0;
    const bardBonus = active.classCard?.className === 'Bardo' ? 1 : 0;
    const totalTreasures = Math.max(1, m.treasures + this.combat.extraTreasures + dungBonus + bardBonus);

    for (let i = 0; i < totalTreasures; i++) {
      const t = this.drawTreasure();
      if (t) active.hand.push(t);
    }
    this.doorDiscard.push(m);
    this.combat = null;

    this.pushLog(`🏆 ¡${active.name} derrotó a ${m.icon} ${m.name}! +${lvlGain} Nivel (ahora Nv.${active.level}) y +${totalTreasures} Tesoros.`, '#4ade80');
    this.emitEvent('munchkin_win_combat', { seat: active.seatIndex, level: active.level });

    if (active.level >= 10) {
      this.finishGame(active.seatIndex, `👑 ¡${active.name} derrotó al monstruo final, alcanzó Nivel 10 y es el MAESTRO MUNCHKIN!`);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.endTurnInternal();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  runAway(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'combat' || !this.combat) return { ok: false, error: 'No hay combate activo.' };

    const roll = 1 + Math.floor(Math.random() * 6);
    let bonus = 0;
    if (active.race?.raceName === 'Elfo' || active.race?.raceName === 'Gnomo' || active.race?.raceName === 'Centauro') bonus += 1;
    if (active.classCard?.className === 'Mago') bonus += 2;
    if (active.classCard?.className === 'Explorador') bonus += 1;
    if (active.steed?.runBonus) bonus += active.steed.runBonus;
    if (active.equipped?.foot?.runBonus) bonus += active.equipped.foot.runBonus;
    const total = roll + bonus;
    const m = this.combat.monster;

    if (total >= 5) {
      this.pushLog(`🏃 ${active.name} saca ${roll}${bonus ? `+${bonus}` : ''} y HUYE con éxito de ${m.name}!`, '#38bdf8');
    } else {
      this.pushLog(`💥 ${active.name} saca ${roll}${bonus ? `+${bonus}` : ''} y sufre el MAL ROLLO de ${m.name}: ${m.badStuff}`, '#ef4444');
      if (m.badEffect === 'lose_level') active.level = Math.max(1, active.level - 1);
      else if (m.badEffect === 'lose_2levels') active.level = Math.max(1, active.level - 2);
      else if (m.badEffect === 'lose_item') this.stripRandomItem(active);
      else if (m.badEffect === 'lose_card' && active.hand.length > 0) this.discardCard(active.hand.pop());
      else if (m.badEffect === 'death') {
        const lostEq = [
          active.steed,
          active.equipped.head,
          active.equipped.armor,
          active.equipped.foot,
          ...(active.equipped.hand || []),
          ...(active.equipped.bonus || [])
        ].filter(Boolean);
        for (const c of lostEq) this.discardCard(c);
        for (const c of active.hand) this.discardCard(c);
        active.steed = null;
        active.equipped = { head: null, armor: null, foot: null, hand: [], bonus: [] };
        active.hand = [];
        for (let i = 0; i < 2; i++) {
          const d = this.drawDoor();
          const t = this.drawTreasure();
          if (d) active.hand.push(d);
          if (t) active.hand.push(t);
        }
      }
    }

    this.doorDiscard.push(m);
    this.combat = null;
    this.endTurnInternal();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  lootRoom(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'loot_or_trouble') return { ok: false, error: 'Solo puedes saquear tras abrir puerta sin monstruo.' };

    const card = this.drawDoor();
    if (card) active.hand.push(card);
    this.pushLog(`🎒 ${active.name} saquea la habitación y roba 1 carta de Puerta.`, active.color);
    this.endTurnInternal();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  endTurnInternal() {
    // Charity: cap hand to 5 (6 for Dwarf)
    const active = this.currentPlayer();
    if (active) {
      const limit = active.race?.raceName === 'Enano' ? 6 : 5;
      while (active.hand.length > limit) {
        const dropped = active.hand.pop();
        if (dropped) this.discardCard(dropped);
      }
    }
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.phase = 'kick_door';
  }

  aiTryImproveGear(active) {
    // 1. Play free level ups, race, class, or directly-equippable items/steeds
    for (const c of [...active.hand]) {
      if (c.kind === 'gual' && active.level < 9) {
        if (this.playCard(active.id, c.uid).ok) return true;
      }
      if ((c.kind === 'race' && !active.race) || (c.kind === 'class' && !active.classCard)) {
        if (this.playCard(active.id, c.uid).ok) return true;
      }
      if ((c.kind === 'steed' || c.kind === 'item') && canEquipMunchkinCard(active, c).ok) {
        if (this.playCard(active.id, c.uid).ok) return true;
      }
    }

    // 2. Try upgrading occupied slots with strictly stronger items in hand (respecting all limits!)
    const eq = active.equipped;
    const limits = getMunchkinEquipLimits(active);
    for (const c of [...active.hand]) {
      if (c.kind === 'steed' && active.steed && (c.bonus || 0) > (active.steed.bonus || 0)) {
        if (this.unequipCard(active.id, active.steed.uid).ok && this.playCard(active.id, c.uid).ok) return true;
      }
      if (c.kind !== 'item') continue;

      // Single-slot upgrade (head, armor, foot)
      if ((c.slot === 'head' || c.slot === 'armor' || c.slot === 'foot') && eq[c.slot]) {
        const cur = eq[c.slot];
        const bigFits = !c.big || limits.unlimitedBig || limits.usedBig - (cur.big ? 1 : 0) + 1 <= limits.maxBig;
        if ((c.bonus || 0) > (cur.bonus || 0) && bigFits) {
          if (this.unequipCard(active.id, cur.uid).ok && this.playCard(active.id, c.uid).ok) return true;
        }
      }

      // Hand weapon upgrade (1H or 2H)
      if (c.slot === 'hand' && eq.hand.length > 0) {
        const need = c.hands || 1;
        const curHandBonus = eq.hand.reduce((s, w) => s + (w.bonus || 0), 0);
        const curHandBig = eq.hand.filter((w) => w.big).length;
        if (need === 2 && need <= limits.maxHands) {
          const bigFits = !c.big || limits.unlimitedBig || limits.usedBig - curHandBig + 1 <= limits.maxBig;
          if ((c.bonus || 0) > curHandBonus && bigFits) {
            const toRemove = [...eq.hand];
            for (const w of toRemove) this.unequipCard(active.id, w.uid);
            if (this.playCard(active.id, c.uid).ok) return true;
          }
        } else if (need === 1) {
          const sorted = [...eq.hand].sort((a, b) => (a.bonus || 0) - (b.bonus || 0));
          const weakest = sorted[0];
          const bigFits = !c.big || limits.unlimitedBig || limits.usedBig - (weakest.big ? 1 : 0) + 1 <= limits.maxBig;
          if ((c.bonus || 0) > (weakest.bonus || 0) && bigFits) {
            if (this.unequipCard(active.id, weakest.uid).ok && this.playCard(active.id, c.uid).ok) return true;
          }
        }
      }
    }

    // 3. Sell spare unequipped items worth >=500 gold (250 for Mediano) for a free level!
    if (active.level < 9) {
      const minGold = active.race?.raceName === 'Mediano' ? 250 : 500;
      const sellable = active.hand.find((c) => c.kind === 'item' && (c.gold || 0) >= minGold && !canEquipMunchkinCard(active, c).ok);
      if (sellable && this.sellCardForLevel(active.id, sellable.uid).ok) return true;
    }

    return false;
  }

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;
    const diff = this.aiDifficulty || 'normal';

    // Equip useful items/races/classes/steeds/GUAL first!
    if (this.phase !== 'combat') {
      if (diff !== 'easy' || Math.random() < 0.78) {
        if (this.aiTryImproveGear(active)) return true;
      }
    }

    if (this.phase === 'kick_door') {
      this.kickDoor(active.id);
      return true;
    }

    if (this.phase === 'combat') {
      if (this.canHeroWinCombat()) {
        this.resolveCombat(active.id);
        return true;
      }
      const gap = this.getMonsterStrength() - this.getHeroSideStrength() + 1;
      const potions = active.hand
        .filter((c) => c.kind === 'oneshot' && (c.bonus || 0) > 0)
        .sort((a, b) => (a.bonus || 0) - (b.bonus || 0));

      if (potions.length > 0 && (diff !== 'easy' || Math.random() < 0.55)) {
        // Hard AI picks the smallest single potion that beats the monster (saving big potions for tough fights!)
        const singleWin = potions.find((c) => (c.bonus || 0) >= gap);
        if (singleWin) {
          this.playCard(active.id, singleWin.uid, 'hero');
          return true;
        }
        // On hard, also check if chaining 2+ potions in hand wins (especially crucial at Level 9 or big treasure!)
        if (diff === 'hard') {
          const totalPotionPower = potions.reduce((s, c) => s + (c.bonus || 0), 0);
          const isWinningFight = active.level + (this.combat?.monster?.levels || 1) >= 10;
          if (totalPotionPower >= gap && (isWinningFight || (this.combat?.monster?.treasures || 1) >= 2)) {
            this.playCard(active.id, potions[potions.length - 1].uid, 'hero');
            return true;
          }
        }
      }
      const wall = active.hand.find((c) => c.kind === 'oneshot' && c.autoEscape);
      if (wall) {
        this.playCard(active.id, wall.uid, 'hero');
        return true;
      }
      this.runAway(active.id);
      return true;
    }

    if (this.phase === 'loot_or_trouble') {
      // Look for trouble if we have a beatable monster in hand!
      const myStr = this.getCombatStrength(active);
      const beatable = active.hand
        .filter((c) => c.kind === 'monster' && c.level < myStr)
        .sort((a, b) => (b.levels || 1) * 10 + (b.treasures || 1) - ((a.levels || 1) * 10 + (a.treasures || 1)));
      if (beatable.length > 0 && (diff !== 'easy' || Math.random() < 0.6)) {
        const chosen = diff === 'hard' ? beatable[0] : beatable[beatable.length - 1];
        this.playCard(active.id, chosen.uid);
        return true;
      }
      this.lootRoom(active.id);
      return true;
    }
    return false;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    return {
      gameType: 'munchkin',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      enabledExpansions: this.enabledExpansions,
      activeDungeon: this.activeDungeon,
      doorDeckCount: this.doorDeck.length,
      treasureDeckCount: this.treasureDeck.length,
      combat: this.combat
        ? {
            monster: this.combat.monster,
            monsterStrength: this.getMonsterStrength(),
            heroStrength: this.getHeroSideStrength(),
            canWin: this.canHeroWinCombat(),
            extraTreasures: this.combat.extraTreasures
          }
        : null,
      myHand: viewer?.hand || [],
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        level: p.level || 1,
        gearBonus: this.getGearBonus(p),
        strength: this.getCombatStrength(p),
        race: p.race || null,
        classCard: p.classCard || null,
        steed: p.steed || null,
        equipped: p.equipped || { head: null, armor: null, foot: null, hand: [], bonus: [] },
        equipLimits: getMunchkinEquipLimits(p),
        handCount: p.hand?.length || 0
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
