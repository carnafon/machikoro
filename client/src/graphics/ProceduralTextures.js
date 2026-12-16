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
 * Draws the iconic "Baldosa de Bilbao" flower rosette motif onto a 2D canvas context.
 */
function drawBaldosaRosette(ctx, cx, cy, r, strokeStyle = 'rgba(255,255,255,0.16)', lineWidth = 1.6) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;

  // Outer flower circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // 4 signature petals radiating around center
  const petalR = r * 0.42;
  const dist = r * 0.44;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, petalR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central rosette circle
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates a warm tabletop studio + Bilbao Ría twilight PMREM Environment Map
 * for realistic reflections on titanium, wood lacquer, brass rims, gold coins, dice, and glass.
 */
export function createTabletopEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(50, 28, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#2563eb') },
      midColor: { value: new THREE.Color('#fde68a') },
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

  // Warm overhead studio softboxes for crisp specular highlights on titanium, dice & coins
  const softboxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.9, 2.4) });
  const box1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), softboxMat);
  box1.position.set(16, 26, 14);
  box1.lookAt(0, 0, 0);
  envScene.add(box1);

  const box2 = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.9, 2.6) })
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
 * Generates crisp ivory die face materials (Bilbao crimson pip on 1, dark obsidian pips on 2–6).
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
    ctx.fillStyle = 'rgba(18, 9, 4, 0.25)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 44, 1.5);
    }
  }

  // 2. Deluxe Ría de Bilbao & Baldosa de Bilbao Baize Felt for Central Dice Arena
  const felt = makeCanvas(512, 512);
  {
    const { ctx } = felt;
    const grad = ctx.createRadialGradient(256, 256, 26, 256, 256, 256);
    grad.addColorStop(0, '#0e4c64');
    grad.addColorStop(0.68, '#0a3346');
    grad.addColorStop(1, '#072230');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven felt grain
    for (let i = 0; i < 8500; i++) {
      const a = Math.random() * 0.07;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Subtle ring of 12 Baldosa de Bilbao rosettes embossed around the arena border
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const rx = 256 + Math.cos(angle) * 184;
      const ry = 256 + Math.sin(angle) * 184;
      drawBaldosaRosette(ctx, rx, ry, 20, 'rgba(250, 204, 21, 0.19)', 1.5);
    }

    // Center subtle watermark Baldosa rosette behind the title
    drawBaldosaRosette(ctx, 256, 256, 98, 'rgba(226, 232, 240, 0.09)', 2.2);

    // Golden & Bilbao Crimson rings
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(225, 29, 72, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(256, 256, 152, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(256, 256, 144, 0, Math.PI * 2);
    ctx.stroke();

    // Central title positioned in the unobstructed lower foreground arc below the 3D dice:
    // Signature "MACHI BILBAO" with a Baldosa de Bilbao flower rosette acting as the final "O"!
    ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
    ctx.font = '700 28px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prefix = 'MACHI BILBA';
    const prefixW = ctx.measureText(prefix).width;
    const rosetteR = 11.5;
    const totalW = prefixW + rosetteR * 2 + 4;
    const startX = 256 - totalW / 2;
    ctx.textAlign = 'left';
    ctx.fillText(prefix, startX, 326);
    drawBaldosaRosette(ctx, startX + prefixW + rosetteR + 3, 325, rosetteR, 'rgba(244, 63, 94, 0.92)', 2.1);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.44)';
    ctx.font = '600 10.5px "Space Grotesk", sans-serif';
    ctx.fillText('CONSTRUYE · CONECTA · HAZ CRECER BILBAO', 256, 355);
  }

  // 3. Player Bilbao District Board Mat (Ría de Bilbao Waterfront + Baldosa Promenade + Green Hills)
  const townMat = makeCanvas(512, 320);
  {
    const { ctx } = townMat;
    // Cantabrian green Bilbao hills (Artxanda / Pagasarri)
    ctx.fillStyle = '#336b47';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle manicured turf texture
    for (let i = 0; i < 3400; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(Math.random() * 512, Math.random() * 320, 3, 3);
    }

    // Shimmering Ría de Bilbao water band along the front edge
    const riaGrad = ctx.createLinearGradient(0, 0, 0, 22);
    riaGrad.addColorStop(0, '#0369a1');
    riaGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = riaGrad;
    ctx.fillRect(0, 0, 512, 22);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 1.5;
    for (let wx = 18; wx < 495; wx += 48) {
      ctx.beginPath();
      ctx.moveTo(wx, 10);
      ctx.quadraticCurveTo(wx + 14, 6, wx + 28, 10);
      ctx.stroke();
    }

    // Landmark Promenade ("Paseo de la Ría") paved with Baldosa de Bilbao rosettes!
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(14, 24, 484, 84);
    for (let bx = 46; bx <= 466; bx += 42) {
      drawBaldosaRosette(ctx, bx, 46, 15, 'rgba(51, 65, 85, 0.24)', 1.2);
      drawBaldosaRosette(ctx, bx, 86, 15, 'rgba(51, 65, 85, 0.24)', 1.2);
    }
    ctx.strokeStyle = '#be123c';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(16, 26, 480, 80);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(21, 31, 470, 70);

    // Bilbao avenues separating establishment rows
    ctx.fillStyle = '#334155';
    ctx.fillRect(14, 118, 484, 18);
    ctx.fillRect(14, 210, 484, 12);

    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 127);
    ctx.lineTo(488, 127);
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
      roughness: 0.9,
      metalness: 0.03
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
    titanium: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.16,
      metalness: 0.92,
      envMapIntensity: 2.0
    }),
    copperGreen: new THREE.MeshStandardMaterial({
      color: '#0f766e',
      roughness: 0.36,
      metalness: 0.62,
      envMapIntensity: 1.35
    }),
    sandstone: new THREE.MeshStandardMaterial({
      color: '#e7d8be',
      roughness: 0.58,
      metalness: 0.05
    }),
    ironOre: new THREE.MeshStandardMaterial({
      color: '#7c2d12',
      roughness: 0.84,
      metalness: 0.16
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
      opacity: 0.68,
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
      opacity: 0.86,
      envMapIntensity: 1.9
    })
  };
}

/**
 * Generates crisp illuminated plaque texture for each player's 3D Bilbao district nameplate.
 */
export function createNameplateTexture(
  name,
  coins,
  landmarkCount,
  accentHex,
  isTurn = false,
  districtLabel = 'VILLA DE BILBAO'
) {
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
  ctx.fillText(isTurn ? '★ TURNO ACTIVO' : String(districtLabel || 'VILLA DE BILBAO').toUpperCase(), 24, 82);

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
