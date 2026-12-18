/**
 * Unified Card, Character & Portal Cover Artwork Registry for ALL Tabletop Ander Games.
 *
 * Each artwork lives at `/cards/<gameKey>/<artId>.jpg` (480x320 JPEG, quality 86).
 * 2D HUD cards, modals, zoom lightboxes, 3D renderers, and Home Portal covers read from here.
 */

export const GAME_ART_SETS = {
  // 20 unique artworks covering all 68 Virus! cards (20/20 complete)
  virus: new Set([
    'organ_red', 'organ_green', 'organ_blue', 'organ_yellow', 'organ_wild',
    'virus_red', 'virus_green', 'virus_blue', 'virus_yellow', 'virus_wild',
    'medicine_red', 'medicine_green', 'medicine_blue', 'medicine_yellow', 'medicine_wild',
    'transplant', 'organ_thief', 'contagion', 'latex_glove', 'medical_error'
  ]),

  // 12 unique artworks covering all 108 Sushi Go! cards (12/12 complete)
  sushi: new Set([
    'tempura', 'sashimi', 'dumpling',
    'maki1', 'maki2', 'maki3',
    'nigiri_egg', 'nigiri_salmon', 'nigiri_squid',
    'wasabi', 'chopsticks', 'pudding'
  ]),

  // 23 unique artworks covering all 75 Splendor dev cards (t1..t3 x 5 gems) + 8 Nobles (n1..n8) (23/23 complete)
  splendor: new Set([
    't1_white', 't1_blue', 't1_green', 't1_red', 't1_black',
    't2_white', 't2_blue', 't2_green', 't2_red', 't2_black',
    't3_white', 't3_blue', 't3_green', 't3_red', 't3_black',
    'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'
  ]),

  // 31 unique artworks covering 7 Treasure/Action cards + 24 Forbidden Island tiles (31/31 complete)
  island: new Set([
    'earth', 'wind', 'fire', 'ocean', 'waters_rise', 'helicopter', 'sandbags',
    'fools_landing', 'bronze_gate', 'copper_gate', 'iron_gate', 'silver_gate', 'gold_gate',
    'temple_moon', 'temple_sun', 'whispering_garden', 'howling_garden', 'cave_embers', 'cave_shadows',
    'coral_palace', 'tidal_palace', 'breakers_bridge', 'cliffs_abandon', 'crimson_forest',
    'dunes_deception', 'lost_lagoon', 'misty_marsh', 'observatory', 'phantom_rock', 'twilight_hollow', 'watchtower'
  ]),

  // 25 unique artworks covering 18 Bang! cards + 7 Gunslinger character portraits (25/25 complete)
  bang: new Set([
    'bang', 'missed', 'beer', 'saloon', 'stagecoach', 'wells_fargo',
    'gatling', 'indians', 'panic', 'cat_balou', 'duel', 'barrel',
    'mustang', 'scope', 'volcanic', 'schofield', 'remington', 'winchester',
    'char_willy', 'char_bart', 'char_calamity', 'char_paul', 'char_rose', 'char_slab', 'char_suzy'
  ]),

  // 36 unique artworks covering 6 Kaiju portraits (monster_<id>) + 30 Power Cards (36/36 complete)
  tokyo: new Set([
    'monster_gigazaur', 'monster_king', 'monster_mekadragon',
    'monster_cyberkitty', 'monster_spacepenguin', 'monster_alienoid',
    'corner_store', 'commuter_train', 'apartment_building', 'skyscraper', 'heal',
    'nuclear_power_plant', 'national_guard', 'jet_fighters', 'high_altitude_bombing',
    'gas_refinery', 'vast_storm', 'evacuation_orders', 'frenzy', 'tank',
    'acid_attack', 'spiked_tail', 'armor_plating', 'extra_head', 'giant_brain',
    'urbavore', 'alpha_monster', 'herbivore', 'energy_hoarder', 'friend_of_children',
    'even_bigger', 'solar_powered', 'jets', 'nova_breath', 'regeneration', 'complete_destruction'
  ]),

  // Munchkin Door & Treasure cards keyed by card.id (90/90 complete: 45 base + 45 across all 8 expansions)
  munchkin: new Set([
    // Base (45)
    'm_planta', 'm_babosa', 'm_goblin', 'm_ratas', 'm_pitbull', 'm_orco', 'm_troll',
    'm_vampiro', 'm_balrog', 'm_dragon', 'm_arana', 'm_golem', 'm_hipogrifo', 'm_esqueleto',
    'r_elf', 'r_dwarf', 'r_halfling',
    'c_warrior', 'c_wizard', 'c_cleric', 'c_thief',
    'cur_pollo', 'cur_impuesto', 'enh_enraged', 'enh_baby',
    't_casco', 't_corona', 't_armadura', 't_mithril', 't_botas', 't_sandalias',
    't_espada', 't_motosierra', 't_baston', 't_escudo', 't_rodilleras', 't_capa', 't_anillo',
    'p_fuego', 'p_bomba', 'p_hielo', 'p_muro',
    'g_soborno', 'g_hija', 'g_pocion',
    // Exp 2: Hacha Descomunal (7)
    'e2_orc', 'e2_m1', 'e2_m2', 'e2_enh', 'e2_axe', 'e2_belt', 'e2_gual',
    // Exp 3: Pifias Clericales (7)
    'e3_gnome', 'e3_bard', 'e3_m1', 'e3_m2', 'e3_lute', 'e3_hat', 'e3_pot',
    // Exp 4: ¡Qué Locura de Monturas! (6)
    'e4_st1', 'e4_st2', 'e4_st3', 'e4_m1', 'e4_saddle', 'e4_spurs',
    // Exp 5: Exploradores Explotadores (5)
    'e5_ranger', 'e5_m1', 'e5_m2', 'e5_bow', 'e5_cloak',
    // Exp 6: Mazmorras Majaretas (6)
    'e6_d1', 'e6_d2', 'e6_d3', 'e6_m1', 'e6_key', 'e6_gual',
    // Exp 7: Más Trampas (4)
    'e7_enh1', 'e7_m1', 'e7_cheat', 'e7_pot',
    // Exp 8: Mitad de Caballo (5)
    'e8_centaur', 'e8_lizard', 'e8_m1', 'e8_lance', 'e8_scale',
    // Exp 9: Jurásico Muerto (5)
    'e9_st1', 'e9_m1', 'e9_m2', 'e9_club', 'e9_amber'
  ]),

  // Extended catalog (all remaining tabletop games + portal covers)
  // 48 surreal dreamlike Dixit artworks (48/48 complete)
  dixit: new Set([
    'd01', 'd02', 'd03', 'd04', 'd05', 'd06', 'd07', 'd08',
    'd09', 'd10', 'd11', 'd12', 'd13', 'd14', 'd15', 'd16',
    'd17', 'd18', 'd19', 'd20', 'd21', 'd22', 'd23', 'd24',
    'd25', 'd26', 'd27', 'd28', 'd29', 'd30', 'd31', 'd32',
    'd33', 'd34', 'd35', 'd36', 'd37', 'd38', 'd39', 'd40',
    'd41', 'd42', 'd43', 'd44', 'd45', 'd46', 'd47', 'd48'
  ]),

  // 12 wacky Exploding Kittens artworks (12/12 complete)
  ek: new Set([
    'explode', 'defuse', 'attack', 'skip', 'favor', 'shuffle',
    'future', 'nope', 'cat_taco', 'cat_melon', 'cat_beard', 'cat_rainbow'
  ]),

  // 13 cozy Little Tavern artworks (13/13 complete)
  tavern: new Set([
    'clan_elf', 'clan_dwarf', 'clan_goblin', 'clan_billy',
    'clan_noble', 'clan_romantic', 'clan_witch', 'clan_adventurer',
    'ev_kick_guest', 'ev_swap_guests', 'ev_steal_guest', 'ev_shove_guest', 'ev_round_bonus'
  ]),

  // 13 snowy Dead of Winter artworks (13/13 complete)
  dow: new Set([
    'loc_colony', 'loc_police', 'loc_grocery', 'loc_hospital',
    'loc_gas', 'loc_school', 'loc_library',
    'item_food', 'item_medicine', 'item_weapon', 'item_fuel', 'item_tool', 'item_junk'
  ]),
  // 18 noir mystery Incómodos Invitados artworks (18/18 complete)
  guests: new Set([
    's_angelica', 's_bernardo', 's_gregorio', 's_mortimer', 's_susana', 's_stanley',
    'w_veneno', 'w_candelabro', 'w_punal', 'w_cuerda', 'w_pistola', 'w_estatuilla',
    'r_despacho', 'r_salon', 'r_cocina', 'r_biblioteca', 'r_invernadero', 'r_bodega'
  ]),

  // 31 medieval fantasy Citadels artworks: 8 Roles + 23 Districts (31/31 complete)
  citadels: new Set([
    'role_1', 'role_2', 'role_3', 'role_4', 'role_5', 'role_6', 'role_7', 'role_8',
    'd_manor', 'd_castle', 'd_palace', 'd_temple', 'd_church', 'd_monastery', 'd_cathedral',
    'd_tavern', 'd_market', 'd_trading_post', 'd_docks', 'd_harbor', 'd_town_hall',
    'd_watchtower', 'd_prison', 'd_battlefield', 'd_fortress',
    'd_haunted', 'd_keep', 'd_laboratory', 'd_library', 'd_university', 'd_dragon_gate'
  ]),

  // 58 ancient-world 7 Wonders artworks: 7 Wonders + 51 Era I-III Buildings (58/58 complete)
  sevenwonders: new Set([
    'w_rhodes', 'w_alexandria', 'w_ephesus', 'w_babylon', 'w_olympia', 'w_halicarnassus', 'w_gizah',
    'lumber_yard', 'stone_pit', 'clay_pool', 'ore_vein', 'glassworks', 'press', 'loom',
    'altar', 'theater', 'baths', 'tavern', 'marketplace', 'stockade', 'barracks', 'guard_tower',
    'apothecary', 'workshop', 'scriptorium',
    'sawmill', 'quarry', 'brickyard', 'foundry', 'aqueduct', 'temple', 'statue', 'courthouse',
    'caravansery', 'vineyard', 'walls', 'stables', 'archery', 'dispensary', 'laboratory', 'library',
    'pantheon', 'gardens', 'town_hall', 'palace', 'senate', 'fortifications', 'circus', 'arsenal',
    'siege', 'lodge', 'observatory', 'university', 'haven', 'arena',
    'builders_guild', 'scientists_guild', 'magistrates_guild'
  ]),
  // 10 classic Eurogame Catán artworks: 5 Development cards + 5 Resources (10/10 complete)
  catan: new Set([
    'dev_knight', 'dev_vp', 'dev_road_building', 'dev_year_of_plenty', 'dev_monopoly',
    'res_wood', 'res_brick', 'res_sheep', 'res_wheat', 'res_ore'
  ]),

  // 12 fairy-tale Trío artworks (12/12 complete)
  trio: new Set([
    'trio_1', 'trio_2', 'trio_3', 'trio_4', 'trio_5', 'trio_6',
    'trio_7', 'trio_8', 'trio_9', 'trio_10', 'trio_11', 'trio_12'
  ]),

  // 19 Ukiyo-e Fuji Flush artworks (19/19 complete)
  fuji: new Set([
    'fuji_2', 'fuji_3', 'fuji_4', 'fuji_5', 'fuji_6', 'fuji_7', 'fuji_8', 'fuji_9', 'fuji_10',
    'fuji_11', 'fuji_12', 'fuji_13', 'fuji_14', 'fuji_15', 'fuji_16', 'fuji_17', 'fuji_18', 'fuji_19', 'fuji_20'
  ]),

  // 7 desert-racing Camel Up artworks (7/7 complete)
  camel: new Set([
    'camel_blue', 'camel_green', 'camel_yellow', 'camel_purple', 'camel_red',
    'tile_oasis', 'tile_mirage'
  ]),

  // 9 vintage European Ticket to Ride: Iberia train carriages (9/9 complete)
  iberia: new Set([
    'train_red', 'train_orange', 'train_yellow', 'train_green', 'train_blue',
    'train_purple', 'train_white', 'train_black', 'train_loco'
  ]),

  // 9 bespoke Portal Covers for classic/party games without bespoke cards (9/9 complete)
  covers: new Set([
    'codenames', 'impostor', 'hitster', 'mus', 'continental',
    'kaboom', 'parchis', 'domino', 'oca'
  ]),

  // 16 classic storybook artworks covering all 63 squares of El Juego de la Oca (16/16 complete)
  oca: new Set([
    'start', 'goose', 'bridge', 'inn', 'dice', 'well', 'maze', 'prison', 'death', 'goal',
    'path_meadow', 'path_windmill', 'path_forest', 'path_village', 'path_river', 'path_castle'
  ]),

  // 12 sci-fi prehistoric artworks for Kaboom Universe (5 Dinos, 3 Actions, Reaction, Meteor, Kaboom, Platform)
  kaboom: new Set([
    'dino_trex', 'dino_tricera', 'dino_stego', 'dino_bronto', 'dino_ptero',
    'act_laser', 'act_abduct', 'act_medkit',
    'react_deflect', 'meteor', 'kaboom', 'platform'
  ]),

  // 80 surreal multi-meaning artworks for Codenames: Pictures (Código Secreto: Imágenes, 80/80 complete)
  codenames: new Set(Array.from({ length: 80 }, (_, i) => `pic_${String(i + 1).padStart(2, '0')}`))
};

export function getGameArtUrl(gameKey, artId) {
  const set = GAME_ART_SETS[gameKey];
  if (!set || !artId || !set.has(artId)) return null;
  return `/cards/${gameKey}/${artId}.jpg`;
}

export function getGuestsArtKey(prefix, rawId) {
  if (!rawId) return null;
  const clean = String(rawId)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return `${prefix}_${clean}`;
}

export function getVirusCardArtKey(card) {
  if (!card) return null;
  if (card.kind === 'treatment') return card.treatmentId || null;
  return `${card.kind}_${card.color || 'wild'}`;
}

export function getSplendorCardArtKey(card) {
  if (!card) return null;
  return `t${card.tier || 1}_${card.bonus || 'white'}`;
}

export function getIslandCardArtKey(card) {
  if (!card) return null;
  return card.kind === 'treasure' ? card.treasure : card.kind;
}

const OCA_PATH_SCENES = [
  { artId: 'path_meadow', title: 'Prado Florido', short: 'Prado', emoji: '🌼' },
  { artId: 'path_windmill', title: 'Molino de Viento', short: 'Molino', emoji: '🌾' },
  { artId: 'path_forest', title: 'Bosque Encantado', short: 'Bosque', emoji: '🌳' },
  { artId: 'path_village', title: 'Aldea Soleada', short: 'Aldea', emoji: '🏘️' },
  { artId: 'path_river', title: 'Arroyo de Nenúfares', short: 'Arroyo', emoji: '🪷' },
  { artId: 'path_castle', title: 'Camino al Castillo', short: 'Castillo', emoji: '🏰' }
];

export function getOcaSquareArtInfo(sq, isGoose = false, special = null) {
  if (sq === 1) {
    return {
      artId: 'start',
      title: 'Salida',
      short: 'Salida',
      emoji: '🏁',
      accent: '#4ade80',
      bg: '#14532d',
      desc: 'Punto de partida del recorrido hacia el Jardín de la Oca (casilla 63).'
    };
  }
  if (sq === 63 || special?.type === 'goal') {
    return {
      artId: 'goal',
      title: 'Jardín de la Oca',
      short: 'Jardín',
      emoji: '🏆',
      accent: '#22c55e',
      bg: '#14532d',
      desc: '¡Meta final! Llega a la casilla 63 con tirada exacta para ganar la partida.'
    };
  }
  if (isGoose) {
    return {
      artId: 'goose',
      title: 'La Oca',
      short: 'Oca',
      emoji: '🦆',
      accent: '#facc15',
      bg: '#713f12',
      desc: '¡De oca a oca y tiro porque me toca! Saltas automáticamente a la siguiente Oca y vuelves a tirar.'
    };
  }
  if (special) {
    switch (special.type) {
      case 'bridge':
        return {
          artId: 'bridge',
          title: `Puente → ${special.target}`,
          short: `Puente→${special.target}`,
          emoji: '🌉',
          accent: '#38bdf8',
          bg: '#0c4a6e',
          desc: `¡De puente a puente y tiro porque me lleva la corriente! Saltas a la casilla ${special.target} y repites turno.`
        };
      case 'inn':
        return {
          artId: 'inn',
          title: 'La Posada',
          short: 'Posada -1',
          emoji: '🏨',
          accent: '#f59e0b',
          bg: '#78350f',
          desc: 'Descansas en la posada del camino: pierdes 1 turno.'
        };
      case 'dice':
        return {
          artId: 'dice',
          title: `Dados → ${special.target}`,
          short: `Dados→${special.target}`,
          emoji: '🎲',
          accent: '#38bdf8',
          bg: '#1e3a8a',
          desc: `¡De dado a dado y tiro porque me ha tocado! Vuelas hasta la casilla ${special.target} y vuelves a tirar.`
        };
      case 'well':
        return {
          artId: 'well',
          title: 'El Pozo',
          short: 'Pozo -2',
          emoji: '🕳️',
          accent: '#60a5fa',
          bg: '#1e293b',
          desc: 'Caes al pozo: pierdes 2 turnos (o sales antes si otro jugador cae aquí y te rescata).'
        };
      case 'maze':
        return {
          artId: 'maze',
          title: 'El Laberinto',
          short: 'Laber.→30',
          emoji: '🌀',
          accent: '#a855f7',
          bg: '#3b0764',
          desc: 'Te pierdes entre los setos del laberinto y retrocedes hasta la casilla 30.'
        };
      case 'prison':
        return {
          artId: 'prison',
          title: 'La Cárcel',
          short: 'Cárcel -2',
          emoji: '⛓️',
          accent: '#94a3b8',
          bg: '#1e293b',
          desc: 'Quedas encerrado en la torre durante 2 turnos sin tirar.'
        };
      case 'death':
        return {
          artId: 'death',
          title: 'La Calavera',
          short: 'Calavera→1',
          emoji: '💀',
          accent: '#ef4444',
          bg: '#450a0a',
          desc: '¡La Muerte! Vuelves a empezar el recorrido desde la casilla 1.'
        };
    }
  }
  const scene = OCA_PATH_SCENES[(sq - 2) % OCA_PATH_SCENES.length];
  return {
    artId: scene.artId,
    title: scene.title,
    short: scene.short,
    emoji: scene.emoji,
    accent: '#d97706',
    bg: '#365314',
    desc: `Casilla normal de camino (${scene.title}). Sigue avanzando hacia el Jardín de la Oca.`
  };
}
