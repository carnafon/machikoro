import * as THREE from 'three';
import { VIRUS_COLORS } from '@shared/virusCards.js';
import { ISLAND_TREASURES, ISLAND_GRID_SLOTS, ISLAND_TILES_DEF } from '@shared/islandCards.js';
import {
  getGameArtUrl,
  getSplendorCardArtKey,
  getGuestsArtKey
} from '@shared/gameArtRegistry.js';
import { GUESTS_ROOMS, GUESTS_SUSPECTS } from '@shared/guestsCards.js';
import { SPLENDOR_GEMS, SPLENDOR_COLOR_IDS } from '@shared/splendorCards.js';
import { createSkyDome, AmbientParticleField, SparkleBurstSystem } from './SceneAtmosphere.js';
import { buildMoreGames3D } from './MoreGames3D.js';
import {
  makeCanvas,
  createArtTileMaterial,
  createTableMedallionMaterial,
  createFlatArtMesh,
  createStandeeArtMesh
} from './ArtTextureFactory.js';

function makeIslandTileMaterial(tile) {
  const isFlooded = tile.state === 'flooded';
  const treasureDef = tile.treasure ? ISLAND_TREASURES[tile.treasure] : null;
  const borderColor = tile.isHelipad
    ? '#facc15'
    : treasureDef
      ? treasureDef.color
      : isFlooded
        ? '#38bdf8'
        : '#22c55e';
  const bgColor = tile.isHelipad ? '#1e3a8a' : isFlooded ? '#0369a1' : '#14532d';

  return createArtTileMaterial({
    cacheKey: `island:${tile.id}:${isFlooded ? 'flooded' : 'dry'}`,
    artUrl: getGameArtUrl('island', tile.id),
    width: 384,
    height: 384,
    title: tile.name,
    emoji: tile.emoji || '🏝️',
    borderColor,
    bgColor,
    topLeftPill: isFlooded ? '🌊 INUNDADA' : '',
    topLeftBg: 'rgba(3, 105, 161, 0.9)',
    topLeftBorder: '#7dd3fc',
    topRightBadge: tile.isHelipad ? '🚁' : treasureDef ? treasureDef.emoji : '',
    tintOverlay: isFlooded ? 'rgba(2, 112, 178, 0.52)' : null,
    waveLines: isFlooded,
    roughness: isFlooded ? 0.22 : 0.42,
    metalness: isFlooded ? 0.2 : 0.08
  });
}

const TABLE_MAT_ART = {
  virus: ['virus', 'organ_wild'],
  munchkin: ['munchkin', 'm_dragon'],
  bang: ['bang', 'saloon'],
  sushigo: ['sushi', 'maki3'],
  hitster: ['covers', 'hitster'],
  awkwardguests: ['guests', 'r_salon'],
  splendor: ['splendor', 't3_blue'],
  codenames: ['covers', 'codenames'],
  explodingkittens: ['ek', 'explode'],
  dixit: ['dixit', 'd16'],
  mus: ['covers', 'mus'],
  parchis: ['covers', 'parchis'],
  domino: ['covers', 'domino'],
  oca: ['covers', 'oca'],
  continental: ['covers', 'continental'],
  kaboom: ['covers', 'kaboom'],
  impostor: ['covers', 'impostor'],
  sevenwonders: ['sevenwonders', 'w_babylon'],
  citadels: ['citadels', 'd_palace']
};

const SUSHI_BELT_IDS = [
  'tempura', 'sashimi', 'dumpling', 'maki1', 'maki2', 'maki3',
  'nigiri_egg', 'nigiri_salmon', 'nigiri_squid', 'wasabi', 'chopsticks', 'pudding'
];

const BANG_CHAR_FALLBACKS = ['willy', 'bart', 'calamity', 'paul', 'rose', 'slab', 'suzy'];

function makeLabelMaterial(text, sub = '', bg = '#0f172a', border = '#38bdf8', textColor = '#f8fafc') {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${text.length > 11 ? 24 : 30}px "Space Grotesk", sans-serif`;
  ctx.fillText(text, 128, sub ? 50 : 64);

  if (sub) {
    ctx.fillStyle = border;
    ctx.font = '700 20px "Inter", sans-serif';
    ctx.fillText(sub, 128, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.15 });
}

const THEME_CONFIGS = {
  virus: { bg: 0x05141a, top: '#042f2e', mid: '#0f172a', bot: '#1e1b4b', particle: 0x34d399, table: 0x0f172a, rim: 0x10b981 },
  munchkin: { bg: 0x140c06, top: '#1c1008', mid: '#3b1d0c', bot: '#0f0906', particle: 0xf97316, table: 0x29180d, rim: 0xd97706 },
  bang: { bg: 0x1a0e06, top: '#451a03', mid: '#9a3412', bot: '#1c1917', particle: 0xfbbf24, table: 0x5c3317, rim: 0xeab308 },
  sushigo: { bg: 0x1a0912, top: '#3b0764', mid: '#881337', bot: '#0f172a', particle: 0xfb7185, table: 0x1e293b, rim: 0xf43f5e },
  forbiddenisland: { bg: 0x041e30, top: '#0369a1', mid: '#0284c7', bot: '#082f49', particle: 0x7dd3fc, table: 0x075985, rim: 0x38bdf8 },
  hitster: { bg: 0x09041a, top: '#2e1065', mid: '#701a75', bot: '#0c0a24', particle: 0xe879f9, table: 0x111827, rim: 0xd946ef },
  awkwardguests: { bg: 0x120710, top: '#1e1b4b', mid: '#4c0519', bot: '#09090b', particle: 0xfda4af, table: 0x1f1419, rim: 0xf43f5e },
  splendor: { bg: 0x080e24, top: '#172554', mid: '#312e81', bot: '#0f172a', particle: 0xfacc15, table: 0x172554, rim: 0x3b82f6 },
  codenames: { bg: 0x0a0f1c, top: '#111827', mid: '#1e293b', bot: '#020617', particle: 0x94a3b8, table: 0x111827, rim: 0xef4444 },
  explodingkittens: { bg: 0x1c0804, top: '#431407', mid: '#9a3412', bot: '#18181b', particle: 0xf97316, table: 0x1c1917, rim: 0xef4444 },
  dixit: { bg: 0x130829, top: '#2e1065', mid: '#1e3a8a', bot: '#0f172a', particle: 0xc084fc, table: 0x1e1b4b, rim: 0xa855f7 },
  mus: { bg: 0x041a0d, top: '#052e16', mid: '#14532d', bot: '#09090b', particle: 0xfacc15, table: 0x14532d, rim: 0xca8a04 },
  parchis: { bg: 0x0c1322, top: '#1e293b', mid: '#334155', bot: '#0f172a', particle: 0xfacc15, table: 0x1e293b, rim: 0xeab308 },
  domino: { bg: 0x0b1517, top: '#0f172a', mid: '#134e4a', bot: '#09090b', particle: 0xe2e8f0, table: 0x1e293b, rim: 0x14b8a6 },
  oca: { bg: 0x0f1a0a, top: '#365314', mid: '#166534', bot: '#14532d', particle: 0xfde047, table: 0x1a2e05, rim: 0xfacc15 },
  continental: { bg: 0x061326, top: '#0c4a6e', mid: '#1e1b4b', bot: '#0f172a', particle: 0x38bdf8, table: 0x0f2942, rim: 0x0ea5e9 },
  kaboom: { bg: 0x081322, top: '#1e1b4b', mid: '#0e7490', bot: '#4c1d95', particle: 0x22d3ee, table: 0x0f2537, rim: 0x06b6d4 },
  impostor: { bg: 0x190612, top: '#4c0519', mid: '#1e1b4b', bot: '#09090b', particle: 0xfb7185, table: 0x18181b, rim: 0xf43f5e },
  sevenwonders: { bg: 0x1a1207, top: '#451a03', mid: '#78350f', bot: '#0f172a', particle: 0xfbbf24, table: 0x291d12, rim: 0xd97706 },
  citadels: { bg: 0x100a24, top: '#2e1065', mid: '#4c1d95', bot: '#1c1917', particle: 0xfacc15, table: 0x1e1b4b, rim: 0x8b5cf6 }
};

export const EXTRA_GAME_TYPES = Object.keys(THEME_CONFIGS);

export class ExtraGamesScene {
  constructor(renderer, camera, envTexture) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = new THREE.Scene();
    if (envTexture) this.scene.environment = envTexture;

    this.raycaster = new THREE.Raycaster();
    this.elapsed = 0;
    this.currentType = null;
    this.lastSig = '';

    this.envGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.dynamicGroup);

    this.pickMeshes = [];
    this.spinners = [];
    this.floaters = [];

    // Lighting
    this.scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x0f172a, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 1.55);
    dir.position.set(16, 30, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    this.scene.add(dir);

    this.accentLight = new THREE.PointLight(0x38bdf8, 2.8, 36);
    this.accentLight.position.set(0, 10, 0);
    this.scene.add(this.accentLight);

    this.sparkles = new SparkleBurstSystem(this.scene);
    this.particles = null;
  }

  ensureTheme(gameType) {
    if (this.currentType === gameType) return;
    this.currentType = gameType;
    this.lastSig = '';
    const cfg = THEME_CONFIGS[gameType] || THEME_CONFIGS.splendor;

    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.fog = new THREE.FogExp2(cfg.bg, 0.0075);
    this.accentLight.color.setHex(cfg.rim);

    while (this.envGroup.children.length > 0) this.envGroup.remove(this.envGroup.children[0]);
    if (this.particles?.points) this.scene.remove(this.particles.points);

    // SkyDome
    this.envGroup.add(createSkyDome({ topColor: cfg.top, midColor: cfg.mid, bottomColor: cfg.bot, stars: true }));

    // Ocean or Tabletop Slab
    if (gameType === 'forbiddenisland') {
      const sea = new THREE.Mesh(
        new THREE.CircleGeometry(65, 48),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.22, metalness: 0.6 })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -0.3;
      this.envGroup.add(sea);
    } else if (gameType === 'oca') {
      // Deluxe dark-oak & gold-framed rectangular board base matching the tight 10x8 Oca spiral!
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x2c1b0e, roughness: 0.62, metalness: 0.1 });
      const feltMat = new THREE.MeshStandardMaterial({ color: 0x1a2e05, roughness: 0.78, metalness: 0.05 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.32, metalness: 0.65 });

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(41.4, 1.1, 33.6),
        [woodMat, woodMat, feltMat, woodMat, woodMat, woodMat]
      );
      slab.position.y = -0.22;
      slab.receiveShadow = true;
      this.envGroup.add(slab);

      // Ornate raised golden perimeter frame rails
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(41.8, 0.52, 0.85), goldMat);
      railTop.position.set(0, 0.42, -16.45);
      const railBot = railTop.clone();
      railBot.position.z = 16.45;
      const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 33.75), goldMat);
      railLeft.position.set(-20.48, 0.42, 0);
      const railRight = railLeft.clone();
      railRight.position.x = 20.48;
      this.envGroup.add(railTop, railBot, railLeft, railRight);
    } else if (gameType === 'parchis') {
      // Deluxe Spanish wooden square Parchís board slab with golden frame rails!
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.58, metalness: 0.1 });
      const boardFelt = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.06 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.34, metalness: 0.62 });

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(36.8, 1.1, 36.8),
        [woodMat, woodMat, boardFelt, woodMat, woodMat, woodMat]
      );
      slab.position.y = -0.22;
      slab.receiveShadow = true;
      this.envGroup.add(slab);

      const railTop = new THREE.Mesh(new THREE.BoxGeometry(37.4, 0.55, 0.9), goldMat);
      railTop.position.set(0, 0.44, -18.05);
      const railBot = railTop.clone();
      railBot.position.z = 18.05;
      const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 37.0), goldMat);
      railLeft.position.set(-18.05, 0.44, 0);
      const railRight = railLeft.clone();
      railRight.position.x = 18.05;
      this.envGroup.add(railTop, railBot, railLeft, railRight);
    } else {
      const matPair = TABLE_MAT_ART[gameType];
      const matArtUrl = matPair ? getGameArtUrl(matPair[0], matPair[1]) : null;
      const sideMat = new THREE.MeshStandardMaterial({ color: cfg.table, roughness: 0.55, metalness: 0.2 });
      const topMat = matArtUrl
        ? createTableMedallionMaterial({
            cacheKey: `tableMat:${gameType}`,
            artUrl: matArtUrl,
            baseHex: '#' + cfg.table.toString(16).padStart(6, '0'),
            rimHex: '#' + cfg.rim.toString(16).padStart(6, '0'),
            artOpacity: gameType === 'domino' ? 0.11 : 0.36
          })
        : sideMat;
      const table = new THREE.Mesh(
        new THREE.CylinderGeometry(21, 22, 0.9, 48),
        [sideMat, topMat, sideMat]
      );
      table.position.y = -0.15;
      table.receiveShadow = true;
      this.envGroup.add(table);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(21.1, 0.24, 10, 64),
        new THREE.MeshBasicMaterial({ color: cfg.rim })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.32;
      this.envGroup.add(rim);
    }

    this.particles = new AmbientParticleField(this.scene, {
      count: 90,
      color: cfg.particle,
      size: 0.3,
      radius: 25,
      minY: 1.0,
      maxY: 16,
      driftY: 0.35,
      opacity: 0.58
    });

    this.buildPreviewFor(gameType);
  }

  triggerBurst(color = 0xfacc15, pos = new THREE.Vector3(0, 2.5, 0)) {
    this.sparkles?.burst(pos, [color, 0xffffff, 0x38bdf8], 22);
  }

  buildPreviewFor(type) {
    // Showcase fallback when viewing game in Lobby before match starts
    if (type === 'codenames') {
      this.syncState({
        gameType: 'codenames',
        board: Array.from({ length: 25 }, (_, i) => ({
          index: i,
          word: ['ESPÍA', 'VOLCÁN', 'LUNA', 'DRAGÓN', 'ORO'][i % 5],
          revealed: i % 6 === 0,
          team: i % 6 === 0 ? (i % 12 === 0 ? 'red' : 'blue') : 'hidden'
        }))
      });
    } else if (type === 'splendor') {
      this.syncState({
        gameType: 'splendor',
        bank: { white: 7, blue: 7, green: 7, red: 7, black: 7, gold: 5 },
        rows: {
          1: [{ tier: 1, bonus: 'blue', vp: 0 }, { tier: 1, bonus: 'red', vp: 1 }, { tier: 1, bonus: 'green', vp: 0 }, { tier: 1, bonus: 'white', vp: 0 }],
          2: [{ tier: 2, bonus: 'black', vp: 2 }, { tier: 2, bonus: 'red', vp: 2 }, { tier: 2, bonus: 'blue', vp: 1 }, { tier: 2, bonus: 'green', vp: 3 }],
          3: [{ tier: 3, bonus: 'blue', vp: 4 }, { tier: 3, bonus: 'red', vp: 5 }, { tier: 3, bonus: 'white', vp: 4 }, { tier: 3, bonus: 'black', vp: 3 }]
        },
        nobles: [{ id: 'n1', name: 'Isabel de Castilla', vp: 3 }, { id: 'n2', name: 'Carlos V', vp: 3 }, { id: 'n3', name: 'Lorenzo de Médici', vp: 3 }]
      });
    } else if (type === 'hitster') {
      this.syncState({ gameType: 'hitster', currentSong: { genre: '80s Synth-Pop' }, players: [{ seatIndex: 0, color: '#d946ef', timeline: [{ year: 1975 }, { year: 1985 }, { year: 2003 }] }] });
    } else if (type === 'sushigo') {
      this.syncState({ gameType: 'sushigo', players: [{ seatIndex: 0, color: '#fb7185', played: [{ id: 'sashimi', name: 'Sashimi', color: '#4ade80' }, { id: 'maki3', name: 'Maki ×3', color: '#ef4444' }, { id: 'tempura', name: 'Tempura', color: '#c084fc' }] }] });
    } else if (type === 'virus') {
      this.syncState({
        gameType: 'virus',
        players: [
          { seatIndex: 0, color: '#38bdf8', body: [{ color: 'red', viruses: [], medicines: [{}], immune: false }, { color: 'green', viruses: [{}], medicines: [], immune: false }] },
          { seatIndex: 1, color: '#f59e0b', body: [{ color: 'blue', viruses: [], medicines: [{}, {}], immune: true }] }
        ]
      });
    } else if (type === 'munchkin') {
      this.syncState({ gameType: 'munchkin', phase: 'kick_door', combat: { monster: { id: 'm_dragon', name: 'Dragón de Plutonio', level: 20 } }, players: [{ seatIndex: 0, color: '#f97316', level: 4 }, { seatIndex: 1, color: '#38bdf8', level: 3 }] });
    } else if (type === 'bang') {
      this.syncState({
        gameType: 'bang',
        mode: 'cards',
        players: [
          { seatIndex: 0, color: '#facc15', hp: 5, alive: true, role: { id: 'sheriff' }, character: { id: 'willy', name: 'Willy the Kid' } },
          { seatIndex: 1, color: '#ef4444', hp: 4, alive: true, character: { id: 'calamity', name: 'Calamity Janet' } },
          { seatIndex: 2, color: '#38bdf8', hp: 4, alive: true, character: { id: 'rose', name: 'Rose Doolan' } }
        ]
      });
    } else if (type === 'awkwardguests') {
      this.syncState({ gameType: 'awkwardguests', crimeRoomId: 'despacho', players: [] });
    } else if (type === 'forbiddenisland') {
      this.syncState({
        gameType: 'forbiddenisland',
        tiles: ISLAND_TILES_DEF.map((def, i) => ({
          ...def,
          row: ISLAND_GRID_SLOTS[i][0],
          col: ISLAND_GRID_SLOTS[i][1],
          state: i % 6 === 3 ? 'flooded' : 'dry'
        })),
        capturedTreasures: { earth: false, wind: false, fire: false, ocean: false },
        players: []
      });
    } else if (type === 'kaboom') {
      this.syncState({
        gameType: 'kaboom',
        round: 1,
        maxRounds: 2,
        deckCount: 34,
        topDiscard: { id: 'meteor', name: 'Lluvia de Meteoritos', emoji: '☄️', color: '#f97316' },
        players: [
          {
            seatIndex: 0,
            name: 'Kroom',
            color: '#06b6d4',
            kredits: 6,
            platform: [
              { id: 'dino_trex', name: 'T-Rex', emoji: '🦖', color: '#ef4444', injured: false },
              { id: 'dino_tricera', name: 'Triceratops', emoji: '🦕', color: '#f59e0b', injured: false },
              { id: 'dino_stego', name: 'Estegosaurio', emoji: '🦎', color: '#22c55e', injured: true }
            ]
          },
          {
            seatIndex: 1,
            name: 'Zorg',
            color: '#ec4899',
            kredits: 5,
            platform: [
              { id: 'dino_bronto', name: 'Brontosaurio', emoji: '🦕', color: '#38bdf8', injured: false },
              { id: 'dino_ptero', name: 'Pterodáctilo', emoji: '🦅', color: '#a855f7', injured: false }
            ]
          }
        ]
      });
    } else if (THEME_CONFIGS[type]) {
      this.syncState({
        gameType: type,
        players: [
          {
            seatIndex: 0,
            color: '#eab308',
            alive: true,
            square: 9,
            pawns: [5, -1, -1, -1],
            wonder: { id: 'babylon', name: 'Babilonia', emoji: '🌿', color: '#22c55e' },
            wonderStage: 2,
            built: [{ id: 'temple', name: 'Templo', color: 'blue' }, { id: 'aqueduct', name: 'Acueducto', color: 'blue' }],
            city: [{ id: 'palace', name: 'Palacio', cost: 5, color: 'noble' }, { id: 'cathedral', name: 'Catedral', cost: 5, color: 'religious' }, { id: 'dragon_gate', name: 'Puerta Dragón', cost: 6, color: 'special' }]
          },
          {
            seatIndex: 1,
            color: '#38bdf8',
            alive: true,
            square: 18,
            pawns: [14, -1, -1, -1],
            wonder: { id: 'alexandria', name: 'Alejandría', emoji: '🗼', color: '#38bdf8' },
            wonderStage: 1,
            built: [{ id: 'library', name: 'Biblioteca', color: 'green' }],
            city: [{ id: 'castle', name: 'Castillo', cost: 4, color: 'noble' }, { id: 'harbor', name: 'Puerto', cost: 4, color: 'trade' }]
          }
        ]
      });
    }
  }

  clearDynamic() {
    while (this.dynamicGroup.children.length > 0) this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    this.pickMeshes = [];
    this.spinners = [];
    this.floaters = [];
  }

  syncState(gameState) {
    if (!gameState || !THEME_CONFIGS[gameState.gameType]) return;
    this.ensureTheme(gameState.gameType);

    const sig = JSON.stringify({
      g: gameState.gameType,
      p: gameState.phase,
      t: gameState.turnIndex,
      b: gameState.board?.map((c) => [c.revealed, c.team]),
      tl: gameState.tiles?.map((t) => [t.id, t.state]),
      pl: (gameState.players || []).map((p) => [
        p.seatIndex, p.level, p.hp, p.alive, p.tileId, p.character?.id,
        p.body?.map((o) => [o.color, o.viruses?.length || 0, o.medicines?.length || 0, o.immune ? 1 : 0]),
        p.timeline?.length, p.played?.map((c) => c.id),
        p.vp, p.score, p.kredits, p.square, p.pawns, p.wonder?.id, p.wonderStage, p.built?.map((c) => c.id), p.city?.map((d) => d.id),
        p.platform?.map((d) => `${d.id}:${d.injured ? 1 : 0}`), p.cards?.length
      ]),
      bk: gameState.bank,
      rw: gameState.rows ? [1, 2, 3].map((k) => (gameState.rows[k] || []).map((c) => `${c.bonus}:${c.vp}`)) : null,
      nb: gameState.nobles?.map((n) => n.id || n.name),
      cb: gameState.combat?.monster?.id,
      dc: gameState.dice?.map((d) => [d.face, d.kept]),
      ch: gameState.chain?.length,
      ml: gameState.tableMelds?.length,
      tc: gameState.tableCards?.map((c) => c.id || c.title),
      td: gameState.topDiscard?.id,
      dk: gameState.deckCount,
      pt: gameState.pendingThreatSeat,
      cl: gameState.clues?.length,
      ps: gameState.pairScores,
      cr: gameState.crimeRoomId
    });
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    this.clearDynamic();

    switch (gameState.gameType) {
      case 'codenames':
        this.buildCodenames3D(gameState);
        break;
      case 'splendor':
        this.buildSplendor3D(gameState);
        break;
      case 'forbiddenisland':
        this.buildIsland3D(gameState);
        break;
      case 'hitster':
        this.buildHitster3D(gameState);
        break;
      case 'sushigo':
        this.buildSushi3D(gameState);
        break;
      case 'virus':
        this.buildVirus3D(gameState);
        break;
      case 'munchkin':
        this.buildMunchkin3D(gameState);
        break;
      case 'bang':
        this.buildBang3D(gameState);
        break;
      case 'awkwardguests':
        this.buildGuests3D(gameState);
        break;
      default:
        buildMoreGames3D(this, gameState, makeLabelMaterial);
        break;
    }
  }

  // === 1. CODENAMES 5x5 WORDS OR 5x4 PICTURES INTERACTIVE 3D GRID ===
  buildCodenames3D(g) {
    const board = g.board || [];
    const isPics = g.mode === 'pictures';
    const cols = 5;
    const rows = isPics ? 4 : 5;
    const spacingX = isPics ? 5.85 : 5.4;
    const spacingZ = isPics ? 4.35 : 3.2;
    const tileW = isPics ? 5.35 : 4.8;
    const tileD = isPics ? 3.85 : 2.7;

    board.forEach((card, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = (c - (cols - 1) / 2) * spacingX;
      const z = (r - (rows - 1) / 2) * spacingZ;

      const palette = {
        red: { bg: '#7f1d1d', border: '#ef4444', text: '#ffffff', tint: 'rgba(220, 38, 38, 0.52)', badge: '🔴' },
        blue: { bg: '#1e3a8a', border: '#3b82f6', text: '#ffffff', tint: 'rgba(37, 99, 235, 0.52)', badge: '🔵' },
        neutral: { bg: '#78716c', border: '#d6d3d1', text: '#f5f5f4', tint: 'rgba(120, 113, 108, 0.54)', badge: '🟡' },
        assassin: { bg: '#09090b', border: '#f43f5e', text: '#fca5a5', tint: 'rgba(9, 9, 11, 0.68)', badge: '☠️' },
        hidden: { bg: '#1e293b', border: '#94a3b8', text: '#f8fafc', tint: null, badge: '' }
      }[card.team] || { bg: '#1e293b', border: '#94a3b8', text: '#f8fafc', tint: null, badge: '' };

      const sub = card.revealed
        ? card.team === 'red'
          ? '🔴 AGENTE ROJO'
          : card.team === 'blue'
            ? '🔵 AGENTE AZUL'
            : card.team === 'assassin'
              ? '☠️ ASESINO'
              : '🟡 TRANSEÚNTE'
        : card.team !== 'hidden'
          ? `[CLAVE: ${card.team.toUpperCase()}]`
          : '';

      let topMat;
      if (isPics && card.artId) {
        const artUrl = getGameArtUrl('codenames', card.artId);
        topMat = createArtTileMaterial({
          cacheKey: `codpic:${card.artId}:${card.team}:${card.revealed ? 1 : 0}:${card.word}`,
          artUrl,
          width: 480,
          height: 340,
          title: card.revealed ? sub : '',
          subtitle: card.revealed && card.label ? card.label : '',
          emoji: '🖼️',
          borderColor: palette.border,
          bgColor: palette.bg,
          topLeftPill: card.word,
          topLeftBg: 'rgba(15, 23, 42, 0.88)',
          topLeftBorder: palette.border,
          topRightBadge: card.team !== 'hidden' ? palette.badge : '',
          topRightBg: card.team === 'assassin' ? 'rgba(9, 9, 11, 0.92)' : 'rgba(15, 23, 42, 0.86)',
          tintOverlay: card.revealed ? palette.tint : null,
          fullBleed: !card.revealed
        });
      } else {
        topMat = makeLabelMaterial(card.word, sub, palette.bg, palette.border, palette.text);
      }

      const sideMat = new THREE.MeshStandardMaterial({ color: palette.border, roughness: 0.4 });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(tileW, card.revealed ? 0.44 : 0.28, tileD),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      mesh.position.set(x, card.revealed ? 0.56 : 0.46, z);
      mesh.castShadow = true;
      mesh.userData = { action: 'codenames_card', index: card.index };
      this.dynamicGroup.add(mesh);
      if (!card.revealed) this.pickMeshes.push(mesh);
    });
  }

  // === 2. SPLENDOR RENAISSANCE GEMS & NOBLES 3D ===
  buildSplendor3D(g) {
    const bank = g.bank || {};
    const allCols = [...SPLENDOR_COLOR_IDS, 'gold'];
    allCols.forEach((col, i) => {
      const def = SPLENDOR_GEMS[col];
      const count = bank[col] || 0;
      const x = -11.5 + i * 4.6;
      const z = 8.5;
      const gemMat = new THREE.MeshStandardMaterial({
        color: def.hex,
        emissive: def.hex,
        emissiveIntensity: 0.25,
        roughness: 0.14,
        metalness: 0.72
      });
      for (let k = 0; k < Math.min(count, 7); k++) {
        const chip = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.34, 18), gemMat);
        chip.position.set(x, 0.48 + k * 0.36, z);
        chip.castShadow = true;
        chip.userData = { action: 'splendor_gem', color: col };
        this.dynamicGroup.add(chip);
        if (col !== 'gold') this.pickMeshes.push(chip);
      }
      // Floating crystal gem on top of each pile!
      if (count > 0) {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), gemMat);
        crystal.position.set(x, 1.4 + Math.min(count, 7) * 0.36, z);
        this.dynamicGroup.add(crystal);
        this.spinners.push(crystal);
      }
    });

    // 3 Tiers of Development Cards with full Renaissance artwork!
    for (const tier of [1, 2, 3]) {
      const row = g.rows?.[tier] || [];
      const z = 3.2 - (tier - 1) * 4.2;
      row.forEach((card, idx) => {
        const x = -7.5 + idx * 5.0;
        const gemDef = SPLENDOR_GEMS[card.bonus] || SPLENDOR_GEMS.blue;
        const artKey = getSplendorCardArtKey({ ...card, tier });
        const mat = createArtTileMaterial({
          cacheKey: `splendor:${artKey}:vp${card.vp || 0}`,
          artUrl: getGameArtUrl('splendor', artKey),
          width: 360,
          height: 270,
          title: `${gemDef.emoji} Nivel ${tier}`,
          subtitle: card.vp ? `+${card.vp} ⭐ Prestigio` : 'Mina de Gemas',
          emoji: gemDef.emoji,
          borderColor: gemDef.hex,
          bgColor: gemDef.bg,
          topLeftPill: `NV.${tier}`,
          topLeftBorder: gemDef.hex,
          topRightBadge: card.vp ? `+${card.vp}⭐` : gemDef.emoji
        });
        const cardMesh = createFlatArtMesh(4.1, 0.22, 3.05, mat, 0x1e293b);
        cardMesh.position.set(x, 0.45, z);
        cardMesh.castShadow = true;
        cardMesh.receiveShadow = true;
        this.dynamicGroup.add(cardMesh);
      });
    }

    // Golden Noble Tiles along back edge with Renaissance royal portraits!
    (g.nobles || []).forEach((n, idx) => {
      const x = -((g.nobles.length - 1) * 4.4) / 2 + idx * 4.4;
      const nobleId = n.id || `n${(idx % 8) + 1}`;
      const mat = createArtTileMaterial({
        cacheKey: `splendor:noble:${nobleId}:${n.vp || 3}`,
        artUrl: getGameArtUrl('splendor', nobleId),
        width: 320,
        height: 288,
        title: n.name || 'Noble',
        subtitle: `+${n.vp || 3} ⭐ Noble`,
        emoji: '👑',
        borderColor: '#facc15',
        bgColor: '#422006',
        topRightBadge: `+${n.vp || 3}⭐`
      });
      const tile = createFlatArtMesh(3.6, 0.3, 3.2, mat, 0x854d0e);
      tile.position.set(x, 0.5, -10.5);
      tile.castShadow = true;
      tile.receiveShadow = true;
      this.dynamicGroup.add(tile);
    });
  }

  // === 3. FORBIDDEN ISLAND 24 SINKING TILES + HELICOPTER + 4 TREASURES ===
  buildIsland3D(g) {
    const tiles = g.tiles || [];
    const tilePosMap = new Map();

    for (const t of tiles) {
      const x = (t.col - 2.5) * 4.3;
      const z = (t.row - 2.5) * 4.3;
      tilePosMap.set(t.id, { x, z });
      if (t.state === 'sunk') continue;

      const isFlooded = t.state === 'flooded';
      const topMat = makeIslandTileMaterial(t);
      const sideMat = new THREE.MeshStandardMaterial({
        color: isFlooded ? 0x0284c7 : t.isHelipad ? 0xca8a04 : 0x713f12,
        roughness: isFlooded ? 0.45 : 0.72
      });

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.02, isFlooded ? 0.34 : 0.76, 4.02),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      mesh.position.set(x, isFlooded ? 0.04 : 0.34, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { action: 'island_tile', tileId: t.id, state: t.state };
      this.dynamicGroup.add(mesh);
      this.pickMeshes.push(mesh);

      // Hovering rescue helicopter above Fools' Landing so the tile illustration remains clearly visible
      if (t.isHelipad) {
        const heli = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.58, 1.75),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 })
        );
        body.position.y = 1.45;
        const rotor = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 0.08, 0.18),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        rotor.position.y = 1.92;
        heli.add(body, rotor);
        heli.scale.setScalar(0.75);
        heli.position.set(x - 0.85, 0.68, z - 0.85);
        this.dynamicGroup.add(heli);
        this.spinners.push(rotor);
        this.floaters.push({ mesh: heli, baseY: 0.68, phase: 0.5 });
      }
    }

    // Adventurer Pawns
    const perTile = new Map();
    for (const p of g.players || []) {
      const pos = tilePosMap.get(p.tileId);
      if (!pos) continue;
      const cnt = perTile.get(p.tileId) || 0;
      perTile.set(p.tileId, cnt + 1);
      const ox = (cnt % 2 === 0 ? -0.9 : 0.9);
      const oz = cnt < 2 ? -0.9 : 0.9;
      const pawn = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.8, 10),
        new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.35, roughness: 0.3 })
      );
      pawn.position.set(pos.x + ox, 1.65, pos.z + oz);
      pawn.castShadow = true;
      this.dynamicGroup.add(pawn);
      this.floaters.push({ mesh: pawn, baseY: 1.65, phase: p.seatIndex });
    }
  }

  // === 4. HITSTER SPINNING VINYL STAGE & TIMELINES ===
  buildHitster3D(g) {
    // Giant Central Spinning Vinyl Record!
    const vinylGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 6.8, 0.25, 48),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.2, metalness: 0.85 })
    );
    const labelTopMat = createTableMedallionMaterial({
      cacheKey: 'hitster:vinylLabel',
      artUrl: getGameArtUrl('covers', 'hitster'),
      baseHex: '#701a75',
      rimHex: '#facc15',
      artOpacity: 0.92,
      size: 256,
      roughness: 0.25,
      metalness: 0.3
    });
    const labelSideMat = new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xc026d3, emissiveIntensity: 0.45, roughness: 0.3 });
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.65, 0.29, 32),
      [labelSideMat, labelTopMat, labelSideMat]
    );
    const groove = new THREE.Mesh(
      new THREE.TorusGeometry(4.6, 0.08, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 0.16;
    vinylGroup.add(disc, label, groove);
    vinylGroup.position.set(0, 0.65, 0);
    this.dynamicGroup.add(vinylGroup);
    this.spinners.push(vinylGroup);

    // Players' or Teams' timelines orbiting around the turntable (scales cleanly up to 10!)
    const entities = g.teamMode && g.teams?.length ? g.teams : g.players || [];
    const totalEntities = Math.max(1, entities.length);
    const isCrowded = totalEntities > 6;
    const radius = isCrowded ? 16.4 : 14.2;
    const cardSize = isCrowded ? 1.65 : 2.1;
    const angleStep = isCrowded ? 0.095 : 0.155;

    entities.forEach((ent, idx) => {
      const angle = (idx / totalEntities) * Math.PI * 2;
      const tl = ent.timeline || [];
      tl.forEach((song, sIdx) => {
        const subAngle = angle + (sIdx - (tl.length - 1) / 2) * angleStep;
        const mat = makeLabelMaterial(String(song.year), g.teamMode ? ent.icon || '🤝' : '🎵', '#1e1b4b', ent.color || '#d946ef');
        const card = new THREE.Mesh(new THREE.BoxGeometry(cardSize, 0.18, cardSize), mat);
        card.position.set(Math.sin(subAngle) * radius, 0.55, Math.cos(subAngle) * radius);
        card.rotation.y = subAngle;
        this.dynamicGroup.add(card);
      });
    });
  }

  // === 5. SUSHI GO KAITEN CONVEYOR BELT 3D ===
  buildSushi3D(g) {
    // Rotating Conveyor Belt Ring with 3D Sushi Plates!
    const beltGroup = new THREE.Group();
    const track = new THREE.Mesh(
      new THREE.TorusGeometry(8.2, 1.4, 12, 48),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 })
    );
    track.rotation.x = Math.PI / 2;
    track.position.y = 0.4;
    beltGroup.add(track);

    const plateCols = [0xef4444, 0x4ade80, 0xfacc15, 0xf472b6, 0x38bdf8, 0xfb923c];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sushiId = SUSHI_BELT_IDS[i % SUSHI_BELT_IDS.length];
      const plateSideMat = new THREE.MeshStandardMaterial({ color: plateCols[i % plateCols.length], roughness: 0.3 });
      const plateTopMat = createTableMedallionMaterial({
        cacheKey: `sushi:plate:${sushiId}`,
        artUrl: getGameArtUrl('sushi', sushiId),
        baseHex: '#1e293b',
        rimHex: '#fde047',
        artOpacity: 0.96,
        size: 256,
        roughness: 0.28,
        metalness: 0.08
      });
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(1.32, 1.08, 0.22, 24),
        [plateSideMat, plateTopMat, plateSideMat]
      );
      plate.position.set(Math.cos(a) * 8.2, 0.78, Math.sin(a) * 8.2);
      plate.castShadow = true;
      beltGroup.add(plate);
    }
    this.dynamicGroup.add(beltGroup);
    this.spinners.push(beltGroup);

    // Played illustrated cards around perimeter
    const players = g.players || [];
    players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const played = p.played || [];
      played.forEach((c, ci) => {
        const sub = angle + (ci - (played.length - 1) / 2) * 0.16;
        const artUrl = getGameArtUrl('sushi', c.id);
        const cardMat = createArtTileMaterial({
          cacheKey: `sushi:card:${c.id || ci}`,
          artUrl,
          width: 256,
          height: 320,
          title: c.name || c.id || 'Sushi',
          emoji: c.emoji || '🍣',
          borderColor: c.color || '#fb7185',
          bgColor: '#1e293b'
        });
        const tile = createFlatArtMesh(2.0, 0.2, 2.55, cardMat, 0x1e293b);
        tile.position.set(Math.sin(sub) * 15.2, 0.5, Math.cos(sub) * 15.2);
        tile.rotation.y = sub;
        tile.castShadow = true;
        this.dynamicGroup.add(tile);
      });
    });
  }

  // === 6. VIRUS! BIOMEDICAL LAB & GLOWING ORGANS 3D ===
  buildVirus3D(g) {
    // Central Biohazard Core
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.3, 1),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45, wireframe: true })
    );
    core.position.set(0, 3.0, 0);
    this.dynamicGroup.add(core);
    this.spinners.push(core);

    const players = g.players || [];
    players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const body = p.body || [];
      body.forEach((org, oi) => {
        const sub = angle + (oi - (body.length - 1) / 2) * 0.25;
        const r = 13.4;
        const x = Math.sin(sub) * r;
        const z = Math.cos(sub) * r;
        const colDef = VIRUS_COLORS[org.color] || VIRUS_COLORS.wild;
        const orgKey = `organ_${org.color || 'wild'}`;
        const statusPill = org.immune
          ? '🛡️ INMUNE'
          : org.viruses?.length > 0
            ? '🦠 INFECTADO'
            : org.medicines?.length > 0
              ? '💊 VACUNADO'
              : '';

        const organMat = createArtTileMaterial({
          cacheKey: `virus:${orgKey}:${statusPill}`,
          artUrl: getGameArtUrl('virus', orgKey),
          width: 288,
          height: 352,
          title: colDef.name || 'Órgano',
          emoji: colDef.emoji || '🫀',
          borderColor: org.immune ? '#38bdf8' : org.viruses?.length > 0 ? '#ef4444' : colDef.hex,
          bgColor: '#0f172a',
          topLeftPill: statusPill,
          topLeftBg: org.viruses?.length > 0 ? 'rgba(153, 27, 27, 0.92)' : org.immune ? 'rgba(3, 105, 161, 0.92)' : 'rgba(21, 128, 61, 0.92)',
          topLeftBorder: org.viruses?.length > 0 ? '#fca5a5' : '#86efac'
        });

        const organCard = createFlatArtMesh(2.65, 0.22, 3.25, organMat, 0x0f172a);
        organCard.position.set(x, 0.52, z);
        organCard.rotation.y = sub;
        organCard.castShadow = true;
        this.dynamicGroup.add(organCard);

        if (org.viruses?.length > 0) {
          const vCol = org.viruses[0]?.color || org.color || 'wild';
          const vMat = createArtTileMaterial({
            cacheKey: `virus:v:${vCol}`,
            artUrl: getGameArtUrl('virus', `virus_${vCol}`),
            width: 224,
            height: 224,
            title: 'Virus',
            emoji: '🦠',
            borderColor: '#ef4444',
            bgColor: '#450a0a',
            fullBleed: true
          });
          const vStand = createStandeeArtMesh(1.65, 1.65, 0.14, vMat, 0x991b1b);
          vStand.position.set(x, 2.0, z);
          vStand.rotation.y = sub;
          this.dynamicGroup.add(vStand);
          this.floaters.push({ mesh: vStand, baseY: 2.0, phase: idx + oi });
        }
        if (org.immune) {
          const shield = new THREE.Mesh(
            new THREE.TorusGeometry(1.85, 0.14, 10, 28),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(x, 0.72, z);
          this.dynamicGroup.add(shield);
        } else if (org.medicines?.length > 0) {
          const mCol = org.medicines[0]?.color || org.color || 'wild';
          const mMat = createArtTileMaterial({
            cacheKey: `virus:m:${mCol}`,
            artUrl: getGameArtUrl('virus', `medicine_${mCol}`),
            width: 224,
            height: 224,
            title: 'Medicina',
            emoji: '💊',
            borderColor: '#4ade80',
            bgColor: '#052e16',
            fullBleed: true
          });
          const mStand = createStandeeArtMesh(1.5, 1.5, 0.14, mMat, 0x15803d);
          mStand.position.set(x, 1.85, z);
          mStand.rotation.y = sub;
          this.dynamicGroup.add(mStand);
          this.floaters.push({ mesh: mStand, baseY: 1.85, phase: idx + oi + 1.5 });
        }
      });
    });
  }

  // === 7. MUNCHKIN DUNGEON DOOR & LEVEL 1-10 TRACK 3D ===
  buildMunchkin3D(g) {
    // Giant Wooden Dungeon Door with framed illustrated Dungeon Plaque!
    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 7.6, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 })
    );
    doorFrame.position.set(0, 3.9, -4.0);
    const doorArtMat = createArtTileMaterial({
      cacheKey: 'munchkin:doorCrest',
      artUrl: getGameArtUrl('munchkin', 't_espada'),
      width: 320,
      height: 420,
      title: 'PUERTA DE MAZMORRA',
      subtitle: '¡Patea y lucha!',
      emoji: '🚪',
      borderColor: '#d97706',
      bgColor: '#451a03'
    });
    const doorWood = createStandeeArtMesh(4.9, 6.4, 1.06, doorArtMat, 0x78350f);
    doorWood.position.set(0, 3.6, -4.0);
    this.dynamicGroup.add(doorFrame, doorWood);

    // If combat active, spawn towering 3D Illustrated Monster Standee Card!
    if (g.combat?.monster) {
      const m = g.combat.monster;
      const mMat = createArtTileMaterial({
        cacheKey: `munchkin:monster:${m.id || m.name}:${m.level || 1}`,
        artUrl: getGameArtUrl('munchkin', m.id),
        width: 340,
        height: 440,
        title: m.name || 'Monstruo',
        subtitle: `⚔️ Nivel ${m.level || 1}`,
        emoji: m.emoji || '👹',
        borderColor: '#ef4444',
        bgColor: '#450a0a',
        topRightBadge: `Nv.${m.level || 1}`
      });
      const mCard = createStandeeArtMesh(4.6, 5.9, 0.28, mMat, 0x991b1b);
      mCard.position.set(0, 3.35, 3.2);
      mCard.castShadow = true;
      this.dynamicGroup.add(mCard);
      this.floaters.push({ mesh: mCard, baseY: 3.35, phase: 0.4 });
    }

    // Adventurer Level Pawns on circular Level 1-10 track
    (g.players || []).forEach((p, idx) => {
      const lvl = Math.max(1, Math.min(10, p.level || 1));
      const angle = ((lvl - 1) / 10) * Math.PI * 2;
      const r = 13.5 + (idx % 2) * 1.8;
      const pawn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.85, 1.4 + lvl * 0.25, 12),
        new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.25, roughness: 0.35 })
      );
      pawn.position.set(Math.sin(angle) * r, 0.8 + lvl * 0.12, Math.cos(angle) * r);
      pawn.castShadow = true;
      this.dynamicGroup.add(pawn);
    });
  }

  // === 8. BANG! WILD WEST SALOON TABLE 3D ===
  buildBang3D(g) {
    // Sheriff Star Emblem & Illustrated Wild West Play Card in center!
    const star = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.25 })
    );
    star.position.set(-2.6, 0.45, 0);
    this.dynamicGroup.add(star);

    const centerCardMat = createArtTileMaterial({
      cacheKey: 'bang:centerCard',
      artUrl: getGameArtUrl('bang', 'bang'),
      width: 300,
      height: 380,
      title: '¡BANG!',
      subtitle: 'Salvaje Oeste',
      emoji: '🤠',
      borderColor: '#eab308',
      bgColor: '#451a03'
    });
    const centerCard = createFlatArtMesh(3.4, 0.22, 4.3, centerCardMat, 0x78350f);
    centerCard.position.set(2.4, 0.5, 0);
    centerCard.rotation.y = -0.18;
    centerCard.castShadow = true;
    this.dynamicGroup.add(centerCard);

    const players = g.players || [];
    players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const x = Math.sin(angle) * 14.2;
      const z = Math.cos(angle) * 14.2;

      // Illustrated Gunslinger Portrait Standee!
      const charId = p.character?.id || BANG_CHAR_FALLBACKS[idx % BANG_CHAR_FALLBACKS.length];
      const charMat = createArtTileMaterial({
        cacheKey: `bang:char:${charId}:${p.alive ? 1 : 0}:${p.role?.id === 'sheriff' ? 'sh' : 'pl'}`,
        artUrl: getGameArtUrl('bang', `char_${charId}`),
        width: 288,
        height: 360,
        title: p.character?.name || p.name || 'Pistolero',
        subtitle: p.alive ? `❤️ ${p.hp || 4} HP` : '💀 Eliminado',
        emoji: '🤠',
        borderColor: p.role?.id === 'sheriff' ? '#facc15' : p.alive ? p.color || '#f97316' : '#475569',
        bgColor: '#29180d',
        topRightBadge: p.role?.id === 'sheriff' ? '⭐' : '',
        tintOverlay: p.alive ? null : 'rgba(15, 23, 42, 0.65)'
      });
      const portrait = createStandeeArtMesh(3.2, 4.0, 0.2, charMat, 0x451a03);
      portrait.position.set(x, p.alive ? 2.3 : 0.45, z);
      portrait.lookAt(0, portrait.position.y, 0);
      if (!p.alive) portrait.rotation.x = Math.PI / 2;
      portrait.castShadow = true;
      this.dynamicGroup.add(portrait);

      // Golden crown ring for the Sheriff!
      if (p.role?.id === 'sheriff') {
        const badge = new THREE.Mesh(
          new THREE.TorusGeometry(2.2, 0.16, 10, 28),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        badge.rotation.x = Math.PI / 2;
        badge.position.set(x, 0.48, z);
        this.dynamicGroup.add(badge);
      }
    });
  }

  // === 9. AWKWARD GUESTS WALTON MANSION 3D ===
  buildGuests3D(g) {
    for (const room of GUESTS_ROOMS) {
      const isCrime = room.id === g.crimeRoomId;
      const rKey = getGuestsArtKey('r', room.id);
      const mat = createArtTileMaterial({
        cacheKey: `guests:room:${rKey}:${isCrime ? 'crime' : 'normal'}`,
        artUrl: getGameArtUrl('guests', rKey),
        width: 420,
        height: 280,
        title: room.name,
        subtitle: isCrime ? '🩸 ESCENA DEL CRIMEN' : '',
        emoji: room.emoji || '🏛️',
        borderColor: isCrime ? '#f43f5e' : '#94a3b8',
        bgColor: isCrime ? '#4c0519' : '#1e293b',
        topLeftPill: isCrime ? '🩸 CRIMEN' : '',
        topLeftBg: 'rgba(136, 19, 55, 0.92)',
        topLeftBorder: '#fda4af',
        tintOverlay: isCrime ? 'rgba(159, 18, 57, 0.34)' : null
      });
      const floor = createFlatArtMesh(8.6, 0.42, 5.5, mat, isCrime ? 0x881337 : 0x1e293b);
      floor.position.set(room.x, 0.52, room.z);
      floor.receiveShadow = true;
      floor.castShadow = true;
      this.dynamicGroup.add(floor);
    }

    // 6 Illustrated Suspect Portrait Standees around Walton Mansion!
    GUESTS_SUSPECTS.forEach((s, idx) => {
      const angle = (idx / 6) * Math.PI * 2;
      const sKey = getGuestsArtKey('s', s.id);
      const mat = createArtTileMaterial({
        cacheKey: `guests:suspect:${sKey}`,
        artUrl: getGameArtUrl('guests', sKey),
        width: 288,
        height: 360,
        title: s.name,
        emoji: s.emoji || '🕵️',
        borderColor: s.color || '#f43f5e',
        bgColor: '#1f1419'
      });
      const bust = createStandeeArtMesh(3.2, 4.0, 0.2, mat, 0x1f1419);
      bust.position.set(Math.sin(angle) * 16.2, 2.35, Math.cos(angle) * 16.2);
      bust.lookAt(0, 2.35, 0);
      bust.castShadow = true;
      this.dynamicGroup.add(bust);
    });

    // Golden Magnifying Glass Floating in Center
    const lens = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.25, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    lens.position.set(0, 4.2, 0);
    this.dynamicGroup.add(lens);
    this.spinners.push(lens);
  }

  pick3D(clientX, clientY, domElement) {
    if (this.pickMeshes.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData || null;
  }

  render(dt) {
    this.elapsed += dt;
    this.particles?.update(dt);
    this.sparkles?.update(dt);

    for (const s of this.spinners) {
      s.rotation.y += dt * 0.9;
    }
    for (const f of this.floaters) {
      f.mesh.position.y = (f.baseY || 0) + Math.sin(this.elapsed * 2.8 + (f.phase || 0)) * 0.22;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
