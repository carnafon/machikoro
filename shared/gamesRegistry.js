/**
 * Tabletop Ander Games — Central Multi-Game Registry.
 * Add future tabletop games here and register their server/client adapters.
 */

export const BRAND_TITLE = 'Tabletop Ander Games';

export const GAMES_REGISTRY = {
  machikoro2: {
    id: 'machikoro2',
    name: 'Machi Koro 2',
    tagline: 'Construye tu ciudad costera en 3D, tira 1 o 2 dados y alza 3 Monumentos antes que nadie.',
    badge: '3D · DADOS & ESTRATEGIA',
    playersLabel: '2–4 jugadores',
    durationLabel: '20–30 min',
    icon: '🏙️',
    accent: '#f59e0b',
    gradient: 'linear-gradient(135deg, #d97706, #ea580c)',
    codePrefix: 'MK2-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  trio: {
    id: 'trio',
    name: 'Trío',
    tagline: 'Deducción y memoria: destapa cartas de la mesa o pide la menor/mayor a tus rivales para formar 3 Tríos o el Trío de 7s.',
    badge: '3D · CARTAS & DEDUCCIÓN',
    playersLabel: '3–6 jugadores',
    durationLabel: '10–15 min',
    icon: '🃏',
    accent: '#a855f7',
    gradient: 'linear-gradient(135deg, #9333ea, #ec4899)',
    codePrefix: 'TRI-',
    minPlayers: 3,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  fujiflush: {
    id: 'fujiflush',
    name: 'Fuji Flush',
    tagline: 'Juega cartas del 2 al 20, suma fuerzas con otros jugadores que jueguen el mismo número y barre las cartas menores para quedarte sin mano.',
    badge: '3D · ALIANZAS & PARTY',
    playersLabel: '3–8 jugadores',
    durationLabel: '15 min',
    icon: '🗻',
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #dc2626, #f59e0b)',
    codePrefix: 'FUJ-',
    minPlayers: 3,
    maxPlayers: 8,
    defaultBotsTotal: 5,
    available: true
  },
  littletavern: {
    id: 'littletavern',
    name: 'Little Tavern',
    tagline: 'Sienta a los clientes más generosos en tu mesa, cuela goblins tacaños a tus rivales, usa eventos y sé el primero en llegar a 25 monedas.',
    badge: '3D · TABERNA & PIQUE',
    playersLabel: '3–5 jugadores',
    durationLabel: '15–20 min',
    icon: '🍺',
    accent: '#10b981',
    gradient: 'linear-gradient(135deg, #059669, #d97706)',
    codePrefix: 'TAV-',
    minPlayers: 3,
    maxPlayers: 5,
    defaultBotsTotal: 4,
    available: true
  },
  powerhungrypets: {
    id: 'powerhungrypets',
    name: 'Power Hungry Pets',
    tagline: '21 cartas de mascotas hambrientas de poder (0–10): deduce, traiciona, protégete con la Tortuga y conquista el trono del Rey Gato.',
    badge: '3D · FAROL & ELIMINACIÓN',
    playersLabel: '2–6 jugadores',
    durationLabel: '10–15 min',
    icon: '👑',
    accent: '#ec4899',
    gradient: 'linear-gradient(135deg, #db2777, #7c3aed)',
    codePrefix: 'PET-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  camelup: {
    id: 'camelup',
    name: 'Camel Up',
    tagline: 'Apuesta por los camellos más rápidos (y los camellos locos) en el desierto 3D, agita la pirámide y coloca Oasis o Espejismos.',
    badge: '3D · CARRERAS & APUESTAS',
    playersLabel: '2–8 jugadores',
    durationLabel: '20–30 min',
    icon: '🐪',
    accent: '#eab308',
    gradient: 'linear-gradient(135deg, #ca8a04, #ea580c)',
    codePrefix: 'CAM-',
    minPlayers: 2,
    maxPlayers: 8,
    defaultBotsTotal: 4,
    available: true
  },
  deadofwinter: {
    id: 'deadofwinter',
    name: 'Dead of Winter',
    tagline: 'Supervivencia zombi semi-cooperativa en pleno invierno 3D: controla supervivientes, afronta crisis y encrucijadas... ¡y vigila al posible Traidor!',
    badge: '3D · SUPERVIVENCIA & TRAIDOR',
    playersLabel: '2–5 jugadores',
    durationLabel: '25–40 min',
    icon: '❄️',
    accent: '#38bdf8',
    gradient: 'linear-gradient(135deg, #0284c7, #991b1b)',
    codePrefix: 'DOW-',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBotsTotal: 4,
    available: true
  },
  catan: {
    id: 'catan',
    name: 'Catán',
    tagline: 'Coloniza la isla hexagonal en 3D: recolecta madera, arcilla, lana, trigo y piedra, construye carreteras, poblados y ciudades hasta 10 puntos.',
    badge: '3D · ESTRATEGIA & COMERCIO',
    playersLabel: '2–4 jugadores',
    durationLabel: '30–45 min',
    icon: '🏝️',
    accent: '#22c55e',
    gradient: 'linear-gradient(135deg, #16a34a, #ca8a04)',
    codePrefix: 'CAT-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  iberia: {
    id: 'iberia',
    name: 'Ticket to Ride: Iberia',
    tagline: 'Conecta España y Portugal en tren 3D: reúne vagones de colores, reclama rutas de Lisboa a Barcelona y completa tus Billetes de Destino.',
    badge: '3D · TRENES & RUTAS',
    playersLabel: '2–5 jugadores',
    durationLabel: '20–30 min',
    icon: '🚂',
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #b91c1c, #d97706)',
    codePrefix: 'IBE-',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBotsTotal: 4,
    available: true
  },
  kingoftokyo: {
    id: 'kingoftokyo',
    name: 'King of Tokyo',
    tagline: '¡Conquista Tokio como un Kaiju gigante en 3D! Tira los 6 dados, ataca con garras, compra cartas de poder mutante y alcanza 20⭐ o sé el último en pie.',
    badge: '3D · KAIJUS & DADOS',
    playersLabel: '2–6 jugadores',
    durationLabel: '20–30 min',
    icon: '🦖',
    accent: '#22c55e',
    gradient: 'linear-gradient(135deg, #16a34a, #7c3aed)',
    codePrefix: 'KOT-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  }
};

export function inferGameTypeFromRoomCode(code) {
  const upper = String(code || '').trim().toUpperCase();
  if (upper.startsWith('KOT-')) return 'kingoftokyo';
  if (upper.startsWith('IBE-')) return 'iberia';
  if (upper.startsWith('CAT-')) return 'catan';
  if (upper.startsWith('DOW-')) return 'deadofwinter';
  if (upper.startsWith('CAM-')) return 'camelup';
  if (upper.startsWith('PET-')) return 'powerhungrypets';
  if (upper.startsWith('TAV-')) return 'littletavern';
  if (upper.startsWith('FUJ-')) return 'fujiflush';
  if (upper.startsWith('TRI-') || upper.startsWith('TRIO-')) return 'trio';
  if (upper.startsWith('MK2-') || upper.startsWith('MESA-')) return 'machikoro2';
  return null;
}
