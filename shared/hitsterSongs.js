/**
 * Hitster — 16 Selectable Thematic Song Packs (~1,491 Iconic Hits from 1937 to 2024)
 * Win Target: 10 songs in your chronological timeline!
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
import { POWER_METAL_SONGS } from './hitsterPacks/powerMetal.js';
import { SYMPHONIC_METAL_SONGS } from './hitsterPacks/symphonicMetal.js';
import { SKA_SONGS } from './hitsterPacks/ska.js';
import { REGGAE_SONGS } from './hitsterPacks/reggae.js';
import { HIPHOP_SONGS } from './hitsterPacks/hiphop.js';
import { ELECTRONIC_SONGS } from './hitsterPacks/electronic.js';
import { PUNK_INDIE_SONGS } from './hitsterPacks/punkIndie.js';
import { ANIME_GAMING_SONGS } from './hitsterPacks/animeGaming.js';
import { ROMANIAN_SONGS } from './hitsterPacks/romanian.js';

export const HITSTER_TARGET_CARDS = 10;

export const HITSTER_PACKS = [
  { id: 'international', name: 'Éxitos Internacionales', icon: '🌍', desc: 'Grandes himnos pop, soul y rock&roll de todas las décadas (1955–2024).' },
  { id: 'spanish', name: 'Música en Español', icon: '🇪🇸', desc: 'Clásicos de España, la Movida, pop-rock y temazos latinos inolvidables.' },
  { id: 'romanian', name: 'Música Rumana', icon: '🇷🇴', desc: 'O-Zone, Inna, Alexandra Stan, Edward Maya, Carla’s Dreams, Smiley, Phoenix, Cargo, Delia...' },
  { id: 'rock', name: 'Rock & Metal', icon: '🎸', desc: 'Riffs legendarios del rock clásico, grunge, hard rock y heavy metal.' },
  { id: 'power_metal', name: 'Power Metal', icon: '⚔️', desc: 'Helloween, Blind Guardian, Sabaton, DragonForce, Powerwolf, Tierra Santa, WarCry...' },
  { id: 'symphonic_metal', name: 'Metal Sinfónico', icon: '🎻', desc: 'Nightwish, Epica, Within Temptation, Therion, Apocalyptica, Tarja, Amaranthe...' },
  { id: 'ska', name: 'Ska & Ska-Punk', icon: '🏁', desc: 'Ska-P, Madness, The Specials, La Pegatina, Kortatu, Sublime, Streetlight Manifesto...' },
  { id: 'reggae', name: 'Reggae & Dub', icon: '🇯🇲', desc: 'Bob Marley, UB40, Peter Tosh, Damian Marley, Sean Paul, Morodo, Cultura Profética...' },
  { id: 'punk_indie', name: 'Punk & Indie', icon: '🔥', desc: 'Green Day, blink-182, Sum 41, La Polla, Extremoduro, Arctic Monkeys, Vetusta Morla...' },
  { id: 'hiphop', name: 'Hip Hop & Rap', icon: '🎤', desc: '2Pac, Biggie, Dr. Dre, Eminem, Kendrick Lamar, Violadores del Verso, Kase.O, Canserbero...' },
  { id: 'electronic', name: 'Electrónica & Techno', icon: '🎧', desc: 'Daft Punk, Prodigy, Tiësto, Skrillex, Deadmau5, Eric Prydz, Fred again.., Peggy Gou...' },
  { id: 'retro8090', name: '80s & 90s Nostalgia', icon: '📼', desc: 'Synth-pop, italo-disco, eurodance y boybands de los 80 y 90.' },
  { id: 'modern2000', name: '2000s–2025 Hits', icon: '⚡', desc: 'Los números 1 más bailados del siglo XXI.' },
  { id: 'soundtracks', name: 'Bandas Sonoras', icon: '🎬', desc: 'Temas épicos del cine y series: Star Wars, Titanic, Rocky, Piratas...' },
  { id: 'anime_gaming', name: 'Anime & Videojuegos', icon: '🎌', desc: 'Dragon Ball, Evangelion, Naruto, Attack on Titan, Mario, Zelda, Skyrim, Undertale...' },
  { id: 'disney', name: 'Disney (Versión Original)', icon: '🏰', desc: 'Clásicos de Disney y Pixar en versión original (inglés) de 1937 a 2024.' },
  { id: 'disney_es', name: 'Disney (Castellano)', icon: '✨', desc: 'Las canciones míticas de Disney y Pixar cantadas en castellano / español.' }
];

// Default synth fallback patterns by genre/pack (used only if offline)
const FALLBACK_RIFFS = {
  international: { tempo: 120, wave: 'triangle', notes: [60, 64, 67, 72, 71, 67, 64, 67, 69, 67, 64, 60] },
  spanish: { tempo: 112, wave: 'triangle', notes: [64, 67, 69, 67, 64, 62, 60, 62, 64, 67, 64, 60] },
  romanian: { tempo: 128, wave: 'triangle', notes: [64, 67, 69, 71, 69, 67, 64, 67, 66, 64, 62, 64] },
  rock: { tempo: 132, wave: 'sawtooth', notes: [52, 55, 57, 52, 55, 58, 57, 52, 55, 57, 55, 52] },
  power_metal: { tempo: 164, wave: 'sawtooth', notes: [57, 60, 64, 69, 67, 64, 60, 64, 65, 64, 60, 57] },
  symphonic_metal: { tempo: 128, wave: 'sawtooth', notes: [57, 60, 64, 65, 64, 60, 59, 64, 69, 67, 64, 57] },
  ska: { tempo: 148, wave: 'square', notes: [60, 64, 67, 64, 65, 69, 67, 64, 62, 65, 67, 60] },
  reggae: { tempo: 84, wave: 'triangle', notes: [55, 59, 62, 59, 60, 64, 62, 59, 55, 59, 62, 55] },
  punk_indie: { tempo: 158, wave: 'sawtooth', notes: [55, 55, 60, 60, 62, 62, 60, 59, 55, 57, 59, 55] },
  hiphop: { tempo: 94, wave: 'square', notes: [48, 51, 55, 53, 51, 48, 46, 48, 51, 55, 53, 48] },
  electronic: { tempo: 130, wave: 'sawtooth', notes: [57, 57, 60, 64, 67, 64, 60, 57, 62, 65, 69, 64] },
  retro8090: { tempo: 126, wave: 'square', notes: [62, 65, 69, 72, 69, 65, 62, 64, 65, 69, 67, 65] },
  modern2000: { tempo: 124, wave: 'square', notes: [59, 62, 66, 69, 66, 64, 62, 59, 62, 66, 64, 62] },
  soundtracks: { tempo: 100, wave: 'sine', notes: [60, 67, 65, 64, 62, 72, 67, 65, 64, 62, 72, 67] },
  anime_gaming: { tempo: 142, wave: 'square', notes: [64, 67, 71, 72, 71, 67, 69, 64, 67, 71, 74, 72] },
  disney: { tempo: 108, wave: 'sine', notes: [60, 64, 67, 69, 72, 71, 69, 67, 65, 64, 62, 60] },
  disney_es: { tempo: 108, wave: 'sine', notes: [60, 64, 67, 72, 71, 69, 67, 65, 64, 62, 64, 60] }
};

const PACK_BY_ID = new Map(HITSTER_PACKS.map((p) => [p.id, p]));

const RAW_SONGS = [
  ...INTERNATIONAL_SONGS,
  ...SPANISH_SONGS,
  ...ROMANIAN_SONGS,
  ...ROCK_SONGS,
  ...POWER_METAL_SONGS,
  ...SYMPHONIC_METAL_SONGS,
  ...SKA_SONGS,
  ...REGGAE_SONGS,
  ...PUNK_INDIE_SONGS,
  ...HIPHOP_SONGS,
  ...ELECTRONIC_SONGS,
  ...RETRO8090_SONGS,
  ...MODERN2000_SONGS,
  ...SOUNDTRACKS_SONGS,
  ...ANIME_GAMING_SONGS,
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
