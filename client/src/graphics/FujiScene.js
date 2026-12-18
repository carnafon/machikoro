import * as THREE from 'three';
import {
  FUJI_DECK_COUNTS,
  getFujiCardStyle,
  getFujiSeatTransforms
} from '@shared/fujiCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { loadArtImage, drawCoverImage } from './ArtTextureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem,
  createJapaneseLantern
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

function createFujiMatTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, '#5a1622');
  grad.addColorStop(0.65, '#1d1c3a');
  grad.addColorStop(1, '#0d1024');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Stylized Golden Rising Sun behind Mount Fuji
  ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
  ctx.beginPath();
  ctx.arc(256, 232, 92, 0, Math.PI * 2);
  ctx.fill();

  // Mount Fuji silhouette
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.beginPath();
  ctx.moveTo(96, 336);
  ctx.lineTo(222, 188);
  ctx.lineTo(290, 188);
  ctx.lineTo(416, 336);
  ctx.closePath();
  ctx.fill();

  // Snow cap on Mount Fuji
  ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
  ctx.beginPath();
  ctx.moveTo(192, 224);
  ctx.lineTo(222, 188);
  ctx.lineTo(290, 188);
  ctx.lineTo(320, 224);
  ctx.lineTo(286, 216);
  ctx.lineTo(256, 232);
  ctx.lineTo(226, 216);
  ctx.closePath();
  ctx.fill();

  // Gold decorative perimeter rings
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 228, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
  ctx.font = '700 28px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FUJI FLUSH', 256, 386);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFujiBackMaterial() {
  const { canvas, ctx } = makeCanvas(256, 360);
  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, '#7f1d1d');
  grad.addColorStop(0.5, '#1e1b4b');
  grad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  drawRoundedRect(ctx, 14, 14, 228, 332, 18);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.font = '68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🗻', 128, 150);

  ctx.font = '700 32px "Space Grotesk", sans-serif';
  ctx.fillText('FUJI FLUSH', 128, 226);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, metalness: 0.22 });
}

function createFujiFrontMaterial(value) {
  const st = getFujiCardStyle(value);
  const copies = FUJI_DECK_COUNTS[value] || 1;
  const { canvas, ctx } = makeCanvas(256, 360);

  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, st.bg);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  drawRoundedRect(ctx, 12, 12, 232, 336, 18);
  ctx.strokeStyle = st.border;
  ctx.lineWidth = value >= 16 ? 10 : 7;
  ctx.stroke();

  // Corner numbers
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 48px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(value), 26, 22);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(String(value), 230, 336);

  // Center dramatic circle + giant value
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(128, 165, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(st.emoji, 128, 134);

  ctx.fillStyle = value >= 16 ? '#fef08a' : '#ffffff';
  ctx.font = '700 62px "Space Grotesk", sans-serif';
  ctx.fillText(String(value), 128, 206);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.fillText(st.title || '', 128, 256);

  ctx.fillStyle = st.color;
  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillText(`${st.tier.toUpperCase()} · ×${copies}`, 128, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const artUrl = getGameArtUrl('fuji', `fuji_${value}`);
  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      const fx = 20;
      const fy = 66;
      const fw = 216;
      const fh = 166;
      ctx.save();
      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.clip();
      drawCoverImage(ctx, img, fx, fy, fw, fh);

      // Subtle bottom contrast strip inside frame for big card value
      const scrim = ctx.createLinearGradient(0, fy + fh - 48, 0, fy + fh);
      scrim.addColorStop(0, 'rgba(9, 13, 22, 0)');
      scrim.addColorStop(1, 'rgba(9, 13, 22, 0.82)');
      ctx.fillStyle = scrim;
      ctx.fillRect(fx, fy + fh - 48, fw, 48);
      ctx.restore();

      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Crisp centered card strength number over lower art rim
      ctx.save();
      ctx.fillStyle = value >= 16 ? '#fef08a' : '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.92)';
      ctx.shadowBlur = 8;
      ctx.font = '800 42px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(value), 128, fy + fh - 21);
      ctx.restore();

      tex.needsUpdate = true;
    });
  }

  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: value >= 16 ? 0.16 : 0.25,
    metalness: value >= 16 ? 0.45 : 0.12
  });
}

function createStrengthBadge(value, count, total) {
  const { canvas, ctx } = makeCanvas(220, 76);
  drawRoundedRect(ctx, 4, 4, 212, 68, 18);
  ctx.fillStyle = count > 1 ? 'rgba(217, 119, 6, 0.95)' : 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = count > 1 ? '#fef08a' : '#38bdf8';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(count > 1 ? `🔥 ×${count} = ${total}` : `Fuerza ${total}`, 110, 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFujiPlaqueTexture(name, handCount, accentHex, isTurn) {
  const { canvas, ctx } = makeCanvas(512, 112);
  ctx.fillStyle = isTurn ? '#3a1420' : '#0b1120';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = isTurn ? '#facc15' : accentHex;
  ctx.lineWidth = isTurn ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 15), 22, 40);

  ctx.fillStyle = handCount === 0 ? '#f87171' : '#fde047';
  ctx.font = '700 32px "Space Grotesk", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(handCount === 0 ? '🚨 0 CARTAS' : `🃏 ${handCount}`, 488, 40);

  ctx.fillStyle = isTurn ? '#fde047' : accentHex;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isTurn ? '★ TURNO ACTIVO' : 'FUJI FLUSH', 22, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D PBR Tabletop Renderer for Fuji Flush (up to 8 players, alliance energy beams & flush animations).
 */
export class FujiScene {
  constructor(renderer, camera, sharedMats, envMap) {
    this.renderer = renderer;
    this.camera = camera;
    this.mats = sharedMats;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#120a14');
    this.scene.fog = new THREE.FogExp2('#1c0d1b', 0.0036);
    if (envMap) this.scene.environment = envMap;

    this.scene.add(
      createSkyDome({
        topColor: '#0e0a1f',
        midColor: '#3b1028',
        bottomColor: '#7c1d2e',
        stars: true,
        sunColor: 'rgba(251, 113, 133, 0.55)',
        sunY: 0.22
      })
    );
    // Falling Sakura Petals in 3D!
    this.sakura = new AmbientParticleField(this.scene, {
      count: 130,
      color: 0xf9a8d4,
      size: 0.38,
      radius: 28,
      minY: 0.4,
      maxY: 16,
      driftY: -0.65,
      driftX: 0.45,
      opacity: 0.8
    });
    this.sparkles = new SparkleBurstSystem(this.scene);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const lantern = createJapaneseLantern();
      lantern.position.set(Math.cos(a) * 16.4, 0.12, Math.sin(a) * 16.4);
      this.scene.add(lantern);
    }

    this.cardGeo = new THREE.BoxGeometry(2.7, 0.09, 3.75);
    this.edgeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 });
    this.backMat = createFujiBackMaterial();
    this.frontMats = {};
    for (let v = 2; v <= 20; v++) {
      this.frontMats[v] = createFujiFrontMaterial(v);
    }

    this.pilesGroup = new THREE.Group();
    this.seatsGroup = new THREE.Group();
    this.beamsGroup = new THREE.Group();
    this.scene.add(this.pilesGroup, this.seatsGroup, this.beamsGroup);

    this.flyingCards = [];
    this.lastStateSig = '';
    this.lastPilesSig = '';
    this.lastPlayerCount = 5;

    this.setupLighting();
    this.buildFujiTable();
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight('#fff1f2', '#1e1b4b', 0.85));

    const key = new THREE.DirectionalLight('#fff7ed', 2.2);
    key.position.set(20, 44, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const d = 36;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const sunGlow = new THREE.PointLight('#fb923c', 40, 40, 1.5);
    sunGlow.position.set(0, 15, 0);
    this.scene.add(sunGlow);
  }

  buildFujiTable() {
    const walnut = new THREE.Mesh(new THREE.BoxGeometry(82, 2.2, 82), this.mats.walnut);
    walnut.position.y = -1.1;
    walnut.receiveShadow = true;
    this.scene.add(walnut);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.4, 14, 48), this.mats.brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.24;
    rim.castShadow = true;
    this.scene.add(rim);

    const matDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(13.3, 13.4, 0.22, 48),
      new THREE.MeshStandardMaterial({ map: createFujiMatTexture(), roughness: 0.88, metalness: 0.04 })
    );
    matDisc.position.y = 0.04;
    matDisc.receiveShadow = true;
    this.scene.add(matDisc);
  }

  createCardMesh(value = null) {
    // Top face (+Y) = front when value provided, else back
    const top = value ? this.frontMats[value] : this.backMat;
    const mats = [this.edgeMat, this.edgeMat, top, this.backMat, this.edgeMat, this.edgeMat];
    const mesh = new THREE.Mesh(this.cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  syncState(state) {
    if (!state || state.gameType !== 'fujiflush') return;
    const players = state.players || [];
    this.lastPlayerCount = players.length || 5;

    // 1. Update Center Draw & Discard Piles
    const pSig = `${state.drawCount}|${state.discardCount}|${state.topDiscard}`;
    if (pSig !== this.lastPilesSig) {
      this.lastPilesSig = pSig;
      this.pilesGroup.clear();

      // Draw Pile (height proportional to drawCount)
      if (state.drawCount > 0) {
        const h = Math.max(0.18, Math.min(2.2, state.drawCount * 0.032));
        const stack = new THREE.Mesh(
          new THREE.BoxGeometry(2.7, h, 3.75),
          [this.edgeMat, this.edgeMat, this.backMat, this.backMat, this.edgeMat, this.edgeMat]
        );
        stack.position.set(-2.1, 0.18 + h / 2, 0);
        stack.castShadow = true;
        this.pilesGroup.add(stack);
      }

      // Discard Pile (shows latest flushed/discarded card face-up!)
      if (state.discardCount > 0 && state.topDiscard) {
        const h = Math.max(0.16, Math.min(1.8, state.discardCount * 0.025));
        const disc = new THREE.Mesh(
          new THREE.BoxGeometry(2.7, h, 3.75),
          [this.edgeMat, this.edgeMat, this.frontMats[state.topDiscard] || this.backMat, this.backMat, this.edgeMat, this.edgeMat]
        );
        disc.position.set(2.1, 0.18 + h / 2, 0);
        disc.rotation.y = 0.12;
        disc.castShadow = true;
        this.pilesGroup.add(disc);
      }
    }

    // 2. Update Seats, Active Face-Up Cards & Alliance Beams
    const sSig = JSON.stringify(
      players.map((p) => [p.name, p.handCount, p.playedValue, p.groupCount, p.groupTotal, p.seatIndex === state.turnIndex && state.phase !== 'finished'])
    );
    if (sSig === this.lastStateSig) return;
    this.lastStateSig = sSig;

    this.seatsGroup.clear();
    this.beamsGroup.clear();

    const transforms = getFujiSeatTransforms(players.length);
    const activeCardPositionsByValue = new Map();

    players.forEach((p, idx) => {
      const tr = transforms[idx];
      if (!tr) return;
      const isTurn = idx === state.turnIndex && state.phase !== 'lobby' && state.phase !== 'finished';

      const seatGroup = new THREE.Group();
      seatGroup.position.set(tr.x, 0, tr.z);
      seatGroup.rotation.y = tr.rotY;

      // Seat highlight bar
      const barMat = new THREE.MeshStandardMaterial({
        color: isTurn ? '#facc15' : p.color,
        emissive: isTurn ? '#facc15' : p.color,
        emissiveIntensity: isTurn ? 0.65 : 0.18,
        roughness: 0.35
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.26, 3.4), barMat);
      bar.position.y = 0.13;
      bar.receiveShadow = true;
      seatGroup.add(bar);

      // Nameplate
      const tex = createFujiPlaqueTexture(p.name, p.handCount, p.color, isTurn);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 1.38, 0.2),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.45 })
      );
      plate.position.set(0, 1.1, 1.85);
      plate.rotation.x = -0.35;
      seatGroup.add(plate);

      // Fanned hidden hand backs
      const vis = Math.min(p.handCount, 9);
      for (let c = 0; c < vis; c++) {
        const off = c - (vis - 1) / 2;
        const card = this.createCardMesh(null);
        card.scale.set(0.48, 1, 0.48);
        card.position.set(off * 0.62, 0.85, 0.05);
        card.rotation.x = Math.PI * 0.42;
        card.rotation.z = -off * 0.06;
        seatGroup.add(card);
      }

      this.seatsGroup.add(seatGroup);

      // Active Played Card lying proudly inward on the Mount Fuji mat!
      if (p.playedValue !== null) {
        const cx = tr.x * 0.57;
        const cz = tr.z * 0.57;
        const playedMesh = this.createCardMesh(p.playedValue);
        playedMesh.position.set(cx, 0.3, cz);
        playedMesh.rotation.y = tr.rotY;
        this.seatsGroup.add(playedMesh);

        // Floating strength / alliance badge
        const badgeTex = createStrengthBadge(p.playedValue, p.groupCount, p.groupTotal);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false }));
        sprite.scale.set(3.2, 1.1, 1);
        sprite.position.set(cx, 2.2, cz);
        sprite.renderOrder = 12;
        this.seatsGroup.add(sprite);

        if (!activeCardPositionsByValue.has(p.playedValue)) {
          activeCardPositionsByValue.set(p.playedValue, []);
        }
        activeCardPositionsByValue.get(p.playedValue).push(new THREE.Vector3(cx, 0.55, cz));
      }
    });

    // Draw glowing golden 3D Alliance Beams linking matching cards on the table!
    const beamMat = new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.82 });
    for (const positions of activeCardPositionsByValue.values()) {
      if (positions.length < 2) continue;
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const a = positions[i];
          const b = positions[j];
          const dist = a.distanceTo(b);
          const mid = a.clone().add(b).multiplyScalar(0.5);
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, dist, 8), beamMat);
          beam.position.copy(mid);
          beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
          this.beamsGroup.add(beam);
        }
      }
    }
  }

  triggerSurvive(seats = [], value) {
    const transforms = getFujiSeatTransforms(this.lastPlayerCount);
    const discardPos = new THREE.Vector3(2.1, 0.9, 0);
    for (const s of seats) {
      const tr = transforms[s];
      if (!tr) continue;
      const mesh = this.createCardMesh(value);
      const start = new THREE.Vector3(tr.x * 0.57, 0.4, tr.z * 0.57);
      this.sparkles?.burst(start.clone().add(new THREE.Vector3(0, 1.2, 0)), [0x4ade80, 0xfacc15, 0x38bdf8], 14);
      mesh.position.copy(start);
      this.scene.add(mesh);
      this.flyingCards.push({ mesh, start, end: discardPos, t: 0, duration: 0.62, spin: 8 });
    }
  }

  triggerFlush(flushedSeat, value) {
    const transforms = getFujiSeatTransforms(this.lastPlayerCount);
    const tr = transforms[flushedSeat];
    if (!tr) return;

    // 1. Flushed card spins into center discard pile!
    const flushedMesh = this.createCardMesh(value);
    const start = new THREE.Vector3(tr.x * 0.57, 0.4, tr.z * 0.57);
    const discardPos = new THREE.Vector3(2.1, 0.9, 0);
    this.sparkles?.burst(start.clone().add(new THREE.Vector3(0, 1.2, 0)), [0xfacc15, 0xef4444, 0xf9a8d4], 16);
    flushedMesh.position.copy(start);
    this.scene.add(flushedMesh);
    this.flyingCards.push({ mesh: flushedMesh, start, end: discardPos, t: 0, duration: 0.65, spin: 12 });

    // 2. Replacement card flies from draw pile back to flushed player!
    const drawMesh = this.createCardMesh(null);
    const drawPos = new THREE.Vector3(-2.1, 0.9, 0);
    const handPos = new THREE.Vector3(tr.x, 1.0, tr.z);
    drawMesh.position.copy(drawPos);
    this.scene.add(drawMesh);
    this.flyingCards.push({ mesh: drawMesh, start: drawPos, end: handPos, t: -0.18, duration: 0.65, spin: 7 });
  }

  render(dt) {
    for (let i = this.flyingCards.length - 1; i >= 0; i--) {
      const f = this.flyingCards[i];
      f.t += dt;
      if (f.t < 0) continue;
      const p = Math.min(1, f.t / f.duration);
      f.mesh.position.lerpVectors(f.start, f.end, p);
      f.mesh.position.y += Math.sin(p * Math.PI) * 5.2;
      f.mesh.rotation.y += dt * f.spin;
      f.mesh.rotation.x += dt * 4.5;
      if (p >= 1) {
        this.scene.remove(f.mesh);
        this.flyingCards.splice(i, 1);
      }
    }

    this.sakura?.update(dt);
    this.sparkles?.update(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
