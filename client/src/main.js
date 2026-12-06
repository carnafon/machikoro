import './styles/main.css';
import {
  CARD_COLORS,
  ESTABLISHMENTS,
  LANDMARKS,
  ICONS,
  getLandmarkCost,
  formatRolls
} from '@shared/cards.js';
import { PLAYER_COLORS, SEAT_LAYOUTS, seatLocalToWorld } from '@shared/boardLayout.js';
import { TabletopScene } from './graphics/TabletopScene.js';
import { CameraController } from './controls/CameraController.js';
import { GameClient } from './network/GameClient.js';

// === CLIENT STATE ===
function safeGet(key, fallback = '') {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function getOrCreateSessionToken() {
  let tok = safeGet('mk2_session', '');
  if (!tok) {
    tok = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    safeSet('mk2_session', tok);
  }
  return tok;
}

const appState = {
  sessionToken: getOrCreateSessionToken(),
  myPlayerId: null,
  mySeatIndex: -1,
  roomId: null,
  selectedColor: PLAYER_COLORS[0],
  game: null,
  activeMarketRow: 'low', // 'low' | 'high' | 'landmarks' | 'my_town'
  dockCollapsed: false,
  swapMyCard: null,
  swapTargetSeat: null,
  swapTheirCard: null
};

// === DOM ===
const canvas = document.getElementById('game-canvas');
const worldOverlay = document.getElementById('world-overlay');
const lobbyOverlay = document.getElementById('lobby-overlay');
const lobbyError = document.getElementById('lobby-error');
const lobbyOnlineInfo = document.getElementById('lobby-online-info');
const inviteBanner = document.getElementById('invite-banner');
const inviteBannerCode = document.getElementById('invite-banner-code');
const publicRoomsBox = document.getElementById('public-rooms-box');
const publicRoomsList = document.getElementById('public-rooms-list');
const inputName = document.getElementById('input-name');
const inputRoomCode = document.getElementById('input-room-code');
const colorPicker = document.getElementById('color-picker');

const waitingOverlay = document.getElementById('waiting-overlay');
const waitRoomId = document.getElementById('wait-room-id');
const waitingSeats = document.getElementById('waiting-seats');
const btnStartBots = document.getElementById('btn-start-bots');
const btnStartHumans = document.getElementById('btn-start-humans');
const waitHostNote = document.getElementById('wait-host-note');

const hud = document.getElementById('hud');
const playersBar = document.getElementById('players-bar');
const hudRoomId = document.getElementById('hud-room-id');
const turnBanner = document.getElementById('turn-banner');
const globalLandmarksStrip = document.getElementById('global-landmarks-strip');
const actionBar = document.getElementById('action-bar');
const marketCards = document.getElementById('market-cards');

const logDrawer = document.getElementById('log-drawer');
const logList = document.getElementById('log-list');
const chatList = document.getElementById('chat-list');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');

const swapModal = document.getElementById('swap-modal');
const swapContent = document.getElementById('swap-content');
const victoryModal = document.getElementById('victory-modal');
const victoryTitle = document.getElementById('victory-title');
const victoryReason = document.getElementById('victory-reason');
const victoryStandings = document.getElementById('victory-standings');
const toastContainer = document.getElementById('toast-container');

window.addEventListener('error', (ev) => {
  if (lobbyError && !appState.game) {
    lobbyError.textContent = `Aviso gráfico: ${ev.message || 'error inesperado'}`;
    lobbyError.classList.remove('hidden');
  }
});

// === 3D TABLETOP & CAMERA (Safe init so UI never blocks) ===
let tabletop = null;
let cameraCtrl = null;
try {
  tabletop = new TabletopScene(canvas);
  cameraCtrl = new CameraController(tabletop.camera, canvas);
} catch (err) {
  console.error('WebGL initialization warning:', err);
}

function showToast(text, level = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${level === 'error' ? 'error' : ''}`;
  el.textContent = text;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function getMe() {
  if (!appState.game) return null;
  return appState.game.players.find((p) => p.id === appState.myPlayerId) || null;
}

function isMyTurn() {
  if (!appState.game) return false;
  const active = appState.game.players[appState.game.turnIndex];
  return Boolean(active && active.id === appState.myPlayerId);
}

function spawnCoinPopup(seatIndex, text, isLoss = false) {
  if (!tabletop) return;
  const pos = seatIndex < 0 ? { x: 0, z: 0 } : seatLocalToWorld(seatIndex, 0, -1.5);
  const pt = tabletop.projectToScreen(pos.x, 3.6, pos.z);
  if (!pt) return;
  const el = document.createElement('div');
  el.className = `coin-popup ${isLoss ? 'loss' : ''}`;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  el.textContent = text;
  worldOverlay.appendChild(el);
  setTimeout(() => el.remove(), 1750);
}

// === HANDLE SERVER ANIMATION EVENTS ===
function processEvents(events = []) {
  for (const ev of events) {
    if (ev.type === 'dice_roll') {
      tabletop?.triggerDiceRoll(ev.dice);
    } else if (ev.type === 'coin_transfer') {
      tabletop?.spawnCoinTransfer(ev.fromSeat, ev.toSeat, ev.amount);
      if (ev.toSeat >= 0) {
        spawnCoinPopup(ev.toSeat, `+${ev.amount}🪙`, false);
      }
      if (ev.fromSeat >= 0 && ev.toSeat >= 0) {
        spawnCoinPopup(ev.fromSeat, `-${ev.amount}🪙`, true);
      }
    }
  }
}

function renderPublicRooms(stats) {
  if (!stats) return;
  const p = stats.totalPlayers || 0;
  lobbyOnlineInfo.textContent = `${p} jugadores conectados · 3 mazos oficiales Machi Koro 2`;

  const joinable = (stats.publicRooms || []).filter((r) => r.canJoin && r.humans > 0);
  if (joinable.length === 0) {
    publicRoomsBox.classList.add('hidden');
    return;
  }

  publicRoomsBox.classList.remove('hidden');
  publicRoomsList.innerHTML = '';
  for (const r of joinable) {
    const row = document.createElement('div');
    row.className = 'room-join-row';
    const statusLabel = r.phase === 'lobby' ? `Esperando (${r.humans}/4)` : `En juego (${r.humans}/4 humanos)`;
    row.innerHTML = `<span><strong>${r.id}</strong> · ${statusLabel}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Unirse';
    btn.addEventListener('click', () => {
      joinSpecificRoom(r.id);
    });
    row.appendChild(btn);
    publicRoomsList.appendChild(row);
  }
}

function joinSpecificRoom(roomCode) {
  lobbyError.classList.add('hidden');
  const name = inputName.value.trim() || 'Alcalde';
  safeSet('mk2_name', name);
  const sent = client.send({
    type: 'join',
    mode: 'private',
    roomCode: String(roomCode).trim().toUpperCase(),
    name,
    color: appState.selectedColor,
    sessionToken: appState.sessionToken
  });
  if (!sent) {
    lobbyError.textContent = '⏳ Conectando con el servidor... entrarás a la mesa en un instante.';
    lobbyError.classList.remove('hidden');
  }
}

// === WEBSOCKET CLIENT ===
const client = new GameClient({
  onOpen: () => {
    lobbyOnlineInfo.textContent = 'Servidor conectado · ¡Listo para jugar!';
    // Auto-rejoin our active table if mobile momentarily suspended the browser!
    if (appState.roomId && appState.game) {
      const name = inputName.value.trim() || safeGet('mk2_name', 'Alcalde');
      client.send({
        type: 'rejoin',
        roomCode: appState.roomId,
        sessionToken: appState.sessionToken,
        name,
        color: appState.selectedColor
      });
    }
  },
  onClose: () => {
    lobbyOnlineInfo.textContent = 'Reconectando con el servidor...';
  },
  onError: () => {
    lobbyOnlineInfo.textContent = 'Despertando servidor en la nube...';
  },
  onMessage: (msg) => {
    if (msg.type === 'hello') {
      appState.myPlayerId = msg.playerId;
      renderPublicRooms(msg.stats);
    } else if (msg.type === 'lobby_stats') {
      renderPublicRooms(msg.stats);
    } else if (msg.type === 'rejoin_failed') {
      appState.roomId = null;
      appState.game = null;
      lobbyOverlay.classList.remove('hidden');
      waitingOverlay.classList.add('hidden');
      hud.classList.add('hidden');
      showToast('La sala anterior cerró por inactividad. Puedes crear una nueva.', 'error');
    } else if (msg.type === 'error') {
      lobbyError.textContent = msg.error;
      lobbyError.classList.remove('hidden');
    } else if (msg.type === 'toast') {
      showToast(msg.text, msg.level);
    } else if (msg.type === 'joined') {
      appState.myPlayerId = msg.playerId;
      appState.mySeatIndex = msg.seatIndex;
      appState.roomId = msg.roomId;
      appState.game = msg.state;

      lobbyOverlay.classList.add('hidden');
      lobbyError.classList.add('hidden');
      tabletop?.syncState(msg.state);
      cameraCtrl?.focusTable(msg.seatIndex);
      processEvents(msg.events);
      renderAll();
      if (msg.rejoined) {
        showToast(`✅ Reconectado a la mesa ${msg.roomId}`);
      }
    } else if (msg.type === 'state') {
      appState.game = msg.state;
      const me = getMe();
      if (me) appState.mySeatIndex = me.seatIndex;
      tabletop?.syncState(msg.state);
      processEvents(msg.events);
      renderAll();
    } else if (msg.type === 'chat' && appState.game) {
      appState.game.chat.push(msg.message);
      renderLogAndChat();
    }
  }
});
client.connect();

// === FULL UI RENDERER ===
function renderAll() {
  const g = appState.game;
  if (!g) return;

  // 1. Waiting Room vs Active Game
  if (g.phase === 'lobby') {
    waitingOverlay.classList.remove('hidden');
    hud.classList.add('hidden');
    victoryModal.classList.add('hidden');
    swapModal.classList.add('hidden');
    renderWaitingRoom();
    return;
  }

  waitingOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  hudRoomId.textContent = g.roomId;

  renderPlayersBar();
  renderTurnBanner();
  renderGlobalLandmarks();
  renderActionBar();
  renderMarket();
  renderLogAndChat();
  renderSwapModal();
  renderVictoryModal();
}

function renderWaitingRoom() {
  const g = appState.game;
  waitRoomId.textContent = g.roomId;
  const isHost = g.hostPlayerId === appState.myPlayerId;

  waitingSeats.innerHTML = SEAT_LAYOUTS.map((seat, idx) => {
    const p = g.players[idx];
    if (p) {
      const statusDot = p.connected === false ? '🟡' : '🟢';
      return `<div class="seat-row" style="border-left-color:${p.color}">
        <span>${statusDot} ${p.name} ${p.id === g.hostPlayerId ? '👑' : ''}</span>
        <span style="color:#94a3b8;font-size:11.5px;">${p.connected === false ? 'Reconectando...' : seat.label}</span>
      </div>`;
    }
    return `<div class="seat-row" style="border-left-color:#334155;opacity:0.55;">
      <span>Asiento libre (Bot IA o amigo)</span>
      <span style="color:#64748b;font-size:11.5px;">${seat.label}</span>
    </div>`;
  }).join('');

  btnStartBots.classList.toggle('hidden', !isHost);
  btnStartHumans.classList.toggle('hidden', !isHost || g.players.length < 2);
  waitHostNote.classList.toggle('hidden', isHost);
}

function renderPlayersBar() {
  const g = appState.game;
  playersBar.innerHTML = '';

  g.players.forEach((p) => {
    const active = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `player-chip ${active ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span>🪙 ${p.coins}</span>
        <span style="color:#e2e8f0">🏛️ ${p.landmarks.length}/3</span>
      </div>
    `;
    chip.addEventListener('click', () => cameraCtrl.focusSeat(p.seatIndex));
    playersBar.appendChild(chip);
  });
}

function renderTurnBanner() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  if (!active) return;

  const mine = isMyTurn();
  let txt = '';
  if (g.phase === 'setup_buy') {
    txt = mine
      ? `🏗️ Ronda Inicial ${g.setupRound}/${g.setupTotalRounds} · ¡Compra un establecimiento inicial!`
      : `🏗️ Ronda Inicial ${g.setupRound}/${g.setupTotalRounds} · Elige ${active.name}...`;
  } else if (g.phase === 'roll') {
    txt = mine ? '🎲 ¡TU TURNO! Elige tirar 1 o 2 dados' : `🎲 Turno de ${active.name} · Tirando dados...`;
  } else if (g.phase === 'reroll_decision') {
    const r = g.lastRoll;
    txt = mine
      ? `📡 Torre de Radio · Sacaste ${r.sum}: ¿mantener o relanzar?`
      : `📡 ${active.name} decide con la Torre de Radio (${r.sum})...`;
  } else if (g.phase === 'swap_decision') {
    txt = mine ? '💼 Centro de Negocios · Elige el intercambio' : `💼 ${active.name} está intercambiando cartas...`;
  } else if (g.phase === 'buy') {
    const rollStr = g.lastRoll ? `🎲 ${g.lastRoll.dice.join('+')} = ${g.lastRoll.sum} · ` : '';
    txt = mine ? `${rollStr}¡Compra 1 carta o pasa turno!` : `${rollStr}${active.name} está construyendo...`;
  } else if (g.phase === 'finished') {
    txt = g.winReason;
  }

  turnBanner.textContent = txt;
}

function renderGlobalLandmarks() {
  const g = appState.game;
  const builtGlobals = [];
  for (const p of g.players) {
    for (const lmId of p.landmarks) {
      const lm = LANDMARKS[lmId];
      if (lm && lm.scope === 'global') {
        builtGlobals.push(lm);
      }
    }
  }
  if (builtGlobals.length === 0) {
    globalLandmarksStrip.classList.add('hidden');
    return;
  }
  globalLandmarksStrip.classList.remove('hidden');
  globalLandmarksStrip.innerHTML = builtGlobals
    .map((lm) => `<span class="global-lm-pill" title="${lm.desc}">${lm.emoji} ${lm.name}</span>`)
    .join('');
}

function renderActionBar() {
  const g = appState.game;
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.dockCollapsed);

  if (!isMyTurn() || g.phase === 'finished' || g.phase === 'swap_decision') {
    actionBar.classList.add('hidden');
    return;
  }

  actionBar.classList.remove('hidden');

  if (g.phase === 'roll') {
    const b1 = document.createElement('button');
    b1.className = 'act-btn act-roll-1';
    b1.textContent = '🎲 Tirar 1 Dado';
    b1.addEventListener('click', () => client.send({ type: 'roll', diceCount: 1 }));

    const b2 = document.createElement('button');
    b2.className = 'act-btn act-roll-2';
    b2.textContent = '🎲🎲 Tirar 2 Dados';
    b2.addEventListener('click', () => client.send({ type: 'roll', diceCount: 2 }));

    actionBar.append(b1, b2);
  } else if (g.phase === 'reroll_decision') {
    const bKeep = document.createElement('button');
    bKeep.className = 'act-btn act-keep';
    bKeep.textContent = `✅ Mantener (${g.lastRoll?.sum})`;
    bKeep.addEventListener('click', () => client.send({ type: 'keep_roll' }));

    const bR1 = document.createElement('button');
    bR1.className = 'act-btn act-roll-1';
    bR1.textContent = '🔄 Relanzar 1 Dado';
    bR1.addEventListener('click', () => client.send({ type: 'roll', diceCount: 1 }));

    const bR2 = document.createElement('button');
    bR2.className = 'act-btn act-roll-2';
    bR2.textContent = '🔄 Relanzar 2 Dados';
    bR2.addEventListener('click', () => client.send({ type: 'roll', diceCount: 2 }));

    actionBar.append(bKeep, bR1, bR2);
  } else if (g.phase === 'buy' || g.phase === 'setup_buy') {
    const hasAirport = g.phase === 'buy' && g.players.some((p) => p.landmarks.includes('airport'));
    const bPass = document.createElement('button');
    bPass.className = 'act-btn act-pass';
    bPass.textContent = hasAirport ? '✈️ Pasar (+5🪙 Aeropuerto)' : '⏭️ Pasar / Ahorrar';
    bPass.addEventListener('click', () => client.send({ type: 'pass' }));
    actionBar.appendChild(bPass);
  }
}

function renderMarket() {
  const g = appState.game;
  const me = getMe();
  const canBuyNow = isMyTurn() && (g.phase === 'buy' || g.phase === 'setup_buy');

  document.getElementById('badge-low').textContent = `(${g.deckCounts.low})`;
  document.getElementById('badge-high').textContent = `(${g.deckCounts.high})`;
  document.getElementById('badge-lm').textContent = `(${g.deckCounts.landmarks})`;

  marketCards.classList.toggle('hidden', appState.dockCollapsed);
  if (appState.dockCollapsed) return;

  marketCards.innerHTML = '';

  // My Town summary tab
  if (appState.activeMarketRow === 'my_town') {
    if (!me) return;
    const ests = Object.entries(me.establishments);
    if (ests.length === 0 && me.landmarks.length === 0) {
      marketCards.innerHTML = `<div style="padding:14px;color:#94a3b8;font-size:13px;">Aún no tienes edificios. ¡Compra tu primer establecimiento en el Mazo 1–6!</div>`;
      return;
    }

    for (const lmId of me.landmarks) {
      const lm = LANDMARKS[lmId];
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.innerHTML = `
        <div class="mk-card-head" style="background:#b45309;"><span>🏛️ MONUMENTO</span><span>${lm.scope === 'global' ? 'TODOS' : 'TUYO'}</span></div>
        <div class="mk-card-body">
          <div class="mk-card-title">${lm.emoji} ${lm.name}</div>
          <div class="mk-card-desc">${lm.desc}</div>
        </div>
      `;
      marketCards.appendChild(el);
    }

    for (const [cardId, qty] of ests) {
      const c = ESTABLISHMENTS[cardId];
      const col = CARD_COLORS[c.color];
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.innerHTML = `
        <div class="mk-card-head" style="background:${col.hex};"><span>🎲 ${formatRolls(c.rolls)}</span><span>×${qty}</span></div>
        <div class="mk-card-body">
          <div class="mk-card-title">${c.emoji} ${c.name}</div>
          <div class="mk-card-desc">${c.desc}</div>
          <div class="mk-card-foot"><span>${ICONS[c.icon].emoji} ${ICONS[c.icon].label}</span><span>${col.triggerText}</span></div>
        </div>
      `;
      marketCards.appendChild(el);
    }
    return;
  }

  // Landmarks Market Row
  if (appState.activeMarketRow === 'landmarks') {
    const ownedCount = me ? me.landmarks.length : 0;
    for (const slot of g.market.landmarks) {
      const lm = LANDMARKS[slot.cardId];
      const price = getLandmarkCost(slot.cardId, ownedCount);
      const allowed = canBuyNow && g.phase === 'buy' && (me?.coins || 0) >= price;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mk-card ${allowed ? 'can-buy' : 'disabled'}`;
      btn.innerHTML = `
        <div class="mk-card-head" style="background:linear-gradient(90deg,#b45309,#d97706);">
          <span>🏛️ MONUMENTO</span>
          <span>${lm.scope === 'global' ? '🌍 TODOS' : lm.scope === 'owner' ? '★ TUYO' : '⚡ INST.'}</span>
        </div>
        <div class="mk-card-body">
          <div class="mk-card-title">${lm.emoji} ${lm.name}</div>
          <div class="mk-card-desc">${lm.desc}</div>
          <div class="mk-card-foot">
            <span class="tier-prices">${lm.costs.map((c, idx) => (idx === ownedCount ? `<b>${c}🪙</b>` : c)).join(' / ')}</span>
            <span class="price-tag">${allowed ? 'Construir' : `${price}🪙`}</span>
          </div>
        </div>
      `;
      if (allowed) {
        btn.addEventListener('click', () => client.send({ type: 'buy', rowKey: 'landmarks', cardId: slot.cardId }));
      }
      marketCards.appendChild(btn);
    }
    return;
  }

  // Establishments Rows (low 1-6 | high 7-12)
  const rowKey = appState.activeMarketRow;
  for (const slot of g.market[rowKey] || []) {
    const c = ESTABLISHMENTS[slot.cardId];
    const col = CARD_COLORS[c.color];
    const allowed = canBuyNow && (me?.coins || 0) >= c.cost;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mk-card ${allowed ? 'can-buy' : 'disabled'}`;
    btn.innerHTML = `
      <div class="mk-card-head" style="background:${col.hex};">
        <span>🎲 ${formatRolls(c.rolls)}</span>
        <span>${ICONS[c.icon].emoji} ×${slot.count}</span>
      </div>
      <div class="mk-card-body">
        <div class="mk-card-title">${c.emoji} ${c.name}</div>
        <div class="mk-card-desc">${c.desc}</div>
        <div class="mk-card-foot">
          <span class="price-tag">🪙 ${c.cost}</span>
          <span style="color:${allowed ? '#4ade80' : '#94a3b8'}">${allowed ? 'Comprar' : col.label.split(' ')[0]}</span>
        </div>
      </div>
    `;
    if (allowed) {
      btn.addEventListener('click', () => client.send({ type: 'buy', rowKey, cardId: slot.cardId }));
    }
    marketCards.appendChild(btn);
  }
}

function renderSwapModal() {
  const g = appState.game;
  if (g.phase !== 'swap_decision' || !isMyTurn()) {
    swapModal.classList.add('hidden');
    return;
  }
  swapModal.classList.remove('hidden');
  const me = getMe();

  const myCol = document.createElement('div');
  myCol.className = 'swap-col';
  myCol.innerHTML = '<h4>Entregas una tuya:</h4>';
  for (const [id, qty] of Object.entries(me.establishments)) {
    const c = ESTABLISHMENTS[id];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `swap-item ${appState.swapMyCard === id ? 'selected' : ''}`;
    b.textContent = `${c.emoji} ${c.name} (🎲${formatRolls(c.rolls)}) ×${qty}`;
    b.addEventListener('click', () => {
      appState.swapMyCard = id;
      renderSwapModal();
    });
    myCol.appendChild(b);
  }

  const rivalCol = document.createElement('div');
  rivalCol.className = 'swap-col';
  rivalCol.innerHTML = '<h4>Tomas de un rival:</h4>';
  for (const r of g.players) {
    if (r.id === me.id) continue;
    for (const [id, qty] of Object.entries(r.establishments)) {
      const c = ESTABLISHMENTS[id];
      const selected = appState.swapTargetSeat === r.seatIndex && appState.swapTheirCard === id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swap-item ${selected ? 'selected' : ''}`;
      b.textContent = `${c.emoji} ${c.name} · ${r.name} (×${qty})`;
      b.addEventListener('click', () => {
        appState.swapTargetSeat = r.seatIndex;
        appState.swapTheirCard = id;
        renderSwapModal();
      });
      rivalCol.appendChild(b);
    }
  }

  swapContent.innerHTML = '';
  swapContent.append(myCol, rivalCol);
}

function renderVictoryModal() {
  const g = appState.game;
  if (g.phase !== 'finished') {
    victoryModal.classList.add('hidden');
    return;
  }
  victoryModal.classList.remove('hidden');
  const winner = g.players[g.winnerSeat];
  victoryTitle.textContent = winner ? `🏆 ¡${winner.name} Gana!` : '¡Fin de la Partida!';
  victoryReason.textContent = g.winReason;

  const sorted = [...g.players].sort((a, b) => b.landmarks.length - a.landmarks.length || b.coins - a.coins);
  victoryStandings.innerHTML = sorted
    .map(
      (p, i) => `<div class="seat-row" style="border-left-color:${p.color}">
        <span>#${i + 1} ${p.name}</span>
        <span>🏛️ ${p.landmarks.length}/3 · 🪙 ${p.coins}</span>
      </div>`
    )
    .join('');
}

function renderLogAndChat() {
  const g = appState.game;
  if (!g) return;
  logList.innerHTML = g.log
    .map((item) => `<div class="log-item" style="border-left-color:${item.color}">${item.text}</div>`)
    .join('');

  chatList.innerHTML = g.chat
    .map((m) => `<div class="log-item" style="border-left-color:${m.color}"><strong style="color:${m.color}">${m.sender}:</strong> ${m.text}</div>`)
    .join('');
  chatList.scrollTop = chatList.scrollHeight;
}

// === INIT LOBBY & CONTROLS ===
function initUI() {
  const params = new URLSearchParams(window.location.search);
  const invited = params.get('room');
  if (invited) {
    const cleanCode = invited.trim().toUpperCase();
    inputRoomCode.value = cleanCode;
    inviteBannerCode.textContent = cleanCode;
    inviteBanner.classList.remove('hidden');
  }

  inputName.value = safeGet('mk2_name', 'Alcalde');

  PLAYER_COLORS.forEach((hex, idx) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = `color-swatch ${idx === 0 ? 'selected' : ''}`;
    sw.style.background = hex;
    sw.addEventListener('click', () => {
      appState.selectedColor = hex;
      colorPicker.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('selected'));
      sw.classList.add('selected');
    });
    colorPicker.appendChild(sw);
  });

  const joinWithMode = (mode) => {
    lobbyError.classList.add('hidden');
    const name = inputName.value.trim() || 'Alcalde';
    safeSet('mk2_name', name);
    const sentImmediately = client.send({
      type: 'join',
      mode,
      roomCode: inputRoomCode.value.trim().toUpperCase(),
      name,
      color: appState.selectedColor,
      sessionToken: appState.sessionToken
    });
    if (!sentImmediately) {
      lobbyOnlineInfo.textContent = '⏳ Conectando con la mesa... entraremos automáticamente.';
      lobbyError.textContent = '⏳ Conectando con el servidor... entrarás a la partida en cuanto responda.';
      lobbyError.classList.remove('hidden');
    }
  };

  document.getElementById('btn-accept-invite').addEventListener('click', () => {
    joinSpecificRoom(inputRoomCode.value.trim().toUpperCase());
  });
  document.getElementById('btn-play-solo').addEventListener('click', () => joinWithMode('solo'));
  document.getElementById('btn-join-public').addEventListener('click', () => joinWithMode('public'));
  document.getElementById('btn-create-private').addEventListener('click', () => joinWithMode('create'));
  document.getElementById('btn-join-private').addEventListener('click', () => {
    if (!inputRoomCode.value.trim()) {
      lobbyError.textContent = 'Escribe el código de la sala privada (ej. MK2-7K4B).';
      lobbyError.classList.remove('hidden');
      return;
    }
    joinWithMode('private');
  });

  // Waiting room & HUD invite sharing (native mobile Share Sheet + clipboard fallback)
  const copyInvite = async () => {
    if (!appState.roomId) return;
    const url = `${window.location.origin}/?room=${encodeURIComponent(appState.roomId)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Machi Koro 2 — Mesa ${appState.roomId}`,
          text: `¡Únete a mi partida de Machi Koro 2 3D! Código: ${appState.roomId}`,
          url
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(`🔗 Enlace copiado (${appState.roomId}) — ¡compártelo con tus amigos!`);
    } catch {
      showToast(`Código de sala: ${appState.roomId}`);
    }
  };

  document.getElementById('btn-copy-invite').addEventListener('click', copyInvite);
  document.getElementById('btn-room-badge').addEventListener('click', copyInvite);

  btnStartBots.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: true, totalSeats: 4 }));
  btnStartHumans.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: false }));
  document.getElementById('btn-rematch').addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: true, totalSeats: 4 }));

  // Market row tabs
  document.querySelectorAll('.dock-tab[data-row]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.activeMarketRow = tab.dataset.row;
      appState.dockCollapsed = false;
      document.getElementById('btn-collapse-dock').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-row]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderMarket();
      renderActionBar();
    });
  });

  document.getElementById('btn-collapse-dock').addEventListener('click', (e) => {
    appState.dockCollapsed = !appState.dockCollapsed;
    e.currentTarget.textContent = appState.dockCollapsed ? '▴' : '▾';
    renderMarket();
    renderActionBar();
  });

  // Camera buttons
  document.getElementById('btn-cam-table').addEventListener('click', () => cameraCtrl?.focusTable(Math.max(0, appState.mySeatIndex)));
  document.getElementById('btn-cam-my-town').addEventListener('click', () => cameraCtrl?.focusSeat(Math.max(0, appState.mySeatIndex)));
  document.getElementById('btn-cam-dice').addEventListener('click', () => cameraCtrl?.focusDice());
  document.getElementById('btn-cam-rotate').addEventListener('click', () => cameraCtrl?.rotateStep(45));

  // Quality toggle
  document.getElementById('btn-toggle-quality').addEventListener('click', () => {
    if (!tabletop) return;
    const next = tabletop.qualityMode === 'high' ? 'perf' : 'high';
    tabletop.setQuality(next);
    showToast(next === 'high' ? '✨ Calidad Ultra 3D activada' : '⚡ Modo Rendimiento Móvil activado');
  });

  // Log & Chat drawer
  document.getElementById('btn-toggle-log').addEventListener('click', () => logDrawer.classList.toggle('hidden'));
  document.getElementById('btn-close-log').addEventListener('click', () => logDrawer.classList.add('hidden'));

  const tabLog = document.getElementById('tab-log');
  const tabChat = document.getElementById('tab-chat');
  tabLog.addEventListener('click', () => {
    tabLog.classList.add('active');
    tabChat.classList.remove('active');
    logList.classList.remove('hidden');
    chatList.classList.add('hidden');
    chatForm.classList.add('hidden');
  });
  tabChat.addEventListener('click', () => {
    tabChat.classList.add('active');
    tabLog.classList.remove('active');
    chatList.classList.remove('hidden');
    chatForm.classList.remove('hidden');
    logList.classList.add('hidden');
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = chatInput.value.trim();
    if (!txt) return;
    client.send({ type: 'chat', text: txt });
    chatInput.value = '';
  });

  // Swap modal confirm / skip
  document.getElementById('btn-confirm-swap').addEventListener('click', () => {
    if (!appState.swapMyCard || appState.swapTargetSeat === null || !appState.swapTheirCard) {
      showToast('Selecciona 1 carta tuya y 1 carta rival.', 'error');
      return;
    }
    client.send({
      type: 'swap',
      myCardId: appState.swapMyCard,
      targetSeat: appState.swapTargetSeat,
      theirCardId: appState.swapTheirCard,
      skip: false
    });
    appState.swapMyCard = null;
    appState.swapTargetSeat = null;
    appState.swapTheirCard = null;
  });

  document.getElementById('btn-skip-swap').addEventListener('click', () => {
    client.send({ type: 'swap', skip: true });
  });
}

// === 60FPS ANIMATION LOOP ===
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const idleOrbit = !appState.game || appState.game.phase === 'lobby';
  cameraCtrl?.update(dt, idleOrbit);
  tabletop?.render(dt);
}

initUI();
requestAnimationFrame(loop);
