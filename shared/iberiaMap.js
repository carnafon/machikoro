/**
 * Ticket to Ride: Iberia — Official-style Iberian Peninsula Map (Spain & Portugal),
 * 22 Iconic Cities, 38 Rail Routes, 8 Train Colors + Locomotives & 22 Destination Tickets.
 */

export const IBERIA_TRAIN_COLORS = {
  red: { id: 'red', name: 'Rojo', emoji: '🟥', hex: '#dc2626', bg: '#7f1d1d' },
  orange: { id: 'orange', name: 'Naranja', emoji: '🟧', hex: '#ea580c', bg: '#7c2d12' },
  yellow: { id: 'yellow', name: 'Amarillo', emoji: '🟨', hex: '#eab308', bg: '#713f12' },
  green: { id: 'green', name: 'Verde', emoji: '🟩', hex: '#16a34a', bg: '#14532d' },
  blue: { id: 'blue', name: 'Azul', emoji: '🟦', hex: '#2563eb', bg: '#1e3a8a' },
  purple: { id: 'purple', name: 'Morado', emoji: '🟪', hex: '#9333ea', bg: '#581c87' },
  white: { id: 'white', name: 'Blanco', emoji: '⬜', hex: '#e2e8f0', bg: '#334155' },
  black: { id: 'black', name: 'Negro', emoji: '⬛', hex: '#1e293b', bg: '#020617' },
  loco: { id: 'loco', name: 'Locomotora', emoji: '🌈', hex: '#facc15', bg: '#4c1d95', wild: true }
};

export const IBERIA_NORMAL_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'white', 'black'];

// Official Ticket to Ride route length score table
export const ROUTE_POINTS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 };

export const IBERIA_SEAT_COLORS = ['#ef4444', '#2563eb', '#22c55e', '#f59e0b', '#a855f7'];

// 22 Cities positioned geographically across Spain & Portugal (X: West->East, Z: North->South)
export const IBERIA_CITIES = {
  coruna: { id: 'coruna', name: 'A Coruña', x: -14.2, z: -9.8, region: 'Galicia' },
  oviedo: { id: 'oviedo', name: 'Oviedo', x: -8.6, z: -10.5, region: 'Asturias' },
  bilbao: { id: 'bilbao', name: 'Bilbao', x: -2.2, z: -10.6, region: 'País Vasco' },
  sansebastian: { id: 'sansebastian', name: 'San Sebastián', x: 1.8, z: -10.8, region: 'País Vasco' },
  pamplona: { id: 'pamplona', name: 'Pamplona', x: 2.6, z: -8.2, region: 'Navarra' },
  zaragoza: { id: 'zaragoza', name: 'Zaragoza', x: 4.5, z: -4.8, region: 'Aragón' },
  barcelona: { id: 'barcelona', name: 'Barcelona', x: 13.8, z: -5.4, region: 'Cataluña' },
  porto: { id: 'porto', name: 'Oporto', x: -14.5, z: -4.2, region: 'Portugal' },
  leon: { id: 'leon', name: 'León', x: -8.4, z: -6.8, region: 'Castilla y León' },
  burgos: { id: 'burgos', name: 'Burgos', x: -3.2, z: -6.8, region: 'Castilla y León' },
  salamanca: { id: 'salamanca', name: 'Salamanca', x: -8.5, z: -2.6, region: 'Castilla y León' },
  lisboa: { id: 'lisboa', name: 'Lisboa', x: -16.0, z: 2.8, region: 'Portugal' },
  madrid: { id: 'madrid', name: 'Madrid', x: -2.4, z: -0.6, region: 'Madrid' },
  valencia: { id: 'valencia', name: 'Valencia', x: 8.6, z: 0.6, region: 'Com. Valenciana' },
  badajoz: { id: 'badajoz', name: 'Badajoz', x: -10.6, z: 3.4, region: 'Extremadura' },
  toledo: { id: 'toledo', name: 'Toledo', x: -3.4, z: 2.4, region: 'Castilla-La Mancha' },
  alicante: { id: 'alicante', name: 'Alicante', x: 7.4, z: 4.8, region: 'Com. Valenciana' },
  murcia: { id: 'murcia', name: 'Murcia', x: 5.2, z: 7.0, region: 'Murcia' },
  faro: { id: 'faro', name: 'Faro', x: -13.2, z: 8.8, region: 'Algarve' },
  sevilla: { id: 'sevilla', name: 'Sevilla', x: -7.8, z: 7.8, region: 'Andalucía' },
  cordoba: { id: 'cordoba', name: 'Córdoba', x: -4.2, z: 6.2, region: 'Andalucía' },
  malaga: { id: 'malaga', name: 'Málaga', x: -3.8, z: 10.2, region: 'Andalucía' },
  granada: { id: 'granada', name: 'Granada', x: 0.4, z: 8.6, region: 'Andalucía' }
};

export const IBERIA_CITY_LIST = Object.values(IBERIA_CITIES);

// 38 Balanced Iberian Rail Routes
export const IBERIA_ROUTES = [
  { id: 'r1', from: 'coruna', to: 'oviedo', length: 3, color: 'blue' },
  { id: 'r2', from: 'coruna', to: 'porto', length: 3, color: 'green' },
  { id: 'r3', from: 'coruna', to: 'leon', length: 3, color: 'gray' },
  { id: 'r4', from: 'oviedo', to: 'bilbao', length: 3, color: 'orange' },
  { id: 'r5', from: 'oviedo', to: 'leon', length: 2, color: 'yellow' },
  { id: 'r6', from: 'bilbao', to: 'sansebastian', length: 2, color: 'red' },
  { id: 'r7', from: 'bilbao', to: 'burgos', length: 2, color: 'gray' },
  { id: 'r8', from: 'sansebastian', to: 'pamplona', length: 1, color: 'white' },
  { id: 'r9', from: 'pamplona', to: 'zaragoza', length: 2, color: 'purple' },
  { id: 'r10', from: 'pamplona', to: 'burgos', length: 3, color: 'black' },
  { id: 'r11', from: 'zaragoza', to: 'barcelona', length: 4, color: 'red' },
  { id: 'r12', from: 'zaragoza', to: 'madrid', length: 3, color: 'orange' },
  { id: 'r13', from: 'zaragoza', to: 'valencia', length: 3, color: 'blue' },
  { id: 'r14', from: 'barcelona', to: 'valencia', length: 4, color: 'yellow' },
  { id: 'r15', from: 'porto', to: 'lisboa', length: 4, color: 'blue' },
  { id: 'r16', from: 'porto', to: 'salamanca', length: 3, color: 'white' },
  { id: 'r17', from: 'leon', to: 'burgos', length: 2, color: 'green' },
  { id: 'r18', from: 'leon', to: 'salamanca', length: 2, color: 'purple' },
  { id: 'r19', from: 'burgos', to: 'madrid', length: 3, color: 'yellow' },
  { id: 'r20', from: 'salamanca', to: 'madrid', length: 3, color: 'black' },
  { id: 'r21', from: 'salamanca', to: 'badajoz', length: 3, color: 'orange' },
  { id: 'r22', from: 'lisboa', to: 'badajoz', length: 3, color: 'red' },
  { id: 'r23', from: 'lisboa', to: 'faro', length: 3, color: 'green' },
  { id: 'r24', from: 'madrid', to: 'valencia', length: 4, color: 'white' },
  { id: 'r25', from: 'madrid', to: 'toledo', length: 1, color: 'gray' },
  { id: 'r26', from: 'badajoz', to: 'toledo', length: 3, color: 'gray' },
  { id: 'r27', from: 'badajoz', to: 'sevilla', length: 3, color: 'purple' },
  { id: 'r28', from: 'toledo', to: 'cordoba', length: 2, color: 'blue' },
  { id: 'r29', from: 'toledo', to: 'alicante', length: 4, color: 'green' },
  { id: 'r30', from: 'valencia', to: 'alicante', length: 2, color: 'black' },
  { id: 'r31', from: 'alicante', to: 'murcia', length: 1, color: 'gray' },
  { id: 'r32', from: 'murcia', to: 'granada', length: 3, color: 'yellow' },
  { id: 'r33', from: 'faro', to: 'sevilla', length: 3, color: 'orange' },
  { id: 'r34', from: 'sevilla', to: 'cordoba', length: 2, color: 'red' },
  { id: 'r35', from: 'sevilla', to: 'malaga', length: 2, color: 'white' },
  { id: 'r36', from: 'cordoba', to: 'granada', length: 2, color: 'black' },
  { id: 'r37', from: 'malaga', to: 'granada', length: 2, color: 'purple' },
  { id: 'r38', from: 'barcelona', to: 'pamplona', length: 5, color: 'gray' }
];

// 22 Iberian Destination Tickets
export const IBERIA_TICKETS = [
  { id: 't1', from: 'lisboa', to: 'barcelona', points: 14 },
  { id: 't2', from: 'coruna', to: 'malaga', points: 13 },
  { id: 't3', from: 'sansebastian', to: 'faro', points: 14 },
  { id: 't4', from: 'bilbao', to: 'sevilla', points: 12 },
  { id: 't5', from: 'porto', to: 'valencia', points: 11 },
  { id: 't6', from: 'coruna', to: 'barcelona', points: 13 },
  { id: 't7', from: 'faro', to: 'barcelona', points: 15 },
  { id: 't8', from: 'lisboa', to: 'madrid', points: 7 },
  { id: 't9', from: 'madrid', to: 'barcelona', points: 8 },
  { id: 't10', from: 'bilbao', to: 'valencia', points: 9 },
  { id: 't11', from: 'oviedo', to: 'granada', points: 12 },
  { id: 't12', from: 'porto', to: 'sevilla', points: 9 },
  { id: 't13', from: 'zaragoza', to: 'malaga', points: 10 },
  { id: 't14', from: 'salamanca', to: 'alicante', points: 9 },
  { id: 't15', from: 'lisboa', to: 'granada', points: 10 },
  { id: 't16', from: 'bilbao', to: 'madrid', points: 6 },
  { id: 't17', from: 'madrid', to: 'sevilla', points: 6 },
  { id: 't18', from: 'valencia', to: 'sevilla', points: 8 },
  { id: 't19', from: 'leon', to: 'murcia', points: 10 },
  { id: 't20', from: 'pamplona', to: 'cordoba', points: 9 },
  { id: 't21', from: 'coruna', to: 'madrid', points: 7 },
  { id: 't22', from: 'porto', to: 'bilbao', points: 9 }
];
