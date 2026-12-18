import * as THREE from 'three';
import {
  TAVERN_CLANS,
  TAVERN_TARGET_COINS,
  getTavernTableTransforms
} from '@shared/tavernCards.js';
import { getGameArtUrl } from '@shared/gameArtRegistry.js';
import { loadArtImage, drawCoverImage } from './ArtTextureFactory.js';
import {
  createSkyDome,
  AmbientParticleField,
  SparkleBurstSystem,
  createCandleProp,
  createTavernBarrel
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

function createTavernFloorTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#311d11';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const shade = 44 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${shade + 18}, ${shade}, ${Math.max(10, shade - 16)})`;
    ctx.fillRect(0, y + 1, 512, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y, 512, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTavernRugTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#7c2d12');
  grad.addColorStop(0.7, '#451a03');
  grad.addColorStop(1, '#1c1008');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LITTLE TAVERN', 256, 404);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGuestPortraitMaterial(clanId) {
  const clan = TAVERN_CLANS[clanId] || TAVERN_CLANS.adventurer;
  const { canvas, ctx } = makeCanvas(256, 340);

  const grad = ctx.createLinearGradient(0, 0, 256, 340);
  grad.addColorStop(0, clan.bg);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 340);

  drawRoundedRect(ctx, 12, 12, 232, 316, 18);
  ctx.strokeStyle = clan.color;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(128, 136, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '86px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clan.emoji, 128, 138);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.fillText(clan.name.toUpperCase(), 128, 238);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillText(clan.shortTip.slice(0, 24), 128, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const artUrl = getGameArtUrl('tavern', `clan_${clanId}`);
  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      const fx = 22;
      const fy = 26;
      const fw = 212;
      const fh = 180;
      ctx.save();
      drawRoundedRect(ctx, fx, fy, fw, fh, 14);
      ctx.clip();
      drawCoverImage(ctx, img, fx, fy, fw, fh);
      ctx.restore();

      drawRoundedRect(ctx, fx, fy, fw, fh, 14);
      ctx.strokeStyle = clan.color;
      ctx.lineWidth = 4;
      ctx.stroke();

      tex.needsUpdate = true;
    });
  }

  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.12 });
}

function createTavernPlaqueTexture(name, coins, currentTips, accentHex, isTurn) {
  const { canvas, ctx } = makeCanvas(512, 112);
  ctx.fillStyle = isTurn ? '#2c1808' : '#0f121b';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = isTurn ? '#facc15' : accentHex;
  ctx.lineWidth = isTurn ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 15), 22, 40);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 32px "Space Grotesk", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`🪙 ${coins}/${TAVERN_TARGET_COINS}`, 488, 40);

  ctx.fillStyle = isTurn ? '#fde047' : accentHex;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isTurn ? '★ TU TURNO' : 'POSADERO', 22, 82);

  ctx.fillStyle = currentTips >= 0 ? '#4ade80' : '#f87171';
  ctx.textAlign = 'right';
  ctx.fillText(`Mesa: ${currentTips >= 0 ? '+' : ''}${currentTips}🪙`, 488, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D Cozy Fantasy Tavern Renderer for Little Tavern (shared WebGLRenderer & Camera).
 */
export class TavernScene {
  constructor(renderer, camera, sharedMats, envMap) {
    this.renderer = renderer;
    this.camera = camera;
    this.mats = sharedMats;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#140d09');
    this.scene.fog = new THREE.FogExp2('#140d09', 0.0044);
    if (envMap) this.scene.environment = envMap;

    this.oakMat = new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.58, metalness: 0.06 });
    this.darkOakMat = new THREE.MeshStandardMaterial({ color: '#3b2112', roughness: 0.65 });
    this.edgeMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.4 });
    this.portraitGeo = new THREE.BoxGeometry(2.15, 2.85, 0.14);

    this.portraitMats = {};
    for (const clanId of Object.keys(TAVERN_CLANS)) {
      this.portraitMats[clanId] = createGuestPortraitMaterial(clanId);
    }

    this.tablesGroup = new THREE.Group();
    this.drawnGroup = new THREE.Group();
    this.scene.add(this.tablesGroup, this.drawnGroup);

    this.tableClickMeshes = [];
    this.flyingCoins = [];
    this.raycaster = new THREE.Raycaster();
    this.lastStateSig = '';
    this.lastDrawnSig = '';
    this.lastPlayerCount = 4;
    this.elapsed = 0;

    this.setupLighting();
    this.buildTavernRoom();

    this.scene.add(
      createSkyDome({
        topColor: '#160b07',
        midColor: '#3a1a0e',
        bottomColor: '#5c2612',
        sunColor: 'rgba(251, 146, 60, 0.35)',
        sunY: 0.16
      })
    );
    this.embers = new AmbientParticleField(this.scene, {
      count: 95,
      color: 0xfb923c,
      size: 0.3,
      radius: 26,
      minY: 0.6,
      maxY: 14,
      driftY: 0.65,
      opacity: 0.72
    });
    this.sparkles = new SparkleBurstSystem(this.scene);
    this.candles = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const barrel = createTavernBarrel();
      barrel.position.set(Math.cos(a) * 18.5, 0, Math.sin(a) * 18.5);
      this.scene.add(barrel);

      const candle = createCandleProp(1.0);
      candle.position.set(Math.cos(a) * 18.5, 2.1, Math.sin(a) * 18.5);
      this.scene.add(candle);
      this.candles.push(candle);
    }
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight('#fef3c7', '#27170e', 0.8));

    const key = new THREE.DirectionalLight('#ffedd5', 2.0);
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

    // Warm golden tavern chandelier / hearth glow
    this.hearthLight = new THREE.PointLight('#fb923c', 55, 44, 1.45);
    this.hearthLight.position.set(0, 12, 0);
    this.scene.add(this.hearthLight);
  }

  buildTavernRoom() {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(84, 2.0, 84),
      new THREE.MeshStandardMaterial({ map: createTavernFloorTexture(), roughness: 0.55 })
    );
    floor.position.y = -1.0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Warm woven circular tavern rug
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(12.2, 12.2, 0.14, 44),
      new THREE.MeshStandardMaterial({ map: createTavernRugTexture(), roughness: 0.92 })
    );
    rug.position.y = 0.04;
    rug.receiveShadow = true;
    this.scene.add(rug);

    // Central Tavern Keg & Guest Entrance Bar Pedestal
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 2.4, 20), this.oakMat);
    barrel.position.y = 1.2;
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    this.scene.add(barrel);

    const hoop1 = new THREE.Mesh(new THREE.TorusGeometry(2.96, 0.09, 8, 24), this.mats.brass);
    hoop1.rotation.x = Math.PI / 2;
    hoop1.position.y = 0.7;
    this.scene.add(hoop1);

    const hoop2 = new THREE.Mesh(new THREE.TorusGeometry(2.84, 0.09, 8, 24), this.mats.brass);
    hoop2.rotation.x = Math.PI / 2;
    hoop2.position.y = 1.85;
    this.scene.add(hoop2);

    // Decorative Glowing Tavern Lantern on the bar
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.75, 10), this.mats.warmGlow);
    lantern.position.set(-1.5, 2.75, 0);
    this.scene.add(lantern);

    // Parchment Event Scroll prop on the bar
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.8, 12), this.mats.creamWall);
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(1.2, 2.6, 0.9);
    this.scene.add(scroll);
  }

  syncState(state) {
    if (!state || state.gameType !== 'littletavern') return;
    const players = state.players || [];
    this.lastPlayerCount = players.length || 4;

    // 1. Floating Drawn Guest above the central tavern keg
    const dSig = state.drawnGuest ? `${state.drawnGuest.uid}|${state.drawnGuest.clanId}` : 'none';
    if (dSig !== this.lastDrawnSig) {
      this.lastDrawnSig = dSig;
      this.drawnGroup.clear();
      if (state.drawnGuest) {
        const mat = this.portraitMats[state.drawnGuest.clanId];
        const card = new THREE.Mesh(this.portraitGeo, [this.edgeMat, this.edgeMat, this.edgeMat, this.edgeMat, mat, mat]);
        card.scale.setScalar(1.45);
        card.position.set(0, 5.2, 0);
        card.castShadow = true;
        this.drawnGroup.add(card);
      }
    }

    // 2. Rebuild Player Round Oak Tavern Tables + 4 Seated Guest Standees
    const sSig = JSON.stringify(
      players.map((p) => [p.name, p.coins, p.currentTips, p.table.map((g) => g.clanId), p.seatIndex === state.turnIndex && state.phase !== 'finished', state.phase === 'place_guest'])
    );
    if (sSig === this.lastStateSig) return;
    this.lastStateSig = sSig;

    this.tablesGroup.clear();
    this.tableClickMeshes = [];

    const transforms = getTavernTableTransforms(players.length);
    const chairOffsets = [
      [-2.8, -1.9],
      [2.8, -1.9],
      [-2.8, 1.9],
      [2.8, 1.9]
    ];

    players.forEach((p, idx) => {
      const tr = transforms[idx];
      if (!tr) return;
      const isTurn = idx === state.turnIndex && state.phase !== 'lobby' && state.phase !== 'finished';
      const canReceive = state.phase === 'place_guest' && p.table.length < 4;

      const tGroup = new THREE.Group();
      tGroup.position.set(tr.x, 0, tr.z);
      tGroup.rotation.y = tr.rotY;

      // Highlight ring under table
      const ringMat = new THREE.MeshStandardMaterial({
        color: canReceive ? '#4ade80' : isTurn ? '#facc15' : p.color,
        emissive: canReceive ? '#4ade80' : isTurn ? '#facc15' : p.color,
        emissiveIntensity: canReceive ? 0.65 : isTurn ? 0.55 : 0.16
      });
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.05, 32), ringMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.08;
      tGroup.add(floorRing);

      // Round Rustic Oak Tavern Table (clickable hitbox!)
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.34, 24), this.oakMat);
      tableTop.position.y = 1.65;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      tableTop.userData = { isTavernTable: true, seatIndex: idx };
      tGroup.add(tableTop);
      this.tableClickMeshes.push(tableTop);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 1.6, 12), this.darkOakMat);
      leg.position.y = 0.8;
      tGroup.add(leg);

      // Center candle & beer mugs on the oak table
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.55, 8), this.mats.warmGlow);
      candle.position.set(0, 2.08, 0);
      tGroup.add(candle);

      // 4 Chairs + Seated Fantasy Guest Portrait Standees!
      chairOffsets.forEach(([cx, cz], slotIdx) => {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.65, 1.0, 10), this.darkOakMat);
        stool.position.set(cx, 0.5, cz);
        stool.castShadow = true;
        tGroup.add(stool);

        const guest = p.table[slotIdx];
        if (guest) {
          const mat = this.portraitMats[guest.clanId];
          const standee = new THREE.Mesh(this.portraitGeo, [this.edgeMat, this.edgeMat, this.edgeMat, this.edgeMat, mat, mat]);
          standee.position.set(cx, 2.55, cz);
          standee.lookAt(tr.x * 2, 2.55, tr.z * 2);
          standee.rotation.y = 0;
          standee.castShadow = true;
          tGroup.add(standee);

          // Tiny golden beer mug right in front of the guest!
          const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.45, 10), this.mats.brass);
          mug.position.set(cx * 0.62, 2.04, cz * 0.62);
          tGroup.add(mug);
        }
      });

      // Tavern Keeper Plaque
      const plaqueTex = createTavernPlaqueTexture(p.name, p.coins, p.currentTips, p.color, isTurn);
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.4, 0.2),
        new THREE.MeshStandardMaterial({ map: plaqueTex, emissive: '#ffffff', emissiveMap: plaqueTex, emissiveIntensity: 0.45 })
      );
      plaque.position.set(0, 1.1, 4.4);
      plaque.rotation.x = -0.35;
      tGroup.add(plaque);

      this.tablesGroup.add(tGroup);
    });
  }

  triggerRoundPayouts(payouts = []) {
    this.sparkles?.burst(new THREE.Vector3(0, 3.0, 0), [0xfacc15, 0xfb923c, 0x4ade80], 26);
    const transforms = getTavernTableTransforms(this.lastPlayerCount);
    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 16);
    for (const item of payouts) {
      if (item.delta <= 0) continue;
      const tr = transforms[item.seat];
      if (!tr) continue;
      const count = Math.min(8, item.delta);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(coinGeo, this.mats.goldCoin);
        mesh.position.set(0, 2.8, 0);
        this.scene.add(mesh);
        this.flyingCoins.push({
          mesh,
          start: new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.8, (Math.random() - 0.5) * 1.4),
          end: new THREE.Vector3(tr.x + (Math.random() - 0.5) * 2, 2.1, tr.z + (Math.random() - 0.5) * 2),
          delay: i * 0.07,
          t: 0,
          duration: 0.8
        });
      }
    }
  }

  pickTable(clientX, clientY, domElement) {
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tableClickMeshes, false);
    if (hits.length === 0) return null;
    const hit = hits[0].object;
    return typeof hit.userData?.seatIndex === 'number' ? hit.userData.seatIndex : null;
  }

  render(dt) {
    this.elapsed += dt;

    // Gentle warm candlelight flicker
    this.hearthLight.intensity = 52 + Math.sin(this.elapsed * 6.5) * 4.5;

    // Hover & spin drawn guest card gently above the central keg
    if (this.drawnGroup.children.length > 0) {
      const card = this.drawnGroup.children[0];
      card.position.y = 5.2 + Math.sin(this.elapsed * 3.0) * 0.3;
      card.rotation.y += dt * 0.7;
    }

    // Animate flying gold tip coins at end of round
    for (let i = this.flyingCoins.length - 1; i >= 0; i--) {
      const c = this.flyingCoins[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.t += dt;
      const p = Math.min(1, c.t / c.duration);
      c.mesh.position.lerpVectors(c.start, c.end, p);
      c.mesh.position.y += Math.sin(p * Math.PI) * 6.2;
      c.mesh.rotation.x += dt * 10;
      if (p >= 1) {
        this.scene.remove(c.mesh);
        this.flyingCoins.splice(i, 1);
      }
    }

    for (let i = 0; i < (this.candles || []).length; i++) {
      const fl = this.candles[i].userData.flame;
      if (fl) {
        const s = 0.92 + Math.sin(this.elapsed * 12 + i * 2.1) * 0.14;
        fl.scale.set(s, 0.9 + Math.cos(this.elapsed * 10 + i) * 0.2, s);
      }
    }
    this.embers?.update(dt);
    this.sparkles?.update(dt);

    this.renderer.render(this.scene, this.camera);
  }
}
