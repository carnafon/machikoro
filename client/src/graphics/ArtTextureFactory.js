import * as THREE from 'three';

const imageCache = new Map();
const materialCache = new Map();

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function drawCoverImage(ctx, img, x, y, w, h) {
  const srcAspect = img.width / Math.max(1, img.height);
  const dstAspect = w / Math.max(1, h);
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
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export function wrapLines(text, maxChars = 16, maxLines = 2) {
  const str = String(text || '').trim();
  if (!str || str.length <= maxChars) return [str];
  const words = str.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  return [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(' ')];
}

/**
 * Deduplicated global image loader for 3D Three.js CanvasTextures.
 * Every `/cards/<game>/<id>.jpg` is fetched at most once per browser session.
 */
export function loadArtImage(url, onReady) {
  if (!url || typeof Image === 'undefined') return;
  const cached = imageCache.get(url);
  if (cached) {
    if (cached.loaded) onReady(cached.img);
    else if (!cached.failed) cached.callbacks.push(onReady);
    return;
  }
  const entry = { img: new Image(), loaded: false, failed: false, callbacks: [onReady] };
  entry.img.crossOrigin = 'anonymous';
  entry.img.onload = () => {
    entry.loaded = true;
    for (const cb of entry.callbacks) cb(entry.img);
    entry.callbacks.length = 0;
  };
  entry.img.onerror = () => {
    entry.failed = true;
    entry.callbacks.length = 0;
  };
  imageCache.set(url, entry);
  entry.img.src = url;
}

/**
 * Creates (and caches) a crisp framed 3D MeshStandardMaterial displaying a card,
 * tile, portrait, room, or board artwork with optional title banner, pill, badge, or water/tint wash.
 */
export function createArtTileMaterial({
  cacheKey,
  artUrl = null,
  width = 384,
  height = 384,
  title = '',
  subtitle = '',
  emoji = '🎴',
  borderColor = '#38bdf8',
  bgColor = '#0f172a',
  topLeftPill = '',
  topLeftBg = 'rgba(15, 23, 42, 0.88)',
  topLeftBorder = '#7dd3fc',
  topRightBadge = '',
  topRightBg = 'rgba(8, 17, 31, 0.88)',
  tintOverlay = null,
  waveLines = false,
  fullBleed = false,
  roughness = 0.38,
  metalness = 0.1,
  doubleSide = false
}) {
  if (cacheKey && materialCache.has(cacheKey)) {
    return materialCache.get(cacheKey);
  }

  const { canvas, ctx } = makeCanvas(width, height);
  const pad = Math.max(8, Math.round(Math.min(width, height) * 0.032));
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const radius = Math.max(12, Math.round(Math.min(width, height) * 0.048));
  const scale = Math.min(width, height) / 384;

  const paint = (img) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    drawRoundedRect(ctx, pad, pad, innerW, innerH, radius);
    ctx.clip();

    if (img) {
      drawCoverImage(ctx, img, pad, pad, innerW, innerH);
      if (tintOverlay) {
        ctx.fillStyle = tintOverlay;
        ctx.fillRect(pad, pad, innerW, innerH);
      }
      if (waveLines) {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
        ctx.lineWidth = Math.max(2, 4 * scale);
        for (let row = 0; row < 3; row++) {
          const wy = pad + innerH * (0.28 + row * 0.2);
          ctx.beginPath();
          for (let wx = pad; wx <= width - pad; wx += 12) {
            const dy = Math.sin((wx + row * 38) * 0.045) * 6 * scale;
            if (wx === pad) ctx.moveTo(wx, wy + dy);
            else ctx.lineTo(wx, wy + dy);
          }
          ctx.stroke();
        }
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, bgColor);
      grad.addColorStop(1, '#090d16');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, pad, innerW, innerH);

      ctx.font = `${Math.round(88 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, width / 2, height / 2 - (title ? 20 * scale : 0));
    }

    if (!fullBleed && (title || subtitle)) {
      const scrimH = Math.round(height * (subtitle ? 0.36 : 0.3));
      const scrimY = height - pad - scrimH;
      const scrim = ctx.createLinearGradient(0, scrimY, 0, height - pad);
      scrim.addColorStop(0, 'rgba(4, 10, 22, 0)');
      scrim.addColorStop(0.4, 'rgba(4, 10, 22, 0.72)');
      scrim.addColorStop(1, 'rgba(4, 10, 22, 0.94)');
      ctx.fillStyle = scrim;
      ctx.fillRect(pad, scrimY, innerW, scrimH);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
      ctx.shadowBlur = 8;

      if (title) {
        const lines = wrapLines(title, Math.max(12, Math.round(innerW / (17 * scale))), subtitle ? 1 : 2);
        ctx.fillStyle = '#f8fafc';
        if (lines.length === 1) {
          ctx.font = `800 ${Math.round(25 * scale)}px "Space Grotesk", sans-serif`;
          const ty = subtitle ? height - pad - 54 * scale : height - pad - 34 * scale;
          ctx.fillText(lines[0], width / 2, ty, innerW - 24 * scale);
        } else {
          ctx.font = `800 ${Math.round(22 * scale)}px "Space Grotesk", sans-serif`;
          ctx.fillText(lines[0], width / 2, height - pad - 52 * scale, innerW - 24 * scale);
          ctx.fillText(lines[1], width / 2, height - pad - 24 * scale, innerW - 24 * scale);
        }
      }

      if (subtitle) {
        ctx.fillStyle = borderColor === '#0f172a' ? '#fde047' : borderColor;
        ctx.font = `700 ${Math.round(19 * scale)}px "Inter", sans-serif`;
        ctx.fillText(subtitle, width / 2, height - pad - 22 * scale, innerW - 24 * scale);
      }
      ctx.shadowBlur = 0;
    }

    if (topLeftPill) {
      const pillH = Math.round(36 * scale);
      const pillW = Math.min(innerW - 76 * scale, Math.max(108 * scale, (topLeftPill.length * 11 + 28) * scale));
      drawRoundedRect(ctx, pad + 10 * scale, pad + 10 * scale, pillW, pillH, pillH / 2);
      ctx.fillStyle = topLeftBg;
      ctx.fill();
      ctx.strokeStyle = topLeftBorder;
      ctx.lineWidth = Math.max(2, 3 * scale);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 ${Math.round(17 * scale)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(topLeftPill, pad + 10 * scale + pillW / 2, pad + 10 * scale + pillH / 2 + 1, pillW - 14 * scale);
    }

    if (topRightBadge) {
      const r = Math.round(28 * scale);
      const bx = width - pad - r - 10 * scale;
      const by = pad + r + 10 * scale;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = topRightBg;
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(2.5, 4 * scale);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      const isText = /[A-Za-z0-9+]/.test(topRightBadge);
      ctx.font = isText
        ? `800 ${Math.round(20 * scale)}px "Space Grotesk", sans-serif`
        : `${Math.round(28 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(topRightBadge, bx, by + 1, r * 1.7);
    }

    ctx.restore();

    drawRoundedRect(ctx, pad, pad, innerW, innerH, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(5, Math.round(9 * scale));
    ctx.stroke();

    drawRoundedRect(ctx, pad + 4 * scale, pad + 4 * scale, innerW - 8 * scale, innerH - 8 * scale, Math.max(6, radius - 4));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.stroke();
  };

  paint(null);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
  });

  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      paint(img);
      tex.needsUpdate = true;
    });
  }

  if (cacheKey) materialCache.set(cacheKey, mat);
  return mat;
}

/**
 * Creates a circular tabletop mat / centerpiece texture blending a game's signature
 * artwork softly into the board surface so 3D pieces above remain crystal-clear.
 */
export function createTableMedallionMaterial({
  cacheKey,
  artUrl,
  baseHex = '#111827',
  rimHex = '#facc15',
  artOpacity = 0.42,
  size = 512,
  roughness = 0.6,
  metalness = 0.14
}) {
  if (cacheKey && materialCache.has(cacheKey)) {
    return materialCache.get(cacheKey);
  }

  const { canvas, ctx } = makeCanvas(size, size);
  const half = size / 2;

  const paint = (img) => {
    ctx.clearRect(0, 0, size, size);
    const bgGrad = ctx.createRadialGradient(half, half, 20, half, half, half);
    bgGrad.addColorStop(0, baseHex);
    bgGrad.addColorStop(1, '#070b14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, half - 14, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = artOpacity;
      drawCoverImage(ctx, img, 0, 0, size, size);
      ctx.restore();

      // Radial dark vignette around outer perimeter so rim & outer seats stay super readable
      const vig = ctx.createRadialGradient(half, half, half * 0.25, half, half, half);
      vig.addColorStop(0, 'rgba(7, 11, 20, 0.08)');
      vig.addColorStop(0.72, 'rgba(7, 11, 20, 0.45)');
      vig.addColorStop(1, 'rgba(7, 11, 20, 0.88)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, size, size);
    }

    // Ornate double gold/accent ring
    ctx.strokeStyle = rimHex;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(half, half, half - 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  paint(null);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness
  });

  if (artUrl) {
    loadArtImage(artUrl, (img) => {
      paint(img);
      tex.needsUpdate = true;
    });
  }

  if (cacheKey) materialCache.set(cacheKey, mat);
  return mat;
}

/**
 * Helper to create a 3D flat tile/card box with artwork on the top (+Y) face.
 */
export function createFlatArtMesh(width, thickness, depth, topMat, sideColor = 0x1e293b) {
  const sideMat = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.55, metalness: 0.12 });
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, thickness, depth),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
  );
}

/**
 * Helper to create a 3D standing card/portrait standee with artwork on front (+Z) & back (-Z).
 */
export function createStandeeArtMesh(width, height, thickness, faceMat, sideColor = 0x1e293b) {
  const sideMat = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.5, metalness: 0.15 });
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, height, thickness),
    [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]
  );
}
