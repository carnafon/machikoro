import * as THREE from 'three';

/**
 * Shared 3D Visual Enhancement Kit for Tabletop Ander Games:
 * - Procedural atmospheric SkyDomes (sunset, starry night, sakura twilight, desert sun, royal hall)
 * - Floating ambient particles (gold dust, sakura petals, tavern embers, desert sand)
 * - Celebratory 3D sparkle burst system
 * - Lightweight PBR ambient props (candles, Japanese lanterns, tavern barrels, royal pillars, distant pyramids)
 */

export function createSkyDome({ topColor, midColor, bottomColor, stars = false, sunColor = null, sunY = 0.24 }) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.55, midColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (stars) {
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 145;
      const r = Math.random() * 1.3 + 0.35;
      ctx.fillStyle = `rgba(255, 250, 225, ${0.35 + Math.random() * 0.65})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (sunColor) {
    const sx = 256;
    const sy = 256 * (1 - sunY);
    const sGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 76);
    sGrad.addColorStop(0, '#fffbeb');
    sGrad.addColorStop(0.22, sunColor);
    sGrad.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, 0, 512, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(145, 28, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  return mesh;
}

export class AmbientParticleField {
  constructor(scene, options = {}) {
    const {
      count = 110,
      color = 0xfde047,
      size = 0.28,
      radius = 28,
      minY = 0.8,
      maxY = 16,
      driftY = 0.35, // positive = float up (embers/dust), negative = fall down (sakura)
      driftX = 0.2,
      opacity = 0.72
    } = options;

    this.count = count;
    this.radius = radius;
    this.minY = minY;
    this.maxY = maxY;
    this.driftY = driftY;
    this.driftX = driftX;
    this.phases = new Float32Array(count);

    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = minY + Math.random() * (maxY - minY);
      positions[i * 3 + 2] = Math.sin(a) * r;
      this.phases[i] = Math.random() * Math.PI * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Soft glowing circular sprite texture
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(canvas);

    const mat = new THREE.PointsMaterial({
      color,
      size,
      map: sprite,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.points = new THREE.Points(geom, mat);
    this.elapsed = 0;
    scene.add(this.points);
  }

  update(dt) {
    this.elapsed += dt;
    const pos = this.points.geometry.attributes.position;
    for (let i = 0; i < this.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ph = this.phases[i];

      x += (this.driftX + Math.sin(this.elapsed * 0.9 + ph) * 0.25) * dt;
      z += Math.cos(this.elapsed * 0.75 + ph) * 0.25 * dt;
      y += this.driftY * dt;

      if (this.driftY > 0 && y > this.maxY) y = this.minY;
      if (this.driftY < 0 && y < this.minY) y = this.maxY;

      const distSq = x * x + z * z;
      if (distSq > this.radius * this.radius * 1.15) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * this.radius * 0.85;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }
}

export class SparkleBurstSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.geo = new THREE.OctahedronGeometry(0.24, 0);
  }

  burst(origin = new THREE.Vector3(0, 2, 0), colors = [0xfacc15, 0x38bdf8, 0xf472b6], count = 22) {
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.8
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 5.5;
      const vy = 4.5 + Math.random() * 5.5;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, vy, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.95 + Math.random() * 0.5
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.vel.y -= 13.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 9;
      const remain = Math.max(0, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(remain);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}

/**
 * Flickering Tavern / Mystic Candle Prop
 */
export function createCandleProp(height = 1.15) {
  const g = new THREE.Group();
  const holder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.52, 0.14, 14),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.75 })
  );
  holder.position.y = 0.07;
  g.add(holder);

  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, height, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })
  );
  wax.position.y = 0.14 + height * 0.5;
  wax.castShadow = true;
  g.add(wax);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.42, 8),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  flame.position.y = 0.14 + height + 0.24;
  g.add(flame);

  g.userData.flame = flame;
  return g;
}

/**
 * Glowing Japanese Paper Lantern Prop (for Fuji Flush)
 */
export function createJapaneseLantern() {
  const g = new THREE.Group();
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xf97316,
    emissiveIntensity: 0.65,
    roughness: 0.5
  });

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.22, 12), capMat);
  stand.position.y = 0.11;
  g.add(stand);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 12), bodyMat);
  body.scale.set(1, 1.35, 1);
  body.position.y = 1.28;
  body.castShadow = true;
  g.add(body);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.22, 12), capMat);
  topCap.position.y = 2.34;
  g.add(topCap);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.05, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.28;
  g.add(ring);

  return g;
}

/**
 * Oak Beer Barrel Prop (for Little Tavern)
 */
export function createTavernBarrel() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.78 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.1, 14), woodMat);
  body.position.y = 1.05;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const ry of [0.45, 1.65]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.06, 8, 20), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = ry;
    g.add(hoop);
  }
  return g;
}

/**
 * Floating Golden Royal Crown Prop (for Power Hungry Pets)
 */
export function createRoyalCrownProp() {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x854d0e,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.88
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    emissive: 0xdb2777,
    emissiveIntensity: 0.6,
    roughness: 0.15,
    metalness: 0.3
  });

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.72, 0.42, 16, 1, true), goldMat);
  g.add(band);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 4), goldMat);
    spike.position.set(Math.cos(a) * 0.76, 0.42, Math.sin(a) * 0.76);
    g.add(spike);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), gemMat);
    gem.position.set(Math.cos(a) * 0.84, 0.04, Math.sin(a) * 0.84);
    g.add(gem);
  }
  return g;
}
