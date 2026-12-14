/**
 * Shared Card, Board & Entity Definitions for the 11 New Classic & Modern Tabletop Games:
 * Exploding Kittens, Dixit, El Mus, El Parchís, El Dominó, La Oca,
 * El Continental, El Kaboom, El Impostor, 7 Wonders, and Ciudadelas.
 */

// === 1. EXPLODING KITTENS ===
export const EK_CARDS = {
  explode: { id: 'explode', name: 'Exploding Kitten', emoji: '💣', color: '#ef4444', desc: '¡BOOOOM! Si no tienes Desactivar, quedas eliminado.' },
  defuse: { id: 'defuse', name: 'Desactivar', emoji: '🔧', color: '#22c55e', desc: 'Salva tu vida del Gatito Explosivo y devuélvelo al mazo.' },
  attack: { id: 'attack', name: 'Ataque', emoji: '⚡', color: '#f97316', desc: 'Acaba tu turno sin robar y obliga al siguiente a jugar 2 turnos.' },
  skip: { id: 'skip', name: 'Saltar', emoji: '⏭️', color: '#38bdf8', desc: 'Termina tu turno inmediatamente sin robar carta.' },
  favor: { id: 'favor', name: 'Favor', emoji: '🎁', color: '#a855f7', desc: 'Obliga a un rival a regalarte una carta de su mano.' },
  shuffle: { id: 'shuffle', name: 'Barajar', emoji: '🔀', color: '#eab308', desc: 'Mezcla por completo el mazo de robo.' },
  future: { id: 'future', name: 'Ver el Futuro', emoji: '🔮', color: '#ec4899', desc: 'Espía en secreto las 3 próximas cartas del mazo.' },
  nope: { id: 'nope', name: '¡NOPE!', emoji: '🚫', color: '#dc2626', desc: 'Anula cualquier acción rival o salva de un Ataque/Favor.' },
  cat_taco: { id: 'cat_taco', name: 'Tacocat', emoji: '🌮', color: '#f59e0b', isCat: true, desc: 'Juega 2 gatos iguales para robar 1 carta al azar a un rival.' },
  cat_melon: { id: 'cat_melon', name: 'Gato Sandía', emoji: '🍉', color: '#10b981', isCat: true, desc: 'Juega 2 gatos iguales para robar 1 carta al azar a un rival.' },
  cat_beard: { id: 'cat_beard', name: 'Gato Barbuda', emoji: '🧔', color: '#78716c', isCat: true, desc: 'Juega 2 gatos iguales para robar 1 carta al azar a un rival.' },
  cat_rainbow: { id: 'cat_rainbow', name: 'Gato Arcoíris', emoji: '🌈', color: '#06b6d4', isCat: true, desc: 'Juega 2 gatos iguales para robar 1 carta al azar a un rival.' }
};

// === 2. DIXIT (48 Poetic Surreal Art Cards) ===
export const DIXIT_CARDS = [
  ['d01', 'Reloj de Arena Lunar', '⏳🌙', '#1e1b4b', '#a855f7', ['tiempo', 'noche', 'eternidad', 'sueño']],
  ['d02', 'Barco entre las Nubes', '⛵☁️', '#0c4a6e', '#38bdf8', ['viaje', 'cielo', 'libertad', 'aventura']],
  ['d03', 'Llave del Bosque Dorado', '🗝️🌳', '#14532d', '#facc15', ['secreto', 'naturaleza', 'puerta', 'magia']],
  ['d04', 'Máscara de Cristal', '🎭💎', '#4c0519', '#f43f5e', ['teatro', 'oculto', 'fragilidad', 'identidad']],
  ['d05', 'Escalera hacia Saturno', '🪜🪐', '#312e81', '#818cf8', ['ambición', 'infinito', 'universo', 'altura']],
  ['d06', 'Faro en el Desierto', '🗼🏜️', '#78350f', '#f59e0b', ['esperanza', 'soledad', 'guía', 'espejismo']],
  ['d07', 'Mariposa de Fuego', '🦋🔥', '#7c2d12', '#fb923c', ['cambio', 'pasión', 'renacer', 'efímero']],
  ['d08', 'Biblioteca Sumergida', '📚🌊', '#164e63', '#22d3ee', ['sabiduría', 'olvido', 'profundo', 'historia']],
  ['d09', 'Árbol con Raíces de Estrellas', '🌲✨', '#064e3b', '#34d399', ['origen', 'cosmos', 'vida', 'destino']],
  ['d10', 'Espejo de los Recuerdos', '🪞🕰️', '#3b0764', '#e879f9', ['pasado', 'reflejo', 'nostalgia', 'verdad']],
  ['d11', 'Cuervo con Corona', '🐦‍⬛👑', '#18181b', '#eab308', ['poder', 'misterio', 'trono', 'sombra']],
  ['d12', 'Globo de Papel y Fuego', '🎈🔥', '#881337', '#fb7185', ['peligro', 'infancia', 'volar', 'riesgo']],
  ['d13', 'Puente de Cuerdas en la Niebla', '🌉🌫️', '#1e293b', '#94a3b8', ['duda', 'decisión', 'cruce', 'vértigo']],
  ['d14', 'Piano en la Montaña', '🎹🏔️', '#0f172a', '#60a5fa', ['música', 'silencio', 'cima', 'armonía']],
  ['d15', 'Reloj sin Agujas', '🕰️❓', '#422006', '#fbbf24', ['pausa', 'infinito', 'espera', 'presente']],
  ['d16', 'Ballena Voladora', '🐋🌌', '#172554', '#38bdf8', ['gigante', 'fantasía', 'mar', 'sueño']],
  ['d17', 'Laberinto de Rosas', '🌹🌀', '#4c0519', '#ec4899', ['amor', 'espinas', 'perdido', 'belleza']],
  ['d18', 'Títere Cortando sus Hilos', '🧵✂️', '#3f3f46', '#facc15', ['libertad', 'control', 'rebeldía', 'despertar']],
  ['d19', 'Ciudad dentro de una Bombilla', '🏙️💡', '#713f12', '#fde047', ['idea', 'futuro', 'encierro', 'luz']],
  ['d20', 'Gato Mirando un Eclipse', '🐈‍⬛🌒', '#09090b', '#c084fc', ['curiosidad', 'sombra', 'magia', 'noche']],
  ['d21', 'Tren de Hielo', '🚂❄️', '#083344', '#67e8f9', ['invierno', 'destino', 'frío', 'velocidad']],
  ['d22', 'Carta Embotellada en el Espacio', '🍾💌', '#1e1b4b', '#f472b6', ['mensaje', 'distancia', 'esperanza', 'soledad']],
  ['d23', 'Paraguas de Estrellas', '☂️⭐', '#172554', '#fde047', ['refugio', 'lluvia', 'protección', 'noche']],
  ['d24', 'Caballero de Origami', '🛡️📄', '#1e293b', '#f8fafc', ['valor', 'fragilidad', 'juego', 'honor']],
  ['d25', 'Volcán de Flores', '🌋🌺', '#7f1d1d', '#fb7185', ['explosión', 'primavera', 'fuerza', 'contraste']],
  ['d26', 'Búho Bibliotecario', '🦉📖', '#365314', '#a3e635', ['conocimiento', 'vigilia', 'consejo', 'sabio']],
  ['d27', 'Puerta en Medio del Mar', '🚪🌊', '#0c4a6e', '#2dd4bf', ['oportunidad', 'misterio', 'escape', 'horizonte']],
  ['d28', 'Dragón Durmiendo sobre Monedas', '🐉🪙', '#713f12', '#f59e0b', ['codicia', 'calma', 'tesoro', 'leyenda']],
  ['d29', 'Relámpago en un Frasco', '⚡🫙', '#312e81', '#facc15', ['energía', 'captura', 'tormenta', 'poder']],
  ['d30', 'Bailarina de Humo', '💃💨', '#4a044e', '#f0abfc', ['arte', 'efímero', 'danza', 'aire']],
  ['d31', 'Brújula que Apunta al Corazón', '🧭❤️', '#7f1d1d', '#f87171', ['intuición', 'amor', 'camino', 'norte']],
  ['d32', 'Castillo de Arena Gigante', '🏰🏖️', '#78350f', '#fcd34d', ['reino', 'verano', 'efímero', 'infancia']],
  ['d33', 'Lobo Aullando al Sol', '🐺☀️', '#7c2d12', '#fb923c', ['contradicción', 'instinto', 'amanecer', 'grito']],
  ['d34', 'Violín con Cuerdas de Luz', '🎻✨', '#4c1d95', '#c4b5fd', ['melodía', 'emoción', 'brillo', 'arte']],
  ['d35', 'Isla sobre una Tortuga', '🏝️🐢', '#065f46', '#4ade80', ['paciencia', 'hogar', 'mundo', 'lento']],
  ['d36', 'Reloj Derritiéndose en la Nieve', '⏰⛄', '#0f172a', '#38bdf8', ['surrealismo', 'frío', 'cambio', 'tiempo']],
  ['d37', 'Corona de Espinas Doradas', '👑🌿', '#422006', '#eab308', ['carga', 'realeza', 'sacrificio', 'gloria']],
  ['d38', 'Astronauta Regando una Flor', '👨‍🚀🌷', '#1e1b4b', '#f472b6', ['cuidado', 'soledad', 'vida', 'milagro']],
  ['d39', 'Ojo del Huracán en Calma', '🌀🕊️', '#164e63', '#e2e8f0', ['paz', 'caos', 'centro', 'equilibrio']],
  ['d40', 'Ajedrez en Llamas', '♟️🔥', '#450a0a', '#f97316', ['estrategia', 'guerra', 'sacrificio', 'tensión']],
  ['d41', 'Cometa Atada a un Ancla', '🪁⚓', '#0c4a6e', '#facc15', ['peso', 'deseo', 'imposible', 'tensión']],
  ['d42', 'Circo bajo la Lluvia', '🎪🌧️', '#581c87', '#fb7185', ['melancolía', 'espectáculo', 'color', 'alegría']],
  ['d43', 'Pájaro Mecánico en Jaula Abierta', '🐦⚙️', '#334155', '#fbbf24', ['duda', 'libertad', 'rutina', 'miedo']],
  ['d44', 'Sombra que Camina Sola', '👤🌑', '#09090b', '#94a3b8', ['doble', 'secreto', 'soledad', 'oscuro']],
  ['d45', 'Río de Estrellas Fugaces', '🌠🌊', '#1e1b4b', '#38bdf8', ['deseo', 'flujo', 'noche', 'magia']],
  ['d46', 'Ángel con Alas de Libros', '👼📖', '#312e81', '#fef08a', ['inspiración', 'vuelo', 'sabiduría', 'fe']],
  ['d47', 'Semilla Rompiendo el Asfalto', '🌱🛣️', '#14532d', '#4ade80', ['fuerza', 'resistencia', 'futuro', 'esperanza']],
  ['d48', 'Fénix en el Espejo', '🔥🦅', '#7c2d12', '#facc15', ['renacer', 'fuego', 'poder', 'transformación']]
].map(([id, title, emoji, bg, accent, clues]) => ({ id, title, emoji, bg, accent, clues }));

// === 3. EL MUS (Baraja Española 40 cartas · 8 Reyes) ===
export const MUS_SUITS = [
  { id: 'oros', name: 'Oros', emoji: '🪙', color: '#eab308' },
  { id: 'copas', name: 'Copas', emoji: '🏆', color: '#ef4444' },
  { id: 'espadas', name: 'Espadas', emoji: '⚔️', color: '#38bdf8' },
  { id: 'bastos', name: 'Bastos', emoji: '🪵', color: '#22c55e' }
];
export const MUS_RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
export const MUS_TARGET_PIEDRAS = 30;

// === 4. EL PARCHÍS (68-square Spanish board) ===
export const PARCHIS_COLORS = [
  { id: 'yellow', name: 'Amarillo', hex: '#eab308', startSq: 5, entrySq: 68 },
  { id: 'blue', name: 'Azul', hex: '#38bdf8', startSq: 22, entrySq: 17 },
  { id: 'red', name: 'Rojo', hex: '#ef4444', startSq: 39, entrySq: 34 },
  { id: 'green', name: 'Verde', hex: '#22c55e', startSq: 56, entrySq: 51 }
];
export const PARCHIS_SAFE_SQUARES = new Set([5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68]);

// === 5. LA OCA (63-square Spanish Goose Board) ===
export const OCA_GEESE = [5, 9, 14, 18, 23, 27, 32, 36, 41, 45, 50, 54, 59];
export const OCA_SPECIALS = {
  6: { type: 'bridge', target: 12, label: '🌉 Puente (→12)', extraTurn: true },
  12: { type: 'bridge', target: 6, label: '🌉 Puente (→6)', extraTurn: true },
  19: { type: 'inn', skip: 1, label: '🏨 Posada (-1 turno)' },
  26: { type: 'dice', target: 53, label: '🎲 Dados (→53)', extraTurn: true },
  31: { type: 'well', skip: 2, label: '🕳️ Pozo (-2 turnos)' },
  42: { type: 'maze', target: 30, label: '🌀 Laberinto (→30)' },
  52: { type: 'prison', skip: 2, label: '⛓️ Cárcel (-2 turnos)' },
  53: { type: 'dice', target: 26, label: '🎲 Dados (→26)', extraTurn: true },
  58: { type: 'death', target: 1, label: '💀 Calavera (→1)' },
  63: { type: 'goal', label: '🏆 Jardín de la Oca' }
};

// === 6. EL CONTINENTAL (7 Rondas Oficiales) ===
export const CONTINENTAL_ROUNDS = [
  { round: 1, deal: 6, trios: 2, runs: 0, label: 'Ronda 1: 2 Tríos' },
  { round: 2, deal: 7, trios: 1, runs: 1, label: 'Ronda 2: 1 Trío + 1 Escalera (4)' },
  { round: 3, deal: 8, trios: 0, runs: 2, label: 'Ronda 3: 2 Escaleras (4)' },
  { round: 4, deal: 9, trios: 3, runs: 0, label: 'Ronda 4: 3 Tríos' },
  { round: 5, deal: 10, trios: 2, runs: 1, label: 'Ronda 5: 2 Tríos + 1 Escalera (4)' },
  { round: 6, deal: 11, trios: 1, runs: 2, label: 'Ronda 6: 1 Trío + 2 Escaleras (4)' },
  { round: 7, deal: 12, trios: 0, runs: 3, label: 'Ronda 7: 3 Escaleras (4)' }
];

// === 7. EL IMPOSTOR (60 Palabras Secretas Españolas con Categoría y Pistas IA) ===
export const IMPOSTOR_WORDS = [
  ['Lugares', 'Playa', ['arena', 'verano', 'olas', 'toalla', 'sol', 'chiringuito']],
  ['Lugares', 'Hospital', ['médico', 'camilla', 'urgencias', 'bata', 'silencio', 'salud']],
  ['Lugares', 'Aeropuerto', ['maleta', 'vuelo', 'pasaporte', 'puerta', 'espera', 'avión']],
  ['Lugares', 'Cine', ['palomitas', 'oscuridad', 'pantalla', 'butaca', 'estreno', 'sonido']],
  ['Lugares', 'Biblioteca', ['silencio', 'estantería', 'leer', 'préstamo', 'estudio', 'papel']],
  ['Lugares', 'Gimnasio', ['pesas', 'sudor', 'espejo', 'música', 'esfuerzo', 'toalla']],
  ['Lugares', 'Supermercado', ['carro', 'pasillos', 'caja', 'ofertas', 'bolsa', 'lista']],
  ['Lugares', 'Museo', ['cuadros', 'historia', 'turistas', 'guía', 'silencio', 'arte']],
  ['Lugares', 'Estadio', ['gradas', 'césped', 'cánticos', 'foco', 'entrada', 'partido']],
  ['Lugares', 'Submarino', ['profundo', 'periscopio', 'presión', 'mar', 'metal', 'oculto']],
  ['Comida', 'Paella', ['arroz', 'domingo', 'azafrán', 'sartén', 'valencia', 'marisco']],
  ['Comida', 'Pizza', ['queso', 'horno', 'porciones', 'italia', 'masa', 'tomate']],
  ['Comida', 'Sushi', ['palillos', 'soja', 'arroz', 'japón', 'pescado', 'rollo']],
  ['Comida', 'Tortilla de Patatas', ['huevo', 'cebolla', 'sartén', 'pincho', 'bar', 'aceite']],
  ['Comida', 'Helado', ['frío', 'verano', 'cucurucho', 'sabores', 'derrite', 'postre']],
  ['Comida', 'Hamburguesa', ['pan', 'carne', 'queso', 'patatas', 'salsa', 'parrilla']],
  ['Comida', 'Churros', ['chocolate', 'mañana', 'frito', 'azúcar', 'feria', 'invierno']],
  ['Comida', 'Croquetas', ['bechamel', 'jamón', 'crujiente', 'abuela', 'tapa', 'frito']],
  ['Deportes', 'Fútbol', ['balón', 'portería', 'árbitro', 'gol', 'equipo', 'césped']],
  ['Deportes', 'Baloncesto', ['canasta', 'triple', 'botar', 'altura', 'cancha', 'equipo']],
  ['Deportes', 'Tenis', ['raqueta', 'red', 'tierra', 'saque', 'set', 'pelota']],
  ['Deportes', 'Natación', ['piscina', 'gafas', 'calle', 'agua', 'respirar', 'estilo']],
  ['Deportes', 'Fórmula 1', ['boxes', 'velocidad', 'ruedas', 'casco', 'circuito', 'motor']],
  ['Deportes', 'Boxeo', ['guantes', 'ring', 'campana', 'asalto', 'esquivar', 'saco']],
  ['Animales', 'Pingüino', ['hielo', 'esmoquin', 'frío', 'nadar', 'colonia', 'polo']],
  ['Animales', 'Camaleón', ['colores', 'lengua', 'rama', 'camuflaje', 'ojos', 'lento']],
  ['Animales', 'Elefante', ['trompa', 'memoria', 'sabana', 'orejas', 'manada', 'pesado']],
  ['Animales', 'Delfín', ['mar', 'salto', 'inteligente', 'sonar', 'grupo', 'aleta']],
  ['Animales', 'Pulpo', ['tentáculos', 'tinta', 'mar', 'galicia', 'escondite', 'ventosas']],
  ['Animales', 'Águila', ['vista', 'cielo', 'garras', 'montaña', 'plumas', 'libre']],
  ['Profesiones', 'Bombero', ['fuego', 'sirena', 'manguera', 'casco', 'rescate', 'escalera']],
  ['Profesiones', 'Astronauta', ['espacio', 'traje', 'cohete', 'luna', 'gravedad', 'órbita']],
  ['Profesiones', 'Chef', ['cocina', 'cuchillo', 'fuego', 'receta', 'sabor', 'delantal']],
  ['Profesiones', 'Detective', ['pistas', 'lupa', 'misterio', 'sospechoso', 'caso', 'gabardina']],
  ['Profesiones', 'Mago', ['cartas', 'truco', 'chistera', 'ilusión', 'escenario', 'secreto']],
  ['Profesiones', 'Pirata', ['barco', 'tesoro', 'parche', 'mapa', 'loro', 'isla']],
  ['Cine y Series', 'Star Wars', ['galaxia', 'espada', 'fuerza', 'nave', 'imperio', 'droide']],
  ['Cine y Series', 'Harry Potter', ['varita', 'colegio', 'lechuza', 'cicatriz', 'escoba', 'hechizo']],
  ['Cine y Series', 'El Señor de los Anillos', ['anillo', 'viaje', 'volcán', 'elfos', 'comarca', 'espada']],
  ['Cine y Series', 'Titanic', ['barco', 'iceberg', 'océano', 'amor', 'orquesta', 'frío']],
  ['Cine y Series', 'Jurassic Park', ['isla', 'dinosaurios', 'ámbar', 'parque', 'rugido', 'científico']],
  ['Cine y Series', 'La Casa de Papel', ['máscara', 'rojo', 'atraco', 'ciudades', 'plan', 'banco']],
  ['Videojuegos', 'Minecraft', ['bloques', 'pico', 'noche', 'construir', 'creeper', 'diamante']],
  ['Videojuegos', 'Super Mario', ['setas', 'tubería', 'princesa', 'bigote', 'saltar', 'monedas']],
  ['Videojuegos', 'Pokémon', ['bola', 'gimnasio', 'evolución', 'viaje', 'capturar', 'medallas']],
  ['Videojuegos', 'Tetris', ['piezas', 'líneas', 'caer', 'encajar', 'velocidad', 'bloques']],
  ['Objetos', 'Paraguas', ['lluvia', 'abrir', 'viento', 'varillas', 'mojado', 'invierno']],
  ['Objetos', 'Guitarra', ['cuerdas', 'música', 'acordes', 'madera', 'concierto', 'dedos']],
  ['Objetos', 'Reloj', ['muñeca', 'hora', 'agujas', 'tic-tac', 'puntual', 'tiempo']],
  ['Objetos', 'Bicicleta', ['pedales', 'cadena', 'casco', 'equilibrio', 'ruedas', 'carril']]
].map(([category, word, clues]) => ({ category, word, clues }));

// === 8. 7 WONDERS (7 Ancient Wonders + 3-Age Card Catalog) ===
export const SEVEN_WONDERS_LIST = [
  { id: 'rhodes', name: 'Coloso de Rodas', icon: '🗿', resource: 'ore', color: '#f97316', stages: [{ cost: { wood: 2 }, vp: 3, shields: 0 }, { cost: { clay: 2 }, vp: 0, shields: 2 }, { cost: { ore: 3 }, vp: 7, shields: 0 }] },
  { id: 'alexandria', name: 'Faro de Alejandría', icon: '🗼', resource: 'glass', color: '#38bdf8', stages: [{ cost: { stone: 2 }, vp: 3, coins: 0 }, { cost: { wood: 2 }, vp: 0, wildRes: true }, { cost: { glass: 2 }, vp: 7, coins: 0 }] },
  { id: 'ephesus', name: 'Templo de Artemisa', icon: '🏛️', resource: 'papyrus', color: '#a855f7', stages: [{ cost: { stone: 2 }, vp: 3, coins: 0 }, { cost: { wood: 2 }, vp: 0, coins: 9 }, { cost: { papyrus: 2 }, vp: 7, coins: 0 }] },
  { id: 'babylon', name: 'Jardines de Babilonia', icon: '🌿', resource: 'clay', color: '#22c55e', stages: [{ cost: { clay: 2 }, vp: 3 }, { cost: { wood: 2 }, vp: 0, wildSci: true }, { cost: { clay: 3 }, vp: 7 }] },
  { id: 'olympia', name: 'Estatua de Zeus', icon: '⚡', resource: 'wood', color: '#eab308', stages: [{ cost: { wood: 2 }, vp: 3 }, { cost: { stone: 2 }, vp: 5 }, { cost: { ore: 2 }, vp: 7 }] },
  { id: 'halicarnassus', name: 'Mausoleo', icon: '⚱️', resource: 'loom', color: '#ec4899', stages: [{ cost: { clay: 2 }, vp: 3 }, { cost: { ore: 2 }, vp: 4, coins: 4 }, { cost: { loom: 2 }, vp: 7 }] },
  { id: 'gizah', name: 'Pirámide de Guiza', icon: '🔺', resource: 'stone', color: '#f59e0b', stages: [{ cost: { stone: 2 }, vp: 3 }, { cost: { wood: 3 }, vp: 5 }, { cost: { stone: 4 }, vp: 8 }] }
];

export const SW_RES_ICONS = { wood: '🪵', stone: '🪨', clay: '🧱', ore: '⛏️', glass: '🔮', papyrus: '📜', loom: '🧵' };
export const SW_SCI_ICONS = { compass: '🧭', gear: '⚙️', tablet: '📐' };

// [age, id, name, type, color, cost, effect]
export const SEVEN_WONDERS_CARDS = [
  // Age 1
  [1, 'lumber_yard', 'Aserradero', 'brown', '#92400e', {}, { res: { wood: 1 } }],
  [1, 'stone_pit', 'Cantera', 'brown', '#92400e', {}, { res: { stone: 1 } }],
  [1, 'clay_pool', 'Alfarería', 'brown', '#92400e', {}, { res: { clay: 1 } }],
  [1, 'ore_vein', 'Mina de Hierro', 'brown', '#92400e', {}, { res: { ore: 1 } }],
  [1, 'glassworks', 'Cristalería', 'grey', '#64748b', {}, { res: { glass: 1 } }],
  [1, 'press', 'Prensa de Papiro', 'grey', '#64748b', {}, { res: { papyrus: 1 } }],
  [1, 'loom', 'Telar', 'grey', '#64748b', {}, { res: { loom: 1 } }],
  [1, 'altar', 'Altar', 'blue', '#2563eb', {}, { vp: 2 }],
  [1, 'theater', 'Teatro', 'blue', '#2563eb', {}, { vp: 2 }],
  [1, 'baths', 'Termas', 'blue', '#2563eb', { stone: 1 }, { vp: 3 }],
  [1, 'tavern', 'Taberna', 'yellow', '#ca8a04', {}, { coins: 5 }],
  [1, 'marketplace', 'Mercado', 'yellow', '#ca8a04', {}, { coins: 3, vp: 1 }],
  [1, 'stockade', 'Empalizada', 'red', '#dc2626', { wood: 1 }, { shields: 1 }],
  [1, 'barracks', 'Cuartel', 'red', '#dc2626', { ore: 1 }, { shields: 1 }],
  [1, 'guard_tower', 'Torre de Guardia', 'red', '#dc2626', { clay: 1 }, { shields: 1 }],
  [1, 'apothecary', 'Boticario', 'green', '#16a34a', { loom: 1 }, { sci: 'compass' }],
  [1, 'workshop', 'Taller', 'green', '#16a34a', { glass: 1 }, { sci: 'gear' }],
  [1, 'scriptorium', 'Scriptorium', 'green', '#16a34a', { papyrus: 1 }, { sci: 'tablet' }],

  // Age 2
  [2, 'sawmill', 'Gran Aserradero', 'brown', '#92400e', { coins: 1 }, { res: { wood: 2 } }],
  [2, 'quarry', 'Gran Cantera', 'brown', '#92400e', { coins: 1 }, { res: { stone: 2 } }],
  [2, 'brickyard', 'Ladrillera', 'brown', '#92400e', { coins: 1 }, { res: { clay: 2 } }],
  [2, 'foundry', 'Fundición', 'brown', '#92400e', { coins: 1 }, { res: { ore: 2 } }],
  [2, 'aqueduct', 'Acueducto', 'blue', '#2563eb', { stone: 2 }, { vp: 5 }],
  [2, 'temple', 'Templo', 'blue', '#2563eb', { wood: 1, clay: 1 }, { vp: 4 }],
  [2, 'statue', 'Estatua', 'blue', '#2563eb', { ore: 2 }, { vp: 4 }],
  [2, 'courthouse', 'Tribunal', 'blue', '#2563eb', { clay: 2 }, { vp: 4 }],
  [2, 'caravansery', 'Caravasar', 'yellow', '#ca8a04', { wood: 1 }, { coins: 4, vp: 2 }],
  [2, 'vineyard', 'Viñedo', 'yellow', '#ca8a04', {}, { coins: 6 }],
  [2, 'walls', 'Murallas', 'red', '#dc2626', { stone: 2 }, { shields: 2 }],
  [2, 'stables', 'Establos', 'red', '#dc2626', { clay: 1, wood: 1 }, { shields: 2 }],
  [2, 'archery', 'Campo de Tiro', 'red', '#dc2626', { wood: 2 }, { shields: 2 }],
  [2, 'dispensary', 'Dispensario', 'green', '#16a34a', { ore: 2 }, { sci: 'compass' }],
  [2, 'laboratory', 'Laboratorio', 'green', '#16a34a', { clay: 2 }, { sci: 'gear' }],
  [2, 'library', 'Biblioteca', 'green', '#16a34a', { stone: 2 }, { sci: 'tablet' }],

  // Age 3
  [3, 'pantheon', 'Panteón', 'blue', '#2563eb', { clay: 2, ore: 1, papyrus: 1 }, { vp: 7 }],
  [3, 'gardens', 'Jardines', 'blue', '#2563eb', { clay: 2, wood: 1 }, { vp: 5 }],
  [3, 'town_hall', 'Ayuntamiento', 'blue', '#2563eb', { stone: 2, ore: 1 }, { vp: 6 }],
  [3, 'palace', 'Palacio', 'blue', '#2563eb', { stone: 1, wood: 1, ore: 1, clay: 1 }, { vp: 8 }],
  [3, 'senate', 'Senado', 'blue', '#2563eb', { wood: 2, stone: 1 }, { vp: 6 }],
  [3, 'fortifications', 'Fortificaciones', 'red', '#dc2626', { ore: 2, stone: 1 }, { shields: 3 }],
  [3, 'circus', 'Circo', 'red', '#dc2626', { stone: 2, ore: 1 }, { shields: 3 }],
  [3, 'arsenal', 'Arsenal', 'red', '#dc2626', { wood: 2, ore: 1 }, { shields: 3 }],
  [3, 'siege', 'Taller de Asedio', 'red', '#dc2626', { clay: 2, wood: 1 }, { shields: 3 }],
  [3, 'lodge', 'Logia', 'green', '#16a34a', { clay: 2, loom: 1 }, { sci: 'compass' }],
  [3, 'observatory', 'Observatorio', 'green', '#16a34a', { ore: 2, glass: 1 }, { sci: 'gear' }],
  [3, 'university', 'Universidad', 'green', '#16a34a', { wood: 2, papyrus: 1 }, { sci: 'tablet' }],
  [3, 'haven', 'Puerto Comercial', 'yellow', '#ca8a04', { wood: 1, ore: 1 }, { coins: 5, vp: 4 }],
  [3, 'arena', 'Arena', 'yellow', '#ca8a04', { stone: 2 }, { coins: 4, vp: 4 }],
  [3, 'builders_guild', 'Gremio de Constructores', 'purple', '#7c3aed', { stone: 2, clay: 1 }, { vp: 6 }],
  [3, 'scientists_guild', 'Gremio de Sabios', 'purple', '#7c3aed', { wood: 2, ore: 1 }, { vp: 4, wildSci: true }],
  [3, 'magistrates_guild', 'Gremio de Magistrados', 'purple', '#7c3aed', { wood: 2, stone: 1 }, { vp: 6 }]
].map(([age, id, name, type, color, cost, effect]) => ({ age, id, name, type, color, cost, effect }));

// === 9. CIUDADELAS (8 Characters + 28 Districts) ===
export const CITADELS_ROLES = [
  { rank: 1, id: 'assassin', name: 'Asesino', icon: '🗡️', color: '#64748b', desc: 'Elige a otro personaje para asesinarlo (pierde su turno).' },
  { rank: 2, id: 'thief', name: 'Ladrón', icon: '🧤', color: '#475569', desc: 'Elige a un personaje (rango 3–8) y róbale todo su oro.' },
  { rank: 3, id: 'magician', name: 'Mago', icon: '🧙', color: '#a855f7', desc: 'Intercambia tu mano con un rival o renueva tus cartas.' },
  { rank: 4, id: 'king', name: 'Rey', icon: '👑', color: '#eab308', districtColor: 'noble', desc: 'Toma la Corona (elige primero) y gana +1 oro por distrito Noble.' },
  { rank: 5, id: 'bishop', name: 'Obispo', icon: '⛪', color: '#38bdf8', districtColor: 'religious', desc: 'Inmune al Condotiero y gana +1 oro por distrito Religioso.' },
  { rank: 6, id: 'merchant', name: 'Mercader', icon: '💰', color: '#22c55e', districtColor: 'trade', desc: '+1 oro extra automático y +1 oro por distrito Comercial.' },
  { rank: 7, id: 'architect', name: 'Arquitecto', icon: '📐', color: '#f59e0b', desc: 'Roba 2 cartas extra y puede construir hasta 3 distritos en su turno.' },
  { rank: 8, id: 'warlord', name: 'Condotiero', icon: '⚔️', color: '#ef4444', districtColor: 'military', desc: '+1 oro por distrito Militar y puede destruir un distrito rival pagando coste-1.' }
];

export const CITADELS_DISTRICT_COLORS = {
  noble: { name: 'Noble', hex: '#eab308', icon: '👑' },
  religious: { name: 'Religioso', hex: '#38bdf8', icon: '⛪' },
  trade: { name: 'Comercial', hex: '#22c55e', icon: '💰' },
  military: { name: 'Militar', hex: '#ef4444', icon: '⚔️' },
  unique: { name: 'Maravilla', hex: '#a855f7', icon: '✨' }
};

export const CITADELS_DISTRICTS = [
  ['manor', 'Señorío', 'noble', 3, 4],
  ['castle', 'Castillo', 'noble', 4, 4],
  ['palace', 'Palacio Real', 'noble', 5, 3],
  ['temple', 'Templo', 'religious', 1, 3],
  ['church', 'Iglesia', 'religious', 2, 4],
  ['monastery', 'Monasterio', 'religious', 3, 3],
  ['cathedral', 'Catedral', 'religious', 5, 2],
  ['tavern', 'Taberna', 'trade', 1, 4],
  ['market', 'Mercado', 'trade', 2, 4],
  ['trading_post', 'Lonja', 'trade', 2, 3],
  ['docks', 'Puerto', 'trade', 3, 3],
  ['harbor', 'Astillero', 'trade', 4, 3],
  ['town_hall', 'Ayuntamiento', 'trade', 5, 2],
  ['watchtower', 'Atalaya', 'military', 1, 3],
  ['prison', 'Prisión', 'military', 2, 3],
  ['battlefield', 'Cuartel', 'military', 3, 3],
  ['fortress', 'Fortaleza', 'military', 5, 2],
  ['haunted', 'Barrio Encantado', 'unique', 2, 1],
  ['keep', 'Torreón Inexpugnable', 'unique', 3, 1],
  ['laboratory', 'Laboratorio Alquímico', 'unique', 5, 1],
  ['library', 'Gran Biblioteca', 'unique', 6, 1],
  ['university', 'Universidad (Vale 8)', 'unique', 6, 1, 8],
  ['dragon_gate', 'Puerta del Dragón (Vale 8)', 'unique', 6, 1, 8]
].map(([id, name, color, cost, count, vp]) => ({ id, name, color, cost, count, vp: vp || cost }));
