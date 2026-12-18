import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  BANG_ROLES,
  BANG_CHARACTERS,
  BANG_DICE_FACES,
  getBangRolesForCount,
  getBangCharacterForMode,
  getBangRoleForMode,
  buildBangCardDeck
} from '../shared/bangCards.js';

const AI_NAMES = ['Billy Kid (IA)', 'Jesse James (IA)', 'Doc Holliday (IA)', 'Annie Oakley (IA)', 'Wyatt Earp (IA)', 'Django (IA)'];

export class BangGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('bang', roomId, isPublic, 7);
    // Selectable before starting from Lobby / Waiting Room!
    this.mode = 'cards'; // 'cards' | 'dice'
    this.deck = [];
    this.discardPile = [];
    this.bangsPlayedThisTurn = 0;

    // Dice Mode state
    this.arrowsPool = 9;
    this.dice = [];
    this.rollsUsed = 0;
    this.pendingDiceActions = []; // [{ type: 'bull1'|'bull2'|'beer' }]
    this.slabDoubleUsedThisTurn = false;
  }

  setMode(requesterId, mode) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar entre Modo Cartas y Modo Dados antes de empezar.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede cambiar el modo de Bang!.' };
    }
    this.mode = mode === 'dice' ? 'dice' : 'cards';
    this.pushLog(
      this.mode === 'dice'
        ? '🎲 Bang! configurado en MODO DADOS (5 dados del Oeste y 9 flechas indias).'
        : '🃏 Bang! configurado en MODO CARTAS (armas, distancias, Barril, ¡BANG! y ¡Fallaste!).',
      '#eab308'
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 5) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(3, Math.min(7, Math.max(humans.length, totalSeats || 5)))
      : Math.max(3, Math.min(7, humans.length));
    if (targetCount < 3) return { ok: false, error: 'Bang! necesita al menos 3 pistoleros.' };

    const roles = shuffle(getBangRolesForCount(targetCount));
    const chars = shuffle(BANG_CHARACTERS);

    this.players = [];
    humans.forEach((h, i) => {
      const role = roles[i];
      const char = getBangCharacterForMode(chars[i % chars.length], this.mode);
      const baseHp = char.hp;
      const maxHp = baseHp + (role === 'sheriff' ? (this.mode === 'dice' ? 2 : 1) : 0);
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        role,
        character: char,
        hp: maxHp,
        maxHp,
        alive: true,
        hand: [],
        weapon: null,
        barrel: false,
        mustang: false,
        scope: false,
        arrows: 0,
        bartArrowShield: true
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const role = roles[seatIndex];
      const char = getBangCharacterForMode(chars[seatIndex % chars.length], this.mode);
      const baseHp = char.hp;
      const maxHp = baseHp + (role === 'sheriff' ? (this.mode === 'dice' ? 2 : 1) : 0);
      this.players.push({
        id: `bng-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        role,
        character: char,
        hp: maxHp,
        maxHp,
        alive: true,
        hand: [],
        weapon: null,
        barrel: false,
        mustang: false,
        scope: false,
        arrows: 0,
        bartArrowShield: true
      });
    }

    this.deck = shuffle(buildBangCardDeck());
    this.discardPile = [];
    this.arrowsPool = 9;
    this.dice = [];
    this.rollsUsed = 0;
    this.pendingDiceActions = [];

    if (this.mode === 'cards') {
      for (const p of this.players) {
        for (let i = 0; i < p.hp; i++) {
          const c = this.drawCard();
          if (c) p.hand.push(c);
        }
      }
    }

    const sheriffSeat = this.players.findIndex((p) => p.role === 'sheriff');
    this.turnIndex = sheriffSeat >= 0 ? sheriffSeat : 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';
    this.log = [];

    this.pushLog(
      `🤠 ¡Comienza BANG! (${this.mode === 'dice' ? 'MODO DADOS 🎲' : 'MODO CARTAS 🃏'}) · Sheriff: ⭐ ${this.players[this.turnIndex].name}`,
      '#eab308'
    );
    this.beginTurn(this.turnIndex);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawCard() {
    if (this.deck.length === 0) {
      if (this.discardPile.length === 0) return null;
      this.deck = shuffle(this.discardPile);
      this.discardPile = [];
    }
    return this.deck.pop() || null;
  }

  getAlivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  getDistance(fromSeat, toSeat) {
    const alive = this.getAlivePlayers();
    const i1 = alive.findIndex((p) => p.seatIndex === fromSeat);
    const i2 = alive.findIndex((p) => p.seatIndex === toSeat);
    if (i1 === -1 || i2 === -1) return 99;
    const raw = Math.min(Math.abs(i1 - i2), alive.length - Math.abs(i1 - i2));
    const shooter = this.players[fromSeat];
    const target = this.players[toSeat];
    let dist = raw;
    if (target.mustang || target.character?.id === 'paul') dist += 1;
    if (shooter.scope || shooter.character?.id === 'rose') dist -= 1;
    return Math.max(1, dist);
  }

  getWeaponRange(player) {
    return player.weapon ? player.weapon.range : 1;
  }

  checkVictory() {
    if (this.phase === 'finished') return true;
    const alive = this.getAlivePlayers();
    const sheriff = this.players.find((p) => p.role === 'sheriff');

    // 1. Sheriff died!
    if (!sheriff || !sheriff.alive) {
      if (alive.length === 1 && alive[0].role === 'renegade') {
        this.finishGame(alive[0].seatIndex, `🦂 ¡VICTORIA DEL RENEGADO! ${alive[0].name} es el último pistolero en pie.`, [alive[0].seatIndex]);
      } else {
        const outlaws = this.players.filter((p) => p.role === 'outlaw').map((p) => p.seatIndex);
        this.finishGame(outlaws[0] ?? 0, `🤠 ¡VICTORIA DE LOS FORAJIDOS! El Sheriff ha caído.`, outlaws);
      }
      return true;
    }

    // 2. All Outlaws & Renegades dead -> Sheriff + Deputies win!
    const enemiesAlive = alive.some((p) => p.role === 'outlaw' || p.role === 'renegade');
    if (!enemiesAlive) {
      const law = this.players.filter((p) => p.role === 'sheriff' || p.role === 'deputy').map((p) => p.seatIndex);
      this.finishGame(sheriff.seatIndex, `⭐ ¡VICTORIA DE LA LEY! El Sheriff ${sheriff.name} y sus Alguaciles pacificaron el Oeste.`, law);
      return true;
    }
    return false;
  }

  damagePlayer(victim, amount, attacker = null, source = 'card') {
    if (!victim.alive || amount <= 0) return;

    // Official BANG! The Dice Game: Paul Regret never loses life points to the Gatling Gun!
    if (this.mode === 'dice' && source === 'gatling' && victim.character?.id === 'paul') {
      this.pushLog(`🛡️ Paul Regret (${victim.name}) es inmune a la Ametralladora Gatling.`, '#38bdf8');
      return;
    }

    // Official BANG! The Dice Game: Bart Cassidy may take an arrow instead of losing a life point
    // (only vs shots or Gatling; NEVER vs Indians or Dynamite; NEVER takes the very last arrow!)
    if (
      this.mode === 'dice' &&
      (source === 'shot' || source === 'gatling') &&
      victim.character?.id === 'bart' &&
      this.arrowsPool > 1
    ) {
      const useShield = victim.isAI
        ? victim.hp <= 3 || (victim.arrows < 2 && this.arrowsPool >= 3)
        : victim.bartArrowShield !== false;
      if (useShield) {
        const absorbed = Math.min(amount, this.arrowsPool - 1);
        if (absorbed > 0) {
          this.arrowsPool -= absorbed;
          victim.arrows += absorbed;
          amount -= absorbed;
          this.pushLog(
            `🏹 Bart Cassidy (${victim.name}) coge ${absorbed} ${absorbed === 1 ? 'Flecha' : 'Flechas'} en lugar de perder ${absorbed}❤️.`,
            '#fb923c'
          );
          if (amount <= 0) return;
        }
      }
    }

    victim.hp = Math.max(0, victim.hp - amount);
    this.emitEvent('bang_hit', { seat: victim.seatIndex, amount });

    if (victim.hp > 0 && victim.character?.id === 'bart' && this.mode === 'cards') {
      const c = this.drawCard();
      if (c) victim.hand.push(c);
    }

    if (victim.hp <= 0) {
      victim.alive = false;
      this.arrowsPool += victim.arrows;
      victim.arrows = 0;
      this.discardPile.push(...victim.hand);
      victim.hand = [];
      const roleDef = BANG_ROLES[victim.role];
      this.pushLog(`💀 ¡${victim.name} cayó abatido! Era ${roleDef.emoji} ${roleDef.name}.`, '#ef4444');
      if (attacker && attacker.alive && victim.role === 'outlaw' && this.mode === 'cards') {
        for (let i = 0; i < 3; i++) {
          const c = this.drawCard();
          if (c) attacker.hand.push(c);
        }
        this.pushLog(`💰 ${attacker.name} cobra +3 cartas de recompensa por abatir a un Forajido.`, '#facc15');
      }
      this.checkVictory();
    }
  }

  beginTurn(seatIndex) {
    if (this.checkVictory()) return;
    this.turnIndex = seatIndex;
    const active = this.currentPlayer();
    if (!active || !active.alive) {
      this.advanceTurn();
      return;
    }

    if (this.mode === 'cards') {
      this.phase = 'playing';
      this.bangsPlayedThisTurn = 0;
      for (let i = 0; i < 2; i++) {
        const c = this.drawCard();
        if (c) active.hand.push(c);
      }
      this.pushLog(`🃏 Turno de ${active.name} (${active.character.name}) · Roba 2 cartas.`, active.color);
    } else {
      this.phase = 'dice_roll';
      this.dice = [];
      this.rollsUsed = 0;
      this.pendingDiceActions = [];
      this.slabDoubleUsedThisTurn = false;
      this.pushLog(`🎲 Turno de ${active.name} (${active.character.name}) · Tira los 5 dados.`, active.color);
    }
  }

  advanceTurn() {
    if (this.checkVictory()) return;
    const n = this.players.length;
    for (let s = 1; s <= n; s++) {
      const idx = (this.turnIndex + s) % n;
      if (this.players[idx].alive) {
        this.turnNumber += 1;
        this.beginTurn(idx);
        return;
      }
    }
  }

  // === CARD MODE ACTIONS ===

  playCard(playerId, cardUid, targetSeat = null) {
    if (this.mode !== 'cards' || this.phase !== 'playing') return { ok: false, error: 'No estás en Modo Cartas.' };
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };

    const idx = active.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: 'No tienes esa carta.' };
    const card = active.hand[idx];

    const isCalamity = active.character?.id === 'calamity';
    const actAsBang = card.id === 'bang' || (isCalamity && card.id === 'missed');

    if (actAsBang) {
      const unlimited = active.character?.id === 'willy' || active.weapon?.unlimitedBang;
      if (!unlimited && this.bangsPlayedThisTurn >= 1) {
        return { ok: false, error: 'Solo puedes jugar 1 ¡BANG! por turno (salvo Volcanic o Willy).' };
      }
      const target = this.players[Number(targetSeat)];
      if (!target || !target.alive || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un rival vivo al que disparar.' };
      const dist = this.getDistance(active.seatIndex, target.seatIndex);
      const range = this.getWeaponRange(active);
      if (dist > range) return { ok: false, error: `${target.name} está a distancia ${dist} (tu alcance es ${range}).` };

      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      this.bangsPlayedThisTurn += 1;

      this.resolveShotAgainst(active, target, active.character?.id === 'slab' ? 2 : 1);
    } else if (card.id === 'beer') {
      if (active.hp >= active.maxHp) return { ok: false, error: 'Ya tienes la vida al máximo.' };
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      active.hp = Math.min(active.maxHp, active.hp + 1);
      this.pushLog(`🍺 ${active.name} bebe Cerveza (+1❤️).`, '#4ade80');
    } else if (card.id === 'saloon') {
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      for (const p of this.getAlivePlayers()) p.hp = Math.min(p.maxHp, p.hp + 1);
      this.pushLog(`🍻 ${active.name} invita en el Saloon: ¡todos +1❤️!`, '#4ade80');
    } else if (card.id === 'stagecoach' || card.id === 'wells_fargo') {
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      const n = card.id === 'wells_fargo' ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const c = this.drawCard();
        if (c) active.hand.push(c);
      }
      this.pushLog(`${card.emoji} ${active.name} usa ${card.name} y roba ${n} cartas.`, active.color);
    } else if (card.id === 'gatling') {
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      this.pushLog(`💥 ¡${active.name} dispara la AMETRALLADORA GATLING a todos!`, '#ef4444');
      for (const t of this.getAlivePlayers()) {
        if (t.seatIndex !== active.seatIndex) this.resolveShotAgainst(active, t, 1);
      }
    } else if (card.id === 'indians') {
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      this.pushLog(`🏹 ¡${active.name} desata un ataque de INDIOS!`, '#fb923c');
      for (const t of this.getAlivePlayers()) {
        if (t.seatIndex === active.seatIndex) continue;
        const bIdx = t.hand.findIndex((c) => c.id === 'bang');
        if (bIdx >= 0) {
          this.discardPile.push(t.hand.splice(bIdx, 1)[0]);
          this.pushLog(`🔫 ${t.name} rechaza a los Indios descartando ¡BANG!.`, '#94a3b8');
        } else {
          this.damagePlayer(t, 1, active);
        }
      }
    } else if (card.id === 'panic' || card.id === 'cat_balou') {
      const target = this.players[Number(targetSeat)];
      if (!target || !target.alive || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige un rival válido.' };
      if (card.id === 'panic' && this.getDistance(active.seatIndex, target.seatIndex) > 1) {
        return { ok: false, error: '¡Pánico! solo funciona a distancia 1.' };
      }
      if (target.hand.length === 0) return { ok: false, error: `${target.name} no tiene cartas en la mano.` };
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      const rIdx = Math.floor(Math.random() * target.hand.length);
      const taken = target.hand.splice(rIdx, 1)[0];
      if (card.id === 'panic') {
        active.hand.push(taken);
        this.pushLog(`🫳 ${active.name} robó 1 carta a ${target.name} con ¡Pánico!.`, '#f59e0b');
      } else {
        this.discardPile.push(taken);
        this.pushLog(`💣 ${active.name} hizo descartar ${taken.name} a ${target.name} con Cat Balou.`, '#f59e0b');
      }
    } else if (card.id === 'duel') {
      const target = this.players[Number(targetSeat)];
      if (!target || !target.alive || target.seatIndex === active.seatIndex) return { ok: false, error: 'Elige rival para el Duelo.' };
      active.hand.splice(idx, 1);
      this.discardPile.push(card);
      const bIdx = target.hand.findIndex((c) => c.id === 'bang');
      if (bIdx >= 0) {
        this.discardPile.push(target.hand.splice(bIdx, 1)[0]);
        this.pushLog(`🤠 ${target.name} respondió al Duelo con ¡BANG! y salió ileso.`, '#38bdf8');
      } else {
        this.pushLog(`🤠 ¡${active.name} gana el Duelo contra ${target.name}!`, '#ef4444');
        this.damagePlayer(target, 1, active);
      }
    } else if (card.kind === 'weapon') {
      active.hand.splice(idx, 1);
      if (active.weapon) this.discardPile.push(active.weapon);
      active.weapon = card;
      this.pushLog(`🔫 ${active.name} equipa ${card.name}.`, '#38bdf8');
    } else if (card.kind === 'equip') {
      active.hand.splice(idx, 1);
      if (card.id === 'barrel') active.barrel = true;
      if (card.id === 'mustang') active.mustang = true;
      if (card.id === 'scope') active.scope = true;
      this.pushLog(`${card.emoji} ${active.name} equipa ${card.name}.`, '#38bdf8');
    } else {
      return { ok: false, error: 'Esa carta es defensiva y se activa automáticamente cuando te disparan.' };
    }

    // Suzy Lafayette draws if hand hits 0
    if (active.alive && active.character?.id === 'suzy' && active.hand.length === 0) {
      const c = this.drawCard();
      if (c) active.hand.push(c);
    }

    this.checkVictory();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  resolveShotAgainst(attacker, target, dmg = 1) {
    if (!target.alive) return;
    if (target.barrel && Math.random() < 0.5) {
      this.pushLog(`🛢️ ¡El Barril de ${target.name} detuvo el disparo de ${attacker.name}!`, '#38bdf8');
      return;
    }
    const dodgeIdx = target.hand.findIndex((c) => c.id === 'missed' || (target.character?.id === 'calamity' && c.id === 'bang'));
    if (dodgeIdx >= 0) {
      this.discardPile.push(target.hand.splice(dodgeIdx, 1)[0]);
      this.pushLog(`💨 ${target.name} esquivó el disparo de ${attacker.name} con ¡Fallaste!.`, '#94a3b8');
      return;
    }
    this.pushLog(`🔫 ¡${attacker.name} acierta a ${target.name} (-${dmg}❤️)!`, '#ef4444');
    this.damagePlayer(target, dmg, attacker);
  }

  endCardTurn(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.mode !== 'cards' || this.phase !== 'playing') return { ok: false, error: 'No puedes terminar turno ahora.' };
    while (active.hand.length > Math.max(1, active.hp)) {
      this.discardPile.push(active.hand.pop());
    }
    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === DICE MODE ACTIONS ===

  rollBangDice(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.mode !== 'dice' || this.phase !== 'dice_roll') return { ok: false, error: 'No estás en fase de dados.' };
    if (this.rollsUsed >= 3) return { ok: false, error: 'Ya usaste tus 3 tiradas.' };

    const newlyRolled = [];
    if (this.rollsUsed === 0) {
      this.dice = [];
      for (let i = 0; i < 5; i++) {
        const face = BANG_DICE_FACES[Math.floor(Math.random() * BANG_DICE_FACES.length)];
        const d = { id: i, face, kept: face === 'dynamite' };
        this.dice.push(d);
        newlyRolled.push(d);
      }
    } else {
      for (const d of this.dice) {
        if (!d.kept && d.face !== 'dynamite') {
          d.face = BANG_DICE_FACES[Math.floor(Math.random() * BANG_DICE_FACES.length)];
          if (d.face === 'dynamite') d.kept = true;
          newlyRolled.push(d);
        }
      }
      if (newlyRolled.length === 0) return { ok: false, error: 'Todos los dados están bloqueados. Resuelve los dados.' };
    }
    this.rollsUsed += 1;
    this.emitEvent('bang_roll', { seat: active.seatIndex, dice: this.dice });

    // Arrows resolve IMMEDIATELY!
    for (const d of newlyRolled) {
      if (d.face === 'arrow') {
        if (this.arrowsPool > 0) {
          this.arrowsPool -= 1;
          active.arrows += 1;
        }
        if (this.arrowsPool === 0) {
          this.pushLog(`🏹 ¡ATAQUE INDIO! Todos pierden tanta ❤️ como flechas tengan.`, '#fb923c');
          for (const p of this.getAlivePlayers()) {
            const a = p.arrows;
            p.arrows = 0;
            this.arrowsPool += a;
            if (a > 0) this.damagePlayer(p, a, null, 'indians');
          }
          if (this.checkVictory() || !active.alive) {
            if (!active.alive && this.phase !== 'finished') this.advanceTurn();
            return { ok: true };
          }
        }
      }
    }

    // 3+ Dynamites -> BOOM! (-1 HP and force resolve!)
    const dynCount = this.dice.filter((d) => d.face === 'dynamite').length;
    if (dynCount >= 3) {
      this.pushLog(`🧨 ¡BUM! ${active.name} sacó ${dynCount} dinamitas (-1❤️) y no puede relanzar.`, '#ef4444');
      this.damagePlayer(active, 1, null, 'dynamite');
      if (this.phase === 'finished') return { ok: true };
      if (!active.alive) {
        this.advanceTurn();
        return { ok: true };
      }
      this.rollsUsed = 3;
      this.resolveBangDice(playerId);
      return { ok: true };
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  toggleBartShield(playerId) {
    if (this.mode !== 'dice' || this.phase === 'lobby' || this.phase === 'finished') {
      return { ok: false, error: 'Solo disponible durante Bang! Dados.' };
    }
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || !p.alive || p.character?.id !== 'bart') {
      return { ok: false, error: 'Solo Bart Cassidy puede usar este escudo de Flechas.' };
    }
    p.bartArrowShield = p.bartArrowShield === false;
    this.pushLog(
      `🏹 Bart Cassidy (${p.name}) ${p.bartArrowShield ? 'ACTIVA' : 'DESACTIVA'} su escudo de Flechas ante disparos/Gatling.`,
      '#fb923c'
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  toggleBangDie(playerId, dieIndex) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.mode !== 'dice' || this.phase !== 'dice_roll' || this.rollsUsed === 0 || this.rollsUsed >= 3) {
      return { ok: false, error: 'No puedes bloquear dados ahora.' };
    }
    const d = this.dice[Number(dieIndex)];
    if (!d) return { ok: false, error: 'Dado inválido.' };
    if (d.face === 'dynamite') return { ok: false, error: '¡La Dinamita nunca puede desbloquearse!' };
    d.kept = !d.kept;
    return { ok: true };
  }

  resolveBangDice(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.mode !== 'dice' || this.phase !== 'dice_roll' || this.rollsUsed === 0) return { ok: false, error: 'Tira primero.' };

    // Gatling: 3+ normally, or ONLY 2+ for Willy el Niño (once per turn)!
    const gatlings = this.dice.filter((d) => d.face === 'gatling').length;
    const gatlingNeeded = active.character?.id === 'willy' ? 2 : 3;
    if (gatlings >= gatlingNeeded) {
      this.arrowsPool += active.arrows;
      active.arrows = 0;
      const willyTag = active.character?.id === 'willy' && gatlings === 2 ? ' (poder de Willy el Niño)' : '';
      this.pushLog(`💥 ¡${active.name} activa GATLING (×${gatlings})${willyTag}! Todos los demás -1❤️ y suelta sus flechas.`, '#38bdf8');
      for (const p of this.getAlivePlayers()) {
        if (p.seatIndex !== active.seatIndex) this.damagePlayer(p, 1, active, 'gatling');
      }
      if (this.checkVictory()) return { ok: true };
    }

    // Official BANG! The Dice Game: Suzy Lafayette heals +2 HP if she rolled ZERO Bull's-eye 1 or 2!
    const rolledAnyShot = this.dice.some((d) => d.face === 'bull1' || d.face === 'bull2');
    if (active.alive && active.character?.id === 'suzy' && !rolledAnyShot) {
      const before = active.hp;
      active.hp = Math.min(active.maxHp, active.hp + 2);
      const gained = active.hp - before;
      this.pushLog(
        `💃 ¡Suzy Lafayette (${active.name}) no sacó ningún disparo (🎯1/🎯2) y recupera +${gained > 0 ? gained : 0}❤️ (${active.hp}/${active.maxHp})!`,
        '#4ade80'
      );
    }

    // Put shots (bull1/bull2) BEFORE beer so Slab el Asesino can spend a pending Beer to double a shot!
    const shots = [];
    const beers = [];
    for (const d of this.dice) {
      if (d.face === 'bull1' || d.face === 'bull2') shots.push({ type: d.face });
      else if (d.face === 'beer') beers.push({ type: 'beer' });
    }
    this.pendingDiceActions = [...shots, ...beers];

    if (this.pendingDiceActions.length === 0) {
      this.advanceTurn();
    } else {
      this.phase = 'dice_assign';
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  canSlabDoubleNow() {
    if (this.mode !== 'dice' || this.phase !== 'dice_assign' || this.slabDoubleUsedThisTurn) return false;
    const active = this.currentPlayer();
    const act = this.pendingDiceActions[0];
    if (!active || active.character?.id !== 'slab' || !act) return false;
    if (act.type !== 'bull1' && act.type !== 'bull2') return false;
    return this.pendingDiceActions.some((a) => a.type === 'beer');
  }

  getValidDiceTargets(activeSeat, actionType) {
    const alive = this.getAlivePlayers();
    if (actionType === 'beer') return alive.map((p) => p.seatIndex);
    const idx = alive.findIndex((p) => p.seatIndex === activeSeat);
    if (idx === -1 || alive.length <= 1) return [];

    const shooter = this.players[activeSeat];
    const maxDist = alive.length - 1;
    let steps = actionType === 'bull1' ? [1] : [Math.min(2, maxDist)];

    // Official BANG! The Dice Game: Calamity Janet uses [1] as [2] and [2] as [1]
    if (shooter?.character?.id === 'calamity') {
      steps = [1, Math.min(2, maxDist)];
    }
    // Official BANG! The Dice Game: Rose Doolan uses [1] or [2] for players sitting 1 place further
    else if (shooter?.character?.id === 'rose') {
      steps =
        actionType === 'bull1'
          ? [1, Math.min(2, maxDist)]
          : [Math.min(2, maxDist), Math.min(3, maxDist)];
    }

    const targets = new Set();
    for (const step of steps) {
      targets.add(alive[(idx + step) % alive.length].seatIndex);
      targets.add(alive[(idx - step + alive.length) % alive.length].seatIndex);
    }
    targets.delete(activeSeat);
    return Array.from(targets);
  }

  assignBangDieTarget(playerId, targetSeat, doubleWithBeer = false) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.mode !== 'dice' || this.phase !== 'dice_assign' || this.pendingDiceActions.length === 0) {
      return { ok: false, error: 'No hay dados pendientes de asignar.' };
    }

    const act = this.pendingDiceActions[0];
    const valid = this.getValidDiceTargets(active.seatIndex, act.type);
    const tSeat = Number(targetSeat);
    if (!valid.includes(tSeat)) return { ok: false, error: 'Objetivo no válido para este dado.' };

    const useDouble = Boolean(doubleWithBeer);
    if (useDouble && !this.canSlabDoubleNow()) {
      return { ok: false, error: 'Solo Slab el Asesino puede gastar 1 Cerveza para doblar 1 disparo por turno.' };
    }

    this.pendingDiceActions.shift();
    if (useDouble) {
      const beerIdx = this.pendingDiceActions.findIndex((a) => a.type === 'beer');
      if (beerIdx >= 0) this.pendingDiceActions.splice(beerIdx, 1);
      this.slabDoubleUsedThisTurn = true;
    }

    const target = this.players[tSeat];
    if (act.type === 'beer') {
      target.hp = Math.min(target.maxHp, target.hp + 1);
      this.pushLog(`🍺 ${active.name} da Cerveza a ${target.name} (+1❤️).`, '#4ade80');
    } else if (useDouble) {
      this.pushLog(
        `💀🍺 ¡Slab el Asesino (${active.name}) gasta 1 Cerveza para DOBLAR su disparo sobre ${target.name} (-2❤️)!`,
        '#ef4444'
      );
      this.damagePlayer(target, 2, active, 'shot');
    } else {
      const label = act.type === 'bull1' ? 'Dist.1' : 'Dist.2';
      this.pushLog(`🎯 ${active.name} dispara (${label}) a ${target.name}!`, '#ef4444');
      this.damagePlayer(target, 1, active, 'shot');
    }

    if (this.checkVictory()) return { ok: true };
    if (this.pendingDiceActions.length === 0) {
      this.advanceTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  // === SMART WESTERN AI ===

  pickAITarget(bot, candidateSeats) {
    const alive = candidateSeats.map((s) => this.players[s]).filter((p) => p && p.alive && p.seatIndex !== bot.seatIndex);
    if (alive.length === 0) return null;
    const sheriff = alive.find((p) => p.role === 'sheriff');
    if (bot.role === 'outlaw' && sheriff) return sheriff.seatIndex;
    if (bot.role === 'deputy') {
      const nonSheriff = alive.filter((p) => p.role !== 'sheriff');
      if (nonSheriff.length > 0) return nonSheriff.sort((a, b) => a.hp - b.hp)[0].seatIndex;
    }
    if (bot.role === 'renegade') {
      const nonSheriff = alive.filter((p) => p.role !== 'sheriff');
      if (nonSheriff.length > 0) return nonSheriff.sort((a, b) => a.hp - b.hp)[0].seatIndex;
    }
    return alive.sort((a, b) => a.hp - b.hp)[0].seatIndex;
  }

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI || !active.alive) return false;

    if (this.mode === 'cards' && this.phase === 'playing') {
      // Equip weapons & gear
      for (const c of active.hand) {
        if (c.kind === 'weapon' && (!active.weapon || c.range > active.weapon.range)) {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
        if (c.kind === 'equip') {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
        if (c.id === 'stagecoach' || c.id === 'wells_fargo') {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
        if (c.id === 'beer' && active.hp < active.maxHp) {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
        if (c.id === 'gatling' || c.id === 'indians') {
          if (this.playCard(active.id, c.uid).ok) return true;
        }
      }
      // Shoot a target in range
      const bangCard = active.hand.find((c) => c.id === 'bang');
      if (bangCard) {
        const range = this.getWeaponRange(active);
        const inRange = this.getAlivePlayers()
          .filter((p) => p.seatIndex !== active.seatIndex && this.getDistance(active.seatIndex, p.seatIndex) <= range)
          .map((p) => p.seatIndex);
        const targetSeat = this.pickAITarget(active, inRange);
        if (targetSeat !== null && this.playCard(active.id, bangCard.uid, targetSeat).ok) return true;
      }
      this.endCardTurn(active.id);
      return true;
    }

    if (this.mode === 'dice') {
      if (this.phase === 'dice_roll') {
        if (this.rollsUsed === 0) {
          this.rollBangDice(active.id);
          return true;
        }
        // Suzy AI: if hurt and currently has 0 shots, resolve immediately to heal +2!
        const isSuzy = active.character?.id === 'suzy';
        const hasNoShots = !this.dice.some((d) => d.face === 'bull1' || d.face === 'bull2');
        if (isSuzy && hasNoShots && active.hp <= active.maxHp - 2) {
          this.resolveBangDice(active.id);
          return true;
        }
        if (this.rollsUsed < 3) {
          let anyFree = false;
          const isSlab = active.character?.id === 'slab';
          for (const d of this.dice) {
            if (d.face === 'dynamite') continue;
            const keepBeer = d.face === 'beer' && (active.hp < active.maxHp || isSlab);
            d.kept = keepBeer || d.face === 'bull1' || d.face === 'bull2' || d.face === 'gatling';
            if (!d.kept) anyFree = true;
          }
          if (anyFree) {
            this.rollBangDice(active.id);
            return true;
          }
        }
        this.resolveBangDice(active.id);
        return true;
      }
      if (this.phase === 'dice_assign' && this.pendingDiceActions.length > 0) {
        const act = this.pendingDiceActions[0];
        const valid = this.getValidDiceTargets(active.seatIndex, act.type);
        let tSeat = valid[0];
        let doubleWithBeer = false;
        if (act.type === 'beer') {
          const sheriff = this.players.find((p) => p.alive && p.role === 'sheriff');
          if (active.hp < active.maxHp) tSeat = active.seatIndex;
          else if (active.role === 'deputy' && sheriff && sheriff.hp < sheriff.maxHp) tSeat = sheriff.seatIndex;
          else tSeat = active.seatIndex;
        } else {
          tSeat = this.pickAITarget(active, valid) ?? valid[0];
          const targetObj = this.players[tSeat];
          if (this.canSlabDoubleNow() && (active.hp >= active.maxHp - 1 || (targetObj && targetObj.hp <= 2))) {
            doubleWithBeer = true;
          }
        }
        this.assignBangDieTarget(active.id, tSeat, doubleWithBeer);
        return true;
      }
    }

    return false;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    const active = this.currentPlayer();
    const nextDiceAct = this.pendingDiceActions[0] || null;
    return {
      gameType: 'bang',
      roomId: this.roomId,
      isPublic: this.isPublic,
      mode: this.mode,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      deckCount: this.deck.length,
      arrowsPool: this.arrowsPool,
      dice: this.dice,
      rollsUsed: this.rollsUsed,
      pendingDiceAction: nextDiceAct,
      pendingDiceCount: this.pendingDiceActions.length,
      canSlabDouble: this.canSlabDoubleNow(),
      slabDoubleUsed: this.slabDoubleUsedThisTurn,
      validDiceTargets: nextDiceAct && active ? this.getValidDiceTargets(active.seatIndex, nextDiceAct.type) : [],
      myRole: viewer?.role ? getBangRoleForMode(viewer.role, this.mode) : null,
      myHand: viewer?.hand || [],
      players: this.players.map((p) => {
        const revealRole = Boolean(p.role) && (p.role === 'sheriff' || !p.alive || this.phase === 'finished' || p.id === viewerPlayerId);
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected,
          role: revealRole ? getBangRoleForMode(p.role, this.mode) : null,
          character: p.character || null,
          hp: p.hp || 0,
          maxHp: p.maxHp || 0,
          alive: p.alive !== false,
          handCount: p.hand?.length || 0,
          weapon: p.weapon || null,
          barrel: Boolean(p.barrel),
          mustang: Boolean(p.mustang),
          scope: Boolean(p.scope),
          arrows: p.arrows || 0,
          bartArrowShield: p.bartArrowShield !== false,
          distanceFromMe: this.phase !== 'lobby' && viewer && viewer.seatIndex !== p.seatIndex ? this.getDistance(viewer.seatIndex, p.seatIndex) : 0
        };
      }),
      log: this.log,
      chat: this.chat
    };
  }
}
