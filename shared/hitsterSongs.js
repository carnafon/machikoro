/**
 * Hitster — 8 Selectable Thematic Song Packs (1,052 Iconic Hits from 1937 to 2024)
 * including International Pop, Spanish/Latin, Rock & Metal, 80s & 90s, 2000s-2025,
 * Movie Soundtracks, Disney (Versión Original), and Disney (Castellano).
 * Streams authentic 30s audio previews via Apple iTunes / Deezer API with Web Audio synth fallback.
 */

import { INTERNATIONAL_SONGS } from './hitsterPacks/international.js';
import { SPANISH_SONGS } from './hitsterPacks/spanish.js';
import { ROCK_SONGS } from './hitsterPacks/rock.js';
import { RETRO8090_SONGS } from './hitsterPacks/retro8090.js';
import { MODERN2000_SONGS } from './hitsterPacks/modern2000.js';
import { SOUNDTRACKS_SONGS } from './hitsterPacks/soundtracks.js';
import { DISNEY_VO_SONGS } from './hitsterPacks/disneyVO.js';
import { DISNEY_ES_SONGS } from './hitsterPacks/disneyES.js';

export const HITSTER_TARGET_CARDS = 8;

export const HITSTER_PACKS = [
  { id: 'international', name: 'Éxitos Internacionales', icon: '🌍', desc: 'Grandes himnos pop, soul y rock&roll de todas las décadas (1955–2024).' },
  { id: 'spanish', name: 'Música en Español', icon: '🇪🇸', desc: 'Clásicos de España, la Movida, pop-rock y temazos latinos inolvidables.' },
  { id: 'rock', name: 'Rock & Metal', icon: '🎸', desc: 'Riffs legendarios del rock clásico, punk, grunge, indie y metal.' },
  { id: 'retro8090', name: '80s & 90s Nostalgia', icon: '📼', desc: 'Synth-pop, italo-disco, eurodance y boybands de los 80 y 90.' },
  { id: 'modern2000', name: '2000s–2025 Hits', icon: '⚡', desc: 'Los números 1 más bailados del siglo XXI.' },
  { id: 'soundtracks', name: 'Bandas Sonoras', icon: '🎬', desc: 'Temas épicos del cine y series: Star Wars, Titanic, Rocky, Piratas...' },
  { id: 'disney', name: 'Disney (Versión Original)', icon: '🏰', desc: 'Clásicos de Disney y Pixar en versión original (inglés) de 1937 a 2024.' },
  { id: 'disney_es', name: 'Disney (Castellano)', icon: '✨', desc: 'Las canciones míticas de Disney y Pixar cantadas en castellano / español.' }
];

// Default synth fallback patterns by genre/pack (used only if offline)
const FALLBACK_RIFFS = {
  international: { tempo: 120, wave: 'triangle', notes: [60, 64, 67, 72, 71, 67, 64, 67, 69, 67, 64, 60] },
  spanish: { tempo: 112, wave: 'triangle', notes: [64, 67, 69, 67, 64, 62, 60, 62, 64, 67, 64, 60] },
  rock: { tempo: 132, wave: 'sawtooth', notes: [52, 55, 57, 52, 55, 58, 57, 52, 55, 57, 55, 52] },
  retro8090: { tempo: 126, wave: 'square', notes: [62, 65, 69, 72, 69, 65, 62, 64, 65, 69, 67, 65] },
  modern2000: { tempo: 124, wave: 'square', notes: [59, 62, 66, 69, 66, 64, 62, 59, 62, 66, 64, 62] },
  soundtracks: { tempo: 100, wave: 'sine', notes: [60, 67, 65, 64, 62, 72, 67, 65, 64, 62, 72, 67] },
  disney: { tempo: 108, wave: 'sine', notes: [60, 64, 67, 69, 72, 71, 69, 67, 65, 64, 62, 60] },
  disney_es: { tempo: 108, wave: 'sine', notes: [60, 64, 67, 72, 71, 69, 67, 65, 64, 62, 64, 60] }
};

const PACK_BY_ID = new Map(HITSTER_PACKS.map((p) => [p.id, p]));

const RAW_SONGS = [
  ...INTERNATIONAL_SONGS,
  ...SPANISH_SONGS,
  ...ROCK_SONGS,
  ...RETRO8090_SONGS,
  ...MODERN2000_SONGS,
  ...SOUNDTRACKS_SONGS,
  ...DISNEY_VO_SONGS,
  ...DISNEY_ES_SONGS
];

export const HITSTER_SONGS = RAW_SONGS.map(([pack, year, title, artist, genre, searchQuery], idx) => {
  const riff = FALLBACK_RIFFS[pack] || FALLBACK_RIFFS.international;
  return {
    id: `h${String(idx + 1).padStart(4, '0')}`,
    pack,
    year,
    title,
    artist,
    genre,
    searchQuery: searchQuery || `${title} ${artist}`,
    clue: `${PACK_BY_ID.get(pack)?.icon || '🎵'} ${genre}`,
    tempo: riff.tempo,
    wave: riff.wave,
    notes: riff.notes
  };
});

export function getHitsterSongsForPacks(enabledPacks = []) {
  const set = new Set(enabledPacks || []);
  if (set.size === 0) return HITSTER_SONGS;
  const filtered = HITSTER_SONGS.filter((s) => set.has(s.pack));
  return filtered.length >= 12 ? filtered : HITSTER_SONGS;
}
