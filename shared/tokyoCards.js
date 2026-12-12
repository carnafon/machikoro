/**
 * King of Tokyo — Monsters, Dice Faces & 28 Power Cards (Keep & Discard).
 * Official rules: 2–6 monsters, 20 Victory Points OR Last Monster Standing!
 */

export const TOKYO_TARGET_VP = 20;
export const TOKYO_DEFAULT_MAX_HP = 10;

export const TOKYO_DICE_FACES = ['1', '2', '3', 'claw', 'heart', 'energy'];

export const TOKYO_FACE_INFO = {
  '1': { id: '1', label: '1', icon: '1️⃣', desc: 'Tres "1" = +1⭐ (+1 por extra)', color: '#cbd5e1' },
  '2': { id: '2', label: '2', icon: '2️⃣', desc: 'Tres "2" = +2⭐ (+1 por extra)', color: '#93c5fd' },
  '3': { id: '3', label: '3', icon: '3️⃣', desc: 'Tres "3" = +3⭐ (+1 por extra)', color: '#fde047' },
  claw: { id: 'claw', label: 'Garra', icon: '🐾', desc: '1 daño a monstruos en la zona opuesta', color: '#f87171' },
  heart: { id: 'heart', label: 'Corazón', icon: '❤️', desc: '+1 Vida (solo fuera de Tokio)', color: '#f472b6' },
  energy: { id: 'energy', label: 'Energía', icon: '⚡', desc: '+1 cubo de Energía verde', color: '#4ade80' }
};

export const TOKYO_MONSTERS = [
  {
    id: 'gigazaur',
    name: 'Gigazaur',
    emoji: '🦖',
    color: '#22c55e',
    accent: '#86efac',
    tagline: 'El rey lagarto radiactivo de la Bahía'
  },
  {
    id: 'king',
    name: 'The King',
    emoji: '🦍',
    color: '#f59e0b',
    accent: '#fde68a',
    tagline: 'El coloso coronado de los rascacielos'
  },
  {
    id: 'mekadragon',
    name: 'Meka Dragon',
    emoji: '🐉',
    color: '#ef4444',
    accent: '#fca5a5',
    tagline: 'Dragón cibernético con aliento de plasma'
  },
  {
    id: 'cyberkitty',
    name: 'Cyber Kitty',
    emoji: '🐱',
    color: '#ec4899',
    accent: '#f9a8d4',
    tagline: 'Felino mecha con garras láser neón'
  },
  {
    id: 'spacepenguin',
    name: 'Space Penguin',
    emoji: '🐧',
    color: '#38bdf8',
    accent: '#bae6fd',
    tagline: 'Invasor ártico con jetpack orbital'
  },
  {
    id: 'alienoid',
    name: 'Alienoid',
    emoji: '👽',
    color: '#a855f7',
    accent: '#d8b4fe',
    tagline: 'Conquistador intergaláctico de mente colmena'
  }
];

export const TOKYO_POWER_CARDS = [
  // === DISCARD (EFECTO INMEDIATO) ===
  {
    id: 'corner_store',
    name: 'Tienda de Esquina',
    cost: 3,
    type: 'discard',
    icon: '🏪',
    desc: 'Ganas +1 ⭐ inmediatamente.'
  },
  {
    id: 'commuter_train',
    name: 'Tren de Cercanías',
    cost: 4,
    type: 'discard',
    icon: '🚆',
    desc: 'Ganas +2 ⭐ inmediatamente.'
  },
  {
    id: 'apartment_building',
    name: 'Edificio de Apartamentos',
    cost: 5,
    type: 'discard',
    icon: '🏢',
    desc: 'Ganas +3 ⭐ inmediatamente.'
  },
  {
    id: 'skyscraper',
    name: 'Rascacielos',
    cost: 6,
    type: 'discard',
    icon: '🏙️',
    desc: 'Ganas +4 ⭐ inmediatamente.'
  },
  {
    id: 'heal',
    name: 'Curación Express',
    cost: 3,
    type: 'discard',
    icon: '💉',
    desc: 'Recuperas +2 ❤️ (funciona incluso dentro de Tokio).'
  },
  {
    id: 'nuclear_power_plant',
    name: 'Central Nuclear',
    cost: 6,
    type: 'discard',
    icon: '☢️',
    desc: 'Ganas +2 ⭐ y recuperas +3 ❤️ (incluso en Tokio).'
  },
  {
    id: 'national_guard',
    name: 'Guardia Nacional',
    cost: 3,
    type: 'discard',
    icon: '🚁',
    desc: 'Ganas +2 ⭐, pero recibes 2 de daño.'
  },
  {
    id: 'jet_fighters',
    name: 'Cazas de Combate',
    cost: 5,
    type: 'discard',
    icon: '✈️',
    desc: 'Ganas +5 ⭐, pero recibes 4 de daño.'
  },
  {
    id: 'high_altitude_bombing',
    name: 'Bombardeo Aéreo',
    cost: 4,
    type: 'discard',
    icon: '💣',
    desc: 'Todos los monstruos (incluido tú) reciben 3 de daño.'
  },
  {
    id: 'gas_refinery',
    name: 'Refinería de Gas',
    cost: 6,
    type: 'discard',
    icon: '⛽',
    desc: 'Ganas +2 ⭐ y todos los demás monstruos reciben 3 de daño.'
  },
  {
    id: 'vast_storm',
    name: 'Tormenta Colosal',
    cost: 6,
    type: 'discard',
    icon: '⛈️',
    desc: 'Ganas +2 ⭐ y todos los rivales pierden la mitad de su ⚡.'
  },
  {
    id: 'evacuation_orders',
    name: 'Órdenes de Evacuación',
    cost: 7,
    type: 'discard',
    icon: '🚨',
    desc: 'Todos los demás monstruos pierden 5 ⭐.'
  },
  {
    id: 'frenzy',
    name: 'Frenesí Kaiju',
    cost: 7,
    type: 'discard',
    icon: '🔥',
    desc: '¡Al acabar este turno juegas un TURNO EXTRA inmediatamente!'
  },
  {
    id: 'tank',
    name: 'Escuadrón de Tanques',
    cost: 4,
    type: 'discard',
    icon: '🛡️',
    desc: 'Ganas +4 ⭐, pero recibes 3 de daño.'
  },

  // === KEEP (PODERES PERMANENTES) ===
  {
    id: 'acid_attack',
    name: 'Ataque Ácido',
    cost: 6,
    type: 'keep',
    icon: '🧪',
    desc: 'Añade +1 🐾 extra cada turno (incluso sin sacar garras).'
  },
  {
    id: 'spiked_tail',
    name: 'Cola con Púas',
    cost: 5,
    type: 'keep',
    icon: '🦔',
    desc: 'Si sacas al menos 1 🐾, haces +1 daño adicional.'
  },
  {
    id: 'armor_plating',
    name: 'Blindaje Pesado',
    cost: 4,
    type: 'keep',
    icon: '🦾',
    desc: 'Ignoras completamente cualquier golpe de exactamente 1 de daño.'
  },
  {
    id: 'extra_head',
    name: 'Cabeza Extra',
    cost: 7,
    type: 'keep',
    icon: '🐲',
    desc: 'Tiras +1 dado adicional cada turno (7 dados).'
  },
  {
    id: 'giant_brain',
    name: 'Cerebro Gigante',
    cost: 5,
    type: 'keep',
    icon: '🧠',
    desc: 'Tienes +1 relanzamiento extra en cada turno (4 tiradas).'
  },
  {
    id: 'urbavore',
    name: 'Urbávoro',
    cost: 4,
    type: 'keep',
    icon: '🌆',
    desc: '+1 ⭐ extra al empezar en Tokio y +1 🐾 al atacar desde Tokio.'
  },
  {
    id: 'alpha_monster',
    name: 'Monstruo Alfa',
    cost: 5,
    type: 'keep',
    icon: '👑',
    desc: 'Ganas +1 ⭐ cada vez que sacas al menos 1 🐾.'
  },
  {
    id: 'herbivore',
    name: 'Herbívoro',
    cost: 5,
    type: 'keep',
    icon: '🌿',
    desc: 'Ganas +1 ⭐ al final de tu turno si no dañaste a nadie.'
  },
  {
    id: 'energy_hoarder',
    name: 'Acaparador de Energía',
    cost: 3,
    type: 'keep',
    icon: '🔋',
    desc: 'Al final de tu turno ganas +1 ⭐ por cada 6 ⚡ que acumules.'
  },
  {
    id: 'friend_of_children',
    name: 'Amigo de los Niños',
    cost: 3,
    type: 'keep',
    icon: '🎈',
    desc: 'Cuando ganas ⚡ con los dados, obtienes +1 ⚡ adicional.'
  },
  {
    id: 'even_bigger',
    name: 'Aún Más Grande',
    cost: 4,
    type: 'keep',
    icon: '💪',
    desc: 'Tu vida máxima sube a 12 ❤️ y recuperas +2 ❤️ al comprarla.'
  },
  {
    id: 'solar_powered',
    name: 'Energía Solar',
    cost: 2,
    type: 'keep',
    icon: '☀️',
    desc: 'Al final de tu turno, si tienes 0 ⚡, ganas +1 ⚡.'
  },
  {
    id: 'jets',
    name: 'Propulsores Jet',
    cost: 5,
    type: 'keep',
    icon: '🚀',
    desc: 'No sufres daño cuando decides abandonar Tokio.'
  },
  {
    id: 'nova_breath',
    name: 'Aliento Nova',
    cost: 7,
    type: 'keep',
    icon: '☄️',
    desc: 'Tus 🐾 golpean a TODOS los demás monstruos, estén donde estén.'
  },
  {
    id: 'regeneration',
    name: 'Regeneración',
    cost: 4,
    type: 'keep',
    icon: '💚',
    desc: 'Cuando recuperas vida con ❤️, curas +1 ❤️ adicional.'
  },
  {
    id: 'complete_destruction',
    name: 'Destrucción Total',
    cost: 3,
    type: 'keep',
    icon: '💥',
    desc: 'Si sacas las 6 caras distintas (1,2,3,❤️,⚡,🐾), ganas +9 ⭐.'
  }
];

export const TOKYO_CARDS_BY_ID = Object.fromEntries(TOKYO_POWER_CARDS.map((c) => [c.id, c]));

/**
 * Seat positions around Tokyo Island (radius 17.5).
 * Center (0, 0) is Tokyo City; Tokyo Bay is at (7.2, 5.2).
 */
export function getTokyoSeatTransform(seatIndex, playerCount) {
  const n = Math.max(2, Math.min(6, playerCount));
  const angle = (seatIndex / n) * Math.PI * 2;
  const radius = 16.8;
  return {
    x: Math.sin(angle) * radius,
    z: Math.cos(angle) * radius,
    rotY: angle + Math.PI // face inward toward Tokyo!
  };
}
