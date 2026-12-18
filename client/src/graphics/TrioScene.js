import * as THREE from 'three';
import {
  TRIO_CARDS,
  getLinkedTrioNumbers,
  getTrioSeatTransforms
} from '@shared/trioCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { loadArtImage, drawCoverImage } from './ArtTextureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem,
  createCandleProp
} from './SceneAtmosphere.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createVelvetMatTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0, '#311b5e');
  grad.addColorStop(1, '#140b2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const a = Math.random() * 0.06;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCardBackMaterial() {
  const { canvas, ctx } = makeCanvas(256, 360);
  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.5, '#3b0764');
  grad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  // Gold ornamental frame
  drawRoundedRect(ctx, 14, 14, 228, 332, 18);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.stroke();

  drawRoundedRect(ctx, 26, 26, 204, 308, 12);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Center triple-diamond emblem
  ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
  ctx.beginPath();
  ctx.arc(128, 180, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fde047';
  ctx.font = '700 44px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TRÍO', 128, 172);

  ctx.fillStyle = '#e9d5ff';
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('ANDER GAMES', 128, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, metalness: 0.25 });
}

function createCardFrontMaterial(value) {
  const def = TRIO_CARDS[value] || TRIO_CARDS[1];
  const { canvas, ctx } = makeCanvas(256, 360);

  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, def.bg);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  drawRoundedRect(ctx, 12, 12, 232, 336, 18);
  ctx.strokeStyle = def.isGolden ? '#facc15' : def.color;
  ctx.lineWidth = def.isGolden ? 10 : 7;
  ctx.stroke();

  // Corner numbers
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 46px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(value), 28, 24);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(String(value), 228, 334);

  // Center medallion
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(128, 162, 66, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.emoji, 128, 152);

  ctx.fillStyle = def.isGolden ? '#fef08a' : '#f8fafc';
  ctx.font = '700 24px "Space Grotesk", sans-serif';
  ctx.fillText(def.name.toUpperCase(), 128, 244);

  // Spicy mode connected partners along bottom
  const linked = getLinkedTrioNumbers(value);
  ctx.fillStyle = def.isGolden ? '#facc15' : '#cbd5e1';
  ctx.font = '700 20px Inter, sans-serif';
  const footer = def.isGolden ? '👑 ¡GANA AL INSTANTE!' : `🌶️ ${linked.join(' · ')}`;
  ctx.fillText(footer, 128, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const artUrl = getGameArtUrl('trio', `trio_${value}`);
  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      const fx = 22;
      const fy = 66;
      const fw = 212;
      const fh = 148;
      ctx.save();
      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.clip();
      drawCoverImage(ctx, img, fx, fy, fw, fh);
      ctx.restore();

      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.strokeStyle = def.isGolden ? '#facc15' : def.color;
      ctx.lineWidth = 4;
      ctx.stroke();

      tex.needsUpdate = true;
    });
  }

  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: def.isGolden ? 0.16 : 0.25,
    metalness: def.isGolden ? 0.45 : 0.12
  });
}

function createTrioPlaqueTexture(name, handCount, trios, accentHex, isTurn) {
  const { canvas, ctx } = makeCanvas(512, 112);
  ctx.fillStyle = isTurn ? '#241547' : '#0b1120';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = isTurn ? '#facc15' : accentHex;
  ctx.lineWidth = isTurn ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 15), 22, 40);

  ctx.fillStyle = '#e9d5ff';
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`🃏 ${handCount}`, 488, 40);

  ctx.fillStyle = isTurn ? '#fde047' : accentHex;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isTurn ? '★ TURNO ACTIVO' : 'EN MESA', 22, 82);

  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'right';
  const trioTxt = trios.length > 0 ? `Tríos: ${trios.join(', ')}` : '0 Tríos';
  ctx.fillText(trioTxt, 488, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 3D PBR Tabletop Renderer for Trio (Nana) sharing the main WebGLRenderer & Camera.
 */
export class TrioScene {
  constructor(renderer, camera, sharedMats, envMap) {
    this.renderer = renderer;
    this.camera = camera;
    this.mats = sharedMats;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c091a');
    this.scene.fog = new THREE.FogExp2('#120c29', 0.0038);
    if (envMap) this.scene.environment = envMap;

    this.scene.add(
      createSkyDome({
        topColor: '#070414',
        midColor: '#1e1042',
        bottomColor: '#3b1557',
        stars: true
      })
    );
    this.particles = new AmbientParticleField(this.scene, {
      count: 100,
      color: 0xe879f9,
      size: 0.32,
      radius: 26,
      minY: 1.0,
      maxY: 15,
      driftY: 0.32,
      opacity: 0.65
    });
    this.sparkles = new SparkleBurstSystem(this.scene);
    this.candles = [];
    this.elapsed = 0;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const candle = createCandleProp(1.25);
      candle.position.set(Math.cos(a) * 14.5, 0.12, Math.sin(a) * 14.5);
      this.scene.add(candle);
      this.candles.push(candle);
    }

    this.cardGeo = new THREE.BoxGeometry(2.4, 0.09, 3.35);
    this.edgeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 });
    this.backMat = createCardBackMaterial();
    this.frontMats = {};
    for (let v = 1; v <= 12; v++) {
      this.frontMats[v] = createCardFrontMaterial(v);
    }

    this.centerGroup = new THREE.Group();
    this.seatsGroup = new THREE.Group();
    this.revealShowcaseGroup = new THREE.Group();
    this.scene.add(this.centerGroup, this.seatsGroup, this.revealShowcaseGroup);

    // Track animated center cards: index -> { mesh, targetFlip (0=down, PI=up), currentFlip, value }
    this.centerCardActors = new Map();
    this.seatPlaques = [];
    this.raycaster = new THREE.Raycaster();
    this.lastSeatsSig = '';
    this.lastCenterSig = '';
    this.lastShowcaseSig = '';

    this.setupLighting();
    this.buildCardTable();
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight('#f5f3ff', '#1e1b4b', 0.85));

    const key = new THREE.DirectionalLight('#fff7ed', 2.1);
    key.position.set(18, 42, 16);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const d = 34;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const purpleGlow = new THREE.PointLight('#c084fc', 38, 38, 1.5);
    purpleGlow.position.set(0, 15, 0);
    this.scene.add(purpleGlow);
  }

  buildCardTable() {
    const walnut = new THREE.Mesh(new THREE.BoxGeometry(76, 2.2, 76), this.mats.walnut);
    walnut.position.y = -1.1;
    walnut.receiveShadow = true;
    this.scene.add(walnut);

    // Octagonal brushed brass border around the velvet mat
    const rim = new THREE.Mesh(new THREE.TorusGeometry(13.2, 0.38, 12, 8), this.mats.brass);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 8;
    rim.position.y = 0.22;
    rim.castShadow = true;
    this.scene.add(rim);

    const velvetMat = new THREE.MeshStandardMaterial({
      map: createVelvetMatTexture(),
      roughness: 0.9,
      metalness: 0.04
    });
    const matDisc = new THREE.Mesh(new THREE.CylinderGeometry(12.8, 12.9, 0.22, 8), velvetMat);
    matDisc.rotation.y = Math.PI / 8;
    matDisc.position.y = 0.04;
    matDisc.receiveShadow = true;
    this.scene.add(matDisc);
  }

  createCardMesh(value = null) {
    // BoxGeometry material faces: [+X, -X, +Y (TOP = BACK when flip=0), -Y (BOTTOM = FRONT when flipped PI!), +Z, -Z]
    const front = value ? this.frontMats[value] : this.backMat;
    const mats = [this.edgeMat, this.edgeMat, this.backMat, front, this.edgeMat, this.edgeMat];
    const mesh = new THREE.Mesh(this.cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  syncState(state) {
    if (!state || state.gameType !== 'trio') return;

    this.syncCenterCards(state.center || []);
    this.syncSeats(state);
    this.syncHandRevealsShowcase(state);
  }

  syncCenterCards(center) {
    const count = center.length;
    const cols = count <= 6 ? 3 : count <= 9 ? 3 : count <= 12 ? 4 : 5;
    const rows = Math.ceil(count / cols);

    const aliveIndices = new Set();

    center.forEach((slot, idx) => {
      if (!slot) {
        const existing = this.centerCardActors.get(idx);
        if (existing) {
          this.centerGroup.remove(existing.mesh);
          this.centerCardActors.delete(idx);
        }
        return;
      }

      aliveIndices.add(idx);
      let actor = this.centerCardActors.get(idx);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - (cols - 1) / 2) * 3.15;
      const z = (row - (rows - 1) / 2) * 4.05;

      if (!actor) {
        const mesh = this.createCardMesh(slot.revealed ? slot.value : null);
        mesh.position.set(x, 0.24, z);
        mesh.userData = { isCenterCard: true, centerIndex: idx };
        this.centerGroup.add(mesh);
        actor = { mesh, currentFlip: 0, targetFlip: 0, value: slot.value || null };
        this.centerCardActors.set(idx, actor);
      } else {
        actor.mesh.position.x = x;
        actor.mesh.position.z = z;
      }

      if (slot.revealed && slot.value) {
        actor.value = slot.value;
        actor.mesh.material[3] = this.frontMats[slot.value];
        actor.targetFlip = Math.PI;
      } else {
        actor.targetFlip = 0;
      }
    });

    for (const [idx, actor] of this.centerCardActors.entries()) {
      if (!aliveIndices.has(idx)) {
        this.centerGroup.remove(actor.mesh);
        this.centerCardActors.delete(idx);
      }
    }
  }

  syncSeats(state) {
    const players = state.players || [];
    const sig = JSON.stringify(
      players.map((p) => [p.name, p.handCount, p.trios, p.color, p.seatIndex === state.turnIndex && state.phase !== 'finished'])
    );
    if (sig === this.lastSeatsSig) return;
    this.lastSeatsSig = sig;

    this.seatsGroup.clear();
    const transforms = getTrioSeatTransforms(players.length);

    players.forEach((p, idx) => {
      const tr = transforms[idx];
      if (!tr) return;
      const isTurn = idx === state.turnIndex && state.phase !== 'lobby' && state.phase !== 'finished';

      const seatGroup = new THREE.Group();
      seatGroup.position.set(tr.x, 0, tr.z);
      seatGroup.rotation.y = tr.rotY;

      // Glowing seat mat bar
      const barMat = new THREE.MeshStandardMaterial({
        color: isTurn ? '#facc15' : p.color,
        emissive: isTurn ? '#facc15' : p.color,
        emissiveIntensity: isTurn ? 0.6 : 0.18,
        roughness: 0.35
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.26, 3.8), barMat);
      bar.position.y = 0.13;
      bar.receiveShadow = true;
      seatGroup.add(bar);

      // Nameplate
      const tex = createTrioPlaqueTexture(p.name, p.handCount, p.trios || [], p.color, isTurn);
      const plateMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.45,
        roughness: 0.3
      });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.5, 0.2), plateMat);
      plate.position.set(0, 1.15, 2.05);
      plate.rotation.x = -0.35;
      seatGroup.add(plate);

      // 3D Fanned Card Backs showing remaining hand size
      const visCards = Math.min(p.handCount || 0, 11);
      for (let c = 0; c < visCards; c++) {
        const offset = c - (visCards - 1) / 2;
        const card = this.createCardMesh(null);
        card.scale.set(0.58, 1, 0.58);
        card.position.set(offset * 0.65, 0.95, 0.1);
        card.rotation.x = Math.PI * 0.42;
        card.rotation.z = -offset * 0.05;
        seatGroup.add(card);
      }

      // 3D Collected Trios fanned proudly face-up next to the player!
      (p.trios || []).forEach((trioVal, tIdx) => {
        const tGroup = new THREE.Group();
        tGroup.position.set(-3.4 + tIdx * 2.2, 0.34, -1.65);
        for (let k = 0; k < 3; k++) {
          const c = this.createCardMesh(trioVal);
          c.scale.set(0.55, 1, 0.55);
          c.rotation.z = Math.PI; // face-up!
          c.position.set((k - 1) * 0.28, k * 0.06, (k - 1) * 0.14);
          tGroup.add(c);
        }
        seatGroup.add(tGroup);
      });

      this.seatsGroup.add(seatGroup);
    });
  }

  syncHandRevealsShowcase(state) {
    const handRevs = (state.turnReveals || []).filter((r) => r.source === 'hand');
    const sig = JSON.stringify(handRevs);
    if (sig === this.lastShowcaseSig) return;
    this.lastShowcaseSig = sig;

    this.revealShowcaseGroup.clear();
    if (handRevs.length === 0) return;

    const transforms = getTrioSeatTransforms((state.players || []).length);
    handRevs.forEach((rev, i) => {
      const tr = transforms[rev.targetSeat];
      if (!tr) return;
      const card = this.createCardMesh(rev.value);
      // Place slightly inward toward the center table from that player's seat, tilted dramatically face-up!
      const inward = 0.66 - i * 0.04;
      card.position.set(tr.x * inward + (i - 0.5) * 0.8, 1.55, tr.z * inward);
      card.rotation.y = tr.rotY;
      card.rotation.z = Math.PI; // face-up
      card.rotation.x = -0.32;
      this.revealShowcaseGroup.add(card);
    });
  }

  /**
   * Raycast a screen tap/click against face-down 3D center cards on the velvet mat.
   * Returns centerIndex or null.
   */
  pickCenterCard(clientX, clientY, domElement) {
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = Array.from(this.centerCardActors.values()).map((a) => a.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hit = hits[0].object;
    return typeof hit.userData?.centerIndex === 'number' ? hit.userData.centerIndex : null;
  }

  triggerCelebration() {
    this.sparkles?.burst(new THREE.Vector3(0, 2.2, 0), [0xfacc15, 0xc084fc, 0xf472b6, 0x38bdf8], 32);
  }

  render(dt) {
    this.elapsed += dt;
    // Smooth 3D mid-air card flip animation!
    for (const actor of this.centerCardActors.values()) {
      const diff = actor.targetFlip - actor.currentFlip;
      if (Math.abs(diff) > 0.01) {
        actor.currentFlip += diff * Math.min(1, dt * 11);
      } else {
        actor.currentFlip = actor.targetFlip;
      }
      actor.mesh.rotation.z = actor.currentFlip;
      // Lift smoothly off the velvet table mid-flip!
      const lift = Math.sin(actor.currentFlip) * 1.85;
      actor.mesh.position.y = 0.24 + lift + (actor.targetFlip > 1 ? 0.14 : 0);
    }

    for (let i = 0; i < this.candles.length; i++) {
      const fl = this.candles[i].userData.flame;
      if (fl) {
        const s = 0.92 + Math.sin(this.elapsed * 11 + i * 1.7) * 0.14;
        fl.scale.set(s, 0.88 + Math.cos(this.elapsed * 9 + i) * 0.18, s);
      }
    }

    this.particles?.update(dt);
    this.sparkles?.update(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
