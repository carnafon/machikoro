/**
 * Dead of Winter: A Crossroads Game — Shared Locations, Survivors, Item Cards,
 * Main Objectives, Secret/Betrayer Objectives, Crises, Crossroads & 3D Winter Layout.
 */

export const DOW_LOCATIONS = {
  colony: {
    id: 'colony',
    name: 'La Colonia',
    emoji: '🏕️',
    color: '#f59e0b',
    roofColor: '#78350f',
    x: 0,
    z: 0,
    maxZombies: 6,
    isColony: true,
    specialty: 'Refugio, Comida y Basura'
  },
  police: {
    id: 'police',
    name: 'Comisaría',
    emoji: '🚔',
    color: '#3b82f6',
    roofColor: '#1e3a8a',
    x: 0,
    z: -14.5,
    maxZombies: 4,
    isColony: false,
    specialty: 'Armas 🔫'
  },
  grocery: {
    id: 'grocery',
    name: 'Supermercado',
    emoji: '🛒',
    color: '#22c55e',
    roofColor: '#14532d',
    x: 13.5,
    z: -7.2,
    maxZombies: 4,
    isColony: false,
    specialty: 'Comida 🥫'
  },
  hospital: {
    id: 'hospital',
    name: 'Hospital',
    emoji: '🏥',
    color: '#ef4444',
    roofColor: '#7f1d1d',
    x: 13.5,
    z: 7.2,
    maxZombies: 4,
    isColony: false,
    specialty: 'Medicina 💊'
  },
  gas: {
    id: 'gas',
    name: 'Gasolinera',
    emoji: '⛽',
    color: '#f97316',
    roofColor: '#7c2d12',
    x: 0,
    z: 14.5,
    maxZombies: 4,
    isColony: false,
    specialty: 'Combustible ⛽'
  },
  school: {
    id: 'school',
    name: 'Escuela',
    emoji: '🏫',
    color: '#eab308',
    roofColor: '#713f12',
    x: -13.5,
    z: 7.2,
    maxZombies: 4,
    isColony: false,
    specialty: 'Herramientas 🔧'
  },
  library: {
    id: 'library',
    name: 'Biblioteca',
    emoji: '📚',
    color: '#a855f7',
    roofColor: '#581c87',
    x: -13.5,
    z: -7.2,
    maxZombies: 4,
    isColony: false,
    specialty: 'Suministros variados 📦'
  }
};

export const DOW_LOCATION_LIST = Object.values(DOW_LOCATIONS);
export const DOW_EXTERIOR_IDS = DOW_LOCATION_LIST.filter((l) => !l.isColony).map((l) => l.id);

export const DOW_ITEM_TYPES = {
  food: {
    id: 'food',
    name: 'Comida',
    emoji: '🥫',
    color: '#22c55e',
    bg: '#14532d',
    desc: 'Añade +1 Comida al suministro de la Colonia o apórtala a la Crisis.'
  },
  medicine: {
    id: 'medicine',
    name: 'Medicina',
    emoji: '💊',
    color: '#ef4444',
    bg: '#7f1d1d',
    desc: 'Cura 1 Herida o Congelación de un superviviente tuyo, o apórtala a la Crisis.'
  },
  weapon: {
    id: 'weapon',
    name: 'Arma',
    emoji: '🔫',
    color: '#3b82f6',
    bg: '#1e3a8a',
    desc: 'Elimina 1 zombi en la zona de tu superviviente SIN tirar Dado de Exposición ni gastar dado.'
  },
  fuel: {
    id: 'fuel',
    name: 'Combustible',
    emoji: '⛽',
    color: '#f97316',
    bg: '#7c2d12',
    desc: 'Viaja seguro (sin Dado de Exposición) o apórtalo a la Crisis.'
  },
  tool: {
    id: 'tool',
    name: 'Herramienta',
    emoji: '🔧',
    color: '#eab308',
    bg: '#713f12',
    desc: 'Construye 1 Barricada gratis en la zona de tu superviviente o apórtala a la Crisis.'
  },
  junk: {
    id: 'junk',
    name: 'Chatarra',
    emoji: '🗑️',
    color: '#94a3b8',
    bg: '#1e293b',
    desc: 'Sin utilidad directa... salvo para engañar o sabotear una Crisis en secreto.'
  }
};

export const DOW_SURVIVORS = [
  { id: 'sparky', name: 'Sparky', role: 'Perro Acrobático', emoji: '🐕', attack: 2, search: 2, bonus: 'Ágil en combate y búsqueda' },
  { id: 'gabriel', name: 'Gabriel', role: 'Bombero', emoji: '🧑‍🚒', attack: 2, search: 3, bonus: 'Fuerte contra zombis' },
  { id: 'olivia', name: 'Olivia', role: 'Doctora', emoji: '👩‍⚕️', attack: 4, search: 2, bonus: 'Experta buscando medicinas' },
  { id: 'forest', name: 'Forest', role: 'Cazador', emoji: '🏹', attack: 2, search: 3, bonus: 'Cazador letal del bosque' },
  { id: 'carla', name: 'Carla', role: 'Despachadora', emoji: '👮‍♀️', attack: 3, search: 2, bonus: 'Rápida registrando edificios' },
  { id: 'brandon', name: 'Brandon', role: 'Conserje', emoji: '🧹', attack: 3, search: 3, bonus: 'Superviviente equilibrado' },
  { id: 'maria', name: 'María', role: 'Profesora', emoji: '👩‍🏫', attack: 4, search: 2, bonus: 'Gran rastreadora' },
  { id: 'mike', name: 'Mike', role: 'Ninja', emoji: '🥷', attack: 1, search: 4, bonus: 'Mata zombis con 1+' },
  { id: 'janet', name: 'Janet', role: 'Enfermera', emoji: '🩺', attack: 4, search: 2, bonus: 'Encuentra suministros rápido' },
  { id: 'david', name: 'David', role: 'Contable', emoji: '🕶️', attack: 3, search: 2, bonus: 'Meticuloso buscando recursos' }
];

export const DOW_MAIN_OBJECTIVES = [
  {
    id: 'samples',
    name: 'Muestras de la Plaga',
    emoji: '🧬',
    rounds: 5,
    startMorale: 6,
    targetKills: 10,
    desc: 'Eliminad al menos 10 zombis entre toda la Colonia antes de que acabe la Ronda 5.'
  },
  {
    id: 'stockpile',
    name: 'Reservas para el Invierno',
    emoji: '🥫',
    rounds: 5,
    startMorale: 6,
    desc: 'Sobrevivid con Moral > 0 y acumulad al menos 6 Comidas en el suministro de la Colonia.'
  },
  {
    id: 'fortress',
    name: 'Fortaleza Inexpugnable',
    emoji: '🛡️',
    rounds: 5,
    startMorale: 6,
    targetBarricades: 4,
    desc: 'Construid al menos 4 Barricadas activas en el tablero y mantened Moral ≥ 3.'
  }
];

export const DOW_SECRET_OBJECTIVES = [
  { id: 'hoard_meds', isBetrayer: false, name: 'Botiquín Privado', emoji: '💊', needType: 'medicine', needCount: 2, desc: 'Cumple el Objetivo Principal y termina con al menos 2 Medicinas en tu mano.' },
  { id: 'hoard_weapons', isBetrayer: false, name: 'Arsenal Personal', emoji: '🔫', needType: 'weapon', needCount: 2, desc: 'Cumple el Objetivo Principal y termina con al menos 2 Armas en tu mano.' },
  { id: 'hoard_food', isBetrayer: false, name: 'Despensa Oculta', emoji: '🥫', needType: 'food', needCount: 2, desc: 'Cumple el Objetivo Principal y termina con al menos 2 Comidas en tu mano.' },
  { id: 'hoard_tools', isBetrayer: false, name: 'Manitas del Refugio', emoji: '🔧', needType: 'tool', needCount: 2, desc: 'Cumple el Objetivo Principal y termina con al menos 2 Herramientas en tu mano.' },
  { id: 'hoard_fuel', isBetrayer: false, name: 'Plan de Huida', emoji: '⛽', needType: 'fuel', needCount: 2, desc: 'Cumple el Objetivo Principal y termina con al menos 2 Combustibles en tu mano.' },
  { id: 'hoard_any', isBetrayer: false, name: 'Superviviente Preparado', emoji: '🎒', needType: 'any', needCount: 4, desc: 'Cumple el Objetivo Principal y termina con al menos 4 cartas en tu mano.' }
];

export const DOW_BETRAYER_OBJECTIVES = [
  { id: 'betray_arms', isBetrayer: true, name: 'TRAIDOR: Señor de la Guerra', emoji: '🗡️', needType: 'weapon', needCount: 1, desc: '¡ERES EL TRAIDOR! Lleva la Moral de la Colonia a 0 y ten al menos 1 Arma en tu mano.' },
  { id: 'betray_escape', isBetrayer: true, name: 'TRAIDOR: Fuga en Solitario', emoji: '🔥', needType: 'fuel', needCount: 1, desc: '¡ERES EL TRAIDOR! Lleva la Moral de la Colonia a 0 y ten al menos 1 Combustible en tu mano.' },
  { id: 'betray_chaos', isBetrayer: true, name: 'TRAIDOR: Saboteador', emoji: '💀', needType: 'any', needCount: 3, desc: '¡ERES EL TRAIDOR! Lleva la Moral de la Colonia a 0 y conserva al menos 3 cartas en tu mano.' }
];

export const DOW_CRISES = [
  { id: 'crisis_food', name: 'Hambruna Helada', needType: 'food', emoji: '🥫', desc: 'Aportad Comida en secreto o la Colonia perderá -2 Moral.' },
  { id: 'crisis_meds', name: 'Brote de Fiebre', needType: 'medicine', emoji: '💊', desc: 'Aportad Medicina en secreto o la Colonia perderá -2 Moral.' },
  { id: 'crisis_fuel', name: 'Tormenta Polar', needType: 'fuel', emoji: '⛽', desc: 'Aportad Combustible en secreto o la Colonia perderá -2 Moral.' },
  { id: 'crisis_weapons', name: 'Asedio Nocturno', needType: 'weapon', emoji: '🔫', desc: 'Aportad Armas en secreto o la Colonia perderá -2 Moral.' },
  { id: 'crisis_tools', name: 'Muros Quebrados', needType: 'tool', emoji: '🔧', desc: 'Aportad Herramientas en secreto o la Colonia perderá -2 Moral.' }
];

export const DOW_CROSSROADS = [
  {
    id: 'cr_stranger',
    title: '🚪 Llamada en la Tormenta',
    trigger: 'move',
    story: 'Encuentras a un viajero congelado pidiendo refugio con una mochila pesada. Parece desesperado.',
    optionA: { label: '🤝 Ayudarle (+1 Moral, -1 Comida)', morale: 1, food: -1, drawItem: null, zombie: 0 },
    optionB: { label: '🎒 Saquear su mochila (-1 Moral, +2 cartas)', morale: -1, food: 0, drawItem: 'random2', zombie: 0 }
  },
  {
    id: 'cr_stash',
    title: '📦 Alijo Oculto bajo la Nieve',
    trigger: 'search',
    story: 'Descubres un sótano cerrado lleno de cajas intactas, pero oyes gruñidos al fondo de las escaleras.',
    optionA: { label: '🔦 Bajar a por todo (+2 cartas, +2 Zombis aquí)', morale: 0, food: 0, drawItem: 'random2', zombie: 2 },
    optionB: { label: '🧱 Sellar la trampilla (+1 Barricada aquí)', morale: 0, food: 0, barricade: true, zombie: 0 }
  },
  {
    id: 'cr_radio',
    title: '📻 Transmisión de Emergencia',
    trigger: 'attack',
    story: 'Una radio militar avisa de un convoy cercano. Encender una bengala elevaría el ánimo, pero atraerá zombis.',
    optionA: { label: '🎆 Lanzar bengala (+1 Moral, +2 Zombis en Colonia)', morale: 1, food: 0, colonyZombies: 2 },
    optionB: { label: '🤫 Mantener silencio (+1 Arma para ti)', morale: 0, food: 0, drawItem: 'weapon' }
  },
  {
    id: 'cr_medicine_van',
    title: '🚑 Ambulancia Abandonada',
    trigger: 'move',
    story: 'Una ambulancia volcada bloquea la calle. Hay medicinas dentro, pero las puertas están heladas.',
    optionA: { label: '💊 Forzar la puerta (+1 Medicina y +1 Comida)', morale: 0, food: 0, drawItem: 'med_food', zombie: 1 },
    optionB: { label: '❄️ Seguir adelante sin hacer ruido (+1 Combustible)', morale: 0, food: 0, drawItem: 'fuel' }
  }
];

export const DOW_SEAT_COLORS = ['#38bdf8', '#f59e0b', '#ec4899', '#22c55e', '#a855f7'];
