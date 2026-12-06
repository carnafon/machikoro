/**
 * Official Machi Koro 2 Card Definitions:
 * - Low Deck (1–6 Establishments)
 * - High Deck (7–12 Establishments)
 * - Landmarks Deck (20 Unique Landmarks with 1st / 2nd / 3rd tiered costs)
 */

export const CARD_COLORS = {
  blue: { id: 'blue', label: 'Industria Primaria', hex: '#2563eb', soft: '#3b82f6', triggerText: 'Turno de cualquiera' },
  green: { id: 'green', label: 'Comercio / Fábrica', hex: '#16a34a', soft: '#22c55e', triggerText: 'Solo tu turno' },
  red: { id: 'red', label: 'Restaurante', hex: '#dc2626', soft: '#ef4444', triggerText: 'Turno de rivales' },
  purple: { id: 'purple', label: 'Gran Establecimiento', hex: '#9333ea', soft: '#a855f7', triggerText: 'Solo tu turno' },
  landmark: { id: 'landmark', label: 'Monumento', hex: '#d97706', soft: '#f59e0b', triggerText: 'Efecto especial' }
};

export const ICONS = {
  wheat: { id: 'wheat', emoji: '🌾', label: 'Cultivo' },
  bread: { id: 'bread', emoji: '🍞', label: 'Comercio' },
  cup: { id: 'cup', emoji: '☕', label: 'Restaurante' },
  gear: { id: 'gear', emoji: '⚙️', label: 'Recurso' },
  factory: { id: 'factory', emoji: '🏭', label: 'Fábrica' },
  tower: { id: 'tower', emoji: '🏢', label: 'Corporativo' },
  landmark: { id: 'landmark', emoji: '🏛️', label: 'Monumento' }
};

export const ESTABLISHMENTS = {
  // === MAZO 1–6 ===
  wheat_field: {
    id: 'wheat_field',
    deck: 'low',
    name: 'Campo de Trigo',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌾',
    cost: 1,
    rolls: [1],
    copies: 5,
    effect: { type: 'bank_gain', amount: 1 },
    desc: 'Recibe 1 moneda de la banca en el turno de cualquier jugador.'
  },
  sushi_bar: {
    id: 'sushi_bar',
    deck: 'low',
    name: 'Bar de Sushi',
    color: 'red',
    icon: 'cup',
    emoji: '🍣',
    cost: 2,
    rolls: [1],
    copies: 4,
    effect: { type: 'steal_active', amount: 3 },
    desc: 'Roba 3 monedas al jugador que sacó el 1.'
  },
  bakery: {
    id: 'bakery',
    deck: 'low',
    name: 'Panadería',
    color: 'green',
    icon: 'bread',
    emoji: '🥐',
    cost: 1,
    rolls: [2, 3],
    copies: 5,
    effect: { type: 'bank_gain', amount: 2 },
    desc: 'Recibe 2 monedas de la banca en tu turno.'
  },
  cafe: {
    id: 'cafe',
    deck: 'low',
    name: 'Cafetería',
    color: 'red',
    icon: 'cup',
    emoji: '☕',
    cost: 2,
    rolls: [3],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó el 3.'
  },
  flower_garden: {
    id: 'flower_garden',
    deck: 'low',
    name: 'Jardín de Flores',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌷',
    cost: 2,
    rolls: [4],
    copies: 5,
    effect: { type: 'bank_gain', amount: 1 },
    desc: 'Recibe 1 moneda de la banca en el turno de cualquiera.'
  },
  convenience_store: {
    id: 'convenience_store',
    deck: 'low',
    name: 'Tienda 24h',
    color: 'green',
    icon: 'bread',
    emoji: '🏪',
    cost: 2,
    rolls: [4],
    copies: 4,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en tu turno.'
  },
  forest: {
    id: 'forest',
    deck: 'low',
    name: 'Bosque',
    color: 'blue',
    icon: 'gear',
    emoji: '🌲',
    cost: 3,
    rolls: [5],
    copies: 5,
    effect: { type: 'bank_gain', amount: 1 },
    desc: 'Recibe 1 moneda de la banca en el turno de cualquiera.'
  },
  corn_field: {
    id: 'corn_field',
    deck: 'low',
    name: 'Maizal',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌽',
    cost: 2,
    rolls: [5, 6],
    copies: 4,
    effect: { type: 'bank_gain', amount: 1 },
    desc: 'Recibe 1 moneda de la banca en el turno de cualquiera.'
  },
  flower_shop: {
    id: 'flower_shop',
    deck: 'low',
    name: 'Floristería',
    color: 'green',
    icon: 'bread',
    emoji: '💐',
    cost: 3,
    rolls: [6],
    copies: 4,
    effect: { type: 'per_card_id', targetCardId: 'flower_garden', amount: 3 },
    desc: 'Recibe 3 monedas por cada Jardín de Flores tuyo (en tu turno).'
  },
  stadium: {
    id: 'stadium',
    deck: 'low',
    name: 'Estadio',
    color: 'purple',
    icon: 'tower',
    emoji: '🏟️',
    cost: 6,
    rolls: [6],
    copies: 3,
    effect: { type: 'steal_all', amount: 2 },
    desc: 'Cobra 2 monedas a CADA jugador rival (en tu turno).'
  },
  business_center: {
    id: 'business_center',
    deck: 'low',
    name: 'Centro de Negocios',
    color: 'purple',
    icon: 'tower',
    emoji: '💼',
    cost: 6,
    rolls: [6],
    copies: 3,
    effect: { type: 'swap_establishment' },
    desc: 'Intercambia 1 establecimiento tuyo por 1 de un rival (en tu turno).'
  },

  // === MAZO 7–12 ===
  vineyard: {
    id: 'vineyard',
    deck: 'high',
    name: 'Viñedo',
    color: 'blue',
    icon: 'wheat',
    emoji: '🍇',
    cost: 3,
    rolls: [7],
    copies: 5,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en el turno de cualquiera.'
  },
  hamburger_stand: {
    id: 'hamburger_stand',
    deck: 'high',
    name: 'Hamburguesería',
    color: 'red',
    icon: 'cup',
    emoji: '🍔',
    cost: 1,
    rolls: [8],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó el 8.'
  },
  furniture_factory: {
    id: 'furniture_factory',
    deck: 'high',
    name: 'Fábrica de Muebles',
    color: 'green',
    icon: 'factory',
    emoji: '🪑',
    cost: 3,
    rolls: [8],
    copies: 4,
    effect: { type: 'per_icon', targetIcon: 'gear', amount: 3 },
    desc: 'Recibe 3 monedas por cada carta ⚙️ (Bosque/Mina) tuya.'
  },
  winery: {
    id: 'winery',
    deck: 'high',
    name: 'Bodega',
    color: 'green',
    icon: 'factory',
    emoji: '🍷',
    cost: 3,
    rolls: [9],
    copies: 4,
    effect: { type: 'per_card_id', targetCardId: 'vineyard', amount: 6 },
    desc: 'Recibe 6 monedas por cada Viñedo tuyo (en tu turno).'
  },
  family_restaurant: {
    id: 'family_restaurant',
    deck: 'high',
    name: 'Restaurante Familiar',
    color: 'red',
    icon: 'cup',
    emoji: '🍽️',
    cost: 3,
    rolls: [9, 10],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó 9 o 10.'
  },
  mine: {
    id: 'mine',
    deck: 'high',
    name: 'Mina',
    color: 'blue',
    icon: 'gear',
    emoji: '⛏️',
    cost: 5,
    rolls: [9, 10],
    copies: 4,
    effect: { type: 'bank_gain', amount: 5 },
    desc: 'Recibe 5 monedas de la banca en el turno de cualquiera.'
  },
  apple_orchard: {
    id: 'apple_orchard',
    deck: 'high',
    name: 'Manzanal',
    color: 'blue',
    icon: 'wheat',
    emoji: '🍎',
    cost: 3,
    rolls: [10],
    copies: 5,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en el turno de cualquiera.'
  },
  fruit_market: {
    id: 'fruit_market',
    deck: 'high',
    name: 'Mercado de Frutas',
    color: 'green',
    icon: 'factory',
    emoji: '🧺',
    cost: 3,
    rolls: [11, 12],
    copies: 4,
    effect: { type: 'per_icon', targetIcon: 'wheat', amount: 2 },
    desc: 'Recibe 2 monedas por cada carta 🌾 tuya (en tu turno).'
  },
  food_warehouse: {
    id: 'food_warehouse',
    deck: 'high',
    name: 'Almacén Alimentos',
    color: 'green',
    icon: 'factory',
    emoji: '📦',
    cost: 4,
    rolls: [11, 12],
    copies: 4,
    effect: { type: 'per_icon', targetIcon: 'cup', amount: 2 },
    desc: 'Recibe 2 monedas por cada Restaurante ☕ tuyo (en tu turno).'
  },
  shopping_district: {
    id: 'shopping_district',
    deck: 'high',
    name: 'Distrito Comercial',
    color: 'purple',
    icon: 'tower',
    emoji: '🏬',
    cost: 6,
    rolls: [12],
    copies: 3,
    effect: { type: 'bank_gain_doubles_bonus', amount: 5, doublesBonus: 5 },
    desc: 'Recibe 5 monedas en tu turno (+5 extra si sacaste dobles).'
  }
};

export const LANDMARKS = {
  launch_pad: {
    id: 'launch_pad',
    name: 'Plataforma Espacial',
    emoji: '🚀',
    costs: [45, 38, 22],
    scope: 'instant',
    desc: '¡VICTORIA INMEDIATA! Ganas la partida al instante al construirla.'
  },
  amusement_park: {
    id: 'amusement_park',
    name: 'Parque de Atracciones',
    emoji: '🎡',
    costs: [12, 16, 22],
    scope: 'global',
    desc: 'Todos: si sacas dobles en los dados, juegas un turno extra.'
  },
  radio_tower: {
    id: 'radio_tower',
    name: 'Torre de Radio',
    emoji: '📡',
    costs: [12, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: una vez por turno puedes relanzar tus dados.'
  },
  airport: {
    id: 'airport',
    name: 'Aeropuerto',
    emoji: '✈️',
    costs: [10, 16, 22],
    scope: 'global',
    desc: 'Todos: si no construyes nada en tu turno, cobras 5 monedas.'
  },
  shopping_mall: {
    id: 'shopping_mall',
    name: 'Centro Comercial',
    emoji: '🛍️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas con 🍞 o ☕ producen +1 moneda extra.'
  },
  farmers_market: {
    id: 'farmers_market',
    name: 'Mercado Agrícola',
    emoji: '🚜',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas de cultivo 🌾 producen +1 moneda extra.'
  },
  forge: {
    id: 'forge',
    name: 'Forja Industrial',
    emoji: '⚒️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas de recurso ⚙️ o fábrica 🏭 dan +1 moneda extra.'
  },
  charterhouse: {
    id: 'charterhouse',
    name: 'Casa Beneficencia',
    emoji: '🏡',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: si tiras 2 dados y no cobras nada, recibes 3 monedas.'
  },
  french_restaurant: {
    id: 'french_restaurant',
    name: 'Bistró Francés',
    emoji: '🍷',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: los restaurantes rojos ☕ roban +1 moneda adicional.'
  },
  observatory: {
    id: 'observatory',
    name: 'Observatorio',
    emoji: '🔭',
    costs: [12, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: cada vez que saques 10, 11 o 12 ganas +5 monedas extra.'
  },
  tv_station: {
    id: 'tv_station',
    name: 'Estación de TV',
    emoji: '📺',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirla: robas 5 monedas al rival con más dinero.'
  },
  museum: {
    id: 'museum',
    name: 'Museo Nacional',
    emoji: '🏛️',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: recibes 3 monedas por cada monumento ya construido.'
  },
  park: {
    id: 'park',
    name: 'Parque Central',
    emoji: '🌳',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: todas las monedas de los jugadores se reparten por igual.'
  },
  publisher: {
    id: 'publisher',
    name: 'Editorial',
    emoji: '📰',
    costs: [10, 16, 22],
    scope: 'instant',
    desc: 'Al construirla: cada rival te paga 1 moneda por cada 🍞 o ☕ que tenga.'
  },
  loan_office: {
    id: 'loan_office',
    name: 'Oficina Préstamos',
    emoji: '🏦',
    costs: [10, 14, 22],
    scope: 'instant',
    desc: 'Al construirla: recibes un bono instantáneo de +6 monedas.'
  },
  tech_startup: {
    id: 'tech_startup',
    name: 'Startup Tech',
    emoji: '💡',
    costs: [10, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: al final de cada turno propio recibes +2 monedas pasivas.'
  },
  temple: {
    id: 'temple',
    name: 'Templo Antiguo',
    emoji: '⛩️',
    costs: [12, 16, 22],
    scope: 'global',
    desc: 'Todos: cuando sacas dobles, cada rival te entrega 1 moneda.'
  },
  soda_plant: {
    id: 'soda_plant',
    name: 'Planta Refrescos',
    emoji: '🥤',
    costs: [10, 16, 22],
    scope: 'global',
    desc: 'Todos: al sacar 7 o más, cobras +1 moneda por cada ☕ que tengas.'
  },
  exhibit_hall: {
    id: 'exhibit_hall',
    name: 'Sala Exposiciones',
    emoji: '🖼️',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirla: cobras 2 monedas por cada establecimiento distinto que tengas.'
  },
  city_hall: {
    id: 'city_hall',
    name: 'Ayuntamiento',
    emoji: '⚖️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: si llegas con 0 monedas a la fase de compra, recibes +2 monedas extra.'
  }
};

export function getLandmarkCost(landmarkId, ownedLandmarkCount) {
  const lm = LANDMARKS[landmarkId];
  if (!lm) return 999;
  const idx = Math.max(0, Math.min(2, ownedLandmarkCount));
  return lm.costs[idx];
}

export function formatRolls(rolls) {
  if (!rolls || rolls.length === 0) return '';
  if (rolls.length === 1) return String(rolls[0]);
  return `${rolls[0]}–${rolls[rolls.length - 1]}`;
}
