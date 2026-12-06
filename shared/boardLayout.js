/**
 * 3D Tabletop Layout for Machi Koro 2 (up to 4 players seated around the central Dice Tray).
 */

export const PLAYER_COLORS = [
  '#38bdf8', // Azul Puerto
  '#f59e0b', // Ámbar Sol
  '#10b981', // Verde Bosque
  '#ec4899', // Rosa Sakura
  '#a855f7', // Púrpura Imperial
  '#ef4444'  // Rojo Torii
];

// 4 player city boards seated around the central circular felt dice arena
export const SEAT_LAYOUTS = [
  {
    seatIndex: 0,
    label: 'Puerto Sur',
    x: 0,
    z: 21,
    rotY: 0, // Faces center (-Z)
    defaultColor: '#38bdf8'
  },
  {
    seatIndex: 1,
    label: 'Bahía Oeste',
    x: -22,
    z: 0,
    rotY: Math.PI / 2,
    defaultColor: '#f59e0b'
  },
  {
    seatIndex: 2,
    label: 'Colina Norte',
    x: 0,
    z: -21,
    rotY: Math.PI,
    defaultColor: '#10b981'
  },
  {
    seatIndex: 3,
    label: 'Faro Este',
    x: 22,
    z: 0,
    rotY: -Math.PI / 2,
    defaultColor: '#ec4899'
  }
];

/**
 * Local placement coordinates inside a player's 3D town board (16m wide x 10m deep).
 * - Establishments sit on a neat 2-row street grid (up to 12 unique types, stacks rise visually!).
 * - Landmarks stand proudly on 3 golden promenade pedestals along the front avenue!
 */
export function getEstablishmentSlotLocal(index) {
  const cols = 6;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: (col - 2.5) * 2.55,
    z: 1.0 + row * 2.8
  };
}

export function getLandmarkSlotLocal(index) {
  // 3 monumental pedestals facing the center dice arena
  return {
    x: (index - 1) * 4.4,
    z: -2.9
  };
}

export function seatLocalToWorld(seatIndex, lx, lz) {
  const seat = SEAT_LAYOUTS[seatIndex] || SEAT_LAYOUTS[0];
  const cos = Math.cos(seat.rotY);
  const sin = Math.sin(seat.rotY);
  return {
    x: seat.x + lx * cos + lz * sin,
    z: seat.z - lx * sin + lz * cos
  };
}
