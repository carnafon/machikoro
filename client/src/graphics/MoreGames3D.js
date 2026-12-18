import * as THREE from 'three';
import { PARCHIS_COLORS, PARCHIS_SAFE_SQUARES, OCA_GEESE, OCA_SPECIALS, CITADELS_DISTRICT_COLORS } from '@shared/classicGamesData.js';
import { getGameArtUrl, getOcaSquareArtInfo } from '@shared/gameArtRegistry.js';
import { KU_D12_FACES, KU_D12_FACE_TYPES } from '@shared/kaboomUniverseCards.js';
import {
  makeCanvas,
  drawRoundedRect,
  drawCoverImage,
  loadArtImage,
  createArtTileMaterial,
  createTableMedallionMaterial,
  createFlatArtMesh,
  createStandeeArtMesh
} from './ArtTextureFactory.js';

const EK_SEAT_CATS = ['cat_taco', 'cat_melon', 'cat_beard', 'cat_rainbow', 'nope', 'skip'];
const WONDERS_FALLBACK = ['babylon', 'alexandria', 'rhodes', 'gizah', 'ephesus', 'olympia', 'halicarnassus'];

// Cached 3D Kaboom Universe 12-Sided Icon Die (d12) with per-pentagon UV icon textures!
let cachedKaboomD12Geo = null;
let cachedKaboomD12Mats = null;

function makeKaboomD12FaceMat(typeDef) {
  const { canvas, ctx } = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, 256, 256);

  // Draw glowing metallic pentagon background filling the UV disc cleanly
  const grad = ctx.createRadialGradient(cx, cy - 10, 14, cx, cy, 124);
  grad.addColorStop(0, typeDef.color);
  grad.addColorStop(0.32, typeDef.bg);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * 124;
    const py = cy + Math.sin(a) * 124;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Crisp glowing pentagonal rim
  ctx.strokeStyle = typeDef.color;
  ctx.lineWidth = 10;
  ctx.stroke();

  // Subtle inner metallic ring
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 13, 24, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Giant razor-sharp icon in center of the d12 pentagon face
  ctx.font = '86px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = typeDef.color;
  ctx.shadowBlur = 16;
  ctx.fillText(typeDef.icon, cx, cy - 8);
  ctx.shadowBlur = 0;

  // Crisp short label beneath icon
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Space Grotesk", sans-serif';
  ctx.fillText(typeDef.short, cx, cy + 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.28,
    metalness: 0.24,
    emissive: new THREE.Color(typeDef.color),
    emissiveIntensity: 0.14
  });
}

function createKaboomD12DieMesh() {
  if (!cachedKaboomD12Mats) {
    cachedKaboomD12Mats = [
      makeKaboomD12FaceMat(KU_D12_FACE_TYPES.safe),
      makeKaboomD12FaceMat(KU_D12_FACE_TYPES.wound),
      makeKaboomD12FaceMat(KU_D12_FACE_TYPES.skull)
    ];
  }
  if (!cachedKaboomD12Geo) {
    const geo = new THREE.DodecahedronGeometry(2.15, 0);
    const pos = geo.attributes.position;
    const uvArr = new Float32Array(pos.count * 2);
    const matIdxMap = { safe: 0, wound: 1, skull: 2 };
    geo.clearGroups();

    for (let f = 0; f < 12; f++) {
      const start = f * 9;
      const verts = [];
      const center = new THREE.Vector3();
      for (let k = 0; k < 9; k++) {
        const v = new THREE.Vector3().fromBufferAttribute(pos, start + k);
        verts.push(v);
        center.add(v);
      }
      center.divideScalar(9);

      // Outward face normal & orthonormal tangent frame on the pentagon plane
      const e1 = new THREE.Vector3().subVectors(verts[1], verts[0]);
      const e2 = new THREE.Vector3().subVectors(verts[2], verts[0]);
      const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
      if (normal.dot(center) < 0) normal.negate();

      const uAxis = new THREE.Vector3().subVectors(verts[0], center).normalize();
      const vAxis = new THREE.Vector3().crossVectors(normal, uAxis).normalize();

      let maxR = 0.001;
      for (const v of verts) {
        const d = v.distanceTo(center);
        if (d > maxR) maxR = d;
      }

      for (let k = 0; k < 9; k++) {
        const rel = new THREE.Vector3().subVectors(verts[k], center);
        const u = 0.5 + (rel.dot(uAxis) / (2 * maxR)) * 0.94;
        const v = 0.5 + (rel.dot(vAxis) / (2 * maxR)) * 0.94;
        uvArr[(start + k) * 2] = u;
        uvArr[(start + k) * 2 + 1] = v;
      }

      const faceKind = KU_D12_FACES[f] || 'safe';
      geo.addGroup(start, 9, matIdxMap[faceKind] ?? 0);
    }

    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    cachedKaboomD12Geo = geo;
  }

  const mesh = new THREE.Mesh(cachedKaboomD12Geo, cachedKaboomD12Mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Exact 10x8 tight inward rectangular spiral for El Juego de la Oca:
// Ring 1 (32) + Ring 2 (24) + Final approach (6) = 62 uniform upright squares + giant 6x3 Central Garden (63)!
const OCA_STEP = 3.85;
const OCA_TILE_SIZE = 3.68;
const OCA_SPIRAL_CELLS = (() => {
  const cells = [];
  // Ring 1: 1..32
  for (let c = 0; c <= 9; c++) cells.push([7, c]);
  for (let r = 6; r >= 0; r--) cells.push([r, 9]);
  for (let c = 8; c >= 0; c--) cells.push([0, c]);
  for (let r = 1; r <= 6; r++) cells.push([r, 0]);
  // Ring 2: 33..56
  for (let c = 1; c <= 8; c++) cells.push([6, c]);
  for (let r = 5; r >= 1; r--) cells.push([r, 8]);
  for (let c = 7; c >= 1; c--) cells.push([1, c]);
  for (let r = 2; r <= 5; r++) cells.push([r, 1]);
  // Final approach along bottom of Garden: 57..62
  for (let c = 2; c <= 7; c++) cells.push([5, c]);
  return cells;
})();

const OCA_TURN_ARROWS = {
  1: '→',
  10: '↑',
  17: '←',
  26: '↓',
  32: '→',
  40: '↑',
  45: '←',
  52: '↓',
  56: '→',
  62: '↑'
};

const ocaTileMatCache = new Map();

function makeOcaSquareMaterial(sq, info, isSpecial, isGoose, special) {
  const cacheKey = `oca:v2:sq:${sq}`;
  if (ocaTileMatCache.has(cacheKey)) return ocaTileMatCache.get(cacheKey);

  const isGarden = sq === 63;
  const W = isGarden ? 768 : 320;
  const H = isGarden ? 384 : 320;
  const pad = isGarden ? 14 : 9;
  const innerW = W - pad * 2;
  const innerH = H - pad * 2;
  const radius = isGarden ? 22 : 16;
  const { canvas, ctx } = makeCanvas(W, H);

  const paint = (img) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1c1208';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    drawRoundedRect(ctx, pad, pad, innerW, innerH, radius);
    ctx.clip();

    if (img) {
      drawCoverImage(ctx, img, pad, pad, innerW, innerH);
    } else {
      ctx.fillStyle = info.bg;
      ctx.fillRect(pad, pad, innerW, innerH);
    }

    if (isGarden) {
      const scrim = ctx.createLinearGradient(0, H - 120, 0, H - pad);
      scrim.addColorStop(0, 'rgba(10, 22, 12, 0)');
      scrim.addColorStop(0.45, 'rgba(10, 22, 12, 0.72)');
      scrim.addColorStop(1, 'rgba(10, 22, 12, 0.94)');
      ctx.fillStyle = scrim;
      ctx.fillRect(pad, H - 120, innerW, 120);

      ctx.fillStyle = '#fef08a';
      ctx.font = '900 48px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.95)';
      ctx.shadowBlur = 12;
      ctx.fillText('63 · 🏆 EL JARDÍN DE LA OCA', W / 2, H - 54);
      ctx.shadowBlur = 0;
    } else {
      // Bottom label scrim ONLY on special squares so regular paintings shine edge-to-edge
      if (isSpecial) {
        const scrim = ctx.createLinearGradient(0, H - 96, 0, H - pad);
        scrim.addColorStop(0, 'rgba(8, 12, 22, 0)');
        scrim.addColorStop(0.45, 'rgba(8, 12, 22, 0.78)');
        scrim.addColorStop(1, 'rgba(8, 12, 22, 0.95)');
        ctx.fillStyle = scrim;
        ctx.fillRect(pad, H - 96, innerW, 96);

        ctx.fillStyle = isGoose ? '#fef08a' : '#f8fafc';
        ctx.font = '800 30px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.95)';
        ctx.shadowBlur = 8;
        ctx.fillText(info.short.toUpperCase(), W / 2, H - 36, innerW - 22);
        ctx.shadowBlur = 0;
      }

      // BIG, HIGH-CONTRAST Square Number Badge in Top-Left!
      const numStr = String(sq);
      const pillW = numStr.length > 1 ? 82 : 66;
      const pillH = 56;
      drawRoundedRect(ctx, pad + 8, pad + 8, pillW, pillH, 16);
      ctx.fillStyle = isGoose
        ? 'rgba(180, 110, 6, 0.95)'
        : special?.type === 'death'
          ? 'rgba(185, 28, 28, 0.96)'
          : special
            ? 'rgba(3, 105, 161, 0.95)'
            : 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = isGoose ? '#fef08a' : info.accent;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 36px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, pad + 8 + pillW / 2, pad + 8 + pillH / 2 + 2);

      // Special Square Icon Medallion in Top-Right
      if (isSpecial) {
        const bx = W - pad - 38;
        const by = pad + 38;
        ctx.beginPath();
        ctx.arc(bx, by, 30, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
        ctx.fill();
        ctx.strokeStyle = info.accent;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.font = '34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(info.emoji, bx, by + 2);
      }

      // Subtle directional flow arrow on spiral corners
      const arrow = OCA_TURN_ARROWS[sq];
      if (arrow) {
        const ax = W - pad - 28;
        const ay = H - pad - (isSpecial ? 84 : 28);
        ctx.beginPath();
        ctx.arc(ax, ay, 20, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.font = '900 26px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arrow, ax, ay + 1);
      }
    }

    ctx.restore();

    // Crisp colored outer frame
    drawRoundedRect(ctx, pad, pad, innerW, innerH, radius);
    ctx.strokeStyle = isGarden ? '#facc15' : info.accent;
    ctx.lineWidth = isGarden ? 12 : isSpecial ? 9 : 6;
    ctx.stroke();
  };

  paint(null);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.34,
    metalness: isGoose || isGarden ? 0.14 : 0.06
  });

  const artUrl = getGameArtUrl('oca', info.artId);
  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      paint(img);
      tex.needsUpdate = true;
    });
  }

  ocaTileMatCache.set(cacheKey, mat);
  return mat;
}

// === AUTHENTIC 68-SQUARE SPANISH CROSS PARCHÍS BOARD HELPERS ===
const parchisTexCache = new Map();
const PARCHIS_LANE = 2.6;
const PARCHIS_HALF_META = 3.9;
const PARCHIS_STEP = 1.66;

const PARCHIS_PALETTE = {
  yellow: { hex: '#eab308', dark: '#a16207', light: '#fef9c3', name: 'AMARILLO', startSq: 5, entrySq: 68 },
  blue: { hex: '#0284c7', dark: '#075985', light: '#e0f2fe', name: 'AZUL', startSq: 22, entrySq: 17 },
  red: { hex: '#dc2626', dark: '#991b1b', light: '#fee2e2', name: 'ROJO', startSq: 39, entrySq: 34 },
  green: { hex: '#16a34a', dark: '#166534', light: '#dcfce7', name: 'VERDE', startSq: 56, entrySq: 51 }
};

const PARCHIS_START_BY_SQ = { 5: 'yellow', 22: 'blue', 39: 'red', 56: 'green' };
const PARCHIS_ENTRY_BY_SQ = { 68: 'yellow', 17: 'blue', 34: 'red', 51: 'green' };

const PARCHIS_HOME_CENTERS = {
  yellow: { x: 10.7, z: 10.7 },
  blue: { x: 10.7, z: -10.7 },
  red: { x: -10.7, z: -10.7 },
  green: { x: -10.7, z: 10.7 }
};

function parchisArmCoord(k) {
  return PARCHIS_HALF_META + (k + 0.5) * PARCHIS_STEP;
}

export function getParchisCircuitSlot(sq) {
  const L = PARCHIS_LANE;
  if (sq >= 1 && sq <= 8) return { x: L, z: parchisArmCoord(8 - sq), w: 2.48, d: 1.54, axis: 'x' };
  if (sq >= 9 && sq <= 16) return { x: parchisArmCoord(sq - 9), z: L, w: 1.54, d: 2.48, axis: 'z' };
  if (sq === 17) return { x: parchisArmCoord(7), z: 0, w: 1.54, d: 2.48, axis: 'z' };
  if (sq >= 18 && sq <= 25) return { x: parchisArmCoord(25 - sq), z: -L, w: 1.54, d: 2.48, axis: 'z' };
  if (sq >= 26 && sq <= 33) return { x: L, z: -parchisArmCoord(sq - 26), w: 2.48, d: 1.54, axis: 'x' };
  if (sq === 34) return { x: 0, z: -parchisArmCoord(7), w: 2.48, d: 1.54, axis: 'x' };
  if (sq >= 35 && sq <= 42) return { x: -L, z: -parchisArmCoord(42 - sq), w: 2.48, d: 1.54, axis: 'x' };
  if (sq >= 43 && sq <= 50) return { x: -parchisArmCoord(sq - 43), z: -L, w: 1.54, d: 2.48, axis: 'z' };
  if (sq === 51) return { x: -parchisArmCoord(7), z: 0, w: 1.54, d: 2.48, axis: 'z' };
  if (sq >= 52 && sq <= 59) return { x: -parchisArmCoord(59 - sq), z: L, w: 1.54, d: 2.48, axis: 'z' };
  if (sq >= 60 && sq <= 67) return { x: -L, z: parchisArmCoord(sq - 60), w: 2.48, d: 1.54, axis: 'x' };
  return { x: 0, z: parchisArmCoord(7), w: 2.48, d: 1.54, axis: 'x' }; // sq === 68
}

export function getParchisCorridorSlot(colorId, step1to7) {
  const k = 7 - step1to7; // step 1 -> k=6 (outer), step 7 -> k=0 (next to META)
  const dist = parchisArmCoord(k);
  if (colorId === 'yellow') return { x: 0, z: dist, w: 2.48, d: 1.54, axis: 'x' };
  if (colorId === 'blue') return { x: dist, z: 0, w: 1.54, d: 2.48, axis: 'z' };
  if (colorId === 'red') return { x: 0, z: -dist, w: 2.48, d: 1.54, axis: 'x' };
  return { x: -dist, z: 0, w: 1.54, d: 2.48, axis: 'z' }; // green
}

function resolveParchisColorId(p, fallbackIdx = 0) {
  if (p?.colorId && PARCHIS_PALETTE[p.colorId]) return p.colorId;
  if (p?.startSq && PARCHIS_START_BY_SQ[p.startSq]) return PARCHIS_START_BY_SQ[p.startSq];
  return PARCHIS_COLORS[fallbackIdx % 4]?.id || 'yellow';
}

function makeParchisSquareMat(sq, w, d) {
  const key = `psq:${sq}`;
  if (parchisTexCache.has(key)) return parchisTexCache.get(key);

  const isWide = w >= d;
  const cw = isWide ? 192 : 128;
  const ch = isWide ? 128 : 192;
  const { canvas, ctx } = makeCanvas(cw, ch);

  const startColorId = PARCHIS_START_BY_SQ[sq];
  const entryColorId = PARCHIS_ENTRY_BY_SQ[sq];
  const isSafe = PARCHIS_SAFE_SQUARES.has(sq);

  let bg = '#f8fafc';
  let border = '#475569';
  let textColor = '#0f172a';

  if (startColorId) {
    bg = PARCHIS_PALETTE[startColorId].hex;
    border = '#ffffff';
    textColor = startColorId === 'yellow' ? '#1e293b' : '#ffffff';
  } else if (isSafe) {
    bg = '#fef3c7';
    border = '#d97706';
    textColor = '#78350f';
  }

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);
  ctx.strokeStyle = border;
  ctx.lineWidth = startColorId || isSafe ? 8 : 5;
  ctx.strokeRect(4, 4, cw - 8, ch - 8);

  // Subtle colored arrow hint on corridor entry squares (17, 34, 51, 68)
  if (entryColorId) {
    ctx.fillStyle = PARCHIS_PALETTE[entryColorId].hex;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(10, 10, cw - 20, ch - 20);
    ctx.globalAlpha = 1;
  }

  // Crisp circle badge for safe/start squares
  if (isSafe) {
    ctx.fillStyle = startColorId ? 'rgba(255,255,255,0.22)' : 'rgba(217,119,6,0.16)';
    ctx.beginPath();
    ctx.arc(cw / 2, ch / 2, Math.min(cw, ch) * 0.37, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big crisp number!
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${isSafe ? 46 : 44}px "Space Grotesk", sans-serif`;
  ctx.fillText(String(sq), cw / 2, ch / 2 + (startColorId ? -10 : isSafe ? -8 : 2));

  if (startColorId) {
    ctx.font = '800 18px Inter, sans-serif';
    ctx.fillText('★ SALIDA', cw / 2, ch / 2 + 28);
  } else if (entryColorId) {
    const arrow = entryColorId === 'yellow' ? '▲' : entryColorId === 'blue' ? '◀' : entryColorId === 'red' ? '▼' : '▶';
    ctx.fillStyle = PARCHIS_PALETTE[entryColorId].dark;
    ctx.font = '900 22px sans-serif';
    ctx.fillText(`★ ${arrow}`, cw / 2, ch / 2 + 28);
  } else if (isSafe) {
    ctx.fillStyle = '#b45309';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('★', cw / 2, ch / 2 + 28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.05 });
  parchisTexCache.set(key, mat);
  return mat;
}

function makeParchisCorridorMat(colorId, step1to7, w, d) {
  const key = `pcor:${colorId}:${step1to7}`;
  if (parchisTexCache.has(key)) return parchisTexCache.get(key);

  const pal = PARCHIS_PALETTE[colorId];
  const isWide = w >= d;
  const cw = isWide ? 192 : 128;
  const ch = isWide ? 128 : 192;
  const { canvas, ctx } = makeCanvas(cw, ch);

  ctx.fillStyle = pal.hex;
  ctx.fillRect(0, 0, cw, ch);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, cw - 8, ch - 8);

  const arrow = colorId === 'yellow' ? '▲' : colorId === 'blue' ? '◀' : colorId === 'red' ? '▼' : '▶';
  ctx.fillStyle = colorId === 'yellow' ? 'rgba(30,41,59,0.92)' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Space Grotesk", sans-serif';
  ctx.fillText(String(step1to7), cw / 2, ch / 2 - 8);
  ctx.font = '900 20px sans-serif';
  ctx.fillText(arrow, cw / 2, ch / 2 + 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44, metalness: 0.08 });
  parchisTexCache.set(key, mat);
  return mat;
}

function makeParchisMetaMat() {
  const key = 'pmeta:classic';
  if (parchisTexCache.has(key)) return parchisTexCache.get(key);
  const { canvas, ctx } = makeCanvas(384, 384);
  const M = 384;
  const C = M / 2;

  // 4 authentic Spanish Parchís goal triangles!
  const drawTri = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  };
  drawTri([[0, M], [M, M], [C, C]], PARCHIS_PALETTE.yellow.hex); // Bottom = Yellow
  drawTri([[M, 0], [M, M], [C, C]], PARCHIS_PALETTE.blue.hex);   // Right = Blue
  drawTri([[0, 0], [M, 0], [C, C]], PARCHIS_PALETTE.red.hex);    // Top = Red
  drawTri([[0, 0], [0, M], [C, C]], PARCHIS_PALETTE.green.hex);  // Left = Green

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, M - 10, M - 10);

  // Central golden META medallion
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(C, C, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Space Grotesk", sans-serif';
  ctx.fillText('META', C, C - 8);
  ctx.font = '700 22px sans-serif';
  ctx.fillText('🏆', C, C + 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.16 });
  parchisTexCache.set(key, mat);
  return mat;
}

function makeParchisHomeMat(colorId, playerName, homeCount, goalCount, isActive) {
  const labelName = (playerName || PARCHIS_PALETTE[colorId].name).slice(0, 14);
  const key = `phome:${colorId}:${labelName}:${homeCount}:${goalCount}:${isActive ? 1 : 0}`;
  if (parchisTexCache.has(key)) return parchisTexCache.get(key);

  const pal = PARCHIS_PALETTE[colorId];
  const { canvas, ctx } = makeCanvas(384, 384);

  // Colored outer frame
  ctx.fillStyle = pal.hex;
  ctx.fillRect(0, 0, 384, 384);
  ctx.strokeStyle = isActive ? '#ffffff' : pal.dark;
  ctx.lineWidth = isActive ? 16 : 10;
  ctx.strokeRect(8, 8, 368, 368);

  // Dark crisp title pill along the top
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  drawRoundedRect(ctx, 22, 18, 340, 56, 14);
  ctx.fill();
  ctx.strokeStyle = isActive ? '#fde047' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 23px "Space Grotesk", sans-serif';
  ctx.fillText(`${labelName.toUpperCase()}`, 192, 37);
  ctx.fillStyle = '#fde047';
  ctx.font = '700 17px Inter, sans-serif';
  ctx.fillText(`CASA: ${homeCount}/4 · META: ${goalCount}/4`, 192, 61);

  // High-contrast warm ivory courtyard circle so colored reserve pawns POP unmistakably!
  const cy = 224;
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.arc(192, cy, 134, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.dark;
  ctx.lineWidth = 8;
  ctx.stroke();

  // 4 recessed numbered parking rings matching the exact 3D pawn reserve offsets (±2.15 around cy)
  const ringOffset = 66;
  const slots = [
    [192 - ringOffset, cy - ringOffset, '1'],
    [192 + ringOffset, cy - ringOffset, '2'],
    [192 - ringOffset, cy + ringOffset, '3'],
    [192 + ringOffset, cy + ringOffset, '4']
  ];
  for (const [rx, ry, num] of slots) {
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.arc(rx, ry, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = pal.dark;
    ctx.font = '800 28px "Space Grotesk", sans-serif';
    ctx.fillText(num, rx, ry + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.06 });
  parchisTexCache.set(key, mat);
  return mat;
}

function makeParchisPawnCapMat(num, hex) {
  const key = `pcap:${num}:${hex}`;
  if (parchisTexCache.has(key)) return parchisTexCache.get(key);
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hex;
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px "Space Grotesk", sans-serif';
  ctx.fillText(String(num), 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.05 });
  parchisTexCache.set(key, mat);
  return mat;
}

const dominoMatCache = new Map();

function makeDominoMat(a, b, endHighlight = 'none') {
  const key = `${a}_${b}_${endHighlight}`;
  if (dominoMatCache.has(key)) return dominoMatCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Warm tactile ivory tile face
  ctx.fillStyle = '#fdfbf7';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle highlight on the open playable end half (left = teal, right = gold)
  if (endHighlight === 'left' || endHighlight === 'both') {
    ctx.fillStyle = 'rgba(20, 184, 166, 0.16)';
    ctx.fillRect(6, 6, 120, 116);
  }
  if (endHighlight === 'right' || endHighlight === 'both') {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
    ctx.fillRect(130, 6, 120, 116);
  }

  // Outer bezel + center divider + classic brass domino pin
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 7;
  ctx.strokeRect(3.5, 3.5, 249, 121);

  if (endHighlight === 'left' || endHighlight === 'both') {
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 120, 118);
  }
  if (endHighlight === 'right' || endHighlight === 'both') {
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 6;
    ctx.strokeRect(131, 5, 120, 118);
  }

  ctx.strokeStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(128, 116);
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(128, 64, 5.5, 0, Math.PI * 2);
  ctx.fill();

  const pipLayouts = {
    0: [],
    1: [[0.5, 0.5]],
    2: [[0.25, 0.25], [0.75, 0.75]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]]
  };
  ctx.fillStyle = '#020617';
  const drawHalf = (val, ox) => {
    for (const [px, py] of pipLayouts[val] || []) {
      ctx.beginPath();
      ctx.arc(ox + px * 112 + 8, py * 112 + 8, 11.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawHalf(a, 0);
  drawHalf(b, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.04 });
  dominoMatCache.set(key, mat);
  return mat;
}

/**
 * Pure half-tile grid layout for a continuous, pip-to-pip connected snaking domino chain.
 * Every tile i occupies two adjacent cells (cellA -> cellB) where cellB[i] is always
 * orthogonally adjacent (Manhattan distance 1) to cellA[i+1], with exact Y-rotation so
 * tile[i].b physically touches tile[i+1].a on ALL rows (including reversed 2nd/4th rows
 * and vertical 90° corner turns) for all 28 double-six dominoes.
 */
export function computeDominoSnakeLayout(count) {
  const slots = [];
  for (let idx = 0; idx < count; idx++) {
    const cycle = Math.floor(idx / 7);
    const step = idx % 7;
    const r = cycle * 2;
    let a, b;
    if (cycle % 2 === 0) {
      // Going RIGHT along row r, then turning DOWN at col 12
      if (step < 6) {
        a = { c: step * 2, r };
        b = { c: step * 2 + 1, r };
      } else {
        a = { c: 12, r };
        b = { c: 12, r: r + 1 };
      }
    } else {
      // Going LEFT along row r, then turning DOWN at col 0
      if (step < 6) {
        a = { c: 12 - step * 2, r };
        b = { c: 11 - step * 2, r };
      } else {
        a = { c: 0, r };
        b = { c: 0, r: r + 1 };
      }
    }
    const dx = b.c - a.c;
    const dz = b.r - a.r;
    // Half 'a' is on local -X and half 'b' is on local +X;
    // Three.js Y-rotation sends (+1, 0) -> (cos(ry), -sin(ry)), so ry = atan2(-dz, dx).
    const rotY = Math.atan2(-dz, dx);
    slots.push({ a, b, dx, dz, rotY });
  }
  return slots;
}

export function buildMoreGames3D(sceneHost, g, makeLabelMaterial) {
  const { dynamicGroup, spinners, floaters, pickMeshes } = sceneHost;
  const players = g.players || [];

  switch (g.gameType) {
    case 'explodingkittens': {
      // Giant Glowing Ticking Cat Bomb + Illustrated Draw Deck & Top Discard Card!
      const bomb = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 24, 20),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 })
      );
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 1.5, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 0.9 })
      );
      fuse.position.y = 2.9;
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.6, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      spark.position.y = 3.85;
      bomb.add(sphere, fuse, spark);
      bomb.position.set(0, 2.8, -4.2);
      dynamicGroup.add(bomb);
      spinners.push(bomb);

      // Illustrated Draw Deck Stack
      const deckMat = createArtTileMaterial({
        cacheKey: `ek:deck:${g.deckCount ?? 20}`,
        artUrl: getGameArtUrl('ek', 'explode'),
        width: 300,
        height: 390,
        title: 'MAZO',
        subtitle: `🃏 ${g.deckCount ?? 20} cartas`,
        emoji: '💣',
        borderColor: '#ef4444',
        bgColor: '#450a0a'
      });
      const deckMesh = createFlatArtMesh(3.6, 1.1, 4.7, deckMat, 0x7f1d1d);
      deckMesh.position.set(-3.0, 0.9, 2.4);
      deckMesh.castShadow = true;
      dynamicGroup.add(deckMesh);

      // Illustrated Top Discard Card
      const topCard = g.topDiscard || { id: 'defuse', name: 'Desactivar', emoji: '🔧', color: '#22c55e' };
      const discMat = createArtTileMaterial({
        cacheKey: `ek:disc:${topCard.id || 'defuse'}`,
        artUrl: getGameArtUrl('ek', topCard.id || 'defuse'),
        width: 300,
        height: 390,
        title: topCard.name || 'Descarte',
        emoji: topCard.emoji || '🐱',
        borderColor: topCard.color || '#22c55e',
        bgColor: '#1c1917'
      });
      const discMesh = createFlatArtMesh(3.6, 0.35, 4.7, discMat, 0x292524);
      discMesh.position.set(3.0, 0.56, 2.4);
      discMesh.rotation.y = 0.12;
      discMesh.castShadow = true;
      dynamicGroup.add(discMesh);

      players.forEach((p, i) => {
        const a = (i / Math.max(1, players.length)) * Math.PI * 2;
        const catId = EK_SEAT_CATS[i % EK_SEAT_CATS.length];
        const seatMat = createArtTileMaterial({
          cacheKey: `ek:seat:${catId}:${p.alive ? 1 : 0}`,
          artUrl: getGameArtUrl('ek', catId),
          width: 240,
          height: 300,
          title: p.name || `Gato ${i + 1}`,
          subtitle: p.alive ? '😼 Vivo' : '💥 Boom',
          emoji: '🐱',
          borderColor: p.alive ? p.color || '#f97316' : '#475569',
          bgColor: '#1c1917',
          tintOverlay: p.alive ? null : 'rgba(15, 23, 42, 0.68)'
        });
        const standee = createStandeeArtMesh(2.9, 3.6, 0.18, seatMat, 0x292524);
        standee.position.set(Math.sin(a) * 14.0, p.alive ? 2.15 : 0.45, Math.cos(a) * 14.0);
        standee.lookAt(0, standee.position.y, 0);
        if (!p.alive) standee.rotation.x = Math.PI / 2;
        standee.castShadow = true;
        dynamicGroup.add(standee);
      });
      break;
    }

    case 'dixit': {
      // Surreal Floating Illustrated Dixit Art Frames + Rabbit Score Track!
      const cards = g.tableCards?.length ? g.tableCards : [
        { id: 'd01', title: 'Reloj de Lunas', emoji: '🌙✨', bg: '#312e81', accent: '#c084fc' },
        { id: 'd02', title: 'Barco de Nubes', emoji: '⛵☁️', bg: '#0c4a6e', accent: '#38bdf8' },
        { id: 'd07', title: 'Mariposa de Fuego', emoji: '🦋🔥', bg: '#7c2d12', accent: '#fb923c' },
        { id: 'd16', title: 'Bosque Encantado', emoji: '🗝️🌳', bg: '#14532d', accent: '#facc15' }
      ];
      const spacing = cards.length > 5 ? 4.3 : 5.1;
      cards.forEach((c, idx) => {
        const x = (idx - (cards.length - 1) / 2) * spacing;
        const artUrl = c.id ? getGameArtUrl('dixit', c.id) : null;
        const mat = createArtTileMaterial({
          cacheKey: `dixit:frame:${c.id || c.title}`,
          artUrl,
          width: 340,
          height: 440,
          title: c.title || '',
          emoji: c.emoji || '🎨',
          borderColor: c.accent || '#c084fc',
          bgColor: c.bg || '#1e1b4b'
        });
        const frame = createFlatArtMesh(4.2, 0.24, 5.5, mat, 0x312e81);
        frame.position.set(x, 2.0, 0);
        frame.rotation.x = -0.45;
        frame.castShadow = true;
        dynamicGroup.add(frame);
        floaters.push({ mesh: frame, baseY: 2.0, phase: idx * 0.9 });
      });
      players.forEach((p, i) => {
        const prog = Math.min(1, (p.score || 0) / (g.targetScore || 25));
        const a = prog * Math.PI * 1.85 - Math.PI * 0.9;
        const bunny = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 2.2, 12),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.3 })
        );
        bunny.position.set(Math.sin(a) * 14.8, 1.3, Math.cos(a) * 14.8);
        dynamicGroup.add(bunny);
      });
      break;
    }

    case 'mus': {
      // Classic Spanish Green Tapete + Golden Amarracos Bowl + 4 Illustrated Card Fans!
      const bowl = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.45, 12, 28),
        new THREE.MeshStandardMaterial({ color: 0xca8a04, metalness: 0.7, roughness: 0.3 })
      );
      bowl.rotation.x = Math.PI / 2;
      bowl.position.set(0, 0.7, 0);
      dynamicGroup.add(bowl);

      // Piedras inside bowl
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const bean = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 10, 10),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xfef3c7 : 0xfacc15, roughness: 0.4 })
        );
        bean.position.set(Math.cos(a) * 1.1, 0.65, Math.sin(a) * 1.1);
        dynamicGroup.add(bean);
      }
      // 4 Seat card fans (2v2 cross) with ornate Mus artwork backs!
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        const borderHex = s % 2 === 0 ? '#ef4444' : '#38bdf8';
        const cardMat = createArtTileMaterial({
          cacheKey: `mus:cardBack:${s % 2}`,
          artUrl: getGameArtUrl('covers', 'mus'),
          width: 224,
          height: 320,
          borderColor: borderHex,
          bgColor: '#14532d',
          fullBleed: true
        });
        for (let ci = 0; ci < 4; ci++) {
          const sub = a + (ci - 1.5) * 0.14;
          const card = createFlatArtMesh(1.85, 0.14, 2.65, cardMat, s % 2 === 0 ? 0x7f1d1d : 0x0c4a6e);
          card.position.set(Math.sin(sub) * 11.5, 0.6, Math.cos(sub) * 11.5);
          card.rotation.y = sub;
          dynamicGroup.add(card);
        }
      }
      break;
    }

    case 'parchis': {
      // Authentic 68-Square Spanish Cross Parchís Board + 4 High-Contrast Casas (Reserva) + Colored Corridors + Numbered 3D Pawns!
      const tileSideMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45 });
      const darkRimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });

      // Map active players by their true colorId (handles 2, 3, or 4 players accurately!)
      const playerByColor = {};
      players.forEach((p, idx) => {
        const cid = resolveParchisColorId(p, idx);
        playerByColor[cid] = p;
      });

      // 1. Four Corner Casas (Reserva) with live counts & bright ivory numbered parking rings!
      for (const c of PARCHIS_COLORS) {
        const homePos = PARCHIS_HOME_CENTERS[c.id];
        const pl = playerByColor[c.id];
        const homeCount = pl ? (pl.pawns || []).filter((pr) => pr === -1).length : 0;
        const goalCount = pl ? (pl.pawns || []).filter((pr) => pr === 71).length : 0;
        const isTurnPl = Boolean(pl && g.phase !== 'finished' && pl.seatIndex === g.turnIndex);
        const topMat = makeParchisHomeMat(c.id, pl?.name || c.name, homeCount, goalCount, isTurnPl);
        const homeBox = new THREE.Mesh(
          new THREE.BoxGeometry(12.2, 0.38, 12.2),
          [darkRimMat, darkRimMat, topMat, darkRimMat, darkRimMat, darkRimMat]
        );
        homeBox.position.set(homePos.x, 0.46, homePos.z);
        homeBox.receiveShadow = true;
        dynamicGroup.add(homeBox);
      }

      // 2. Center 4-Triangle Classic META!
      const metaMat = makeParchisMetaMat();
      const metaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 0.44, 7.6),
        [darkRimMat, darkRimMat, metaMat, darkRimMat, darkRimMat, darkRimMat]
      );
      metaMesh.position.set(0, 0.49, 0);
      metaMesh.receiveShadow = true;
      dynamicGroup.add(metaMesh);

      // 3. All 68 Numbered Outer Circuit Squares (Salidas in vivid color, Seguros in warm gold ★)!
      for (let sq = 1; sq <= 68; sq++) {
        const slot = getParchisCircuitSlot(sq);
        const topMat = makeParchisSquareMat(sq, slot.w, slot.d);
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(slot.w, 0.30, slot.d),
          [tileSideMat, tileSideMat, topMat, tileSideMat, tileSideMat, tileSideMat]
        );
        mesh.position.set(slot.x, 0.43, slot.z);
        mesh.receiveShadow = true;
        dynamicGroup.add(mesh);
      }

      // 4. All 4 × 7 Colored Home Corridors (Pasillos 1..7 leading into META)!
      for (const c of PARCHIS_COLORS) {
        const sideCol = new THREE.MeshStandardMaterial({ color: PARCHIS_PALETTE[c.id].dark, roughness: 0.45 });
        for (let step = 1; step <= 7; step++) {
          const slot = getParchisCorridorSlot(c.id, step);
          const topMat = makeParchisCorridorMat(c.id, step, slot.w, slot.d);
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(slot.w, 0.32, slot.d),
            [sideCol, sideCol, topMat, sideCol, sideCol, sideCol]
          );
          mesh.position.set(slot.x, 0.44, slot.z);
          mesh.receiveShadow = true;
          dynamicGroup.add(mesh);
        }
      }

      // 5. Group pawns by exact board cell so co-occupying pawns sit cleanly side-by-side (zero overlap!)
      const activePlayer = players[g.turnIndex];
      const legalPawnSet = new Set(g.phase === 'move' ? (g.legalMoves || []).map((m) => m.pawnIdx) : []);
      const cellGroups = new Map();
      const pawnEntries = [];

      players.forEach((p, idx) => {
        const cid = resolveParchisColorId(p, idx);
        const startSq = p.startSq || PARCHIS_PALETTE[cid].startSq;
        (p.pawns || []).forEach((prog, pi) => {
          let cellKey = null;
          let slotInfo = null;
          if (prog >= 0 && prog <= 63) {
            const sq = ((startSq - 1 + prog) % 68) + 1;
            cellKey = `sq:${sq}`;
            slotInfo = getParchisCircuitSlot(sq);
          } else if (prog >= 64 && prog < 71) {
            const step = prog - 63;
            cellKey = `cor:${cid}:${step}`;
            slotInfo = getParchisCorridorSlot(cid, step);
          } else if (prog === 71) {
            cellKey = `meta:${cid}`;
          }
          const entry = { p, idx, cid, prog, pi, cellKey, slotInfo };
          pawnEntries.push(entry);
          if (cellKey) {
            if (!cellGroups.has(cellKey)) cellGroups.set(cellKey, []);
            cellGroups.get(cellKey).push(entry);
          }
        });
      });

      // Highlight Barriers (Puentes: 2 pawns on the same circuit square!)
      for (const [cellKey, group] of cellGroups.entries()) {
        if (cellKey.startsWith('sq:') && group.length >= 2 && group[0].slotInfo) {
          const s = group[0].slotInfo;
          const bRing = new THREE.Mesh(
            new THREE.BoxGeometry(s.w + 0.14, 0.08, s.d + 0.14),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 })
          );
          bRing.position.set(s.x, 0.61, s.z);
          dynamicGroup.add(bRing);
        }
      }

      // Shared geometries for crisp sculpted Parchís pawns
      const pawnBaseGeo = new THREE.CylinderGeometry(0.56, 0.66, 0.24, 18);
      const pawnBodyGeo = new THREE.CylinderGeometry(0.32, 0.56, 1.28, 16);
      const pawnHeadGeo = new THREE.SphereGeometry(0.38, 16, 12);
      const pawnCapGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.06, 16);
      const haloGeo = new THREE.RingGeometry(0.68, 0.94, 24);
      const hitGeo = new THREE.CylinderGeometry(0.85, 0.85, 2.2, 12);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const baseRimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 });

      for (const entry of pawnEntries) {
        const { p, cid, prog, pi, cellKey, slotInfo } = entry;
        const pal = PARCHIS_PALETTE[cid];
        const hexColor = p.color || pal.hex;

        let x = 0;
        let z = 0;

        if (prog === -1) {
          // Exact parking slot inside the bright ivory courtyard of this player's Casa!
          const hc = PARCHIS_HOME_CENTERS[cid];
          const off = 2.1;
          const cyOff = 1.02; // matches courtyard cy = 224/384 on the 12.2-unit Casa!
          x = hc.x + (pi % 2 === 0 ? -off : off);
          z = hc.z + cyOff + (pi < 2 ? -off : off);
        } else if (prog === 71) {
          // Inside this player's own colored META triangle!
          const group = cellGroups.get(cellKey) || [entry];
          const gi = group.indexOf(entry);
          const spread = (gi - (group.length - 1) / 2) * 1.15;
          if (cid === 'yellow') { x = spread; z = 2.65; }
          else if (cid === 'blue') { x = 2.65; z = spread; }
          else if (cid === 'red') { x = spread; z = -2.65; }
          else { x = -2.65; z = spread; }
        } else if (slotInfo) {
          const group = cellGroups.get(cellKey) || [entry];
          const gi = group.indexOf(entry);
          const shift = group.length > 1 ? (gi - (group.length - 1) / 2) * 1.08 : 0;
          x = slotInfo.x + (slotInfo.axis === 'x' ? shift : 0);
          z = slotInfo.z + (slotInfo.axis === 'z' ? shift : 0);
        }

        const isMovable = Boolean(activePlayer && p.seatIndex === activePlayer.seatIndex && legalPawnSet.has(pi));

        const pawnGroup = new THREE.Group();
        pawnGroup.position.set(x, 0.58, z);

        const bodyMat = new THREE.MeshStandardMaterial({
          color: hexColor,
          emissive: hexColor,
          emissiveIntensity: isMovable ? 0.35 : 0.14,
          roughness: 0.25,
          metalness: 0.18
        });

        const base = new THREE.Mesh(pawnBaseGeo, baseRimMat);
        base.position.y = 0.12;
        base.castShadow = true;

        const body = new THREE.Mesh(pawnBodyGeo, bodyMat);
        body.position.y = 0.86;
        body.castShadow = true;

        const head = new THREE.Mesh(pawnHeadGeo, bodyMat);
        head.position.y = 1.62;
        head.castShadow = true;

        const capMat = makeParchisPawnCapMat(pi + 1, hexColor);
        const cap = new THREE.Mesh(pawnCapGeo, [baseRimMat, capMat, baseRimMat]);
        cap.position.y = 1.98;
        cap.rotation.y = Math.PI;

        pawnGroup.add(base, body, head, cap);

        if (isMovable) {
          const halo = new THREE.Mesh(
            haloGeo,
            new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = 0.08;
          pawnGroup.add(halo);
          floaters.push({ mesh: pawnGroup, baseY: 0.72, phase: pi * 1.1 });

          // Direct 3D click-to-move hitbox!
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.position.set(x, 1.5, z);
          hitMesh.userData = { action: 'parchis_move', pawnIdx: pi };
          dynamicGroup.add(hitMesh);
          pickMeshes.push(hitMesh);
        }

        dynamicGroup.add(pawnGroup);
      }
      break;
    }

    case 'domino': {
      // Live Connected Pip-to-Pip 3D Ivory Domino Snake (all 28 tiles, true corners & proper 180° flip on even/odd rows!)
      const chain = g.chain?.length ? g.chain : [{ a: 6, b: 6 }, { a: 6, b: 3 }, { a: 3, b: 5 }, { a: 5, b: 2 }];
      const CELL = 1.65;
      const TILE_W = CELL * 2 - 0.12; // 3.18
      const TILE_D = CELL - 0.12;     // 1.53
      const TILE_H = 0.44;
      const sideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
      const tileGeo = new THREE.BoxGeometry(TILE_W, TILE_H, TILE_D);

      const layout = computeDominoSnakeLayout(chain.length);
      let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
      for (const s of layout) {
        minC = Math.min(minC, s.a.c, s.b.c);
        maxC = Math.max(maxC, s.a.c, s.b.c);
        minR = Math.min(minR, s.a.r, s.b.r);
        maxR = Math.max(maxR, s.a.r, s.b.r);
      }
      const centerC = (minC + maxC) / 2;
      const centerR = (minR + maxR) / 2;
      const toWorld = (col, row) => ({
        x: (col - centerC) * CELL,
        z: (row - centerR) * CELL
      });

      chain.forEach((t, idx) => {
        const s = layout[idx];
        const isFirst = idx === 0;
        const isLast = idx === chain.length - 1;
        const endHl = isFirst && isLast ? 'both' : isFirst ? 'left' : isLast ? 'right' : 'none';
        const topMat = makeDominoMat(t.a, t.b, endHl);
        const mesh = new THREE.Mesh(tileGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        const pos = toWorld((s.a.c + s.b.c) / 2, (s.a.r + s.b.r) / 2);
        mesh.position.set(pos.x, 0.36 + TILE_H / 2, pos.z);
        mesh.rotation.y = s.rotY;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        dynamicGroup.add(mesh);
      });

      // Clear glowing 3D end-markers so Left (IZQ) and Right (DER) playable ends are unmistakable!
      if (g.chain?.length > 0 && layout.length > 0) {
        const first = layout[0];
        const last = layout[layout.length - 1];
        const leftVal = chain[0].a;
        const rightVal = chain[chain.length - 1].b;

        const leftPos = toWorld(first.a.c - first.dx * 1.65, first.a.r - first.dz * 1.65);
        const leftMat = makeLabelMaterial(`⬅️ IZQ · ${leftVal}`, 'EXTREMO IZQ', '#0f292e', '#14b8a6');
        const leftBadge = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 1.55), leftMat);
        leftBadge.position.set(leftPos.x, 0.56, leftPos.z);
        dynamicGroup.add(leftBadge);

        const rightPos = toWorld(last.b.c + last.dx * 1.65, last.b.r + last.dz * 1.65);
        const rightMat = makeLabelMaterial(`DER · ${rightVal} ➡️`, 'EXTREMO DER', '#29200b', '#eab308');
        const rightBadge = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 1.55), rightMat);
        rightBadge.position.set(rightPos.x, 0.56, rightPos.z);
        dynamicGroup.add(rightBadge);
      }
      break;
    }

    case 'oca': {
      // Classic Tight 10x8 Spanish Juego de la Oca Board!
      // All 62 path squares are large, upright, edge-to-edge illustrated tiles surrounding a giant 6x3 Jardín de la Oca (63).
      const cellCenter = (row, col) => ({
        x: (col - 4.5) * OCA_STEP,
        z: (row - 3.5) * OCA_STEP
      });
      const posOf = (sq) => {
        if (sq >= 63) return { x: 0, z: -0.5 * OCA_STEP };
        const [r, c] = OCA_SPIRAL_CELLS[Math.max(0, sq - 1)];
        return cellCenter(r, c);
      };

      // 1..62 Tight Upright Illustrated Path Squares
      for (let sq = 1; sq <= 62; sq++) {
        const { x, z } = posOf(sq);
        const isGoose = OCA_GEESE.includes(sq);
        const sp = OCA_SPECIALS[sq];
        const info = getOcaSquareArtInfo(sq, isGoose, sp);
        const isSpecial = sq === 1 || isGoose || Boolean(sp);
        const tileMat = makeOcaSquareMaterial(sq, info, isSpecial, isGoose, sp);
        const tileH = isSpecial ? 0.36 : 0.28;
        const sideHex = isGoose ? 0xca8a04 : sp?.type === 'death' ? 0x991b1b : sp ? 0x0369a1 : 0x713f12;
        const tile = createFlatArtMesh(OCA_TILE_SIZE, tileH, OCA_TILE_SIZE, tileMat, sideHex);
        tile.position.set(x, 0.34 + tileH / 2, z);
        tile.castShadow = true;
        tile.receiveShadow = true;
        tile.userData = { action: 'oca_square', square: sq };
        dynamicGroup.add(tile);
        pickMeshes?.push(tile);
      }

      // Giant Panoramic 6x3 Central Jardín de la Oca (Casilla 63)!
      const goalInfo = getOcaSquareArtInfo(63, false, OCA_SPECIALS[63]);
      const goalMat = makeOcaSquareMaterial(63, goalInfo, true, false, OCA_SPECIALS[63]);
      const goalW = 6 * OCA_STEP - 0.17;
      const goalD = 3 * OCA_STEP - 0.17;
      const garden = createFlatArtMesh(goalW, 0.44, goalD, goalMat, 0xca8a04);
      garden.position.set(0, 0.56, -0.5 * OCA_STEP);
      garden.castShadow = true;
      garden.receiveShadow = true;
      garden.userData = { action: 'oca_square', square: 63 };
      dynamicGroup.add(garden);
      pickMeshes?.push(garden);

      // Raised Golden Spiral Divider Rails separating Ring 1 / Ring 2 / Ring 3 & Garden (with open doorways!)
      const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.65 });
      const addRail = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1) > 0.1 ? len : 0.15, 0.32, Math.abs(z2 - z1) > 0.1 ? len : 0.15), railMat);
        rail.position.set((x1 + x2) / 2, 0.66, (z1 + z2) / 2);
        dynamicGroup.add(rail);
      };
      const bx = (colEdge) => (colEdge - 5) * OCA_STEP;
      const bz = (rowEdge) => (rowEdge - 4) * OCA_STEP;
      // Ring 1 <-> Ring 2 boundary (doorway left open at col 0-1, row 6 -> 32 to 33!)
      addRail(bx(1), bz(7), bx(9), bz(7)); // bottom wall between row 6 & 7
      addRail(bx(9), bz(1), bx(9), bz(7)); // right wall between col 8 & 9
      addRail(bx(1), bz(1), bx(9), bz(1)); // top wall between row 0 & 1
      addRail(bx(1), bz(1), bx(1), bz(6)); // left wall between col 0 & 1 (open at row 6!)
      // Ring 2 <-> Ring 3 & Garden boundary (open at 56->57 on left row 5, and open at 62->63 top of col 7!)
      addRail(bx(2), bz(6), bx(8), bz(6)); // bottom wall between row 5 & 6
      addRail(bx(8), bz(2), bx(8), bz(6)); // right wall between col 7 & 8
      addRail(bx(2), bz(2), bx(8), bz(2)); // top wall of Garden
      addRail(bx(2), bz(2), bx(2), bz(5)); // left wall of Garden (open at row 5 for 56->57!)
      addRail(bx(2), bz(5), bx(7), bz(5)); // wall between 57..61 and Garden (open at col 7 for 62->63!)

      // Bright Readable Player Pawns + Glowing Base Rings!
      const perSq = new Map();
      players.forEach((p, idx) => {
        const sq = Math.max(1, Math.min(63, p.square || 1));
        const cnt = perSq.get(sq) || 0;
        perSq.set(sq, cnt + 1);
        const { x, z } = posOf(sq);
        const ox = sq === 63 ? (cnt - 1.5) * 2.2 : (cnt % 2 === 0 ? -0.75 : 0.75);
        const oz = sq === 63 ? 0.5 : (cnt < 2 ? -0.65 : 0.65);

        const pawnGroup = new THREE.Group();
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.72, 2.25, 14),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.35, roughness: 0.28 })
        );
        cone.position.y = 1.15;
        cone.castShadow = true;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 })
        );
        head.position.y = 2.35;
        head.castShadow = true;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.84, 0.13, 8, 24),
          new THREE.MeshBasicMaterial({ color: p.color })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.08;
        pawnGroup.add(cone, head, ring);
        pawnGroup.position.set(x + ox, 0.76, z + oz);
        dynamicGroup.add(pawnGroup);
        floaters.push({ mesh: pawnGroup, baseY: 0.76, phase: idx * 0.9 });
      });
      break;
    }

    case 'continental': {
      // Illustrated Casino Deck + Discard + 3D Table Melds (Trios & Runs)
      const deckTop = createArtTileMaterial({
        cacheKey: 'continental:deckArt',
        artUrl: getGameArtUrl('covers', 'continental'),
        width: 260,
        height: 360,
        title: 'CONTINENTAL',
        subtitle: 'Mazo',
        emoji: '🃏',
        borderColor: '#38bdf8',
        bgColor: '#0c4a6e'
      });
      const deckMesh = createFlatArtMesh(3.2, 1.5, 4.4, deckTop, 0x0c4a6e);
      deckMesh.position.set(-3.2, 1.0, 0);
      const discTop = createArtTileMaterial({
        cacheKey: 'continental:discArt',
        artUrl: getGameArtUrl('covers', 'continental'),
        width: 260,
        height: 360,
        title: 'DESCARTE',
        emoji: '♠️',
        borderColor: '#facc15',
        bgColor: '#1e293b'
      });
      const discMesh = createFlatArtMesh(3.2, 0.55, 4.4, discTop, 0x334155);
      discMesh.position.set(3.2, 0.6, 0);
      dynamicGroup.add(deckMesh, discMesh);

      (g.tableMelds || []).slice(0, 12).forEach((m, idx) => {
        const a = (idx / Math.max(1, Math.min(12, g.tableMelds.length))) * Math.PI * 2;
        const mat = makeLabelMaterial(m.type === 'run' ? 'ESCALERA' : 'TRÍO', (m.cards || []).map((c) => c.label).join(' '), '#0f172a', '#38bdf8');
        const plaque = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 2.4), mat);
        plaque.position.set(Math.sin(a) * 12.5, 0.6, Math.cos(a) * 12.5);
        plaque.rotation.y = a;
        dynamicGroup.add(plaque);
      });
      break;
    }

    case 'kaboom': {
      // KABOOM UNIVERSE: Hovering Alien UFO Saucer + Tractor Beam + Fiery Asteroid + Player Dinosaur Teleport Platforms!
      const ufo = new THREE.Group();
      const saucer = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.5, 0.72, 28),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
      );
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.55, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.65, roughness: 0.12, metalness: 0.3 })
      );
      dome.position.y = 0.3;
      const ufoRing = new THREE.Mesh(
        new THREE.TorusGeometry(3.15, 0.14, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xec4899 })
      );
      ufoRing.rotation.x = Math.PI / 2;
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 5.2, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
      );
      beam.position.y = -2.8;
      ufo.add(saucer, dome, ufoRing, beam);
      ufo.position.set(0, 5.5, 0);
      dynamicGroup.add(ufo);
      spinners.push(ufo);

      // Prominent Custom 3D 12-Sided Icon Meteor Die (d12) floating in the center foreground!
      const d12Die = createKaboomD12DieMesh();
      d12Die.position.set(0, 2.95, 5.2);
      d12Die.rotation.set(0.45, 0.3, 0.25);
      dynamicGroup.add(d12Die);
      spinners.push(d12Die);
      floaters.push({ mesh: d12Die, baseY: 2.95, phase: 0.2 });

      const dieHalo = new THREE.Mesh(
        new THREE.TorusGeometry(2.35, 0.12, 10, 32),
        new THREE.MeshBasicMaterial({ color: g.pendingThreatSeat !== null && g.pendingThreatSeat !== undefined ? 0xf97316 : 0x22d3ee })
      );
      dieHalo.rotation.x = Math.PI / 2;
      dieHalo.position.set(0, 0.52, 5.2);
      dynamicGroup.add(dieHalo);

      // Illustrated Draw Deck & Top Discard Card in center
      const deckMat = createArtTileMaterial({
        cacheKey: `ku:deck:${g.deckCount ?? 30}`,
        artUrl: getGameArtUrl('kaboom', 'kaboom'),
        width: 300,
        height: 390,
        title: 'KABOOM',
        subtitle: `🃏 ${g.deckCount ?? 30} cartas`,
        emoji: '💥',
        borderColor: '#ec4899',
        bgColor: '#500724'
      });
      const deckMesh = createFlatArtMesh(3.2, 1.1, 4.2, deckMat, 0x500724);
      deckMesh.position.set(-3.1, 0.9, 1.6);
      deckMesh.castShadow = true;
      dynamicGroup.add(deckMesh);

      const topDisc = g.topDiscard || { id: 'meteor', name: 'Meteoritos', emoji: '☄️', color: '#f97316' };
      const discMat = createArtTileMaterial({
        cacheKey: `ku:disc:${topDisc.id || 'meteor'}`,
        artUrl: getGameArtUrl('kaboom', topDisc.id || 'meteor'),
        width: 300,
        height: 390,
        title: topDisc.name || 'Descarte',
        emoji: topDisc.emoji || '☄️',
        borderColor: topDisc.color || '#f97316',
        bgColor: '#1e293b'
      });
      const discMesh = createFlatArtMesh(3.2, 0.35, 4.2, discMat, 0x1e293b);
      discMesh.position.set(3.1, 0.54, 1.6);
      discMesh.rotation.y = 0.14;
      discMesh.castShadow = true;
      dynamicGroup.add(discMesh);

      // Each Alien Player's 5-Slot Teleport Platform + Rescued 3D Illustrated Dinosaurs!
      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const cx = Math.sin(a) * 13.6;
        const cz = Math.cos(a) * 13.6;
        const isThreatened = g.pendingThreatSeat === p.seatIndex;

        // Circular glowing Alien Teleport Platform Pad
        const padSide = new THREE.MeshStandardMaterial({ color: isThreatened ? 0xf97316 : 0x0f172a, roughness: 0.4, metalness: 0.55 });
        const padTop = createTableMedallionMaterial({
          cacheKey: `ku:pad:${p.color || idx}:${isThreatened ? 'warn' : 'ok'}`,
          artUrl: getGameArtUrl('kaboom', 'platform'),
          baseHex: '#083344',
          rimHex: isThreatened ? '#f97316' : p.color || '#06b6d4',
          artOpacity: 0.92,
          size: 320,
          roughness: 0.32
        });
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(4.4, 4.7, 0.34, 28),
          [padSide, padTop, padSide]
        );
        pad.position.set(cx, 0.5, cz);
        pad.receiveShadow = true;
        dynamicGroup.add(pad);

        // Rescued Dinosaurs standing proudly in an arc on the teleport platform!
        const dinos = (p.platform || []).slice(0, 5);
        dinos.forEach((d, di) => {
          const offsetAngle = (di - (dinos.length - 1) / 2) * 0.48;
          const localR = 2.15;
          const dx = cx + Math.sin(a + Math.PI + offsetAngle) * localR;
          const dz = cz + Math.cos(a + Math.PI + offsetAngle) * localR;
          const dMat = createArtTileMaterial({
            cacheKey: `ku:dino:${d.id}:${d.injured ? 'inj' : 'ok'}`,
            artUrl: getGameArtUrl('kaboom', d.id),
            width: 288,
            height: 360,
            title: d.name || 'Dino',
            subtitle: d.injured ? '🩹 HERIDO' : '✅ SANO',
            emoji: d.emoji || '🦖',
            borderColor: d.injured ? '#ef4444' : d.color || '#22c55e',
            bgColor: d.bg || '#0f172a',
            topLeftPill: d.injured ? '🩹 HERIDO' : '',
            topLeftBg: 'rgba(185, 28, 28, 0.94)',
            topLeftBorder: '#fca5a5',
            tintOverlay: d.injured ? 'rgba(220, 38, 38, 0.24)' : null
          });
          const standee = createStandeeArtMesh(2.25, 2.85, 0.16, dMat, d.injured ? 0x991b1b : 0x0e7490);
          standee.position.set(dx, 2.08, dz);
          standee.lookAt(0, 2.08, 0);
          if (d.injured) standee.rotation.z = 0.22;
          standee.castShadow = true;
          dynamicGroup.add(standee);
          floaters.push({ mesh: standee, baseY: 2.08, phase: idx * 1.1 + di * 0.6 });
        });
      });
      break;
    }

    case 'impostor': {
      // Illustrated Secret Masquerade Dossier Centerpiece + Suspect Circle!
      const folderMat = createArtTileMaterial({
        cacheKey: `impostor:dossier:${g.category || 'SECRETO'}`,
        artUrl: getGameArtUrl('covers', 'impostor'),
        width: 420,
        height: 300,
        title: g.category || 'PALABRA SECRETA',
        subtitle: '🎭 EL IMPOSTOR',
        emoji: '🎭',
        borderColor: '#f43f5e',
        bgColor: '#4c0519'
      });
      const folder = createFlatArtMesh(6.2, 0.45, 4.4, folderMat, 0x4c0519);
      folder.position.set(0, 1.4, 0);
      folder.castShadow = true;
      dynamicGroup.add(folder);
      floaters.push({ mesh: folder, baseY: 1.4, phase: 0 });

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const figure = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.85, 1.6, 6, 14),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: idx === g.turnIndex ? p.color : 0x000000, emissiveIntensity: 0.4 })
        );
        figure.position.set(Math.sin(a) * 13.5, 1.85, Math.cos(a) * 13.5);
        dynamicGroup.add(figure);
      });
      break;
    }

    case 'sevenwonders': {
      // Ancient Marble Age Pedestal + Illustrated Wonder Boards & Built Cards around the Table!
      const sun = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.3, 0),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.2 })
      );
      sun.position.set(0, 3.2, 0);
      dynamicGroup.add(sun);
      spinners.push(sun);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const wId = p.wonder?.id || WONDERS_FALLBACK[idx % WONDERS_FALLBACK.length];
        const stage = p.wonderStage || 0;

        // Illustrated Ancient Wonder Board Plaque!
        const wMat = createArtTileMaterial({
          cacheKey: `7w:wonder:${wId}:s${stage}`,
          artUrl: getGameArtUrl('sevenwonders', `w_${wId}`),
          width: 420,
          height: 280,
          title: p.wonder?.name || wId.toUpperCase(),
          subtitle: `🏛️ Maravilla Fase ${stage}/3`,
          emoji: p.wonder?.emoji || '🏛️',
          borderColor: p.wonder?.color || p.color || '#f59e0b',
          bgColor: '#291d12',
          topRightBadge: `${stage}/3`
        });
        const wBoard = createFlatArtMesh(5.8, 0.28, 3.85, wMat, 0x78350f);
        wBoard.position.set(Math.sin(a) * 13.8, 0.52, Math.cos(a) * 13.8);
        wBoard.rotation.y = a;
        wBoard.castShadow = true;
        dynamicGroup.add(wBoard);

        // Rising 3D Monument Cone behind Wonder Board
        const h = 1.2 + stage * 1.1;
        const monument = new THREE.Mesh(
          new THREE.ConeGeometry(1.3, h, 4),
          new THREE.MeshStandardMaterial({ color: p.wonder?.color || p.color, roughness: 0.42, metalness: 0.3 })
        );
        monument.position.set(Math.sin(a) * 17.2, h / 2 + 0.38, Math.cos(a) * 17.2);
        dynamicGroup.add(monument);

        // Up to 5 Illustrated Built Cards fanned in front of the Wonder Board
        const built = (p.built || []).slice(-5);
        built.forEach((b, bi) => {
          const sub = a + (bi - (built.length - 1) / 2) * 0.16;
          const bArt = getGameArtUrl('sevenwonders', b.id);
          const bMat = createArtTileMaterial({
            cacheKey: `7w:built:${b.id || bi}`,
            artUrl: bArt,
            width: 224,
            height: 288,
            title: b.name || b.id || 'Edificio',
            emoji: '🏛️',
            borderColor: '#f59e0b',
            bgColor: '#291d12'
          });
          const card = createFlatArtMesh(1.9, 0.18, 2.45, bMat, 0x451a03);
          card.position.set(Math.sin(sub) * 9.3, 0.48, Math.cos(sub) * 9.3);
          card.rotation.y = sub;
          dynamicGroup.add(card);
        });
      });
      break;
    }

    case 'citadels': {
      // Golden Royal Crown + Illustrated King Plaque + Medieval Illustrated District Tiles!
      const crown = new THREE.Mesh(
        new THREE.TorusGeometry(2.3, 0.4, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4, metalness: 0.85, roughness: 0.2 })
      );
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 2.9, 0);
      dynamicGroup.add(crown);
      spinners.push(crown);

      const courtMat = createTableMedallionMaterial({
        cacheKey: 'citadels:courtArt',
        artUrl: getGameArtUrl('citadels', 'role_4'),
        baseHex: '#2e1065',
        rimHex: '#facc15',
        artOpacity: 0.92,
        size: 320
      });
      const courtSide = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.4 });
      const court = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.5, 0.35, 28),
        [courtSide, courtMat, courtSide]
      );
      court.position.set(0, 0.5, 0);
      dynamicGroup.add(court);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const city = p.city || [];
        city.forEach((d, di) => {
          const sub = a + (di - (city.length - 1) / 2) * 0.19;
          const r = di < 4 ? 13.0 : 16.2;
          const col = CITADELS_DISTRICT_COLORS[d.color]?.hex || '#94a3b8';
          const dArt = d.id ? getGameArtUrl('citadels', `d_${d.id}`) : null;
          const dMat = createArtTileMaterial({
            cacheKey: `citadels:dist:${d.id || d.color}:${d.cost || 2}`,
            artUrl: dArt,
            width: 256,
            height: 320,
            title: d.name || 'Distrito',
            subtitle: `🪙 ${d.cost || 2}`,
            emoji: '🏰',
            borderColor: col,
            bgColor: '#1e1b4b',
            topRightBadge: `${d.cost || 2}`
          });
          const tile = createFlatArtMesh(2.35, 0.25 + (d.cost || 2) * 0.08, 2.95, dMat, 0x1e1b4b);
          tile.position.set(Math.sin(sub) * r, 0.52, Math.cos(sub) * r);
          tile.rotation.y = sub;
          tile.castShadow = true;
          dynamicGroup.add(tile);
        });
      });
      break;
    }
  }
}
