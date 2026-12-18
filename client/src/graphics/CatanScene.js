import * as THREE from 'three';
import {
  CATAN_TERRAINS,
  CATAN_RESOURCES,
  CATAN_TOPOLOGY,
  HEX_RADIUS
} from '@shared/catanBoard.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { createTableMedallionMaterial } from './ArtTextureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem
} from './SceneAtmosphere.js';

const CATAN_HEX_ART = {
  forest: ['catan', 'res_wood'],
  hills: ['catan', 'res_brick'],
  pasture: ['catan', 'res_sheep'],
  fields: ['catan', 'res_wheat'],
  mountains: ['catan', 'res_ore'],
  desert: ['camel', 'tile_mirage']
};

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function createNumberTokenMaterial(num) {
  const { canvas, ctx } = makeCanvas(128, 128);
  const isHot = num === 6 || num === 8;

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isHot ? '#dc2626' : '#92400e';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = isHot ? '#dc2626' : '#1e293b';
  ctx.font = '900 54px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 56);

  // Probability dots (pips)
  const pips = 6 - Math.abs(7 - num);
  ctx.fillStyle = isHot ? '#dc2626' : '#475569';
  for (let i = 0; i < pips; i++) {
    const px = 64 + (i - (pips - 1) / 2) * 14;
    ctx.beginPath();
    ctx.arc(px, 98, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
}

function createOceanTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 260);
  grad.addColorStop(0, '#0284c7');
  grad.addColorStop(0.55, '#0369a1');
  grad.addColorStop(1, '#0c2d48');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
  ctx.lineWidth = 3;
  for (let y = 20; y < 512; y += 26) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const w = Math.sin(x * 0.04 + y * 0.1) * 5;
      if (x === 0) ctx.moveTo(x, y + w);
      else ctx.lineTo(x, y + w);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBiomeDecor(terrain) {
  const g = new THREE.Group();
  if (terrain === 'forest') {
    const tMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 });
    for (const [tx, tz, sc] of [[-1.3, -0.9, 1], [1.4, -0.7, 0.9], [-1.2, 1.1, 0.85], [1.2, 1.2, 1.05]]) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.45, 6), trunkMat);
      tr.position.set(tx, 0.22, tz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55 * sc, 1.35 * sc, 7), tMat);
      cone.position.set(tx, 0.9 * sc, tz);
      cone.castShadow = true;
      g.add(tr, cone);
    }
  } else if (terrain === 'mountains') {
    const rock = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const snow = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    for (const [mx, mz, h] of [[-1.1, -0.8, 1.75], [1.2, -0.6, 1.45], [0, 1.35, 1.25]]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.95, h, 5), rock);
      peak.position.set(mx, h * 0.5, mz);
      peak.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, h * 0.42, 5), snow);
      cap.position.set(mx, h * 0.8, mz);
      g.add(peak, cap);
    }
  } else if (terrain === 'hills') {
    const clay = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.82 });
    for (const [hx, hz, r] of [[-1.1, -0.7, 0.9], [1.2, 0.8, 0.8], [-0.9, 1.0, 0.65]]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), clay);
      dome.position.set(hx, 0, hz);
      dome.castShadow = true;
      g.add(dome);
    }
  } else if (terrain === 'pasture') {
    const wool = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    for (const [sx, sz] of [[-1.2, -0.7], [1.3, -0.4], [0.9, 1.2]]) {
      const sheep = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), wool);
      sheep.scale.set(1.2, 0.85, 0.85);
      sheep.position.set(sx, 0.28, sz);
      sheep.castShadow = true;
      g.add(sheep);
    }
  } else if (terrain === 'fields') {
    const wheat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.75 });
    for (const [wx, wz] of [[-1.3, -0.8], [1.3, -0.8], [-1.2, 1.0], [1.2, 1.0]]) {
      const sheaf = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.55, 7), wheat);
      sheaf.position.set(wx, 0.28, wz);
      g.add(sheaf);
    }
  }
  return g;
}

function createSettlementMesh(colorHex) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.18 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.66, 0.82), mat);
  base.position.y = 0.33;
  base.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.52, 4), mat);
  roof.position.y = 0.92;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(base, roof);
  return g;
}

function createCityMesh(colorHex) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.28 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 0.92), mat);
  hall.position.y = 0.39;
  hall.castShadow = true;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.48, 0.62), mat);
  tower.position.set(-0.24, 0.74, 0);
  tower.castShadow = true;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.56, 4), mat);
  spire.position.set(-0.24, 1.75, 0);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  g.add(hall, tower, spire);
  return g;
}

export class CatanScene {
  constructor(sharedRenderer, sharedCamera, envMap = null) {
    this.renderer = sharedRenderer;
    this.camera = sharedCamera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#071d36');
    this.scene.fog = new THREE.FogExp2('#0a294a', 0.0042);
    if (envMap) this.scene.environment = envMap;

    this.scene.add(
      createSkyDome({
        topColor: '#0c2d57',
        midColor: '#1d6fa3',
        bottomColor: '#f59e0b',
        stars: false,
        sunColor: 'rgba(254, 240, 138, 0.85)',
        sunY: 0.28
      })
    );
    this.breeze = new AmbientParticleField(this.scene, {
      count: 75,
      color: 0xfef08a,
      size: 0.28,
      radius: 28,
      minY: 1.5,
      maxY: 14,
      driftY: 0.18,
      driftX: 0.35,
      opacity: 0.5
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    this.boardGroup = new THREE.Group();
    this.piecesGroup = new THREE.Group();
    this.targetsGroup = new THREE.Group();
    this.scene.add(this.boardGroup, this.piecesGroup, this.targetsGroup);

    this.robberMesh = this.buildRobberMesh();
    this.scene.add(this.robberMesh);

    this.pickableMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.lastBoardSig = '';
    this.lastPiecesSig = '';
    this.lastTargetsSig = '';
    this.elapsed = 0;

    this.buildLights();
    this.buildOcean();
    this.buildPreviewBoard();
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#fffbeb', '#0c4a6e', 1.0));
    const sun = new THREE.DirectionalLight('#fff7ed', 2.2);
    sun.position.set(18, 38, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const d = 26;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
  }

  buildOcean() {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(23.5, 24.4, 1.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 })
    );
    rim.position.y = -0.82;
    this.scene.add(rim);

    const sea = new THREE.Mesh(
      new THREE.CylinderGeometry(22.4, 22.4, 0.25, 48),
      new THREE.MeshStandardMaterial({ map: createOceanTexture(), roughness: 0.26, metalness: 0.18 })
    );
    sea.position.y = -0.1;
    sea.receiveShadow = true;
    this.scene.add(sea);
  }

  buildRobberMesh() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 1.55, 12), dark);
    body.position.y = 0.78;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), dark);
    head.position.y = 1.78;
    head.castShadow = true;
    g.add(body, head);
    return g;
  }

  buildPreviewBoard() {
    const defaultTerrains = [
      'forest', 'pasture', 'fields', 'hills', 'mountains', 'forest', 'pasture',
      'fields', 'hills', 'desert', 'mountains', 'forest', 'pasture', 'fields',
      'hills', 'mountains', 'forest', 'pasture', 'fields'
    ];
    const defaultNums = [5, 2, 6, 3, 8, 10, 9, 12, 11, null, 4, 8, 10, 9, 4, 5, 6, 3, 11];
    this.rebuildHexBoard(
      CATAN_TOPOLOGY.hexes.map((h, i) => ({ ...h, terrain: defaultTerrains[i], number: defaultNums[i] })),
      9
    );
  }

  rebuildHexBoard(hexes, robberHexId) {
    while (this.boardGroup.children.length > 0) this.boardGroup.remove(this.boardGroup.children[0]);

    const hexGeo = new THREE.CylinderGeometry(HEX_RADIUS * 0.96, HEX_RADIUS * 0.98, 0.52, 6);
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });

    for (const h of hexes) {
      const tDef = CATAN_TERRAINS[h.terrain] || CATAN_TERRAINS.desert;
      const artPair = CATAN_HEX_ART[h.terrain] || CATAN_HEX_ART.desert;
      const hexArtUrl = artPair ? getGameArtUrl(artPair[0], artPair[1]) : null;
      const topHexStr = typeof tDef.top === 'number' ? '#' + tDef.top.toString(16).padStart(6, '0') : tDef.top || '#d4a373';
      const topMat = hexArtUrl
        ? createTableMedallionMaterial({
            cacheKey: `catan:hex:${h.terrain}`,
            artUrl: hexArtUrl,
            baseHex: topHexStr,
            rimHex: topHexStr,
            artOpacity: 0.9,
            size: 384,
            roughness: 0.68,
            metalness: 0.05
          })
        : new THREE.MeshStandardMaterial({ color: tDef.top, roughness: 0.72 });
      const tile = new THREE.Mesh(hexGeo, [sideMat, topMat, sideMat]);
      tile.position.set(h.x, 0.25, h.z);
      tile.receiveShadow = true;
      tile.castShadow = true;
      this.boardGroup.add(tile);

      const decor = createBiomeDecor(h.terrain);
      decor.position.set(h.x, 0.51, h.z);
      this.boardGroup.add(decor);

      if (h.number) {
        const token = new THREE.Mesh(
          new THREE.CylinderGeometry(0.92, 0.96, 0.14, 20),
          [sideMat, createNumberTokenMaterial(h.number), sideMat]
        );
        token.position.set(h.x, 0.58, h.z);
        token.castShadow = true;
        this.boardGroup.add(token);
      }
    }

    // Coastal Port Beacons
    const portMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35, metalness: 0.55 });
    for (const v of CATAN_TOPOLOGY.vertices) {
      if (!v.port) continue;
      const len = Math.hypot(v.x, v.z) || 1;
      const px = v.x + (v.x / len) * 1.1;
      const pz = v.z + (v.z / len) * 1.1;
      const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.3, 10), portMat);
      buoy.position.set(px, 0.18, pz);
      this.boardGroup.add(buoy);
    }

    const rHex = hexes[robberHexId] || hexes[0];
    if (rHex) this.robberMesh.position.set(rHex.x + 0.9, 0.52, rHex.z + 0.9);
  }

  triggerBuildSparkle(kind, id) {
    let pos = new THREE.Vector3(0, 1.5, 0);
    if (kind === 'road' && CATAN_TOPOLOGY.edges[id]) {
      const e = CATAN_TOPOLOGY.edges[id];
      pos.set(e.x, 1.0, e.z);
    } else if (CATAN_TOPOLOGY.vertices[id]) {
      const v = CATAN_TOPOLOGY.vertices[id];
      pos.set(v.x, 1.4, v.z);
    }
    this.sparkles?.burst(pos, [0xfacc15, 0x4ade80, 0x38bdf8], 18);
  }

  syncState(gameState, buildMode = null, isMyTurnNow = false) {
    if (!gameState || gameState.gameType !== 'catan') return;

    // 1. Rebuild hex island if new game started
    const bSig = JSON.stringify((gameState.hexes || []).map((h) => `${h.terrain}:${h.number}`));
    if (bSig !== this.lastBoardSig && (gameState.hexes || []).length === 19) {
      this.lastBoardSig = bSig;
      this.rebuildHexBoard(gameState.hexes, gameState.robberHexId);
    }
    const rHex = gameState.hexes?.[gameState.robberHexId];
    if (rHex) this.robberMesh.position.set(rHex.x + 0.85, 0.52, rHex.z + 0.85);

    // 2. Rebuild settlements, cities & roads
    const pSig = JSON.stringify({ v: gameState.vertices, e: gameState.edges });
    if (pSig !== this.lastPiecesSig) {
      this.lastPiecesSig = pSig;
      while (this.piecesGroup.children.length > 0) this.piecesGroup.remove(this.piecesGroup.children[0]);

      const players = gameState.players || [];
      for (const [eidStr, occ] of Object.entries(gameState.edges || {})) {
        const edge = CATAN_TOPOLOGY.edges[Number(eidStr)];
        const col = players[occ.seatIndex]?.color || '#facc15';
        const road = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.22, HEX_RADIUS * 0.78),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.2 })
        );
        road.position.set(edge.x, 0.62, edge.z);
        road.rotation.y = edge.angle;
        road.castShadow = true;
        this.piecesGroup.add(road);
      }

      for (const [vidStr, occ] of Object.entries(gameState.vertices || {})) {
        const v = CATAN_TOPOLOGY.vertices[Number(vidStr)];
        const col = players[occ.seatIndex]?.color || '#facc15';
        const mesh = occ.type === 'city' ? createCityMesh(col) : createSettlementMesh(col);
        mesh.position.set(v.x, 0.52, v.z);
        this.piecesGroup.add(mesh);
      }
    }

    // 3. Interactive Glowing Targets for Direct 3D Tap / Click!
    const tSig = JSON.stringify({
      mine: isMyTurnNow,
      phase: gameState.phase,
      mode: buildMode,
      vv: gameState.validVertices,
      ve: gameState.validEdges,
      rh: gameState.robberHexId
    });
    if (tSig !== this.lastTargetsSig) {
      this.lastTargetsSig = tSig;
      while (this.targetsGroup.children.length > 0) this.targetsGroup.remove(this.targetsGroup.children[0]);
      this.pickableMeshes = [];

      if (isMyTurnNow) {
        const glowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82 });
        const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75 });

        if (gameState.phase === 'move_robber') {
          for (const h of gameState.hexes || []) {
            if (h.id === gameState.robberHexId) continue;
            const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.28, 6), redGlowMat);
            m.position.set(h.x, 0.78, h.z);
            m.userData = { action: 'robber', id: h.id };
            this.targetsGroup.add(m);
            this.pickableMeshes.push(m);
          }
        } else if (gameState.phase === 'setup_settlement' || (gameState.phase === 'main' && buildMode === 'settlement')) {
          for (const vid of gameState.validVertices || []) {
            const v = CATAN_TOPOLOGY.vertices[vid];
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), glowMat);
            m.position.set(v.x, 0.95, v.z);
            m.userData = { action: 'settlement', id: vid };
            this.targetsGroup.add(m);
            this.pickableMeshes.push(m);
          }
        } else if (
          gameState.phase === 'setup_road' ||
          gameState.phase === 'road_building' ||
          (gameState.phase === 'main' && buildMode === 'road')
        ) {
          for (const eid of gameState.validEdges || []) {
            const e = CATAN_TOPOLOGY.edges[eid];
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, HEX_RADIUS * 0.72), glowMat);
            m.position.set(e.x, 0.88, e.z);
            m.rotation.y = e.angle;
            m.userData = { action: 'road', id: eid };
            this.targetsGroup.add(m);
            this.pickableMeshes.push(m);
          }
        } else if (gameState.phase === 'main' && buildMode === 'city') {
          for (const [vidStr, occ] of Object.entries(gameState.vertices || {})) {
            if (occ.seatIndex !== gameState.turnIndex || occ.type !== 'settlement') continue;
            const v = CATAN_TOPOLOGY.vertices[Number(vidStr)];
            const m = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.35, 16), glowMat);
            m.position.set(v.x, 1.65, v.z);
            m.userData = { action: 'city', id: Number(vidStr) };
            this.targetsGroup.add(m);
            this.pickableMeshes.push(m);
          }
        }
      }
    }
  }

  pickInteraction(clientX, clientY, domElement) {
    if (this.pickableMeshes.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData || null;
  }

  render(dt) {
    this.elapsed += dt;
    const pulse = 0.85 + Math.sin(this.elapsed * 5.5) * 0.2;
    for (const m of this.pickableMeshes) {
      m.scale.setScalar(pulse);
    }
    this.breeze?.update(dt);
    this.sparkles?.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
