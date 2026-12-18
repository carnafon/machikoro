// Lazy-loaded offline SVG QR code generator for room invites (zero bytes on initial page load)

let qrModulePromise = null;

export async function renderInviteQR(containerEl, url) {
  if (!containerEl || !url) return;
  containerEl.innerHTML = '<div class="qr-loading">⏳ Generando QR...</div>';
  try {
    if (!qrModulePromise) {
      qrModulePromise = import('qrcode');
    }
    const mod = await qrModulePromise;
    const QRCode = mod.default || mod;
    const svg = await QRCode.toString(url, {
      type: 'svg',
      margin: 2,
      width: 196,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });
    containerEl.innerHTML = `<div class="qr-svg-wrap">${svg}</div>`;
  } catch (err) {
    console.warn('QR render error:', err);
    containerEl.innerHTML = '<div class="qr-loading">No se pudo generar el QR. Usa el enlace de arriba.</div>';
  }
}
