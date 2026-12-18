import * as THREE from 'three';
import {
  ALL_CAMELS_BY_ID,
  RACING_CAMEL_IDS,
  CRAZY_CAMEL_IDS,
  TRACK_LENGTH,
  getTrackSpaceTransform,
  getFinishSpaceTransform
} from '@shared/camelCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { createArtTileMaterial, createStandeeArtMesh } from './ArtTextureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem
} from './SceneAtmosphere.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function createDesertSandTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 270);
  grad.addColorStop(0, '#e9c46a');
  grad.addColorStop(0.55, '#d4a359');
  grad.addColorStop(1, '#a9713b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sand dune ripples
  ctx.strokeStyle = 'rgba(255, 245, 214, 0.14)';
  ctx.lineWidth = 4;
  for (let y = 16; y < 512; y += 22) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.025 + y * 0.1) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Fine sand speckle
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120,68,20,0.09)' : 'rgba(255,248,220,0.11)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpaceTileMaterial(spaceNumber) {
  const { canvas, ctx } = makeCanvas(160, 160);
  const isStart = spaceNumber === 1;
  const isLast = spaceNumber === 16;

  ctx.fillStyle = isStart ? '#fef08a' : isLast ? '#fed7aa' : '#f5deb3';
  ctx.fillRect(0, 0, 160, 160);

  ctx.strokeStyle = isStart ? '#ca8a04' : isLast ? '#dc2626' : '#b45309';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 148, 148);

  // Subtle corner ornament
  ctx.fillStyle = 'rgba(146, 64, 14, 0.12)';
  ctx.beginPath();
  ctx.arc(80, 80, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isStart ? '#854d0e' : isLast ? '#991b1b' : '#78350f';
  ctx.font = '800 58px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(spaceNumber), 80, 82);

  if (isStart) {
    ctx.font = '700 18px "Space Grotesk", sans-serif';
    ctx.fillText('SALIDA', 80, 134);
  } else if (isLast) {
    ctx.font = '700 18px "Space Grotesk", sans-serif';
    ctx.fillText('META 🏁', 80, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.06 });
}

function createDieFaceMaterial(hexColor, valueText, isCrazy = false) {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = isCrazy ? '#facc15' : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = hexColor === '#eab308' || hexColor === '#f1f5f9' ? '#0f172a' : '#ffffff';
  ctx.font = '900 72px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(valueText), 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.12 });
}

function createDesertTileTopMaterial(type, ownerColor) {
  const isOasis = type === 'oasis';
  return createArtTileMaterial({
    cacheKey: `camel:tile:${type}:${ownerColor || 'gold'}`,
    artUrl: getGameArtUrl('camel', isOasis ? 'tile_oasis' : 'tile_mirage'),
    width: 256,
    height: 256,
    title: isOasis ? 'OASIS' : 'ESPEJISMO',
    subtitle: isOasis ? '+1 AVANCE' : '-1 RETROCESO',
    emoji: isOasis ? '🌴' : '🏜️',
    borderColor: ownerColor || (isOasis ? '#22c55e' : '#f97316'),
    bgColor: isOasis ? '#0284c7' : '#c2410c',
    topRightBadge: isOasis ? '+1' : '-1',
    roughness: 0.42
  });
}

function createPalmTree(scale = 1) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 8), trunkMat);
  trunk.position.y = 1.6;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 5), leafMat);
    leaf.position.set(Math.cos(angle) * 0.75, 3.05, Math.sin(angle) * 0.75);
    leaf.rotation.z = -Math.cos(angle) * 1.1;
    leaf.rotation.x = Math.sin(angle) * 1.1;
    leaf.castShadow = true;
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Sculpted 3D Stackable Camel Miniature (designed so another camel rests cleanly on its flat-topped hump).
 */
function createCamelMesh(camelId) {
  const def = ALL_CAMELS_BY_ID[camelId];
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.hex,
    roughness: 0.38,
    metalness: 0.08
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.crazy ? 0xfacc15 : def.dark,
    roughness: 0.4,
    metalness: 0.25
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: def.id === 'black' ? 0xfacc15 : 0x0f172a, roughness: 0.2 });

  // 4 Legs
  const legGeo = new THREE.BoxGeometry(0.26, 0.78, 0.26);
  const legPositions = [
    [-0.4, 0.39, 0.56],
    [0.4, 0.39, 0.56],
    [-0.4, 0.39, -0.56],
    [0.4, 0.39, -0.56]
  ];
  for (const [lx, ly, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // Main Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.68, 1.75), bodyMat);
  torso.position.set(0, 0.92, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Flat-topped Hump + Saddle (clean landing pad for stacked camels!)
  const hump = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.96), accentMat);
  hump.position.set(0, 1.38, -0.05);
  hump.castShadow = true;
  hump.receiveShadow = true;
  group.add(hump);

  // Neck (pointing forward along +Z)
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.42), bodyMat);
  neck.position.set(0, 1.36, 0.95);
  neck.rotation.x = 0.26;
  neck.castShadow = true;
  group.add(neck);

  // Head & Snout
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.74), bodyMat);
  head.position.set(0, 1.72, 1.24);
  head.castShadow = true;
  group.add(head);

  // Cute Eyes
  const eyeGeo = new THREE.SphereGeometry(0.06, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.24, 1.78, 1.34);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.24, 1.78, 1.34);
  group.add(eyeL, eyeR);

  // Tail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), accentMat);
  tail.position.set(0, 0.95, -0.96);
  tail.rotation.x = -0.45;
  group.add(tail);

  // Crazy Camel gold headband marker so players instantly spot reverse runners!
  if (def.crazy) {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), accentMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 1.98, 1.22);
    group.add(crown);
  }

  return group;
}

export class CamelScene {
  constructor(sharedRenderer, sharedCamera, envMap = null) {
    this.renderer = sharedRenderer;
    this.camera = sharedCamera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x281608);
    this.scene.fog = new THREE.FogExp2(0x3a1f0c, 0.0052);
    if (envMap) this.scene.environment = envMap;

    // Golden Egyptian sunset sky with glowing desert sun!
    this.scene.add(
      createSkyDome({
        topColor: '#1b1130',
        midColor: '#8c3718',
        bottomColor: '#eab308',
        stars: true,
        sunColor: 'rgba(253, 224, 71, 0.85)',
        sunY: 0.25
      })
    );

    // Wind-blown golden desert sand motes
    this.sandParticles = new AmbientParticleField(this.scene, {
      count: 120,
      color: 0xfde68a,
      size: 0.34,
      radius: 30,
      minY: 0.5,
      maxY: 13,
      driftY: 0.14,
      driftX: 0.85,
      opacity: 0.6
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    this.camels = new Map(); // camelId -> { mesh, targetPos, targetRotY }
    this.desertTilesGroup = new THREE.Group();
    this.rolledDiceGroup = new THREE.Group();
    this.pyramidGroup = new THREE.Group();

    this.pyramidShake = 0;
    this.flyingDie = null; // { mesh, elapsed, startPos, endPos }
    this.elapsed = 0;

    this.buildLights();
    this.buildDesertBoard();
    this.buildTrack();
    this.buildPyramid();
    this.buildDistantHorizon();
    this.buildAllCamels();

    this.scene.add(this.desertTilesGroup);
    this.scene.add(this.rolledDiceGroup);
  }

  buildDistantHorizon() {
    const distantMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 });
    const farPyramids = [
      [-34, -36, 13, 10],
      [38, -32, 11, 8.5],
      [8, -46, 16, 12.5]
    ];
    for (const [px, pz, r, h] of farPyramids) {
      const p = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), distantMat);
      p.position.set(px, h * 0.5 - 2.5, pz);
      p.rotation.y = Math.PI / 4;
      this.scene.add(p);
    }
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xfff4d6, 0x7c3f14, 1.0));

    const sun = new THREE.DirectionalLight(0xfff1cc, 2.2);
    sun.position.set(18, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 90;
    const d = 26;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    const warmRim = new THREE.PointLight(0xf59e0b, 1.8, 52);
    warmRim.position.set(-16, 14, -14);
    this.scene.add(warmRim);
  }

  buildDesertBoard() {
    // Rich dark wood base table
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(23.5, 24.5, 1.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x3b2210, roughness: 0.72, metalness: 0.1 })
    );
    table.position.y = -0.75;
    table.receiveShadow = true;
    this.scene.add(table);

    // Golden desert surface
    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(22.2, 22.2, 0.22, 48),
      new THREE.MeshStandardMaterial({
        map: createDesertSandTexture(),
        roughness: 0.88,
        metalness: 0.04
      })
    );
    sand.position.y = -0.05;
    sand.receiveShadow = true;
    this.scene.add(sand);

    // 5 Festive Illustrated Racing Camel Banners framing the Desert Arena!
    const bannerCamels = [
      { id: 'blue', name: 'Azul', hex: '#3b82f6' },
      { id: 'green', name: 'Verde', hex: '#22c55e' },
      { id: 'yellow', name: 'Amarillo', hex: '#eab308' },
      { id: 'purple', name: 'Morado', hex: '#a855f7' },
      { id: 'red', name: 'Rojo', hex: '#ef4444' }
    ];
    bannerCamels.forEach((c, idx) => {
      const a = (idx / bannerCamels.length) * Math.PI * 2 - Math.PI * 0.5;
      const mat = createArtTileMaterial({
        cacheKey: `camel:banner:${c.id}`,
        artUrl: getGameArtUrl('camel', `camel_${c.id}`),
        width: 300,
        height: 224,
        title: `Camello ${c.name}`,
        emoji: '🐪',
        borderColor: c.hex,
        bgColor: '#451a03'
      });
      const banner = createStandeeArtMesh(3.8, 2.8, 0.18, mat, 0x78350f);
      banner.position.set(Math.cos(a) * 19.6, 1.55, Math.sin(a) * 19.6);
      banner.lookAt(0, 1.55, 0);
      banner.castShadow = true;
      this.scene.add(banner);
    });

    // Decorative outer palm trees & sandstone obelisks
    const palmSpots = [
      [-19.2, -9.5, 0.95],
      [19.2, -10.0, 1.05],
      [-18.8, 10.5, 0.9],
      [19.4, 9.8, 1.0],
      [0, -16.5, 1.1]
    ];
    for (const [px, pz, sc] of palmSpots) {
      const palm = createPalmTree(sc);
      palm.position.set(px, 0.05, pz);
      palm.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(palm);
    }
  }

  buildTrack() {
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.78 });

    for (let s = 0; s < TRACK_LENGTH; s++) {
      const tf = getTrackSpaceTransform(s);
      const topMat = createSpaceTileMaterial(s + 1);
      const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];

      const tile = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 3.6), mats);
      tile.position.set(tf.x, 0.14, tf.z);
      tile.rotation.y = tf.heading;
      tile.receiveShadow = true;
      tile.castShadow = true;
      this.scene.add(tile);
    }

    // Checkered Finish Arch between Space 16 (idx 15) and Space 1 (idx 0)
    const p15 = getTrackSpaceTransform(15);
    const p0 = getTrackSpaceTransform(0);
    const midX = (p15.x + p0.x) * 0.5;
    const midZ = (p15.z + p0.z) * 0.5;
    const archHeading = Math.atan2(p0.x - p15.x, p0.z - p15.z);

    const archGroup = new THREE.Group();
    archGroup.position.set(midX, 0.1, midZ);
    archGroup.rotation.y = archHeading;

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.65 });
    const leftP = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.4, 10), pillarMat);
    leftP.position.set(-2.2, 2.2, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.4, 10), pillarMat);
    rightP.position.set(2.2, 2.2, 0);
    rightP.castShadow = true;

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.62, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.2 })
    );
    banner.position.set(0, 4.3, 0);
    banner.castShadow = true;

    archGroup.add(leftP, rightP, banner);
    this.scene.add(archGroup);
  }

  buildPyramid() {
    this.pyramidGroup.position.set(0, 0.08, -1.2);

    // Stepped golden sandstone pyramid
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68, metalness: 0.14 });
    const goldCapMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.78
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 4.4, 4.5, 4), stoneMat);
    base.position.y = 2.25;
    base.rotation.y = Math.PI / 4;
    base.castShadow = true;
    base.receiveShadow = true;
    this.pyramidGroup.add(base);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.96, 1.35, 4), goldCapMat);
    cap.position.y = 5.18;
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    this.pyramidGroup.add(cap);

    this.scene.add(this.pyramidGroup);

    // 5 Dice Tents in a neat arc in front of the pyramid
    const tentMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 });
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 2.15;
      const z = 4.4;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.22, 6), tentMat);
      pad.position.set(x, 0.15, z);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }
  }

  buildAllCamels() {
    const allIds = [...RACING_CAMEL_IDS, ...CRAZY_CAMEL_IDS];
    for (let i = 0; i < allIds.length; i++) {
      const cid = allIds[i];
      const mesh = createCamelMesh(cid);
      const tf = getTrackSpaceTransform(i < 5 ? 0 : 15);
      mesh.position.set(tf.x, 0.26 + (i % 3) * 1.48, tf.z);
      mesh.rotation.y = tf.heading + (CRAZY_CAMEL_IDS.includes(cid) ? Math.PI : 0);
      this.scene.add(mesh);
      this.camels.set(cid, {
        mesh,
        targetPos: mesh.position.clone(),
        targetRotY: mesh.rotation.y
      });
    }
  }

  triggerPyramidRoll(roll) {
    this.pyramidShake = 0.65;
    if (this.flyingDie) {
      this.scene.remove(this.flyingDie.mesh);
      this.flyingDie = null;
    }
    const cDef = ALL_CAMELS_BY_ID[roll.camelId] || ALL_CAMELS_BY_ID.blue;
    this.sparkles?.burst(new THREE.Vector3(0, 5.4, -1.2), [0xfacc15, new THREE.Color(cDef.hex).getHex(), 0xfb923c], 22);
    const mat = createDieFaceMaterial(cDef.hex, roll.value, Boolean(cDef.crazy));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), mat);
    mesh.castShadow = true;
    mesh.position.set(0, 5.8, -1.2);
    this.scene.add(mesh);

    this.flyingDie = {
      mesh,
      elapsed: 0,
      startPos: new THREE.Vector3(0, 5.8, -1.2),
      endPos: new THREE.Vector3(0, 2.2, 2.5)
    };
  }

  syncState(gameState) {
    if (!gameState || gameState.gameType !== 'camelup') return;

    // 1. Update 7 camels target positions & stacks
    const track = gameState.track || [];
    for (let s = 0; s < track.length; s++) {
      const stack = track[s] || [];
      const tf = s < TRACK_LENGTH ? getTrackSpaceTransform(s) : getFinishSpaceTransform(s - TRACK_LENGTH);
      stack.forEach((cid, stackIdx) => {
        const entry = this.camels.get(cid);
        if (!entry) return;
        const isCrazy = CRAZY_CAMEL_IDS.includes(cid);
        entry.targetPos.set(tf.x, 0.27 + stackIdx * 1.54, tf.z);
        entry.targetRotY = tf.heading + (isCrazy ? Math.PI : 0);
      });
    }

    // 2. Rebuild active Oasis / Mirage 3D tiles on track
    while (this.desertTilesGroup.children.length > 0) {
      this.desertTilesGroup.remove(this.desertTilesGroup.children[0]);
    }
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
    for (const p of gameState.players || []) {
      if (!p.desertTile) continue;
      const { spaceIndex, type } = p.desertTile;
      const tf = getTrackSpaceTransform(spaceIndex);
      const topMat = createDesertTileTopMaterial(type, p.color);
      const tileMesh = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.24, 3.05), [
        rimMat,
        rimMat,
        topMat,
        rimMat,
        rimMat,
        rimMat
      ]);
      tileMesh.position.set(tf.x, 0.34, tf.z);
      tileMesh.rotation.y = tf.heading;
      tileMesh.castShadow = true;
      this.desertTilesGroup.add(tileMesh);

      if (type === 'oasis') {
        const miniPalm = createPalmTree(0.45);
        miniPalm.position.set(tf.x + 0.8, 0.44, tf.z);
        this.desertTilesGroup.add(miniPalm);
      }
    }

    // 3. Rebuild rolled dice sitting on the 5 center dice tents
    while (this.rolledDiceGroup.children.length > 0) {
      this.rolledDiceGroup.remove(this.rolledDiceGroup.children[0]);
    }
    (gameState.rolledDice || []).forEach((d, idx) => {
      const cDef = ALL_CAMELS_BY_ID[d.camelId] || ALL_CAMELS_BY_ID.blue;
      const mat = createDieFaceMaterial(cDef.hex, d.value, Boolean(cDef.crazy));
      const die = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02), mat);
      die.position.set((idx - 2) * 2.15, 0.78, 4.4);
      die.rotation.y = idx * 0.25;
      die.castShadow = true;
      this.rolledDiceGroup.add(die);
    });
  }

  render(dt) {
    this.elapsed += dt;

    // Smoothly move & stack camels
    const alpha = Math.min(1, dt * 8.5);
    for (const entry of this.camels.values()) {
      entry.mesh.position.lerp(entry.targetPos, alpha);
      // Shortest-angle rotation interpolation
      let diff = entry.targetRotY - entry.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.mesh.rotation.y += diff * alpha;
    }

    // Pyramid shake animation
    if (this.pyramidShake > 0) {
      this.pyramidShake = Math.max(0, this.pyramidShake - dt);
      const intensity = this.pyramidShake * 0.45;
      this.pyramidGroup.position.x = Math.sin(this.elapsed * 45) * intensity;
      this.pyramidGroup.position.y = 0.08 + Math.abs(Math.sin(this.elapsed * 22)) * intensity * 1.4;
      this.pyramidGroup.rotation.z = Math.sin(this.elapsed * 38) * intensity * 0.25;
    } else {
      this.pyramidGroup.position.set(0, 0.08, -1.2);
      this.pyramidGroup.rotation.z = 0;
    }

    // Ejected flying die pop animation
    if (this.flyingDie) {
      this.flyingDie.elapsed += dt;
      const t = Math.min(1, this.flyingDie.elapsed / 0.85);
      this.flyingDie.mesh.position.lerpVectors(this.flyingDie.startPos, this.flyingDie.endPos, t);
      this.flyingDie.mesh.position.y += Math.sin(t * Math.PI) * 3.2;
      this.flyingDie.mesh.rotation.x += dt * 9;
      this.flyingDie.mesh.rotation.y += dt * 11;
      if (this.flyingDie.elapsed > 1.35) {
        this.scene.remove(this.flyingDie.mesh);
        this.flyingDie = null;
      }
    }

    this.sandParticles?.update(dt);
    this.sparkles?.update(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
