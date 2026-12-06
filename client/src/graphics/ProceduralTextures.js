import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function toTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a warm tabletop studio + coastal sunlight PMREM Environment Map
 * for realistic reflections on wood lacquer, brass rims, gold coins, dice, and miniature glass.
 */
export function createTabletopEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(50, 28, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#3b82f6') },
      midColor: { value: new THREE.Color('#fef3c7') },
      groundColor: { value: new THREE.Color('#271c15') }
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 groundColor;
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 col = y >= 0.0
          ? mix(midColor, topColor, smoothstep(0.0, 0.75, y))
          : mix(midColor * 0.4, groundColor, smoothstep(0.0, -0.5, y));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Warm overhead studio softboxes for crisp specular highlights on dice & coins
  const softboxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.9, 2.4) });
  const box1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), softboxMat);
  box1.position.set(16, 26, 14);
  box1.lookAt(0, 0, 0);
  envScene.add(box1);

  const box2 = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.9, 2.5) })
  );
  box2.position.set(-20, 18, -16);
  box2.lookAt(0, 0, 0);
  envScene.add(box2);

  try {
    const rt = pmrem.fromScene(envScene, 0.03);
    pmrem.dispose();
    return rt.texture;
  } catch {
    pmrem.dispose();
    return null;
  }
}

/**
 * Generates crisp Japanese-style ivory die face materials (red pip on 1, dark obsidian pips on 2–6).
 */
export function createDieFaceMaterials() {
  const pipCoords = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
    6: [[0.27, 0.24], [0.73, 0.24], [0.27, 0.5], [0.73, 0.5], [0.27, 0.76], [0.73, 0.76]]
  };

  // Three.js BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
  // Standard opposite faces sum to 7: +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
  const faceValues = [3, 4, 1, 6, 2, 5];

  return faceValues.map((val) => {
    const { canvas, ctx } = makeCanvas(256, 256);

    // Glossy warm ivory gradient with subtle rounded border bevel
    const grad = ctx.createRadialGradient(110, 100, 18, 128, 128, 170);
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(0.85, '#f1eadc');
    grad.addColorStop(1, '#d6ccb8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(120, 105, 82, 0.35)';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);

    const pips = pipCoords[val];
    const radius = val === 1 ? 34 : 21;
    for (const [px, py] of pips) {
      const cx = px * 256;
      const cy = py * 256;

      // Subtle recessed rim shadow
      ctx.beginPath();
      ctx.arc(cx, cy + 2, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = val === 1 ? '#dc2626' : '#111827';
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.14,
      metalness: 0.06,
      envMapIntensity: 1.4
    });
  });
}

export function createTabletopMaterials() {
  // 1. Rich Walnut Wood Grain Tabletop
  const wood = makeCanvas(512, 512);
  {
    const { ctx } = wood;
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      const wave = Math.sin(y * 0.04) * 10;
      const tone = 48 + Math.floor(Math.sin(y * 0.11 + wave * 0.1) * 14 + Math.random() * 8);
      ctx.fillStyle = `rgb(${tone + 16}, ${tone}, ${Math.max(12, tone - 18)})`;
      ctx.fillRect(0, y, 512, 3);
    }
    // Fine dark wood pores
    ctx.fillStyle = 'rgba(18, 9, 4, 0.25)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 44, 1.5);
    }
  }

  // 2. Deluxe Emerald-Teal Baize Felt for Central Dice Arena
  const felt = makeCanvas(512, 512);
  {
    const { ctx } = felt;
    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
    grad.addColorStop(0, '#0f5c52');
    grad.addColorStop(1, '#083a36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven felt grain
    for (let i = 0; i < 8500; i++) {
      const a = Math.random() * 0.08;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Golden Machi Koro 2 compass ring art in center of dice tray
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 214, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(256, 256, 152, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.font = '700 32px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MACHI KORO 2', 256, 256);
  }

  // 3. Player Coastal Town Board Mat (Lush Park + Paved Seaside Promenade)
  const townMat = makeCanvas(512, 320);
  {
    const { ctx } = townMat;
    // Soft coastal park green
    ctx.fillStyle = '#3f7d52';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle manicured turf texture
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(Math.random() * 512, Math.random() * 320, 3, 3);
    }

    // Landmark Golden Promenade Strip along front edge
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(14, 16, 484, 88);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 20, 476, 80);

    // Town streets separating establishment rows
    ctx.fillStyle = '#334155';
    ctx.fillRect(14, 114, 484, 18);
    ctx.fillRect(14, 208, 484, 12);

    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 123);
    ctx.lineTo(488, 123);
    ctx.stroke();
  }

  const woodTex = toTexture(wood.canvas, 3, 3);
  const feltTex = toTexture(felt.canvas, 1, 1);
  const townTex = toTexture(townMat.canvas, 1, 1);

  return {
    walnut: new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.28,
      metalness: 0.08,
      envMapIntensity: 1.25
    }),
    felt: new THREE.MeshStandardMaterial({
      map: feltTex,
      roughness: 0.92,
      metalness: 0.02
    }),
    townBoard: new THREE.MeshStandardMaterial({
      map: townTex,
      roughness: 0.72,
      metalness: 0.05
    }),
    brass: new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.65
    }),
    goldCoin: new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#a16207',
      emissiveIntensity: 0.14,
      roughness: 0.16,
      metalness: 0.94,
      envMapIntensity: 1.85
    }),
    whiteWall: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.45,
      metalness: 0.05
    }),
    creamWall: new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      roughness: 0.55,
      metalness: 0.04
    }),
    darkSlate: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.4,
      metalness: 0.55
    }),
    timber: new THREE.MeshStandardMaterial({
      color: '#8b5a2b',
      roughness: 0.72,
      metalness: 0.04
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.07,
      metalness: 0.15,
      transparent: true,
      opacity: 0.65,
      envMapIntensity: 1.85
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fde047',
      emissiveIntensity: 0.75,
      roughness: 0.3
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: '#15803d',
      roughness: 0.8
    }),
    cropGold: new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.75
    }),
    crimson: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.15
    }),
    water: new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.9
    })
  };
}

/**
 * Generates crisp illuminated plaque texture for each player's 3D town board nameplate.
 */
export function createNameplateTexture(name, coins, landmarkCount, accentHex, isTurn = false) {
  const { canvas, ctx } = makeCanvas(512, 112);

  ctx.fillStyle = isTurn ? '#1e293b' : '#0b1120';
  ctx.fillRect(0, 0, 512, 112);

  ctx.strokeStyle = isTurn ? '#facc15' : accentHex;
  ctx.lineWidth = isTurn ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px "Space Grotesk", Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 15), 24, 42);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`🪙 ${coins}`, 486, 42);

  ctx.fillStyle = accentHex;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isTurn ? '★ TURNO ACTIVO' : 'CIUDAD COSTERA', 24, 82);

  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.fillText(`🏛️ ${landmarkCount} / 3 Monumentos`, 486, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Small crisp badge floating above stacked miniature establishments (e.g. "1 · ×3").
 */
export function createStackBadgeTexture(rollLabel, count, colorHex) {
  const { canvas, ctx } = makeCanvas(160, 72);
  const x = 4;
  const y = 4;
  const w = 152;
  const h = 64;
  const r = 18;
  ctx.fillStyle = 'rgba(11, 17, 32, 0.92)';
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
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(count > 1 ? `${rollLabel}  ×${count}` : rollLabel, 80, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
