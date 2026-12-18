import * as THREE from 'three';
import { TOKYO_MONSTERS, getTokyoSeatTransform } from '@shared/tokyoCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import {
  createArtTileMaterial,
  createTableMedallionMaterial,
  createStandeeArtMesh
} from './ArtTextureFactory.js';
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

/**
 * Procedural neon skyscraper window facade texture
 */
function createBuildingTexture(accentColor) {
  const { canvas, ctx } = makeCanvas(128, 256);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 12; y < 246; y += 16) {
    for (let x = 10; x < 118; x += 18) {
      const lit = Math.random() < 0.62;
      if (lit) {
        ctx.fillStyle = Math.random() < 0.25 ? accentColor : '#fde68a';
        ctx.globalAlpha = 0.55 + Math.random() * 0.45;
        ctx.fillRect(x, y, 11, 9);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.globalAlpha = 0.8;
        ctx.fillRect(x, y, 11, 9);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Neon rooftop trim
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 128, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Tokyo island asphalt + neon grid + zone rings
 */
function createTokyoGroundTexture() {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const grad = ctx.createRadialGradient(512, 512, 60, 512, 512, 512);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Glowing neon streets grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 3;
  for (let i = 64; i < 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Main neon avenues
  ctx.strokeStyle = 'rgba(236, 72, 153, 0.32)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(512, 0);
  ctx.lineTo(512, 1024);
  ctx.moveTo(0, 512);
  ctx.lineTo(1024, 512);
  ctx.stroke();

  // Tokyo City central ring graphic
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(512, 470, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom King of Tokyo black & radioactive-green die face material
 */
function createDieFaceMaterial(face) {
  const { canvas, ctx } = makeCanvas(160, 160);

  // Obsidian black body with subtle bevel border
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 160, 160);

  const glowColor =
    face === 'claw'
      ? '#f87171'
      : face === 'heart'
        ? '#f472b6'
        : face === 'energy'
          ? '#4ade80'
          : '#a3e635';

  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 9;
  ctx.strokeRect(10, 10, 140, 140);

  ctx.fillStyle = glowColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (face === '1' || face === '2' || face === '3') {
    ctx.font = '900 94px "Space Grotesk", sans-serif';
    ctx.fillText(face, 80, 84);
  } else if (face === 'claw') {
    // Stylized 3-slash kaiju claw marks
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (const offset of [-32, 0, 32]) {
      ctx.beginPath();
      ctx.moveTo(52 + offset, 36);
      ctx.quadraticCurveTo(80 + offset, 80, 104 + offset * 0.85, 124);
      ctx.stroke();
    }
  } else if (face === 'heart') {
    ctx.font = '76px sans-serif';
    ctx.fillText('❤️', 80, 86);
  } else if (face === 'energy') {
    ctx.font = '82px sans-serif';
    ctx.fillText('⚡', 80, 86);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.25,
    metalness: 0.2,
    emissive: new THREE.Color(glowColor),
    emissiveIntensity: 0.16
  });
}

function createZoneBannerMaterial(title, subtitle, borderColor) {
  const { canvas, ctx } = makeCanvas(320, 96);
  ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
  ctx.fillRect(0, 0, 320, 96);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 312, 88);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 160, 44);

  ctx.fillStyle = borderColor;
  ctx.font = '700 20px "Inter", sans-serif';
  ctx.fillText(subtitle, 160, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true });
}

/**
 * Distinct 3D PBR Sculpted Kaiju Monster Builder
 */
function createKaijuMesh(monster) {
  const g = new THREE.Group();
  const mainColor = new THREE.Color(monster.color);
  const accentColor = new THREE.Color(monster.accent || '#fde047');

  const bodyMat = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.36, metalness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.38,
    roughness: 0.28,
    metalness: 0.45
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });

  // Glowing monster base pedestal with Kaiju Portrait Medallion!
  const pedSide = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.65 });
  const kaijuArtUrl = getGameArtUrl('tokyo', `monster_${monster.id}`);
  const pedTop = kaijuArtUrl
    ? createTableMedallionMaterial({
        cacheKey: `tokyo:ped:${monster.id}`,
        artUrl: kaijuArtUrl,
        baseHex: '#0f172a',
        rimHex: monster.color || '#22c55e',
        artOpacity: 0.94,
        size: 256,
        roughness: 0.3
      })
    : pedSide;
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(1.58, 1.78, 0.32, 24),
    [pedSide, pedTop, pedSide]
  );
  ped.position.y = 0.16;
  ped.receiveShadow = true;
  ped.castShadow = true;
  g.add(ped);

  // Crisp Illustrated Kaiju Portrait Shield floating behind the monster!
  if (kaijuArtUrl) {
    const cardMat = createArtTileMaterial({
      cacheKey: `tokyo:kaijuCard:${monster.id}`,
      artUrl: kaijuArtUrl,
      width: 288,
      height: 288,
      title: monster.name || 'Kaiju',
      emoji: monster.emoji || '🦖',
      borderColor: monster.color || '#4ade80',
      bgColor: '#0f172a'
    });
    const shield = createStandeeArtMesh(2.5, 2.5, 0.14, cardMat, 0x0f172a);
    shield.position.set(0, 2.35, -1.38);
    g.add(shield);
  }

  const pedRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.08, 10, 28),
    new THREE.MeshBasicMaterial({ color: mainColor })
  );
  pedRing.rotation.x = Math.PI / 2;
  pedRing.position.y = 0.33;
  g.add(pedRing);

  // Legs
  for (const sx of [-0.52, 0.52]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.05, 10), bodyMat);
    leg.position.set(sx, 0.85, 0);
    leg.castShadow = true;
    g.add(leg);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.65, 1.15), bodyMat);
  torso.position.set(0, 2.05, 0);
  torso.castShadow = true;
  g.add(torso);

  // Chest plate / belly
  const belly = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.1, 0.18), accentMat);
  belly.position.set(0, 2.0, 0.58);
  g.add(belly);

  // Arms
  for (const sx of [-1.05, 1.05]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.48), bodyMat);
    arm.position.set(sx, 2.15, 0.25);
    arm.rotation.x = -0.45;
    arm.rotation.z = sx > 0 ? -0.22 : 0.22;
    arm.castShadow = true;
    g.add(arm);
  }

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 1.12), bodyMat);
  head.position.set(0, 3.3, 0.18);
  head.castShadow = true;
  g.add(head);

  // Eyes
  for (const sx of [-0.28, 0.28]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), eyeMat);
    eye.position.set(sx, 3.4, 0.74);
    g.add(eye);
  }

  // Unique Kaiju silhouette features!
  if (monster.id === 'gigazaur') {
    // Glowing dorsal spikes + tail
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 5), accentMat);
      spike.position.set(0, 3.6 - i * 0.65, -0.68 - i * 0.12);
      spike.rotation.x = -0.9;
      g.add(spike);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.9, 8), bodyMat);
    tail.position.set(0, 1.1, -1.25);
    tail.rotation.x = -1.25;
    g.add(tail);
  } else if (monster.id === 'king') {
    // Golden King Crown!
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.42, 0.48, 7),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.2 })
    );
    crown.position.set(0, 4.02, 0.18);
    g.add(crown);
  } else if (monster.id === 'mekadragon') {
    // Cyber Wings + Laser Visor
    for (const sx of [-1.45, 1.45]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.14), darkMat);
      wing.position.set(sx, 2.55, -0.6);
      wing.rotation.y = sx > 0 ? -0.42 : 0.42;
      wing.rotation.z = sx > 0 ? 0.35 : -0.35;
      g.add(wing);
    }
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.15), accentMat);
    visor.position.set(0, 3.42, 0.76);
    g.add(visor);
  } else if (monster.id === 'cyberkitty') {
    // Glowing Neon Cat Ears
    for (const sx of [-0.42, 0.42]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 4), accentMat);
      ear.position.set(sx, 4.05, 0.18);
      g.add(ear);
    }
  } else if (monster.id === 'spacepenguin') {
    // Space Helmet Dome + Jetpack
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.86, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.4, roughness: 0.1, metalness: 0.2 })
    );
    dome.position.set(0, 3.35, 0.18);
    g.add(dome);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 3.2, 0.92);
    g.add(beak);
  } else {
    // Alienoid glowing twin antennae
    for (const sx of [-0.36, 0.36]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), darkMat);
      stalk.position.set(sx, 4.1, 0.15);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), accentMat);
      orb.position.set(sx, 4.52, 0.15);
      g.add(stalk, orb);
    }
  }

  g.userData = { pedRing, bodyMat };
  return g;
}

// Target Euler rotations so each die face points straight UP (+Y)
const FACE_ROTATIONS = {
  '1': new THREE.Euler(0, 0, Math.PI / 2),       // +X face up
  '2': new THREE.Euler(0, 0, -Math.PI / 2),      // -X face up
  '3': new THREE.Euler(0, 0, 0),                 // +Y face up
  claw: new THREE.Euler(Math.PI, 0, 0),          // -Y face up
  heart: new THREE.Euler(-Math.PI / 2, 0, 0),    // +Z face up
  energy: new THREE.Euler(Math.PI / 2, 0, 0)     // -Z face up
};

export class TokyoScene {
  constructor(renderer, camera, envTexture) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b18);
    this.scene.fog = new THREE.FogExp2(0x070b18, 0.0082);
    if (envTexture) this.scene.environment = envTexture;

    this.raycaster = new THREE.Raycaster();
    this.elapsed = 0;
    this.lastStateSig = '';

    this.monstersGroup = new THREE.Group();
    this.diceGroup = new THREE.Group();
    this.marketGroup = new THREE.Group();
    this.scene.add(this.monstersGroup, this.diceGroup, this.marketGroup);

    this.monsterEntries = new Map(); // seatIndex -> { group, targetPos, targetScale, alive, isTurn }
    this.diceMeshes = []; // [{ mesh, ring, targetPos, targetRot, spinTimer, kept }]

    this.turnRing = null;
    this.bayRingMesh = null;
    this.cityRingMesh = null;
    this.towerBeacon = null;

    this.setupLighting();
    this.buildTokyoBoard();

    this.particles = new AmbientParticleField(this.scene, {
      count: 115,
      color: 0x4ade80,
      size: 0.34,
      radius: 26,
      minY: 1.0,
      maxY: 18,
      driftY: 0.45,
      opacity: 0.65
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    // Build showcase state for Home preview
    this.buildShowcase();
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight(0x818cf8, 0x0f172a, 1.05));

    const moonLight = new THREE.DirectionalLight(0xe0e7ff, 1.55);
    moonLight.position.set(16, 30, 18);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.near = 5;
    moonLight.shadow.camera.far = 75;
    moonLight.shadow.camera.left = -26;
    moonLight.shadow.camera.right = 26;
    moonLight.shadow.camera.top = 26;
    moonLight.shadow.camera.bottom = -26;
    this.scene.add(moonLight);

    // Neon rim lights (Tokyo Tower red + Radioactive green)
    const redGlow = new THREE.PointLight(0xef4444, 3.2, 30);
    redGlow.position.set(0, 9.5, -2.2);
    this.scene.add(redGlow);

    const greenGlow = new THREE.PointLight(0x22c55e, 2.5, 28);
    greenGlow.position.set(0, 4.5, 10.5);
    this.scene.add(greenGlow);

    const bayGlow = new THREE.PointLight(0x38bdf8, 2.2, 24);
    bayGlow.position.set(8.2, 4.0, 4.5);
    this.scene.add(bayGlow);
  }

  buildTokyoBoard() {
    // Cyberpunk night SkyDome
    this.scene.add(
      createSkyDome({
        topColor: '#050816',
        midColor: '#1e1b4b',
        bottomColor: '#311042',
        stars: true,
        sunColor: '#ec4899',
        sunY: 0.16
      })
    );

    // Tokyo Bay ocean plane
    const ocean = new THREE.Mesh(
      new THREE.CircleGeometry(64, 48),
      new THREE.MeshStandardMaterial({
        color: 0x082f49,
        roughness: 0.22,
        metalness: 0.65
      })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.32;
    ocean.receiveShadow = true;
    this.scene.add(ocean);

    // Main Tokyo Island Slab
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(20.5, 21.6, 0.9, 32),
      new THREE.MeshStandardMaterial({
        map: createTokyoGroundTexture(),
        roughness: 0.65,
        metalness: 0.2
      })
    );
    island.position.y = -0.1;
    island.receiveShadow = true;
    this.scene.add(island);

    // Glowing perimeter rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(20.6, 0.22, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.36;
    this.scene.add(rim);

    // === TOKYO CITY ZONE (Center-North) ===
    const cityZonePos = new THREE.Vector3(-1.4, 0.38, -2.0);
    this.cityZonePos = cityZonePos;

    this.cityRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.18, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    this.cityRingMesh.rotation.x = Math.PI / 2;
    this.cityRingMesh.position.copy(cityZonePos);
    this.scene.add(this.cityRingMesh);

    const cityBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.65),
      createZoneBannerMaterial('TOKYO CITY', '+1⭐ ENTRAR · +2⭐ TURNO', '#ef4444')
    );
    cityBanner.position.set(cityZonePos.x, 0.44, cityZonePos.z + 4.9);
    cityBanner.rotation.x = -Math.PI / 2;
    this.scene.add(cityBanner);

    // Iconic Red & White Tokyo Tower (offset slightly behind Tokyo City stance so Kaiju stands right beside it!)
    this.buildTokyoTower(-5.2, -5.8);

    // === TOKYO BAY ZONE (East Harbor) ===
    const bayZonePos = new THREE.Vector3(7.6, 0.38, 1.8);
    this.bayZonePos = bayZonePos;

    this.bayRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(3.3, 0.16, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    this.bayRingMesh.rotation.x = Math.PI / 2;
    this.bayRingMesh.position.copy(bayZonePos);
    this.scene.add(this.bayRingMesh);

    const bayBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.45),
      createZoneBannerMaterial('BAHÍA DE TOKIO', 'ACTIVA CON 5–6 KAIJUS', '#38bdf8')
    );
    bayBanner.position.set(bayZonePos.x, 0.44, bayZonePos.z + 3.9);
    bayBanner.rotation.x = -Math.PI / 2;
    this.scene.add(bayBanner);

    // === NEON SKYSCRAPERS RING ===
    const skyscraperSpecs = [
      [-9.5, -6.5, 2.2, 7.2, 2.2, '#38bdf8'],
      [-11.2, -2.2, 2.0, 5.4, 2.0, '#ec4899'],
      [-8.5, 3.8, 2.3, 6.1, 2.3, '#facc15'],
      [-3.5, -10.2, 2.5, 8.0, 2.5, '#22c55e'],
      [3.8, -9.8, 2.2, 6.8, 2.2, '#a855f7'],
      [8.8, -6.8, 2.4, 7.6, 2.4, '#ef4444'],
      [11.4, -2.6, 2.0, 5.1, 2.0, '#38bdf8'],
      [-10.2, 8.2, 1.9, 4.6, 1.9, '#f97316'],
      [10.2, 8.0, 1.9, 4.8, 1.9, '#ec4899']
    ];
    for (const [bx, bz, bw, bh, bd, col] of skyscraperSpecs) {
      const mat = new THREE.MeshStandardMaterial({
        map: createBuildingTexture(col),
        roughness: 0.42,
        metalness: 0.35
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      bldg.position.set(bx, 0.35 + bh / 2, bz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      this.scene.add(bldg);
    }

    // Active turn pulsing ring
    this.turnRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.14, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    this.turnRing.rotation.x = Math.PI / 2;
    this.turnRing.position.y = 0.46;
    this.turnRing.visible = false;
    this.scene.add(this.turnRing);
  }

  buildTokyoTower(x, z) {
    const tower = new THREE.Group();
    tower.position.set(x, 0.35, z);

    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.45
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.25,
      roughness: 0.35
    });

    const segs = [
      [1.7, 1.2, 2.4, redMat, 1.2],
      [1.2, 0.85, 2.2, whiteMat, 3.5],
      [0.85, 0.55, 2.4, redMat, 5.8],
      [0.55, 0.3, 2.0, whiteMat, 8.0],
      [0.25, 0.05, 2.4, redMat, 10.2]
    ];
    for (const [rb, rt, h, mat, y] of segs) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 4), mat);
      m.rotation.y = Math.PI / 4;
      m.position.y = y;
      m.castShadow = true;
      tower.add(m);
    }

    // Main observation deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 2.0), whiteMat);
    deck.position.y = 4.7;
    tower.add(deck);

    // Glowing red aviation beacon at tip
    this.towerBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xf87171 })
    );
    this.towerBeacon.position.y = 11.55;
    tower.add(this.towerBeacon);

    this.scene.add(tower);
  }

  buildShowcase() {
    const demoPlayers = TOKYO_MONSTERS.slice(0, 4).map((m, i) => ({
      seatIndex: i,
      monster: m,
      alive: true,
      inTokyo: i === 0 ? 'city' : null,
      vp: i === 0 ? 11 : 5
    }));
    this.syncState({
      gameType: 'kingoftokyo',
      phase: 'rolling',
      turnIndex: 0,
      bayActive: false,
      players: demoPlayers,
      market: [
        { id: 'nova_breath', name: 'Aliento Nova', cost: 7, type: 'keep', emoji: '🔥' },
        { id: 'extra_head', name: 'Cabeza Extra', cost: 7, type: 'keep', emoji: '🐉' },
        { id: 'nuclear_power_plant', name: 'Central Nuclear', cost: 6, type: 'discard', emoji: '☢️' }
      ],
      dice: [
        { id: 0, face: 'claw', kept: true },
        { id: 1, face: '3', kept: true },
        { id: 2, face: '3', kept: false },
        { id: 3, face: 'energy', kept: false },
        { id: 4, face: 'heart', kept: false },
        { id: 5, face: 'claw', kept: false }
      ]
    });
  }

  // === VFX TRIGGERS ===

  triggerDiceRoll() {
    for (const entry of this.diceMeshes) {
      if (!entry.kept) {
        entry.spinTimer = 0.65 + Math.random() * 0.25;
      }
    }
    this.sparkles.burst(new THREE.Vector3(0, 1.4, 9.2), [0x4ade80, 0xa3e635, 0xfacc15], 16);
  }

  triggerAttack(targetSeats = []) {
    for (const s of targetSeats) {
      const entry = this.monsterEntries.get(s);
      if (entry) {
        const p = entry.group.position.clone();
        p.y += 2.2;
        this.sparkles.burst(p, [0xef4444, 0xf97316, 0xfacc15], 22);
      }
    }
  }

  triggerEnterTokyo(zone = 'city') {
    const pos = zone === 'bay' ? this.bayZonePos.clone() : this.cityZonePos.clone();
    pos.y += 2.0;
    this.sparkles.burst(pos, [0xfacc15, 0xef4444, 0x38bdf8], 30);
  }

  triggerEnergy(seat) {
    const entry = this.monsterEntries.get(seat);
    const pos = entry ? entry.group.position.clone() : new THREE.Vector3(0, 2, 0);
    pos.y += 2.4;
    this.sparkles.burst(pos, [0x4ade80, 0x22c55e, 0xa3e635], 18);
  }

  // === SYNC GAME STATE TO 3D ===

  syncState(gameState) {
    if (!gameState || gameState.gameType !== 'kingoftokyo') return;

    const sig = JSON.stringify({
      t: gameState.turnIndex,
      b: gameState.bayActive,
      p: (gameState.players || []).map((p) => [p.seatIndex, p.monster?.id, p.alive, p.inTokyo]),
      d: (gameState.dice || []).map((d) => [d.face, d.kept]),
      m: (gameState.market || []).map((c) => c.id)
    });
    if (sig === this.lastStateSig) return;
    this.lastStateSig = sig;

    const players = gameState.players || [];

    // Highlight Tokyo Bay ring when active
    if (this.bayRingMesh) {
      this.bayRingMesh.material.opacity = gameState.bayActive ? 0.95 : 0.25;
    }

    // Rebuild or update monsters
    const validSeats = new Set(players.map((p) => p.seatIndex));
    for (const [seat, entry] of this.monsterEntries.entries()) {
      if (!validSeats.has(seat) || entry.monsterId !== players.find((p) => p.seatIndex === seat)?.monster?.id) {
        this.monstersGroup.remove(entry.group);
        this.monsterEntries.delete(seat);
      }
    }

    for (const p of players) {
      let entry = this.monsterEntries.get(p.seatIndex);
      if (!entry) {
        const group = createKaijuMesh(p.monster || TOKYO_MONSTERS[p.seatIndex % TOKYO_MONSTERS.length]);
        const seatTf = getTokyoSeatTransform(p.seatIndex, players.length);
        group.position.set(seatTf.x, 0.35, seatTf.z);
        group.rotation.y = seatTf.rotY;
        this.monstersGroup.add(group);
        entry = {
          monsterId: p.monster?.id,
          group,
          targetPos: new THREE.Vector3(seatTf.x, 0.35, seatTf.z),
          targetRotY: seatTf.rotY,
          targetScale: 1.0,
          alive: p.alive,
          isTurn: false
        };
        this.monsterEntries.set(p.seatIndex, entry);
      }

      const seatTf = getTokyoSeatTransform(p.seatIndex, players.length);
      if (p.inTokyo === 'city') {
        entry.targetPos.set(this.cityZonePos.x, 0.38, this.cityZonePos.z);
        entry.targetRotY = 0; // face camera triumphantly!
        entry.targetScale = 1.24;
      } else if (p.inTokyo === 'bay') {
        entry.targetPos.set(this.bayZonePos.x, 0.38, this.bayZonePos.z);
        entry.targetRotY = -0.35;
        entry.targetScale = 1.15;
      } else {
        entry.targetPos.set(seatTf.x, 0.35, seatTf.z);
        entry.targetRotY = seatTf.rotY;
        entry.targetScale = p.alive ? 1.0 : 0.72;
      }
      entry.alive = p.alive;
      entry.isTurn = p.seatIndex === gameState.turnIndex && p.alive;
    }

    // Update 3D Custom Dice Row in front of Tokyo
    const dice = gameState.dice || [];
    while (this.diceGroup.children.length > 0) this.diceGroup.remove(this.diceGroup.children[0]);
    this.diceMeshes = [];

    if (dice.length > 0) {
      const mats = [
        createDieFaceMaterial('1'),
        createDieFaceMaterial('2'),
        createDieFaceMaterial('3'),
        createDieFaceMaterial('claw'),
        createDieFaceMaterial('heart'),
        createDieFaceMaterial('energy')
      ];
      const spacing = 2.05;
      const startX = -((dice.length - 1) * spacing) / 2;

      dice.forEach((d, idx) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.38, 1.38), mats);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const x = startX + idx * spacing;
        const z = d.kept ? 11.4 : 8.9;
        const y = d.kept ? 1.55 : 1.1;
        mesh.position.set(x, y, z);

        const targetRot = (FACE_ROTATIONS[d.face] || FACE_ROTATIONS['3']).clone();
        mesh.rotation.copy(targetRot);
        mesh.userData = { dieIndex: idx };
        this.diceGroup.add(mesh);

        // Selection glow ring under kept dice
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.85, 1.08, 24),
          new THREE.MeshBasicMaterial({
            color: d.kept ? 0x4ade80 : 0x64748b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: d.kept ? 0.92 : 0.25
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.43, z);
        this.diceGroup.add(ring);

        this.diceMeshes.push({
          mesh,
          ring,
          baseY: y,
          targetRot,
          spinTimer: 0,
          kept: d.kept
        });
      });
    }

    // Update 3 Live Illustrated Power Market Cards along north edge of Tokyo!
    while (this.marketGroup.children.length > 0) this.marketGroup.remove(this.marketGroup.children[0]);
    const market = (gameState.market || []).slice(0, 3);
    market.forEach((card, idx) => {
      const mx = (idx - (market.length - 1) / 2) * 5.6;
      const borderCol = card.type === 'keep' ? '#38bdf8' : '#f97316';
      const cMat = createArtTileMaterial({
        cacheKey: `tokyo:mkt:${card.id}:${card.cost}`,
        artUrl: getGameArtUrl('tokyo', card.id),
        width: 320,
        height: 400,
        title: card.name || 'Poder',
        subtitle: `⚡ ${card.cost} · ${card.type === 'keep' ? 'CONSERVAR' : 'DESCARTAR'}`,
        emoji: card.emoji || '⚡',
        borderColor: borderCol,
        bgColor: '#111827',
        topRightBadge: `${card.cost}⚡`
      });
      const cMesh = createStandeeArtMesh(4.4, 5.5, 0.2, cMat, 0x0f172a);
      cMesh.position.set(mx, 3.15, -14.8);
      cMesh.rotation.x = -0.18;
      cMesh.castShadow = true;
      this.marketGroup.add(cMesh);
    });
  }

  pickDie(clientX, clientY, domElement) {
    if (this.diceMeshes.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.diceMeshes.map((d) => d.mesh),
      false
    );
    if (hits.length === 0) return null;
    return hits[0].object.userData?.dieIndex ?? null;
  }

  render(dt) {
    this.elapsed += dt;
    this.particles?.update(dt);
    this.sparkles?.update(dt);

    // Beacon pulse on Tokyo Tower
    if (this.towerBeacon) {
      const pulse = 0.75 + Math.sin(this.elapsed * 5.2) * 0.35;
      this.towerBeacon.scale.setScalar(pulse);
    }

    // Smooth monster movement, breathing & fallen pose
    let activePos = null;
    for (const [seat, entry] of this.monsterEntries.entries()) {
      entry.group.position.lerp(entry.targetPos, Math.min(1, dt * 6.5));
      const curScale = entry.group.scale.x;
      const nextScale = THREE.MathUtils.lerp(curScale, entry.targetScale, Math.min(1, dt * 6));
      entry.group.scale.setScalar(nextScale);

      if (entry.alive) {
        entry.group.rotation.z = THREE.MathUtils.lerp(entry.group.rotation.z, 0, Math.min(1, dt * 6));
        entry.group.rotation.y = THREE.MathUtils.lerp(entry.group.rotation.y, entry.targetRotY, Math.min(1, dt * 6));
        const bob = Math.sin(this.elapsed * 3.1 + seat * 1.3) * (entry.isTurn ? 0.22 : 0.08);
        entry.group.position.y = entry.targetPos.y + Math.max(0, bob);
      } else {
        // Eliminated Kaiju lies toppled!
        entry.group.rotation.z = THREE.MathUtils.lerp(entry.group.rotation.z, Math.PI / 2, Math.min(1, dt * 5));
        entry.group.position.y = 0.7;
      }

      if (entry.isTurn) activePos = entry.group.position;
    }

    if (this.turnRing) {
      if (activePos) {
        this.turnRing.visible = true;
        this.turnRing.position.set(activePos.x, 0.48, activePos.z);
        const s = 1 + Math.sin(this.elapsed * 5) * 0.1;
        this.turnRing.scale.set(s, s, 1);
      } else {
        this.turnRing.visible = false;
      }
    }

    // Animate rolling & floating kept dice
    for (let i = 0; i < this.diceMeshes.length; i++) {
      const d = this.diceMeshes[i];
      if (d.spinTimer > 0) {
        d.spinTimer = Math.max(0, d.spinTimer - dt);
        d.mesh.rotation.x += dt * 16;
        d.mesh.rotation.y += dt * 19;
        d.mesh.position.y = d.baseY + Math.sin((d.spinTimer / 0.75) * Math.PI) * 2.6;
        if (d.spinTimer === 0) {
          d.mesh.rotation.copy(d.targetRot);
          d.mesh.position.y = d.baseY;
        }
      } else if (d.kept) {
        d.mesh.position.y = d.baseY + Math.sin(this.elapsed * 4.2 + i) * 0.14;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
