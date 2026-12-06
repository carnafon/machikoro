import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function toTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an architectural PMREM Environment Map so glass, marble, water,
 * and brushed aluminum show realistic sky, sun, and horizon reflections.
 */
export function createCityEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  // Gradient sky sphere
  const skyGeo = new THREE.SphereGeometry(50, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#1d4ed8') },
      midColor: { value: new THREE.Color('#93c5fd') },
      horizonColor: { value: new THREE.Color('#fde68a') },
      groundColor: { value: new THREE.Color('#1e293b') }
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
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 col = groundColor;
        if (y >= 0.0) {
          col = mix(horizonColor, midColor, smoothstep(0.0, 0.3, y));
          col = mix(col, topColor, smoothstep(0.25, 0.9, y));
        } else {
          col = mix(horizonColor * 0.45, groundColor, smoothstep(0.0, -0.35, y));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Bright sun disc reflection highlight
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4, 16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 2.8) })
  );
  sunDisc.position.set(28, 22, 18);
  envScene.add(sunDisc);

  // Warm city reflection bounce strips
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.5, 1.8) });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), stripMat);
    panel.position.set(Math.cos(a) * 34, 4, Math.sin(a) * 34);
    panel.lookAt(0, 4, 0);
    envScene.add(panel);
  }

  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return envRT.texture;
}

export function createProceduralMaterials() {
  // 1. Polished Carrara Marble (for mall interiors)
  const marbleColor = makeCanvas(512, 512);
  {
    const { ctx } = marbleColor;
    ctx.fillStyle = '#ece9e2';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle tonal variation per marble slab
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const shade = 232 + Math.floor(Math.random() * 14);
        ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 7})`;
        ctx.fillRect(gx * 128 + 2, gy * 128 + 2, 124, 124);
      }
    }

    // Organic marble veins
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    for (let i = 0; i < 28; i++) {
      ctx.lineWidth = 0.8 + Math.random() * 2.2;
      ctx.beginPath();
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (Math.random() - 0.35) * 90;
        y += (Math.random() - 0.35) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Crisp grout grid
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }

  // 2. Architectural Granite Plaza Paving (for plot ground & sidewalks)
  const plazaCanvas = makeCanvas(512, 512);
  {
    const { ctx } = plazaCanvas;
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        const v = 96 + Math.floor(Math.random() * 16);
        ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 11})`;
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
    }
    // Fine stone speckle
    for (let i = 0; i < 4000; i++) {
      const a = Math.random() * 0.1;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }

  // 3. Urban Asphalt Texture
  const asphaltCanvas = makeCanvas(512, 512);
  {
    const { ctx } = asphaltCanvas;
    ctx.fillStyle = '#1f2430';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 22 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 8})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }

  // 4. Skyscraper Glass Curtain-Wall (Color + Emissive Window Grid)
  const skyColor = makeCanvas(256, 512);
  const skyEmissive = makeCanvas(256, 512);
  {
    const c = skyColor.ctx;
    const e = skyEmissive.ctx;
    c.fillStyle = '#1e293b';
    c.fillRect(0, 0, 256, 512);
    e.fillStyle = '#000000';
    e.fillRect(0, 0, 256, 512);

    const cols = 8;
    const rows = 20;
    const cw = 256 / cols;
    const rh = 512 / rows;

    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const lit = Math.random() < 0.42;
        const warm = Math.random() < 0.65;
        c.fillStyle = lit
          ? warm
            ? '#64748b'
            : '#475569'
          : '#0f172a';
        c.fillRect(col * cw + 3, r * rh + 4, cw - 6, rh - 8);

        if (lit) {
          const brightness = 0.45 + Math.random() * 0.55;
          e.fillStyle = warm
            ? `rgba(255, 224, 155, ${brightness})`
            : `rgba(147, 210, 255, ${brightness})`;
          e.fillRect(col * cw + 4, r * rh + 5, cw - 8, rh - 10);
        }
      }
    }
  }

  // 5. Warm Architectural Wood Slats (Cafes & Lounges)
  const woodCanvas = makeCanvas(256, 256);
  {
    const { ctx } = woodCanvas;
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      const shade = 118 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.65)}, ${Math.round(shade * 0.36)})`;
      ctx.fillRect(0, y + 1, 256, 14);
    }
  }

  const marbleTex = toTexture(marbleColor.canvas, 1, 1, true);
  const plazaTex = toTexture(plazaCanvas.canvas, 6, 6, true);
  const asphaltTex = toTexture(asphaltCanvas.canvas, 12, 12, true);
  const skyColorTex = toTexture(skyColor.canvas, 2, 3, true);
  const skyEmissiveTex = toTexture(skyEmissive.canvas, 2, 3, true);
  const woodTex = toTexture(woodCanvas.canvas, 2, 2, true);

  return {
    marble: new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.16,
      metalness: 0.1,
      envMapIntensity: 1.35
    }),
    darkMarble: new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.14,
      metalness: 0.25,
      envMapIntensity: 1.5
    }),
    plaza: new THREE.MeshStandardMaterial({
      map: plazaTex,
      roughness: 0.72,
      metalness: 0.05
    }),
    asphalt: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.04
    }),
    steel: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.24,
      metalness: 0.85,
      envMapIntensity: 1.3
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.75,
      envMapIntensity: 1.1
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.22,
      metalness: 0.9,
      envMapIntensity: 1.5
    }),
    wood: new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.55,
      metalness: 0.05
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#bfe3ff',
      roughness: 0.06,
      metalness: 0.12,
      transparent: true,
      opacity: 0.44,
      reflectivity: 1.0,
      envMapIntensity: 1.8
    }),
    tintedGlass: new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.78,
      reflectivity: 1.0,
      envMapIntensity: 1.9
    }),
    water: new THREE.MeshPhysicalMaterial({
      color: '#06b6d4',
      emissive: '#0e7490',
      emissiveIntensity: 0.25,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 2.0
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: '#15803d',
      roughness: 0.78,
      metalness: 0.02
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: '#5c4033',
      roughness: 0.9
    }),
    warmInterior: new THREE.MeshStandardMaterial({
      color: '#fff7ed',
      emissive: '#ffedd5',
      emissiveIntensity: 0.65,
      roughness: 0.4
    }),
    skyscraper: new THREE.MeshStandardMaterial({
      map: skyColorTex,
      emissive: '#ffffff',
      emissiveMap: skyEmissiveTex,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.72,
      envMapIntensity: 1.6
    }),
    whiteConcrete: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.52,
      metalness: 0.08
    })
  };
}

/**
 * Creates a crisp illuminated canvas texture for mall monuments and store signs.
 */
export function createSignTexture(title, subtitle, accentColor = '#38bdf8') {
  const { canvas, ctx } = makeCanvas(512, 144);
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, 512, 144);

  // Subtle accent gradient glow
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, accentColor);
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 134, 512, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Space Grotesk", Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.slice(0, 22), 256, subtitle ? 58 : 74);

  if (subtitle) {
    ctx.fillStyle = accentColor;
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText(subtitle.slice(0, 30), 256, 106);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
