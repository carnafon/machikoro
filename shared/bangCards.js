/**
 * Bang! — Supports BOTH Official Card Mode ('cards') AND Dice Game Mode ('dice')!
 * Mode is selectable in Lobby / Waiting Room before starting the match.
 */

export const BANG_ROLES = {
  sheriff: {
    id: 'sheriff',
    name: 'Sheriff',
    emoji: '⭐',
    color: '#facc15',
    goal: 'Elimina a todos los Forajidos y al Renegado.',
    diceGoal: 'Elimina a todos los Forajidos y al Renegado.'
  },
  deputy: {
    id: 'deputy',
    name: 'Alguacil',
    emoji: '🛡️',
    color: '#38bdf8',
    goal: 'Protege al Sheriff y elimina a Forajidos y Renegado.',
    diceGoal: 'Protege al Sheriff y elimina a Forajidos y Renegado.'
  },
  outlaw: {
    id: 'outlaw',
    name: 'Forajido',
    emoji: '🤠',
    color: '#ef4444',
    goal: '¡Elimina al Sheriff! (+3 cartas al matar a otro Forajido).',
    diceGoal: '¡Elimina al Sheriff para ganar con los Forajidos!'
  },
  renegade: {
    id: 'renegade',
    name: 'Renegado',
    emoji: '🦂',
    color: '#a855f7',
    goal: 'Sé el último pistolero con vida en pie.',
    diceGoal: 'Sé el último pistolero con vida en pie.'
  }
};

export const BANG_CHARACTERS = [
  {
    id: 'willy',
    name: 'Willy el Niño',
    hp: 4,
    diceHp: 8,
    emoji: '🔫',
    power: 'Puede jugar cualquier número de cartas ¡BANG! por turno.',
    dicePower: 'Solo necesitas 2 dados de Gatling (en lugar de 3) para activar la Ametralladora Gatling (1 vez por turno).'
  },
  {
    id: 'bart',
    name: 'Bart Cassidy',
    hp: 4,
    diceHp: 8,
    emoji: '🃏',
    power: 'Cada vez que pierde 1 vida, roba 1 carta del mazo.',
    dicePower: 'Cuando recibes daño por disparos o Gatling, puedes coger 1 Flecha en vez de perder 1❤️ (nunca la última flecha ni contra Indios o Dinamita).'
  },
  {
    id: 'calamity',
    name: 'Calamity Janet',
    hp: 4,
    diceHp: 8,
    emoji: '🎯',
    power: 'Puede usar ¡Fallaste! como ¡BANG! y viceversa.',
    dicePower: 'Puedes usar los dados de Disparo 🎯1 como 🎯2 y viceversa.'
  },
  {
    id: 'paul',
    name: 'Paul Regret',
    hp: 3,
    diceHp: 9,
    emoji: '🐎',
    power: 'Los demás te ven siempre a +1 de distancia.',
    dicePower: 'Nunca pierdes puntos de vida por la Ametralladora Gatling de otros jugadores.'
  },
  {
    id: 'rose',
    name: 'Rose Doolan',
    hp: 4,
    diceHp: 9,
    emoji: '🔭',
    power: 'Ves a todos los demás a -1 de distancia.',
    dicePower: 'Puedes disparar con 🎯1 y 🎯2 a un jugador sentado 1 posición más lejos (🎯1 alcanza dist. 1 o 2; 🎯2 alcanza dist. 2 o 3).'
  },
  {
    id: 'slab',
    name: 'Slab el Asesino',
    hp: 4,
    diceHp: 8,
    emoji: '💀',
    power: 'Sus disparos hacen 2 de daño si el rival no esquiva.',
    dicePower: 'Una vez por turno, puedes gastar 1 dado de Cerveza 🍺 para doblar el daño (2❤️) de un disparo 🎯1 o 🎯2 (esa Cerveza no cura).'
  },
  {
    id: 'suzy',
    name: 'Suzy Lafayette',
    hp: 4,
    diceHp: 8,
    emoji: '💃',
    power: 'Cuando se queda sin cartas en mano, roba 1 carta al instante.',
    dicePower: 'Si terminas tus tiradas sin ningún dado de disparo (🎯1 ni 🎯2), recuperas +2❤️.'
  }
];

export function getBangCharacterForMode(char, mode = 'cards') {
  if (!char) return null;
  const isDice = mode === 'dice';
  return {
    ...char,
    hp: isDice ? char.diceHp ?? char.hp + 4 : char.hp,
    power: isDice ? char.dicePower ?? char.power : char.power
  };
}

export function getBangRoleForMode(roleId, mode = 'cards') {
  const r = BANG_ROLES[roleId];
  if (!r) return null;
  return {
    ...r,
    goal: mode === 'dice' ? r.diceGoal || r.goal : r.goal
  };
}

export const BANG_DICE_FACES = ['arrow', 'dynamite', 'bull1', 'bull2', 'beer', 'gatling'];

export const BANG_DICE_INFO = {
  arrow: { id: 'arrow', label: 'Flecha', icon: '🏹', desc: 'Coge 1 flecha india inmediatamente (al acabarse las 9, ataque indio!).', color: '#fb923c' },
  dynamite: { id: 'dynamite', label: 'Dinamita', icon: '🧨', desc: 'Queda bloqueada. ¡3 dinamitas = -1❤️ y fin de tiradas!', color: '#ef4444' },
  bull1: { id: 'bull1', label: 'Disparo 1', icon: '🎯1', desc: 'Dispara a un jugador a distancia 1 (vecino).', color: '#facc15' },
  bull2: { id: 'bull2', label: 'Disparo 2', icon: '🎯2', desc: 'Dispara a un jugador a distancia 2.', color: '#f59e0b' },
  beer: { id: 'beer', label: 'Cerveza', icon: '🍺', desc: 'Cura +1❤️ a ti o a otro jugador.', color: '#4ade80' },
  gatling: { id: 'gatling', label: 'Gatling', icon: '💥', desc: 'Con 3 Gatling: 1 daño a todos los demás y sueltas tus flechas.', color: '#38bdf8' }
};

export function getBangRolesForCount(n) {
  if (n <= 3) return ['sheriff', 'outlaw', 'renegade'];
  if (n === 4) return ['sheriff', 'outlaw', 'outlaw', 'renegade'];
  if (n === 5) return ['sheriff', 'deputy', 'outlaw', 'outlaw', 'renegade'];
  if (n === 6) return ['sheriff', 'deputy', 'outlaw', 'outlaw', 'outlaw', 'renegade'];
  return ['sheriff', 'deputy', 'deputy', 'outlaw', 'outlaw', 'outlaw', 'renegade'];
}

export function buildBangCardDeck() {
  const deck = [];
  let uid = 1;
  const push = (card, count) => {
    for (let i = 0; i < count; i++) deck.push({ uid: `bg-${uid++}`, ...card });
  };

  push({ id: 'bang', name: '¡BANG!', kind: 'action', needsTarget: true, emoji: '🔫', desc: 'Dispara a un rival dentro de tu alcance.' }, 25);
  push({ id: 'missed', name: '¡Fallaste!', kind: 'defense', emoji: '💨', desc: 'Esquiva automáticamente un ¡BANG! recibido.' }, 12);
  push({ id: 'beer', name: 'Cerveza', kind: 'action', emoji: '🍺', desc: 'Recuperas +1 punto de vida.' }, 6);
  push({ id: 'saloon', name: 'Saloon', kind: 'action', emoji: '🍻', desc: 'Todos los pistoleros vivos recuperan +1❤️.' }, 2);
  push({ id: 'stagecoach', name: 'Diligencia', kind: 'action', emoji: '🐎', desc: 'Robas 2 cartas del mazo.' }, 3);
  push({ id: 'wells_fargo', name: 'Wells Fargo', kind: 'action', emoji: '💰', desc: 'Robas 3 cartas del mazo.' }, 2);
  push({ id: 'gatling', name: 'Ametralladora Gatling', kind: 'action', emoji: '💥', desc: 'Dispara a TODOS los demás jugadores (esquivable con ¡Fallaste!).' }, 2);
  push({ id: 'indians', name: '¡Indios!', kind: 'action', emoji: '🏹', desc: 'Todos los demás pierden 1❤️ salvo que descarten un ¡BANG!.' }, 3);
  push({ id: 'panic', name: '¡Pánico!', kind: 'action', needsTarget: true, maxRange: 1, emoji: '🫳', desc: 'Roba 1 carta al azar de un vecino a distancia 1.' }, 4);
  push({ id: 'cat_balou', name: 'Cat Balou', kind: 'action', needsTarget: true, emoji: '💣', desc: 'Obliga a cualquier rival a descartar 1 carta.' }, 4);
  push({ id: 'duel', name: 'Duelo', kind: 'action', needsTarget: true, emoji: '🤠', desc: 'Retas a un rival: si no tiene ¡BANG! pierde 1❤️.' }, 3);

  // Blue equipment cards
  push({ id: 'barrel', name: 'Barril', kind: 'equip', slot: 'barrel', emoji: '🛢️', desc: '50 % de probabilidad de esquivar cualquier disparo automáticamente.' }, 2);
  push({ id: 'mustang', name: 'Mustang', kind: 'equip', slot: 'horse', emoji: '🐴', desc: 'Los demás te ven a +1 de distancia.' }, 2);
  push({ id: 'scope', name: 'Mira Telescópica', kind: 'equip', slot: 'scope', emoji: '🔭', desc: 'Ves a todos los rivales a -1 de distancia.' }, 2);
  push({ id: 'volcanic', name: 'Volcanic (Alcance 1)', kind: 'weapon', range: 1, unlimitedBang: true, emoji: '🔫', desc: 'Puedes jugar tantos ¡BANG! como quieras por turno.' }, 2);
  push({ id: 'schofield', name: 'Schofield (Alcance 2)', kind: 'weapon', range: 2, emoji: '🔫', desc: 'Aumenta tu alcance de disparo a 2.' }, 3);
  push({ id: 'remington', name: 'Remington (Alcance 3)', kind: 'weapon', range: 3, emoji: '🔫', desc: 'Aumenta tu alcance de disparo a 3.' }, 2);
  push({ id: 'winchester', name: 'Winchester (Alcance 5)', kind: 'weapon', range: 5, emoji: '🎯', desc: 'Alcance masivo de 5 para francotiradores.' }, 1);

  return deck;
}
