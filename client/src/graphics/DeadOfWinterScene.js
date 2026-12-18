import * as THREE from 'three';
import { DOW_LOCATIONS, DOW_LOCATION_LIST } from '@shared/dowCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { createTableMedallionMaterial, createArtTileMaterial } from './ArtTextureFactory.js';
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

function createSnowTerrainTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 260);
  grad.addColorStop(0, '#dbeafe');
  grad.addColorStop(0.55, '#cbd5e1');
  grad.addColorStop(1, '#64748b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle snowy roads connecting central Colony to 6 outer locations
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.32)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(a) * 195, 256 + Math.sin(a) * 195);
    ctx.stroke();
  }

  // Snow sparkle speckles
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.22)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLocationSignTexture(loc, zombies, barricades, deckCount) {
  const { canvas, ctx } = makeCanvas(320, 96);
  ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
  ctx.fillRect(0, 0, 320, 96);
  ctx.strokeStyle = zombies >= loc.maxZombies ? '#ef4444' : loc.color;
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, 312, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${loc.emoji} ${loc.name.toUpperCase()}`, 160, 34);

  ctx.fillStyle = zombies >= loc.maxZombies - 1 ? '#fca5a5' : '#cbd5e1';
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  const deckTxt = loc.isColony ? '' : ` · 📦${deckCount}`;
  ctx.fillText(`🧟${zombies}/${loc.maxZombies} · 🧱${barricades}${deckTxt}`, 160, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowyPine(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 })
  );
  trunk.position.y = 0.65;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });

  for (let i = 0; i < 3; i++) {
    const r = 1.15 - i * 0.25;
    const y = 1.45 + i * 0.95;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.4, 7), foliageMat);
    cone.position.y = y;
    cone.castShadow = true;
    g.add(cone);

    const snow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.74, 0.62, 7), snowCapMat);
    snow.position.y = y + 0.45;
    g.add(snow);
  }
  g.scale.setScalar(scale);
  return g;
}

function createZombieMesh() {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.8 });
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.95, 8), coatMat);
  body.position.y = 0.5;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), skinMat);
  head.position.set(0, 1.15, 0.06);
  head.castShadow = true;
  g.add(head);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
  eyeL.position.set(-0.09, 1.18, 0.26);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
  eyeR.position.set(0.09, 1.18, 0.26);
  g.add(eyeL, eyeR);

  // Outstretched zombie arms
  const armGeo = new THREE.BoxGeometry(0.12, 0.12, 0.56);
  const armL = new THREE.Mesh(armGeo, skinMat);
  armL.position.set(-0.26, 0.86, 0.28);
  const armR = new THREE.Mesh(armGeo, skinMat);
  armR.position.set(0.26, 0.86, 0.28);
  g.add(armL, armR);

  return g;
}

function createSurvivorPawn(colorHex, wounded) {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.15 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.5, 0.14, 14),
    new THREE.MeshStandardMaterial({
      color: wounded ? 0xef4444 : colorHex,
      emissive: wounded ? 0x991b1b : colorHex,
      emissiveIntensity: 0.35,
      roughness: 0.3
    })
  );
  base.position.y = 0.08;
  g.add(base);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 1.0, 10), coatMat);
  body.position.y = 0.65;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), headMat);
  head.position.y = 1.36;
  head.castShadow = true;
  g.add(head);

  return g;
}

function createBarricadeMesh() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.16), wood);
  p1.position.y = 0.42;
  p1.rotation.z = 0.28;
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.16), wood);
  p2.position.y = 0.42;
  p2.rotation.z = -0.28;
  p1.castShadow = true;
  p2.castShadow = true;
  g.add(p1, p2);
  return g;
}

export class DeadOfWinterScene {
  constructor(sharedRenderer, sharedCamera, envMap = null) {
    this.renderer = sharedRenderer;
    this.camera = sharedCamera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#071020');
    this.scene.fog = new THREE.FogExp2('#0b1a30', 0.0052);
    if (envMap) this.scene.environment = envMap;

    // Arctic night SkyDome with pale icy moon glow
    this.scene.add(
      createSkyDome({
        topColor: '#030712',
        midColor: '#0c2340',
        bottomColor: '#1e3a5f',
        stars: true,
        sunColor: 'rgba(186, 230, 253, 0.55)',
        sunY: 0.3
      })
    );

    // 3D Falling Snowstorm!
    this.snowstorm = new AmbientParticleField(this.scene, {
      count: 220,
      color: 0xe0f2fe,
      size: 0.34,
      radius: 32,
      minY: 0.2,
      maxY: 18,
      driftY: -1.45,
      driftX: 0.75,
      opacity: 0.82
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    this.dynamicGroup = new THREE.Group();
    this.signMeshes = new Map();
    this.zombiesAnimated = [];
    this.fireFlame = null;
    this.fireLight = null;
    this.elapsed = 0;
    this.lastStateSig = '';

    this.buildLights();
    this.buildWinterBoard();
    this.buildAllLocations();

    this.scene.add(this.dynamicGroup);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.9));

    const moon = new THREE.DirectionalLight('#e0f2fe', 1.85);
    moon.position.set(16, 38, 18);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    const d = 28;
    moon.shadow.camera.left = -d;
    moon.shadow.camera.right = d;
    moon.shadow.camera.top = d;
    moon.shadow.camera.bottom = -d;
    moon.shadow.bias = -0.0006;
    this.scene.add(moon);

    // Warm colony campfire light cutting through the blizzard!
    this.fireLight = new THREE.PointLight('#fb923c', 42, 24, 1.5);
    this.fireLight.position.set(0, 2.4, 0);
    this.scene.add(this.fireLight);
  }

  buildWinterBoard() {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(23.5, 24.5, 1.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    base.position.y = -0.75;
    base.receiveShadow = true;
    this.scene.add(base);

    const snowGround = new THREE.Mesh(
      new THREE.CylinderGeometry(22.4, 22.4, 0.22, 48),
      new THREE.MeshStandardMaterial({
        map: createSnowTerrainTexture(),
        roughness: 0.82,
        metalness: 0.05
      })
    );
    snowGround.position.y = -0.05;
    snowGround.receiveShadow = true;
    this.scene.add(snowGround);

    // Ring of snowy pine trees framing the winter valley
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.18;
      const r = 19.6 + (i % 2) * 1.4;
      const pine = createSnowyPine(0.85 + (i % 3) * 0.2);
      pine.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
      this.scene.add(pine);
    }
  }

  buildAllLocations() {
    const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });

    for (const loc of DOW_LOCATION_LIST) {
      const g = new THREE.Group();
      g.position.set(loc.x, 0.08, loc.z);

      const locArtUrl = getGameArtUrl('dow', `loc_${loc.id}`);
      const padTopMat = locArtUrl
        ? createTableMedallionMaterial({
            cacheKey: `dow:pad:${loc.id}`,
            artUrl: locArtUrl,
            baseHex: loc.isColony ? '#334155' : '#1e293b',
            rimHex: loc.color || '#38bdf8',
            artOpacity: 0.88,
            size: 384,
            roughness: 0.65
          })
        : new THREE.MeshStandardMaterial({ color: loc.isColony ? 0x334155 : 0x1e293b, roughness: 0.82 });
      const padSideMat = new THREE.MeshStandardMaterial({ color: loc.isColony ? 0x334155 : 0x1e293b, roughness: 0.82 });

      if (loc.isColony) {
        // Central Colony Palisade with Illustrated Colony Floor & Warm Campfire
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(5.3, 5.6, 0.24, 32),
          [padSideMat, padTopMat, padSideMat]
        );
        pad.receiveShadow = true;
        g.add(pad);

        // Wooden fence posts around Colony
        const postMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
        for (let p = 0; p < 16; p++) {
          if (p % 4 === 0) continue; // gates
          const a = (p / 16) * Math.PI * 2;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 6), postMat);
          post.position.set(Math.cos(a) * 4.9, 0.72, Math.sin(a) * 4.9);
          post.castShadow = true;
          g.add(post);
        }

        // Campfire logs + animated flame
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.25, 10), postMat);
        log.position.y = 0.22;
        g.add(log);

        this.fireFlame = new THREE.Mesh(
          new THREE.ConeGeometry(0.48, 1.35, 8),
          new THREE.MeshBasicMaterial({ color: 0xf97316 })
        );
        this.fireFlame.position.y = 0.92;
        g.add(this.fireFlame);
      } else {
        // Exterior snow-capped location with Illustrated Ground Pad & Facade Mural!
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(4.3, 4.6, 0.22, 28),
          [padSideMat, padTopMat, padSideMat]
        );
        pad.receiveShadow = true;
        g.add(pad);

        const wallMat = new THREE.MeshStandardMaterial({ color: loc.roofColor, roughness: 0.65 });
        const facadeMat = locArtUrl
          ? createArtTileMaterial({
              cacheKey: `dow:facade:${loc.id}`,
              artUrl: locArtUrl,
              width: 320,
              height: 224,
              borderColor: loc.color || '#94a3b8',
              bgColor: '#1e293b',
              fullBleed: true
            })
          : wallMat;
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(3.6, 2.25, 2.7),
          [wallMat, wallMat, wallMat, wallMat, facadeMat, facadeMat]
        );
        bldg.position.set(0, 1.18, -0.55);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        g.add(bldg);

        // White snow layer on roof
        const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.34, 2.95), snowRoofMat);
        roofSnow.position.set(0, 2.42, -0.55);
        roofSnow.castShadow = true;
        g.add(roofSnow);
      }

      // Floating billboard sign above each location
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.8, 1.45),
        new THREE.MeshBasicMaterial({
          map: createLocationSignTexture(loc, loc.isColony ? 2 : 1, loc.isColony ? 1 : 0, 12),
          transparent: true
        })
      );
      sign.position.set(0, loc.isColony ? 3.9 : 3.7, -0.3);
      sign.rotation.x = -0.38;
      g.add(sign);
      this.signMeshes.set(loc.id, sign);

      this.scene.add(g);
    }
  }

  triggerKill(locId) {
    const loc = DOW_LOCATIONS[locId] || DOW_LOCATIONS.colony;
    this.sparkles?.burst(new THREE.Vector3(loc.x, 2.0, loc.z), [0x38bdf8, 0xfacc15, 0xef4444], 20);
  }

  triggerExposure(locId, roll) {
    const loc = DOW_LOCATIONS[locId] || DOW_LOCATIONS.colony;
    if (roll === 'blank') return;
    const cols = roll === 'frostbite' ? [0x38bdf8, 0xe0f2fe] : [0xef4444, 0x991b1b];
    this.sparkles?.burst(new THREE.Vector3(loc.x, 1.8, loc.z), cols, 18);
  }

  syncState(gameState) {
    if (!gameState || gameState.gameType !== 'deadofwinter') return;

    const sig = JSON.stringify({
      locs: gameState.locations,
      survs: (gameState.players || []).map((p) =>
        p.survivors.map((s) => `${s.id}:${s.location}:${s.alive}:${s.wounds}:${s.frostbite}`)
      )
    });
    if (sig === this.lastStateSig) return;
    this.lastStateSig = sig;

    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.zombiesAnimated = [];

    for (const loc of DOW_LOCATION_LIST) {
      const st = gameState.locations?.[loc.id] || { zombies: 0, barricades: 0, deckCount: 0 };
      const sign = this.signMeshes.get(loc.id);
      if (sign) {
        if (sign.material.map) sign.material.map.dispose();
        sign.material.map = createLocationSignTexture(loc, st.zombies, st.barricades, st.deckCount);
        sign.material.needsUpdate = true;
      }

      // Render 3D Zombies along outer rim of location
      const zRadius = loc.isColony ? 5.6 : 3.7;
      for (let z = 0; z < st.zombies; z++) {
        const angle = (z / Math.max(4, st.zombies)) * Math.PI * 1.4 - Math.PI * 0.7;
        const zm = createZombieMesh();
        zm.position.set(loc.x + Math.cos(angle) * zRadius, 0.12, loc.z + Math.sin(angle) * zRadius);
        zm.lookAt(loc.x, 0.12, loc.z);
        this.dynamicGroup.add(zm);
        this.zombiesAnimated.push({ mesh: zm, phase: z * 1.3 + loc.x });
      }

      // Render 3D Barricades
      const bRadius = loc.isColony ? 4.4 : 2.9;
      for (let b = 0; b < st.barricades; b++) {
        const angle = (b / 4) * Math.PI * 2 + 0.4;
        const bm = createBarricadeMesh();
        bm.position.set(loc.x + Math.cos(angle) * bRadius, 0.12, loc.z + Math.sin(angle) * bRadius);
        bm.lookAt(loc.x, 0.12, loc.z);
        this.dynamicGroup.add(bm);
      }

      // Render Living Survivors present here
      const here = [];
      for (const p of gameState.players || []) {
        for (const s of p.survivors || []) {
          if (s.alive && s.location === loc.id) {
            here.push({ color: p.color, wounded: s.wounds + s.frostbite > 0 });
          }
        }
      }
      here.forEach((info, idx) => {
        const a = (idx / Math.max(1, here.length)) * Math.PI * 2;
        const r = loc.isColony ? 2.5 : 2.1;
        const pawn = createSurvivorPawn(info.color, info.wounded);
        pawn.position.set(loc.x + Math.cos(a) * r, 0.14, loc.z + Math.sin(a) * r + (loc.isColony ? 0 : 1.1));
        this.dynamicGroup.add(pawn);
      });
    }
  }

  render(dt) {
    this.elapsed += dt;

    // Flickering Colony Campfire
    if (this.fireFlame && this.fireLight) {
      const f = 0.92 + Math.sin(this.elapsed * 13) * 0.16;
      this.fireFlame.scale.set(f, 0.88 + Math.cos(this.elapsed * 11) * 0.22, f);
      this.fireLight.intensity = 40 + Math.sin(this.elapsed * 10) * 6;
    }

    // Subtle zombie shambling sway
    for (const z of this.zombiesAnimated) {
      z.mesh.rotation.z = Math.sin(this.elapsed * 2.6 + z.phase) * 0.08;
    }

    this.snowstorm?.update(dt);
    this.sparkles?.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
