import * as THREE from 'three';
import { VIRUS_COLORS } from '@shared/virusCards.js';
import { ISLAND_TREASURES, ISLAND_GRID_SLOTS, ISLAND_TILES_DEF } from '@shared/islandCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { GUESTS_ROOMS, GUESTS_SUSPECTS } from '@shared/guestsCards.js';
import { SPLENDOR_GEMS, SPLENDOR_COLOR_IDS } from '@shared/splendorCards.js';
import { createSkyDome, AmbientParticleField, SparkleBurstSystem } from './SceneAtmosphere.js';
import { buildMoreGames3D } from './MoreGames3D.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTileTitle(text, maxChars = 15) {
  if (!text || text.length <= maxChars) return [text || ''];
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= 2) return lines;
  return [lines[0], lines.slice(1).join(' ')];
}

const islandImageCache = new Map();
const islandTileMaterialCache = new Map();

function loadIslandImage(url, onReady) {
  if (!url || typeof Image === 'undefined') return;
  const cached = islandImageCache.get(url);
  if (cached) {
    if (cached.loaded) onReady(cached.img);
    else cached.callbacks.push(onReady);
    return;
  }
  const entry = { img: new Image(), loaded: false, callbacks: [onReady] };
  entry.img.crossOrigin = 'anonymous';
  entry.img.onload = () => {
    entry.loaded = true;
    for (const cb of entry.callbacks) cb(entry.img);
    entry.callbacks.length = 0;
  };
  islandImageCache.set(url, entry);
  entry.img.src = url;
}

function makeIslandTileMaterial(tile) {
  const isFlooded = tile.state === 'flooded';
  const cacheKey = `${tile.id}:${isFlooded ? 'flooded' : 'dry'}`;
  const cached = islandTileMaterialCache.get(cacheKey);
  if (cached) return cached;

  const size = 384;
  const pad = 12;
  const inner = size - pad * 2;
  const radius = 18;
  const { canvas, ctx } = makeCanvas(size, size);

  const treasureDef = tile.treasure ? ISLAND_TREASURES[tile.treasure] : null;
  const baseBg = tile.isHelipad ? '#1e3a8a' : isFlooded ? '#0369a1' : '#14532d';
  const borderColor = tile.isHelipad
    ? '#facc15'
    : treasureDef
      ? treasureDef.color
      : isFlooded
        ? '#38bdf8'
        : '#22c55e';

  const paint = (img) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = isFlooded ? '#082f49' : '#0f172a';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    drawRoundedRect(ctx, pad, pad, inner, inner, radius);
    ctx.clip();

    if (img) {
      // Center-crop 3:2 tile artwork cleanly onto square 3D tile
      const srcAspect = img.width / Math.max(1, img.height);
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcAspect > 1) {
        sw = img.height;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, pad, pad, inner, inner);

      if (isFlooded) {
        // Translucent oceanic water wash so the illustration stays visible under rising waves
        const waterGrad = ctx.createLinearGradient(0, pad, 0, size - pad);
        waterGrad.addColorStop(0, 'rgba(3, 105, 161, 0.36)');
        waterGrad.addColorStop(0.55, 'rgba(2, 132, 199, 0.48)');
        waterGrad.addColorStop(1, 'rgba(8, 47, 73, 0.72)');
        ctx.fillStyle = waterGrad;
        ctx.fillRect(pad, pad, inner, inner);

        // Subtle animated-style translucent water wave lines
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
        ctx.lineWidth = 4;
        for (let row = 0; row < 3; row++) {
          const wy = 105 + row * 72;
          ctx.beginPath();
          for (let wx = pad; wx <= size - pad; wx += 12) {
            const dy = Math.sin((wx + row * 38) * 0.045) * 6;
            if (wx === pad) ctx.moveTo(wx, wy + dy);
            else ctx.lineTo(wx, wy + dy);
          }
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = baseBg;
      ctx.fillRect(pad, pad, inner, inner);
      ctx.font = '104px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.emoji || '🏝️', size / 2, size / 2 - 24);
    }

    // Bottom dark gradient scrim for crisp legibility of tile name
    const scrim = ctx.createLinearGradient(0, size - 134, 0, size - pad);
    scrim.addColorStop(0, 'rgba(4, 12, 24, 0)');
    scrim.addColorStop(0.42, 'rgba(4, 12, 24, 0.68)');
    scrim.addColorStop(1, 'rgba(4, 12, 24, 0.92)');
    ctx.fillStyle = scrim;
    ctx.fillRect(pad, size - 134, inner, 134);

    // Tile full Spanish name (1-2 lines)
    const lines = wrapTileTitle(tile.name, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 8;
    if (lines.length === 1) {
      ctx.font = '800 25px "Space Grotesk", sans-serif';
      ctx.fillText(lines[0], size / 2, size - 44, inner - 26);
    } else {
      ctx.font = '800 22px "Space Grotesk", sans-serif';
      ctx.fillText(lines[0], size / 2, size - 60, inner - 26);
      ctx.fillText(lines[1], size / 2, size - 32, inner - 26);
    }
    ctx.shadowBlur = 0;

    // Flooded status pill in top-left corner
    if (isFlooded) {
      drawRoundedRect(ctx, pad + 12, pad + 12, 164, 38, 19);
      ctx.fillStyle = 'rgba(3, 105, 161, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#f0f9ff';
      ctx.font = '800 17px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🌊 INUNDADA', pad + 94, pad + 32);
    }

    // Helipad or Treasure emblem badge in top-right corner
    if (tile.isHelipad || treasureDef) {
      const bx = size - pad - 38;
      const by = pad + 38;
      ctx.beginPath();
      ctx.arc(bx, by, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 17, 31, 0.86)';
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.font = '30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.isHelipad ? '🚁' : treasureDef.emoji, bx, by + 2);
    }

    ctx.restore();

    // Ornate outer frame stroke matching tile role/state
    drawRoundedRect(ctx, pad, pad, inner, inner, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = isFlooded || tile.isHelipad || treasureDef ? 10 : 8;
    ctx.stroke();

    drawRoundedRect(ctx, pad + 5, pad + 5, inner - 10, inner - 10, Math.max(8, radius - 4));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  paint(null);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: isFlooded ? 0.22 : 0.42,
    metalness: isFlooded ? 0.2 : 0.08
  });

  const artUrl = getGameArtUrl('island', tile.id);
  if (artUrl) {
    loadIslandImage(artUrl, (img) => {
      paint(img);
      tex.needsUpdate = true;
    });
  }

  islandTileMaterialCache.set(cacheKey, mat);
  return mat;
}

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
  kaboom: { bg: 0x1d0618, top: '#500724', mid: '#701a75', bot: '#0f172a', particle: 0xf472b6, table: 0x1f1024, rim: 0xec4899 },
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
    } else {
      const table = new THREE.Mesh(
        new THREE.CylinderGeometry(21, 22, 0.9, 32),
        new THREE.MeshStandardMaterial({ color: cfg.table, roughness: 0.55, metalness: 0.2 })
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
        rows: { 1: [{ bonus: 'blue', vp: 0 }, { bonus: 'red', vp: 1 }, { bonus: 'green', vp: 0 }, { bonus: 'white', vp: 0 }], 2: [{ bonus: 'black', vp: 2 }, { bonus: 'red', vp: 2 }], 3: [{ bonus: 'blue', vp: 4 }] },
        nobles: [{ name: 'Isabel', vp: 3 }, { name: 'Carlos V', vp: 3 }, { name: 'Médici', vp: 3 }]
      });
    } else if (type === 'hitster') {
      this.syncState({ gameType: 'hitster', currentSong: { genre: '80s Synth-Pop' }, players: [{ seatIndex: 0, color: '#d946ef', timeline: [{ year: 1975 }, { year: 1985 }, { year: 2003 }] }] });
    } else if (type === 'sushigo') {
      this.syncState({ gameType: 'sushigo', players: [{ seatIndex: 0, color: '#fb7185', played: [{ id: 'sashimi', color: '#4ade80' }, { id: 'maki3', color: '#ef4444' }] }] });
    } else if (type === 'virus') {
      this.syncState({
        gameType: 'virus',
        players: [
          { seatIndex: 0, color: '#38bdf8', body: [{ color: 'red', viruses: [], medicines: [{}], immune: false }, { color: 'green', viruses: [{}], medicines: [], immune: false }] },
          { seatIndex: 1, color: '#f59e0b', body: [{ color: 'blue', viruses: [], medicines: [{}, {}], immune: true }] }
        ]
      });
    } else if (type === 'munchkin') {
      this.syncState({ gameType: 'munchkin', phase: 'kick_door', players: [{ seatIndex: 0, color: '#f97316', level: 4 }, { seatIndex: 1, color: '#38bdf8', level: 3 }] });
    } else if (type === 'bang') {
      this.syncState({ gameType: 'bang', mode: 'cards', players: [{ seatIndex: 0, color: '#facc15', hp: 5, alive: true, role: { id: 'sheriff' } }, { seatIndex: 1, color: '#ef4444', hp: 4, alive: true }, { seatIndex: 2, color: '#38bdf8', hp: 4, alive: true }] });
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
    } else if (THEME_CONFIGS[type]) {
      this.syncState({ gameType: type, players: [{ seatIndex: 0, color: '#eab308', alive: true, square: 9, pawns: [5, -1, -1, -1], wonderStage: 2, city: [{ cost: 3, color: 'noble' }, { cost: 4, color: 'religious' }] }] });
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
        p.seatIndex, p.level, p.hp, p.alive, p.tileId,
        p.body?.map((o) => [o.color, o.viruses?.length || 0, o.medicines?.length || 0, o.immune ? 1 : 0]),
        p.timeline?.length, p.played?.length,
        p.vp, p.score, p.square, p.pawns, p.wonderStage, p.city?.length, p.cards?.length
      ]),
      bk: gameState.bank,
      cb: gameState.combat?.monster?.id,
      dc: gameState.dice?.map((d) => [d.face, d.kept]),
      ch: gameState.chain?.length,
      ml: gameState.tableMelds?.length,
      tc: gameState.tableCards?.length,
      cl: gameState.clues?.length,
      ps: gameState.pairScores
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

  // === 1. CODENAMES 5x5 INTERACTIVE 3D GRID ===
  buildCodenames3D(g) {
    const board = g.board || [];
    const spacingX = 5.4;
    const spacingZ = 3.2;
    board.forEach((card, idx) => {
      const r = Math.floor(idx / 5);
      const c = idx % 5;
      const x = (c - 2) * spacingX;
      const z = (r - 2) * spacingZ;

      const palette = {
        red: { bg: '#7f1d1d', border: '#ef4444', text: '#ffffff' },
        blue: { bg: '#1e3a8a', border: '#3b82f6', text: '#ffffff' },
        neutral: { bg: '#78716c', border: '#d6d3d1', text: '#f5f5f4' },
        assassin: { bg: '#09090b', border: '#f43f5e', text: '#fca5a5' },
        hidden: { bg: '#1e293b', border: '#94a3b8', text: '#f8fafc' }
      }[card.team] || { bg: '#1e293b', border: '#94a3b8', text: '#f8fafc' };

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

      const topMat = makeLabelMaterial(card.word, sub, palette.bg, palette.border, palette.text);
      const sideMat = new THREE.MeshStandardMaterial({ color: palette.border, roughness: 0.4 });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, card.revealed ? 0.42 : 0.26, 2.7),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      mesh.position.set(x, card.revealed ? 0.55 : 0.45, z);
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

    // 3 Tiers of Development Cards
    for (const tier of [1, 2, 3]) {
      const row = g.rows?.[tier] || [];
      const z = 3.2 - (tier - 1) * 4.2;
      row.forEach((card, idx) => {
        const x = -7.5 + idx * 5.0;
        const gemDef = SPLENDOR_GEMS[card.bonus] || SPLENDOR_GEMS.blue;
        const mat = makeLabelMaterial(
          `${gemDef.emoji} Nv.${tier}`,
          card.vp ? `+${card.vp} ⭐` : 'Mina',
          gemDef.bg,
          gemDef.hex
        );
        const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 2.8), mat);
        cardMesh.position.set(x, 0.45, z);
        cardMesh.castShadow = true;
        this.dynamicGroup.add(cardMesh);
      });
    }

    // Golden Noble Tiles along back edge
    (g.nobles || []).forEach((n, idx) => {
      const x = -((g.nobles.length - 1) * 4.2) / 2 + idx * 4.2;
      const mat = makeLabelMaterial(n.name.split(' ')[0], `+${n.vp}⭐ Noble`, '#422006', '#facc15', '#fef08a');
      const tile = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 3.0), mat);
      tile.position.set(x, 0.5, -10.5);
      tile.castShadow = true;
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
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 0.29, 32),
      new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xc026d3, emissiveIntensity: 0.55, roughness: 0.3 })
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
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 0.9, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: plateCols[i % plateCols.length], roughness: 0.3 })
      );
      plate.position.set(Math.cos(a) * 8.2, 0.72, Math.sin(a) * 8.2);
      const sushi = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.5, 0.65),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 })
      );
      sushi.position.set(Math.cos(a) * 8.2, 1.05, Math.sin(a) * 8.2);
      beltGroup.add(plate, sushi);
    }
    this.dynamicGroup.add(beltGroup);
    this.spinners.push(beltGroup);

    // Played cards around perimeter
    const players = g.players || [];
    players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const played = p.played || [];
      played.forEach((c, ci) => {
        const sub = angle + (ci - (played.length - 1) / 2) * 0.14;
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.22, 2.1),
          new THREE.MeshStandardMaterial({ color: c.color || '#fb7185', roughness: 0.4 })
        );
        tile.position.set(Math.sin(sub) * 15.5, 0.5, Math.cos(sub) * 15.5);
        tile.rotation.y = sub;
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
        const sub = angle + (oi - (body.length - 1) / 2) * 0.24;
        const r = 13.5;
        const x = Math.sin(sub) * r;
        const z = Math.cos(sub) * r;
        const colDef = VIRUS_COLORS[org.color] || VIRUS_COLORS.wild;

        const pod = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 16, 14),
          new THREE.MeshStandardMaterial({ color: colDef.hex, emissive: colDef.hex, emissiveIntensity: 0.3, roughness: 0.25 })
        );
        pod.position.set(x, 1.6, z);
        pod.castShadow = true;
        this.dynamicGroup.add(pod);
        this.floaters.push({ mesh: pod, baseY: 1.6, phase: idx + oi });

        if (org.viruses?.length > 0) {
          const vOrb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.65, 0),
            new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.7 })
          );
          vOrb.position.set(x, 3.1, z);
          this.dynamicGroup.add(vOrb);
          this.spinners.push(vOrb);
        }
        if (org.immune) {
          const shield = new THREE.Mesh(
            new THREE.TorusGeometry(1.5, 0.14, 10, 24),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(x, 1.6, z);
          this.dynamicGroup.add(shield);
        } else if (org.medicines?.length > 0) {
          const vacRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.42, 0.09, 8, 22),
            new THREE.MeshBasicMaterial({ color: 0x4ade80 })
          );
          vacRing.rotation.x = Math.PI / 2;
          vacRing.position.set(x, 1.6, z);
          this.dynamicGroup.add(vacRing);
        }
      });
    });
  }

  // === 7. MUNCHKIN DUNGEON DOOR & LEVEL 1-10 TRACK 3D ===
  buildMunchkin3D(g) {
    // Giant Wooden Dungeon Door in center!
    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 7.2, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 })
    );
    doorFrame.position.set(0, 3.8, -3.5);
    const doorWood = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 6.2, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    doorWood.position.set(0, 3.5, -3.5);
    this.dynamicGroup.add(doorFrame, doorWood);

    // If combat active, spawn glowing monster totem in front of door!
    if (g.combat?.monster) {
      const mMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.4, 0),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5, roughness: 0.35 })
      );
      mMesh.position.set(0, 3.2, 3.0);
      this.dynamicGroup.add(mMesh);
      this.spinners.push(mMesh);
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
    // Sheriff Star Emblem in center
    const star = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.25 })
    );
    star.position.set(0, 0.45, 0);
    this.dynamicGroup.add(star);

    const players = g.players || [];
    players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const x = Math.sin(angle) * 14.5;
      const z = Math.cos(angle) * 14.5;

      // Cowboy Hat Sculpt
      const hat = new THREE.Group();
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.85, 0.22, 18),
        new THREE.MeshStandardMaterial({ color: p.alive ? p.color : 0x334155, roughness: 0.65 })
      );
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.1, 1.25, 14),
        new THREE.MeshStandardMaterial({ color: p.alive ? p.color : 0x334155, roughness: 0.65 })
      );
      crown.position.y = 0.65;
      hat.add(brim, crown);
      hat.position.set(x, p.alive ? 1.1 : 0.45, z);
      if (!p.alive) hat.rotation.z = Math.PI / 2;
      this.dynamicGroup.add(hat);

      // Golden crown ring for the Sheriff!
      if (p.role?.id === 'sheriff') {
        const badge = new THREE.Mesh(
          new THREE.TorusGeometry(1.9, 0.14, 10, 24),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        badge.rotation.x = Math.PI / 2;
        badge.position.set(x, 0.5, z);
        this.dynamicGroup.add(badge);
      }
    });
  }

  // === 9. AWKWARD GUESTS WALTON MANSION 3D ===
  buildGuests3D(g) {
    for (const room of GUESTS_ROOMS) {
      const isCrime = room.id === g.crimeRoomId;
      const mat = makeLabelMaterial(room.name, isCrime ? '🩸 ESCENA CRIMEN' : room.emoji, isCrime ? '#4c0519' : '#1e293b', isCrime ? '#f43f5e' : '#94a3b8');
      const floor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.4, 5.4), mat);
      floor.position.set(room.x, 0.5, room.z);
      floor.receiveShadow = true;
      this.dynamicGroup.add(floor);
    }

    // 6 Suspect Silhouettes around the Mansion
    GUESTS_SUSPECTS.forEach((s, idx) => {
      const angle = (idx / 6) * Math.PI * 2;
      const bust = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.75, 1.4, 6, 12),
        new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.45 })
      );
      bust.position.set(Math.sin(angle) * 16.2, 1.8, Math.cos(angle) * 16.2);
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
      f.mesh.position.y = f.baseY + Math.sin(this.elapsed * 2.8 + f.phase) * 0.22;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
