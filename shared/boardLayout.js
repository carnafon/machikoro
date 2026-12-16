/**
 * 3D Tabletop Layout for Machi Bilbao (up to 5 players seated in a pentagon around the central Ría Dice Arena).
 */

export const PLAYER_COLORS = [
  '#ef4444', // Rojo San Mamés
  '#38bdf8', // Azul Ría
  '#10b981', // Verde Pagasarri
  '#f59e0b', // Oro Guggenheim
  '#a855f7', // Morado Begoña
  '#ec4899'  // Rosa Aste Nagusia
];

const SEAT_RADIUS = 23.0;
const PENTAGON_STEP = (2 * Math.PI) / 5;

function makePentagonSeat(seatIndex, label, angle, defaultColor) {
  return {
    seatIndex,
    label,
    x: Number((SEAT_RADIUS * Math.sin(angle)).toFixed(2)),
    z: Number((SEAT_RADIUS * Math.cos(angle)).toFixed(2)),
    rotY: angle, // Local -Z (Ría & Landmarks) faces center (0,0); Local +Z (Nameplate & Camera) faces outward
    defaultColor
  };
}

// 5 Bilbao districts seated clockwise around the central Baldosa de Bilbao dice arena
export const SEAT_LAYOUTS = [
  makePentagonSeat(0, 'Casco Viejo', 0, '#ef4444'),
  makePentagonSeat(1, 'Abandoibarra', -PENTAGON_STEP, '#38bdf8'),
  makePentagonSeat(2, 'Deusto', -PENTAGON_STEP * 2, '#10b981'),
  makePentagonSeat(3, 'Indautxu', PENTAGON_STEP * 2, '#f59e0b'),
  makePentagonSeat(4, 'Begoña', PENTAGON_STEP, '#a855f7')
];

/**
 * Local placement coordinates inside a player's 3D district board (16.9m wide x 10.5m deep).
 * - Establishments sit on a neat 2-row street grid (up to 12 unique types, stacks rise visually!).
 * - Landmarks stand proudly on 3 golden promenade pedestals along the front Ría avenue!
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
