/**
 * Unified Card & Character Artwork Registry for Illustrated Tabletop Games:
 * Virus!, Sushi Go!, Splendor, Forbidden Island, Bang!, King of Tokyo, and Munchkin.
 *
 * Each artwork lives at `/cards/<gameKey>/<artId>.jpg` (480x320 JPEG, quality 86).
 * As each batch of illustrations is generated and saved, its artId is added here
 * so 2D HUD cards, modals, zoom lightboxes, and 3D renderers activate automatically.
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

  // Munchkin Door & Treasure cards keyed by card.id (45/45 base cards complete)
  munchkin: new Set([
    'm_planta', 'm_babosa', 'm_goblin', 'm_ratas', 'm_pitbull', 'm_orco', 'm_troll',
    'm_vampiro', 'm_balrog', 'm_dragon', 'm_arana', 'm_golem', 'm_hipogrifo', 'm_esqueleto',
    'r_elf', 'r_dwarf', 'r_halfling',
    'c_warrior', 'c_wizard', 'c_cleric', 'c_thief',
    'cur_pollo', 'cur_impuesto', 'enh_enraged', 'enh_baby',
    't_casco', 't_corona', 't_armadura', 't_mithril', 't_botas', 't_sandalias',
    't_espada', 't_motosierra', 't_baston', 't_escudo', 't_rodilleras', 't_capa', 't_anillo',
    'p_fuego', 'p_bomba', 'p_hielo', 'p_muro',
    'g_soborno', 'g_hija', 'g_pocion'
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
  catan: new Set([]),
  trio: new Set([]),
  fuji: new Set([]),
  camel: new Set([]),
  iberia: new Set([]),
  covers: new Set([])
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
