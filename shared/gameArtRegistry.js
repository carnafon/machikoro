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

  // 23 unique artworks covering all 75 Splendor dev cards (t1..t3 x 5 gems) + 8 Nobles (n1..n8) (2/23 so far)
  splendor: new Set([
    't1_white', 't1_blue'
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
  ])
};

export function getGameArtUrl(gameKey, artId) {
  const set = GAME_ART_SETS[gameKey];
  if (!set || !artId || !set.has(artId)) return null;
  return `/cards/${gameKey}/${artId}.jpg`;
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
