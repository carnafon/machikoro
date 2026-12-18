import * as THREE from 'three';
import {
  IBERIA_TRAIN_COLORS,
  IBERIA_CITIES,
  IBERIA_CITY_LIST,
  IBERIA_ROUTES
} from '@shared/iberiaMap.js';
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

function createCityLabelMaterial(name) {
  const { canvas, ctx } = makeCanvas(240, 56);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.fillRect(4, 4, 232, 48);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 232, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 120, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true });
}

function createIberiaSeaTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 270);
  grad.addColorStop(0, '#0284c7');
  grad.addColorStop(0.65, '#0369a1');
  grad.addColorStop(1, '#082f49');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Vintage cartographic latitude/longitude grid lines
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrainCarMesh(colorHex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.28 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.78 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 1.32), bodyMat);
  body.position.y = 0.3;
  body.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 1.36), roofMat);
  roof.position.y = 0.6;
  roof.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 1.1), goldMat);
  stripe.position.y = 0.34;
  g.add(body, roof, stripe);
  return g;
}

export class IberiaScene {
  constructor(sharedRenderer, sharedCamera, envMap = null) {
    this.renderer = sharedRenderer;
    this.camera = sharedCamera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1f38');
    this.scene.fog = new THREE.FogExp2('#102847', 0.0038);
    if (envMap) this.scene.environment = envMap;

    this.scene.add(
      createSkyDome({
        topColor: '#0f172a',
        midColor: '#7c2d12',
        bottomColor: '#f59e0b',
        stars: true,
        sunColor: 'rgba(253, 224, 71, 0.7)',
        sunY: 0.24
      })
    );
    this.dust = new AmbientParticleField(this.scene, {
      count: 85,
      color: 0xfde047,
      size: 0.3,
      radius: 30,
      minY: 1.4,
      maxY: 15,
      driftY: 0.22,
      opacity: 0.55
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    this.routesGroup = new THREE.Group();
    this.trainsGroup = new THREE.Group();
    this.marketGroup = new THREE.Group();
    this.scene.add(this.routesGroup, this.trainsGroup, this.marketGroup);

    this.routePickMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.lastStateSig = '';
    this.elapsed = 0;

    this.buildLights();
    this.buildIberianPeninsula();
    this.buildCities();
    this.syncState({
      gameType: 'iberia',
      claimedRoutes: {},
      claimableRouteIds: [],
      faceUpCards: ['red', 'blue', 'yellow', 'green', 'loco'],
      players: []
    });
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#fff7ed', '#1e3a5f', 0.95));
    const sun = new THREE.DirectionalLight('#ffedd5', 2.2);
    sun.position.set(16, 40, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
  }

  buildIberianPeninsula() {
    // Ocean table base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(25.2, 26.2, 1.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x3b1d0b, roughness: 0.72 })
    );
    base.position.y = -0.82;
    this.scene.add(base);

    const sea = new THREE.Mesh(
      new THREE.CylinderGeometry(24.0, 24.0, 0.22, 48),
      new THREE.MeshStandardMaterial({ map: createIberiaSeaTexture(), roughness: 0.28, metalness: 0.16 })
    );
    sea.position.y = -0.1;
    sea.receiveShadow = true;
    this.scene.add(sea);

    // Authentic Iberian Peninsula 3D extruded shape (Spain + Portugal!)
    const shape = new THREE.Shape();
    const outline = [
      [-16.4, -10.8], // Galicia NW
      [-11.2, -12.0], // Asturias coast
      [-3.5, -12.0],  // Cantabria / Bilbao
      [2.8, -12.2],   // San Sebastian / Pyrenees W
      [15.8, -7.8],   // Catalonia / Pyrenees E
      [15.2, -3.5],   // Barcelona coast
      [10.2, 0.8],    // Valencia gulf
      [9.2, 5.4],     // Alicante
      [6.4, 8.6],     // Murcia / Almeria
      [-1.0, 11.4],   // Granada / Malaga coast
      [-6.8, 11.8],   // Gibraltar / Cadiz
      [-14.8, 10.2],  // Algarve / Faro
      [-17.8, 3.6],   // Lisbon coast
      [-16.6, -4.5],  // Porto coast
      [-16.4, -10.8]
    ];
    shape.moveTo(outline[0][0], -outline[0][1]);
    for (let i = 1; i < outline.length; i++) {
      shape.lineTo(outline[i][0], -outline[i][1]);
    }

    const landGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.55,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.22,
      bevelSegments: 2
    });
    const landMat = new THREE.MeshStandardMaterial({ color: 0xd9b372, roughness: 0.82, metalness: 0.04 });
    const land = new THREE.Mesh(landGeo, landMat);
    land.rotation.x = -Math.PI / 2;
    land.position.y = 0.02;
    land.receiveShadow = true;
    land.castShadow = true;
    this.scene.add(land);

    // Decorative 3D Mountain Peaks (Pirineos, Picos de Europa, Sierra Nevada)
    const mMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    const sMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const peaks = [
      [7.8, -9.2, 1.8], [10.4, -8.5, 1.6], [5.2, -9.8, 1.5], // Pirineos
      [-6.2, -9.4, 1.3], // Picos de Europa
      [2.2, 8.8, 1.45]   // Sierra Nevada
    ];
    for (const [mx, mz, h] of peaks) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.05, h, 5), mMat);
      m.position.set(mx, 0.65 + h * 0.5, mz);
      m.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, h * 0.4, 5), sMat);
      cap.position.set(mx, 0.65 + h * 0.8, mz);
      this.scene.add(m, cap);
    }
  }

  buildCities() {
    const stationMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35, metalness: 0.2 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });

    for (const city of IBERIA_CITY_LIST) {
      const g = new THREE.Group();
      g.position.set(city.x, 0.68, city.z);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.34, 14), stationMat);
      hub.position.y = 0.17;
      hub.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.36, 14), roofMat);
      cap.position.y = 0.52;
      g.add(hub, cap);

      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.72), createCityLabelMaterial(city.name));
      sign.position.set(0, 1.25, -0.35);
      sign.rotation.x = -0.45;
      g.add(sign);

      this.scene.add(g);
    }
  }

  triggerRouteClaimed(routeId) {
    const r = IBERIA_ROUTES.find((x) => x.id === routeId);
    if (!r) return;
    const c1 = IBERIA_CITIES[r.from];
    const c2 = IBERIA_CITIES[r.to];
    const mid = new THREE.Vector3((c1.x + c2.x) * 0.5, 1.5, (c1.z + c2.z) * 0.5);
    this.sparkles?.burst(mid, [0xfacc15, 0xef4444, 0x38bdf8], 24);
  }

  syncState(gameState) {
    if (!gameState || gameState.gameType !== 'iberia') return;

    const sig = JSON.stringify({
      cl: gameState.claimedRoutes,
      ok: gameState.claimableRouteIds,
      fu: gameState.faceUpCards
    });
    if (sig === this.lastStateSig) return;
    this.lastStateSig = sig;

    while (this.routesGroup.children.length > 0) this.routesGroup.remove(this.routesGroup.children[0]);
    while (this.trainsGroup.children.length > 0) this.trainsGroup.remove(this.trainsGroup.children[0]);
    while (this.marketGroup.children.length > 0) this.marketGroup.remove(this.marketGroup.children[0]);
    this.routePickMeshes = [];

    // 5 Vintage Illustrated Train Carriage Cards displayed along the southern coastline!
    const faceUp = (gameState.faceUpCards?.length ? gameState.faceUpCards : ['red', 'blue', 'yellow', 'green', 'loco']).slice(0, 5);
    faceUp.forEach((colId, idx) => {
      const def = IBERIA_TRAIN_COLORS[colId] || { name: colId === 'loco' ? 'Locomotora' : colId, hex: '#facc15', emoji: '🚂' };
      const fx = (idx - (faceUp.length - 1) / 2) * 4.9;
      const mat = createArtTileMaterial({
        cacheKey: `iberia:train:${colId}`,
        artUrl: getGameArtUrl('iberia', `train_${colId}`),
        width: 360,
        height: 240,
        title: def.name || colId,
        emoji: def.emoji || '🚂',
        borderColor: def.hex || '#facc15',
        bgColor: '#1e293b',
        topRightBadge: colId === 'loco' ? '🌈' : ''
      });
      const card = createStandeeArtMesh(4.4, 2.95, 0.16, mat, 0x3b1d0b);
      card.position.set(fx, 1.55, 16.4);
      card.rotation.x = -0.35;
      card.castShadow = true;
      this.marketGroup.add(card);
    });

    const claimed = gameState.claimedRoutes || {};
    const claimableSet = new Set(gameState.claimableRouteIds || []);
    const players = gameState.players || [];

    for (const r of IBERIA_ROUTES) {
      const c1 = IBERIA_CITIES[r.from];
      const c2 = IBERIA_CITIES[r.to];
      const dx = c2.x - c1.x;
      const dz = c2.z - c1.z;
      const dist = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const ownerSeat = claimed[r.id];
      const isClaimable = claimableSet.has(r.id);

      const routeHex = r.color === 'gray' ? '#94a3b8' : IBERIA_TRAIN_COLORS[r.color]?.hex || '#94a3b8';

      // Draw individual sleeper track segments along the route
      const segLen = Math.min(1.45, (dist - 1.2) / r.length);
      for (let i = 0; i < r.length; i++) {
        const t = (i + 0.5) / r.length;
        const sx = c1.x + dx * (0.12 + t * 0.76);
        const sz = c1.z + dz * (0.12 + t * 0.76);

        const slotMat = new THREE.MeshStandardMaterial({
          color: routeHex,
          emissive: isClaimable ? '#facc15' : '#000000',
          emissiveIntensity: isClaimable ? 0.45 : 0,
          roughness: 0.45
        });
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, Math.max(0.65, segLen * 0.78)), slotMat);
        sleeper.position.set(sx, 0.74, sz);
        sleeper.rotation.y = angle;
        sleeper.userData = { routeId: r.id };
        this.routesGroup.add(sleeper);
        if (ownerSeat === undefined) this.routePickMeshes.push(sleeper);

        // If claimed, place a 3D Train Car in owner's color!
        if (ownerSeat !== undefined) {
          const pCol = players[ownerSeat]?.color || '#ef4444';
          const car = createTrainCarMesh(pCol);
          car.scale.setScalar(Math.min(1.0, Math.max(0.7, segLen / 1.35)));
          car.position.set(sx, 0.8, sz);
          car.rotation.y = angle;
          this.trainsGroup.add(car);
        }
      }
    }
  }

  pickRoute(clientX, clientY, domElement) {
    if (this.routePickMeshes.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.routePickMeshes, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData?.routeId || null;
  }

  render(dt) {
    this.elapsed += dt;
    this.dust?.update(dt);
    this.sparkles?.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
