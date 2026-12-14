import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { HITSTER_PACKS, HITSTER_TARGET_CARDS, getHitsterSongsForPacks } from '../shared/hitsterSongs.js';

const AI_NAMES = [
  'DJ Retro (IA)',
  'ViniloBot (IA)',
  'GrooveIA (IA)',
  'DiscoBot (IA)',
  'BeatIA (IA)',
  'SynthBot (IA)',
  'FunkIA (IA)',
  'PopBot (IA)',
  'RockIA (IA)'
];

export const DEFAULT_HITSTER_TEAMS = [
  { id: 'team-0', name: 'Equipo Rojo', icon: '🔴', color: '#ef4444' },
  { id: 'team-1', name: 'Equipo Azul', icon: '🔵', color: '#38bdf8' },
  { id: 'team-2', name: 'Equipo Verde', icon: '🟢', color: '#22c55e' },
  { id: 'team-3', name: 'Equipo Oro', icon: '🟡', color: '#eab308' },
  { id: 'team-4', name: 'Equipo Morado', icon: '🟣', color: '#a855f7' }
];

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, Math.floor(Number(n) || min)));
}

export class HitsterGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('hitster', roomId, isPublic, 10);
    this.enabledPacks = HITSTER_PACKS.map((p) => p.id);
    this.playMode = 'online'; // 'online' | 'local' (Pass-and-Play tablet)
    this.targetPlayers = 4; // 2..10
    this.maxPlayers = 10;
    this.teamMode = false;
    this.teamCount = 2; // 2..5
    this.teams = DEFAULT_HITSTER_TEAMS.map((t, idx) => ({ ...t, index: idx, tokens: 2, timeline: [] }));
    this.localPlayers = []; // [{ name, teamId }]
    this.winnerTeamId = null;

    this.deck = [];
    this.currentSong = null;
    this.lastReveal = null; // { song, correct, playerName, teamName?, teamColor? }
    this.revealUntil = 0;
  }

  getActiveTeamDefs() {
    const count = clamp(this.teamCount, 2, Math.min(5, Math.max(2, this.targetPlayers)));
    return this.teams.slice(0, count);
  }

  getTeamById(teamId) {
    return this.teams.find((t) => t.id === teamId) || this.teams[0];
  }

  pickBalancedTeamId() {
    const activeTeams = this.getActiveTeamDefs();
    const counts = new Map(activeTeams.map((t) => [t.id, 0]));
    for (const p of this.players) {
      if (p.teamId && counts.has(p.teamId)) {
        counts.set(p.teamId, counts.get(p.teamId) + 1);
      }
    }
    let best = activeTeams[0].id;
    let minC = Infinity;
    for (const [tid, c] of counts.entries()) {
      if (c < minC) {
        minC = c;
        best = tid;
      }
    }
    return best;
  }

  addHumanPlayer(playerId, name, color, sessionToken = null) {
    const res = super.addHumanPlayer(playerId, name, color, sessionToken);
    if (!res.ok) return res;
    const p = this.players.find((pl) => pl.id === playerId);
    if (p && !p.teamId) {
      p.teamId = this.pickBalancedTeamId();
    }
    if (this.players.length > this.targetPlayers) {
      this.targetPlayers = Math.min(10, this.players.length);
    }
    return res;
  }

  setPacks(requesterId, packs = []) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes elegir paquetes musicales antes de empezar la partida.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede cambiar los paquetes musicales.' };
    }
    const valid = new Set(HITSTER_PACKS.map((p) => p.id));
    const clean = Array.from(new Set((packs || []).filter((id) => valid.has(id))));
    if (clean.length === 0) {
      return { ok: false, error: 'Debes seleccionar al menos 1 paquete musical.' };
    }
    this.enabledPacks = clean;
    const labels = clean.map((id) => HITSTER_PACKS.find((p) => p.id === id)?.name).join(', ');
    this.pushLog(`🎵 Paquetes de Hitster seleccionados (${getHitsterSongsForPacks(clean).length} canciones): ${labels}.`, '#d946ef');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  setConfig(requesterId, cfg = {}) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar la configuración antes de empezar.' };
    }
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede cambiar la configuración de la sala.' };
    }

    if (cfg.playMode === 'local' || cfg.playMode === 'online') {
      this.playMode = cfg.playMode;
    }
    if (cfg.targetPlayers !== undefined) {
      const minP = this.playMode === 'online' ? Math.max(2, this.players.filter((p) => !p.isAI).length) : 2;
      this.targetPlayers = clamp(cfg.targetPlayers, minP, 10);
      this.maxPlayers = this.playMode === 'online' ? this.targetPlayers : 10;
    }
    if (typeof cfg.teamMode === 'boolean') {
      this.teamMode = cfg.teamMode;
    }
    if (cfg.teamCount !== undefined) {
      this.teamCount = clamp(cfg.teamCount, 2, Math.min(5, Math.max(2, this.targetPlayers)));
    } else if (this.teamCount > this.targetPlayers) {
      this.teamCount = Math.max(2, Math.min(5, this.targetPlayers));
    }

    if (Array.isArray(cfg.teams)) {
      for (let i = 0; i < this.teams.length; i++) {
        const incoming = cfg.teams[i];
        if (incoming && typeof incoming.name === 'string' && incoming.name.trim()) {
          this.teams[i].name = incoming.name.trim().slice(0, 20);
        }
      }
    }

    if (Array.isArray(cfg.localPlayers)) {
      const activeIds = new Set(this.getActiveTeamDefs().map((t) => t.id));
      this.localPlayers = cfg.localPlayers.slice(0, 10).map((lp, idx) => ({
        name: String(lp?.name || `Jugador ${idx + 1}`).trim().slice(0, 18) || `Jugador ${idx + 1}`,
        teamId: activeIds.has(lp?.teamId) ? lp.teamId : this.teams[idx % this.teamCount].id
      }));
    }

    if (Array.isArray(cfg.packs) && cfg.packs.length > 0) {
      const valid = new Set(HITSTER_PACKS.map((p) => p.id));
      const clean = Array.from(new Set(cfg.packs.filter((id) => valid.has(id))));
      if (clean.length > 0) this.enabledPacks = clean;
    }

    // Re-clamp existing seated players' teamIds to active teams
    const activeTeams = this.getActiveTeamDefs();
    const activeSet = new Set(activeTeams.map((t) => t.id));
    this.players.forEach((p, idx) => {
      if (!p.teamId || !activeSet.has(p.teamId)) {
        p.teamId = activeTeams[idx % activeTeams.length].id;
      }
    });

    this.lastActivity = Date.now();
    return { ok: true };
  }

  setPlayerTeam(requesterId, targetPlayerId, teamId) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') {
      return { ok: false, error: 'Solo puedes cambiar de equipo antes de empezar.' };
    }
    const targetId = targetPlayerId || requesterId;
    if (targetId !== requesterId && this.hostPlayerId && requesterId !== this.hostPlayerId) {
      return { ok: false, error: 'Solo puedes cambiar tu propio equipo (o el anfitrión puede mover a todos).' };
    }
    const activeTeams = this.getActiveTeamDefs();
    const team = activeTeams.find((t) => t.id === teamId);
    if (!team) return { ok: false, error: 'Equipo no válido.' };

    const p = this.players.find((pl) => pl.id === targetId);
    if (!p) return { ok: false, error: 'Jugador no encontrado.' };
    p.teamId = team.id;
    this.pushLog(`🤝 ${p.name} se une a ${team.icon} ${team.name}.`, team.color);
    this.lastActivity = Date.now();
    return { ok: true };
  }

  canActForActive(requesterId) {
    const active = this.currentPlayer();
    if (!active) return false;
    if (this.playMode === 'local') {
      return Boolean(requesterId && requesterId === this.hostPlayerId && !active.isAI);
    }
    if (active.id === requesterId) return true;
    if (this.teamMode && !active.isAI) {
      const reqPlayer = this.players.find((p) => p.id === requesterId && !p.isAI);
      if (reqPlayer && reqPlayer.teamId && reqPlayer.teamId === active.teamId) {
        return true;
      }
    }
    return false;
  }

  getActiveScoreHolder(player) {
    if (this.teamMode && player?.teamId) {
      return this.getTeamById(player.teamId);
    }
    return player;
  }

  startGame(requesterId, fillWithBots = true, totalSeats = null) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }

    const hostHuman = this.players.find((p) => p.id === this.hostPlayerId) || this.players.find((p) => !p.isAI);
    if (!hostHuman) return { ok: false, error: 'No hay jugadores sentados.' };

    const requestedSeats = clamp(totalSeats || this.targetPlayers || 4, 2, 10);
    this.deck = shuffle(getHitsterSongsForPacks(this.enabledPacks));

    let roster = [];

    if (this.playMode === 'local') {
      // Pass-and-Play Tablet Mode: 2..10 human seats on the SAME device, 0 bots!
      const count = requestedSeats;
      this.targetPlayers = count;
      const activeTeams = this.getActiveTeamDefs();
      for (let i = 0; i < count; i++) {
        const cfgP = this.localPlayers[i];
        const pName = cfgP?.name || (i === 0 ? hostHuman.name : `Jugador ${i + 1}`);
        const teamId = cfgP?.teamId && activeTeams.some((t) => t.id === cfgP.teamId)
          ? cfgP.teamId
          : activeTeams[i % activeTeams.length].id;
        roster.push({
          id: i === 0 ? hostHuman.id : `hit-local-${i}-${Math.random().toString(36).slice(2, 6)}`,
          sessionToken: i === 0 ? hostHuman.sessionToken : null,
          seatIndex: i,
          name: pName.trim().slice(0, 18) || `Jugador ${i + 1}`,
          color: DEFAULT_SEAT_COLORS[i % DEFAULT_SEAT_COLORS.length],
          isAI: false,
          isLocalSeat: true,
          connected: true,
          disconnectedAt: null,
          teamId,
          tokens: 2,
          timeline: []
        });
      }
      // Keep localPlayers synced for clean rematches
      this.localPlayers = roster.map((p) => ({ name: p.name, teamId: p.teamId }));
    } else {
      // Online Mode (2..10 players, optional AI bots up to targetPlayers)
      const humans = this.players.filter((p) => !p.isAI);
      const targetCount = fillWithBots
        ? Math.max(2, Math.min(10, Math.max(humans.length, requestedSeats)))
        : Math.max(2, Math.min(10, humans.length));
      if (targetCount < 2) return { ok: false, error: 'Hitster necesita al menos 2 jugadores.' };
      this.targetPlayers = targetCount;

      const activeTeams = this.getActiveTeamDefs();
      humans.forEach((h, i) => {
        const validTeam = activeTeams.some((t) => t.id === h.teamId) ? h.teamId : activeTeams[i % activeTeams.length].id;
        roster.push({
          ...h,
          seatIndex: i,
          isAI: false,
          isLocalSeat: false,
          teamId: validTeam,
          tokens: 2,
          timeline: []
        });
      });

      let aiIdx = 0;
      while (roster.length < targetCount) {
        const seatIndex = roster.length;
        // Assign bot to team with fewest members
        const counts = new Map(activeTeams.map((t) => [t.id, 0]));
        for (const r of roster) if (counts.has(r.teamId)) counts.set(r.teamId, counts.get(r.teamId) + 1);
        let bestTeamId = activeTeams[seatIndex % activeTeams.length].id;
        let minC = Infinity;
        for (const [tid, c] of counts.entries()) {
          if (c < minC) {
            minC = c;
            bestTeamId = tid;
          }
        }
        roster.push({
          id: `hit-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
          sessionToken: null,
          seatIndex,
          name: AI_NAMES[aiIdx++ % AI_NAMES.length],
          color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
          isAI: true,
          isLocalSeat: false,
          connected: true,
          disconnectedAt: null,
          teamId: bestTeamId,
          tokens: 2,
          timeline: []
        });
      }
    }

    // Team Mode Setup: ensure >=2 non-empty teams, interleave turn order fairly across teams, deal 1 starting card per team!
    if (this.teamMode) {
      const desiredTeams = this.getActiveTeamDefs();
      const nonEmptyIds = new Set(roster.map((p) => p.teamId).filter((id) => desiredTeams.some((t) => t.id === id)));
      if (nonEmptyIds.size < 2) {
        // Auto-distribute fairly across desiredTeams if everyone ended up in 1 team
        roster.forEach((p, i) => {
          p.teamId = desiredTeams[i % desiredTeams.length].id;
        });
      }

      // Build ordered active teams (only teams with >=1 member)
      const buckets = new Map();
      for (const t of desiredTeams) buckets.set(t.id, []);
      for (const p of roster) {
        if (!buckets.has(p.teamId)) p.teamId = desiredTeams[0].id;
        buckets.get(p.teamId).push(p);
      }
      const populatedTeamIds = desiredTeams.map((t) => t.id).filter((id) => buckets.get(id).length > 0);

      // Interleave players round-robin across teams so teams take turns fairly!
      const interleaved = [];
      let round = 0;
      let added = true;
      while (added) {
        added = false;
        for (const tid of populatedTeamIds) {
          const list = buckets.get(tid);
          if (round < list.length) {
            interleaved.push(list[round]);
            added = true;
          }
        }
        round++;
      }
      roster = interleaved;

      // Initialize team timelines & tokens
      for (const t of this.teams) {
        if (populatedTeamIds.includes(t.id)) {
          const startSong = this.deck.pop();
          t.tokens = 2;
          t.timeline = startSong ? [startSong] : [];
        } else {
          t.tokens = 0;
          t.timeline = [];
        }
      }

      // Sync colors & seatIndex on players
      roster.forEach((p, idx) => {
        p.seatIndex = idx;
        const team = this.getTeamById(p.teamId);
        p.color = team.color;
      });
    } else {
      // Individual mode: 1 starting card per player
      roster.forEach((p, idx) => {
        p.seatIndex = idx;
        const startSong = this.deck.pop();
        p.tokens = 2;
        p.timeline = startSong ? [startSong] : [];
      });
    }

    this.players = roster;
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winnerTeamId = null;
    this.winReason = '';
    this.lastReveal = null;
    this.log = [];

    const totalPool = getHitsterSongsForPacks(this.enabledPacks).length;
    const modeTag = this.playMode === 'local' ? '📱 Modo Local (Tablet)' : '🌐 Online';
    const teamTag = this.teamMode ? ` · 🤝 ${this.getPopulatedTeams().length} Equipos` : ` · ${this.players.length} Jugadores`;
    this.pushLog(`🎵 ¡Comienza HITSTER (${modeTag}${teamTag} · ${totalPool} canciones)! Completa la línea de ${HITSTER_TARGET_CARDS} éxitos.`, '#d946ef');

    if (this.playMode === 'local') {
      // Start with a clean tablet handoff screen for Player 1!
      this.currentSong = null;
      this.phase = 'handoff';
    } else {
      this.drawNextSong();
    }

    this.lastActivity = Date.now();
    return { ok: true };
  }

  getPopulatedTeams() {
    if (!this.teamMode) return [];
    const activeIds = new Set(this.players.map((p) => p.teamId));
    return this.teams.filter((t) => activeIds.has(t.id));
  }

  readyTurn(requesterId) {
    if (this.playMode !== 'local') return { ok: false, error: 'Solo aplica en modo local.' };
    if (this.phase !== 'handoff') return { ok: false, error: 'El turno ya está activo.' };
    if (this.hostPlayerId && requesterId !== this.hostPlayerId) {
      return { ok: false, error: 'Solo el dispositivo anfitrión puede confirmar el paso de tablet.' };
    }
    this.drawNextSong();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawNextSong() {
    if (this.deck.length === 0) {
      if (this.teamMode) {
        const teams = this.getPopulatedTeams().sort((a, b) => b.timeline.length - a.timeline.length || b.tokens - a.tokens);
        const bestTeam = teams[0];
        const firstMember = this.players.find((p) => p.teamId === bestTeam.id) || this.players[0];
        this.winnerTeamId = bestTeam.id;
        this.finishGame(firstMember.seatIndex, `🎵 ¡Fin del mazo musical! Gana ${bestTeam.icon} ${bestTeam.name} con ${bestTeam.timeline.length} éxitos.`);
      } else {
        const sorted = [...this.players].sort((a, b) => b.timeline.length - a.timeline.length || b.tokens - a.tokens);
        this.finishGame(sorted[0].seatIndex, `🎵 ¡Fin del mazo musical! Gana ${sorted[0].name} con ${sorted[0].timeline.length} éxitos.`);
      }
      return;
    }
    this.currentSong = this.deck.pop();
    this.phase = 'listening';
    this.emitEvent('hitster_song', {
      seat: this.turnIndex,
      songId: this.currentSong.id,
      tempo: this.currentSong.tempo,
      wave: this.currentSong.wave,
      notes: this.currentSong.notes
    });
  }

  placeSong(playerId, slotIndex) {
    const active = this.currentPlayer();
    if (!active || !this.canActForActive(playerId)) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening' || !this.currentSong) return { ok: false, error: 'Espera a la siguiente canción.' };

    const holder = this.getActiveScoreHolder(active);
    const slot = Number(slotIndex);
    const tl = holder.timeline;
    if (!Number.isInteger(slot) || slot < 0 || slot > tl.length) {
      return { ok: false, error: 'Posición en la línea temporal no válida.' };
    }

    const song = this.currentSong;
    const prevYear = slot > 0 ? tl[slot - 1].year : -Infinity;
    const nextYear = slot < tl.length ? tl[slot].year : Infinity;
    const correct = song.year >= prevYear && song.year <= nextYear;

    const actorLabel = this.teamMode ? `${active.name} (${holder.icon} ${holder.name})` : active.name;

    if (correct) {
      tl.splice(slot, 0, song);
      this.pushLog(`✅ ¡EXACTO! ${actorLabel} coloca "${song.title}" (${song.artist}, ${song.year}) en su timeline (${tl.length}/${HITSTER_TARGET_CARDS})!`, '#4ade80');
    } else {
      this.pushLog(`❌ ¡Falló! Era "${song.title}" (${song.artist}, ${song.year}). ${actorLabel} no se queda el disco.`, '#f87171');
    }

    this.lastReveal = {
      song,
      correct,
      playerName: active.name,
      teamName: this.teamMode ? `${holder.icon} ${holder.name}` : null,
      teamColor: this.teamMode ? holder.color : active.color
    };
    this.emitEvent('hitster_result', { seat: active.seatIndex, correct, year: song.year, title: song.title, artist: song.artist });

    if (tl.length >= HITSTER_TARGET_CARDS) {
      if (this.teamMode) {
        this.winnerTeamId = holder.id;
        const memberNames = this.players.filter((p) => p.teamId === holder.id).map((p) => p.name).join(', ');
        this.finishGame(active.seatIndex, `🏆 ¡${holder.icon} ${holder.name} (${memberNames}) completó ${HITSTER_TARGET_CARDS} éxitos y gana HITSTER!`);
      } else {
        this.finishGame(active.seatIndex, `🏆 ¡${active.name} completó una línea temporal musical de ${HITSTER_TARGET_CARDS} éxitos y es el REY HITSTER!`);
      }
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;

    if (this.playMode === 'local') {
      this.currentSong = null;
      this.phase = 'handoff';
    } else {
      this.drawNextSong();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  spendTokenSkip(playerId) {
    const active = this.currentPlayer();
    if (!active || !this.canActForActive(playerId)) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening' || !this.currentSong) return { ok: false, error: 'No hay canción activa.' };
    const holder = this.getActiveScoreHolder(active);
    if (holder.tokens < 1) return { ok: false, error: 'No quedan fichas Hitster.' };

    holder.tokens -= 1;
    const actorLabel = this.teamMode ? `${active.name} (${holder.icon} ${holder.name})` : active.name;
    this.pushLog(`🪙 ${actorLabel} gasta 1 ficha Hitster para cambiar de canción!`, '#facc15');
    this.drawNextSong();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  spendTokenBuyCard(playerId) {
    const active = this.currentPlayer();
    if (!active || !this.canActForActive(playerId)) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening') return { ok: false, error: 'No es tu turno.' };
    const holder = this.getActiveScoreHolder(active);
    if (holder.tokens < 3) return { ok: false, error: 'Se necesitan 3 fichas Hitster para comprar un disco directo.' };

    holder.tokens -= 3;
    const bonusSong = this.deck.pop();
    if (bonusSong) {
      holder.timeline.push(bonusSong);
      holder.timeline.sort((a, b) => a.year - b.year);
      const actorLabel = this.teamMode ? `${active.name} (${holder.icon} ${holder.name})` : active.name;
      this.pushLog(`🪙 ${actorLabel} canjea 3 fichas Hitster y añade "${bonusSong.title}" (${bonusSong.year}) directamente!`, '#facc15');
      if (holder.timeline.length >= HITSTER_TARGET_CARDS) {
        if (this.teamMode) {
          this.winnerTeamId = holder.id;
          this.finishGame(active.seatIndex, `🏆 ¡${holder.icon} ${holder.name} completó ${HITSTER_TARGET_CARDS} discos y gana Hitster!`);
        } else {
          this.finishGame(active.seatIndex, `🏆 ¡${active.name} completó ${HITSTER_TARGET_CARDS} discos y gana Hitster!`);
        }
        return { ok: true };
      }
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  stepAI() {
    if (this.playMode === 'local') return false;
    if (this.phase !== 'listening' || !this.currentSong) return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    const holder = this.getActiveScoreHolder(active);
    const estimatedYear = this.currentSong.year + Math.round((Math.random() - 0.5) * 14);
    let bestSlot = 0;
    while (bestSlot < holder.timeline.length && holder.timeline[bestSlot].year < estimatedYear) {
      bestSlot++;
    }
    this.placeSong(active.id, bestSlot);
    return true;
  }

  getStateForPlayer(_viewerPlayerId) {
    const activeTeams = this.phase === 'lobby' ? this.getActiveTeamDefs() : this.getPopulatedTeams();
    return {
      gameType: 'hitster',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winnerTeamId: this.winnerTeamId,
      winReason: this.winReason,
      targetCards: HITSTER_TARGET_CARDS,
      enabledPacks: this.enabledPacks,
      playMode: this.playMode,
      targetPlayers: this.targetPlayers,
      maxPlayers: this.maxPlayers,
      teamMode: this.teamMode,
      teamCount: this.teamCount,
      localPlayers: this.localPlayers,
      teams: activeTeams.map((t) => ({
        id: t.id,
        name: t.name,
        icon: t.icon,
        color: t.color,
        tokens: t.tokens ?? 2,
        members: this.players.filter((p) => p.teamId === t.id).map((p) => ({ id: p.id, seatIndex: p.seatIndex, name: p.name, isAI: p.isAI })),
        timeline: (t.timeline || []).map((s) => ({ id: s.id, year: s.year, title: s.title, artist: s.artist, genre: s.genre }))
      })),
      deckCount: this.deck.length,
      currentSong: this.currentSong
        ? {
            id: this.currentSong.id,
            pack: this.currentSong.pack,
            title: this.currentSong.title,
            artist: this.currentSong.artist,
            genre: this.currentSong.genre,
            clue: this.currentSong.clue,
            tempo: this.currentSong.tempo,
            wave: this.currentSong.wave,
            notes: this.currentSong.notes
          }
        : null,
      lastReveal: this.lastReveal,
      players: this.players.map((p) => {
        const holder = this.teamMode && this.phase !== 'lobby' ? this.getTeamById(p.teamId) : p;
        return {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          isLocalSeat: Boolean(p.isLocalSeat),
          connected: p.connected,
          teamId: p.teamId || this.teams[0].id,
          tokens: holder.tokens ?? 2,
          timeline: (holder.timeline || []).map((s) => ({ id: s.id, year: s.year, title: s.title, artist: s.artist, genre: s.genre }))
        };
      }),
      log: this.log,
      chat: this.chat
    };
  }
}
