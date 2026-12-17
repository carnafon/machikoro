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
    desc: 'Sin efecto al jugarla, pero si terminas la ronda con el 0 en mano, ¡vence al 10 (Rey Gato)! No vence a ninguna otra carta.'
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
    desc: 'Elige a un rival activo (sin escudo) y adivina el número de su carta (0 o 2–10). Si aciertas, queda eliminado al instante.'
  },
  2: {
    value: 2,
    name: 'Ratón Trampero',
    emoji: '🐭',
    copies: 3,
    color: '#60a5fa',
    bg: '#1e3a8a',
    target: 'none',
    short: 'Mira y oculta del mazo',
    desc: 'Mira en secreto la carta superior del mazo y vuélvela a meter en cualquier posición del mazo sin cambiar el orden del resto.'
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
    desc: 'Compara tu carta en secreto con un rival sin escudo: quien tenga el número menor queda eliminado (si empatáis, no pasa nada).'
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
    desc: 'Protege la carta de tu mano hasta tu próximo turno: eres inmune a los efectos del 1, 3, 5, 7, 8 y 9.'
  },
  5: {
    value: 5,
    name: 'Serpiente Maga',
    emoji: '🐍',
    copies: 2,
    color: '#2dd4bf',
    bg: '#134e4a',
    target: 'rival',
    short: 'Rival descarta y roba',
    desc: 'Elige a un rival sin escudo: pone su carta boca arriba sin activar su efecto y roba otra (si descarta el 10, cae). Si no hay mazo, roba la oculta.'
  },
  6: {
    value: 6,
    name: 'Perro Excavador',
    emoji: '🐶',
    copies: 1,
    color: '#fbbf24',
    bg: '#78350f',
    target: 'none',
    short: 'Mira la oculta y elige',
    desc: 'Mira en secreto la carta boca abajo apartada al inicio de la ronda y decide si quieres cambiarla por tu carta o quedarte la tuya.'
  },
  7: {
    value: 7,
    name: 'Hámster Malabarista',
    emoji: '🐹',
    copies: 1,
    color: '#f472b6',
    bg: '#831843',
    target: 'none',
    short: 'Baraja manos en el mazo',
    desc: 'Todos los jugadores activos sin escudo (incluido tú) meten su carta en el mazo, se baraja y cada uno recibe una carta nueva.'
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
    desc: 'Elige a un rival activo sin escudo e intercambia en secreto tu carta restante por la suya.'
  },
  9: {
    value: 9,
    name: '¡No es Mascota!',
    emoji: '🪴',
    copies: 1,
    color: '#ef4444',
    bg: '#7f1d1d',
    target: 'none',
    short: 'Roba al Rey Gato (10)',
    desc: 'Cualquier rival sin escudo que tenga al Rey Gato (10) debe cambiarlo por tu carta restante. Sin efecto si nadie lo tiene o lo tienes tú.'
  },
  10: {
    value: 10,
    name: 'Rey Gato',
    emoji: '👑',
    copies: 1,
    color: '#facc15',
    bg: '#422006',
    target: 'none',
    short: '¡Si cae boca arriba pierdes!',
    desc: 'La carta más alta (10), ¡pero quedas eliminado al instante si la pones boca arriba por cualquier motivo (jugarla o descartarla con un 5)!'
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

export const ILLUSTRATED_PETS_CARD_VALUES = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

export function getPetsCardArtUrl(value) {
  return ILLUSTRATED_PETS_CARD_VALUES.has(Number(value)) ? `/cards/pets/pet_${value}.jpg` : null;
}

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
