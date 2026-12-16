import * as THREE from 'three';
import {
  PETS_CARDS,
  getPetsCardArtUrl,
  getPetsSeatTransforms
} from '@shared/petsCards.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem,
  createRoyalCrownProp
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

function createPetsMatTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, '#6d133f');
  grad.addColorStop(0.65, '#2b0d2c');
  grad.addColorStop(1, '#120718');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
  ctx.font = '112px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('👑', 256, 232);

  ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
  ctx.font = '700 26px "Space Grotesk", sans-serif';
  ctx.fillText('POWER HUNGRY PETS', 256, 366);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPetsBackMaterial() {
  const { canvas, ctx } = makeCanvas(256, 360);
  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, '#831843');
  grad.addColorStop(0.5, '#3b0764');
  grad.addColorStop(1, '#831843');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  drawRoundedRect(ctx, 14, 14, 228, 332, 18);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.font = '74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🐾', 128, 152);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 24px "Space Grotesk", sans-serif';
  ctx.fillText('POWER HUNGRY', 128, 224);
  ctx.fillText('PETS', 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.22 });
}

function createPetsFrontMaterial(value) {
  const def = PETS_CARDS[value] || PETS_CARDS[1];
  const { canvas, ctx } = makeCanvas(256, 360);

  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, def.bg);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  drawRoundedRect(ctx, 12, 12, 232, 336, 18);
  ctx.strokeStyle = def.color;
  ctx.lineWidth = value === 10 || value === 0 ? 10 : 7;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 50px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(value), 26, 20);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(String(value), 230, 336);

  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(128, 152, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '78px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.emoji, 128, 154);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Space Grotesk", sans-serif';
  ctx.fillText(def.name.toUpperCase(), 128, 248, 214);

  ctx.fillStyle = '#fde047';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(def.short, 128, 286, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const artUrl = getPetsCardArtUrl(value);
  if (artUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Draw framed 3:2 animal illustration cleanly in the portrait window
      const fx = 22;
      const fy = 66;
      const fw = 212;
      const fh = 142;

      ctx.save();
      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.clip();

      const srcAspect = img.width / Math.max(1, img.height);
      const dstAspect = fw / fh;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcAspect > dstAspect) {
        sw = img.height * dstAspect;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / dstAspect;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, fx, fy, fw, fh);
      ctx.restore();

      drawRoundedRect(ctx, fx, fy, fw, fh, 12);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 4;
      ctx.stroke();

      tex.needsUpdate = true;
    };
    img.src = artUrl;
  }

  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: value === 10 ? 0.16 : 0.26,
    metalness: value === 10 ? 0.42 : 0.12
  });
}

function createPetsPlaqueTexture(name, tokens, tokensToWin, statusText, accentHex, isTurn, eliminated) {
  const { canvas, ctx } = makeCanvas(512, 112);
  ctx.fillStyle = eliminated ? '#1a0a0e' : isTurn ? '#3a0e29' : '#0b1120';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = eliminated ? '#ef4444' : isTurn ? '#facc15' : accentHex;
  ctx.lineWidth = isTurn ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 102);

  ctx.fillStyle = eliminated ? '#94a3b8' : '#ffffff';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 15), 22, 40);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 32px "Space Grotesk", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`👑 ${tokens}/${tokensToWin}`, 488, 40);

  ctx.fillStyle = eliminated ? '#f87171' : isTurn ? '#fde047' : accentHex;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(statusText, 22, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D PBR Royal Pet Throne Tabletop Renderer for Power Hungry Pets.
 */
export class PetsScene {
  constructor(renderer, camera, sharedMats, envMap) {
    this.renderer = renderer;
    this.camera = camera;
    this.mats = sharedMats;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#130718');
    this.scene.fog = new THREE.FogExp2('#130718', 0.0044);
    if (envMap) this.scene.environment = envMap;

    this.cardGeo = new THREE.BoxGeometry(2.3, 0.09, 3.2);
    this.edgeMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.4 });
    this.backMat = createPetsBackMaterial();
    this.frontMats = {};
    for (let v = 0; v <= 10; v++) {
      this.frontMats[v] = createPetsFrontMaterial(v);
    }

    this.shieldMat = new THREE.MeshPhysicalMaterial({
      color: '#4ade80',
      emissive: '#10b981',
      emissiveIntensity: 0.35,
      roughness: 0.1,
      transparent: true,
      opacity: 0.28
    });

    this.centerGroup = new THREE.Group();
    this.seatsGroup = new THREE.Group();
    this.scene.add(this.centerGroup, this.seatsGroup);

    this.shieldDomes = [];
    this.lastCenterSig = '';
    this.lastSeatsSig = '';
    this.elapsed = 0;

    this.setupLighting();
    this.buildThroneTable();

    this.scene.add(
      createSkyDome({
        topColor: '#0c0414',
        midColor: '#2e0b36',
        bottomColor: '#5c1138',
        stars: true
      })
    );
    this.particles = new AmbientParticleField(this.scene, {
      count: 105,
      color: 0xfacc15,
      size: 0.32,
      radius: 26,
      minY: 1.0,
      maxY: 15,
      driftY: 0.35,
      opacity: 0.68
    });
    this.sparkles = new SparkleBurstSystem(this.scene);
    this.floatingCrown = createRoyalCrownProp();
    this.floatingCrown.position.set(0, 4.4, 0);
    this.scene.add(this.floatingCrown);
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight('#fdf2f8', '#1e1b4b', 0.85));

    const key = new THREE.DirectionalLight('#fff7ed', 2.15);
    key.position.set(18, 42, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const d = 34;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const royalSpot = new THREE.PointLight('#ec4899', 42, 40, 1.5);
    royalSpot.position.set(0, 15, 0);
    this.scene.add(royalSpot);
  }

  buildThroneTable() {
    const walnut = new THREE.Mesh(new THREE.BoxGeometry(78, 2.2, 78), this.mats.walnut);
    walnut.position.y = -1.1;
    walnut.receiveShadow = true;
    this.scene.add(walnut);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(13.0, 0.38, 14, 48), this.mats.brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.24;
    rim.castShadow = true;
    this.scene.add(rim);

    const velvet = new THREE.Mesh(
      new THREE.CylinderGeometry(12.7, 12.8, 0.22, 48),
      new THREE.MeshStandardMaterial({ map: createPetsMatTexture(), roughness: 0.88 })
    );
    velvet.position.y = 0.04;
    velvet.receiveShadow = true;
    this.scene.add(velvet);
  }

  createCardMesh(value = null) {
    const top = value !== null && value !== undefined ? this.frontMats[value] : this.backMat;
    const mats = [this.edgeMat, this.edgeMat, top, this.backMat, this.edgeMat, this.edgeMat];
    const mesh = new THREE.Mesh(this.cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  syncState(state) {
    if (!state || state.gameType !== 'powerhungrypets') return;

    // 1. Center Draw Pile + Mystery Set-Aside Card + 2P Removed Cards
    const cSig = `${state.drawCount}|${state.hasSetAside}|${JSON.stringify(state.removedFaceUp)}`;
    if (cSig !== this.lastCenterSig) {
      this.lastCenterSig = cSig;
      this.centerGroup.clear();

      if (state.drawCount > 0) {
        const h = Math.max(0.16, state.drawCount * 0.075);
        const stack = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, h, 3.2),
          [this.edgeMat, this.edgeMat, this.backMat, this.backMat, this.edgeMat, this.edgeMat]
        );
        stack.position.set(-1.9, 0.18 + h / 2, 0);
        stack.castShadow = true;
        this.centerGroup.add(stack);
      }

      if (state.hasSetAside) {
        const mystery = this.createCardMesh(null);
        mystery.position.set(1.9, 0.26, 0);
        mystery.rotation.y = 0.22;
        this.centerGroup.add(mystery);
      }

      (state.removedFaceUp || []).forEach((val, idx) => {
        const c = this.createCardMesh(val);
        c.scale.setScalar(0.8);
        c.position.set((idx - 0.5) * 2.4, 0.24, 3.6);
        this.centerGroup.add(c);
      });
    }

    // 2. Seats, Crown Tokens, Shell Shield Domes & Face-Up Discard Rows
    const players = state.players || [];
    const activeTurnPhase =
      state.phase === 'playing' || state.phase === 'mouse_decision' || state.phase === 'digger_decision';
    const sSig = JSON.stringify(
      players.map((p) => [
        p.name,
        p.tokens,
        p.eliminated,
        p.protected,
        p.discard,
        p.revealedCard,
        p.seatIndex === state.turnIndex && activeTurnPhase
      ])
    );
    if (sSig === this.lastSeatsSig) return;
    this.lastSeatsSig = sSig;

    this.seatsGroup.clear();
    this.shieldDomes = [];
    const transforms = getPetsSeatTransforms(players.length);

    players.forEach((p, idx) => {
      const tr = transforms[idx];
      if (!tr) return;
      const isTurn = idx === state.turnIndex && activeTurnPhase;
      const statusText = p.eliminated
        ? '💀 ELIMINADO'
        : p.protected
          ? '🐢 ESCUDO ACTIVO'
          : isTurn
            ? '★ TU TURNO'
            : 'EN JUEGO';

      const sGroup = new THREE.Group();
      sGroup.position.set(tr.x, 0, tr.z);
      sGroup.rotation.y = tr.rotY;

      const barMat = new THREE.MeshStandardMaterial({
        color: p.eliminated ? '#450a0a' : isTurn ? '#facc15' : p.color,
        emissive: p.eliminated ? '#7f1d1d' : isTurn ? '#facc15' : p.color,
        emissiveIntensity: isTurn ? 0.65 : 0.18
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.26, 3.6), barMat);
      bar.position.y = 0.13;
      bar.receiveShadow = true;
      sGroup.add(bar);

      const plaqueTex = createPetsPlaqueTexture(
        p.name,
        p.tokens,
        state.tokensToWin || 2,
        statusText,
        p.color,
        isTurn,
        p.eliminated
      );
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.4, 0.2),
        new THREE.MeshStandardMaterial({ map: plaqueTex, emissive: '#ffffff', emissiveMap: plaqueTex, emissiveIntensity: 0.45 })
      );
      plaque.position.set(0, 1.1, 1.9);
      plaque.rotation.x = -0.35;
      sGroup.add(plaque);

      // Metallic Golden Crown Tokens next to player
      for (let t = 0; t < p.tokens; t++) {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 14), this.mats.goldCoin);
        crown.position.set(3.55, 0.34 + t * 0.28, -0.6);
        crown.castShadow = true;
        sGroup.add(crown);
      }

      // Secret hand card back (or revealed final card during showdown!)
      if (!p.eliminated && p.handCount > 0) {
        for (let h = 0; h < p.handCount; h++) {
          const card = this.createCardMesh(p.revealedCard);
          card.scale.setScalar(0.65);
          card.position.set((h - (p.handCount - 1) / 2) * 1.1, 0.9, 0.2);
          card.rotation.x = p.revealedCard !== null ? -0.35 : Math.PI * 0.4;
          sGroup.add(card);
        }
      }

      // Played Face-Up Discard Fan right in front of the player (for card counting!)
      const disc = p.discard || [];
      disc.forEach((val, dIdx) => {
        const c = this.createCardMesh(val);
        c.scale.setScalar(0.62);
        const offset = dIdx - (disc.length - 1) / 2;
        c.position.set(offset * 1.15, 0.28 + dIdx * 0.03, -2.8);
        sGroup.add(c);
      });

      // Glowing 3D Shell Shield Energy Dome when protected by card 4!
      if (p.protected && !p.eliminated) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(3.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
          this.shieldMat
        );
        dome.position.set(0, 0.15, 0);
        sGroup.add(dome);
        this.shieldDomes.push(dome);
      }

      this.seatsGroup.add(sGroup);
    });
  }

  triggerCelebration() {
    this.sparkles?.burst(new THREE.Vector3(0, 3.2, 0), [0xfacc15, 0xec4899, 0xa855f7], 28);
  }

  render(dt) {
    this.elapsed += dt;
    for (const dome of this.shieldDomes) {
      dome.rotation.y += dt * 0.6;
      const s = 1 + Math.sin(this.elapsed * 3.5) * 0.03;
      dome.scale.set(s, s, s);
    }
    if (this.floatingCrown) {
      this.floatingCrown.position.y = 4.5 + Math.sin(this.elapsed * 2.2) * 0.32;
      this.floatingCrown.rotation.y += dt * 0.75;
    }
    this.particles?.update(dt);
    this.sparkles?.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
