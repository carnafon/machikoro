/**
 * Machi Bilbao — Official Machi Koro 2 Card & Monument Definitions rethemed to Bilbao & Bizkaia:
 * - Low Deck (1–6 Establishments)
 * - High Deck (7–12 Establishments)
 * - Landmarks Deck (20 Unique Bilbao Monuments with 1st / 2nd / 3rd tiered costs)
 */

export const CARD_COLORS = {
  blue: { id: 'blue', label: 'Primario / Baserri', hex: '#2563eb', soft: '#3b82f6', triggerText: 'Turno de cualquiera' },
  green: { id: 'green', label: 'Comercio / Industria', hex: '#16a34a', soft: '#22c55e', triggerText: 'Solo tu turno' },
  red: { id: 'red', label: 'Hostelería / Pintxos', hex: '#dc2626', soft: '#ef4444', triggerText: 'Turno de rivales' },
  purple: { id: 'purple', label: 'Emblema de Bilbao', hex: '#9333ea', soft: '#a855f7', triggerText: 'Solo tu turno' },
  landmark: { id: 'landmark', label: 'Monumento de Bilbao', hex: '#d97706', soft: '#f59e0b', triggerText: 'Efecto especial' }
};

export const ICONS = {
  wheat: { id: 'wheat', emoji: '🌾', label: 'Baserri' },
  bread: { id: 'bread', emoji: '🥐', label: 'Comercio' },
  cup: { id: 'cup', emoji: '🍻', label: 'Hostelería' },
  gear: { id: 'gear', emoji: '⚙️', label: 'Monte / Mina' },
  factory: { id: 'factory', emoji: '🏭', label: 'Industria' },
  tower: { id: 'tower', emoji: '🏢', label: 'Emblema' },
  landmark: { id: 'landmark', emoji: '🏛️', label: 'Monumento' }
};

export const ESTABLISHMENTS = {
  // === MAZO 1–6 (Valores oficiales de Machi Koro 2) ===
  wheat_field: {
    id: 'wheat_field',
    deck: 'low',
    name: 'Baserri de Artxanda',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌾',
    cost: 1,
    rolls: [1, 2],
    copies: 5,
    effect: { type: 'bank_gain', amount: 1 },
    desc: 'Recibe 1 moneda de la banca en el turno de cualquier jugador.'
  },
  sushi_bar: {
    id: 'sushi_bar',
    deck: 'low',
    name: 'Bar de Pintxos',
    color: 'red',
    icon: 'cup',
    emoji: '🍢',
    cost: 2,
    rolls: [1],
    copies: 5,
    effect: { type: 'steal_active', amount: 3 },
    desc: 'Roba 3 monedas al jugador que sacó el 1.'
  },
  vineyard: {
    id: 'vineyard',
    deck: 'low',
    name: 'Viñedo de Txakoli',
    color: 'blue',
    icon: 'wheat',
    emoji: '🍇',
    cost: 1,
    rolls: [2],
    copies: 5,
    effect: { type: 'bank_gain', amount: 2 },
    desc: 'Recibe 2 monedas de la banca en el turno de cualquiera.'
  },
  bakery: {
    id: 'bakery',
    deck: 'low',
    name: 'Pastelería de Carolinas',
    color: 'green',
    icon: 'bread',
    emoji: '🍰',
    cost: 1,
    rolls: [2, 3],
    copies: 5,
    effect: { type: 'bank_gain', amount: 2 },
    desc: 'Recibe 2 monedas de la banca en tu turno.'
  },
  cafe: {
    id: 'cafe',
    deck: 'low',
    name: 'Café Iruña',
    color: 'red',
    icon: 'cup',
    emoji: '☕',
    cost: 1,
    rolls: [3],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó el 3.'
  },
  flower_garden: {
    id: 'flower_garden',
    deck: 'low',
    name: 'Jardines de Albia',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌷',
    cost: 2,
    rolls: [4],
    copies: 5,
    effect: { type: 'bank_gain', amount: 2 },
    desc: 'Recibe 2 monedas de la banca en el turno de cualquiera.'
  },
  convenience_store: {
    id: 'convenience_store',
    deck: 'low',
    name: 'Ultramarinos Siete Calles',
    color: 'green',
    icon: 'bread',
    emoji: '🏪',
    cost: 1,
    rolls: [4],
    copies: 5,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en tu turno.'
  },
  forest: {
    id: 'forest',
    deck: 'low',
    name: 'Monte Pagasarri',
    color: 'blue',
    icon: 'gear',
    emoji: '🌲',
    cost: 3,
    rolls: [5],
    copies: 5,
    effect: { type: 'bank_gain', amount: 2 },
    desc: 'Recibe 2 monedas de la banca en el turno de cualquiera.'
  },
  flower_shop: {
    id: 'flower_shop',
    deck: 'low',
    name: 'Floristería del Arenal',
    color: 'green',
    icon: 'bread',
    emoji: '💐',
    cost: 1,
    rolls: [6],
    copies: 3,
    effect: { type: 'per_card_id', targetCardId: 'flower_garden', amount: 3 },
    desc: 'Recibe 3 monedas por cada Jardines de Albia tuyo (en tu turno).'
  },
  business_center: {
    id: 'business_center',
    deck: 'low',
    name: 'Torre Iberdrola',
    color: 'purple',
    icon: 'tower',
    emoji: '🏢',
    cost: 3,
    rolls: [6],
    copies: 3,
    effect: { type: 'swap_establishment' },
    desc: 'Intercambia 1 establecimiento (no morado) tuyo por 1 de un rival.'
  },

  // === MAZO 7–12 (Valores oficiales de Machi Koro 2) ===
  corn_field: {
    id: 'corn_field',
    deck: 'high',
    name: 'Huerta de Gernika',
    color: 'blue',
    icon: 'wheat',
    emoji: '🌿',
    cost: 2,
    rolls: [7],
    copies: 5,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en el turno de cualquiera.'
  },
  stadium: {
    id: 'stadium',
    deck: 'high',
    name: 'San Mamés',
    color: 'purple',
    icon: 'tower',
    emoji: '🏟️',
    cost: 3,
    rolls: [7],
    copies: 3,
    effect: { type: 'steal_all', amount: 2 },
    desc: 'Cobra 2 monedas a CADA jugador rival (en tu turno).'
  },
  hamburger_stand: {
    id: 'hamburger_stand',
    deck: 'high',
    name: 'Bar de Pozas',
    color: 'red',
    icon: 'cup',
    emoji: '🍺',
    cost: 1,
    rolls: [8],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó el 8.'
  },
  furniture_factory: {
    id: 'furniture_factory',
    deck: 'high',
    name: 'Astilleros de la Ría',
    color: 'green',
    icon: 'factory',
    emoji: '🚢',
    cost: 4,
    rolls: [8],
    copies: 3,
    effect: { type: 'per_icon', targetIcon: 'gear', amount: 4 },
    desc: 'Recibe 4 monedas por cada carta ⚙️ (Pagasarri/Minas) tuya.'
  },
  shopping_district: {
    id: 'shopping_district',
    deck: 'high',
    name: 'Gran Vía Don Diego',
    color: 'purple',
    icon: 'tower',
    emoji: '🏬',
    cost: 3,
    rolls: [8, 9],
    copies: 3,
    effect: { type: 'steal_half_over_10' },
    desc: 'Cobra la mitad de monedas (redondeado abajo) a cada rival con 10+🪙.'
  },
  winery: {
    id: 'winery',
    deck: 'high',
    name: 'Bodega de Txakoli',
    color: 'green',
    icon: 'factory',
    emoji: '🥂',
    cost: 3,
    rolls: [9],
    copies: 3,
    effect: { type: 'per_card_ids', targetCardIds: ['vineyard', 'apple_orchard'], amount: 3 },
    desc: 'Recibe 3 monedas por cada Viñedo de Txakoli o Manzanal tuyo.'
  },
  family_restaurant: {
    id: 'family_restaurant',
    deck: 'high',
    name: 'Asador del Casco Viejo',
    color: 'red',
    icon: 'cup',
    emoji: '🍽️',
    cost: 2,
    rolls: [9, 10],
    copies: 5,
    effect: { type: 'steal_active', amount: 2 },
    desc: 'Roba 2 monedas al jugador que sacó 9 o 10.'
  },
  apple_orchard: {
    id: 'apple_orchard',
    deck: 'high',
    name: 'Manzanal de Sagardoa',
    color: 'blue',
    icon: 'wheat',
    emoji: '🍎',
    cost: 1,
    rolls: [10],
    copies: 5,
    effect: { type: 'bank_gain', amount: 3 },
    desc: 'Recibe 3 monedas de la banca en el turno de cualquiera.'
  },
  food_warehouse: {
    id: 'food_warehouse',
    deck: 'high',
    name: 'Lonja de Bacalao',
    color: 'green',
    icon: 'factory',
    emoji: '🐟',
    cost: 2,
    rolls: [10, 11],
    copies: 3,
    effect: { type: 'per_icon', targetIcon: 'cup', amount: 2 },
    desc: 'Recibe 2 monedas por cada Hostelería 🍻 tuya (en tu turno).'
  },
  mine: {
    id: 'mine',
    deck: 'high',
    name: 'Minas de Miribilla',
    color: 'blue',
    icon: 'gear',
    emoji: '⛏️',
    cost: 4,
    rolls: [11, 12],
    copies: 5,
    effect: { type: 'bank_gain', amount: 6 },
    desc: 'Recibe 6 monedas de la banca en el turno de cualquiera.'
  },
  fruit_market: {
    id: 'fruit_market',
    deck: 'high',
    name: 'Mercado de la Ribera',
    color: 'green',
    icon: 'factory',
    emoji: '🧺',
    cost: 2,
    rolls: [11, 12],
    copies: 3,
    effect: { type: 'per_icon', targetIcon: 'wheat', amount: 2 },
    desc: 'Recibe 2 monedas por cada carta 🌾 tuya (en tu turno).'
  }
};

export const LANDMARKS = {
  launch_pad: {
    id: 'launch_pad',
    name: 'Museo Guggenheim',
    emoji: '✨',
    costs: [45, 38, 22],
    scope: 'instant',
    desc: '¡VICTORIA INMEDIATA! Alzas el icono de titanio junto a la Ría y ganas al instante.'
  },
  amusement_park: {
    id: 'amusement_park',
    name: 'Feria de Aste Nagusia',
    emoji: '🎡',
    costs: [12, 16, 22],
    scope: 'global',
    desc: 'Todos: si sacas dobles en los dados, juegas un turno extra.'
  },
  radio_tower: {
    id: 'radio_tower',
    name: 'Antena de Artxanda',
    emoji: '📡',
    costs: [12, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: una vez por turno puedes relanzar tus dados.'
  },
  airport: {
    id: 'airport',
    name: 'Aeropuerto de Loiu',
    emoji: '✈️',
    costs: [10, 16, 22],
    scope: 'global',
    desc: 'Todos: si no construyes nada en tu turno, cobras 5 monedas.'
  },
  shopping_mall: {
    id: 'shopping_mall',
    name: 'Centro Zubiarte',
    emoji: '🛍️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas con 🥐 o 🍻 producen +1 moneda extra.'
  },
  farmers_market: {
    id: 'farmers_market',
    name: 'Feria de Santo Tomás',
    emoji: '🚜',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas de baserri 🌾 producen +1 moneda extra.'
  },
  forge: {
    id: 'forge',
    name: 'Altos Hornos de Bizkaia',
    emoji: '⚒️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: tus cartas de monte ⚙️ o industria 🏭 dan +1 moneda extra.'
  },
  charterhouse: {
    id: 'charterhouse',
    name: 'Casa de Misericordia',
    emoji: '🏡',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: si tiras 2 dados y no cobras nada, recibes 3 monedas.'
  },
  french_restaurant: {
    id: 'french_restaurant',
    name: 'Plaza Nueva',
    emoji: '🍷',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: la hostelería roja 🍻 roba +1 moneda adicional.'
  },
  observatory: {
    id: 'observatory',
    name: 'Funicular de Artxanda',
    emoji: '🚡',
    costs: [12, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: cada vez que saques 10, 11 o 12 ganas +5 monedas extra.'
  },
  tv_station: {
    id: 'tv_station',
    name: 'Sede de EiTB',
    emoji: '📺',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirla: robas 5 monedas al rival con más dinero.'
  },
  museum: {
    id: 'museum',
    name: 'Museo de Bellas Artes',
    emoji: '🏛️',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: recibes 3 monedas por cada monumento ya construido.'
  },
  park: {
    id: 'park',
    name: 'Parque de Doña Casilda',
    emoji: '🌳',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: todas las monedas de los jugadores se reparten por igual.'
  },
  publisher: {
    id: 'publisher',
    name: 'Teatro Arriaga',
    emoji: '🎭',
    costs: [10, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: cada rival te paga 1 moneda por cada 🥐 o 🍻 que tenga.'
  },
  loan_office: {
    id: 'loan_office',
    name: 'Palacio de la Diputación',
    emoji: '🏦',
    costs: [10, 14, 22],
    scope: 'instant',
    desc: 'Al construirlo: recibes un bono instantáneo de +6 monedas.'
  },
  tech_startup: {
    id: 'tech_startup',
    name: 'Metro Bilbao (Fosterito)',
    emoji: '🚇',
    costs: [10, 16, 22],
    scope: 'owner',
    desc: 'Solo tú: al final de cada turno propio recibes +2 monedas pasivas.'
  },
  temple: {
    id: 'temple',
    name: 'Basílica de Begoña',
    emoji: '⛪',
    costs: [12, 16, 22],
    scope: 'global',
    desc: 'Todos: cuando sacas dobles, cada rival te entrega 1 moneda.'
  },
  soda_plant: {
    id: 'soda_plant',
    name: 'Puente Zubizuri',
    emoji: '🌉',
    costs: [10, 16, 22],
    scope: 'global',
    desc: 'Todos: al sacar 7 o más, cobras +1 moneda por cada 🍻 que tengas.'
  },
  exhibit_hall: {
    id: 'exhibit_hall',
    name: 'Azkuna Zentroa',
    emoji: '🖼️',
    costs: [12, 16, 22],
    scope: 'instant',
    desc: 'Al construirlo: cobras 2 monedas por cada establecimiento distinto que tengas.'
  },
  city_hall: {
    id: 'city_hall',
    name: 'Ayuntamiento de Bilbao',
    emoji: '⚖️',
    costs: [10, 14, 22],
    scope: 'global',
    desc: 'Todos: si llegas con 0 monedas a la fase de compra, recibes +2 monedas extra.'
  }
};

export const ILLUSTRATED_CARD_IDS = new Set([
  // All 21 Establishments (100% complete!)
  'wheat_field',
  'sushi_bar',
  'vineyard',
  'bakery',
  'cafe',
  'flower_garden',
  'convenience_store',
  'forest',
  'corn_field',
  'flower_shop',
  'stadium',
  'business_center',
  'hamburger_stand',
  'furniture_factory',
  'family_restaurant',
  'mine',
  'winery',
  'apple_orchard',
  'fruit_market',
  'food_warehouse',
  'shopping_district',
  // All 20 Bilbao Landmarks (100% complete -> 41/41 illustrated!)
  'launch_pad',
  'soda_plant',
  'publisher',
  'tech_startup',
  'temple',
  'observatory',
  'airport',
  'amusement_park',
  'city_hall',
  'park',
  'museum',
  'exhibit_hall',
  'radio_tower',
  'shopping_mall',
  'farmers_market',
  'forge',
  'charterhouse',
  'french_restaurant',
  'tv_station',
  'loan_office'
]);

export function getCardArtUrl(cardId) {
  return ILLUSTRATED_CARD_IDS.has(cardId) ? `/cards/${cardId}.jpg` : null;
}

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
