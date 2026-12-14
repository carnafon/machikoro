import * as THREE from 'three';
import { PARCHIS_COLORS, OCA_GEESE, OCA_SPECIALS, CITADELS_DISTRICT_COLORS } from '@shared/classicGamesData.js';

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
      // Giant Glowing Ticking Cat Bomb in Center!
      const bomb = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 24, 20),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 })
      );
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 1.8, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 0.9 })
      );
      fuse.position.y = 3.5;
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.7, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      spark.position.y = 4.6;
      bomb.add(sphere, fuse, spark);
      bomb.position.set(0, 3.3, 0);
      dynamicGroup.add(bomb);
      spinners.push(bomb);

      players.forEach((p, i) => {
        const a = (i / Math.max(1, players.length)) * Math.PI * 2;
        const totem = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.35, p.alive ? 2.4 : 0.4, 14),
          new THREE.MeshStandardMaterial({ color: p.alive ? p.color : 0x334155, emissive: p.alive ? p.color : 0x000000, emissiveIntensity: 0.25 })
        );
        totem.position.set(Math.sin(a) * 13.5, p.alive ? 1.4 : 0.4, Math.cos(a) * 13.5);
        dynamicGroup.add(totem);
      });
      break;
    }

    case 'dixit': {
      // Surreal Floating Art Frames + Rabbit Score Track!
      const cards = g.tableCards?.length ? g.tableCards : [
        { title: 'Sueño', emoji: '🌙✨', bg: '#312e81', accent: '#c084fc' },
        { title: 'Viaje', emoji: '⛵☁️', bg: '#0c4a6e', accent: '#38bdf8' },
        { title: 'Magia', emoji: '🦋🔥', bg: '#7c2d12', accent: '#fb923c' },
        { title: 'Secreto', emoji: '🗝️🌳', bg: '#14532d', accent: '#facc15' }
      ];
      cards.forEach((c, idx) => {
        const x = (idx - (cards.length - 1) / 2) * 5.0;
        const mat = makeLabelMaterial(c.title.slice(0, 14), c.emoji, c.bg, c.accent);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.25, 5.4), mat);
        frame.position.set(x, 1.6, 0);
        frame.rotation.x = -0.25;
        dynamicGroup.add(frame);
        floaters.push({ mesh: frame, baseY: 1.6, phase: idx * 0.9 });
      });
      players.forEach((p, i) => {
        const prog = Math.min(1, (p.score || 0) / (g.targetScore || 25));
        const a = prog * Math.PI * 1.85 - Math.PI * 0.9;
        const bunny = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 2.2, 12),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.3 })
        );
        bunny.position.set(Math.sin(a) * 14.5, 1.3, Math.cos(a) * 14.5);
        dynamicGroup.add(bunny);
      });
      break;
    }

    case 'mus': {
      // Classic Spanish Green Tapete + Golden Amarracos Bowl + 4 Fanned Hands!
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
      // 4 Seat card fans (2v2 cross)
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        const col = s % 2 === 0 ? 0xef4444 : 0x38bdf8;
        for (let ci = 0; ci < 4; ci++) {
          const sub = a + (ci - 1.5) * 0.14;
          const card = new THREE.Mesh(
            new THREE.BoxGeometry(1.7, 0.14, 2.5),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })
          );
          card.position.set(Math.sin(sub) * 11.5, 0.6, Math.cos(sub) * 11.5);
          card.rotation.y = sub;
          dynamicGroup.add(card);
        }
      }
      break;
    }

    case 'parchis': {
      // Authentic 3D Parchís Board: 4 Colored Corner Bases + 68-Tile Circuit + Center Meta!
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
      // Center Meta Star
      const meta = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.45, 4.8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 })
      );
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
      // Iconic 3D Spiral Goose Board (1 -> 63) with Golden Geese & Garden Center!
      const garden = new THREE.Mesh(
        new THREE.CylinderGeometry(3.0, 3.2, 0.55, 24),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35 })
      );
      garden.position.set(0, 0.55, 0);
      dynamicGroup.add(garden);

      const posOf = (sq) => {
        const t = (sq - 1) / 62;
        const angle = t * Math.PI * 5.2;
        const r = 15.8 * (1 - t * 0.78);
        return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, angle };
      };
      for (let sq = 1; sq <= 63; sq++) {
        const { x, z, angle } = posOf(sq);
        const isGoose = OCA_GEESE.includes(sq);
        const sp = OCA_SPECIALS[sq];
        const col = sq === 63 ? 0x4ade80 : isGoose ? 0xfacc15 : sp?.type === 'death' ? 0xef4444 : sp ? 0x38bdf8 : 0xfef3c7;
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.25, 1.35),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
        );
        tile.position.set(x, 0.42, z);
        tile.rotation.y = -angle;
        dynamicGroup.add(tile);
      }
      players.forEach((p, idx) => {
        const { x, z } = posOf(Math.max(1, Math.min(63, p.square || 1)));
        const pawn = new THREE.Mesh(
          new THREE.ConeGeometry(0.65, 2.0, 12),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.3 })
        );
        pawn.position.set(x + (idx % 2) * 0.4, 1.55, z + Math.floor(idx / 2) * 0.35);
        dynamicGroup.add(pawn);
        floaters.push({ mesh: pawn, baseY: 1.55, phase: idx });
      });
      break;
    }

    case 'continental': {
      // Deck + Discard + 3D Table Melds (Trios & Runs)
      const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 4.0), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }));
      deckMesh.position.set(-3, 1.0, 0);
      const discMesh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.6, 4.0), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
      discMesh.position.set(3, 0.6, 0);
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
      // Glowing Neon KABOOM Button in Center + Each Player's 2x2 Hidden Card Grid!
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(3.0, 3.3, 0.9, 28),
        new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.6, roughness: 0.25 })
      );
      core.position.set(0, 0.85, 0);
      dynamicGroup.add(core);
      spinners.push(core);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const cx = Math.sin(a) * 13.0;
        const cz = Math.cos(a) * 13.0;
        for (let ci = 0; ci < 4; ci++) {
          const ox = (ci % 2 === 0 ? -1.1 : 1.1);
          const oz = (ci < 2 ? -1.4 : 1.4);
          const cObj = p.cards?.[ci];
          const card = new THREE.Mesh(
            new THREE.BoxGeometry(1.7, 0.16, 2.3),
            new THREE.MeshStandardMaterial({ color: cObj && !cObj.hidden ? 0xf8fafc : p.color, roughness: 0.35 })
          );
          card.position.set(cx + ox, 0.55, cz + oz);
          dynamicGroup.add(card);
        }
      });
      break;
    }

    case 'impostor': {
      // Secret Red Dossier Centerpiece + Suspect Circle!
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.45, 3.8),
        makeLabelMaterial(g.category || 'SECRETO', '🎭 EL IMPOSTOR', '#4c0519', '#f43f5e')
      );
      folder.position.set(0, 1.5, 0);
      dynamicGroup.add(folder);
      floaters.push({ mesh: folder, baseY: 1.5, phase: 0 });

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
      // Ancient Marble Age Pedestal + 3D Rising Wonders around the Table!
      const sun = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.6, 0),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.2 })
      );
      sun.position.set(0, 3.2, 0);
      dynamicGroup.add(sun);
      spinners.push(sun);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const stage = p.wonderStage || 0;
        const h = 1.4 + stage * 1.4;
        const monument = new THREE.Mesh(
          new THREE.ConeGeometry(2.2, h, 4),
          new THREE.MeshStandardMaterial({ color: p.wonder?.color || p.color, roughness: 0.45, metalness: 0.25 })
        );
        monument.position.set(Math.sin(a) * 13.5, h / 2 + 0.35, Math.cos(a) * 13.5);
        dynamicGroup.add(monument);
      });
      break;
    }

    case 'citadels': {
      // Golden Royal Crown Centerpiece + Medieval Colored District Towers!
      const crown = new THREE.Mesh(
        new THREE.TorusGeometry(2.4, 0.45, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4, metalness: 0.85, roughness: 0.2 })
      );
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 2.2, 0);
      dynamicGroup.add(crown);
      spinners.push(crown);

      players.forEach((p, idx) => {
        const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
        const cx = Math.sin(a) * 13.5;
        const cz = Math.cos(a) * 13.5;
        const city = p.city || [];
        city.forEach((d, di) => {
          const h = 0.8 + (d.cost || 2) * 0.45;
          const col = CITADELS_DISTRICT_COLORS[d.color]?.hex || '#94a3b8';
          const tower = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, h, 1.15),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
          );
          tower.position.set(cx + ((di % 4) - 1.5) * 1.3, h / 2 + 0.35, cz + Math.floor(di / 4) * 1.3);
          dynamicGroup.add(tower);
        });
      });
      break;
    }
  }
}
