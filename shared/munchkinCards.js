/**
 * Munchkin — Base Game + 8 Selectable Official Expansions!
 * Players choose which expansions to enable from the Lobby / Waiting Room before starting.
 */

export const MUNCHKIN_EXPANSIONS = [
  { id: 'exp2_hacha', num: 2, name: '2 · Hacha Descomunal', icon: '🪓', desc: 'Raza Orco, objetos descomunales y monstruos clásicos.' },
  { id: 'exp3_pifias', num: 3, name: '3 · Pifias Clericales', icon: '🎻', desc: 'Raza Gnomo, Clase Bardo y tesoros extravagantes.' },
  { id: 'exp4_monturas', num: 4, name: '4 · ¡Qué Locura de Monturas!', icon: '🐉', desc: 'Monturas fieles (+Fuerza) y Escuderos.' },
  { id: 'exp5_exploradores', num: 5, name: '5 · Exploradores Explotadores', icon: '🏹', desc: 'Clase Explorador, doma monstruos y armas rúnicas.' },
  { id: 'exp6_mazmorras', num: 6, name: '6 · Mazmorras Majaretas', icon: '🏰', desc: 'Cartas de Mazmorra que alteran las reglas de toda la mesa.' },
  { id: 'exp7_trampas', num: 7, name: '7 · Más Trampas (Cheat with Both Hands)', icon: '🃏', desc: 'Súper-potenciadores de monstruos y trampas épicas.' },
  { id: 'exp8_mitad', num: 8, name: '8 · Mitad de Caballo', icon: '🐴', desc: 'Razas Centauro y Hombre Lagarto + botín salvaje.' },
  { id: 'exp9_jurasico', num: 9, name: '9 · Jurásico Muerto', icon: '🦖', desc: 'Dinosaurios gigantes, monturas prehistóricas y fósiles.' }
];

export const MUNCHKIN_BASE_DOORS = [
  // Monsters (Base)
  { id: 'm_planta', kind: 'monster', name: 'Planta de Maceta', level: 1, treasures: 1, levelsGain: 1, badStuff: 'Sin daño, solo vergüenza.', badEffect: 'none', icon: '🪴' },
  { id: 'm_babosa', kind: 'monster', name: 'Babosa Gelatinosa', level: 2, treasures: 1, levelsGain: 1, badStuff: 'Pierdes 1 objeto equipado.', badEffect: 'lose_item', icon: '🟢' },
  { id: 'm_goblin', kind: 'monster', name: 'Goblin Mutilado', level: 1, treasures: 1, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '👺' },
  { id: 'm_ratas', kind: 'monster', name: 'Ratas en un Palo', level: 2, treasures: 1, levelsGain: 1, badStuff: 'Descartas 1 carta de mano.', badEffect: 'lose_card', icon: '🐀' },
  { id: 'm_pitbull', kind: 'monster', name: 'Pitbull Alado', level: 4, treasures: 2, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '🐕' },
  { id: 'm_orco', kind: 'monster', name: '3.872 Orcos', level: 10, treasures: 3, levelsGain: 1, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '👹' },
  { id: 'm_troll', kind: 'monster', name: 'Troll de Internet', level: 8, treasures: 2, levelsGain: 1, badStuff: 'Pierdes tu mejor objeto.', badEffect: 'lose_item', icon: '🧌' },
  { id: 'm_vampiro', kind: 'monster', name: 'Vampiro Horripilante', level: 12, treasures: 3, levelsGain: 1, undead: true, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '🧛' },
  { id: 'm_balrog', kind: 'monster', name: 'Balrog', level: 18, treasures: 5, levelsGain: 2, badStuff: '¡Mueres! Pierdes equipo y mano (vuelves a Nivel 1 no, conservas nivel y robas 4).', badEffect: 'death', icon: '🔥' },
  { id: 'm_dragon', kind: 'monster', name: 'Dragón de Plutonio', level: 20, treasures: 5, levelsGain: 2, badStuff: '¡Frito al instante! Pierdes tu equipo y mano.', badEffect: 'death', icon: '🐉' },
  { id: 'm_arana', kind: 'monster', name: 'Araña Gigante', level: 6, treasures: 2, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '🕷️' },
  { id: 'm_golem', kind: 'monster', name: 'Gólem de Piedra', level: 14, treasures: 4, levelsGain: 1, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '🗿' },
  { id: 'm_hipogrifo', kind: 'monster', name: 'Hipogrifo', level: 16, treasures: 4, levelsGain: 2, badStuff: 'Pierdes 2 objetos.', badEffect: 'lose_item', icon: '🦅' },
  { id: 'm_esqueleto', kind: 'monster', name: 'Sr. Huesos', level: 3, treasures: 1, levelsGain: 1, undead: true, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '💀' },

  // Races & Classes (Base)
  { id: 'r_elf', kind: 'race', raceName: 'Elfo', name: 'Raza: Elfo', desc: '+1 a Huir y +1 Nivel cuando ayudas a alguien en combate.', icon: '🧝' },
  { id: 'r_dwarf', kind: 'race', raceName: 'Enano', name: 'Raza: Enano', desc: '+1 Fuerza, 6 cartas en mano y Objetos Grandes sin límite.', icon: '⛏️' },
  { id: 'r_halfling', kind: 'race', raceName: 'Mediano', name: 'Raza: Mediano', desc: 'Vendes objetos al doble de valor (+1 Nivel cada 500 oro).', icon: '🍀' },
  { id: 'c_warrior', kind: 'class', className: 'Guerrero', name: 'Clase: Guerrero', desc: 'Ganas los empates en combate y +1 Fuerza pasiva.', icon: '⚔️' },
  { id: 'c_wizard', kind: 'class', className: 'Mago', name: 'Clase: Mago', desc: '+2 a Huir y +1 Fuerza arcana en combate.', icon: '🧙' },
  { id: 'c_cleric', kind: 'class', className: 'Clérigo', name: 'Clase: Clérigo', desc: '+3 Fuerza contra No-Muertos y +1 Fuerza general.', icon: '⛪' },
  { id: 'c_thief', kind: 'class', className: 'Ladrón', name: 'Clase: Ladrón', desc: '+2 Fuerza furtiva al apuñalar por la espalda.', icon: '🗡️' },

  // Curses & Monster Enhancers (Base)
  { id: 'cur_pollo', kind: 'curse', name: 'Maldición: Pollo en la Cabeza', desc: 'Pierdes 1 Nivel inmediatamente.', curseEffect: 'lose_level', icon: '🐔' },
  { id: 'cur_impuesto', kind: 'curse', name: 'Maldición: Impuesto de Renta', desc: 'Pierdes 1 objeto equipado.', curseEffect: 'lose_item', icon: '💸' },
  { id: 'enh_enraged', kind: 'enhancer', name: 'Monstruo Enfurecido (+5)', bonus: 5, extraTreasures: 1, desc: 'Añade +5 al monstruo en combate (+1 Tesoro).', icon: '💢' },
  { id: 'enh_baby', kind: 'enhancer', name: 'Monstruo Bebé (-5)', bonus: -5, extraTreasures: -1, desc: 'Reduce -5 al monstruo en combate (mín. 1 Tesoro).', icon: '🍼' }
];

export const MUNCHKIN_BASE_TREASURES = [
  // Equipment (Head, Armor, Foot, Hand [1H/2H], Bonus)
  { id: 't_casco', kind: 'item', slot: 'head', name: 'Casco con Cuernos', bonus: 2, gold: 400, icon: '🪖' },
  { id: 't_corona', kind: 'item', slot: 'head', name: 'Yelmo del Valor', bonus: 3, gold: 600, icon: '👑' },
  { id: 't_armadura', kind: 'item', slot: 'armor', name: 'Armadura Babosa', bonus: 2, gold: 300, icon: '🛡️' },
  { id: 't_mithril', kind: 'item', slot: 'armor', big: true, name: 'Cota de Mithril', bonus: 3, gold: 600, icon: '🦺' },
  { id: 't_botas', kind: 'item', slot: 'foot', name: 'Botas de Patear Traseros', bonus: 2, gold: 400, icon: '👢' },
  { id: 't_sandalias', kind: 'item', slot: 'foot', runBonus: 1, name: 'Botas de Correr Muy Rápido', bonus: 1, gold: 300, desc: '+1 Fuerza y +1 a Huir.', icon: '👟' },
  { id: 't_espada', kind: 'item', slot: 'hand', hands: 1, name: 'Espada Ancha', bonus: 3, gold: 500, icon: '⚔️' },
  { id: 't_motosierra', kind: 'item', slot: 'hand', hands: 2, big: true, name: 'Motosierra de Mutilación', bonus: 4, gold: 700, icon: '🪚' },
  { id: 't_baston', kind: 'item', slot: 'hand', hands: 2, big: true, name: 'Bastón de Napalm', bonus: 5, gold: 800, icon: '🔥' },
  { id: 't_escudo', kind: 'item', slot: 'hand', hands: 1, big: true, name: 'Escudo de Ubicuidad', bonus: 4, gold: 600, icon: '🔰' },
  { id: 't_rodilleras', kind: 'item', slot: 'bonus', name: 'Rodilleras de Seducción', bonus: 2, gold: 400, icon: '🦵' },
  { id: 't_capa', kind: 'item', slot: 'bonus', name: 'Capa de Oscuridad', bonus: 3, gold: 500, icon: '🧛' },
  { id: 't_anillo', kind: 'item', slot: 'bonus', name: 'Anillo de Poder Dudoso', bonus: 2, gold: 400, icon: '💍' },

  // One-shot Combat Potions
  { id: 'p_fuego', kind: 'oneshot', name: 'Poción de Halitosis (+3)', bonus: 3, gold: 200, desc: '+3 a tu lado o al monstruo en combate.', icon: '🧪' },
  { id: 'p_bomba', kind: 'oneshot', name: 'Bomba Eléctrica (+5)', bonus: 5, gold: 300, desc: '+5 en un combate.', icon: '💣' },
  { id: 'p_hielo', kind: 'oneshot', name: 'Poción Congelante (+3)', bonus: 3, gold: 200, desc: '+3 en un combate.', icon: '🧊' },
  { id: 'p_muro', kind: 'oneshot', name: 'Muro Instantáneo (Huye)', bonus: 0, autoEscape: true, gold: 300, desc: 'Escapas automáticamente del combate actual.', icon: '🧱' },

  // Go Up A Level (GUAL)
  { id: 'g_soborno', kind: 'gual', name: 'Soborna al Master (+1 Nivel)', gold: 0, desc: 'Sube 1 Nivel gratis (no puede darte el Nivel 10).', icon: '⬆️' },
  { id: 'g_hija', kind: 'gual', name: 'Salva al Gato (+1 Nivel)', gold: 0, desc: 'Sube 1 Nivel gratis (hasta Nivel 9).', icon: '⭐' },
  { id: 'g_pocion', kind: 'gual', name: 'Poción de Subir Nivel (+1)', gold: 0, desc: 'Sube 1 Nivel gratis (hasta Nivel 9).', icon: '🏆' }
];

export const MUNCHKIN_EXPANSION_CARDS = {
  exp2_hacha: {
    doors: [
      { id: 'e2_orc', kind: 'race', raceName: 'Orco', name: 'Raza: Orco', desc: '+2 Fuerza bruta y +1 Nivel extra si vences por ≥10 de diferencia.', icon: '👹' },
      { id: 'e2_m1', kind: 'monster', name: 'Calamarzilla', level: 18, treasures: 4, levelsGain: 2, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '🦑' },
      { id: 'e2_m2', kind: 'monster', name: 'Pinocho Poseído', level: 5, treasures: 2, levelsGain: 1, badStuff: 'Pierdes 1 objeto.', badEffect: 'lose_item', icon: '🤥' },
      { id: 'e2_enh', kind: 'enhancer', name: 'Monstruo Descomunal (+8)', bonus: 8, extraTreasures: 2, desc: '+8 al monstruo (+2 Tesoros).', icon: '🌋' }
    ],
    treasures: [
      { id: 'e2_axe', kind: 'item', slot: 'hand', hands: 2, big: true, name: 'Hacha Descomunal', bonus: 5, gold: 900, icon: '🪓' },
      { id: 'e2_belt', kind: 'item', slot: 'bonus', name: 'Cinturón de Fuerza Ogro', bonus: 3, gold: 500, icon: '🥋' },
      { id: 'e2_gual', kind: 'gual', name: 'Afila tu Hacha (+1 Nivel)', gold: 0, desc: 'Sube 1 Nivel (hasta Nivel 9).', icon: '⬆️' }
    ]
  },
  exp3_pifias: {
    doors: [
      { id: 'e3_gnome', kind: 'race', raceName: 'Gnomo', name: 'Raza: Gnomo', desc: '+2 Fuerza con ilusiones y +1 a Huir.', icon: '🍄' },
      { id: 'e3_bard', kind: 'class', className: 'Bardo', name: 'Clase: Bardo', desc: '+2 Fuerza musical y robas +1 Tesoro extra al ganar combates.', icon: '🎻' },
      { id: 'e3_m1', kind: 'monster', name: 'Tequila Mockingbird', level: 7, treasures: 2, levelsGain: 1, badStuff: 'Descartas 2 cartas.', badEffect: 'lose_card', icon: '🐦' },
      { id: 'e3_m2', kind: 'monster', name: 'Gato de Schrödinger', level: 11, treasures: 3, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '🐈‍⬛' }
    ],
    treasures: [
      { id: 'e3_lute', kind: 'item', slot: 'hand', hands: 2, name: 'Laúd Ensordecedor', bonus: 4, gold: 600, icon: '🎸' },
      { id: 'e3_hat', kind: 'item', slot: 'head', name: 'Sombrero de Pluma Épica', bonus: 3, gold: 500, icon: '🎩' },
      { id: 'e3_pot', kind: 'oneshot', name: 'Poción de Pifia (+4)', bonus: 4, gold: 300, desc: '+4 en combate.', icon: '⚗️' }
    ]
  },
  exp4_monturas: {
    doors: [
      { id: 'e4_st1', kind: 'steed', name: 'Montura: Dragón Domesticado', bonus: 4, desc: 'Montura fiel que otorga +4 Fuerza permanente.', icon: '🐲' },
      { id: 'e4_st2', kind: 'steed', name: 'Montura: Tigre Dientes de Sable', bonus: 3, desc: 'Montura salvaje (+3 Fuerza).', icon: '🐯' },
      { id: 'e4_st3', kind: 'steed', runBonus: 1, name: 'Montura: Águila Gigante', bonus: 3, desc: 'Montura voladora (+3 Fuerza y +1 Huir).', icon: '🦅' },
      { id: 'e4_m1', kind: 'monster', name: 'Caballo de Troya', level: 13, treasures: 4, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '🐴' }
    ],
    treasures: [
      { id: 'e4_saddle', kind: 'item', slot: 'bonus', name: 'Silla de Montar Dorada', bonus: 3, gold: 600, icon: '🏇' },
      { id: 'e4_spurs', kind: 'item', slot: 'foot', name: 'Espuelas Relámpago', bonus: 3, gold: 500, icon: '⚡' }
    ]
  },
  exp5_exploradores: {
    doors: [
      { id: 'e5_ranger', kind: 'class', className: 'Explorador', name: 'Clase: Explorador', desc: '+3 Fuerza en exteriores y +1 a Huir.', icon: '🏹' },
      { id: 'e5_m1', kind: 'monster', name: 'Oso Lechuza Furioso', level: 9, treasures: 3, levelsGain: 1, badStuff: 'Pierdes 1 objeto.', badEffect: 'lose_item', icon: '🦉' },
      { id: 'e5_m2', kind: 'monster', name: 'Cobra Real de las Ruinas', level: 15, treasures: 4, levelsGain: 2, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '🐍' }
    ],
    treasures: [
      { id: 'e5_bow', kind: 'item', slot: 'hand', hands: 2, name: 'Arco Largo Élfico', bonus: 4, gold: 700, icon: '🏹' },
      { id: 'e5_cloak', kind: 'item', slot: 'armor', name: 'Armadura de Camuflaje', bonus: 4, gold: 600, icon: '🌿' }
    ]
  },
  exp6_mazmorras: {
    doors: [
      { id: 'e6_d1', kind: 'dungeon', name: 'Mazmorra de la Codicia', dungeonMod: 'double_treasure', desc: '¡Todos los monstruos derrotados dan +1 Tesoro extra!', icon: '💰' },
      { id: 'e6_d2', kind: 'dungeon', name: 'Mazmorra de la Furia', dungeonMod: 'strong_monsters', desc: '¡Todos los monstruos tienen +3 Nivel, pero dan +1 Tesoro!', icon: '🔥' },
      { id: 'e6_d3', kind: 'dungeon', name: 'Mazmorra del Caos Mágico', dungeonMod: 'magic_boost', desc: '¡Todos los héroes reciben +2 Fuerza arcana!', icon: '✨' },
      { id: 'e6_m1', kind: 'monster', name: 'Guardián del Portal', level: 14, treasures: 4, levelsGain: 2, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '⛩️' }
    ],
    treasures: [
      { id: 'e6_key', kind: 'item', slot: 'bonus', name: 'Llave Maestra de Mazmorras', bonus: 3, gold: 600, icon: '🗝️' },
      { id: 'e6_gual', kind: 'gual', name: 'Pasadizo Secreto (+1 Nivel)', gold: 0, desc: 'Sube 1 Nivel (hasta Nivel 9).', icon: '🚪' }
    ]
  },
  exp7_trampas: {
    doors: [
      { id: 'e7_enh1', kind: 'enhancer', name: 'Monstruo Ancestral (+10)', bonus: 10, extraTreasures: 2, desc: '+10 al monstruo (+2 Tesoros).', icon: '💀' },
      { id: 'e7_m1', kind: 'monster', name: 'Mímico Tramposo', level: 9, treasures: 3, levelsGain: 1, badStuff: 'Pierdes 1 objeto.', badEffect: 'lose_item', icon: '🧰' }
    ],
    treasures: [
      { id: 'e7_cheat', kind: 'item', slot: 'bonus', extraHands: 2, extraBig: 1, name: '¡Hacer Trampas a Dos Manos!', bonus: 5, gold: 800, desc: '+5 Fuerza, +2 Manos extra (hasta 4) y +1 Objeto Grande.', icon: '🃏' },
      { id: 'e7_pot', kind: 'oneshot', name: 'Poción de Caos Total (+6)', bonus: 6, gold: 400, desc: '+6 en combate.', icon: '💥' }
    ]
  },
  exp8_mitad: {
    doors: [
      { id: 'e8_centaur', kind: 'race', raceName: 'Centauro', name: 'Raza: Centauro', desc: '+3 Fuerza al galope y +1 a Huir.', icon: '🏇' },
      { id: 'e8_lizard', kind: 'race', raceName: 'Hombre Lagarto', name: 'Raza: Hombre Lagarto', desc: '+2 Fuerza escamosa e inmune a perder objetos.', icon: '🦎' },
      { id: 'e8_m1', kind: 'monster', name: 'Minotauro del Laberinto', level: 12, treasures: 3, levelsGain: 1, badStuff: 'Pierdes 2 Niveles.', badEffect: 'lose_2levels', icon: '🐂' }
    ],
    treasures: [
      { id: 'e8_lance', kind: 'item', slot: 'hand', hands: 1, big: true, name: 'Lanza de Justa Real', bonus: 4, gold: 700, icon: '🔱' },
      { id: 'e8_scale', kind: 'item', slot: 'armor', big: true, name: 'Escamas de Dragón Menor', bonus: 4, gold: 700, icon: '🐉' }
    ]
  },
  exp9_jurasico: {
    doors: [
      { id: 'e9_st1', kind: 'steed', name: 'Montura: Velociraptor', bonus: 4, desc: 'Montura jurásica (+4 Fuerza).', icon: '🦖' },
      { id: 'e9_m1', kind: 'monster', name: 'Tiranosaurio Rex', level: 19, treasures: 5, levelsGain: 2, badStuff: '¡Devorado! Pierdes equipo y mano.', badEffect: 'death', icon: '🦖' },
      { id: 'e9_m2', kind: 'monster', name: 'Pterodáctilo Picador', level: 7, treasures: 2, levelsGain: 1, badStuff: 'Pierdes 1 Nivel.', badEffect: 'lose_level', icon: '🦅' }
    ],
    treasures: [
      { id: 'e9_club', kind: 'item', slot: 'hand', hands: 2, big: true, name: 'Garrote de Hueso Gigante', bonus: 5, gold: 800, icon: '🦴' },
      { id: 'e9_amber', kind: 'oneshot', name: 'Ámbar Explosivo (+5)', bonus: 5, gold: 300, desc: '+5 en combate.', icon: '🟠' }
    ]
  }
};

export const MUNCHKIN_SLOT_LABELS = {
  head: '🪖 Cabeza',
  armor: '🛡️ Armadura',
  foot: '👢 Calzado',
  hand: '⚔️ Mano',
  bonus: '✨ Sin ranura',
  steed: '🐉 Montura'
};

export function getMunchkinCardSlotLabel(card) {
  if (!card) return '';
  if (card.kind === 'steed') return '🐉 Montura';
  if (card.kind !== 'item') return '';
  if (card.slot === 'hand') {
    const h = card.hands === 2 ? '🙌 2 Manos' : '✋ 1 Mano';
    return card.big ? `${h} · 📦 Grande` : h;
  }
  const base = MUNCHKIN_SLOT_LABELS[card.slot] || card.slot || '✨ Sin ranura';
  return card.big ? `${base} · 📦 Grande` : base;
}

export function getMunchkinEquipLimits(player) {
  const eq = player?.equipped || { head: null, armor: null, foot: null, hand: [], bonus: [] };
  const handsArr = Array.isArray(eq.hand) ? eq.hand : [];
  const bonusArr = Array.isArray(eq.bonus) ? eq.bonus : [];
  const allItems = [eq.head, eq.armor, eq.foot, ...handsArr, ...bonusArr].filter(Boolean);

  const usedHands = handsArr.reduce((sum, item) => sum + (item.hands || 1), 0);
  const extraHands = allItems.reduce((sum, item) => sum + (item.extraHands || 0), 0);
  const maxHands = 2 + extraHands;

  const bigItems = allItems.filter((item) => item.big);
  const usedBig = bigItems.length;
  const isDwarf = player?.race?.raceName === 'Enano';
  const extraBig = allItems.reduce((sum, item) => sum + (item.extraBig || 0), 0);
  const maxBig = isDwarf ? null : 1 + extraBig; // null = unlimited (Enano)

  return {
    usedHands,
    maxHands,
    usedBig,
    maxBig,
    unlimitedBig: isDwarf,
    bigNames: bigItems.map((i) => i.name),
    hasHead: Boolean(eq.head),
    hasArmor: Boolean(eq.armor),
    hasFoot: Boolean(eq.foot),
    hasSteed: Boolean(player?.steed)
  };
}

export function canEquipMunchkinCard(player, card) {
  if (!player || !card) return { ok: false, reason: 'invalid', error: 'Carta o jugador inválido.' };
  const eq = player.equipped || { head: null, armor: null, foot: null, hand: [], bonus: [] };
  const limits = getMunchkinEquipLimits(player);

  if (card.kind === 'steed') {
    if (player.steed) {
      return {
        ok: false,
        reason: 'slot_steed',
        error: `Solo puedes llevar 1 Montura a la vez (llevas ${player.steed.name}). Desequípala primero en 🛡️ Tu Equipo.`
      };
    }
    return { ok: true };
  }

  if (card.kind !== 'item') return { ok: true };

  if (card.slot === 'head' || card.slot === 'armor' || card.slot === 'foot') {
    if (eq[card.slot]) {
      const slotName = MUNCHKIN_SLOT_LABELS[card.slot] || card.slot;
      return {
        ok: false,
        reason: `slot_${card.slot}`,
        error: `Solo puedes llevar 1 objeto de ${slotName} (llevas ${eq[card.slot].name}). Desequípalo primero en 🛡️ Tu Equipo.`
      };
    }
  }

  if (card.slot === 'hand') {
    const needHands = card.hands || 1;
    if (limits.usedHands + needHands > limits.maxHands) {
      const held = (eq.hand || []).map((w) => `${w.name} (${w.hands || 1}M)`).join(' + ');
      return {
        ok: false,
        reason: 'hands',
        error: `No tienes suficientes manos libres: ${card.name} ocupa ${needHands} ${needHands === 1 ? 'mano' : 'manos'} y ya usas ${limits.usedHands}/${limits.maxHands}${held ? ` (${held})` : ''}. Desequipa un arma en 🛡️ Tu Equipo.`
      };
    }
  }

  if (card.big && !limits.unlimitedBig && limits.usedBig + 1 > limits.maxBig) {
    return {
      ok: false,
      reason: 'big',
      error: `Solo puedes llevar ${limits.maxBig} Objeto Grande a la vez (salvo si eres Enano). Ya llevas: ${limits.bigNames.join(', ')}. Desequípalo primero en 🛡️ Tu Equipo.`
    };
  }

  if (card.extraHands && (eq.bonus || []).some((x) => x.id === card.id)) {
    return {
      ok: false,
      reason: 'duplicate_cheat',
      error: `Ya tienes equipada la carta ${card.name}.`
    };
  }

  return { ok: true };
}

export function buildMunchkinDecks(enabledExpansionIds = []) {
  const doors = [];
  const treasures = [];
  let uid = 1;

  const addCopies = (arr, list, copies = 1) => {
    for (const c of list) {
      for (let i = 0; i < copies; i++) {
        arr.push({ uid: `mk-${uid++}`, ...c });
      }
    }
  };

  addCopies(doors, MUNCHKIN_BASE_DOORS, 2);
  addCopies(treasures, MUNCHKIN_BASE_TREASURES, 2);

  const validSet = new Set(enabledExpansionIds || []);
  for (const exp of MUNCHKIN_EXPANSIONS) {
    if (validSet.has(exp.id) && MUNCHKIN_EXPANSION_CARDS[exp.id]) {
      addCopies(doors, MUNCHKIN_EXPANSION_CARDS[exp.id].doors, 2);
      addCopies(treasures, MUNCHKIN_EXPANSION_CARDS[exp.id].treasures, 2);
    }
  }

  return { doors, treasures };
}
