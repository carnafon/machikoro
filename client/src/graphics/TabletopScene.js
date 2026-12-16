import * as THREE from 'three';
import {
  SEAT_LAYOUTS,
  getEstablishmentSlotLocal,
  getLandmarkSlotLocal,
  seatLocalToWorld
} from '@shared/boardLayout.js';
import {
  createTabletopEnvironmentMap,
  createTabletopMaterials,
  createDieFaceMaterials,
  createNameplateTexture
} from './ProceduralTextures.js';
import {
  buildEstablishmentMiniature,
  buildLandmarkMiniature
} from './MiniatureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem
} from './SceneAtmosphere.js';

// Exact Euler rotations so BoxGeometry (+X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5) shows target value on TOP (+Y)
const DIE_TOP_ROTATIONS = {
  1: new THREE.Euler(0, 0, 0),
  2: new THREE.Euler(-Math.PI / 2, 0, 0),
  3: new THREE.Euler(0, 0, Math.PI / 2),
  4: new THREE.Euler(0, 0, -Math.PI / 2),
  5: new THREE.Euler(Math.PI / 2, 0, 0),
  6: new THREE.Euler(Math.PI, 0, 0)
};

export class TabletopScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.qualityMode = 'high';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1220');
    this.scene.fog = new THREE.FogExp2('#111c33', 0.0036);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.6, 360);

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
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.environment = createTabletopEnvironmentMap(this.renderer);
    this.mats = createTabletopMaterials();
    this.dieMats = createDieFaceMaterials();

    // Atmospheric Bilbao Ría twilight sky + warm golden sparks + celebration bursts
    this.scene.add(
      createSkyDome({
        topColor: '#071022',
        midColor: '#162d4e',
        bottomColor: '#482032',
        stars: true,
        sunColor: 'rgba(251, 191, 36, 0.48)',
        sunY: 0.2
      })
    );
    this.particles = new AmbientParticleField(this.scene, {
      count: 90,
      color: 0xfbbf24,
      size: 0.34,
      radius: 36,
      minY: 1.5,
      maxY: 18,
      driftY: 0.25,
      opacity: 0.55
    });
    this.sparkles = new SparkleBurstSystem(this.scene);

    // Scene collections
    this.seatVisuals = []; // Up to 5 Bilbao district player boards
    this.diceMeshes = [];
    this.diceAnim = null;
    this.flyingCoins = [];
    this.poppingMeshes = [];
    this.spinningWheels = [];
    this.elapsed = 0;

    this.setupLighting();
    this.buildDeluxeTabletop();
    this.buildDice();
    this.buildPlayerBoards();

    window.addEventListener('resize', () => this.onResize());
  }

  setQuality(mode) {
    this.qualityMode = mode;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'perf' ? 1.15 : 2));
    this.renderer.shadowMap.enabled = mode !== 'perf';
    this.onResize();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setupLighting() {
    const hemi = new THREE.HemisphereLight('#fff7ed', '#1e293b', 0.78);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5e0', 2.25);
    keyLight.position.set(24, 48, 22);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 140;
    const d = 42;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    // Warm overhead spot illuminating the central dice arena
    const arenaSpot = new THREE.PointLight('#fde68a', 45, 36, 1.5);
    arenaSpot.position.set(0, 14, 0);
    this.scene.add(arenaSpot);

    const rimLight = new THREE.DirectionalLight('#60a5fa', 0.65);
    rimLight.position.set(-32, 26, -28);
    this.scene.add(rimLight);
  }

  buildDeluxeTabletop() {
    // Huge lacquered walnut tabletop surface (spacious for 5-player Bilbao pentagon!)
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(104, 2.2, 104), this.mats.walnut);
    tableTop.position.y = -1.1;
    tableTop.receiveShadow = true;
    this.scene.add(tableTop);

    // Brass perimeter inlay frame
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(11.3, 0.42, 14, 48), this.mats.brass);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.28;
    outerRim.castShadow = true;
    this.scene.add(outerRim);

    // Sunken Ría de Bilbao Felt Central Dice Arena (rotated so MACHI BILBAO reads horizontally)
    const feltDisc = new THREE.Mesh(new THREE.CylinderGeometry(11.1, 11.1, 0.24, 48), this.mats.felt);
    feltDisc.position.y = 0.04;
    feltDisc.rotation.y = Math.PI / 2;
    feltDisc.receiveShadow = true;
    this.scene.add(feltDisc);

    // Subtle shimmering Ría de Bilbao water channel ring encircling the dice arena
    const riaRing = new THREE.Mesh(new THREE.RingGeometry(11.4, 12.15, 48), this.mats.water);
    riaRing.rotation.x = -Math.PI / 2;
    riaRing.position.y = 0.05;
    this.scene.add(riaRing);

    // Decorative Bank Gold Coin Vault sitting beside the arena rim
    const vaultGroup = new THREE.Group();
    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 18);
    for (let s = 0; s < 4; s++) {
      const angle = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const sx = Math.cos(angle) * 13.0;
      const sz = Math.sin(angle) * 13.0;
      for (let h = 0; h < 6; h++) {
        const c = new THREE.Mesh(coinGeo, this.mats.goldCoin);
        c.position.set(sx, 0.08 + h * 0.13, sz);
        c.castShadow = true;
        vaultGroup.add(c);
      }
    }
    this.scene.add(vaultGroup);
  }

  buildDice() {
    const dieGeo = new THREE.BoxGeometry(2.15, 2.15, 2.15);
    for (let i = 0; i < 2; i++) {
      const die = new THREE.Mesh(dieGeo, this.dieMats);
      die.castShadow = true;
      die.receiveShadow = true;
      die.position.set(i === 0 ? -1.8 : 1.8, 1.24, 0);
      die.visible = i === 0;
      this.scene.add(die);
      this.diceMeshes.push(die);
    }

    // Subtle glowing ring under dice when a roll lands
    const ringGeo = new THREE.RingGeometry(4.2, 4.65, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.diceHalo = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.0, side: THREE.DoubleSide })
    );
    this.diceHalo.position.y = 0.2;
    this.scene.add(this.diceHalo);
  }

  buildPlayerBoards() {
    for (const seat of SEAT_LAYOUTS) {
      const group = new THREE.Group();
      group.position.set(seat.x, 0, seat.z);
      group.rotation.y = seat.rotY;

      // Wooden beveled board frame
      const frameMat = new THREE.MeshStandardMaterial({
        color: seat.defaultColor,
        emissive: seat.defaultColor,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.35
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.42, 11.4), frameMat);
      frame.position.y = 0.21;
      frame.receiveShadow = true;
      frame.castShadow = true;
      group.add(frame);

      // Scenic coastal town mat surface
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(16.9, 0.14, 10.5), this.mats.townBoard);
      matMesh.position.y = 0.44;
      matMesh.receiveShadow = true;
      group.add(matMesh);

      // 3 Empty Golden Landmark Pedestal Markers (so players see progress toward 3/3!)
      for (let i = 0; i < 3; i++) {
        const slot = getLandmarkSlotLocal(i);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.55, 0.08, 24), this.mats.brass);
        pad.position.set(slot.x, 0.54, slot.z);
        pad.receiveShadow = true;
        group.add(pad);
      }

      // Dynamic angled Nameplate standing at the back edge of the Bilbao district board
      const initTex = createNameplateTexture(seat.label, 5, 0, seat.defaultColor, false, seat.label);
      const plateMat = new THREE.MeshStandardMaterial({
        map: initTex,
        emissive: '#ffffff',
        emissiveMap: initTex,
        emissiveIntensity: 0.42,
        roughness: 0.3
      });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.0, 0.24), plateMat);
      plate.position.set(0, 1.5, 5.55);
      plate.rotation.x = -0.35;
      plate.castShadow = true;
      group.add(plate);

      const estContainer = new THREE.Group();
      estContainer.position.y = 0.51;
      group.add(estContainer);

      const lmContainer = new THREE.Group();
      lmContainer.position.y = 0.51;
      group.add(lmContainer);

      const coinContainer = new THREE.Group();
      coinContainer.position.set(7.4, 0.52, -3.2);
      group.add(coinContainer);

      this.scene.add(group);
      this.seatVisuals.push({
        seatIndex: seat.seatIndex,
        districtLabel: seat.label,
        group,
        frameMat,
        plateMat,
        estContainer,
        lmContainer,
        coinContainer,
        lastPlateSig: '',
        lastTownSig: '',
        lastCoinCount: -1
      });
    }
  }

  // === SYNC FULL STATE & ANIMATE EVENTS ===

  syncState(gameState) {
    if (!gameState) return;
    this.spinningWheels = [];

    const activeSeat = gameState.phase !== 'lobby' && gameState.phase !== 'finished' ? gameState.turnIndex : -1;

    this.seatVisuals.forEach((vis, idx) => {
      const player = gameState.players[idx];
      vis.group.visible = Boolean(player);
      if (!player) return;

      const isTurn = idx === activeSeat;
      vis.frameMat.color.set(isTurn ? '#facc15' : player.color);
      vis.frameMat.emissive.set(isTurn ? '#facc15' : player.color);
      vis.frameMat.emissiveIntensity = isTurn ? 0.65 : 0.16;

      // Update Nameplate texture only when changed
      const plateSig = `${player.name}|${player.coins}|${player.landmarks.length}|${player.color}|${isTurn}`;
      if (vis.lastPlateSig !== plateSig) {
        vis.lastPlateSig = plateSig;
        const tex = createNameplateTexture(
          player.name,
          player.coins,
          player.landmarks.length,
          player.color,
          isTurn,
          vis.districtLabel
        );
        if (vis.plateMat.map) vis.plateMat.map.dispose();
        vis.plateMat.map = tex;
        vis.plateMat.emissiveMap = tex;
        vis.plateMat.needsUpdate = true;
      }

      // Rebuild miniature town only when cards change
      const estEntries = Object.entries(player.establishments || {}).sort(([a], [b]) => a.localeCompare(b));
      const townSig = JSON.stringify(estEntries) + '|' + JSON.stringify(player.landmarks || []);
      if (vis.lastTownSig !== townSig) {
        vis.lastTownSig = townSig;

        vis.estContainer.clear();
        estEntries.forEach(([cardId, count], slotIdx) => {
          const pos = getEstablishmentSlotLocal(slotIdx);
          const mini = buildEstablishmentMiniature(cardId, count, this.mats);
          mini.position.set(pos.x, 0, pos.z);
          mini.scale.setScalar(0.01);
          this.poppingMeshes.push({ mesh: mini, progress: 0 });
          vis.estContainer.add(mini);
        });

        vis.lmContainer.clear();
        (player.landmarks || []).forEach((lmId, lmIdx) => {
          const pos = getLandmarkSlotLocal(lmIdx);
          const mini = buildLandmarkMiniature(lmId, this.mats);
          mini.position.set(pos.x, 0, pos.z);
          mini.scale.setScalar(0.01);
          this.poppingMeshes.push({ mesh: mini, progress: 0 });
          vis.lmContainer.add(mini);
        });
      }

      // Collect spinning wheels for animation
      vis.lmContainer.traverse((obj) => {
        if (obj.userData?.spinWheel) this.spinningWheels.push(obj);
      });

      // Update visual 3D gold coin stacks on the player's board
      if (vis.lastCoinCount !== player.coins) {
        vis.lastCoinCount = player.coins;
        vis.coinContainer.clear();
        const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 14);
        const visibleCoins = Math.min(player.coins, 36);
        for (let c = 0; c < visibleCoins; c++) {
          const stack = Math.floor(c / 10);
          const level = c % 10;
          const mesh = new THREE.Mesh(coinGeo, this.mats.goldCoin);
          mesh.position.set(-stack * 0.95, 0.06 + level * 0.12, (stack % 2) * 0.55);
          mesh.castShadow = this.qualityMode === 'high';
          vis.coinContainer.add(mesh);
        }
      }
    });
  }

  triggerDiceRoll(diceValues) {
    const count = diceValues.length;
    const states = [];

    for (let i = 0; i < 2; i++) {
      const die = this.diceMeshes[i];
      if (i >= count) {
        die.visible = false;
        continue;
      }
      die.visible = true;
      const val = diceValues[i];
      const endX = count === 1 ? 0 : i === 0 ? -2.2 + (Math.random() - 0.5) * 0.7 : 2.2 + (Math.random() - 0.5) * 0.7;
      const endZ = (Math.random() - 0.5) * 2.4;

      const targetEuler = DIE_TOP_ROTATIONS[val] || DIE_TOP_ROTATIONS[1];
      const randomYaw = (Math.random() - 0.5) * 0.7;
      const targetQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(targetEuler.x, targetEuler.y + randomYaw, targetEuler.z, 'YXZ')
      );

      states.push({
        die,
        startPos: new THREE.Vector3(endX * 2.2, 8.8 + i * 1.4, endZ + 5.5),
        endPos: new THREE.Vector3(endX, 1.24, endZ),
        spinAxis: new THREE.Vector3(1 + Math.random(), 0.7 + Math.random(), 1 + Math.random()).normalize(),
        targetQuat
      });
    }

    this.diceAnim = { t: 0, duration: 1.05, states };
    this.diceHalo.material.opacity = 0.85;
  }

  spawnCoinTransfer(fromSeat, toSeat, amount) {
    const getPos = (seat) => {
      if (seat < 0) return new THREE.Vector3(0, 1.2, 0);
      const w = seatLocalToWorld(seat, 6.5, -2.5);
      return new THREE.Vector3(w.x, 1.4, w.z);
    };

    const start = getPos(fromSeat);
    const end = getPos(toSeat);
    const visualCount = Math.min(8, Math.max(1, amount));
    const coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16);

    for (let i = 0; i < visualCount; i++) {
      const mesh = new THREE.Mesh(coinGeo, this.mats.goldCoin);
      mesh.position.copy(start);
      this.scene.add(mesh);
      this.flyingCoins.push({
        mesh,
        start: start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2)),
        end: end.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2)),
        delay: i * 0.06,
        t: 0,
        duration: 0.78
      });
    }
  }

  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  render(dt) {
    this.elapsed += dt;

    // 1. Animate 3D Dice Bounce & Settle
    if (this.diceAnim) {
      this.diceAnim.t += dt;
      const p = Math.min(1, this.diceAnim.t / this.diceAnim.duration);
      const easeOut = 1 - Math.pow(1 - p, 3);

      for (const s of this.diceAnim.states) {
        s.die.position.lerpVectors(s.startPos, s.endPos, easeOut);
        // Realistic damped bounce curve
        const bounce = Math.abs(Math.sin(p * Math.PI * 3.0)) * Math.pow(1 - p, 1.9) * 4.2;
        s.die.position.y = s.endPos.y + (1 - easeOut) * (s.startPos.y - s.endPos.y) + bounce;

        if (p < 0.72) {
          s.die.rotateOnAxis(s.spinAxis, dt * (15 * (1 - p * 0.8)));
        } else {
          s.die.quaternion.slerp(s.targetQuat, Math.min(1, dt * 18));
        }
      }

      if (p >= 1) {
        for (const s of this.diceAnim.states) {
          s.die.position.copy(s.endPos);
          s.die.quaternion.copy(s.targetQuat);
        }
        this.sparkles?.burst(new THREE.Vector3(0, 1.8, 0), [0xe11d48, 0xfacc15, 0x38bdf8], 16);
        this.diceAnim = null;
      }
    }

    if (this.diceHalo.material.opacity > 0.01) {
      this.diceHalo.material.opacity = Math.max(0, this.diceHalo.material.opacity - dt * 0.55);
      const scale = 1 + (1 - this.diceHalo.material.opacity) * 0.35;
      this.diceHalo.scale.set(scale, 1, scale);
    }

    // 2. Animate Flying 3D Gold Coins
    for (let i = this.flyingCoins.length - 1; i >= 0; i--) {
      const c = this.flyingCoins[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.t += dt;
      const p = Math.min(1, c.t / c.duration);
      c.mesh.position.lerpVectors(c.start, c.end, p);
      c.mesh.position.y += Math.sin(p * Math.PI) * 6.8;
      c.mesh.rotation.x += dt * 11;
      c.mesh.rotation.z += dt * 7;

      if (p >= 1) {
        this.scene.remove(c.mesh);
        this.flyingCoins.splice(i, 1);
      }
    }

    // 3. Spring pop-in animation for newly constructed buildings & landmarks
    for (let i = this.poppingMeshes.length - 1; i >= 0; i--) {
      const item = this.poppingMeshes[i];
      item.progress = Math.min(1, item.progress + dt * 3.4);
      const t = item.progress;
      // Overshoot spring curve
      const scale = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 2.2);
      item.mesh.scale.setScalar(Math.max(0.01, scale));
      if (t >= 1) this.poppingMeshes.splice(i, 1);
    }

    // 4. Spin Ferris Wheels on Amusement Park Landmarks
    for (const w of this.spinningWheels) {
      w.rotation.z += dt * 0.45;
    }

    this.particles?.update(dt);
    this.sparkles?.update(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
