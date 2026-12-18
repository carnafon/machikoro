/**
 * Tabletop Ander Games — Central Multi-Game Registry.
 * Add future tabletop games here and register their server/client adapters.
 */

export const BRAND_TITLE = 'Tabletop Ander Games';

export const GAMES_REGISTRY = {
  machikoro2: {
    id: 'machikoro2',
    name: 'Machi Bilbao',
    tagline: 'Construye tu Bilbao a orillas de la Ría en 3D, tira 1 o 2 dados y alza 3 Monumentos bilbaínos antes que nadie.',
    badge: '3D · BILBAO & ESTRATEGIA',
    playersLabel: '2–5 jugadores',
    durationLabel: '20–30 min',
    icon: '🌉',
    accent: '#e11d48',
    gradient: 'linear-gradient(135deg, #be123c, #d97706)',
    codePrefix: 'BIL-',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBotsTotal: 5,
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
  },
  virus: {
    id: 'virus',
    name: 'Virus!',
    tagline: '¡El éxito español más contagioso! Completa un cuerpo de 4 órganos sanos distintos mientras infectas a tus rivales y lanzas Tratamientos.',
    badge: '3D · CARTAS & PIQUE',
    playersLabel: '2–6 jugadores',
    durationLabel: '15–20 min',
    icon: '🦠',
    accent: '#10b981',
    gradient: 'linear-gradient(135deg, #059669, #ef4444)',
    codePrefix: 'VIR-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  munchkin: {
    id: 'munchkin',
    name: 'Munchkin',
    tagline: '¡Patea puertas, mata monstruos, equípate botín y traiciona a tus amigos hasta Nivel 10! Elige tus expansiones favoritas antes de empezar.',
    badge: '3D · MAZMORRA + 8 EXPANSIONES',
    playersLabel: '2–6 jugadores',
    durationLabel: '30–45 min',
    icon: '🪓',
    accent: '#f97316',
    gradient: 'linear-gradient(135deg, #ea580c, #b45309)',
    codePrefix: 'MUN-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  bang: {
    id: 'bang',
    name: 'Bang!',
    tagline: 'Duelo de roles ocultos en el Salvaje Oeste (Sheriff, Alguacil, Forajidos y Renegado). ¡Elige Modo Cartas o Modo Dados en la sala!',
    badge: '3D · CARTAS O DADOS',
    playersLabel: '3–7 jugadores',
    durationLabel: '20–30 min',
    icon: '🤠',
    accent: '#eab308',
    gradient: 'linear-gradient(135deg, #b45309, #dc2626)',
    codePrefix: 'BNG-',
    minPlayers: 3,
    maxPlayers: 7,
    defaultBotsTotal: 5,
    available: true
  },
  sushigo: {
    id: 'sushigo',
    name: 'Sushi Go!',
    tagline: 'Draft frenético en barra japonesa 3D: combina Tempura, Sashimi, Gyozas, Makis, Nigiris con Wasabi y guarda sitio para el Pudín.',
    badge: '3D · DRAFT & COMBOS',
    playersLabel: '2–5 jugadores',
    durationLabel: '15 min',
    icon: '🍣',
    accent: '#fb7185',
    gradient: 'linear-gradient(135deg, #e11d48, #f59e0b)',
    codePrefix: 'SUS-',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBotsTotal: 4,
    available: true
  },
  forbiddenisland: {
    id: 'forbiddenisland',
    name: 'La Isla Prohibida',
    tagline: 'Aventura COOPERATIVA en 3D: drena losetas inundadas, reúne los 4 Tesoros Sagrados con habilidades únicas y escapa en helicóptero.',
    badge: '3D · COOPERATIVO',
    playersLabel: '2–4 jugadores',
    durationLabel: '25–35 min',
    icon: '🏝️',
    accent: '#0ea5e9',
    gradient: 'linear-gradient(135deg, #0284c7, #10b981)',
    codePrefix: 'ISL-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  hitster: {
    id: 'hitster',
    name: 'Hitster',
    tagline: '¡Escucha el temazo ORIGINAL (30s en streaming sin spoilers), adivina su año y arma tu línea de 10 éxitos! Online o Modo Local (pasando la tablet), hasta 10 jugadores, equipos y 17 categorías musicales.',
    badge: '3D · HASTA 10 · LOCAL & EQUIPOS',
    playersLabel: '2–10 jugadores',
    durationLabel: '20–30 min',
    icon: '🎵',
    accent: '#d946ef',
    gradient: 'linear-gradient(135deg, #c026d3, #2563eb)',
    codePrefix: 'HIT-',
    minPlayers: 2,
    maxPlayers: 10,
    defaultBotsTotal: 4,
    available: true
  },
  awkwardguests: {
    id: 'awkwardguests',
    name: 'Incómodos Invitados',
    tagline: 'Misterio lógico en la Mansión Walton: intercambia pistas con los demás detectives, descarta sospechosos y resuelve Asesino, Arma y Móvil.',
    badge: '3D · DEDUCCIÓN & MISTERIO',
    playersLabel: '2–6 jugadores',
    durationLabel: '30–40 min',
    icon: '🔎',
    accent: '#f43f5e',
    gradient: 'linear-gradient(135deg, #9f1239, #4338ca)',
    codePrefix: 'GUE-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  splendor: {
    id: 'splendor',
    name: 'Splendor',
    tagline: 'Comercio renacentista de gemas 3D: reúne Diamantes, Zafiros, Esmeraldas, Rubíes y Ónice, compra minas, atrae Nobles y llega a 15 puntos.',
    badge: '3D · GEMAS & MOTOR',
    playersLabel: '2–4 jugadores',
    durationLabel: '25–30 min',
    icon: '💎',
    accent: '#3b82f6',
    gradient: 'linear-gradient(135deg, #1d4ed8, #7c3aed)',
    codePrefix: 'SPL-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  codenames: {
    id: 'codenames',
    name: 'Código Secreto',
    tagline: '¡Ahora en Modo Palabras (5×5 · 300 palabras) o Modo Imágenes (5×4 · 80 ilustraciones surrealistas)! Equipo Rojo vs Azul: conecta tus agentes y evita al Asesino.',
    badge: '3D · PALABRAS O IMÁGENES',
    playersLabel: '4–8 jugadores',
    durationLabel: '15–20 min',
    icon: '🕵️',
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #dc2626, #2563eb)',
    codePrefix: 'COD-',
    minPlayers: 4,
    maxPlayers: 8,
    defaultBotsTotal: 4,
    available: true
  },
  explodingkittens: {
    id: 'explodingkittens',
    name: 'Exploding Kittens',
    tagline: 'Ruleta rusa gatuna en 3D: juega Nope, Ataque, Saltar o Ver el Futuro, desactiva los gatitos explosivos y sé el último en pie.',
    badge: '3D · PARTY & SUPERVIVENCIA',
    playersLabel: '2–5 jugadores',
    durationLabel: '10–15 min',
    icon: '💣',
    accent: '#f97316',
    gradient: 'linear-gradient(135deg, #ea580c, #dc2626)',
    codePrefix: 'EXP-',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBotsTotal: 4,
    available: true
  },
  dixit: {
    id: 'dixit',
    name: 'Dixit',
    tagline: 'Imaginación e ingenio poético: da una pista sutil sobre tu carta ilustrada, despista a los rivales y adivina la carta del Cuentacuentos.',
    badge: '3D · IMAGINACIÓN & PISTAS',
    playersLabel: '3–6 jugadores',
    durationLabel: '20–30 min',
    icon: '🎨',
    accent: '#c084fc',
    gradient: 'linear-gradient(135deg, #9333ea, #06b6d4)',
    codePrefix: 'DIX-',
    minPlayers: 3,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  mus: {
    id: 'mus',
    name: 'El Mus',
    tagline: '¡El rey de las cartas españolas por parejas (2 vs 2)! Grande, Chica, Pares, Juego/Punto, envites y ¡ÓRDAGO! con Baraja Española.',
    badge: '3D · BARAJA ESPAÑOLA 2v2',
    playersLabel: '4 jugadores (2v2)',
    durationLabel: '20–30 min',
    icon: '🃏',
    accent: '#16a34a',
    gradient: 'linear-gradient(135deg, #15803d, #ca8a04)',
    codePrefix: 'MUS-',
    minPlayers: 4,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  parchis: {
    id: 'parchis',
    name: 'El Parchís',
    tagline: 'Clásico tablero español de 68 casillas en 3D: saca con 5, come fichas rivales para contar 20, forma barreras y mete tus 4 fichas en Meta.',
    badge: '3D · TABLERO CLÁSICO',
    playersLabel: '2–4 jugadores',
    durationLabel: '20–35 min',
    icon: '🎲',
    accent: '#eab308',
    gradient: 'linear-gradient(135deg, #ca8a04, #2563eb)',
    codePrefix: 'PAR-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  domino: {
    id: 'domino',
    name: 'El Dominó',
    tagline: 'Las 28 fichas clásicas del doble-seis en 3D: encadena tus fichas por ambos extremos, cierra la mesa en el momento justo y suma puntos.',
    badge: '3D · FICHAS & ESTRATEGIA',
    playersLabel: '2–4 jugadores',
    durationLabel: '15–25 min',
    icon: '🁣',
    accent: '#94a3b8',
    gradient: 'linear-gradient(135deg, #475569, #0f766e)',
    codePrefix: 'DOM-',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBotsTotal: 4,
    available: true
  },
  oca: {
    id: 'oca',
    name: 'La Oca',
    tagline: '¡De oca a oca y tiro porque me toca! Recorre las 63 casillas en espiral 3D esquivando la Posada, el Pozo, el Laberinto y la Calavera.',
    badge: '3D · CARRERA CLÁSICA',
    playersLabel: '2–6 jugadores',
    durationLabel: '10–20 min',
    icon: '🦆',
    accent: '#facc15',
    gradient: 'linear-gradient(135deg, #eab308, #16a34a)',
    codePrefix: 'OCA-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  continental: {
    id: 'continental',
    name: 'El Continental',
    tagline: 'Rummy español en 7 rondas de dificultad creciente (de 2 Tríos a 3 Escaleras): bájate a la mesa, coloca cartas y cierra con la menor puntuación.',
    badge: '3D · CARTAS & 7 RONDAS',
    playersLabel: '2–6 jugadores',
    durationLabel: '25–40 min',
    icon: '🂡',
    accent: '#0ea5e9',
    gradient: 'linear-gradient(135deg, #0369a1, #7c3aed)',
    codePrefix: 'CON-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  kaboom: {
    id: 'kaboom',
    name: 'Kaboom Universe',
    tagline: '¡Alienígenas rescatando dinosaurios hace 66 millones de años! Reúne las 5 especies en tu plataforma, rebota meteoritos con el dado d12 y sobrevive al ¡KABOOM!.',
    badge: '3D · DINOSAURIOS & OVNIS',
    playersLabel: '2–6 jugadores',
    durationLabel: '10–20 min',
    icon: '🛸',
    accent: '#06b6d4',
    gradient: 'linear-gradient(135deg, #06b6d4, #ec4899)',
    codePrefix: 'KAB-',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBotsTotal: 4,
    available: true
  },
  impostor: {
    id: 'impostor',
    name: 'El Impostor',
    tagline: 'Todos conocen la palabra secreta... ¡menos el Impostor! Da pistas sin delatar la palabra, desenmascara al infiltrado o sobrevive a la votación.',
    badge: '3D · DEDUCCIÓN SOCIAL',
    playersLabel: '3–8 jugadores',
    durationLabel: '10–15 min',
    icon: '🎭',
    accent: '#f43f5e',
    gradient: 'linear-gradient(135deg, #be123c, #6d28d9)',
    codePrefix: 'IMP-',
    minPlayers: 3,
    maxPlayers: 8,
    defaultBotsTotal: 5,
    available: true
  },
  sevenwonders: {
    id: 'sevenwonders',
    name: '7 Wonders',
    tagline: 'Draft simultáneo de 3 Eras: levanta tu Maravilla del Mundo Antiguo, desarrolla Ciencia, Comercio y Ejército y lidera tu civilización.',
    badge: '3D · DRAFT & CIVILIZACIÓN',
    playersLabel: '3–7 jugadores',
    durationLabel: '25–35 min',
    icon: '🏛️',
    accent: '#d97706',
    gradient: 'linear-gradient(135deg, #b45309, #0284c7)',
    codePrefix: '7WN-',
    minPlayers: 3,
    maxPlayers: 7,
    defaultBotsTotal: 4,
    available: true
  },
  citadels: {
    id: 'citadels',
    name: 'Ciudadelas',
    tagline: 'Elige en secreto entre Asesino, Ladrón, Mago, Rey, Obispo, Mercader, Arquitecto o Condotiero y construye la ciudad medieval más gloriosa.',
    badge: '3D · ROLES OCULTOS & CIUDAD',
    playersLabel: '2–7 jugadores',
    durationLabel: '25–40 min',
    icon: '🏰',
    accent: '#8b5cf6',
    gradient: 'linear-gradient(135deg, #6d28d9, #b45309)',
    codePrefix: 'CIT-',
    minPlayers: 2,
    maxPlayers: 7,
    defaultBotsTotal: 4,
    available: true
  }
};

export function getSortedGamesList(direction = 'az') {
  const list = Object.values(GAMES_REGISTRY);
  list.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }));
  return direction === 'za' ? list.reverse() : list;
}

export function inferGameTypeFromRoomCode(code) {
  const upper = String(code || '').trim().toUpperCase();
  if (upper.startsWith('CIT-')) return 'citadels';
  if (upper.startsWith('7WN-')) return 'sevenwonders';
  if (upper.startsWith('IMP-')) return 'impostor';
  if (upper.startsWith('KAB-')) return 'kaboom';
  if (upper.startsWith('CON-')) return 'continental';
  if (upper.startsWith('OCA-')) return 'oca';
  if (upper.startsWith('DOM-')) return 'domino';
  if (upper.startsWith('PAR-')) return 'parchis';
  if (upper.startsWith('MUS-')) return 'mus';
  if (upper.startsWith('DIX-')) return 'dixit';
  if (upper.startsWith('EXP-')) return 'explodingkittens';
  if (upper.startsWith('COD-')) return 'codenames';
  if (upper.startsWith('SPL-')) return 'splendor';
  if (upper.startsWith('GUE-')) return 'awkwardguests';
  if (upper.startsWith('HIT-')) return 'hitster';
  if (upper.startsWith('ISL-')) return 'forbiddenisland';
  if (upper.startsWith('SUS-')) return 'sushigo';
  if (upper.startsWith('BNG-')) return 'bang';
  if (upper.startsWith('MUN-')) return 'munchkin';
  if (upper.startsWith('VIR-')) return 'virus';
  if (upper.startsWith('KOT-')) return 'kingoftokyo';
  if (upper.startsWith('IBE-')) return 'iberia';
  if (upper.startsWith('CAT-')) return 'catan';
  if (upper.startsWith('DOW-')) return 'deadofwinter';
  if (upper.startsWith('CAM-')) return 'camelup';
  if (upper.startsWith('PET-')) return 'powerhungrypets';
  if (upper.startsWith('TAV-')) return 'littletavern';
  if (upper.startsWith('FUJ-')) return 'fujiflush';
  if (upper.startsWith('TRI-') || upper.startsWith('TRIO-')) return 'trio';
  if (upper.startsWith('BIL-') || upper.startsWith('MBI-') || upper.startsWith('MK2-') || upper.startsWith('MESA-')) return 'machikoro2';
  return null;
}
