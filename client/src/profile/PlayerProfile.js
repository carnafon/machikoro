// Local Player Profile, Match History (last 25), Achievements (16), and Short-Code Backup/Restore
// Zero-account, zero-dependency, stored in localStorage with compact TAGP1- export codes.

const STORAGE_KEY = 'tag_player_profile_v1';
const MAX_HISTORY = 25;

export const PROFILE_AVATARS = ['🎲', '🦊', '🐉', '👑', '🦁', '🚀', '🧙', '🐙', '🐼', '⚡', '🏴‍☠️', '🐱'];

const CLASSIC_IDS = new Set(['parchis', 'oca', 'domino', 'mus', 'continental']);

export const ACHIEVEMENTS = [
  { id: 'first_win', icon: '🏆', name: 'Primera Victoria', desc: 'Gana tu primera partida en Tabletop Ander Games.' },
  { id: 'games_5', icon: '🎲', name: 'Habitual del Club', desc: 'Completa 5 partidas en cualquier juego.' },
  { id: 'games_20', icon: '🃏', name: 'Veterano de Mesa', desc: 'Completa 20 partidas en la plataforma.' },
  { id: 'streak_3', icon: '🔥', name: 'En Racha (×3)', desc: 'Encadena 3 victorias consecutivas.' },
  { id: 'explorer_5', icon: '🧭', name: 'Explorador', desc: 'Juega al menos 5 juegos diferentes del catálogo.' },
  { id: 'explorer_10', icon: '🌍', name: 'Coleccionista', desc: 'Juega al menos 10 juegos diferentes del catálogo.' },
  { id: 'strategist', icon: '🧠', name: 'Mente Estratégica', desc: 'Gana una partida con la IA en dificultad Estratégica.' },
  { id: 'big_table', icon: '👥', name: 'Mesa Grande', desc: 'Gana una partida de 5 o más jugadores.' },
  { id: 'bilbao_mayor', icon: '🌉', name: 'Alcalde de Bilbao', desc: 'Gana una partida de Machi Bilbao.' },
  { id: 'king_of_tokyo', icon: '🦖', name: 'Rey de Tokio', desc: 'Gana una partida de King of Tokyo.' },
  { id: 'citadels_architect', icon: '🏰', name: 'Maestro de Ciudadelas', desc: 'Gana una partida de Ciudadelas.' },
  { id: 'catan_lord', icon: '🏝️', name: 'Señor de Catán', desc: 'Gana una partida de Catán.' },
  { id: 'virus_doctor', icon: '🧬', name: 'Inmunidad Total', desc: 'Gana una partida de Virus!.' },
  { id: 'splendor_jeweler', icon: '💎', name: 'Joyero del Renacimiento', desc: 'Gana una partida de Splendor.' },
  { id: 'impostor_master', icon: '🎭', name: 'Maestro del Engaño', desc: 'Gana en El Impostor o Código Secreto.' },
  { id: 'classic_champ', icon: '🏛️', name: 'Rey de los Clásicos', desc: 'Gana en Parchís, La Oca, Dominó, Mus o Continental.' }
];

const ACH_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

function defaultProfile() {
  return {
    v: 1,
    avatar: '🎲',
    totalGames: 0,
    totalWins: 0,
    currentStreak: 0,
    bestStreak: 0,
    gamesById: {},
    history: [],
    achievements: {}
  };
}

function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const gamesById = {};
  if (raw.gamesById && typeof raw.gamesById === 'object') {
    for (const [gid, rec] of Object.entries(raw.gamesById)) {
      if (!rec || typeof rec !== 'object') continue;
      gamesById[String(gid).slice(0, 32)] = {
        played: Math.max(0, Number(rec.played) || 0),
        wins: Math.max(0, Number(rec.wins) || 0)
      };
    }
  }
  const achievements = {};
  if (raw.achievements && typeof raw.achievements === 'object') {
    for (const [aid, ts] of Object.entries(raw.achievements)) {
      if (ACH_BY_ID.has(aid)) achievements[aid] = Number(ts) || Date.now();
    }
  }
  const history = Array.isArray(raw.history)
    ? raw.history
        .filter((h) => h && typeof h === 'object' && h.gameId)
        .slice(0, MAX_HISTORY)
        .map((h) => ({
          id: String(h.id || `${h.ts || Date.now()}`),
          ts: Number(h.ts) || Date.now(),
          gameId: String(h.gameId).slice(0, 32),
          gameName: String(h.gameName || h.gameId).slice(0, 40),
          won: Boolean(h.won),
          place: Math.max(1, Number(h.place) || 1),
          playersCount: Math.max(2, Number(h.playersCount) || 2),
          aiDifficulty: ['easy', 'normal', 'hard'].includes(h.aiDifficulty) ? h.aiDifficulty : 'normal',
          summary: String(h.summary || '').slice(0, 90),
          rivals: Array.isArray(h.rivals) ? h.rivals.slice(0, 6).map((r) => String(r).slice(0, 18)) : []
        }))
    : [];

  return {
    v: 1,
    avatar: PROFILE_AVATARS.includes(raw.avatar) ? raw.avatar : '🎲',
    totalGames: Math.max(0, Number(raw.totalGames) || 0),
    totalWins: Math.max(0, Number(raw.totalWins) || 0),
    currentStreak: Math.max(0, Number(raw.currentStreak) || 0),
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    gamesById,
    history,
    achievements
  };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProfile();
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile) {
  const clean = normalizeProfile(profile);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private mode
  }
  return clean;
}

export function setProfileAvatar(avatar) {
  const p = loadProfile();
  if (PROFILE_AVATARS.includes(avatar)) {
    p.avatar = avatar;
    return saveProfile(p);
  }
  return p;
}

export function resetProfile() {
  return saveProfile(defaultProfile());
}

export function didLocalPlayerWin(g, myPlayerId, mySeatIndex) {
  if (!g || g.phase !== 'finished') return false;
  const me = (g.players || []).find((p) => p.id === myPlayerId || p.seatIndex === mySeatIndex);
  if (!me) return false;
  const mySeat = me.seatIndex;

  if (Array.isArray(g.winnerSeats) && g.winnerSeats.length > 0) {
    return g.winnerSeats.includes(mySeat);
  }
  if (g.gameType === 'forbiddenisland') {
    return Boolean(g.coopWon);
  }
  if (g.gameType === 'hitster' && g.teamMode && g.winnerTeamId) {
    return me.teamId === g.winnerTeamId;
  }
  if (g.gameType === 'mus') {
    const winPair = typeof g.winnerSeat === 'number' ? g.winnerSeat : g.pairScores?.[0] >= g.pairScores?.[1] ? 0 : 1;
    return me.pair === winPair;
  }
  if (g.gameType === 'codenames') {
    const reason = String(g.winReason || '').toLowerCase();
    const winTeam = reason.includes('azul') ? 'blue' : reason.includes('rojo') ? 'red' : null;
    if (winTeam) return me.team === winTeam;
  }
  if (typeof g.winnerSeat === 'number' && g.winnerSeat >= 0) {
    return g.winnerSeat === mySeat;
  }
  return false;
}

export function recordMatchOutcome({
  gameId,
  gameName,
  won = false,
  place = 1,
  playersCount = 2,
  aiDifficulty = 'normal',
  summary = '',
  rivals = []
}) {
  const p = loadProfile();
  const now = Date.now();

  p.totalGames += 1;
  if (won) {
    p.totalWins += 1;
    p.currentStreak += 1;
    if (p.currentStreak > p.bestStreak) p.bestStreak = p.currentStreak;
  } else {
    p.currentStreak = 0;
  }

  if (!p.gamesById[gameId]) p.gamesById[gameId] = { played: 0, wins: 0 };
  p.gamesById[gameId].played += 1;
  if (won) p.gamesById[gameId].wins += 1;

  p.history.unshift({
    id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
    ts: now,
    gameId,
    gameName: gameName || gameId,
    won: Boolean(won),
    place: Math.max(1, Number(place) || 1),
    playersCount: Math.max(2, Number(playersCount) || 2),
    aiDifficulty,
    summary: String(summary || '').slice(0, 90),
    rivals: rivals.slice(0, 6)
  });
  if (p.history.length > MAX_HISTORY) p.history.length = MAX_HISTORY;

  // Evaluate newly unlocked achievements!
  const newlyUnlocked = [];
  const tryUnlock = (id, cond) => {
    if (cond && !p.achievements[id] && ACH_BY_ID.has(id)) {
      p.achievements[id] = now;
      newlyUnlocked.push(ACH_BY_ID.get(id));
    }
  };

  const distinctGames = Object.keys(p.gamesById).filter((k) => (p.gamesById[k]?.played || 0) > 0).length;

  tryUnlock('first_win', p.totalWins >= 1);
  tryUnlock('games_5', p.totalGames >= 5);
  tryUnlock('games_20', p.totalGames >= 20);
  tryUnlock('streak_3', p.bestStreak >= 3);
  tryUnlock('explorer_5', distinctGames >= 5);
  tryUnlock('explorer_10', distinctGames >= 10);
  tryUnlock('strategist', won && aiDifficulty === 'hard');
  tryUnlock('big_table', won && playersCount >= 5);
  tryUnlock('bilbao_mayor', won && gameId === 'machikoro2');
  tryUnlock('king_of_tokyo', won && gameId === 'kingoftokyo');
  tryUnlock('citadels_architect', won && gameId === 'citadels');
  tryUnlock('catan_lord', won && gameId === 'catan');
  tryUnlock('virus_doctor', won && gameId === 'virus');
  tryUnlock('splendor_jeweler', won && gameId === 'splendor');
  tryUnlock('impostor_master', won && (gameId === 'impostor' || gameId === 'codenames'));
  tryUnlock('classic_champ', won && CLASSIC_IDS.has(gameId));

  const saved = saveProfile(p);
  return { profile: saved, newlyUnlocked };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const std = b64.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(std);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportProfileCode() {
  const p = loadProfile();
  const compact = {
    v: 1,
    a: p.avatar,
    g: p.totalGames,
    w: p.totalWins,
    s: p.currentStreak,
    b: p.bestStreak,
    m: p.gamesById,
    u: Object.keys(p.achievements),
    h: p.history.slice(0, 15).map((x) => [x.ts, x.gameId, x.won ? 1 : 0, x.place, x.playersCount, x.aiDifficulty, x.summary])
  };
  return `TAGP1-${toBase64Url(JSON.stringify(compact))}`;
}

export function importProfileCode(rawCode, gamesRegistry = {}) {
  const trimmed = String(rawCode || '').trim();
  if (!trimmed.startsWith('TAGP1-')) {
    return { ok: false, error: 'Código inválido: debe empezar por TAGP1-.' };
  }
  try {
    const parsed = JSON.parse(fromBase64Url(trimmed.slice(6)));
    if (!parsed || parsed.v !== 1) return { ok: false, error: 'Versión de código no compatible.' };
    const achievements = {};
    for (const id of Array.isArray(parsed.u) ? parsed.u : []) {
      if (ACH_BY_ID.has(id)) achievements[id] = Date.now();
    }
    const history = Array.isArray(parsed.h)
      ? parsed.h.map((row, idx) => ({
          id: `imp-${idx}-${row[0] || Date.now()}`,
          ts: Number(row[0]) || Date.now(),
          gameId: String(row[1] || 'machikoro2'),
          gameName: gamesRegistry[row[1]]?.name || String(row[1] || 'Juego'),
          won: Boolean(row[2]),
          place: Number(row[3]) || 1,
          playersCount: Number(row[4]) || 2,
          aiDifficulty: row[5] || 'normal',
          summary: String(row[6] || ''),
          rivals: []
        }))
      : [];
    const saved = saveProfile({
      v: 1,
      avatar: parsed.a || '🎲',
      totalGames: Number(parsed.g) || 0,
      totalWins: Number(parsed.w) || 0,
      currentStreak: Number(parsed.s) || 0,
      bestStreak: Number(parsed.b) || 0,
      gamesById: parsed.m || {},
      achievements,
      history
    });
    return { ok: true, profile: saved };
  } catch {
    return { ok: false, error: 'No se pudo leer el código de perfil. Revisa que esté completo.' };
  }
}
