/**
 * Official Fuji Flush (Friedemann Friese) 90-Card Deck Distribution (2 through 20)
 * and 3D Circular Table Coordinates (3–8 players).
 */

export const FUJI_DECK_COUNTS = {
  2: 16,
  3: 12,
  4: 9,
  5: 8,
  6: 6,
  7: 6,
  8: 5,
  9: 4,
  10: 4,
  11: 4,
  12: 3,
  13: 3,
  14: 3,
  15: 2,
  16: 1,
  17: 1,
  18: 1,
  19: 1,
  20: 1
}; // Exact total = 90 cards!

export const FUJI_SEAT_COLORS = [
  '#ef4444', // Rojo Torii
  '#38bdf8', // Azul Ola
  '#f59e0b', // Oro Sol
  '#10b981', // Verde Bambú
  '#ec4899', // Rosa Sakura
  '#a855f7', // Púrpura Noche
  '#14b8a6', // Turquesa Mar
  '#fb923c'  // Naranja Koi
];

export const FUJI_CARD_THEMES = {
  2:  { emoji: '🌸', title: 'Flor de Sakura' },
  3:  { emoji: '🦢', title: 'Grulla Real' },
  4:  { emoji: '🐟', title: 'Carpas Koi' },
  5:  { emoji: '🎋', title: 'Bosque de Bambú' },
  6:  { emoji: '⛩️', title: 'Puerta Torii' },
  7:  { emoji: '🐱', title: 'Maneki-neko' },
  8:  { emoji: '🌊', title: 'La Gran Ola' },
  9:  { emoji: '🌕', title: 'Luna y Búho' },
  10: { emoji: '🦊', title: 'Zorro Kitsune' },
  11: { emoji: '🍂', title: 'Tanuki Otoñal' },
  12: { emoji: '⚔️', title: 'Samurái' },
  13: { emoji: '🥷', title: 'Shinobi Nocturno' },
  14: { emoji: '🍁', title: 'Cascada Momiji' },
  15: { emoji: '🏯', title: 'Pagoda Nevada' },
  16: { emoji: '🐯', title: 'Tigre de Tormenta' },
  17: { emoji: '🔥', title: 'Fénix Hou-ou' },
  18: { emoji: '🎆', title: 'Festival Hanabi' },
  19: { emoji: '⚡', title: 'Dios Raijin' },
  20: { emoji: '🐉', title: 'Dragón del Fuji' }
};

export function getFujiCardStyle(value) {
  const theme = FUJI_CARD_THEMES[value] || { emoji: '🌋', title: `Fuji ${value}` };
  if (value >= 16) {
    return { tier: 'Única', emoji: theme.emoji, title: theme.title, color: '#facc15', bg: '#450a0a', border: '#facc15' };
  }
  if (value >= 12) {
    return { tier: 'Alta', emoji: theme.emoji, title: theme.title, color: '#f87171', bg: '#7f1d1d', border: '#ef4444' };
  }
  if (value >= 8) {
    return { tier: 'Media', emoji: theme.emoji, title: theme.title, color: '#38bdf8', bg: '#0c4a6e', border: '#38bdf8' };
  }
  if (value >= 5) {
    return { tier: 'Alianza', emoji: theme.emoji, title: theme.title, color: '#4ade80', bg: '#14532d', border: '#22c55e' };
  }
  return { tier: 'Enjambre', emoji: theme.emoji, title: theme.title, color: '#f472b6', bg: '#701a75', border: '#e879f9' };
}

export function getFujiStartingHandSize(playerCount) {
  return playerCount >= 7 ? 5 : 6;
}

export function getFujiSeatTransforms(playerCount) {
  const n = Math.max(2, Math.min(8, playerCount));
  const radius = n >= 7 ? 18.2 : 16.5;
  const seats = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    seats.push({
      seatIndex: i,
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
      rotY: angle
    });
  }
  return seats;
}
