/**
 * Virus! — Official Card Definitions (Organs, Viruses, Medicines & Treatments).
 * Goal: Be the first player with 4 healthy different-colored organs in your body!
 */

export const VIRUS_COLORS = {
  red: { id: 'red', name: 'Corazón', organ: 'Corazón', emoji: '❤️', hex: '#ef4444', bg: '#7f1d1d' },
  green: { id: 'green', name: 'Estómago', organ: 'Estómago', emoji: '🤢', hex: '#22c55e', bg: '#14532d' },
  blue: { id: 'blue', name: 'Cerebro', organ: 'Cerebro', emoji: '🧠', hex: '#38bdf8', bg: '#0c4a6e' },
  yellow: { id: 'yellow', name: 'Hueso', organ: 'Hueso', emoji: '🦴', hex: '#facc15', bg: '#713f12' },
  wild: { id: 'wild', name: 'Comodín', organ: 'Órgano Comodín', emoji: '🌈', hex: '#c084fc', bg: '#581c87' }
};

export const VIRUS_TREATMENTS = {
  transplant: {
    id: 'transplant',
    name: 'Trasplante',
    emoji: '🔄',
    desc: 'Intercambia un órgano entre dos jugadores cualesquiera (no inmunizados y sin duplicar colores).'
  },
  organ_thief: {
    id: 'organ_thief',
    name: 'Ladrón de Órganos',
    emoji: '🕵️',
    desc: 'Roba un órgano no inmunizado de un rival y añádelo a tu cuerpo (sin repetir color).'
  },
  contagion: {
    id: 'contagion',
    name: 'Contagio',
    emoji: '☣️',
    desc: 'Traslada tantos virus como puedas de tus órganos infectados a órganos libres (sin virus ni vacunas) de otros jugadores.'
  },
  latex_glove: {
    id: 'latex_glove',
    name: 'Guante de Látex',
    emoji: '🧤',
    desc: 'Todos los demás jugadores descartan su mano entera y pierden su próximo turno robando 3 cartas nuevas.'
  },
  medical_error: {
    id: 'medical_error',
    name: 'Error Médico',
    emoji: '🩺',
    desc: '¡Intercambia TODO tu cuerpo (incluso órganos inmunizados) con el de otro jugador!'
  }
};

export function buildVirusDeck() {
  const deck = [];
  let uid = 1;
  const push = (card, count) => {
    for (let i = 0; i < count; i++) {
      deck.push({ uid: `v-${uid++}`, ...card });
    }
  };

  // 21 Organs (5 of each color + 1 multicolor wild)
  for (const col of ['red', 'green', 'blue', 'yellow']) {
    push({ kind: 'organ', color: col, name: VIRUS_COLORS[col].organ, emoji: VIRUS_COLORS[col].emoji }, 5);
  }
  push({ kind: 'organ', color: 'wild', name: 'Órgano Multicolor', emoji: '🌈' }, 1);

  // 17 Viruses (4 of each color + 1 multicolor wild)
  for (const col of ['red', 'green', 'blue', 'yellow']) {
    push({ kind: 'virus', color: col, name: `Virus ${VIRUS_COLORS[col].name}`, emoji: '🦠' }, 4);
  }
  push({ kind: 'virus', color: 'wild', name: 'Virus Multicolor', emoji: '👾' }, 1);

  // 20 Medicines (4 of each color + 4 multicolor wild)
  for (const col of ['red', 'green', 'blue', 'yellow']) {
    push({ kind: 'medicine', color: col, name: `Medicina ${VIRUS_COLORS[col].name}`, emoji: '💊' }, 4);
  }
  push({ kind: 'medicine', color: 'wild', name: 'Medicina Multicolor', emoji: '💉' }, 4);

  // 10 Treatments
  push({ kind: 'treatment', treatmentId: 'transplant', color: 'wild', name: 'Trasplante', emoji: '🔄' }, 3);
  push({ kind: 'treatment', treatmentId: 'organ_thief', color: 'wild', name: 'Ladrón de Órganos', emoji: '🕵️' }, 3);
  push({ kind: 'treatment', treatmentId: 'contagion', color: 'wild', name: 'Contagio', emoji: '☣️' }, 2);
  push({ kind: 'treatment', treatmentId: 'latex_glove', color: 'wild', name: 'Guante de Látex', emoji: '🧤' }, 1);
  push({ kind: 'treatment', treatmentId: 'medical_error', color: 'wild', name: 'Error Médico', emoji: '🩺' }, 1);

  return deck;
}
