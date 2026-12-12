/**
 * Forbidden Island (La Isla Prohibida) — 24 Island Tiles, 4 Sacred Treasures & 6 Adventurers.
 * Cooperative game: capture all 4 Treasures and escape via Fools' Landing Helicopter!
 */

export const ISLAND_TREASURES = {
  earth: { id: 'earth', name: 'Piedra de la Tierra', emoji: '🪨', color: '#eab308' },
  wind: { id: 'wind', name: 'Estatua del Viento', emoji: '🗿', color: '#38bdf8' },
  fire: { id: 'fire', name: 'Cristal de Fuego', emoji: '🔥', color: '#ef4444' },
  ocean: { id: 'ocean', name: 'Cáliz del Océano', emoji: '🏆', color: '#60a5fa' }
};

export const ISLAND_ROLES = [
  { id: 'pilot', name: 'Piloto', emoji: '✈️', color: '#38bdf8', startTile: 'fools_landing', desc: '1 vez por turno puede volar a CUALQUIER loseta por 1 acción.' },
  { id: 'engineer', name: 'Ingeniero', emoji: '🔧', color: '#ef4444', startTile: 'bronze_gate', desc: 'Puede drenar hasta 2 losetas por 1 sola acción.' },
  { id: 'explorer', name: 'Explorador', emoji: '🧭', color: '#22c55e', startTile: 'copper_gate', desc: 'Puede moverse y drenar en DIAGONAL.' },
  { id: 'diver', name: 'Buzo', emoji: '🤿', color: '#1e293b', startTile: 'iron_gate', desc: 'Puede nadar atravesando losetas inundadas o hundidas.' },
  { id: 'messenger', name: 'Mensajero', emoji: '📨', color: '#cbd5e1', startTile: 'silver_gate', desc: 'Puede dar cartas de Tesoro a cualquier jugador sin estar en la misma loseta.' },
  { id: 'navigator', name: 'Navegante', emoji: '⚓', color: '#facc15', startTile: 'gold_gate', desc: 'Puede mover a otro aventurero hasta 2 casillas por 1 acción.' }
];

// Official 24-tile Forbidden Island diamond grid coordinates (row 0..5, col 0..5)
export const ISLAND_GRID_SLOTS = [
  [0, 2], [0, 3],
  [1, 1], [1, 2], [1, 3], [1, 4],
  [2, 0], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5],
  [3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5],
  [4, 1], [4, 2], [4, 3], [4, 4],
  [5, 2], [5, 3]
];

export const ISLAND_TILES_DEF = [
  { id: 'fools_landing', name: 'Helipuerto de los Locos', isHelipad: true, emoji: '🚁' },
  { id: 'bronze_gate', name: 'Puerta de Bronce', emoji: '🚪' },
  { id: 'copper_gate', name: 'Puerta de Cobre', emoji: '🚪' },
  { id: 'iron_gate', name: 'Puerta de Hierro', emoji: '🚪' },
  { id: 'silver_gate', name: 'Puerta de Plata', emoji: '🚪' },
  { id: 'gold_gate', name: 'Puerta de Oro', emoji: '🚪' },
  { id: 'temple_moon', name: 'Templo de la Luna', treasure: 'earth', emoji: '🪨' },
  { id: 'temple_sun', name: 'Templo del Sol', treasure: 'earth', emoji: '🪨' },
  { id: 'whispering_garden', name: 'Jardín de los Susurros', treasure: 'wind', emoji: '🗿' },
  { id: 'howling_garden', name: 'Jardín de los Aullidos', treasure: 'wind', emoji: '🗿' },
  { id: 'cave_embers', name: 'Cueva de las Ascuas', treasure: 'fire', emoji: '🔥' },
  { id: 'cave_shadows', name: 'Cueva de las Sombras', treasure: 'fire', emoji: '🔥' },
  { id: 'coral_palace', name: 'Palacio de Coral', treasure: 'ocean', emoji: '🏆' },
  { id: 'tidal_palace', name: 'Palacio de las Mareas', treasure: 'ocean', emoji: '🏆' },
  { id: 'breakers_bridge', name: 'Puente de las Olas', emoji: '🌉' },
  { id: 'cliffs_abandon', name: 'Acantilados del Abandono', emoji: '⛰️' },
  { id: 'crimson_forest', name: 'Bosque Carmesí', emoji: '🌲' },
  { id: 'dunes_deception', name: 'Dunas del Engaño', emoji: '🏜️' },
  { id: 'lost_lagoon', name: 'Laguna Perdida', emoji: '🌊' },
  { id: 'misty_marsh', name: 'Pantano Brumoso', emoji: '🌫️' },
  { id: 'observatory', name: 'Observatorio', emoji: '🔭' },
  { id: 'phantom_rock', name: 'Roca Fantasma', emoji: '🪨' },
  { id: 'twilight_hollow', name: 'Hondonada del Ocaso', emoji: '🌙' },
  { id: 'watchtower', name: 'Torre de Vigilancia', emoji: '🗼' }
];

// Water meter thresholds -> how many flood cards drawn per turn (10 = Skull -> Defeat!)
export const WATER_LEVEL_DRAW_COUNT = [2, 2, 2, 3, 3, 4, 4, 5, 5, 6];

export function buildIslandTreasureDeck() {
  const deck = [];
  let uid = 1;
  for (const tid of ['earth', 'wind', 'fire', 'ocean']) {
    for (let i = 0; i < 5; i++) {
      deck.push({ uid: `it-${uid++}`, kind: 'treasure', treasure: tid, name: ISLAND_TREASURES[tid].name, emoji: ISLAND_TREASURES[tid].emoji });
    }
  }
  for (let i = 0; i < 3; i++) {
    deck.push({ uid: `it-${uid++}`, kind: 'waters_rise', name: '¡Las Aguas Suben!', emoji: '🌊' });
  }
  for (let i = 0; i < 3; i++) {
    deck.push({ uid: `it-${uid++}`, kind: 'helicopter', name: 'Ascenso en Helicóptero', emoji: '🚁' });
  }
  for (let i = 0; i < 2; i++) {
    deck.push({ uid: `it-${uid++}`, kind: 'sandbags', name: 'Sacos de Arena', emoji: '🧱' });
  }
  return deck;
}
