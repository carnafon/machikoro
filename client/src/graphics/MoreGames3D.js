import * as THREE from 'three';
import { PARCHIS_COLORS, OCA_GEESE, OCA_SPECIALS, CITADELS_DISTRICT_COLORS } from '@shared/classicGamesData.js';
import { getGameArtUrl, getOcaSquareArtInfo } from '@shared/gameArtRegistry.js';
import {
  createArtTileMaterial,
  createTableMedallionMaterial,
  createFlatArtMesh,
  createStandeeArtMesh
} from './ArtTextureFactory.js';

const EK_SEAT_CATS = ['cat_taco', 'cat_melon', 'cat_beard', 'cat_rainbow', 'nope', 'skip'];
const WONDERS_FALLBACK = ['babylon', 'alexandria', 'rhodes', 'gizah', 'ephesus', 'olympia', 'halicarnassus'];

function makeDominoMat(a, b) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(128, 116);
  ctx.lineWidth = 5;
  ctx.stroke();

  const pipLayouts = {
    0: [],
    1: [[0.5, 0.5]],
    2: [[0.25, 0.25], [0.75, 0.75]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]]
  };
  ctx.fillStyle = '#0f172a';
  const drawHalf = (val, ox) => {
    for (const [px, py] of pipLayouts[val] || []) {
      ctx.beginPath();
      ctx.arc(ox + px * 112 + 8, py * 112 + 8, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawHalf(a, 0);
  drawHalf(b, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.1 });
}

export function buildMoreGames3D(sceneHost, g, makeLabelMaterial) {
  const { dynamicGroup, spinners, floaters } = sceneHost;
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
      // Authentic 3D Parchís Board: 4 Colored Corner Bases + 68-Tile Circuit + Illustrated Center Meta!
      const basePos = [[-10, 10], [10, 10], [10, -10], [-10, -10]];
      PARCHIS_COLORS.forEach((c, idx) => {
        const [bx, bz] = basePos[idx];
        const home = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 0.35, 7.2),
          new THREE.MeshStandardMaterial({ color: c.hex, roughness: 0.45 })
        );
        home.position.set(bx, 0.4, bz);
        dynamicGroup.add(home);
      });
      // Center Illustrated Meta Star
      const metaTopMat = createArtTileMaterial({
        cacheKey: 'parchis:metaArt',
        artUrl: getGameArtUrl('covers', 'parchis'),
        width: 320,
        height: 320,
        title: 'META',
        emoji: '🎲',
        borderColor: '#facc15',
        bgColor: '#713f12'
      });
      const meta = createFlatArtMesh(5.2, 0.45, 5.2, metaTopMat, 0xca8a04);
      meta.position.set(0, 0.48, 0);
      dynamicGroup.add(meta);

      // 68-square circuit ring
      for (let sq = 1; sq <= 68; sq++) {
        const a = ((sq - 1) / 68) * Math.PI * 2;
        const r = 13.8;
        const isSafe = [5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68].includes(sq);
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, 0.22, 1.45),
          new THREE.MeshStandardMaterial({ color: isSafe ? 0xfacc15 : 0xe2e8f0, roughness: 0.5 })
        );
        tile.position.set(Math.sin(a) * r, 0.4, Math.cos(a) * r);
        tile.rotation.y = a;
        dynamicGroup.add(tile);
      }

      // Live 3D Pawns
      players.forEach((p, idx) => {
        const [bx, bz] = basePos[idx % 4];
        const startSq = p.startSq || 5;
        (p.pawns || []).forEach((prog, pi) => {
          let x = bx + (pi % 2 === 0 ? -1.4 : 1.4);
          let z = bz + (pi < 2 ? -1.4 : 1.4);
          if (prog >= 0 && prog <= 63) {
            const sq = ((startSq - 1 + prog) % 68) + 1;
            const a = ((sq - 1) / 68) * Math.PI * 2;
            x = Math.sin(a) * (13.8 + (pi % 2) * 0.5);
            z = Math.cos(a) * (13.8 + (pi % 2) * 0.5);
          } else if (prog >= 64 && prog < 71) {
            const frac = 1 - (prog - 63) / 8;
            const a = (((startSq - 6 + 68) % 68) / 68) * Math.PI * 2;
            x = Math.sin(a) * (12 * frac);
            z = Math.cos(a) * (12 * frac);
          } else if (prog === 71) {
            x = (idx - 1.5) * 0.9;
            z = (pi - 1.5) * 0.9;
          }
          const pawn = new THREE.Mesh(
            new THREE.CylinderGeometry(0.55, 0.78, 1.9, 14),
            new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.25 })
          );
          pawn.position.set(x, 1.35, z);
          dynamicGroup.add(pawn);
        });
      });
      break;
    }

    case 'domino': {
      // Live Snaking 3D Ivory Domino Chain with Real Pips!
      const chain = g.chain?.length ? g.chain : [{ a: 6, b: 6 }, { a: 6, b: 3 }, { a: 3, b: 5 }, { a: 5, b: 2 }];
      const sideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
      chain.slice(0, 24).forEach((t, idx) => {
        const row = Math.floor(idx / 8);
        const col = row % 2 === 0 ? idx % 8 : 7 - (idx % 8);
        const x = (col - 3.5) * 3.5;
        const z = (row - 1) * 4.2;
        const topMat = makeDominoMat(t.a, t.b);
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(3.1, 0.42, 1.6),
          [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        mesh.position.set(x, 0.65, z);
        dynamicGroup.add(mesh);
      });
      break;
    }

    case 'oca': {
      // Iconic 3D Spiral Goose Board (1 -> 63) with ALL 63 Illustrated Storybook Squares & Central Goose Garden!
      const gardenSide = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45 });
      const gardenTop = createTableMedallionMaterial({
        cacheKey: 'oca:gardenCenter63',
        artUrl: getGameArtUrl('oca', 'goal') || getGameArtUrl('covers', 'oca'),
        baseHex: '#15803d',
        rimHex: '#facc15',
        artOpacity: 0.96,
        size: 384,
        roughness: 0.32
      });
      const garden = new THREE.Mesh(
        new THREE.CylinderGeometry(3.55, 3.8, 0.56, 36),
        [gardenSide, gardenTop, gardenSide]
      );
      garden.position.set(0, 0.54, 0);
      garden.castShadow = true;
      garden.receiveShadow = true;
      dynamicGroup.add(garden);

      const posOf = (sq) => {
        if (sq === 63) return { x: 0, z: 0, angle: 0, r: 0 };
        const t = (sq - 1) / 61;
        const angle = t * Math.PI * 4.75;
        const r = 17.6 * (1 - t * 0.71);
        return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, angle, r };
      };
      for (let sq = 1; sq <= 62; sq++) {
        const { x, z, angle, r } = posOf(sq);
        const isGoose = OCA_GEESE.includes(sq);
        const sp = OCA_SPECIALS[sq];
        const info = getOcaSquareArtInfo(sq, isGoose, sp);
        const isSpecial = sq === 1 || isGoose || Boolean(sp);
        const tileMat = createArtTileMaterial({
          cacheKey: `oca:sq:${sq}`,
          artUrl: getGameArtUrl('oca', info.artId),
          width: 224,
          height: 224,
          title: isSpecial ? info.short : '',
          emoji: info.emoji,
          borderColor: info.accent,
          bgColor: info.bg,
          topLeftPill: String(sq),
          topLeftBg: isGoose
            ? 'rgba(161, 98, 7, 0.94)'
            : sp?.type === 'death'
              ? 'rgba(153, 27, 27, 0.94)'
              : 'rgba(15, 23, 42, 0.9)',
          topLeftBorder: info.accent,
          topRightBadge: isSpecial ? info.emoji : '',
          fullBleed: !isSpecial,
          roughness: 0.36
        });
        const tileSize = Math.min(2.12, Math.max(1.28, r * 0.21));
        const tileH = isSpecial ? 0.34 : 0.24;
        const sideHex = isGoose ? 0xca8a04 : sp?.type === 'death' ? 0x991b1b : sp ? 0x0369a1 : 0x713f12;
        const tile = createFlatArtMesh(tileSize, tileH, tileSize, tileMat, sideHex);
        tile.position.set(x, 0.35 + tileH / 2, z);
        tile.rotation.y = -angle;
        tile.castShadow = true;
        tile.receiveShadow = true;
        dynamicGroup.add(tile);
      }
      players.forEach((p, idx) => {
        const sq = Math.max(1, Math.min(63, p.square || 1));
        const { x, z } = posOf(sq);
        const pawn = new THREE.Mesh(
          new THREE.ConeGeometry(0.62, 1.95, 12),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.32 })
        );
        const ox = ((idx % 2) - 0.5) * 0.55;
        const oz = (Math.floor(idx / 2) - 0.5) * 0.45;
        pawn.position.set(x + ox, 1.65, z + oz);
        pawn.castShadow = true;
        dynamicGroup.add(pawn);
        floaters.push({ mesh: pawn, baseY: 1.65, phase: idx });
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
      // Glowing Neon Illustrated KABOOM Button in Center + Each Player's 2x2 Card Grid!
      const coreSide = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.55, roughness: 0.25 });
      const coreTop = createTableMedallionMaterial({
        cacheKey: 'kaboom:coreArt',
        artUrl: getGameArtUrl('covers', 'kaboom'),
        baseHex: '#701a75',
        rimHex: '#f472b6',
        artOpacity: 0.94,
        size: 320,
        roughness: 0.25
      });
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(3.3, 3.6, 0.9, 32),
        [coreSide, coreTop, coreSide]
      );
      core.position.set(0, 0.85, 0);
      dynamicGroup.add(core);
      spinners.push(core);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const cx = Math.sin(a) * 13.0;
        const cz = Math.cos(a) * 13.0;
        const backMat = createArtTileMaterial({
          cacheKey: `kaboom:back:${p.color || idx}`,
          artUrl: getGameArtUrl('covers', 'kaboom'),
          width: 224,
          height: 300,
          borderColor: p.color || '#ec4899',
          bgColor: '#500724',
          fullBleed: true
        });
        for (let ci = 0; ci < 4; ci++) {
          const ox = (ci % 2 === 0 ? -1.15 : 1.15);
          const oz = (ci < 2 ? -1.45 : 1.45);
          const cObj = p.cards?.[ci];
          const card = cObj && !cObj.hidden
            ? new THREE.Mesh(
                new THREE.BoxGeometry(1.8, 0.16, 2.4),
                makeLabelMaterial(cObj.label || String(cObj.value ?? '?'), 'Vista', '#f8fafc', p.color || '#ec4899', '#0f172a')
              )
            : createFlatArtMesh(1.8, 0.16, 2.4, backMat, 0x500724);
          card.position.set(cx + ox, 0.55, cz + oz);
          dynamicGroup.add(card);
        }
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
