/**
 * Official Trio (Nana) Card Definitions, Setup Counts, and Spicy Mode Linked-Trio Rules.
 * 36 cards total: 3 identical copies of numbers 1 through 12.
 */

export const TRIO_CARDS = {
  1:  { value: 1,  name: 'Solitario',    emoji: '🪶', color: '#38bdf8', bg: '#0c4a6e' },
  2:  { value: 2,  name: 'Gemelos',      emoji: '🦊', color: '#fb7185', bg: '#881337' },
  3:  { value: 3,  name: 'Trébol',       emoji: '🍀', color: '#4ade80', bg: '#14532d' },
  4:  { value: 4,  name: 'Brújula',      emoji: '🧭', color: '#60a5fa', bg: '#1e3a8a' },
  5:  { value: 5,  name: 'Estrella',     emoji: '⭐', color: '#fbbf24', bg: '#78350f' },
  6:  { value: 6,  name: 'Loto',         emoji: '🪷', color: '#f472b6', bg: '#831843' },
  7:  { value: 7,  name: 'Siete Dorado', emoji: '👑', color: '#facc15', bg: '#422006', isGolden: true },
  8:  { value: 8,  name: 'Pulpo',        emoji: '🐙', color: '#c084fc', bg: '#581c87' },
  9:  { value: 9,  name: 'Fénix',        emoji: '🔥', color: '#fb923c', bg: '#7c2d12' },
  10: { value: 10, name: 'Dragón',       emoji: '🐉', color: '#2dd4bf', bg: '#134e4a' },
  11: { value: 11, name: 'Eclipse',      emoji: '🌙', color: '#818cf8', bg: '#312e81' },
  12: { value: 12, name: 'Emperador',    emoji: '🦁', color: '#f87171', bg: '#7f1d1d' }
};

export const TRIO_SEAT_COLORS = [
  '#38bdf8', // Azul
  '#f59e0b', // Oro
  '#10b981', // Esmeralda
  '#ec4899', // Magenta
  '#a855f7', // Violeta
  '#ef4444'  // Carmesí
];

/**
 * Official Trio distribution (36 cards total: 3x each 1..12).
 */
export const TRIO_SETUP_BY_PLAYERS = {
  2: { handSize: 11, centerSize: 14 }, // Optional 2-human duel variant
  3: { handSize: 9,  centerSize: 9 },
  4: { handSize: 7,  centerSize: 8 },
  5: { handSize: 6,  centerSize: 6 },
  6: { handSize: 5,  centerSize: 6 }
};

/**
 * Official Spicy Mode connections: two trios (a, b) are linked if a + b === 7 OR |a - b| === 7.
 */
export function getLinkedTrioNumbers(value) {
  if (value === 7) return [];
  const linked = [];
  for (let n = 1; n <= 12; n++) {
    if (n === value || n === 7) continue;
    if (value + n === 7 || Math.abs(value - n) === 7) {
      linked.push(n);
    }
  }
  return linked;
}

export function hasConnectedTrios(trioValues) {
  for (let i = 0; i < trioValues.length; i++) {
    for (let j = i + 1; j < trioValues.length; j++) {
      const a = trioValues[i];
      const b = trioValues[j];
      if (a + b === 7 || Math.abs(a - b) === 7) {
        return [a, b];
      }
    }
  }
  return null;
}

/**
 * Seat coordinates around the octagonal 3D card table (supports 2 to 6 seats cleanly).
 */
export function getTrioSeatTransforms(playerCount) {
  const n = Math.max(2, Math.min(6, playerCount));
  const radius = 16.5;
  const seats = [];
  for (let i = 0; i < n; i++) {
    // Seat 0 sits at bottom (+Z = radius), going clockwise around the table
    const angle = (i / n) * Math.PI * 2;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    seats.push({
      seatIndex: i,
      x,
      z,
      rotY: angle
    });
  }
  return seats;
}
