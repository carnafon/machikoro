import { BaseTableGame, DEFAULT_SEAT_COLORS, shuffle } from './BaseTableGame.js';
import {
  GUESTS_SUSPECTS,
  GUESTS_WEAPONS,
  GUESTS_MOTIVES,
  GUESTS_ROOMS,
  generateAwkwardGuestsCase
} from '../shared/guestsCards.js';

const AI_NAMES = ['Holmes (IA)', 'Poirot (IA)', 'Marple (IA)', 'Dupin (IA)', 'Colombo (IA)'];

export class AwkwardGuestsGame extends BaseTableGame {
  constructor(roomId, isPublic = true) {
    super('awkwardguests', roomId, isPublic, 6);
    this.solution = null;
    this.archiveDeck = [];
    this.revealedPublicClues = [];
  }

  startGame(requesterId, fillWithBots = true, totalSeats = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'finished') return { ok: false, error: 'La partida ya está en marcha.' };
    if (this.hostPlayerId && requesterId && requesterId !== this.hostPlayerId && this.phase === 'lobby') {
      return { ok: false, error: 'Solo el anfitrión puede iniciar.' };
    }
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length === 0) return { ok: false, error: 'No hay detectives sentados.' };

    const targetCount = fillWithBots
      ? Math.max(2, Math.min(6, Math.max(humans.length, totalSeats || 4)))
      : Math.max(2, Math.min(6, humans.length));
    if (targetCount < 2) return { ok: false, error: 'Se necesitan al menos 2 detectives.' };

    const generated = generateAwkwardGuestsCase();
    this.solution = generated.solution;
    const deck = shuffle(generated.clues);

    this.players = [];
    humans.forEach((h, i) => {
      this.players.push({
        ...h,
        seatIndex: i,
        isAI: false,
        eliminated: false,
        hand: [],
        seenClues: [],
        knownEliminated: { suspect: new Set(), weapon: new Set(), motive: new Set() }
      });
    });

    let aiIdx = 0;
    while (this.players.length < targetCount) {
      const seatIndex = this.players.length;
      this.players.push({
        id: `gue-ai-${seatIndex}-${Math.random().toString(36).slice(2, 6)}`,
        sessionToken: null,
        seatIndex,
        name: AI_NAMES[aiIdx++ % AI_NAMES.length],
        color: DEFAULT_SEAT_COLORS[seatIndex % DEFAULT_SEAT_COLORS.length],
        isAI: true,
        connected: true,
        disconnectedAt: null,
        eliminated: false,
        hand: [],
        seenClues: [],
        knownEliminated: { suspect: new Set(), weapon: new Set(), motive: new Set() }
      });
    }

    // Deal 5 clues to each detective
    for (const p of this.players) {
      for (let i = 0; i < 5 && deck.length > 0; i++) {
        this.grantClueTo(p, deck.pop());
      }
    }
    this.archiveDeck = deck;
    this.revealedPublicClues = [];

    this.phase = 'playing';
    this.turnIndex = 0;
    this.turnNumber = 1;
    this.winnerSeat = null;
    this.winReason = '';
    this.log = [];
    const crimeRoom = GUESTS_ROOMS.find((r) => r.id === this.solution.roomId);
    this.pushLog(`🔎 ¡Asesinato en la Mansión Walton (${crimeRoom?.name || 'Despacho'})! Deduce Asesino, Arma y Móvil.`, '#f43f5e');
    this.lastActivity = Date.now();
    return { ok: true };
  }

  grantClueTo(player, clue) {
    if (!clue) return;
    if (!player.hand.some((c) => c.uid === clue.uid)) player.hand.push(clue);
    this.recordKnowledge(player, clue);
  }

  recordKnowledge(player, clue) {
    if (!clue) return;
    if (!player.seenClues.some((c) => c.uid === clue.uid)) {
      player.seenClues.push(clue);
    }
    if (clue.eliminates) {
      player.knownEliminated[clue.eliminates.type]?.add(clue.eliminates.id);
    }
    if (clue.eliminates2) {
      player.knownEliminated[clue.eliminates2.type]?.add(clue.eliminates2.id);
    }
  }

  // Consult a rival detective or the Police Archive for clues on a topic ('suspect'|'weapon'|'motive')
  investigate(playerId, topic, targetSeat = -1) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };
    if (!['suspect', 'weapon', 'motive'].includes(topic)) return { ok: false, error: 'Tema no válido.' };

    const topicLabel = topic === 'suspect' ? 'Sospechosos' : topic === 'weapon' ? 'Armas' : 'Motivos';
    let gained = null;

    if (Number(targetSeat) >= 0 && Number(targetSeat) !== active.seatIndex) {
      const rival = this.players[Number(targetSeat)];
      if (rival) {
        // Mutual information exchange! Active shares 1 clue they hold, Rival shares 1 unseen clue on `topic`
        const rivalClue = rival.hand.find((c) => c.topic === topic && !active.seenClues.some((s) => s.uid === c.uid))
          || rival.hand.find((c) => !active.seenClues.some((s) => s.uid === c.uid));
        const myShare = active.hand.find((c) => !rival.seenClues.some((s) => s.uid === c.uid));

        if (rivalClue) {
          this.recordKnowledge(active, rivalClue);
          gained = rivalClue;
          if (myShare) this.recordKnowledge(rival, myShare);
          this.pushLog(`🤝 ${active.name} intercambió pistas de ${topicLabel} con ${rival.name} (+1 pista nueva).`, active.color);
        }
      }
    }

    if (!gained) {
      // Search Police Archive for an unseen clue on that topic
      const aIdx = this.archiveDeck.findIndex((c) => c.topic === topic);
      const clue = aIdx >= 0 ? this.archiveDeck.splice(aIdx, 1)[0] : this.archiveDeck.pop();
      if (clue) {
        this.grantClueTo(active, clue);
        this.pushLog(`📁 ${active.name} investigó ${topicLabel} en el Archivo Policial (+1 pista).`, active.color);
      } else {
        // Fallback: share a random unseen clue from any rival's hand
        for (const r of this.players) {
          if (r.seatIndex === active.seatIndex) continue;
          const c = r.hand.find((x) => !active.seenClues.some((s) => s.uid === x.uid));
          if (c) {
            this.recordKnowledge(active, c);
            this.pushLog(`🔎 ${active.name} descubrió una nueva pista sobre ${topicLabel}.`, active.color);
            break;
          }
        }
      }
    }

    this.emitEvent('guests_clue', { seat: active.seatIndex, topic });
    this.advanceTurn();
    this.lastActivity = Date.now();
    return { ok: true };
  }

  solveCrime(playerId, killerId, weaponId, motiveId) {
    const active = this.currentPlayer();
    if (!active || active.id !== playerId) return { ok: false, error: 'No es tu turno.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Partida terminada.' };

    const correct =
      killerId === this.solution.killerId &&
      weaponId === this.solution.weaponId &&
      motiveId === this.solution.motiveId;

    const kName = GUESTS_SUSPECTS.find((s) => s.id === this.solution.killerId)?.name;
    const wName = GUESTS_WEAPONS.find((w) => w.id === this.solution.weaponId)?.name;
    const mName = GUESTS_MOTIVES.find((m) => m.id === this.solution.motiveId)?.name;

    if (correct) {
      this.finishGame(
        active.seatIndex,
        `🏆 ¡CASO RESUELTO por ${active.name}! El asesino era ${kName} con ${wName} por "${mName}".`
      );
      this.lastActivity = Date.now();
      return { ok: true };
    }

    active.eliminated = true;
    this.pushLog(`❌ ${active.name} presentó una acusación ERRÓNEA y queda apartado del caso.`, '#ef4444');
    const remaining = this.players.filter((p) => !p.eliminated);
    if (remaining.length === 0) {
      this.finishGame(null, `💀 ¡El asesino escapó! Era ${kName} con ${wName} por "${mName}".`, []);
    } else if (remaining.length === 1) {
      this.finishGame(remaining[0].seatIndex, `🏆 ¡${remaining[0].name} queda como único detective en pie! (Solución: ${kName} · ${wName} · ${mName})`);
    } else {
      this.advanceTurn();
    }
    this.lastActivity = Date.now();
    return { ok: true };
  }

  advanceTurn() {
    const n = this.players.length;
    for (let s = 1; s <= n; s++) {
      const idx = (this.turnIndex + s) % n;
      if (!this.players[idx].eliminated) {
        this.turnIndex = idx;
        this.turnNumber += 1;
        return;
      }
    }
  }

  stepAI() {
    if (this.phase !== 'playing') return false;
    const active = this.currentPlayer();
    if (!active || !active.isAI || active.eliminated) return false;

    const remSuspects = GUESTS_SUSPECTS.filter((s) => !active.knownEliminated.suspect.has(s.id));
    const remWeapons = GUESTS_WEAPONS.filter((w) => !active.knownEliminated.weapon.has(w.id));
    const remMotives = GUESTS_MOTIVES.filter((m) => !active.knownEliminated.motive.has(m.id));

    // If AI has deduced the exact triple with 100% certainty -> SOLVE!
    if (remSuspects.length === 1 && remWeapons.length === 1 && remMotives.length === 1) {
      this.solveCrime(active.id, remSuspects[0].id, remWeapons[0].id, remMotives[0].id);
      return true;
    }

    // Otherwise investigate whichever category has the most remaining unknowns!
    const topics = [
      { topic: 'suspect', left: remSuspects.length },
      { topic: 'weapon', left: remWeapons.length },
      { topic: 'motive', left: remMotives.length }
    ].sort((a, b) => b.left - a.left);

    const rivals = this.players.filter((p) => p.seatIndex !== active.seatIndex);
    const chosenRival = rivals[Math.floor(Math.random() * rivals.length)];
    this.investigate(active.id, topics[0].topic, Math.random() < 0.65 && chosenRival ? chosenRival.seatIndex : -1);
    return true;
  }

  getStateForPlayer(viewerPlayerId) {
    const viewer = this.players.find((p) => p.id === viewerPlayerId);
    return {
      gameType: 'awkwardguests',
      roomId: this.roomId,
      isPublic: this.isPublic,
      phase: this.phase,
      hostPlayerId: this.hostPlayerId,
      turnIndex: this.turnIndex,
      turnNumber: this.turnNumber,
      winnerSeat: this.winnerSeat,
      winReason: this.winReason,
      archiveCount: this.archiveDeck.length,
      crimeRoomId: this.solution?.roomId || 'despacho',
      revealedSolution: this.phase === 'finished' ? this.solution : null,
      myClues: viewer?.seenClues || [],
      myEliminated: viewer?.knownEliminated
        ? {
            suspect: Array.from(viewer.knownEliminated.suspect),
            weapon: Array.from(viewer.knownEliminated.weapon),
            motive: Array.from(viewer.knownEliminated.motive)
          }
        : { suspect: [], weapon: [], motive: [] },
      players: this.players.map((p) => ({
        id: p.id,
        seatIndex: p.seatIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        connected: p.connected,
        eliminated: Boolean(p.eliminated),
        cluesCount: p.seenClues?.length || 0
      })),
      log: this.log,
      chat: this.chat
    };
  }
}
