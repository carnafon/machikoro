/**
 * Little Tavern — Shared Fantasy Clans, Tip Scoring Engine, Event Scrolls, and 3D Tavern Layout.
 * Scoring helper is shared identically between Server and Client for live tip previews!
 */

export const TAVERN_TARGET_COINS = 25;
export const TAVERN_STARTING_COINS = 3;
export const TAVERN_SEATS_PER_TABLE = 4;

export const TAVERN_CLANS = {
  elf: {
    id: 'elf',
    name: 'Elfo',
    emoji: '🧝',
    color: '#22c55e',
    bg: '#14532d',
    copies: 9,
    shortTip: '+1 por Elfo en tu mesa',
    desc: 'Deja +1🪙 por cada Elfo sentado en tu mesa (hasta +4🪙 c/u).'
  },
  dwarf: {
    id: 'dwarf',
    name: 'Enano',
    emoji: '⛏️',
    color: '#f97316',
    bg: '#7c2d12',
    copies: 8,
    shortTip: '+1 por clan distinto (0 si otro Enano)',
    desc: 'Deja +1🪙 por cada clan distinto en tu mesa, pero 0🪙 si hay otro Enano.'
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    emoji: '👺',
    color: '#ef4444',
    bg: '#7f1d1d',
    copies: 9,
    shortTip: '-2🪙 (o +3🪙 con Billy)',
    desc: '¡Tacaño! Resta -2🪙 salvo que esté Billy Billy en tu mesa (+3🪙).'
  },
  billy: {
    id: 'billy',
    name: 'Billy Billy',
    emoji: '👑',
    color: '#facc15',
    bg: '#713f12',
    copies: 3,
    shortTip: '+2🪙 y Goblins valen +3🪙',
    desc: 'Rey Goblin: deja +2🪙 y hace que todos tus Goblins pasen de -2🪙 a +3🪙.'
  },
  noble: {
    id: 'noble',
    name: 'Noble',
    emoji: '🎩',
    color: '#c084fc',
    bg: '#581c87',
    copies: 6,
    shortTip: '+5🪙 si único Noble (-1🪙 si hay otro)',
    desc: 'Deja +5🪙 si es el ÚNICO Noble en toda la taberna; si hay otro, resta -1🪙.'
  },
  romantic: {
    id: 'romantic',
    name: 'Romántico',
    emoji: '💘',
    color: '#f472b6',
    bg: '#831843',
    copies: 5,
    shortTip: '+5🪙 en pareja (0 solo)',
    desc: 'Deja 0🪙 si está solo, pero +5🪙 c/u si hay 2 o más Románticos en tu mesa.'
  },
  witch: {
    id: 'witch',
    name: 'Bruja',
    emoji: '🧙‍♀️',
    color: '#a855f7',
    bg: '#3b0764',
    copies: 6,
    shortTip: '+1 por Bruja en TODA la taberna',
    desc: 'Deja +1🪙 por cada Bruja sentada en cualquier mesa de la taberna.'
  },
  adventurer: {
    id: 'adventurer',
    name: 'Aventurero',
    emoji: '⚔️',
    color: '#38bdf8',
    bg: '#0c4a6e',
    copies: 6,
    shortTip: '+3🪙 garantizados',
    desc: 'Cliente fiel: siempre deja +3🪙 sin importar con quién se siente.'
  }
};

export const TAVERN_EVENTS = {
  kick_guest: {
    id: 'kick_guest',
    name: '¡A la Calle!',
    emoji: '🚪',
    cost: 1,
    targetType: 'own_guest',
    desc: 'Expulsa a 1 cliente de tu mesa al descarte (ideal para librarte de un Goblin).'
  },
  swap_guests: {
    id: 'swap_guests',
    name: '¡Cambio de Silla!',
    emoji: '🔄',
    cost: 1,
    targetType: 'swap_own_and_rival',
    desc: 'Intercambia 1 cliente de tu mesa por 1 cliente de cualquier mesa rival.'
  },
  steal_guest: {
    id: 'steal_guest',
    name: '¡Invita la Casa!',
    emoji: '🎁',
    cost: 1,
    targetType: 'rival_guest_to_me',
    desc: 'Atrae a 1 cliente de una mesa rival hacia una silla libre de tu mesa.'
  },
  shove_guest: {
    id: 'shove_guest',
    name: '¡Trifulca!',
    emoji: '🌪️',
    cost: 1,
    targetType: 'own_guest_to_rival',
    desc: 'Empuja 1 cliente de tu mesa a una silla libre de una mesa rival.'
  },
  round_bonus: {
    id: 'round_bonus',
    name: '¡Ronda General!',
    emoji: '🍻',
    cost: 1,
    targetType: 'instant',
    desc: 'Cobra +1🪙 al instante por cada cliente que ya esté sentado en tu mesa.'
  }
};

export const TAVERN_SEAT_COLORS = [
  '#10b981', // Esmeralda
  '#f59e0b', // Ámbar
  '#38bdf8', // Azul
  '#ec4899', // Magenta
  '#a855f7'  // Violeta
];

/**
 * Computes exact tip breakdown for every guest seated at `tableGuests` given `allTables` in the tavern.
 * Returns { total, perGuest: number[] }.
 */
export function calculateTableTips(tableGuests, allTables) {
  const totalNoblesInTavern = allTables.reduce(
    (acc, tbl) => acc + tbl.filter((g) => g.clanId === 'noble').length,
    0
  );
  const totalWitchesInTavern = allTables.reduce(
    (acc, tbl) => acc + tbl.filter((g) => g.clanId === 'witch').length,
    0
  );

  const elvesHere = tableGuests.filter((g) => g.clanId === 'elf').length;
  const dwarvesHere = tableGuests.filter((g) => g.clanId === 'dwarf').length;
  const romanticsHere = tableGuests.filter((g) => g.clanId === 'romantic').length;
  const hasBillyHere = tableGuests.some((g) => g.clanId === 'billy');
  const uniqueClansHere = new Set(tableGuests.map((g) => g.clanId)).size;

  const perGuest = tableGuests.map((guest) => {
    switch (guest.clanId) {
      case 'elf':
        return elvesHere;
      case 'dwarf':
        return dwarvesHere > 1 ? 0 : uniqueClansHere;
      case 'goblin':
        return hasBillyHere ? 3 : -2;
      case 'billy':
        return 2;
      case 'noble':
        return totalNoblesInTavern === 1 ? 5 : -1;
      case 'romantic':
        return romanticsHere >= 2 ? 5 : 0;
      case 'witch':
        return totalWitchesInTavern;
      case 'adventurer':
        return 3;
      default:
        return 0;
    }
  });

  const total = perGuest.reduce((a, b) => a + b, 0);
  return { total, perGuest };
}

/**
 * Circular 3D coordinates for 2–5 round oak tavern tables around the central bar/hearth.
 */
export function getTavernTableTransforms(playerCount) {
  const n = Math.max(2, Math.min(5, playerCount));
  const radius = 15.2;
  const tables = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    tables.push({
      seatIndex: i,
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
      rotY: angle
    });
  }
  return tables;
}
