/**
 * 3D Tabletop Layout for Machi Bilbao (up to 4 players seated around the central Dice Arena on the Ría).
 */

export const PLAYER_COLORS = [
  '#38bdf8', // Azul Ría
  '#f59e0b', // Oro Guggenheim
  '#10b981', // Verde Pagasarri
  '#ec4899', // Rosa Aste Nagusia
  '#a855f7', // Morado Indautxu
  '#ef4444'  // Rojo San Mamés
];

// 4 Bilbao districts seated around the central circular Baldosa de Bilbao dice arena
export const SEAT_LAYOUTS = [
  {
    seatIndex: 0,
    label: 'Casco Viejo',
    x: 0,
    z: 21,
    rotY: 0, // Faces center (-Z)
    defaultColor: '#ef4444'
  },
  {
    seatIndex: 1,
    label: 'Abandoibarra',
    x: -22,
    z: 0,
    rotY: Math.PI / 2,
    defaultColor: '#38bdf8'
  },
  {
    seatIndex: 2,
    label: 'Deusto',
    x: 0,
    z: -21,
    rotY: Math.PI,
    defaultColor: '#10b981'
  },
  {
    seatIndex: 3,
    label: 'Indautxu',
    x: 22,
    z: 0,
    rotY: -Math.PI / 2,
    defaultColor: '#f59e0b'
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
