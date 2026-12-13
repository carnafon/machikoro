import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import { HITSTER_PACKS, HITSTER_TARGET_CARDS, getHitsterSongsForPacks } from '../shared/hitsterSongs.js';

const AI_NAMES = ['DJ Retro (IA)', 'ViniloBot (IA)', 'GrooveIA (IA)', 'DiscoBot (IA)', 'BeatIA (IA)'];

export class HitsterGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('hitster', roomId, isPublic, 8);
    this.enabledPacks = HITSTER_PACKS.map((p) => p.id);
    this.deck = [];
    this.currentSong = null;
    this.lastReveal = null; // { song, correct, playerName, placedSlot }
    this.revealUntil = 0;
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

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay jugadores sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(8, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(8, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Hitster necesita al menos 2 jugadores.' };

    this.deck = shuffle(getHitsterSongsForPacks(this.enabledPacks));

    this.players = [];
    humans.forEach((h, i) => {
      const startSong = this.deck.pop();
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        tokens: 2,
        timeline: startSong ? [startSong] : []
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      const startSong = this.deck.pop();
      this.players.push({
        id: `hit-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        tokens: 2,
        timeline: startSong ? [startSong] : []
      });
    }

    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.lastReveal = null;
    this.log = [];
    const totalPool = getHitsterSongsForPacks(this.enabledPacks).length;
    this.drawNextSong();
    this.pushLog(`🎵 ¡Comienza HITSTER (${totalPool} canciones en ${this.enabledPacks.length} paquetes)! Completa tu línea de ${HITSTER_TARGET_CARDS} éxitos.`, '#d946ef');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  drawNextSong() {
    if (this.deck.length === 0) {
      const sorted = [...this.players].sort((a, b) => b.timeline.length - a.timeline.length || b.tokens - a.tokens);
      this.finishGame(sorted[0].seatIndex, `🎵 ¡Fin del mazo musical! Gana ${sorted[0].name} con ${sorted[0].timeline.length} éxitos.`);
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
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening' || !this.currentSong) return { ok: false, error: 'Espera a la siguiente canción.' };

    const slot = Number(slotIndex);
    const tl = active.timeline;
    if (!Number.isInteger(slot) || slot < 0 || slot > tl.length) {
      return { ok: false, error: 'Posición en la línea temporal no válida.' };
    }

    const song = this.currentSong;
    const prevYear = slot > 0 ? tl[slot - 1].year : -Infinity;
    const nextYear = slot < tl.length ? tl[slot].year : Infinity;
    const correct = song.year >= prevYear && song.year <= nextYear;

    if (correct) {
      tl.splice(slot, 0, song);
      this.pushLog(`✅ ¡EXACTO! ${active.name} coloca "${song.title}" (${song.artist}, ${song.year}) en su timeline (${tl.length}/${HITSTER_TARGET_CARDS})!`, '#4ade80');
    } else {
      this.pushLog(`❌ ¡Falló! Era "${song.title}" (${song.artist}, ${song.year}). ${active.name} no se queda el disco.`, '#f87171');
    }

    this.lastReveal = { song, correct, playerName: active.name };
    this.emitEvent('hitster_result', { seat: active.seatIndex, correct, year: song.year, title: song.title, artist: song.artist });

    if (tl.length >= HITSTER_TARGET_CARDS) {
      this.finishGame(active.seatIndex, `🏆 ¡${active.name} completó una línea temporal musical de ${HITSTER_TARGET_CARDS} éxitos y es el REY HITSTER!`);
      this.lastActivity = Date.now();
      return { ok: true };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    this.turnNumber += 1;
    this.drawNextSong();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  spendTokenSkip(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening' || !this.currentSong) return { ok: false, error: 'No hay canción activa.' };
    if (active.tokens < 1) return { ok: false, error: 'No te quedan fichas Hitster.' };

    active.tokens -= 1;
    this.pushLog(`🪙 ${active.name} gasta 1 ficha Hitster para cambiar de canción!`, '#facc15');
    this.drawNextSong();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  spendTokenBuyCard(playerId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'listening') return { ok: false, error: 'No es tu turno.' };
    if (active.tokens < 3) return { ok: false, error: 'Necesitas 3 fichas Hitster para comprar un disco directo.' };

    active.tokens -= 3;
    const bonusSong = this.deck.pop();
    if (bonusSong) {
      active.timeline.push(bonusSong);
      active.timeline.sort((a, b) => a.year - b.year);
      this.pushLog(`🪙 ${active.name} canjea 3 fichas Hitster y añade "${bonusSong.title}" (${bonusSong.year}) directamente!`, '#facc15');
      if (active.timeline.length >= HITSTER_TARGET_CARDS) {
        this.finishGame(active.seatIndex, `🏆 ¡${active.name} completó ${HITSTER_TARGET_CARDS} discos y gana Hitster!`);
        return { ok: true };
      }
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  stepAI() {
    if (this.phase !== 'listening' || !this.currentSong) return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI) return false;

    // AI estimates the year with realistic human-like +-6 year uncertainty!
    const estimatedYear = this.currentSong.year + Math.round((Math.random() - 0.5) * 14);
    let bestSlot = 0;
    while (bestSlot < active.timeline.length && active.timeline[bestSlot].year < estimatedYear) {
      bestSlot++;
    }
    this.placeSong(active.id, bestSlot);
    return true;
  }

  getStateForPlayer(_viewerPlayerId) {
    return {
      gameType: 'hitster',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      targetCards: HITSTER_TARGET_CARDS,
      enabledPacks: this.enabledPacks,
      deckCount: this.deck.length,
      // Hide exact year until placed! Send musical notes + genre + clue + title/artist hint toggle!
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
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        tokens: p.tokens ?? 2,
        timeline: (p.timeline || []).map((s) => ({ id: s.id, year: s.year, title: s.title, artist: s.artist, genre: s.genre }))
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
