/**
 * Kaboom Universe (Tembo Games / Álvaro G. Echave) — Official Card Catalog,
 * Custom 12-Sided Icon Die (d12) & Kroom Kréditos Scoring Helpers.
 */

export const KU_DINOS = {
  dino_trex: {
    id: 'dino_trex',
    kind: 'dino',
    species: 'trex',
    name: 'T-Rex',
    emoji: '🦖',
    color: '#ef4444',
    bg: '#450a0a',
    desc: 'Rescata a este T-Rex en tu plataforma de teletransporte (máx. 5 dinosaurios, máx. 1 rescate/turno).'
  },
  dino_tricera: {
    id: 'dino_tricera',
    kind: 'dino',
    species: 'tricera',
    name: 'Triceratops',
    emoji: '🦕',
    color: '#f59e0b',
    bg: '#451a03',
    desc: 'Rescata a este Triceratops acorazado en tu plataforma de teletransporte.'
  },
  dino_stego: {
    id: 'dino_stego',
    kind: 'dino',
    species: 'stego',
    name: 'Estegosaurio',
    emoji: '🦎',
    color: '#22c55e',
    bg: '#052e16',
    desc: 'Rescata a este Estegosaurio en tu plataforma de teletransporte.'
  },
  dino_bronto: {
    id: 'dino_bronto',
    kind: 'dino',
    species: 'bronto',
    name: 'Brontosaurio',
    emoji: '🦕',
    color: '#38bdf8',
    bg: '#082f49',
    desc: 'Rescata a este gigante Brontosaurio en tu plataforma de teletransporte.'
  },
  dino_ptero: {
    id: 'dino_ptero',
    kind: 'dino',
    species: 'ptero',
    name: 'Pterodáctilo',
    emoji: '🦅',
    color: '#a855f7',
    bg: '#3b0764',
    desc: 'Rescata a este Pterodáctilo alado en tu plataforma de teletransporte.'
  }
};

export const KU_SPECIES_IDS = Object.keys(KU_DINOS);

export const KU_ACTIONS = {
  act_laser: {
    id: 'act_laser',
    kind: 'action',
    needsTargetDino: true,
    name: 'Rayo Láser',
    emoji: '🔫',
    color: '#f43f5e',
    bg: '#4c0519',
    desc: 'Dispara a un dinosaurio rival: si está sano queda herido; si ya estaba herido, ¡extinguido! No se puede rebotar con Escudo.'
  },
  act_abduct: {
    id: 'act_abduct',
    kind: 'action',
    needsTargetDino: true,
    name: 'Rayo Tractor',
    emoji: '🛸',
    color: '#06b6d4',
    bg: '#083344',
    desc: 'Abduce un dinosaurio de la plataforma de un rival y tráelo directo a la tuya (requiere hueco libre).'
  },
  act_medkit: {
    id: 'act_medkit',
    kind: 'action',
    needsTargetDino: false,
    name: 'Botiquín Alien',
    emoji: '🩹',
    color: '#10b981',
    bg: '#064e3b',
    desc: 'Cura inmediatamente a TODOS tus dinosaurios heridos en tu plataforma.'
  }
};

export const KU_REACTIONS = {
  react_deflect: {
    id: 'react_deflect',
    kind: 'reaction',
    name: 'Escudo Rebote',
    emoji: '🛡️',
    color: '#facc15',
    bg: '#422006',
    desc: 'REACCIÓN (solo contra Meteoritos): protege a TODOS tus dinosaurios de una Lluvia de Meteoritos y rebota el impacto al rival que elijas.'
  }
};

export const KU_EVENTS = {
  meteor: {
    id: 'meteor',
    kind: 'meteor',
    name: 'Lluvia de Meteoritos',
    emoji: '☄️',
    color: '#f97316',
    bg: '#431407',
    desc: '¡Evento inmediato (no gasta acción)! Golpea al que roba y a sus 2 vecinos: se lanza el dado d12 de iconos por cada dinosaurio.'
  },
  kaboom: {
    id: 'kaboom',
    kind: 'kaboom',
    name: '¡KABOOM!',
    emoji: '💥',
    color: '#ec4899',
    bg: '#500724',
    desc: '¡El Gran Asteroide definitivo! Termina la ronda inmediatamente y Kroom reparte los Kréditos.'
  }
};

export const KU_ALL_CARDS = {
  ...KU_DINOS,
  ...KU_ACTIONS,
  ...KU_REACTIONS,
  ...KU_EVENTS
};

/**
 * Custom 12-Sided Kaboom Universe Meteor Die (d12):
 * - 6 faces: Safe / Miss (✨) -> dinosaur escapes unharmed
 * - 4 faces: Meteor Impact (☄️) -> 1st hit wounds (🩹), 2nd hit extinguishes (💥)
 * - 2 faces: Critical Extinction Skull (💀) -> instant extinction!
 */
export const KU_D12_FACE_TYPES = {
  safe: { id: 'safe', icon: '✨', label: 'Salvo', short: 'SALVO', color: '#22d3ee', bg: '#083344', severity: 0 },
  wound: { id: 'wound', icon: '☄️', label: 'Impacto', short: 'HERIDA', color: '#f97316', bg: '#7c2d12', severity: 1 },
  skull: { id: 'skull', icon: '💀', label: 'Extinción', short: 'CRÍTICO', color: '#ef4444', bg: '#450a0a', severity: 2 }
};

// Exact 12 pentagonal faces distributed cleanly around the 3D dodecahedron
export const KU_D12_FACES = [
  'safe', 'wound', 'safe', 'skull', 'safe', 'wound',
  'safe', 'wound', 'safe', 'skull', 'safe', 'wound'
];

export function rollKaboomD12() {
  const faceIndex = Math.floor(Math.random() * 12);
  const typeId = KU_D12_FACES[faceIndex];
  return { faceIndex, ...KU_D12_FACE_TYPES[typeId] };
}

/**
 * Builds the 50-card official Kaboom Universe deck separated into:
 * - safePool (41 playable cards: 20 Dinos, 15 Actions, 6 Deflect Shields)
 * - meteorPool (8 Meteor Shower cards)
 * - kaboomCard (1 ¡KABOOM! asteroid card placed secretly in the bottom half)
 */
export function buildKaboomUniversePools() {
  let uid = 1;
  const make = (def) => ({ ...def, uid: `ku-${uid++}` });

  const safePool = [];
  // 20 Dinosaurs (4 of each of the 5 species)
  for (const dino of Object.values(KU_DINOS)) {
    for (let i = 0; i < 4; i++) safePool.push(make(dino));
  }
  // 15 Authentic Action Cards (5 Laser, 5 Abduct, 5 Medkit)
  for (const action of Object.values(KU_ACTIONS)) {
    for (let i = 0; i < 5; i++) safePool.push(make(action));
  }
  // 6 Reaction Deflect Shields
  for (let i = 0; i < 6; i++) safePool.push(make(KU_REACTIONS.react_deflect));

  // 8 Meteor Shower Cards
  const meteorPool = [];
  for (let i = 0; i < 8; i++) meteorPool.push(make(KU_EVENTS.meteor));

  // 1 ¡KABOOM! Card (placed secretly in the bottom half of the deck)
  const kaboomCard = make(KU_EVENTS.kaboom);

  return { safePool, meteorPool, kaboomCard };
}

/**
 * Official Kroom Kréditos scoring for a player's teleport platform:
 * - +1 Krédito per rescued dinosaur
 * - +1 Krédito per unique species
 * - +2 Kréditos per pair of the same species
 * - +3 Kréditos bonus if all 5 different species were rescued!
 */
export function scoreKaboomPlatform(platform = []) {
  const counts = {};
  for (const d of platform) {
    const key = d.species || d.id;
    counts[key] = (counts[key] || 0) + 1;
  }
  const dinoCount = platform.length;
  const uniqueSpecies = Object.keys(counts).length;
  let pairs = 0;
  for (const c of Object.values(counts)) {
    pairs += Math.floor(c / 2);
  }
  const fullSetBonus = uniqueSpecies >= 5 ? 3 : 0;
  const total = dinoCount + uniqueSpecies + pairs * 2 + fullSetBonus;

  return {
    total,
    dinoCount,
    uniqueSpecies,
    pairs,
    fullSetBonus
  };
}
