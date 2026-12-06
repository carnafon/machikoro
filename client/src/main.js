import './styles/main.css';
import {
  BUILDINGS,
  MARKETING_CAMPAIGNS,
  SHOP_CATEGORIES,
  MAX_BUILDING_LEVEL,
  getUpgradeCost,
  getDemolishRefund
} from '@shared/catalog.js';
import { BRAND_COLORS, CITY_PLOTS, tileKey } from '@shared/cityLayout.js';
import { SceneManager } from './graphics/SceneManager.js';
import { CameraController } from './controls/CameraController.js';
import { GameClient } from './network/GameClient.js';

// === APP STATE ===
const state = {
  inGame: false,
  roomId: null,
  isPublic: true,
  mySlotIndex: -1,
  snapshot: null,
  selectedColor: BRAND_COLORS[0],
  activeTab: 'shop',
  selectedTool: null, // { type: 'build', buildingId, rotation } | { type: 'demolish' } | null
  inspected: null, // { type: 'tile', slotIndex, gx, gz } | { type: 'rival', slotIndex }
  isDraggingSlider: false,
  chatTab: 'news',
  chatMessages: []
};

// === DOM REFERENCES ===
const canvas = document.getElementById('game-canvas');
const worldOverlay = document.getElementById('world-overlay');
const lobbyOverlay = document.getElementById('lobby-overlay');
const lobbyError = document.getElementById('lobby-error');
const lobbyOnlineInfo = document.getElementById('lobby-online-info');
const inputOwner = document.getElementById('input-owner');
const inputMall = document.getElementById('input-mall');
const inputRoomCode = document.getElementById('input-room-code');
const colorPicker = document.getElementById('color-picker');

const hud = document.getElementById('hud');
const hudCash = document.getElementById('hud-cash');
const hudIncome = document.getElementById('hud-income');
const hudShare = document.getElementById('hud-share');
const marketShareBar = document.getElementById('market-share-bar');
const hudRating = document.getElementById('hud-rating');
const hudShoppers = document.getElementById('hud-shoppers');
const hudClock = document.getElementById('hud-clock');
const hudDayIcon = document.getElementById('hud-day-icon');
const hudRoomId = document.getElementById('hud-room-id');
const campaignBanner = document.getElementById('campaign-banner');

const inspectorPanel = document.getElementById('inspector-panel');
const dockContent = document.getElementById('dock-content');
const toolBanner = document.getElementById('tool-banner');
const toolBannerText = document.getElementById('tool-banner-text');

const chatDrawer = document.getElementById('chat-drawer');
const newsList = document.getElementById('news-list');
const chatList = document.getElementById('chat-list');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const toastContainer = document.getElementById('toast-container');

// === HELPERS ===
function formatMoney(n) {
  return '$' + Math.round(n || 0).toLocaleString('es-ES');
}

function showToast(text, level = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${level === 'error' ? 'error' : ''}`;
  el.textContent = text;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

function getMyMall() {
  if (!state.snapshot || state.mySlotIndex < 0) return null;
  return state.snapshot.malls[state.mySlotIndex] || null;
}

function spawnWorldOverlay(x, z, className, text) {
  if (worldOverlay.childElementCount > 24) return;
  const pt = sceneManager.projectToScreen(x, 3.2, z);
  if (!pt) return;
  const el = document.createElement('div');
  el.className = className;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  el.textContent = text;
  worldOverlay.appendChild(el);
  setTimeout(() => el.remove(), className.includes('thought') ? 3450 : 1500);
}

// === 3D SCENE & CAMERA ===
const sceneManager = new SceneManager(canvas);

const cameraController = new CameraController(sceneManager.camera, canvas, {
  onHover: (clientX, clientY) => {
    if (!state.inGame || state.selectedTool?.type !== 'build') {
      sceneManager.updateGhost(null);
      return;
    }
    const hit = sceneManager.raycastGround(clientX, clientY);
    if (!hit?.grid || hit.grid.slotIndex !== state.mySlotIndex) {
      sceneManager.updateGhost(null);
      return;
    }
    const mall = getMyMall();
    const occupied = Boolean(mall?.tiles[tileKey(hit.grid.gx, hit.grid.gz)]);
    const def = BUILDINGS[state.selectedTool.buildingId];
    const canAfford = (mall?.cash || 0) >= (def?.cost || 0);
    sceneManager.updateGhost(
      state.selectedTool.buildingId,
      hit.grid.slotIndex,
      hit.grid.gx,
      hit.grid.gz,
      !occupied && canAfford,
      state.selectedTool.rotation
    );
  },
  onTap: (clientX, clientY) => {
    if (!state.inGame) return;
    const hit = sceneManager.raycastGround(clientX, clientY);
    if (!hit?.grid) {
      closeInspector();
      return;
    }
    const { slotIndex, gx, gz } = hit.grid;

    // 1. Demolish tool active
    if (state.selectedTool?.type === 'demolish') {
      if (slotIndex !== state.mySlotIndex) {
        showToast('Solo puedes demoler en tu propio centro comercial.', 'error');
        return;
      }
      client.send({ type: 'demolish', gx, gz });
      return;
    }

    // 2. Build tool active
    if (state.selectedTool?.type === 'build') {
      if (slotIndex !== state.mySlotIndex) {
        showToast('Toca una casilla libre dentro de tu parcela iluminada.', 'error');
        return;
      }
      client.send({
        type: 'place',
        gx,
        gz,
        buildingId: state.selectedTool.buildingId,
        rotation: state.selectedTool.rotation
      });
      return;
    }

    // 3. Inspection mode (tap own building OR rival mall!)
    if (slotIndex === state.mySlotIndex) {
      const mall = getMyMall();
      const tile = mall?.tiles[tileKey(gx, gz)];
      if (tile) {
        state.inspected = { type: 'tile', slotIndex, gx, gz };
        sceneManager.setSelectedTile(slotIndex, gx, gz);
        renderInspector();
      } else {
        closeInspector();
      }
    } else {
      state.inspected = { type: 'rival', slotIndex };
      sceneManager.setSelectedTile(null, null, null);
      renderInspector();
    }
  }
});

// === WEBSOCKET CLIENT ===
const client = new GameClient({
  onOpen: () => {
    lobbyOnlineInfo.textContent = 'Servidor conectado · Listo para jugar';
  },
  onClose: () => {
    lobbyOnlineInfo.textContent = 'Reconectando con la nube...';
    if (state.inGame) {
      showToast('Conexión perdida. Reconectando con el servidor...', 'error');
    }
  },
  onMessage: (msg) => {
    if (msg.type === 'hello') {
      const players = msg.stats?.totalPlayers || 0;
      lobbyOnlineInfo.textContent = `${players} jugadores activos · Salas con rivales IA listas`;
    } else if (msg.type === 'error') {
      lobbyError.textContent = msg.error;
      lobbyError.classList.remove('hidden');
    } else if (msg.type === 'toast') {
      showToast(msg.text, msg.level);
    } else if (msg.type === 'joined') {
      state.inGame = true;
      state.roomId = msg.roomId;
      state.isPublic = msg.isPublic;
      state.mySlotIndex = msg.slotIndex;
      state.snapshot = msg.snapshot;
      state.chatMessages = msg.snapshot.chatMessages || [];

      lobbyOverlay.classList.add('hidden');
      hud.classList.remove('hidden');
      hudRoomId.textContent = msg.roomId;

      sceneManager.setMySlot(msg.slotIndex);
      sceneManager.syncState(msg.snapshot);
      cameraController.focusPlot(msg.slotIndex);

      renderHUD();
      renderDock();
      renderNews();
      renderChat();

      showToast(`¡Bienvenido a ${msg.snapshot.malls[msg.slotIndex].mallName}! Construye tiendas o ajusta precios para vencer a los rivales.`);
    } else if (msg.type === 'state' && state.inGame) {
      state.snapshot = { ...state.snapshot, ...msg.data };
      sceneManager.syncState(state.snapshot);

      // Show floating 3D popups & RCT-style thoughts
      if (Array.isArray(msg.data.popups)) {
        for (const p of msg.data.popups) {
          if (p.slotIndex === state.mySlotIndex) {
            spawnWorldOverlay(p.x, p.z, 'world-popup', `+$${p.amount}`);
          }
        }
      }
      if (Array.isArray(msg.data.thoughts)) {
        for (const t of msg.data.thoughts) {
          spawnWorldOverlay(t.x, t.z, `world-thought mood-${t.mood}`, t.text);
        }
      }

      renderHUD();
      renderDockAffordability();
      if (state.inspected && !state.isDraggingSlider) renderInspector();
      renderNews();
    } else if (msg.type === 'chat') {
      state.chatMessages.push(msg.message);
      if (state.chatMessages.length > 40) state.chatMessages.shift();
      renderChat();
    }
  }
});
client.connect();

// === LOBBY SETUP ===
function initLobby() {
  // Check URL invite code (?room=MALL-XXXX)
  const params = new URLSearchParams(window.location.search);
  const invitedRoom = params.get('room');
  if (invitedRoom) {
    inputRoomCode.value = invitedRoom.toUpperCase();
  }

  // Prefill friendly defaults
  const savedOwner = localStorage.getItem('mm_owner') || '';
  const savedMall = localStorage.getItem('mm_mall') || '';
  inputOwner.value = savedOwner || 'Director';
  inputMall.value = savedMall || 'Galería Horizonte';

  BRAND_COLORS.forEach((hex, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-swatch ${idx === 0 ? 'selected' : ''}`;
    btn.style.background = hex;
    btn.addEventListener('click', () => {
      state.selectedColor = hex;
      colorPicker.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('selected'));
      btn.classList.add('selected');
    });
    colorPicker.appendChild(btn);
  });

  const submitJoin = (mode) => {
    lobbyError.classList.add('hidden');
    const ownerName = inputOwner.value.trim() || 'Director';
    const mallName = inputMall.value.trim() || `Galería ${ownerName}`;
    localStorage.setItem('mm_owner', ownerName);
    localStorage.setItem('mm_mall', mallName);

    const ok = client.send({
      type: 'join',
      mode,
      roomCode: inputRoomCode.value.trim().toUpperCase(),
      ownerName,
      mallName,
      color: state.selectedColor
    });
    if (!ok) {
      lobbyError.textContent = 'Esperando conexión con el servidor... intenta en un segundo.';
      lobbyError.classList.remove('hidden');
    }
  };

  document.getElementById('btn-join-public').addEventListener('click', () => submitJoin('public'));
  document.getElementById('btn-create-private').addEventListener('click', () => submitJoin('create'));
  document.getElementById('btn-join-private').addEventListener('click', () => {
    if (!inputRoomCode.value.trim()) {
      lobbyError.textContent = 'Introduce un código de sala (ej. MALL-7K2P).';
      lobbyError.classList.remove('hidden');
      return;
    }
    submitJoin('private');
  });
}

// === HUD & MARKET SHARE ===
function renderHUD() {
  const mall = getMyMall();
  if (!mall || !state.snapshot) return;

  hudCash.textContent = formatMoney(mall.cash);
  const net = mall.netIncomePerMin || 0;
  hudIncome.textContent = `${net >= 0 ? '+' : ''}${formatMoney(net)}/m`;
  hudIncome.className = `income-badge ${net >= 0 ? 'positive' : 'negative'}`;

  hudShare.textContent = `${mall.metrics.marketShare}%`;
  hudRating.textContent = mall.metrics.rating.toFixed(1);
  hudShoppers.textContent = String(mall.metrics.activeShoppers);
  hudClock.textContent = state.snapshot.clock || '12:00';

  const h = state.snapshot.cityTime || 12;
  hudDayIcon.textContent = h >= 6 && h < 19 ? '☀️' : h >= 19 && h < 21 ? '🌇' : '🌙';

  // Live 4-mall competitive market share bar
  marketShareBar.innerHTML = state.snapshot.malls
    .map(
      (m) =>
        `<div class="share-segment" style="width:${Math.max(4, m.metrics.marketShare)}%;background:${m.color}" title="${m.mallName}: ${m.metrics.marketShare}%"></div>`
    )
    .join('');

  // Active marketing banner
  if (mall.activeCampaign && mall.activeCampaign.endsAt > Date.now()) {
    const secs = Math.max(0, Math.ceil((mall.activeCampaign.endsAt - Date.now()) / 1000));
    campaignBanner.textContent = `📣 ${mall.activeCampaign.name} activa · ${secs}s restantes`;
    campaignBanner.classList.remove('hidden');
  } else {
    campaignBanner.classList.add('hidden');
  }
}

// === BOTTOM BUILD DOCK ===
function setTool(tool) {
  state.selectedTool = tool;
  sceneManager.updateGhost(null);
  document.getElementById('btn-demolish-mode').classList.toggle('active', tool?.type === 'demolish');

  if (!tool) {
    toolBanner.classList.add('hidden');
  } else if (tool.type === 'demolish') {
    toolBannerText.textContent = '🔨 Modo Demoler: toca un edificio de tu centro (reembolso 45%)';
    document.getElementById('btn-rotate-build').classList.add('hidden');
    toolBanner.classList.remove('hidden');
    closeInspector();
  } else if (tool.type === 'build') {
    const def = BUILDINGS[tool.buildingId];
    toolBannerText.textContent = `${def.icon} ${def.name} (${formatMoney(def.cost)}) · Toca una casilla libre`;
    document.getElementById('btn-rotate-build').classList.remove('hidden');
    toolBanner.classList.remove('hidden');
    closeInspector();
  }
  renderDock();
}

function renderDock() {
  const mall = getMyMall();
  const cash = mall?.cash || 0;
  dockContent.innerHTML = '';

  if (state.activeTab === 'marketing') {
    // Quick global price bar + campaigns
    const globalCard = document.createElement('div');
    globalCard.className = 'rival-card';
    globalCard.style.borderLeftColor = '#38bdf8';
    const avgPct = Math.round((mall?.metrics.avgPriceIndex || 1) * 100);
    globalCard.innerHTML = `
      <div class="rival-card-head"><span>🏷️ Precios Globales</span><span>${avgPct}%</span></div>
      <div class="rival-card-sub" style="display:flex;gap:5px;margin-top:6px;">
        <button class="mini-btn" data-gp="0.8">Rebajas 80%</button>
        <button class="mini-btn" data-gp="1.0">Justo 100%</button>
        <button class="mini-btn" data-gp="1.25">Lujo 125%</button>
      </div>
    `;
    globalCard.querySelectorAll('[data-gp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        client.send({ type: 'set_global_price', priceMultiplier: Number(btn.dataset.gp) });
        showToast(`Precios globales ajustados al ${Math.round(Number(btn.dataset.gp) * 100)}%`);
      });
    });
    dockContent.appendChild(globalCard);

    for (const camp of Object.values(MARKETING_CAMPAIGNS)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `build-card ${cash < camp.cost ? 'cant-afford' : ''}`;
      card.dataset.cost = camp.cost;
      card.innerHTML = `
        <div class="card-top"><span class="card-icon">${camp.icon}</span><span class="card-cost">${formatMoney(camp.cost)}</span></div>
        <div class="card-name">${camp.name}</div>
        <div class="card-meta">+${camp.appealBonus} atracción · ${camp.durationSec}s</div>
      `;
      card.addEventListener('click', () => {
        client.send({ type: 'marketing', campaignId: camp.id });
      });
      dockContent.appendChild(card);
    }
    return;
  }

  if (state.activeTab === 'rivals') {
    if (!state.snapshot) return;
    const sorted = [...state.snapshot.malls].sort((a, b) => b.metrics.marketShare - a.metrics.marketShare);
    sorted.forEach((m, rank) => {
      const isMe = m.slotIndex === state.mySlotIndex;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'rival-card';
      card.style.borderLeftColor = m.color;
      card.innerHTML = `
        <div class="rival-card-head">
          <span>#${rank + 1} ${m.mallName} ${isMe ? '(Tú)' : ''}</span>
          <span style="color:${m.color}">${m.metrics.marketShare}%</span>
        </div>
        <div class="rival-card-sub">
          ${m.isAI ? '🤖 IA' : '👤 ' + m.ownerName} · ⭐${m.metrics.rating.toFixed(1)} · Precios ${Math.round(m.metrics.avgPriceIndex * 100)}% · 🏪${m.metrics.shopCount}
        </div>
      `;
      card.addEventListener('click', () => {
        cameraController.focusPlot(m.slotIndex);
        if (!isMe) {
          state.inspected = { type: 'rival', slotIndex: m.slotIndex };
          renderInspector();
        }
      });
      dockContent.appendChild(card);
    });
    return;
  }

  // Build items (shop / structure / service)
  const items = Object.values(BUILDINGS).filter((b) => b.tab === state.activeTab);
  for (const b of items) {
    const isSelected = state.selectedTool?.type === 'build' && state.selectedTool.buildingId === b.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `build-card ${isSelected ? 'selected' : ''} ${cash < b.cost ? 'cant-afford' : ''}`;
    card.dataset.cost = b.cost;
    const sub = b.category
      ? `${SHOP_CATEGORIES[b.category]?.label || ''} · $${b.upkeep}/m`
      : b.cleanliness
        ? `Limpieza +${b.cleanliness}`
        : b.security
          ? `Seguridad +${b.security}`
          : b.trafficBonus
            ? `Tráfico +${Math.round(b.trafficBonus * 100)}%`
            : `Confort +${b.comfort || 0}`;

    card.innerHTML = `
      <div class="card-top">
        <span class="card-icon">${b.icon}</span>
        <span class="card-cost">${formatMoney(b.cost)}</span>
      </div>
      <div class="card-name">${b.name}</div>
      <div class="card-meta">${sub}</div>
    `;
    card.addEventListener('click', () => {
      if (isSelected) {
        setTool(null);
      } else {
        setTool({ type: 'build', buildingId: b.id, rotation: 0 });
      }
    });
    dockContent.appendChild(card);
  }
}

function renderDockAffordability() {
  const cash = getMyMall()?.cash || 0;
  dockContent.querySelectorAll('.build-card[data-cost]').forEach((card) => {
    const cost = Number(card.dataset.cost);
    card.classList.toggle('cant-afford', cash < cost);
  });
  if (state.activeTab === 'rivals') renderDock();
}

// === CONTEXTUAL INSPECTOR (OWN TILE OR RIVAL MALL) ===
function closeInspector() {
  state.inspected = null;
  inspectorPanel.classList.add('hidden');
  sceneManager.setSelectedTile(null, null, null);
}

function renderInspector() {
  if (!state.inspected || !state.snapshot) {
    closeInspector();
    return;
  }

  if (state.inspected.type === 'rival') {
    const rival = state.snapshot.malls[state.inspected.slotIndex];
    const me = getMyMall();
    if (!rival) return closeInspector();

    const priceDiff = Math.round((rival.metrics.avgPriceIndex - (me?.metrics.avgPriceIndex || 1)) * 100);
    const tip =
      rival.metrics.avgPriceIndex > 1.05
        ? '💡 Sus precios son altos: baja tus precios al 85%-90% para robarle familias y estudiantes.'
        : rival.metrics.cleanliness < 62
          ? '💡 Su limpieza está cayendo: refuerza tu confort y lanza Rebajas Flash.'
          : '💡 Rival muy competitivo: diversifica con Cine 3D, Tech o Joyería VIP.';

    inspectorPanel.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-title">
          <span style="font-size:22px">🏢</span>
          <div>
            <h3 style="color:${rival.color}">${rival.mallName}</h3>
            <div class="inspector-sub">${rival.isAI ? 'Rival IA' : 'Jugador: ' + rival.ownerName} · ${CITY_PLOTS[rival.slotIndex].districtName}</div>
          </div>
        </div>
        <button class="close-btn" id="btn-close-insp">✕</button>
      </div>
      <div class="stat-grid">
        <div class="stat-box"><span>Cuota Mercado</span><strong>${rival.metrics.marketShare}%</strong></div>
        <div class="stat-box"><span>Valoración</span><strong>⭐ ${rival.metrics.rating.toFixed(1)}</strong></div>
        <div class="stat-box"><span>Precio Medio</span><strong>${Math.round(rival.metrics.avgPriceIndex * 100)}% (${priceDiff >= 0 ? '+' : ''}${priceDiff}%)</strong></div>
        <div class="stat-box"><span>Tiendas / Rubros</span><strong>${rival.metrics.shopCount} / ${rival.metrics.categoryCount}</strong></div>
        <div class="stat-box"><span>Limpieza</span><strong>${rival.metrics.cleanliness}%</strong></div>
        <div class="stat-box"><span>Confort</span><strong>${rival.metrics.comfort}%</strong></div>
      </div>
      <div class="price-compare" style="background:rgba(255,255,255,0.05);padding:8px;border-radius:10px;">${tip}</div>
    `;
    inspectorPanel.classList.remove('hidden');
    inspectorPanel.querySelector('#btn-close-insp').addEventListener('click', closeInspector);
    return;
  }

  // Own tile inspection
  const mall = getMyMall();
  const { gx, gz } = state.inspected;
  const tile = mall?.tiles[tileKey(gx, gz)];
  if (!tile) return closeInspector();

  const def = BUILDINGS[tile.buildingId];
  const upCost = getUpgradeCost(tile.buildingId, tile.level);
  const refund = getDemolishRefund(tile.buildingId, tile.level);

  let priceBlock = '';
  if (def.kind === 'shop') {
    const pct = Math.round(tile.priceMultiplier * 100);
    const cityAvg = state.snapshot.cityAvgByCategory?.[def.category] || 1.0;
    const diffPct = Math.round((tile.priceMultiplier - cityAvg) * 100);
    const compText =
      diffPct < -3
        ? `🟢 ${Math.abs(diffPct)}% más barato que la media de la ciudad (¡robas clientes!)`
        : diffPct > 3
          ? `🟠 ${diffPct}% más caro que la competencia (más margen, menos visitas)`
          : '⚪ En línea con los precios de la ciudad';

    priceBlock = `
      <div class="price-control">
        <div class="price-control-head">
          <span>Estrategia de Precios</span>
          <strong id="slider-price-label">${pct}% ($${Math.round(def.basePrice * tile.priceMultiplier)})</strong>
        </div>
        <input id="slider-tile-price" class="price-slider" type="range" min="65" max="150" step="5" value="${pct}" />
        <div class="price-compare">${compText}</div>
      </div>
    `;
  }

  inspectorPanel.innerHTML = `
    <div class="inspector-header">
      <div class="inspector-title">
        <span style="font-size:24px">${def.icon}</span>
        <div>
          <h3>${def.name} <span style="color:#facc15">Nv.${tile.level}</span></h3>
          <div class="inspector-sub">${def.desc}</div>
        </div>
      </div>
      <button class="close-btn" id="btn-close-insp">✕</button>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><span>Mantenimiento</span><strong>$${Math.round(def.upkeep * (1 + (tile.level - 1) * 0.35))}/m</strong></div>
      <div class="stat-box"><span>${def.kind === 'shop' ? 'Ingresos Totales' : 'Prestigio'}</span><strong>${def.kind === 'shop' ? formatMoney(tile.revenueTotal) : '+' + Math.round((def.prestige || 0) * (1 + (tile.level - 1) * 0.42))}</strong></div>
    </div>
    ${priceBlock}
    <div class="inspector-actions">
      ${
        upCost
          ? `<button id="btn-insp-upgrade" class="btn-small btn-upgrade">⬆️ Mejorar (${formatMoney(upCost)})</button>`
          : `<button class="btn-small" style="background:rgba(255,255,255,0.1)" disabled>★ Nivel Máximo</button>`
      }
      <button id="btn-insp-demolish" class="btn-small btn-danger">🔨 +${formatMoney(refund)}</button>
    </div>
  `;

  inspectorPanel.classList.remove('hidden');
  inspectorPanel.querySelector('#btn-close-insp').addEventListener('click', closeInspector);

  const slider = inspectorPanel.querySelector('#slider-tile-price');
  if (slider) {
    const label = inspectorPanel.querySelector('#slider-price-label');
    slider.addEventListener('pointerdown', () => {
      state.isDraggingSlider = true;
    });
    slider.addEventListener('input', (e) => {
      state.isDraggingSlider = true;
      const val = Number(e.target.value);
      if (label) label.textContent = `${val}% ($${Math.round((def.basePrice * val) / 100)})`;
    });
    slider.addEventListener('change', (e) => {
      state.isDraggingSlider = false;
      client.send({ type: 'set_price', gx, gz, priceMultiplier: Number(e.target.value) / 100 });
    });
    slider.addEventListener('pointercancel', () => {
      state.isDraggingSlider = false;
    });
  }

  const btnUp = inspectorPanel.querySelector('#btn-insp-upgrade');
  if (btnUp) {
    btnUp.addEventListener('click', () => {
      client.send({ type: 'upgrade', gx, gz });
    });
  }

  inspectorPanel.querySelector('#btn-insp-demolish').addEventListener('click', () => {
    client.send({ type: 'demolish', gx, gz });
    closeInspector();
  });
}

// === NEWS & CHAT DRAWER ===
function renderNews() {
  const feed = state.snapshot?.newsFeed || [];
  newsList.innerHTML = feed
    .map(
      (n) =>
        `<div class="news-item" style="border-left-color:${n.color}">${n.text}<span class="news-time">${n.time}</span></div>`
    )
    .join('');
}

function renderChat() {
  chatList.innerHTML = state.chatMessages
    .map(
      (m) =>
        `<div class="news-item" style="border-left-color:${m.color}"><strong style="color:${m.color}">${m.sender}</strong> <span class="news-time">(${m.mallName})</span><br/>${m.text}</div>`
    )
    .join('');
  chatList.scrollTop = chatList.scrollHeight;
}

// === UI EVENT BINDINGS ===
function initControls() {
  // Bottom dock tabs
  document.querySelectorAll('.dock-tab[data-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      state.activeTab = tabBtn.dataset.tab;
      document.querySelectorAll('.dock-tab[data-tab]').forEach((b) => b.classList.remove('active'));
      tabBtn.classList.add('active');
      if (state.selectedTool?.type === 'demolish') setTool(null);
      renderDock();
    });
  });

  document.getElementById('btn-demolish-mode').addEventListener('click', () => {
    setTool(state.selectedTool?.type === 'demolish' ? null : { type: 'demolish' });
  });

  document.getElementById('btn-rotate-build').addEventListener('click', () => {
    if (state.selectedTool?.type === 'build') {
      state.selectedTool.rotation = (state.selectedTool.rotation + 1) % 4;
      showToast('Edificio rotado 90°');
    }
  });

  document.getElementById('btn-cancel-tool').addEventListener('click', () => setTool(null));

  // Camera buttons (great for touchscreens!)
  document.getElementById('btn-cam-my-mall').addEventListener('click', () => cameraController.focusPlot(state.mySlotIndex));
  document.getElementById('btn-cam-city').addEventListener('click', () => cameraController.focusCity());
  document.getElementById('btn-cam-rotate').addEventListener('click', () => cameraController.rotateStep(45));
  document.getElementById('btn-cam-zoom-in').addEventListener('click', () => cameraController.zoomStep(0.8));
  document.getElementById('btn-cam-zoom-out').addEventListener('click', () => cameraController.zoomStep(1.25));

  // Share room link
  document.getElementById('btn-room-badge').addEventListener('click', async () => {
    if (!state.roomId) return;
    const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(state.roomId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`🔗 Enlace de sala ${state.roomId} copiado para invitar amigos`);
    } catch {
      showToast(`Sala actual: ${state.roomId}`);
    }
  });

  // Quality toggle (High PBR shadows vs Mobile Performance)
  document.getElementById('btn-toggle-quality').addEventListener('click', () => {
    const next = sceneManager.qualityMode === 'high' ? 'perf' : 'high';
    sceneManager.setQuality(next);
    showToast(next === 'high' ? '✨ Calidad Ultra 3D activada' : '⚡ Modo Rendimiento Móvil activado');
  });

  // Chat & News drawer
  document.getElementById('btn-toggle-chat').addEventListener('click', () => {
    chatDrawer.classList.toggle('hidden');
  });
  document.getElementById('btn-close-chat').addEventListener('click', () => {
    chatDrawer.classList.add('hidden');
  });

  const tabNews = document.getElementById('tab-news');
  const tabChat = document.getElementById('tab-chat');
  tabNews.addEventListener('click', () => {
    tabNews.classList.add('active');
    tabChat.classList.remove('active');
    newsList.classList.remove('hidden');
    chatList.classList.add('hidden');
    chatForm.classList.add('hidden');
  });
  tabChat.addEventListener('click', () => {
    tabChat.classList.add('active');
    tabNews.classList.remove('active');
    chatList.classList.remove('hidden');
    chatForm.classList.remove('hidden');
    newsList.classList.add('hidden');
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = chatInput.value.trim();
    if (!txt) return;
    client.send({ type: 'chat', text: txt });
    chatInput.value = '';
  });

  // Desktop keyboard shortcuts (Escape cancels tool, R rotates building, Q/E orbits camera)
  window.addEventListener('keydown', (e) => {
    if (!state.inGame || document.activeElement?.tagName === 'INPUT') return;
    if (e.key === 'Escape') {
      setTool(null);
      closeInspector();
    } else if (e.key.toLowerCase() === 'r' && state.selectedTool?.type === 'build') {
      state.selectedTool.rotation = (state.selectedTool.rotation + 1) % 4;
    } else if (e.key.toLowerCase() === 'q') {
      cameraController.rotateStep(-30);
    } else if (e.key.toLowerCase() === 'e') {
      cameraController.rotateStep(30);
    }
  });
}

// === MAIN 60FPS RENDER LOOP ===
let lastTs = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  cameraController.update(dt, !state.inGame);
  sceneManager.render(dt);
}

initLobby();
initControls();
requestAnimationFrame(animate);
