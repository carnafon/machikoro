/**
 * Shared Catalog of Mall Structures, Shops, Services, Marketing Campaigns, and Shopper Archetypes.
 * Used identically by both the authoritative Node.js server and the Three.js client.
 */

export const SHOP_CATEGORIES = {
  fashion: { id: 'fashion', label: 'Moda', color: '#e879f9', icon: '👗' },
  tech: { id: 'tech', label: 'Tecnología', color: '#38bdf8', icon: '💻' },
  food: { id: 'food', label: 'Gastronomía', color: '#fb923c', icon: '🍔' },
  luxury: { id: 'luxury', label: 'Lujo', color: '#facc15', icon: '💎' },
  entertainment: { id: 'entertainment', label: 'Ocio & Cine', color: '#a855f7', icon: '🎬' },
  grocery: { id: 'grocery', label: 'Mercado', color: '#4ade80', icon: '🛒' },
  beauty: { id: 'beauty', label: 'Belleza', color: '#f472b6', icon: '✨' },
  sports: { id: 'sports', label: 'Deporte', color: '#2dd4bf', icon: '👟' }
};

export const BUILDINGS = {
  // === ESTRUCTURA Y ARQUITECTURA ===
  marble_hall: {
    id: 'marble_hall',
    name: 'Galería Mármol',
    tab: 'structure',
    kind: 'structure',
    icon: '🏛️',
    cost: 400,
    upkeep: 4,
    prestige: 3,
    comfort: 4,
    accent: '#cbd5e1',
    height: 4.8,
    desc: 'Pasillo interior de mármol pulido con lucernario de cristal.'
  },
  atrium_skylight: {
    id: 'atrium_skylight',
    name: 'Cúpula de Cristal',
    tab: 'structure',
    kind: 'structure',
    icon: '🪟',
    cost: 1200,
    upkeep: 10,
    prestige: 12,
    comfort: 10,
    accent: '#93c5fd',
    height: 7.4,
    desc: 'Gran atrio acristalado con luz natural que eleva el prestigio del centro.'
  },
  entrance_plaza: {
    id: 'entrance_plaza',
    name: 'Acceso VIP Cristal',
    tab: 'structure',
    kind: 'entrance',
    icon: '🚪',
    cost: 1600,
    upkeep: 14,
    prestige: 10,
    comfort: 8,
    trafficBonus: 0.14,
    accent: '#f8fafc',
    height: 5.5,
    desc: 'Marquesina arquitectónica de vidrio y acero que acelera la entrada de clientes.'
  },
  parking_hub: {
    id: 'parking_hub',
    name: 'Parking & Bus Hub',
    tab: 'structure',
    kind: 'parking',
    icon: '🅿️',
    cost: 2400,
    upkeep: 20,
    prestige: 6,
    comfort: 12,
    trafficBonus: 0.24,
    accent: '#3b82f6',
    height: 3.8,
    desc: 'Aparcamiento inteligente y parada directa: atrae familias y ejecutivos de toda la ciudad.'
  },

  // === TIENDAS Y COMERCIO ===
  fashion_boutique: {
    id: 'fashion_boutique',
    name: 'Boutique Moda',
    tab: 'shop',
    kind: 'shop',
    category: 'fashion',
    icon: '👗',
    cost: 2200,
    upkeep: 26,
    basePrice: 68,
    baseMargin: 0.48,
    capacity: 12,
    appeal: 18,
    prestige: 8,
    accent: '#e879f9',
    facadeStyle: 'boutique',
    height: 5.2,
    desc: 'Escaparates iluminados con ropa de tendencia. Gran demanda constante.'
  },
  gourmet_cafe: {
    id: 'gourmet_cafe',
    name: 'Café Artesanal',
    tab: 'shop',
    kind: 'shop',
    category: 'food',
    icon: '☕',
    cost: 1500,
    upkeep: 18,
    basePrice: 28,
    baseMargin: 0.62,
    capacity: 14,
    appeal: 14,
    prestige: 6,
    comfort: 6,
    accent: '#d97706',
    facadeStyle: 'cafe',
    height: 4.8,
    desc: 'Madera cálida y terraza aromática. Alta rotación y mejora el confort.'
  },
  burger_grill: {
    id: 'burger_grill',
    name: 'Food Court Grill',
    tab: 'shop',
    kind: 'shop',
    category: 'food',
    icon: '🍔',
    cost: 1900,
    upkeep: 24,
    basePrice: 34,
    baseMargin: 0.56,
    capacity: 20,
    appeal: 17,
    prestige: 4,
    accent: '#fb923c',
    facadeStyle: 'grill',
    height: 5.0,
    desc: 'Restauración rápida de alto volumen. Ideal para competir por precio.'
  },
  supermarket: {
    id: 'supermarket',
    name: 'Fresh Market',
    tab: 'shop',
    kind: 'shop',
    category: 'grocery',
    icon: '🛒',
    cost: 2600,
    upkeep: 30,
    basePrice: 54,
    baseMargin: 0.42,
    capacity: 22,
    appeal: 20,
    prestige: 5,
    accent: '#22c55e',
    facadeStyle: 'market',
    height: 5.2,
    desc: 'Supermercado urbano con flujo masivo diario de familias.'
  },
  sports_gear: {
    id: 'sports_gear',
    name: 'Pro Sports Lab',
    tab: 'shop',
    kind: 'shop',
    category: 'sports',
    icon: '👟',
    cost: 2500,
    upkeep: 28,
    basePrice: 76,
    baseMargin: 0.46,
    capacity: 14,
    appeal: 18,
    prestige: 7,
    accent: '#14b8a6',
    facadeStyle: 'sports',
    height: 5.3,
    desc: 'Zapatillas y equipamiento técnico con estética moderna industrial.'
  },
  beauty_spa: {
    id: 'beauty_spa',
    name: 'Atelier Belleza',
    tab: 'shop',
    kind: 'shop',
    category: 'beauty',
    icon: '✨',
    cost: 2900,
    upkeep: 32,
    basePrice: 88,
    baseMargin: 0.54,
    capacity: 10,
    appeal: 20,
    prestige: 12,
    accent: '#f472b6',
    facadeStyle: 'beauty',
    height: 5.4,
    desc: 'Perfumería y cosmética de diseño con excelente margen de beneficio.'
  },
  tech_megastore: {
    id: 'tech_megastore',
    name: 'Megatienda Tech',
    tab: 'shop',
    kind: 'shop',
    category: 'tech',
    icon: '💻',
    cost: 4200,
    upkeep: 46,
    basePrice: 145,
    baseMargin: 0.44,
    capacity: 16,
    appeal: 26,
    prestige: 14,
    accent: '#38bdf8',
    facadeStyle: 'tech',
    height: 5.9,
    desc: 'Fachada futurista de vidrio y LED. Imán para ejecutivos y tech lovers.'
  },
  luxury_jewelry: {
    id: 'luxury_jewelry',
    name: 'Joyería Imperial',
    tab: 'shop',
    kind: 'shop',
    category: 'luxury',
    icon: '💎',
    cost: 5600,
    upkeep: 58,
    basePrice: 240,
    baseMargin: 0.58,
    capacity: 8,
    appeal: 28,
    prestige: 22,
    accent: '#facc15',
    facadeStyle: 'luxury',
    height: 6.0,
    desc: 'Mármol negro y oro. Altísimo prestigio y gasto por turista VIP.'
  },
  cinema_imax: {
    id: 'cinema_imax',
    name: 'Cine 3D IMAX',
    tab: 'shop',
    kind: 'shop',
    category: 'entertainment',
    icon: '🎬',
    cost: 6400,
    upkeep: 65,
    basePrice: 64,
    baseMargin: 0.52,
    capacity: 28,
    appeal: 34,
    prestige: 18,
    accent: '#a855f7',
    facadeStyle: 'cinema',
    height: 7.2,
    desc: 'Gran atracción de ocio con marquesina luminosa. Dispara visitas nocturnas.'
  },

  // === SERVICIOS Y CONFORT ===
  restrooms: {
    id: 'restrooms',
    name: 'Aseos de Lujo',
    tab: 'service',
    kind: 'service',
    serviceType: 'restroom',
    icon: '🚻',
    cost: 900,
    upkeep: 14,
    comfort: 16,
    cleanliness: 8,
    prestige: 4,
    accent: '#38bdf8',
    height: 4.5,
    desc: 'Imprescindible para evitar quejas y retener a los clientes más tiempo.'
  },
  janitor_hq: {
    id: 'janitor_hq',
    name: 'Central Limpieza',
    tab: 'service',
    kind: 'service',
    serviceType: 'cleaning',
    icon: '🧹',
    cost: 1100,
    upkeep: 20,
    cleanliness: 28,
    comfort: 6,
    prestige: 4,
    accent: '#34d399',
    height: 4.5,
    desc: 'Equipo automatizado que mantiene el mármol reluciente ante grandes multitudes.'
  },
  security_desk: {
    id: 'security_desk',
    name: 'Centro Seguridad',
    tab: 'service',
    kind: 'service',
    serviceType: 'security',
    icon: '🛡️',
    cost: 1300,
    upkeep: 22,
    security: 30,
    prestige: 6,
    accent: '#60a5fa',
    height: 4.7,
    desc: 'Vigilancia y control de accesos. Sube la confianza de familias y compradores VIP.'
  },
  fountain_garden: {
    id: 'fountain_garden',
    name: 'Fuente & Jardín',
    tab: 'service',
    kind: 'decor',
    serviceType: 'decor',
    icon: '⛲',
    cost: 1450,
    upkeep: 12,
    comfort: 14,
    prestige: 18,
    accent: '#22d3ee',
    height: 4.2,
    desc: 'Fuente arquitectónica iluminada con vegetación interior. Enamora a los visitantes.'
  },
  lounge_wifi: {
    id: 'lounge_wifi',
    name: 'Lounge & Wi-Fi 6G',
    tab: 'service',
    kind: 'service',
    serviceType: 'lounge',
    icon: '🛋️',
    cost: 1700,
    upkeep: 18,
    comfort: 22,
    prestige: 10,
    accent: '#c084fc',
    height: 4.6,
    desc: 'Sofás de diseño y carga rápida. Aumenta el tiempo de estancia y el gasto.'
  },
  solar_climate: {
    id: 'solar_climate',
    name: 'Clima Eco Solar',
    tab: 'service',
    kind: 'service',
    serviceType: 'climate',
    icon: '☀️',
    cost: 2100,
    upkeep: 6,
    comfort: 18,
    prestige: 12,
    upkeepDiscount: 0.1,
    accent: '#fbbf24',
    height: 5.0,
    desc: 'Climatización perfecta todo el año y reduce un 10% tus gastos operativos.'
  }
};

export const MARKETING_CAMPAIGNS = {
  social_ads: {
    id: 'social_ads',
    name: 'Anuncios Ciudad',
    icon: '📱',
    cost: 1200,
    durationSec: 60,
    appealBonus: 16,
    desc: '+16 atractivo durante 60s en toda la ciudad.'
  },
  flash_sale: {
    id: 'flash_sale',
    name: 'Rebajas Flash',
    icon: '⚡',
    cost: 2200,
    durationSec: 50,
    appealBonus: 28,
    pricePerceptionBonus: 0.12,
    desc: '+28 atractivo y percepción de chollo durante 50s. Ideal para robar clientes.'
  },
  vip_gala: {
    id: 'vip_gala',
    name: 'Gala & Concierto VIP',
    icon: '🌟',
    cost: 3600,
    durationSec: 75,
    appealBonus: 36,
    vipSpendMultiplier: 1.25,
    desc: '+36 atractivo y +25% gasto medio por cliente durante 75s.'
  }
};

export const SHOPPER_ARCHETYPES = [
  {
    id: 'family',
    label: 'Familia',
    budget: 130,
    priceSensitivity: 1.25,
    needs: ['grocery', 'food', 'fashion', 'entertainment'],
    shirtColors: ['#3b82f6', '#10b981', '#f59e0b', '#ec4899']
  },
  {
    id: 'student',
    label: 'Estudiante',
    budget: 75,
    priceSensitivity: 1.6,
    needs: ['food', 'sports', 'fashion', 'entertainment'],
    shirtColors: ['#ef4444', '#6366f1', '#14b8a6', '#f97316']
  },
  {
    id: 'exec',
    label: 'Ejecutivo',
    budget: 240,
    priceSensitivity: 0.85,
    needs: ['tech', 'food', 'fashion', 'beauty'],
    shirtColors: ['#1e293b', '#334155', '#0f172a', '#475569']
  },
  {
    id: 'vip',
    label: 'Turista VIP',
    budget: 380,
    priceSensitivity: 0.55,
    needs: ['luxury', 'beauty', 'fashion', 'tech'],
    shirtColors: ['#eab308', '#f8fafc', '#9333ea', '#be123c']
  }
];

export const UPGRADE_COST_MULTIPLIERS = [1, 0.85, 1.45]; // Lv1->2, Lv2->3
export const MAX_BUILDING_LEVEL = 3;

export function getUpgradeCost(buildingId, currentLevel) {
  const def = BUILDINGS[buildingId];
  if (!def || currentLevel >= MAX_BUILDING_LEVEL) return null;
  return Math.round(def.cost * (UPGRADE_COST_MULTIPLIERS[currentLevel] || 1.5));
}

export function getDemolishRefund(buildingId, level = 1) {
  const def = BUILDINGS[buildingId];
  if (!def) return 0;
  return Math.round(def.cost * 0.45 * level);
}
