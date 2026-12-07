/**
 * Official Power Hungry Pets (Exploding Kittens) 21-Card Deck (0 through 10),
 * Abilities, Tokens-to-Win, and 2–6 Seat Royal Throne Table Transforms.
 */

export const PETS_CARDS = {
  0: {
    value: 0,
    name: 'Robot Aspirador',
    emoji: '🤖',
    copies: 1,
    color: '#94a3b8',
    bg: '#1e293b',
    target: 'none',
    short: '¡Vence al 10 al final!',
    desc: 'Sin efecto al jugarla, pero si terminas la ronda con el 0 en mano, ¡vence al 10 (Rey Gato)!'
  },
  1: {
    value: 1,
    name: 'Pez Bola Cristal',
    emoji: '🐟',
    copies: 5,
    color: '#38bdf8',
    bg: '#0c4a6e',
    target: 'rival_and_guess',
    short: 'Adivina carta (0 o 2–10)',
    desc: 'Elige un rival y adivina su carta (0 o 2–10). Si aciertas, ¡eliminado! (¡Cuidado con el 9!).'
  },
  2: {
    value: 2,
    name: 'Ratón Espía',
    emoji: '🐭',
    copies: 3,
    color: '#60a5fa',
    bg: '#1e3a8a',
    target: 'rival',
    short: 'Mira la carta de un rival',
    desc: 'Elige a otro jugador y espía su carta secreta en privado.'
  },
  3: {
    value: 3,
    name: 'Conejo Batalla',
    emoji: '🐰',
    copies: 3,
    color: '#fb923c',
    bg: '#7c2d12',
    target: 'rival',
    short: 'Duelo: pierde la menor',
    desc: 'Compara tu carta en secreto con un rival: quien tenga el número menor queda eliminado.'
  },
  4: {
    value: 4,
    name: 'Tortuga Escudo',
    emoji: '🐢',
    copies: 2,
    color: '#4ade80',
    bg: '#14532d',
    target: 'none',
    short: 'Inmune hasta tu turno',
    desc: 'Te envuelve un escudo protector: ningún efecto rival puede afectarte hasta tu próximo turno.'
  },
  5: {
    value: 5,
    name: 'Serpiente Maga',
    emoji: '🐍',
    copies: 2,
    color: '#2dd4bf',
    bg: '#134e4a',
    target: 'any',
    short: 'Obliga a descartar y robar',
    desc: 'Elige a cualquier jugador (o a ti): descarta su carta y roba una nueva (si descarta el 10, cae).'
  },
  6: {
    value: 6,
    name: 'Perro Excavador',
    emoji: '🐶',
    copies: 1,
    color: '#fbbf24',
    bg: '#78350f',
    target: 'none',
    short: 'Cambia por la carta oculta',
    desc: 'Intercambia tu carta secreta actual por la carta misteriosa apartada en el centro.'
  },
  7: {
    value: 7,
    name: 'Hámster Nervioso',
    emoji: '🐹',
    copies: 1,
    color: '#f472b6',
    bg: '#831843',
    target: 'none',
    short: 'Obligatoria si tienes 8 o 10',
    desc: 'Si tienes el 7 junto con el 8 o el 10 en mano, ¡debes jugar el 7 obligatoriamente!'
  },
  8: {
    value: 8,
    name: 'Cangrejo Cambiazo',
    emoji: '🦀',
    copies: 1,
    color: '#c084fc',
    bg: '#581c87',
    target: 'rival',
    short: 'Intercambia mano con rival',
    desc: 'Elige a un rival activo e intercambia en secreto tu carta restante por la suya.'
  },
  9: {
    value: 9,
    name: '¡No es Mascota!',
    emoji: '🪴',
    copies: 1,
    color: '#ef4444',
    bg: '#7f1d1d',
    target: 'none',
    short: 'Trampa contra ataques',
    desc: 'Valor 9 muy alto. Si un rival adivina tu 9 con un 1 o te obliga a descartarla con un 5, ¡el eliminado es ÉL!'
  },
  10: {
    value: 10,
    name: 'Rey Gato',
    emoji: '👑',
    copies: 1,
    color: '#facc15',
    bg: '#422006',
    target: 'none',
    short: '¡Si la juegas pierdes!',
    desc: 'La carta más alta (10), ¡pero si la juegas o te obligan a descartarla quedas eliminado!'
  }
}; // Exact total = 1+5+3+3+2+2+1+1+1+1+1 = 21 cards!

export const PETS_SEAT_COLORS = [
  '#ec4899', // Rosa Real
  '#38bdf8', // Azul Zafiro
  '#f59e0b', // Oro Corona
  '#10b981', // Verde Esmeralda
  '#a855f7', // Púrpura
  '#ef4444'  // Carmesí
];

export function getPetsTokensToWin(playerCount) {
  return playerCount <= 3 ? 3 : 2;
}

export function getPetsSeatTransforms(playerCount) {
  const n = Math.max(2, Math.min(6, playerCount));
  const radius = 16.0;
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
