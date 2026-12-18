import { BaseTableGame, shuffle } from './BaseTableGame.js';
import { CODENAMES_BANK, CODENAMES_PICTURES } from '../shared/codenamesWords.js';

const AI_NAMES = ['Agente 007 (IA)', 'Mata Hari (IA)', 'Bond (IA)', 'Enigma (IA)', 'Sombra (IA)', 'Cipher (IA)', 'Vesper (IA)'];

export class CodenamesGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('codenames', roomId, isPublic, 8);
    // Selectable before starting: 'words' (5×5, 25 words) OR 'pictures' (5×4, 20 surreal illustrations)
    this.mode = 'words';
    this.board = []; // [{ index, word, label, artId, tags, team: 'red'|'blue'|'neutral'|'assassin', revealed }]
    this.activeTeam = 'red'; // 'red' | 'blue'
    // 'lobby' | 'clue' | 'guess' | 'finished'
    this.currentClue = null; // { word, count, guessesLeft, byName }
    this.redLeft = 9;
    this.blueLeft = 8;
  }

  setMode(requesterId, mode) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar entre Modo Palabras y Modo Imágenes antes de empezar.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede cambiar la modalidad de Código Secreto.' };
    }
    this.mode = mode === 'pictures' ? 'pictures' : 'words';
    this.pushLog(
      this.mode === 'pictures'
        ? '🖼️ Código Secreto configurado en MODO IMÁGENES (tablero 5×4 de 20 ilustraciones surrealistas).'
        : '📝 Código Secreto configurado en MODO PALABRAS (tablero 5×5 clásico de 25 palabras).',
      '#38bdf8'
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay agentes sentados.' };

    const targetCount = fillWithBots
      ? Math.max(4, Math.min(8, Math.max(humans.length, totalSeats || 4)))
      : Math.max(4, Math.min(8, humans.length));
    if (!fillWithBots && humans.length < 4) {
      return { ok: false, error: 'Código Secreto necesita al menos 4 jugadores (o pulsa completar con Bots IA).' };
    }

    this.players = [];
    // Assign alternating teams (Red / Blue). In Solo (1 human), put human as Red Operative + Bot Red Spymaster so human guesses fun clues immediately!
    const allSeats = [];
    humans.forEach((h, i) => {
      allSeats.push({ ...h, isAI: false, humanIdx: i });
    });
    let aiIdx = 0;
    while (allSeats.length < targetCount) {
      allSeats.push({
        id: `cod-ai-${allSeats.length}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        isAI: true,
        connected: true,
        disconnectedAt: null
      });
    }

    // Balance Red & Blue teams, ensuring each team has 1 Spymaster and >=1 Operative
    const redMembers = [];
    const blueMembers = [];
    allSeats.forEach((p, idx) => {
      const team = idx % 2 === 0 ? 'red' : 'blue';
      const entry = {
        ...p,
        seatIndex: idx,
        team,
        color: team === 'red' ? '#ef4444' : '#3b82f6',
        role: 'operative'
      };
      if (team === 'red') redMembers.push(entry);
      else blueMembers.push(entry);
      this.players.push(entry);
    });

    // If only 1 human is playing, make an AI the Red Spymaster so the human plays as Field Operative guessing clues!
    // If >=2 humans on a team, first human is Spymaster (and anyone can toggle Spymaster role during lobby/game if desired).
    const assignSpymaster = (members) => {
      if (members.length === 0) return;
      const aiMember = members.find((m) => m.isAI);
      if (humans.length === 1 && aiMember) {
        aiMember.role = 'spymaster';
      } else {
        members[0].role = 'spymaster';
      }
    };
    assignSpymaster(redMembers);
    assignSpymaster(blueMembers);

    // Build 5×5 Words board (9 red, 8 blue, 7 neutral, 1 assassin) OR 5×4 Pictures board (8 red, 7 blue, 4 neutral, 1 assassin)
    if (this.mode === 'pictures') {
      const pickedPics = shuffle(CODENAMES_PICTURES).slice(0, 20);
      const keyColors = shuffle([
        ...Array(8).fill('red'),
        ...Array(7).fill('blue'),
        ...Array(4).fill('neutral'),
        'assassin'
      ]);
      this.board = pickedPics.map((item, idx) => ({
        index: idx,
        word: `#${idx + 1}`,
        label: item.label,
        artId: item.id,
        tags: item.tags,
        team: keyColors[idx],
        revealed: false
      }));
      this.redLeft = 8;
      this.blueLeft = 7;
    } else {
      const pickedWords = shuffle(CODENAMES_BANK).slice(0, 25);
      const keyColors = shuffle([
        ...Array(9).fill('red'),
        ...Array(8).fill('blue'),
        ...Array(7).fill('neutral'),
        'assassin'
      ]);
      this.board = pickedWords.map((item, idx) => ({
        index: idx,
        word: item.word,
        label: item.word,
        artId: null,
        tags: item.tags,
        team: keyColors[idx],
        revealed: false
      }));
      this.redLeft = 9;
      this.blueLeft = 8;
    }

    this.activeTeam = 'red';
    this.currentClue = null;
    this.phase = 'clue';
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerSeats = null;
    this.winReason = '';
    this.log = [];
    this.pushLog(
      this.mode === 'pictures'
        ? '🖼️ ¡Comienza CÓDIGO SECRETO: IMÁGENES (5×4)! Equipo Rojo (8 agentes) vs Equipo Azul (7 agentes). ¡Evitad al Asesino ☠️!'
        : '🕵️ ¡Comienza CÓDIGO SECRETO: PALABRAS (5×5)! Equipo Rojo (9 agentes) vs Equipo Azul (8 agentes). ¡Evitad al Asesino ☠️!',
      '#ef4444'
    );
    this.lastActivity = Date.now();
    return { ok: true };
  }

  toggleRole(playerId) {
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p) return { ok: false, error: 'Jugador no encontrado.' };
    if (p.role === 'spymaster') {
      p.role = 'operative';
      const mate = this.players.find((m) => m.team === p.team && m.seatIndex !== p.seatIndex);
      if (mate) mate.role = 'spymaster';
    } else {
      for (const m of this.players) {
        if (m.team === p.team) m.role = 'operative';
      }
      p.role = 'spymaster';
    }
    this.pushLog(`🎭 ${p.name} ahora es ${p.role === 'spymaster' ? 'Jefe de Espías' : 'Agente de Campo'} (${p.team === 'red' ? 'Rojo' : 'Azul'}).`, p.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  giveClue(playerId, clueWord, count) {
    if (this.phase !== 'clue') return { ok: false, error: 'Ahora toca adivinar palabras, no dar pistas.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || p.team !== this.activeTeam || p.role !== 'spymaster') {
      return { ok: false, error: 'Solo el Jefe de Espías del equipo activo puede dar pista.' };
    }
    const clean = String(clueWord || '').trim().toUpperCase().split(/\s+/)[0].slice(0, 22);
    const num = Math.max(1, Math.min(9, Number(count) || 1));
    if (!clean) return { ok: false, error: 'Escribe una palabra pista válida.' };

    this.currentClue = { word: clean, count: num, guessesLeft: num + 1, byName: p.name };
    this.phase = 'guess';
    this.pushLog(`💬 Jefe ${this.activeTeam === 'red' ? '🔴 Rojo' : '🔵 Azul'} (${p.name}) da pista: "${clean} · ${num}"`, p.color);
    this.emitEvent('codenames_clue', { team: this.activeTeam, word: clean, count: num });
    this.lastActivity = Date.now();
    return { ok: true };
  }

  guessCard(playerId, cardIndex) {
    if (this.phase !== 'guess') return { ok: false, error: 'Esperando pista del Jefe de Espías.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || p.team !== this.activeTeam || p.role !== 'operative') {
      return { ok: false, error: 'Solo los Agentes de Campo del equipo activo pueden señalar palabras.' };
    }
    const card = this.board[Number(cardIndex)];
    if (!card || card.revealed) return { ok: false, error: 'Esa palabra ya fue revelada.' };

    card.revealed = true;
    const displayName = this.mode === 'pictures' ? `Imagen #${card.index + 1} (${card.label})` : `"${card.word}"`;
    this.emitEvent('codenames_reveal', { index: card.index, team: card.team, word: card.label || card.word });

    if (card.team === 'assassin') {
      const winnerTeam = this.activeTeam === 'red' ? 'blue' : 'red';
      const winners = this.players.filter((m) => m.team === winnerTeam).map((m) => m.seatIndex);
      this.finishGame(
        winners[0] ?? 0,
        `☠️ ¡${p.name} tocó al ASESINO (${displayName})! Victoria inmediata del Equipo ${winnerTeam === 'red' ? 'ROJO 🔴' : 'AZUL 🔵'}!`,
        winners
      );
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.redLeft = this.board.filter((c) => c.team === 'red' && !c.revealed).length;
    this.blueLeft = this.board.filter((c) => c.team === 'blue' && !c.revealed).length;

    const redTotal = this.mode === 'pictures' ? 8 : 9;
    const blueTotal = this.mode === 'pictures' ? 7 : 8;
    if (this.redLeft === 0) {
      const winners = this.players.filter((m) => m.team === 'red').map((m) => m.seatIndex);
      this.finishGame(winners[0] ?? 0, `🏆 ¡EL EQUIPO ROJO 🔴 ha contactado a sus ${redTotal} agentes y GANA Código Secreto!`, winners);
      return { ok: true };
    }
    if (this.blueLeft === 0) {
      const winners = this.players.filter((m) => m.team === 'blue').map((m) => m.seatIndex);
      this.finishGame(winners[0] ?? 0, `🏆 ¡EL EQUIPO AZUL 🔵 ha contactado a sus ${blueTotal} agentes y GANA Código Secreto!`, winners);
      return { ok: true };
    }

    if (card.team === this.activeTeam) {
      this.currentClue.guessesLeft -= 1;
      this.pushLog(`✅ ¡ACIERTO! ${displayName} es agente ${this.activeTeam === 'red' ? '🔴 Rojo' : '🔵 Azul'}!`, p.color);
      if (this.currentClue.guessesLeft <= 0) {
        this.switchTeam();
      }
    } else if (card.team === 'neutral') {
      this.pushLog(`🟡 ${displayName} era un Transeúnte inocente. Termina el turno.`, '#eab308');
      this.switchTeam();
    } else {
      this.pushLog(`😱 ¡UPS! ${displayName} era un agente del EQUIPO RIVAL. Termina el turno.`, '#f87171');
      this.switchTeam();
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  endGuessing(playerId) {
    if (this.phase !== 'guess') return { ok: false, error: 'No estás adivinando.' };
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || p.team !== this.activeTeam) return { ok: false, error: 'No es el turno de tu equipo.' };
    this.pushLog(`⏭️ Equipo ${this.activeTeam === 'red' ? 'Rojo' : 'Azul'} planta turno voluntariamente.`, '#94a3b8');
    this.switchTeam();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  switchTeam() {
    this.activeTeam = this.activeTeam === 'red' ? 'blue' : 'red';
    this.currentClue = null;
    this.phase = 'clue';
    this.turnNumber += 1;
  }

  stepAI() {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;

    if (this.phase === 'clue') {
      const spymaster = this.players.find((p) => p.team === this.activeTeam && p.role === 'spymaster');
      if (!spymaster || !spymaster.isAI) return false;

      // Smart Semantic AI Spymaster: pick tag covering maximum own unrevealed words while AVOIDING assassin & rival words!
      const own = this.board.filter((c) => !c.revealed && c.team === this.activeTeam);
      const assassin = this.board.find((c) => !c.revealed && c.team === 'assassin');
      const rival = this.board.filter((c) => !c.revealed && c.team !== this.activeTeam && c.team !== 'neutral' && c.team !== 'assassin');

      const tagScores = new Map();
      for (const c of own) {
        for (const t of c.tags) {
          if (this.board.some((b) => b.word === t)) continue; // legal clue can't equal a board word
          const hitsAssassin = assassin && assassin.tags.includes(t);
          if (hitsAssassin) continue;
          const ownCount = own.filter((x) => x.tags.includes(t)).length;
          const rivalCount = rival.filter((x) => x.tags.includes(t)).length;
          const score = ownCount * 10 - rivalCount * 6;
          if (!tagScores.has(t) || score > tagScores.get(t).score) {
            tagScores.set(t, { word: t, count: ownCount, score });
          }
        }
      }

      const best = Array.from(tagScores.values()).sort((a, b) => b.score - a.score)[0];
      if (best) {
        this.giveClue(spymaster.id, best.word, Math.min(3, best.count));
      } else {
        this.giveClue(spymaster.id, own[0]?.tags?.[0] || 'OPERACIÓN', 1);
      }
      return true;
    }

    if (this.phase === 'guess') {
      const teamOps = this.players.filter((p) => p.team === this.activeTeam && p.role === 'operative');
      // Only auto-guess if ALL operatives on active team are AI!
      if (teamOps.length === 0 || teamOps.some((o) => !o.isAI)) return false;

      const op = teamOps[0];
      const clueWord = this.currentClue?.word || '';
      const unrevealed = this.board.filter((c) => !c.revealed);
      // Match cards sharing the clue tag (with slight realism)
      const matched = unrevealed.filter((c) => c.tags.includes(clueWord));
      let pick = null;
      if (matched.length > 0 && Math.random() < 0.85) {
        pick = matched[Math.floor(Math.random() * matched.length)];
      } else if (this.currentClue.guessesLeft > 1) {
        // Stop early instead of blindly risking assassin!
        this.endGuessing(op.id);
        return true;
      } else {
        const safeFallback = unrevealed.filter((c) => c.team !== 'assassin');
        pick = safeFallback[Math.floor(Math.random() * safeFallback.length)] || unrevealed[0];
      }
      if (pick) this.guessCard(op.id, pick.index);
      return true;
    }

    return false;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    const seesKey = this.phase === 'finished' || viewer?.role === 'spymaster';
    return {
      gameType: 'codenames',
      roomId: this.roomId,
      isPublic: this.isPublic,
      mode: this.mode,
      gridCols: 5,
      gridRows: this.mode === 'pictures' ? 4 : 5,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winnerSeats: this.winnerSeats,
      winReason: this.winReason,
      activeTeam: this.activeTeam,
      redLeft: this.redLeft,
      blueLeft: this.blueLeft,
      currentClue: this.currentClue,
      myTeam: viewer?.team || 'red',
      myRole: viewer?.role || 'operative',
      board: this.board.map((c) => ({
        index: c.index,
        word: c.word,
        label: c.revealed || this.phase === 'finished' || this.mode === 'words' ? c.label : null,
        artId: c.artId || null,
        revealed: c.revealed,
        team: c.revealed || seesKey ? c.team : 'hidden'
      })),
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        team: p.team,
        role: p.role,
        isAI: p.isAI,
        connected: p.connected
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
