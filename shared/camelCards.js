/**
 * Official Camel Up (2nd Edition) Constants, Camels, Payouts & 16-Space Desert Track Geometry.
 */

export const RACING_CAMELS = [
  { id: 'blue', name: 'Azul', emoji: '🔵', hex: '#2563eb', dark: '#1e3a8a', light: '#60a5fa' },
  { id: 'green', name: 'Verde', emoji: '🟢', hex: '#16a34a', dark: '#14532d', light: '#4ade80' },
  { id: 'yellow', name: 'Amarillo', emoji: '🟡', hex: '#eab308', dark: '#854d0e', light: '#fde047' },
  { id: 'purple', name: 'Morado', emoji: '🟣', hex: '#9333ea', dark: '#581c87', light: '#c084fc' },
  { id: 'red', name: 'Rojo', emoji: '🔴', hex: '#dc2626', dark: '#7f1d1d', light: '#f87171' }
];

export const CRAZY_CAMELS = [
  { id: 'white', name: 'Loco Blanco', emoji: '⚪', hex: '#f1f5f9', dark: '#475569', light: '#ffffff', crazy: true },
  { id: 'black', name: 'Loco Negro', emoji: '⚫', hex: '#1e293b', dark: '#020617', light: '#64748b', crazy: true }
];

export const ALL_CAMELS_BY_ID = Object.fromEntries(
  [...RACING_CAMELS, ...CRAZY_CAMELS].map((c) => [c.id, c])
);

export const RACING_CAMEL_IDS = RACING_CAMELS.map((c) => c.id);
export const CRAZY_CAMEL_IDS = CRAZY_CAMELS.map((c) => c.id);

// 2nd Edition leg betting ticket tiers (top to bottom)
export const LEG_BET_TIERS = [5, 3, 2, 2];

// Overall Winner / Loser chronological payout schedule
export const OVERALL_PAYOUTS = [8, 5, 3, 2, 1];

export const TRACK_LENGTH = 16; // Spaces 0..15 (displayed 1..16); >= 16 crosses Finish Line!

export const CAMEL_SEAT_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#ec4899',
  '#22c55e',
  '#a855f7',
  '#ef4444',
  '#14b8a6',
  '#eab308'
];

/**
 * Computes 3D world position & forward tangent angle (radians around Y) for each of the 16 track spaces
 * arranged in a smooth clockwise desert oval around the central Pyramid.
 * Space 0 (Casilla 1) starts at bottom-right and loops clockwise past Finish Line back to Space 15 (Casilla 16).
 */
export function getTrackSpaceTransform(spaceIndex) {
  const clamped = ((spaceIndex % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const rx = 14.2;
  const rz = 10.8;
  // Clockwise loop starting near front-left/bottom so player sees start & finish right in front!
  const angle = Math.PI * 0.58 + (clamped / TRACK_LENGTH) * Math.PI * 2;
  const x = Math.cos(angle) * rx;
  const z = Math.sin(angle) * rz;

  // Tangent vector along increasing spaceIndex
  const dx = -Math.sin(angle) * rx;
  const dz = Math.cos(angle) * rz;
  const heading = Math.atan2(dx, dz);

  return { x, z, heading, angle };
}

/**
 * Position just past Finish Line for winning camels (spaceIndex >= 16).
 */
export function getFinishSpaceTransform(overIndex = 0) {
  const base = getTrackSpaceTransform(0);
  const extra = Math.min(3, Math.max(0, overIndex));
  return {
    x: base.x + Math.sin(base.heading) * (1.8 + extra * 1.4),
    z: base.z + Math.cos(base.heading) * (1.8 + extra * 1.4),
    heading: base.heading
  };
}
