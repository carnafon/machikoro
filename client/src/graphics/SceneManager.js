import * as THREE from 'three';
import {
  CITY_PLOTS,
  PLOT_GRID_SIZE,
  PLOT_WORLD_SIZE,
  TILE_SIZE,
  gridToWorld,
  worldToGrid,
  tileKey
} from '@shared/cityLayout.js';
import { SHOPPER_ARCHETYPES } from '@shared/catalog.js';
import {
  createCityEnvironmentMap,
  createProceduralMaterials,
  createSignTexture
} from './ProceduralTextures.js';
import { buildTileModel } from './BuildingFactory.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.qualityMode = 'high'; // 'high' | 'perf'

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#94b8db', 0.0028);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.8, 520);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Realistic reflections for glass, marble & metal
    this.scene.environment = createCityEnvironmentMap(this.renderer);
    this.mats = createProceduralMaterials();

    // Scene state tracking
    this.mySlotIndex = -1;
    this.plotTileGroups = [new Map(), new Map(), new Map(), new Map()]; // key -> { hash, mesh }
    this.plotSignMeshes = [];
    this.plotBorderMats = [];
    this.plotGridHelpers = [];
    this.waterJets = [];
    this.streetLampBulbs = [];
    this.trafficCars = [];

    // Shoppers interpolation map: shopperId -> { group, bag, x, z, tx, tz, phase }
    this.shopperActors = new Map();
    this.shopperGeos = {
      head: new THREE.SphereGeometry(0.22, 8, 8),
      torso: new THREE.CapsuleGeometry(0.21, 0.56, 4, 8),
      bag: new THREE.BoxGeometry(0.26, 0.3, 0.14)
    };
    this.skinMat = new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.7 });
    this.bagMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.1 });
    this.shirtMats = SHOPPER_ARCHETYPES.map((a) =>
      a.shirtColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }))
    );

    // Interactive raycasting & placement preview
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.ghostGroup = null;
    this.ghostMatValid = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.42,
      wireframe: false
    });
    this.ghostMatInvalid = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.42
    });
    this.selectionRing = this.createSelectionRing();
    this.scene.add(this.selectionRing);

    this.setupLighting();
    this.setupSkyDome();
    this.buildMetropolitanCity();
    this.buildTraffic();

    this.elapsed = 0;
    this.cityTime = 11.0;

    window.addEventListener('resize', () => this.onResize());
  }

  setQuality(mode) {
    this.qualityMode = mode;
    if (mode === 'perf') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
    }
    this.onResize();
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setupLighting() {
    this.hemiLight = new THREE.HemisphereLight('#dbeafe', '#334155', 0.8);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7e6', 2.4);
    this.sunLight.position.set(68, 86, 52);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 92;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Subtle cool sky fill light from opposite side
    this.fillLight = new THREE.DirectionalLight('#93c5fd', 0.55);
    this.fillLight.position.set(-55, 40, -60);
    this.scene.add(this.fillLight);
  }

  setupSkyDome() {
    const geo = new THREE.SphereGeometry(280, 32, 20);
    this.skyUniforms = {
      topColor: { value: new THREE.Color('#1d4ed8') },
      horizonColor: { value: new THREE.Color('#bae6fd') }
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyDome);
  }

  createSelectionRing() {
    const geo = new THREE.RingGeometry(TILE_SIZE * 0.44, TILE_SIZE * 0.54, 4);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 4);
    const mat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.34;
    mesh.visible = false;
    return mesh;
  }

  buildMetropolitanCity() {
    // Ground base across entire metropolitan horizon
    const cityBase = new THREE.Mesh(new THREE.PlaneGeometry(480, 480), this.mats.asphalt);
    cityBase.rotation.x = -Math.PI / 2;
    cityBase.position.y = -0.05;
    cityBase.receiveShadow = true;
    this.scene.add(cityBase);

    // Sidewalk grand blocks under each quadrant
    const sidewalkMat = this.mats.plaza;
    const roadDashMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    // Central cross-avenue double yellow lines & crosswalks
    for (let i = -90; i <= 90; i += 8) {
      if (Math.abs(i) < 12) continue;
      const dashX = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.28), yellowLineMat);
      dashX.rotation.x = -Math.PI / 2;
      dashX.position.set(i, 0.01, 0);
      this.scene.add(dashX);

      const dashZ = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 4.2), yellowLineMat);
      dashZ.rotation.x = -Math.PI / 2;
      dashZ.position.set(0, 0.01, i);
      this.scene.add(dashZ);
    }

    // Zebra crosswalks near central metro plaza
    const cwOffsets = [-12, 12];
    for (const off of cwOffsets) {
      for (let s = -4; s <= 4; s += 1.6) {
        const stripe1 = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), roadDashMat);
        stripe1.rotation.x = -Math.PI / 2;
        stripe1.position.set(off, 0.02, s);
        this.scene.add(stripe1);

        const stripe2 = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.8), roadDashMat);
        stripe2.rotation.x = -Math.PI / 2;
        stripe2.position.set(s, 0.02, off);
        this.scene.add(stripe2);
      }
    }

    // Central Metropolitan Roundabout & Iconic Glass Metro Hub
    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.8, 0.24, 36), sidewalkMat);
    plazaDisc.position.y = 0.08;
    plazaDisc.receiveShadow = true;
    this.scene.add(plazaDisc);

    const metroCurb = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.4, 0.42, 24), this.mats.whiteConcrete);
    metroCurb.position.y = 0.24;
    metroCurb.receiveShadow = true;
    this.scene.add(metroCurb);

    // Sculptural curved glass metro canopy
    const metroArch = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 7.2, 20, 1, true, 0, Math.PI),
      this.mats.glass
    );
    metroArch.rotation.z = Math.PI / 2;
    metroArch.position.y = 1.6;
    this.scene.add(metroArch);

    const metroBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.35, 0.45), this.mats.darkSteel);
    metroBeam.position.set(0, 5.8, 0);
    this.scene.add(metroBeam);

    const metroSignMat = new THREE.MeshStandardMaterial({
      map: createSignTexture('METRO CENTRAL', 'CONEXIÓN CIUDAD', '#38bdf8'),
      emissive: '#ffffff',
      emissiveMap: createSignTexture('METRO CENTRAL', 'CONEXIÓN CIUDAD', '#38bdf8'),
      emissiveIntensity: 0.6,
      roughness: 0.3
    });
    const metroSign = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.35, 0.28), metroSignMat);
    metroSign.position.set(0, 6.6, 0);
    this.scene.add(metroSign);

    // 4 Prime Mall Plots
    for (const plot of CITY_PLOTS) {
      // Wide granite sidewalk surround
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(PLOT_WORLD_SIZE + 5.2, 0.22, PLOT_WORLD_SIZE + 5.2),
        sidewalkMat
      );
      pad.position.set(plot.centerX, 0.04, plot.centerZ);
      pad.receiveShadow = true;
      this.scene.add(pad);

      // Subtle glowing LED border frame matching the mall's brand color
      const borderMat = new THREE.MeshStandardMaterial({
        color: plot.defaultColor,
        emissive: plot.defaultColor,
        emissiveIntensity: 0.6,
        roughness: 0.3
      });
      this.plotBorderMats.push(borderMat);

      const frameSize = PLOT_WORLD_SIZE + 0.5;
      const thick = 0.28;
      const sides = [
        [frameSize, thick, 0, -frameSize / 2],
        [frameSize, thick, 0, frameSize / 2],
        [thick, frameSize, -frameSize / 2, 0],
        [thick, frameSize, frameSize / 2, 0]
      ];
      for (const [w, d, ox, oz] of sides) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), borderMat);
        bar.position.set(plot.centerX + ox, 0.18, plot.centerZ + oz);
        this.scene.add(bar);
      }

      // Buildable grid overlay (visible for the player's own plot)
      const gridHelper = new THREE.GridHelper(PLOT_WORLD_SIZE, PLOT_GRID_SIZE, '#38bdf8', '#94a3b8');
      gridHelper.position.set(plot.centerX, 0.17, plot.centerZ);
      gridHelper.material.transparent = true;
      gridHelper.material.opacity = 0.22;
      gridHelper.visible = false;
      this.scene.add(gridHelper);
      this.plotGridHelpers.push(gridHelper);

      // Illuminated Monument Sign facing the Central Metro Plaza
      const signGroup = new THREE.Group();
      const sx = plot.centerX + (plot.centerX < 0 ? PLOT_WORLD_SIZE / 2 + 1.4 : -(PLOT_WORLD_SIZE / 2 + 1.4));
      const sz = plot.centerZ + (plot.centerZ < 0 ? PLOT_WORLD_SIZE / 2 + 1.4 : -(PLOT_WORLD_SIZE / 2 + 1.4));
      signGroup.position.set(sx, 0, sz);
      signGroup.lookAt(0, 0, 0);

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 0.6), this.mats.darkSteel);
      pillar.position.y = 2.6;
      pillar.castShadow = true;
      signGroup.add(pillar);

      const tex = createSignTexture('Centro Comercial', plot.districtName, plot.defaultColor);
      const boardMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.55,
        roughness: 0.25
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.2, 0.36), boardMat);
      board.position.y = 6.1;
      board.castShadow = true;
      signGroup.add(board);

      this.scene.add(signGroup);
      this.plotSignMeshes.push({ board, lastSignature: '' });

      // Boulevard trees & streetlamps around plot perimeter
      const lampOffsets = [-16, 0, 16];
      const edgeX = plot.centerX + (plot.centerX < 0 ? PLOT_WORLD_SIZE / 2 + 2.1 : -(PLOT_WORLD_SIZE / 2 + 2.1));
      for (const lz of lampOffsets) {
        this.addStreetLamp(edgeX, plot.centerZ + lz);
      }
    }

    // Surrounding Metropolitan Skyline Skyscrapers (36 architectural high-rises framing the horizon)
    this.buildSkylineRing();
  }

  addStreetLamp(x, z) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.6, 6), this.mats.darkSteel);
    pole.position.set(x, 2.8, z);
    this.scene.add(pole);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde68a',
      emissiveIntensity: 0.2
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), bulbMat);
    bulb.position.set(x, 5.7, z);
    this.scene.add(bulb);
    this.streetLampBulbs.push(bulbMat);
  }

  buildSkylineRing() {
    // Deterministic pseudo-random skyline surrounding the 4 central mall plots
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const ringCoords = [];
    for (let x = -112; x <= 112; x += 28) {
      ringCoords.push([x, -92]);
      ringCoords.push([x, 92]);
    }
    for (let z = -64; z <= 64; z += 28) {
      ringCoords.push([-92, z]);
      ringCoords.push([92, z]);
    }

    for (const [bx, bz] of ringCoords) {
      const w = 14 + rand() * 10;
      const d = 14 + rand() * 10;
      const h = 24 + rand() * 48;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mats.skyscraper);
      tower.position.set(bx + (rand() - 0.5) * 4, h / 2, bz + (rand() - 0.5) * 4);
      tower.receiveShadow = true;
      this.scene.add(tower);

      // Architectural crown & aviation spire on taller towers
      if (h > 46) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 3.2, d * 0.72), this.mats.darkSteel);
        crown.position.set(tower.position.x, h + 1.6, tower.position.z);
        this.scene.add(crown);
      }
    }
  }

  buildTraffic() {
    const carColors = ['#f8fafc', '#0f172a', '#ef4444', '#38bdf8', '#f59e0b', '#64748b'];
    const headMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    const lanes = [
      { axis: 'x', fixed: 5.5, dir: 1 },
      { axis: 'x', fixed: -5.5, dir: -1 },
      { axis: 'z', fixed: 5.5, dir: -1 },
      { axis: 'z', fixed: -5.5, dir: 1 }
    ];

    for (let i = 0; i < 16; i++) {
      const lane = lanes[i % lanes.length];
      const car = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: carColors[i % carColors.length],
        roughness: 0.22,
        metalness: 0.65
      });

      const isBus = i % 5 === 0;
      const len = isBus ? 5.2 : 2.8;
      const wid = isBus ? 1.55 : 1.3;
      const hgt = isBus ? 1.5 : 0.72;

      const body = new THREE.Mesh(new THREE.BoxGeometry(wid, hgt, len), bodyMat);
      body.position.y = hgt / 2 + 0.2;
      body.castShadow = true;
      car.add(body);

      if (!isBus) {
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.84, 0.52, len * 0.52), this.mats.tintedGlass);
        cabin.position.set(0, hgt + 0.42, -0.15);
        car.add(cabin);
      }

      const hl = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.78, 0.16, 0.08), headMat);
      hl.position.set(0, 0.52, len / 2 + 0.02);
      car.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.78, 0.16, 0.08), tailMat);
      tl.position.set(0, 0.52, -len / 2 - 0.02);
      car.add(tl);

      const pos = -90 + ((i * 23) % 180);
      if (lane.axis === 'x') {
        car.position.set(pos, 0, lane.fixed);
        car.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        car.position.set(lane.fixed, 0, pos);
        car.rotation.y = lane.dir > 0 ? 0 : Math.PI;
      }

      this.scene.add(car);
      this.trafficCars.push({
        mesh: car,
        lane,
        speed: isBus ? 9.5 : 13 + (i % 4) * 2.2
      });
    }
  }

  // === STATE SYNC FROM AUTHORITATIVE SERVER ===

  setMySlot(slotIndex) {
    this.mySlotIndex = slotIndex;
    this.plotGridHelpers.forEach((helper, idx) => {
      helper.visible = idx === slotIndex;
    });
  }

  syncState(state) {
    if (!state) return;
    if (typeof state.cityTime === 'number') {
      this.cityTime = state.cityTime;
    }

    if (Array.isArray(state.malls)) {
      this.waterJets = [];
      for (const mall of state.malls) {
        this.syncMall(mall);
      }
    }

    if (Array.isArray(state.shoppers)) {
      this.syncShoppers(state.shoppers);
    }
  }

  syncMall(mall) {
    const idx = mall.slotIndex;
    // Update plot brand border color & monument sign
    if (this.plotBorderMats[idx]) {
      this.plotBorderMats[idx].color.set(mall.color);
      this.plotBorderMats[idx].emissive.set(mall.color);
    }

    const signEntry = this.plotSignMeshes[idx];
    const sig = `${mall.mallName}|${mall.color}|${mall.metrics.marketShare}`;
    if (signEntry && signEntry.lastSignature !== sig) {
      signEntry.lastSignature = sig;
      const newTex = createSignTexture(
        mall.mallName,
        `${mall.metrics.marketShare}% cuota · ★${mall.metrics.rating.toFixed(1)}`,
        mall.color
      );
      if (signEntry.board.material.map) signEntry.board.material.map.dispose();
      signEntry.board.material.map = newTex;
      signEntry.board.material.emissiveMap = newTex;
      signEntry.board.material.needsUpdate = true;
    }

    // Diff tiles cleanly so meshes aren't recreated unnecessarily
    const tileMap = this.plotTileGroups[idx];
    const incomingKeys = new Set(Object.keys(mall.tiles || {}));

    // Remove demolished tiles
    for (const [key, entry] of tileMap.entries()) {
      if (!incomingKeys.has(key)) {
        this.scene.remove(entry.mesh);
        tileMap.delete(key);
      }
    }

    // Add or upgrade changed tiles
    for (const [key, tile] of Object.entries(mall.tiles || {})) {
      const hash = `${tile.buildingId}|${tile.level}|${tile.rotation || 0}`;
      const existing = tileMap.get(key);
      if (!existing || existing.hash !== hash) {
        if (existing) this.scene.remove(existing.mesh);
        const mesh = buildTileModel(tile.buildingId, tile.level, this.mats, tile.rotation || 0);
        const pos = gridToWorld(idx, tile.gx, tile.gz);
        mesh.position.set(pos.x, 0.14, pos.z);
        mesh.userData = { slotIndex: idx, gx: tile.gx, gz: tile.gz };
        this.scene.add(mesh);
        tileMap.set(key, { hash, mesh });
      }

      const activeMesh = tileMap.get(key).mesh;
      activeMesh.traverse((child) => {
        if (child.userData?.isWaterJet) {
          this.waterJets.push(child);
        }
      });
    }
  }

  syncShoppers(shopperTuples) {
    const aliveIds = new Set();

    for (const tuple of shopperTuples) {
      const [id, x, z, _slot, archIdx, hasBag] = tuple;
      aliveIds.add(id);

      let actor = this.shopperActors.get(id);
      if (!actor) {
        const group = new THREE.Group();
        const palette = this.shirtMats[archIdx % this.shirtMats.length];
        const shirtMat = palette[id % palette.length];

        const torso = new THREE.Mesh(this.shopperGeos.torso, shirtMat);
        torso.position.y = 0.72;
        torso.castShadow = this.qualityMode === 'high';
        group.add(torso);

        const head = new THREE.Mesh(this.shopperGeos.head, this.skinMat);
        head.position.y = 1.38;
        group.add(head);

        const bag = new THREE.Mesh(this.shopperGeos.bag, this.bagMat);
        bag.position.set(0.32, 0.56, 0.08);
        bag.visible = hasBag === 1;
        group.add(bag);

        group.position.set(x, 0.18, z);
        this.scene.add(group);

        actor = {
          group,
          bag,
          x,
          z,
          tx: x,
          tz: z,
          phase: (id % 17) * 0.6
        };
        this.shopperActors.set(id, actor);
      } else {
        actor.tx = x;
        actor.tz = z;
        actor.bag.visible = hasBag === 1;
      }
    }

    // Clean up shoppers that left the city
    for (const [id, actor] of this.shopperActors.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(actor.group);
        this.shopperActors.delete(id);
      }
    }
  }

  // === GHOST PLACEMENT & SELECTION ===

  updateGhost(buildingId, slotIndex, gx, gz, isValid, rotation = 0) {
    if (!buildingId || slotIndex !== this.mySlotIndex) {
      if (this.ghostGroup) {
        this.scene.remove(this.ghostGroup);
        this.ghostGroup = null;
      }
      return;
    }

    const sig = `${buildingId}|${rotation}`;
    if (!this.ghostGroup || this.ghostGroup.userData.sig !== sig) {
      if (this.ghostGroup) this.scene.remove(this.ghostGroup);
      this.ghostGroup = buildTileModel(buildingId, 1, this.mats, rotation);
      this.ghostGroup.userData.sig = sig;
      this.scene.add(this.ghostGroup);
    }

    const mat = isValid ? this.ghostMatValid : this.ghostMatInvalid;
    this.ghostGroup.traverse((child) => {
      if (child.isMesh) {
        child.material = mat;
        child.castShadow = false;
      }
    });

    const pos = gridToWorld(slotIndex, gx, gz);
    this.ghostGroup.position.set(pos.x, 0.2, pos.z);
  }

  setSelectedTile(slotIndex, gx, gz) {
    if (slotIndex === null || gx === null || gz === null) {
      this.selectionRing.visible = false;
      return;
    }
    const pos = gridToWorld(slotIndex, gx, gz);
    this.selectionRing.position.set(pos.x, 0.34, pos.z);
    this.selectionRing.visible = true;
  }

  raycastGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    const grid = worldToGrid(hit.x, hit.z);
    return { world: hit, grid };
  }

  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    if (v.z > 1) return null; // behind camera
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  // === DYNAMIC DAY / SUNSET / NIGHT ATMOSPHERE & 60FPS ANIMATION ===

  updateAtmosphere() {
    // Map cityTime (0..24) to sun elevation
    const angle = ((this.cityTime - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);

    this.sunLight.position.set(sunX * 95, Math.max(12, sunY * 105), 48);

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.12) / 0.55, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.1) * 4.5, 0, 1);
    const nightFactor = 1 - dayFactor;

    // Smooth sky & fog transitions
    const dayTop = new THREE.Color('#1d4ed8');
    const nightTop = new THREE.Color('#070b18');
    const dayHorizon = new THREE.Color('#bae6fd');
    const sunsetHorizon = new THREE.Color('#fb923c');
    const nightHorizon = new THREE.Color('#172554');

    const topCol = nightTop.clone().lerp(dayTop, dayFactor);
    const horCol = nightHorizon
      .clone()
      .lerp(dayHorizon, dayFactor)
      .lerp(sunsetHorizon, sunsetFactor * 0.72);

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.horizonColor.value.copy(horCol);
    this.scene.fog.color.copy(horCol);

    // Sun & ambient intensities
    const sunColor = new THREE.Color('#fff7e6').lerp(new THREE.Color('#ff9d5c'), sunsetFactor * 0.75);
    this.sunLight.color.copy(sunColor);
    this.sunLight.intensity = 0.35 + dayFactor * 2.25;
    this.hemiLight.intensity = 0.35 + dayFactor * 0.6;

    // Night illumination for skyscrapers, interiors & streetlamps
    this.mats.skyscraper.emissiveIntensity = 0.25 + nightFactor * 1.15;
    this.mats.warmInterior.emissiveIntensity = 0.45 + nightFactor * 0.85;
    for (const bulb of this.streetLampBulbs) {
      bulb.emissiveIntensity = 0.1 + nightFactor * 1.9;
    }
  }

  render(dt) {
    this.elapsed += dt;
    this.updateAtmosphere();

    // Smoothly interpolate shoppers at 60fps
    const lerpAlpha = Math.min(1, dt * 6.5);
    for (const actor of this.shopperActors.values()) {
      const dx = actor.tx - actor.x;
      const dz = actor.tz - actor.z;
      const dist = Math.hypot(dx, dz);
      actor.x += dx * lerpAlpha;
      actor.z += dz * lerpAlpha;

      const bob = dist > 0.05 ? Math.abs(Math.sin(this.elapsed * 9.5 + actor.phase)) * 0.14 : 0;
      actor.group.position.set(actor.x, 0.18 + bob, actor.z);
      if (dist > 0.08) {
        actor.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    // Animate city traffic along grand avenues (skipping smoothly around central roundabout)
    for (const item of this.trafficCars) {
      const { mesh, lane, speed } = item;
      if (lane.axis === 'x') {
        mesh.position.x += lane.dir * speed * dt;
        if (Math.abs(mesh.position.x) < 11.2) {
          mesh.position.z = lane.fixed + (lane.fixed > 0 ? 4.4 : -4.4);
        } else {
          mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, lane.fixed, dt * 4);
        }
        if (mesh.position.x > 98) mesh.position.x = -98;
        if (mesh.position.x < -98) mesh.position.x = 98;
      } else {
        mesh.position.z += lane.dir * speed * dt;
        if (Math.abs(mesh.position.z) < 11.2) {
          mesh.position.x = lane.fixed + (lane.fixed > 0 ? 4.4 : -4.4);
        } else {
          mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, lane.fixed, dt * 4);
        }
        if (mesh.position.z > 98) mesh.position.z = -98;
        if (mesh.position.z < -98) mesh.position.z = 98;
      }
    }

    // Subtle fountain water jet shimmer
    for (let i = 0; i < this.waterJets.length; i++) {
      const jet = this.waterJets[i];
      const s = 0.88 + Math.sin(this.elapsed * 5.2 + i) * 0.14;
      jet.scale.set(1, s, 1);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
