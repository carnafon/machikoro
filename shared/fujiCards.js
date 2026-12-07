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

export function getFujiCardStyle(value) {
  if (value >= 16) {
    return { tier: 'Única', emoji: '🌋', color: '#facc15', bg: '#450a0a', border: '#facc15' };
  }
  if (value >= 12) {
    return { tier: 'Alta', emoji: '🐉', color: '#f87171', bg: '#7f1d1d', border: '#ef4444' };
  }
  if (value >= 8) {
    return { tier: 'Media', emoji: '🌊', color: '#38bdf8', bg: '#0c4a6e', border: '#38bdf8' };
  }
  if (value >= 5) {
    return { tier: 'Alianza', emoji: '🎋', color: '#4ade80', bg: '#14532d', border: '#22c55e' };
  }
  return { tier: 'Enjambre', emoji: '🌸', color: '#f472b6', bg: '#701a75', border: '#e879f9' };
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
