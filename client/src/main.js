import './styles/main.css';
import { GAMES_REGISTRY, inferGameTypeFromRoomCode } from '@shared/gamesRegistry.js';
import {
  CARD_COLORS,
  ESTABLISHMENTS,
  LANDMARKS,
  ICONS,
  getLandmarkCost,
  formatRolls
} from '@shared/cards.js';
import { PLAYER_COLORS, SEAT_LAYOUTS, seatLocalToWorld } from '@shared/boardLayout.js';
import { TRIO_CARDS, getLinkedTrioNumbers } from '@shared/trioCards.js';
import { FUJI_DECK_COUNTS, getFujiCardStyle } from '@shared/fujiCards.js';
import {
  TAVERN_CLANS,
  TAVERN_EVENTS,
  TAVERN_TARGET_COINS,
  calculateTableTips
} from '@shared/tavernCards.js';
import { PETS_CARDS } from '@shared/petsCards.js';
import { RACING_CAMELS, ALL_CAMELS_BY_ID } from '@shared/camelCards.js';
import { TabletopScene } from './graphics/TabletopScene.js';
import { TrioScene } from './graphics/TrioScene.js';
import { FujiScene } from './graphics/FujiScene.js';
import { TavernScene } from './graphics/TavernScene.js';
import { PetsScene } from './graphics/PetsScene.js';
import { CamelScene } from './graphics/CamelScene.js';
import { CameraController } from './controls/CameraController.js';
import { GameClient } from './network/GameClient.js';

// === SAFE STORAGE & SESSION ===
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
    // Ignore privacy-mode storage errors
  }
}

function getOrCreateSessionToken() {
  let tok = safeGet('tag_session', '');
  if (!tok) {
    tok = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    safeSet('tag_session', tok);
  }
  return tok;
}

// === UNIFIED APP STATE ===
const appState = {
  screen: 'home', // 'home' | 'lobby' | 'waiting' | 'playing'
  selectedGame: 'machikoro2', // 'machikoro2' | 'trio' | 'fujiflush' | 'littletavern' | 'powerhungrypets' | 'camelup'
  trioVariant: 'simple', // 'simple' | 'spicy'
  sessionToken: getOrCreateSessionToken(),
  myPlayerId: null,
  mySeatIndex: -1,
  roomId: null,
  selectedColor: PLAYER_COLORS[0],
  latestStats: null,
  game: null,

  // Machi Koro 2 UI state
  activeMarketRow: 'low',
  dockCollapsed: false,
  swapMyCard: null,
  swapTargetSeat: null,
  swapTheirCard: null,

  // Trio UI state
  trioDockTab: 'hand', // 'hand' | 'center' | 'rivals'
  trioDockCollapsed: false,

  // Fuji Flush UI state
  fujiDockCollapsed: false,

  // Little Tavern UI state
  tavernDockTab: 'tables', // 'tables' | 'guide'
  tavernDockCollapsed: false,
  tavEvModalOpen: false,
  tavEvMyGuestIdx: null,
  tavEvRivalSeat: null,
  tavEvRivalGuestIdx: null,

  // Power Hungry Pets UI state
  petsDockTab: 'hand', // 'hand' | 'guide'
  petsDockCollapsed: false,
  petsPendingCard: null, // { uid, value }
  petsTargetSeat: null,
  petsGuessValue: null,

  // Camel Up UI state
  camelDockTab: 'leg', // 'leg' | 'tile' | 'overall'
  camelDockCollapsed: false,
  camelTileType: 'oasis', // 'oasis' | 'mirage'
  camelOverallMode: 'winner', // 'winner' | 'loser'

  // Visual showcase state
  previewGame: 'camelup',
  victoryConfettiFired: false
};

// === DOM REFS ===
const canvas = document.getElementById('game-canvas');
const worldOverlay = document.getElementById('world-overlay');

const homeOverlay = document.getElementById('home-overlay');
const homeOnlinePill = document.getElementById('home-online-pill');
const gamesGrid = document.getElementById('games-grid');

const lobbyOverlay = document.getElementById('lobby-overlay');
const lobbyGameBadge = document.getElementById('lobby-game-badge');
const lobbyTitle = document.getElementById('lobby-title');
const lobbySubtitle = document.getElementById('lobby-subtitle');
const lobbyError = document.getElementById('lobby-error');
const lobbyOnlineInfo = document.getElementById('lobby-online-info');
const inviteBanner = document.getElementById('invite-banner');
const inviteBannerCode = document.getElementById('invite-banner-code');
const publicRoomsBox = document.getElementById('public-rooms-box');
const publicRoomsList = document.getElementById('public-rooms-list');
const trioVariantRow = document.getElementById('trio-variant-row');
const inputName = document.getElementById('input-name');
const inputRoomCode = document.getElementById('input-room-code');
const colorPicker = document.getElementById('color-picker');

const waitingOverlay = document.getElementById('waiting-overlay');
const waitRoomId = document.getElementById('wait-room-id');
const waitGameName = document.getElementById('wait-game-name');
const waitTrioVariant = document.getElementById('wait-trio-variant');
const waitingSeats = document.getElementById('waiting-seats');
const btnStartBots = document.getElementById('btn-start-bots');
const btnStartHumans = document.getElementById('btn-start-humans');
const waitHostNote = document.getElementById('wait-host-note');

const hud = document.getElementById('hud');
const playersBar = document.getElementById('players-bar');
const hudRoomId = document.getElementById('hud-room-id');
const turnBanner = document.getElementById('turn-banner');
const globalLandmarksStrip = document.getElementById('global-landmarks-strip');
const trioRevealsStrip = document.getElementById('trio-reveals-strip');
const fujiStatusStrip = document.getElementById('fuji-status-strip');
const actionBar = document.getElementById('action-bar');
const marketDock = document.getElementById('market-dock');
const marketCards = document.getElementById('market-cards');
const trioDock = document.getElementById('trio-dock');
const trioDockContent = document.getElementById('trio-dock-content');
const fujiDock = document.getElementById('fuji-dock');
const fujiHandCards = document.getElementById('fuji-hand-cards');
const fujiDockHint = document.getElementById('fuji-dock-hint');
const tavernDock = document.getElementById('tavern-dock');
const tavernDockContent = document.getElementById('tavern-dock-content');
const tavernEventModal = document.getElementById('tavern-event-modal');
const tavEvTitle = document.getElementById('tav-ev-title');
const tavEvDesc = document.getElementById('tav-ev-desc');
const tavEvBody = document.getElementById('tav-ev-body');
const petsDock = document.getElementById('pets-dock');
const petsDockContent = document.getElementById('pets-dock-content');
const petsTargetModal = document.getElementById('pets-target-modal');
const petsModalTitle = document.getElementById('pets-modal-title');
const petsModalDesc = document.getElementById('pets-modal-desc');
const petsModalBody = document.getElementById('pets-modal-body');
const camelDock = document.getElementById('camel-dock');
const camelDockContent = document.getElementById('camel-dock-content');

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
    lobbyError.textContent = `Aviso: ${ev.message || 'error inesperado'}`;
    lobbyError.classList.remove('hidden');
  }
});

// === SHARED 3D SCENES & CAMERA ===
let mkScene = null;
let trioScene = null;
let fujiScene = null;
let tavernScene = null;
let petsScene = null;
let camelScene = null;
let cameraCtrl = null;

try {
  mkScene = new TabletopScene(canvas);
  trioScene = new TrioScene(mkScene.renderer, mkScene.camera, mkScene.mats, mkScene.scene.environment);
  fujiScene = new FujiScene(mkScene.renderer, mkScene.camera, mkScene.mats, mkScene.scene.environment);
  tavernScene = new TavernScene(mkScene.renderer, mkScene.camera, mkScene.mats, mkScene.scene.environment);
  petsScene = new PetsScene(mkScene.renderer, mkScene.camera, mkScene.mats, mkScene.scene.environment);
  camelScene = new CamelScene(mkScene.renderer, mkScene.camera, mkScene.scene.environment);
  cameraCtrl = new CameraController(mkScene.camera, canvas, {
    onTap: (clientX, clientY) => {
      if (
        appState.game?.gameType === 'trio' &&
        appState.game.phase === 'playing' &&
        isMyTurn() &&
        trioScene
      ) {
        const centerIdx = trioScene.pickCenterCard(clientX, clientY, canvas);
        if (centerIdx !== null) {
          client.send({ type: 'trio_reveal_center', centerIndex: centerIdx });
        }
      } else if (
        appState.game?.gameType === 'littletavern' &&
        appState.game.phase === 'place_guest' &&
        isMyTurn() &&
        tavernScene
      ) {
        const seatIdx = tavernScene.pickTable(clientX, clientY, canvas);
        if (seatIdx !== null) {
          client.send({ type: 'tavern_place', targetSeat: seatIdx });
        }
      }
    }
  });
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
  if (!mkScene) return;
  const pos = seatIndex < 0 ? { x: 0, z: 0 } : seatLocalToWorld(seatIndex, 0, -1.5);
  const pt = mkScene.projectToScreen(pos.x, 3.6, pos.z);
  if (!pt) return;
  const el = document.createElement('div');
  el.className = `coin-popup ${isLoss ? 'loss' : ''}`;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  el.textContent = text;
  worldOverlay.appendChild(el);
  setTimeout(() => el.remove(), 1750);
}

function processEvents(events = []) {
  for (const ev of events) {
    if (ev.type === 'dice_roll') {
      mkScene?.triggerDiceRoll(ev.dice);
    } else if (ev.type === 'coin_transfer') {
      mkScene?.spawnCoinTransfer(ev.fromSeat, ev.toSeat, ev.amount);
      if (ev.toSeat >= 0) spawnCoinPopup(ev.toSeat, `+${ev.amount}🪙`, false);
      if (ev.fromSeat >= 0 && ev.toSeat >= 0) spawnCoinPopup(ev.fromSeat, `-${ev.amount}🪙`, true);
    } else if (ev.type === 'trio_won') {
      trioScene?.triggerCelebration();
      const def = TRIO_CARDS[ev.value];
      showToast(`🎉 ¡TRÍO de ${def.emoji} ${ev.value} (${def.name})!`);
    } else if (ev.type === 'fuji_flushed') {
      fujiScene?.triggerFlush(ev.flushedSeat, ev.flushedValue);
    } else if (ev.type === 'fuji_survived') {
      if (ev.seat === appState.mySeatIndex) {
        showToast(`✅ ¡Tu ${ev.value} sobrevivió toda la ronda! Descartas sin robar.`);
      }
    } else if (ev.type === 'tavern_round_scored') {
      tavernScene?.triggerRoundPayouts(ev.payouts || []);
      showToast(`💰 ¡Fin de Ronda ${ev.round}! Propinas cobradas.`);
    } else if (ev.type === 'pets_eliminated') {
      const pName = appState.game?.players?.[ev.seat]?.name || 'Jugador';
      showToast(`💀 ${pName} eliminado: ${ev.reason}`, 'error');
    } else if (ev.type === 'pets_round_won') {
      petsScene?.triggerCelebration();
      const wName = appState.game?.players?.[ev.winnerSeat]?.name || 'Ganador';
      showToast(`👑 ¡${wName} gana la Ronda ${ev.round}!`);
    } else if (ev.type === 'camel_roll') {
      camelScene?.triggerPyramidRoll(ev);
    } else if (ev.type === 'camel_leg_scored') {
      const f = ALL_CAMELS_BY_ID[ev.first];
      const s = ALL_CAMELS_BY_ID[ev.second];
      showToast(`💰 ¡Fin Etapa ${ev.leg}! 1.º ${f?.emoji} ${f?.name} · 2.º ${s?.emoji} ${s?.name}`);
    }
  }
}

// === NAVIGATION BETWEEN HOME PORTAL & GAMES ===
function openHomePortal(leaveServerRoom = false) {
  if (leaveServerRoom && appState.roomId) {
    client.send({ type: 'leave_room' });
  }
  appState.screen = 'home';
  appState.roomId = null;
  appState.game = null;
  appState.mySeatIndex = -1;
  appState.tavEvModalOpen = false;
  appState.petsPendingCard = null;
  appState.petsTargetSeat = null;
  appState.petsGuessValue = null;

  // Clean URL ?room= param without reloading
  if (window.location.search.includes('room=')) {
    window.history.replaceState({}, '', window.location.pathname);
  }

  homeOverlay.classList.remove('hidden');
  lobbyOverlay.classList.add('hidden');
  waitingOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  victoryModal.classList.add('hidden');
  swapModal.classList.add('hidden');
  tavernEventModal.classList.add('hidden');
  petsTargetModal.classList.add('hidden');
  inviteBanner.classList.add('hidden');
  inputRoomCode.value = '';

  renderHomeGrid();
}

function selectGameForLobby(gameId) {
  const def = GAMES_REGISTRY[gameId] || GAMES_REGISTRY.machikoro2;
  appState.selectedGame = def.id;
  appState.previewGame = def.id;
  appState.screen = 'lobby';

  homeOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  waitingOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  lobbyError.classList.add('hidden');

  lobbyGameBadge.textContent = def.badge;
  lobbyTitle.innerHTML = `${def.name} <span>· 3D</span>`;
  lobbySubtitle.textContent = def.tagline;
  inputRoomCode.placeholder = `${def.codePrefix}XXXX`;

  const isTrio = def.id === 'trio';
  const isFuji = def.id === 'fujiflush';
  const isTavern = def.id === 'littletavern';
  const isPets = def.id === 'powerhungrypets';
  const isCamel = def.id === 'camelup';
  trioVariantRow.classList.toggle('hidden', !isTrio);
  const btnSolo = document.getElementById('btn-play-solo');
  btnSolo.style.background = def.gradient;
  const botCount = (def.defaultBotsTotal || 4) - 1;
  btnSolo.querySelector('span').textContent = `🎲 Partida Rápida (Tú vs ${botCount} Bots IA)`;

  if (isTrio || isFuji || isTavern || isPets || isCamel) {
    cameraCtrl?.focusTable(0);
    if (cameraCtrl) {
      cameraCtrl.desiredDistance = isCamel ? 48 : isFuji ? 46 : isTavern ? 44 : 42;
      cameraCtrl.desiredPhi = isPets || isCamel ? 0.72 : 0.74;
    }
  } else {
    cameraCtrl?.focusTable(0);
  }

  renderPublicRooms(appState.latestStats);
}

// === RENDER HOME WELCOME PORTAL ("Tabletop Ander Games") ===
function renderHomeGrid() {
  const stats = appState.latestStats;
  const totalOnline = stats?.totalPlayers || 0;
  homeOnlinePill.textContent = stats
    ? `🟢 ${totalOnline} jugadores en línea · 6 mesas 3D activas`
    : '⏳ Conectando con Tabletop Ander Games...';

  gamesGrid.innerHTML = '';

  for (const game of Object.values(GAMES_REGISTRY)) {
    const count = stats?.byGame?.[game.id] || 0;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-tile';
    card.style.setProperty('--tile-accent', game.accent);
    card.style.setProperty('--tile-gradient', game.gradient);
    card.innerHTML = `
      <div class="game-tile-banner" style="background:${game.gradient}">
        <span class="game-tile-icon">${game.icon}</span>
        <span class="game-tile-badge">${game.badge}</span>
      </div>
      <h3>${game.name}</h3>
      <p>${game.tagline}</p>
      <div class="game-tile-meta">
        <span>👥 ${game.playersLabel}</span>
        <span>⏱️ ${game.durationLabel}</span>
        <span>🟢 ${count} jugando</span>
      </div>
      <div class="game-tile-cta" style="background:${game.gradient}">Jugar a ${game.name} →</div>
    `;
    card.addEventListener('mouseenter', () => {
      appState.previewGame = game.id;
    });
    card.addEventListener('focus', () => {
      appState.previewGame = game.id;
    });
    card.addEventListener('click', () => selectGameForLobby(game.id));
    gamesGrid.appendChild(card);
  }

  // Future games teaser card
  const teaser = document.createElement('div');
  teaser.className = 'game-tile coming-soon';
  teaser.innerHTML = `
    <div class="game-tile-top">
      <span class="game-tile-icon">✨</span>
      <span class="game-tile-badge">PRÓXIMAMENTE</span>
    </div>
    <h3>Más juegos en camino</h3>
    <p>Tabletop Ander Games está preparado para seguir añadiendo nuevos juegos de mesa 3D multijugador.</p>
    <div class="game-tile-meta"><span>🎲 Nuevas mesas 3D próximamente</span></div>
  `;
  gamesGrid.appendChild(teaser);
}

function renderPublicRooms(stats) {
  if (!stats) return;
  const count = stats.byGame?.[appState.selectedGame] || 0;
  lobbyOnlineInfo.textContent = `${count} jugadores en ${GAMES_REGISTRY[appState.selectedGame].name} · Listo para jugar`;

  const joinable = (stats.publicRooms || []).filter(
    (r) => r.gameType === appState.selectedGame && r.canJoin && r.humans > 0
  );
  if (joinable.length === 0) {
    publicRoomsBox.classList.add('hidden');
    return;
  }

  publicRoomsBox.classList.remove('hidden');
  publicRoomsList.innerHTML = '';
  for (const r of joinable) {
    const row = document.createElement('div');
    row.className = 'room-join-row';
    const statusLabel =
      r.phase === 'lobby' ? `Esperando (${r.humans}/${r.maxPlayers})` : `En juego (${r.humans}/${r.maxPlayers} humanos)`;
    row.innerHTML = `<span><strong>${r.id}</strong> · ${statusLabel}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Unirse';
    btn.addEventListener('click', () => joinSpecificRoom(r.id));
    row.appendChild(btn);
    publicRoomsList.appendChild(row);
  }
}

function joinSpecificRoom(roomCode) {
  lobbyError.classList.add('hidden');
  const name = inputName.value.trim() || 'Jugador';
  safeSet('tag_name', name);
  const sent = client.send({
    type: 'join',
    gameType: inferGameTypeFromRoomCode(roomCode) || appState.selectedGame,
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
    if (appState.roomId && appState.game) {
      const name = inputName.value.trim() || safeGet('tag_name', 'Jugador');
      client.send({
        type: 'rejoin',
        gameType: appState.selectedGame,
        roomCode: appState.roomId,
        sessionToken: appState.sessionToken,
        name,
        color: appState.selectedColor
      });
    }
  },
  onClose: () => {
    homeOnlinePill.textContent = '🟡 Reconectando con el servidor...';
    lobbyOnlineInfo.textContent = 'Reconectando con el servidor...';
  },
  onError: () => {
    homeOnlinePill.textContent = '⏳ Despertando servidor en la nube...';
    lobbyOnlineInfo.textContent = 'Despertando servidor en la nube...';
  },
  onMessage: (msg) => {
    if (msg.type === 'hello' || msg.type === 'lobby_stats' || msg.type === 'left_room') {
      if (msg.playerId) appState.myPlayerId = msg.playerId;
      appState.latestStats = msg.stats;
      renderHomeGrid();
      renderPublicRooms(msg.stats);
    } else if (msg.type === 'rejoin_failed') {
      openHomePortal(false);
      showToast('La sala anterior cerró por inactividad.', 'error');
    } else if (msg.type === 'error') {
      lobbyError.textContent = msg.error;
      lobbyError.classList.remove('hidden');
    } else if (msg.type === 'toast') {
      showToast(msg.text, msg.level);
    } else if (msg.type === 'joined') {
      appState.selectedGame = msg.gameType || msg.state?.gameType || appState.selectedGame;
      appState.myPlayerId = msg.playerId;
      appState.mySeatIndex = msg.seatIndex;
      appState.roomId = msg.roomId;
      appState.game = msg.state;

      homeOverlay.classList.add('hidden');
      lobbyOverlay.classList.add('hidden');
      lobbyError.classList.add('hidden');

      syncActive3DScene(msg.state);
      if (
        appState.selectedGame === 'trio' ||
        appState.selectedGame === 'fujiflush' ||
        appState.selectedGame === 'littletavern' ||
        appState.selectedGame === 'powerhungrypets' ||
        appState.selectedGame === 'camelup'
      ) {
        if (cameraCtrl) {
          cameraCtrl.desiredTarget.set(0, 0, 0);
          cameraCtrl.desiredDistance =
            appState.selectedGame === 'camelup'
              ? 48
              : appState.selectedGame === 'fujiflush'
                ? 46
                : appState.selectedGame === 'powerhungrypets'
                  ? 42
                  : 43;
          cameraCtrl.desiredPhi = 0.72;
          cameraCtrl.desiredTheta = 0;
        }
      } else {
        cameraCtrl?.focusTable(msg.seatIndex);
      }

      processEvents(msg.events);
      renderAll();
      if (msg.rejoined) showToast(`✅ Reconectado a la mesa ${msg.roomId}`);
    } else if (msg.type === 'state') {
      appState.game = msg.state;
      const me = getMe();
      if (me) appState.mySeatIndex = me.seatIndex;
      syncActive3DScene(msg.state);
      processEvents(msg.events);
      renderAll();
    } else if (msg.type === 'chat' && appState.game) {
      appState.game.chat.push(msg.message);
      renderLogAndChat();
    }
  }
});
client.connect();

function syncActive3DScene(gameState) {
  if (!gameState) return;
  if (gameState.gameType === 'trio') {
    trioScene?.syncState(gameState);
  } else if (gameState.gameType === 'fujiflush') {
    fujiScene?.syncState(gameState);
  } else if (gameState.gameType === 'littletavern') {
    tavernScene?.syncState(gameState);
  } else if (gameState.gameType === 'powerhungrypets') {
    petsScene?.syncState(gameState);
  } else if (gameState.gameType === 'camelup') {
    camelScene?.syncState(gameState);
  } else {
    mkScene?.syncState(gameState);
  }
}

// === MASTER RENDER DISPATCHER ===
function renderAll() {
  const g = appState.game;
  if (!g) return;

  if (g.phase === 'lobby') {
    appState.screen = 'waiting';
    waitingOverlay.classList.remove('hidden');
    hud.classList.add('hidden');
    victoryModal.classList.add('hidden');
    swapModal.classList.add('hidden');
    tavernEventModal.classList.add('hidden');
    petsTargetModal.classList.add('hidden');
    renderWaitingRoom();
    return;
  }

  appState.screen = 'playing';
  waitingOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  hud.dataset.game = g.gameType || 'machikoro2';
  hudRoomId.textContent = g.roomId;

  const isTrio = g.gameType === 'trio';
  const isFuji = g.gameType === 'fujiflush';
  const isTavern = g.gameType === 'littletavern';
  const isPets = g.gameType === 'powerhungrypets';
  const isCamel = g.gameType === 'camelup';
  const isMK = !isTrio && !isFuji && !isTavern && !isPets && !isCamel;

  marketDock.classList.toggle('hidden', !isMK);
  globalLandmarksStrip.classList.toggle('hidden', !isMK);
  trioDock.classList.toggle('hidden', !isTrio);
  trioRevealsStrip.classList.toggle('hidden', !isTrio);
  fujiDock.classList.toggle('hidden', !isFuji);
  fujiStatusStrip.classList.toggle('hidden', !isFuji && !isTavern && !isPets && !isCamel);
  tavernDock.classList.toggle('hidden', !isTavern);
  petsDock.classList.toggle('hidden', !isPets);
  camelDock.classList.toggle('hidden', !isCamel);
  actionBar.classList.toggle('hidden', !isMK && !isTavern && !isPets && !isCamel);

  if (!isTavern) {
    tavernEventModal.classList.add('hidden');
  }
  if (!isPets) {
    petsTargetModal.classList.add('hidden');
  }

  if (isTrio) {
    swapModal.classList.add('hidden');
    renderTrioHUD();
  } else if (isFuji) {
    swapModal.classList.add('hidden');
    renderFujiHUD();
  } else if (isTavern) {
    swapModal.classList.add('hidden');
    renderTavernHUD();
  } else if (isPets) {
    swapModal.classList.add('hidden');
    renderPetsHUD();
  } else if (isCamel) {
    swapModal.classList.add('hidden');
    renderCamelHUD();
  } else {
    renderMachiKoroHUD();
  }

  renderLogAndChat();
  renderVictoryModal();
}

// =========================================================================
// CAMEL UP (2ND EDITION) HUD RENDERER
// =========================================================================
function renderCamelHUD() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  const mine = isMyTurn() && g.phase === 'playing';
  const ranking = g.ranking || [];

  // 1. Top Players Bar (Coins, Pyramid Tickets, Leg Bets & Active Desert Tile)
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase === 'playing';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;

    const betsHtml = (p.legBets || [])
      .map((b) => `${ALL_CAMELS_BY_ID[b.camelId]?.emoji || ''}${b.value}`)
      .join(' ');
    const tileBadge = p.desertTile
      ? `${p.desertTile.type === 'oasis' ? '🌴' : '🏜️'}#${p.desertTile.spaceIndex + 1}`
      : '';

    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#fde047">🪙 ${p.coins}</span>
        <span style="color:#fbbf24">🔺 ${p.pyramidTickets}</span>
        ${tileBadge ? `<span>${tileBadge}</span>` : ''}
      </div>
      <div style="font-size:11px;margin-top:2px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${betsHtml || 'Sin boletos'}</div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (g.phase === 'leg_summary') {
    turnBanner.textContent = g.lastLegSummary || `💰 Fin de Etapa ${g.leg} · ¡Apuestas cobradas!`;
  } else if (mine) {
    turnBanner.textContent = `🐪 Etapa ${g.leg} · ¡TU TURNO! Agita la Pirámide (+1🪙), coge un Boleto, coloca Oasis/Espejismo o haz Apuesta Final`;
  } else {
    turnBanner.textContent = `🐪 Etapa ${g.leg} · Turno de ${active?.name || '...'} decidiendo jugada...`;
  }

  // 3. Status Strip (Live Camel Ranking + Remaining Pyramid Dice)
  fujiStatusStrip.classList.remove('hidden');
  const rankHtml = ranking
    .map((cid, idx) => `${idx + 1}.º ${ALL_CAMELS_BY_ID[cid]?.emoji || ''}`)
    .join(' · ');
  const rolledCount = (g.rolledDice || []).length;
  const diceHtml = (g.pyramidRemainingColors || [])
    .map((c) => (c === 'crazy' ? '⚪⚫' : ALL_CAMELS_BY_ID[c]?.emoji || ''))
    .join('');

  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:#eab308;">
      <span>🏁 ${rankHtml}</span>
      <span style="color:#94a3b8">|</span>
      <span>🔺 ${rolledCount}/5 dados · Quedan: ${diceHtml}</span>
    </div>
  `;

  // 4. Floating Action Bar (1-Tap Shake Pyramid OR Start Next Leg)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.camelDockCollapsed);
  if (g.phase === 'leg_summary') {
    actionBar.classList.remove('hidden');
    const bNext = document.createElement('button');
    bNext.className = 'act-btn act-keep';
    bNext.textContent = `▶️ Empezar Etapa ${g.leg + 1}`;
    bNext.addEventListener('click', () => client.send({ type: 'camel_next_leg' }));
    actionBar.appendChild(bNext);
  } else if (mine) {
    actionBar.classList.remove('hidden');
    const bRoll = document.createElement('button');
    bRoll.className = 'act-btn act-roll-2';
    bRoll.style.background = 'linear-gradient(135deg, #d97706, #ea580c)';
    bRoll.textContent = `🔺 Agitar Pirámide (+1🪙 · ${5 - rolledCount} dados para fin de etapa)`;
    bRoll.addEventListener('click', () => client.send({ type: 'camel_roll' }));
    actionBar.appendChild(bRoll);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Bottom Camel Dock (Leg Tickets / Oasis & Mirage / Overall Winner & Loser)
  const myOverallLeft = g.myOverallCardsLeft || [];
  const badgeOverall = document.getElementById('badge-camel-overall');
  if (badgeOverall) badgeOverall.textContent = `(${myOverallLeft.length})`;

  camelDockContent.classList.toggle('hidden', appState.camelDockCollapsed);
  if (appState.camelDockCollapsed) return;
  camelDockContent.innerHTML = '';

  if (appState.camelDockTab === 'leg') {
    for (const c of RACING_CAMELS) {
      const stack = g.legTickets?.[c.id] || [];
      const topVal = stack[0] ?? null;
      const rankIdx = ranking.indexOf(c.id);
      const stillInPyramid = (g.pyramidRemainingColors || []).includes(c.id);
      const canBuy = mine && topVal !== null;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mk-card ${canBuy ? 'can-buy' : 'disabled'}`;
      btn.style.width = '166px';
      btn.style.borderColor = canBuy ? c.light : 'rgba(255,255,255,0.16)';
      btn.innerHTML = `
        <div class="mk-card-head" style="background:${c.dark};border-bottom:2px solid ${c.hex};">
          <span>${c.emoji} ${c.name}</span>
          <span style="color:#fde047">#${rankIdx + 1}</span>
        </div>
        <div class="mk-card-body">
          <div class="mk-card-desc">
            ${stillInPyramid ? '🎲 Aún en pirámide' : '✅ Ya corrió esta etapa'}<br/>
            Boletos: ${stack.length ? stack.join(' / ') : 'Agotados'}
          </div>
          <div class="mk-card-foot">
            <span class="price-tag">${topVal ? `1.º +${topVal}🪙` : '—'}</span>
            <span style="color:${canBuy ? '#4ade80' : '#94a3b8'};font-weight:700;">${canBuy ? 'Apostar' : '2.º +1 / -1'}</span>
          </div>
        </div>
      `;
      if (canBuy) {
        btn.addEventListener('click', () => client.send({ type: 'camel_leg_bet', camelId: c.id }));
      }
      camelDockContent.appendChild(btn);
    }
  } else if (appState.camelDockTab === 'tile') {
    // Oasis (+1) / Mirage (-1) toggle + valid empty spaces grid
    const ctrlWrap = document.createElement('div');
    ctrlWrap.style.display = 'flex';
    ctrlWrap.style.flexDirection = 'column';
    ctrlWrap.style.gap = '8px';
    ctrlWrap.style.minWidth = '178px';
    ctrlWrap.innerHTML = `
      <div style="font-size:12px;color:#cbd5e1;font-weight:600;">1. Elige cara (+1🪙 si pisan):</div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="btn-camel-oasis" class="dock-tab ${appState.camelTileType === 'oasis' ? 'active' : ''}" style="flex:1;">🌴 Oasis +1</button>
        <button type="button" id="btn-camel-mirage" class="dock-tab ${appState.camelTileType === 'mirage' ? 'active' : ''}" style="flex:1;">🏜️ Esp. -1</button>
      </div>
      <div style="font-size:11px;color:#94a3b8;">2. Toca una casilla libre (2–16):</div>
    `;
    ctrlWrap.querySelector('#btn-camel-oasis').addEventListener('click', () => {
      appState.camelTileType = 'oasis';
      renderCamelHUD();
    });
    ctrlWrap.querySelector('#btn-camel-mirage').addEventListener('click', () => {
      appState.camelTileType = 'mirage';
      renderCamelHUD();
    });
    camelDockContent.appendChild(ctrlWrap);

    const validSpaces = g.myValidTileSpaces || [];
    const me = getMe();
    for (let s = 1; s < 16; s++) {
      const isValid = validSpaces.includes(s);
      const isMineHere = me?.desertTile?.spaceIndex === s;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'trio-center-btn';
      b.style.minWidth = '64px';
      b.style.padding = '8px 6px';
      b.disabled = !mine || !isValid;
      b.style.opacity = mine && isValid ? '1' : '0.35';
      if (isMineHere) b.style.borderColor = '#facc15';
      b.innerHTML = `<span style="font-size:18px;font-weight:800;">#${s + 1}</span><small>${isMineHere ? 'Tu loseta' : isValid ? (appState.camelTileType === 'oasis' ? '🌴 +1' : '🏜️ -1') : 'Ocupada'}</small>`;
      if (mine && isValid) {
        b.addEventListener('click', () =>
          client.send({ type: 'camel_place_tile', spaceIndex: s, tileType: appState.camelTileType })
        );
      }
      camelDockContent.appendChild(b);
    }
  } else {
    // Overall Winner / Loser secret bet tab
    const ctrlWrap = document.createElement('div');
    ctrlWrap.style.display = 'flex';
    ctrlWrap.style.flexDirection = 'column';
    ctrlWrap.style.gap = '8px';
    ctrlWrap.style.minWidth = '190px';
    ctrlWrap.innerHTML = `
      <div style="font-size:12px;color:#cbd5e1;font-weight:600;">Apuesta secreta (8/5/3/2/1🪙):</div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="btn-camel-win-mode" class="dock-tab ${appState.camelOverallMode === 'winner' ? 'active' : ''}" style="flex:1;">🏆 Ganador (${g.overallWinnerCount})</button>
        <button type="button" id="btn-camel-lose-mode" class="dock-tab ${appState.camelOverallMode === 'loser' ? 'active' : ''}" style="flex:1;">🐌 Último (${g.overallLoserCount})</button>
      </div>
      <div style="font-size:11px;color:#94a3b8;">Tus secretas: 🏆 ${(g.myOverallBets?.winner || []).map((c) => ALL_CAMELS_BY_ID[c]?.emoji).join('') || '—'} · 🐌 ${(g.myOverallBets?.loser || []).map((c) => ALL_CAMELS_BY_ID[c]?.emoji).join('') || '—'}</div>
    `;
    ctrlWrap.querySelector('#btn-camel-win-mode').addEventListener('click', () => {
      appState.camelOverallMode = 'winner';
      renderCamelHUD();
    });
    ctrlWrap.querySelector('#btn-camel-lose-mode').addEventListener('click', () => {
      appState.camelOverallMode = 'loser';
      renderCamelHUD();
    });
    camelDockContent.appendChild(ctrlWrap);

    for (const c of RACING_CAMELS) {
      const available = myOverallLeft.includes(c.id);
      const canPlay = mine && available;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mk-card ${canPlay ? 'can-buy' : 'disabled'}`;
      btn.style.width = '144px';
      btn.style.borderColor = canPlay ? c.light : 'rgba(255,255,255,0.16)';
      btn.innerHTML = `
        <div class="mk-card-head" style="background:${c.dark};border-bottom:2px solid ${c.hex};">
          <span>${c.emoji} ${c.name}</span>
          <span>${available ? '🃏' : '✓'}</span>
        </div>
        <div class="mk-card-body">
          <div class="mk-card-desc">${available ? (appState.camelOverallMode === 'winner' ? 'Apostar a 1.º al final' : 'Apostar a último al final') : 'Carta ya apostada'}</div>
          <div class="mk-card-foot">
            <span style="color:${canPlay ? '#4ade80' : '#94a3b8'};font-weight:700;">${canPlay ? '▶ Colocar' : 'Usada'}</span>
          </div>
        </div>
      `;
      if (canPlay) {
        btn.addEventListener('click', () =>
          client.send({ type: 'camel_overall_bet', targetType: appState.camelOverallMode, camelId: c.id })
        );
      }
      camelDockContent.appendChild(btn);
    }
  }
}

// =========================================================================
// POWER HUNGRY PETS HUD & TARGET/GUESS MODAL RENDERERS
// =========================================================================
function renderPetsHUD() {
  const g = appState.game;
  const me = getMe();
  const active = g.players[g.turnIndex];
  const mine = isMyTurn() && g.phase === 'playing' && me && !me.eliminated;

  const myHand = g.myHand || [];
  const has7 = myHand.some((c) => c.value === 7);
  const has8or10 = myHand.some((c) => c.value === 8 || c.value === 10);
  const mustPlay7 = has7 && has8or10;

  // 1. Top Players Bar (Crowns, Shield/Eliminated state, and discard trail)
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase === 'playing';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    if (p.eliminated) chip.style.opacity = '0.52';

    let statusBadge = `🃏 ${p.handCount}`;
    if (p.eliminated) {
      statusBadge = '<span style="color:#f87171;">💀 Caído</span>';
    } else if (p.revealedCard !== null && p.revealedCard !== undefined) {
      const rDef = PETS_CARDS[p.revealedCard];
      statusBadge = `<span style="color:#fde047;">${rDef.emoji} ${p.revealedCard}</span>`;
    } else if (p.protected) {
      statusBadge = '<span style="color:#4ade80;">🐢 Escudo</span>';
    }

    const recentDiscards = (p.discard || [])
      .slice(-5)
      .map((v) => `${PETS_CARDS[v]?.emoji || ''}${v}`)
      .join(' ');

    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#fde047">👑 ${p.tokens}/${g.tokensToWin}</span>
        <span>${statusBadge}</span>
      </div>
      <div style="font-size:11px;margin-top:2px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${recentDiscards || '—'}</div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (g.phase === 'round_summary') {
    turnBanner.textContent = g.lastRoundSummary || `👑 Fin de Ronda ${g.round}`;
  } else if (mine) {
    turnBanner.textContent = mustPlay7
      ? '🐹 ¡Regla del Hámster! Tienes 7 junto a 8 o 10: debes jugar el 7 obligatoriamente'
      : `🐾 Ronda ${g.round} · ¡TU TURNO! Elige 1 de tus cartas para jugarla`;
  } else if (me?.eliminated) {
    turnBanner.textContent = `💀 Eliminado esta ronda · Turno de ${active?.name || '...'}`;
  } else {
    turnBanner.textContent = `🐾 Ronda ${g.round} · Turno de ${active?.name || '...'} tramando jugada...`;
  }

  // 3. Status Strip (Deck count + 2p removed face-up + Private Spy/Dig Hint!)
  fujiStatusStrip.classList.remove('hidden');
  const removedHtml =
    (g.removedFaceUp || []).length > 0
      ? ` · Fuera: ${g.removedFaceUp.map((v) => `${PETS_CARDS[v].emoji}${v}`).join(' ')}`
      : '';
  const hintHtml = g.privateHint
    ? `<div class="trio-reveal-pill golden" style="border-color:#f472b6;"><span>🔮 ${g.privateHint}</span></div>`
    : '';
  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:#ec4899;">
      <span>🎴 Mazo: ${g.drawCount}</span>
      <span style="color:#94a3b8">|</span>
      <span>🃏 Oculta: ${g.hasSetAside ? '1' : '0'}${removedHtml}</span>
    </div>
    ${hintHtml}
  `;

  // 4. Floating Action Bar (Next Round button during round_summary)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.petsDockCollapsed);
  if (g.phase === 'round_summary') {
    actionBar.classList.remove('hidden');
    const bNext = document.createElement('button');
    bNext.className = 'act-btn act-keep';
    bNext.textContent = `▶️ Empezar Ronda ${g.round + 1}`;
    bNext.addEventListener('click', () => client.send({ type: 'pets_next_round' }));
    actionBar.appendChild(bNext);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Bottom Pets Dock (Hand OR Live 21-Card Counter Guide)
  const badgeHand = document.getElementById('badge-pets-hand');
  if (badgeHand) badgeHand.textContent = `(${myHand.length})`;

  petsDockContent.classList.toggle('hidden', appState.petsDockCollapsed);
  if (!appState.petsDockCollapsed) {
    petsDockContent.innerHTML = '';

    if (appState.petsDockTab === 'hand') {
      if (me?.eliminated) {
        petsDockContent.innerHTML = `<div style="padding:14px;color:#fca5a5;font-weight:600;font-size:13px;">💀 Has sido eliminado en esta ronda. ¡Espera al desenlace para volver a jugar en la Ronda ${g.round + 1}!</div>`;
      } else if (myHand.length === 0) {
        petsDockContent.innerHTML = `<div style="padding:14px;color:#cbd5e1;font-size:13px;">Sin cartas en mano.</div>`;
      } else {
        for (const card of myHand) {
          const def = PETS_CARDS[card.value];
          const lockedBy7 = mustPlay7 && card.value !== 7;
          const canPlayCard = mine && !lockedBy7;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `mk-card ${canPlayCard ? 'can-buy' : 'disabled'}`;
          btn.style.width = '188px';
          btn.style.borderColor = canPlayCard
            ? mustPlay7 && card.value === 7
              ? '#facc15'
              : def.color
            : 'rgba(255,255,255,0.18)';

          let footBadge = `<span style="color:#94a3b8">${def.short}</span>`;
          if (lockedBy7) {
            footBadge = `<span style="color:#f87171;font-weight:700;">🔒 Juega el 7</span>`;
          } else if (canPlayCard && mustPlay7 && card.value === 7) {
            footBadge = `<span style="color:#fde047;font-weight:800;">⚡ OBLIGATORIA</span>`;
          } else if (canPlayCard && card.value === 10) {
            footBadge = `<span style="color:#f87171;font-weight:800;">⚠️ ¡TE ELIMINA!</span>`;
          } else if (canPlayCard) {
            footBadge = `<span style="color:#4ade80;font-weight:700;">▶ Jugar carta</span>`;
          }

          btn.innerHTML = `
            <div class="mk-card-head" style="background:${def.bg};border-bottom:2px solid ${def.color};">
              <span style="font-size:15px;font-weight:900;">${card.value} · ${def.emoji} ${def.name}</span>
              <span>×${def.copies}</span>
            </div>
            <div class="mk-card-body">
              <div class="mk-card-desc">${def.desc}</div>
              <div class="mk-card-foot">${footBadge}</div>
            </div>
          `;

          if (canPlayCard) {
            btn.addEventListener('click', () => {
              const validRivals = g.players.filter(
                (p) => p.seatIndex !== appState.mySeatIndex && !p.eliminated && !p.protected
              );
              const needsModal =
                card.value === 10 ||
                def.target === 'any' ||
                ((def.target === 'rival' || def.target === 'rival_and_guess') && validRivals.length > 0);

              if (!needsModal) {
                client.send({ type: 'pets_play', cardUid: card.uid, targetSeat: null, guessValue: null });
              } else {
                appState.petsPendingCard = card;
                appState.petsGuessValue = null;
                if (def.target === 'rival' || def.target === 'rival_and_guess') {
                  appState.petsTargetSeat = validRivals.length === 1 ? validRivals[0].seatIndex : null;
                } else {
                  appState.petsTargetSeat = null;
                }
                renderPetsTargetModal();
              }
            });
          }

          petsDockContent.appendChild(btn);
        }
      }
    } else {
      // Live 21-card public counter (0..10)
      const seenCounts = {};
      for (const p of g.players) {
        for (const v of p.discard || []) seenCounts[v] = (seenCounts[v] || 0) + 1;
      }
      for (const v of g.removedFaceUp || []) {
        seenCounts[v] = (seenCounts[v] || 0) + 1;
      }

      for (let v = 0; v <= 10; v++) {
        const def = PETS_CARDS[v];
        const seen = seenCounts[v] || 0;
        const exhausted = seen >= def.copies;
        const el = document.createElement('div');
        el.className = 'mk-card';
        el.style.width = '158px';
        el.style.opacity = exhausted ? '0.52' : '1';
        el.innerHTML = `
          <div class="mk-card-head" style="background:${def.bg};border-bottom:2px solid ${def.color};">
            <span>${v} · ${def.emoji} ${def.name}</span>
            <span style="color:${exhausted ? '#f87171' : '#fde047'}">${seen}/${def.copies}</span>
          </div>
          <div class="mk-card-body">
            <div class="mk-card-desc">${def.desc}</div>
          </div>
        `;
        petsDockContent.appendChild(el);
      }
    }
  }

  // Keep target modal synced or closed if turn ended
  if (appState.petsPendingCard) {
    renderPetsTargetModal();
  }
}

function renderPetsTargetModal() {
  const g = appState.game;
  const card = appState.petsPendingCard;
  const stillInHand = card && (g?.myHand || []).some((c) => c.uid === card.uid);

  if (!g || g.gameType !== 'powerhungrypets' || g.phase !== 'playing' || !isMyTurn() || !stillInHand) {
    appState.petsPendingCard = null;
    appState.petsTargetSeat = null;
    appState.petsGuessValue = null;
    petsTargetModal.classList.add('hidden');
    return;
  }

  const def = PETS_CARDS[card.value];
  petsTargetModal.classList.remove('hidden');
  petsModalTitle.innerHTML = `${def.emoji} ${card.value} · <span>${def.name}</span>`;
  petsModalDesc.textContent =
    card.value === 10
      ? '⚠️ ¡ATENCIÓN! Si juegas o descartas al Rey Gato (10), quedarás ELIMINADO al instante. ¿Seguro que quieres jugarlo?'
      : def.desc;
  petsModalBody.innerHTML = '';

  if (card.value === 10) return;

  // Target selection column
  const validTargets =
    def.target === 'any'
      ? g.players.filter((p) => !p.eliminated && (p.seatIndex === appState.mySeatIndex || !p.protected))
      : g.players.filter((p) => p.seatIndex !== appState.mySeatIndex && !p.eliminated && !p.protected);

  const targetCol = document.createElement('div');
  targetCol.className = 'swap-col';
  targetCol.innerHTML = `<h4>${def.target === 'any' ? 'Elige un jugador (o a ti mismo):' : 'Elige un rival objetivo:'}</h4>`;

  validTargets.forEach((p) => {
    const isMe = p.seatIndex === appState.mySeatIndex;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `swap-item ${appState.petsTargetSeat === p.seatIndex ? 'selected' : ''}`;
    b.style.borderLeft = `4px solid ${p.color}`;
    b.textContent = `${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''} · 👑 ${p.tokens}`;
    b.addEventListener('click', () => {
      appState.petsTargetSeat = p.seatIndex;
      renderPetsTargetModal();
    });
    targetCol.appendChild(b);
  });
  petsModalBody.appendChild(targetCol);

  // Guess number column for card 1 (Pez Bola Cristal)
  if (def.target === 'rival_and_guess') {
    const guessCol = document.createElement('div');
    guessCol.className = 'swap-col';
    guessCol.innerHTML = '<h4>Adivina su carta (0 o 2–10):</h4>';
    const guessGrid = document.createElement('div');
    guessGrid.style.display = 'grid';
    guessGrid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    guessGrid.style.gap = '6px';

    for (const val of [0, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const cDef = PETS_CARDS[val];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swap-item ${appState.petsGuessValue === val ? 'selected' : ''}`;
      b.style.padding = '8px 6px';
      b.style.fontSize = '12px';
      b.textContent = `${val} ${cDef.emoji} ${cDef.name.split(' ')[0]}`;
      b.addEventListener('click', () => {
        appState.petsGuessValue = val;
        renderPetsTargetModal();
      });
      guessGrid.appendChild(b);
    }
    guessCol.appendChild(guessGrid);
    petsModalBody.appendChild(guessCol);
  }
}

// =========================================================================
// LITTLE TAVERN HUD & EVENT SCROLL MODAL RENDERERS
// =========================================================================
function renderTavernHUD() {
  const g = appState.game;
  const me = getMe();
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();
  const allTables = g.players.map((p) => p.table);
  const evDef = TAVERN_EVENTS[g.activeEventId];

  // 1. Top Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished' && g.phase !== 'round_summary';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    const guestIcons = p.table.map((x) => TAVERN_CLANS[x.clanId]?.emoji || '').join('');
    const tipColor = p.currentTips >= 0 ? '#4ade80' : '#f87171';
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span>🪙 ${p.coins}/${TAVERN_TARGET_COINS}</span>
        <span style="color:${tipColor}">${p.currentTips >= 0 ? '+' : ''}${p.currentTips}🪙</span>
      </div>
      <div style="font-size:12px;margin-top:2px;letter-spacing:2px;">${guestIcons || '🪑🪑🪑🪑'}</div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (g.phase === 'round_summary') {
    turnBanner.textContent = `💰 Fin de Ronda ${g.round} · ¡Propinas repartidas!`;
  } else if (g.phase === 'place_guest' && g.drawnGuest) {
    const c = TAVERN_CLANS[g.drawnGuest.clanId];
    turnBanner.textContent = mine
      ? `🚪 Entró ${c.emoji} ${c.name} (${c.shortTip}) · ¡Toca una mesa libre!`
      : `🚪 ${active?.name} sacó ${c.emoji} ${c.name} y elige dónde sentarlo...`;
  } else {
    turnBanner.textContent = mine
      ? `🍺 Ronda ${g.round} · ¡TU TURNO! Roba un cliente o usa el Pergamino de Evento`
      : `🍺 Ronda ${g.round} · Turno de ${active?.name || '...'}`;
  }

  // 3. Status Strip (Current Event Scroll or Drawn Guest Banner)
  fujiStatusStrip.classList.remove('hidden');
  if (g.phase === 'place_guest' && g.drawnGuest) {
    const c = TAVERN_CLANS[g.drawnGuest.clanId];
    fujiStatusStrip.innerHTML = `
      <div class="trio-reveal-pill golden" style="border-color:${c.color}">
        <span style="font-size:18px">${c.emoji}</span>
        <span>${c.name}: <small style="color:#e2e8f0;font-weight:500;">${c.desc}</small></span>
      </div>
    `;
  } else if (evDef) {
    fujiStatusStrip.innerHTML = `
      <div class="trio-reveal-pill" style="border-color:#10b981;">
        <span>📜 Evento: ${evDef.emoji} ${evDef.name} (-1🪙)</span>
        <small style="color:#94a3b8;font-weight:500;">· Mazo: ${g.guestDeckCount}</small>
      </div>
    `;
  }

  // 4. Floating Action Bar (Draw Guest / Use Event / Seat Guest Buttons / Next Round)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.tavernDockCollapsed);

  if (g.phase === 'round_summary') {
    actionBar.classList.remove('hidden');
    const bNext = document.createElement('button');
    bNext.className = 'act-btn act-keep';
    bNext.textContent = `▶️ Empezar Ronda ${g.round + 1}`;
    bNext.addEventListener('click', () => client.send({ type: 'tavern_next_round' }));
    actionBar.appendChild(bNext);
  } else if (mine && g.phase === 'choose_action') {
    actionBar.classList.remove('hidden');
    const bDraw = document.createElement('button');
    bDraw.className = 'act-btn act-roll-2';
    bDraw.textContent = '🚪 Robar Cliente';
    bDraw.addEventListener('click', () => client.send({ type: 'tavern_draw' }));
    actionBar.appendChild(bDraw);

    const totalSeated = g.players.reduce((acc, p) => acc + p.table.length, 0);
    if (evDef && (me?.coins || 0) >= evDef.cost && totalSeated > 0) {
      const bEv = document.createElement('button');
      bEv.className = 'act-btn act-roll-1';
      bEv.textContent = `📜 ${evDef.emoji} ${evDef.name} (-1🪙)`;
      bEv.addEventListener('click', () => {
        if (evDef.targetType === 'instant') {
          client.send({ type: 'tavern_event', params: {} });
        } else {
          appState.tavEvModalOpen = true;
          appState.tavEvMyGuestIdx = null;
          appState.tavEvRivalSeat = null;
          appState.tavEvRivalGuestIdx = null;
          renderTavernEventModal();
        }
      });
      actionBar.appendChild(bEv);
    }
  } else if (mine && g.phase === 'place_guest' && g.drawnGuest) {
    actionBar.classList.remove('hidden');
    // Show 1-tap seating button for every open table with LIVE tip delta preview!
    g.players.forEach((p) => {
      if (p.table.length >= 4) return;
      const before = calculateTableTips(allTables[p.seatIndex], allTables).total;
      const simTables = allTables.map((t, i) => (i === p.seatIndex ? [...t, g.drawnGuest] : t));
      const after = calculateTableTips(simTables[p.seatIndex], simTables).total;
      const delta = after - before;
      const isMe = p.seatIndex === appState.mySeatIndex;

      const btn = document.createElement('button');
      btn.className = `act-btn ${isMe ? 'act-keep' : 'act-pass'}`;
      btn.style.borderLeft = `4px solid ${p.color}`;
      btn.textContent = `${isMe ? '🪑 Mi Mesa' : `😈 ${p.name}`} (${delta >= 0 ? '+' : ''}${delta}🪙)`;
      btn.addEventListener('click', () => client.send({ type: 'tavern_place', targetSeat: p.seatIndex }));
      actionBar.appendChild(btn);
    });
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Bottom Tavern Dock (All Tables Overview OR Clan Guide)
  tavernDockContent.classList.toggle('hidden', appState.tavernDockCollapsed);
  if (!appState.tavernDockCollapsed) {
    tavernDockContent.innerHTML = '';
    if (appState.tavernDockTab === 'tables') {
      g.players.forEach((p) => {
        const isMe = p.id === appState.myPlayerId;
        const card = document.createElement('div');
        card.className = 'trio-rival-ask-card';
        card.style.borderLeftColor = p.color;
        card.style.minWidth = '200px';
        const seatsHtml = [0, 1, 2, 3]
          .map((i) => {
            const guest = p.table[i];
            if (!guest) return `<span style="opacity:0.35">🪑</span>`;
            const c = TAVERN_CLANS[guest.clanId];
            const tip = p.perGuestTips[i];
            const col = tip > 0 ? '#4ade80' : tip < 0 ? '#f87171' : '#94a3b8';
            return `<span style="background:rgba(255,255,255,0.08);padding:3px 6px;border-radius:7px;font-size:11.5px;">${c.emoji} <b style="color:${col}">${tip >= 0 ? '+' : ''}${tip}</b></span>`;
          })
          .join(' ');
        card.innerHTML = `
          <div class="chip-top">
            <span>${p.name}${isMe ? ' (Tú)' : ''}</span>
            <span style="color:#fde047">🪙 ${p.coins} (${p.currentTips >= 0 ? '+' : ''}${p.currentTips})</span>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">${seatsHtml}</div>
        `;
        tavernDockContent.appendChild(card);
      });
    } else {
      for (const c of Object.values(TAVERN_CLANS)) {
        const el = document.createElement('div');
        el.className = 'mk-card';
        el.style.width = '155px';
        el.innerHTML = `
          <div class="mk-card-head" style="background:${c.bg};border-bottom:2px solid ${c.color};">
            <span>${c.emoji} ${c.name}</span><span>×${c.copies}</span>
          </div>
          <div class="mk-card-body"><div class="mk-card-desc">${c.desc}</div></div>
        `;
        tavernDockContent.appendChild(el);
      }
    }
  }

  if (appState.tavEvModalOpen) {
    renderTavernEventModal();
  }
}

function renderTavernEventModal() {
  const g = appState.game;
  if (!g || g.gameType !== 'littletavern' || !appState.tavEvModalOpen || !isMyTurn() || g.phase !== 'choose_action') {
    appState.tavEvModalOpen = false;
    tavernEventModal.classList.add('hidden');
    return;
  }
  const ev = TAVERN_EVENTS[g.activeEventId];
  const me = getMe();
  if (!ev || !me) return;

  tavernEventModal.classList.remove('hidden');
  tavEvTitle.innerHTML = `${ev.emoji} ${ev.name}`;
  tavEvDesc.textContent = ev.desc;
  tavEvBody.innerHTML = '';

  const needsOwn = ev.targetType === 'own_guest' || ev.targetType === 'swap_own_and_rival' || ev.targetType === 'own_guest_to_rival';
  const needsRivalGuest = ev.targetType === 'swap_own_and_rival' || ev.targetType === 'rival_guest_to_me';
  const needsRivalTable = ev.targetType === 'own_guest_to_rival';

  if (needsOwn) {
    const col = document.createElement('div');
    col.className = 'swap-col';
    col.innerHTML = '<h4>Elige un cliente de tu mesa:</h4>';
    me.table.forEach((guest, idx) => {
      const c = TAVERN_CLANS[guest.clanId];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swap-item ${appState.tavEvMyGuestIdx === idx ? 'selected' : ''}`;
      b.textContent = `${c.emoji} ${c.name} (Silla ${idx + 1})`;
      b.addEventListener('click', () => {
        appState.tavEvMyGuestIdx = idx;
        renderTavernEventModal();
      });
      col.appendChild(b);
    });
    tavEvBody.appendChild(col);
  }

  if (needsRivalGuest) {
    const col = document.createElement('div');
    col.className = 'swap-col';
    col.innerHTML = '<h4>Elige un cliente rival:</h4>';
    g.players.forEach((r) => {
      if (r.id === me.id) return;
      r.table.forEach((guest, idx) => {
        const c = TAVERN_CLANS[guest.clanId];
        const sel = appState.tavEvRivalSeat === r.seatIndex && appState.tavEvRivalGuestIdx === idx;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `swap-item ${sel ? 'selected' : ''}`;
        b.textContent = `${c.emoji} ${c.name} · ${r.name}`;
        b.addEventListener('click', () => {
          appState.tavEvRivalSeat = r.seatIndex;
          appState.tavEvRivalGuestIdx = idx;
          renderTavernEventModal();
        });
        col.appendChild(b);
      });
    });
    tavEvBody.appendChild(col);
  }

  if (needsRivalTable) {
    const col = document.createElement('div');
    col.className = 'swap-col';
    col.innerHTML = '<h4>Elige mesa rival con hueco:</h4>';
    g.players.forEach((r) => {
      if (r.id === me.id || r.table.length >= 4) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swap-item ${appState.tavEvRivalSeat === r.seatIndex ? 'selected' : ''}`;
      b.textContent = `🪑 Mesa de ${r.name} (${r.table.length}/4)`;
      b.addEventListener('click', () => {
        appState.tavEvRivalSeat = r.seatIndex;
        renderTavernEventModal();
      });
      col.appendChild(b);
    });
    tavEvBody.appendChild(col);
  }
}

// === SHARED WAITING ROOM ===
function renderWaitingRoom() {
  const g = appState.game;
  const isTrio = g.gameType === 'trio';
  const def = GAMES_REGISTRY[g.gameType || 'machikoro2'];
  const isHost = g.hostPlayerId === appState.myPlayerId;
  const maxSeats = def.maxPlayers || 4;
  const displaySlots = Math.max(def.defaultBotsTotal || 4, g.players.length);

  waitRoomId.textContent = g.roomId;
  waitGameName.textContent = def.name;

  // Trio Simple/Spicy toggle in Waiting Room
  waitTrioVariant.classList.toggle('hidden', !isTrio);
  if (isTrio) {
    document.getElementById('btn-wait-simple').classList.toggle('active', g.variant !== 'spicy');
    document.getElementById('btn-wait-spicy').classList.toggle('active', g.variant === 'spicy');
    document.getElementById('btn-wait-simple').disabled = !isHost;
    document.getElementById('btn-wait-spicy').disabled = !isHost;
  }

  const rows = [];
  for (let idx = 0; idx < Math.min(maxSeats, displaySlots); idx++) {
    const p = g.players[idx];
    if (p) {
      const dot = p.connected === false ? '🟡' : '🟢';
      rows.push(`<div class="seat-row" style="border-left-color:${p.color}">
        <span>${dot} ${p.name} ${p.id === g.hostPlayerId ? '👑' : ''}</span>
        <span style="color:#94a3b8;font-size:11.5px;">${p.connected === false ? 'Reconectando...' : `Asiento ${idx + 1}`}</span>
      </div>`);
    } else {
      rows.push(`<div class="seat-row" style="border-left-color:#334155;opacity:0.55;">
        <span>Asiento libre (Bot IA o amigo)</span>
        <span style="color:#64748b;font-size:11.5px;">Asiento ${idx + 1}</span>
      </div>`);
    }
  }
  waitingSeats.innerHTML = rows.join('');

  btnStartBots.style.background = def.gradient;
  btnStartBots.classList.toggle('hidden', !isHost);
  btnStartHumans.classList.toggle('hidden', !isHost || g.players.length < 2);
  waitHostNote.classList.toggle('hidden', isHost);
}

// =========================================================================
// FUJI FLUSH HUD RENDERER
// =========================================================================
function renderFujiHUD() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();
  const canPlay = mine && g.phase === 'playing';

  // Build map of current table group totals for tactical preview badges
  const tableGroups = new Map();
  for (const p of g.players) {
    if (p.playedValue === null) continue;
    if (!tableGroups.has(p.playedValue)) {
      tableGroups.set(p.playedValue, { count: p.groupCount, total: p.groupTotal });
    }
  }

  // 1. Top Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const isDangerZero = p.handCount === 0 && p.playedValue !== null;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''} ${isDangerZero ? 'danger-zero' : ''}`;
    chip.style.borderTopColor = p.color;

    const playedBadge =
      p.playedValue !== null
        ? p.groupCount > 1
          ? `🔥 ${p.playedValue} (=${p.groupTotal})`
          : `🗻 ${p.playedValue}`
        : '—';

    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span style="color:${isDangerZero ? '#f87171' : '#e2e8f0'}">${isDangerZero ? '🚨 0 cartas' : `🃏 ${p.handCount}`}</span>
        <span style="color:${p.groupCount > 1 ? '#fde047' : '#38bdf8'}">${playedBadge}</span>
      </div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (mine) {
    turnBanner.textContent = '🗻 ¡TU TURNO! Toca una carta para jugarla y barrer a los rivales';
  } else {
    turnBanner.textContent = `🗻 Turno de ${active?.name || '...'} eligiendo carta...`;
  }

  // 3. Center Status Strip (Deck count + latest action)
  fujiStatusStrip.classList.remove('hidden');
  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:#ef4444;">
      <span>🎴 Mazo: ${g.drawCount}</span>
      <span style="color:#94a3b8">|</span>
      <span style="font-weight:600;color:#e2e8f0;">${g.lastActionSummary || 'Juega del 2 al 20'}</span>
    </div>
  `;

  // 4. Bottom Hand Dock with Live Alliance & Flush Previews!
  const myHand = g.myHand || [];
  document.getElementById('badge-fuji-hand').textContent = `(${myHand.length})`;
  fujiDockHint.textContent = canPlay ? 'Toca una carta para jugarla' : 'Esperando tu turno...';

  fujiHandCards.classList.toggle('hidden', appState.fujiDockCollapsed);
  if (appState.fujiDockCollapsed) return;
  fujiHandCards.innerHTML = '';

  if (myHand.length === 0) {
    fujiHandCards.innerHTML = `<div style="padding:14px;color:#fde047;font-weight:700;font-size:13px;">🚨 ¡0 cartas en mano! Si tu carta en mesa sobrevive hasta tu próximo turno, ¡GANAS!</div>`;
    return;
  }

  for (const card of myHand) {
    const v = card.value;
    const st = getFujiCardStyle(v);
    const copies = FUJI_DECK_COUNTS[v] || 1;

    // Predict alliance total & how many rivals this play will flush!
    const existing = tableGroups.get(v);
    const resultingTotal = existing ? existing.total + v : v;
    let flushCount = 0;
    for (const [otherVal, og] of tableGroups.entries()) {
      if (otherVal !== v && og.total < resultingTotal) {
        flushCount += og.count;
      }
    }

    let tagHtml = `<div class="trio-card-spicy">${st.tier} · ×${copies}</div>`;
    if (canPlay) {
      if (myHand.length === 1) {
        tagHtml = `<div class="fuji-tag last">🏆 ¡ÚLTIMA!</div>`;
      } else if (existing) {
        tagHtml = `<div class="fuji-tag alliance">🔥 ALIANZA=${resultingTotal}</div>`;
      } else if (flushCount > 0) {
        tagHtml = `<div class="fuji-tag flush">🌊 BARRE ×${flushCount}</div>`;
      }
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `trio-hand-card ${canPlay ? 'actionable' : ''}`;
    btn.style.background = `linear-gradient(155deg, ${st.bg}, #0b1120)`;
    btn.style.borderColor = canPlay ? (existing ? '#facc15' : st.border) : 'rgba(255,255,255,0.2)';
    btn.innerHTML = `
      <div class="trio-card-num" style="color:${v >= 16 ? '#fde047' : '#fff'}">${v}</div>
      <div class="trio-card-emoji">${st.emoji}</div>
      ${tagHtml}
    `;
    if (canPlay) {
      btn.addEventListener('click', () => client.send({ type: 'fuji_play', cardUid: card.uid }));
    }
    fujiHandCards.appendChild(btn);
  }
}

// =========================================================================
// TRÍO HUD RENDERERS
// =========================================================================
function renderTrioHUD() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();
  const canAct = mine && g.phase === 'playing';

  // 1. Top Players Bar (with 1-tap ↓ Menor / ↑ Mayor ask buttons on your turn!)
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;

    const triosBadges = (p.trios || []).map((v) => `${TRIO_CARDS[v].emoji}${v}`).join(' ');
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#e9d5ff">🃏 ${p.handCount}</span>
        <span>${triosBadges || '0 Tríos'}</span>
      </div>
    `;

    if (canAct && p.unrevealedCount > 0) {
      const row = document.createElement('div');
      row.className = 'chip-ask-row';

      const bLow = document.createElement('button');
      bLow.type = 'button';
      bLow.className = 'chip-mini-btn';
      bLow.style.background = '#2563eb';
      bLow.textContent = '↓ Menor';
      bLow.addEventListener('click', (e) => {
        e.stopPropagation();
        client.send({ type: 'trio_reveal_hand', targetSeat: p.seatIndex, side: 'min' });
      });

      const bHigh = document.createElement('button');
      bHigh.type = 'button';
      bHigh.className = 'chip-mini-btn';
      bHigh.style.background = '#9333ea';
      bHigh.textContent = '↑ Mayor';
      bHigh.addEventListener('click', (e) => {
        e.stopPropagation();
        client.send({ type: 'trio_reveal_hand', targetSeat: p.seatIndex, side: 'max' });
      });

      row.append(bLow, bHigh);
      chip.appendChild(row);
    }

    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  const modeTag = g.variant === 'spicy' ? '🌶️ Picante' : '🃏 Simple';
  if (g.phase === 'resolving_mismatch') {
    turnBanner.textContent = `❌ No coinciden · ¡Memoriza las cartas antes de que se giren!`;
  } else if (g.phase === 'resolving_trio') {
    turnBanner.textContent = `🎉 ¡TRÍO CONSEGUIDO por ${active?.name}!`;
  } else if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (mine) {
    const revCount = (g.turnReveals || []).length;
    if (revCount === 0) {
      turnBanner.textContent = `${modeTag} · ¡TU TURNO! Toca una carta 3D del centro o pide Menor/Mayor`;
    } else if (revCount === 1) {
      const v = g.turnReveals[0].value;
      turnBanner.textContent = `🔍 Buscando otro ${TRIO_CARDS[v].emoji} ${v} · Revela una 2ª carta`;
    } else {
      const v = g.turnReveals[0].value;
      turnBanner.textContent = `✨ ¡PAREJA DE ${TRIO_CARDS[v].emoji} ${v}! Busca la 3ª carta para ganar el Trío`;
    }
  } else {
    turnBanner.textContent = `${modeTag} · Turno de ${active?.name || '...'} pensando jugada...`;
  }

  // 3. Current Turn Reveals Strip
  const revs = g.turnReveals || [];
  if (revs.length === 0) {
    trioRevealsStrip.classList.add('hidden');
  } else {
    trioRevealsStrip.classList.remove('hidden');
    trioRevealsStrip.innerHTML = revs
      .map((r) => {
        const def = TRIO_CARDS[r.value];
        const where =
          r.source === 'center'
            ? `Centro #${r.centerIndex + 1}`
            : `${g.players[r.targetSeat]?.name?.split(' ')[0] || 'Jug.'} ${r.side === 'min' ? '↓' : '↑'}`;
        return `<div class="trio-reveal-pill ${def.isGolden ? 'golden' : ''}">
          <span>${def.emoji} ${r.value}</span>
          <small style="color:#94a3b8;font-weight:500;">${where}</small>
        </div>`;
      })
      .join('');
  }

  // 4. Bottom Trio Dock (Sorted Hand / Quick Center Grid / Ask Rivals)
  const myHand = g.myHand || [];
  const centerLeft = (g.center || []).filter(Boolean).length;
  document.getElementById('badge-trio-hand').textContent = `(${myHand.length})`;
  document.getElementById('badge-trio-center').textContent = `(${centerLeft})`;

  trioDockContent.classList.toggle('hidden', appState.trioDockCollapsed);
  if (appState.trioDockCollapsed) return;
  trioDockContent.innerHTML = '';

  if (appState.trioDockTab === 'hand') {
    if (myHand.length === 0) {
      trioDockContent.innerHTML = `<div style="padding:14px;color:#cbd5e1;font-size:13px;">¡Sin cartas en mano! Sigue jugando usando el centro de la mesa y las manos rivales.</div>`;
      return;
    }

    const unrevealedIndices = myHand
      .map((c, i) => (!c.revealed ? i : -1))
      .filter((i) => i >= 0);
    const minIdx = unrevealedIndices[0];
    const maxIdx = unrevealedIndices[unrevealedIndices.length - 1];

    myHand.forEach((card, idx) => {
      const def = TRIO_CARDS[card.value];
      const isMin = idx === minIdx;
      const isMax = idx === maxIdx;
      const actionable = canAct && !card.revealed && (isMin || isMax);
      const linked = getLinkedTrioNumbers(card.value);

      const el = document.createElement('button');
      el.type = 'button';
      el.className = `trio-hand-card ${actionable ? 'actionable' : ''} ${card.revealed ? 'revealed-card' : ''}`;
      el.style.background = `linear-gradient(155deg, ${def.bg}, #0b1120)`;
      el.style.borderColor = actionable ? '#facc15' : def.color;

      const edgeLabel = isMin && isMax ? '↓/↑ Tocar' : isMin ? '↓ Menor' : isMax ? '↑ Mayor' : '';
      const bottomBadge = actionable
        ? `<div class="trio-card-edge-tag">${edgeLabel}</div>`
        : `<div class="trio-card-spicy">${def.isGolden ? '👑 GANA' : `🌶️ ${linked.join('·')}`}</div>`;

      el.innerHTML = `
        <div class="trio-card-num" style="color:${def.isGolden ? '#fde047' : '#fff'}">${card.value}</div>
        <div class="trio-card-emoji">${def.emoji}</div>
        ${bottomBadge}
      `;

      if (actionable) {
        el.addEventListener('click', () => {
          const side = isMin ? 'min' : 'max';
          client.send({ type: 'trio_reveal_hand', targetSeat: appState.mySeatIndex, side });
        });
      }
      trioDockContent.appendChild(el);
    });
  } else if (appState.trioDockTab === 'center') {
    (g.center || []).forEach((slot, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      if (!slot) {
        btn.className = 'trio-center-btn taken';
        btn.innerHTML = `<span>#${idx + 1}</span><small>Vacío</small>`;
        btn.disabled = true;
      } else if (slot.revealed) {
        const def = TRIO_CARDS[slot.value];
        btn.className = 'trio-center-btn';
        btn.style.background = `linear-gradient(155deg, ${def.bg}, #0b1120)`;
        btn.style.borderColor = def.color;
        btn.innerHTML = `<span style="font-size:22px">${slot.value}</span><span style="font-size:22px">${def.emoji}</span>`;
        btn.disabled = true;
      } else {
        btn.className = 'trio-center-btn';
        btn.disabled = !canAct;
        btn.style.opacity = canAct ? '1' : '0.55';
        btn.innerHTML = `<span style="font-size:22px">🎴</span><small>Mesa #${idx + 1}</small>`;
        if (canAct) {
          btn.addEventListener('click', () => client.send({ type: 'trio_reveal_center', centerIndex: idx }));
        }
      }
      trioDockContent.appendChild(btn);
    });
  } else {
    // Rivals big thumb-friendly buttons
    g.players.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'trio-rival-ask-card';
      card.style.borderLeftColor = p.color;
      const isMe = p.id === appState.myPlayerId;
      card.innerHTML = `
        <div class="chip-top">
          <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
          <span style="color:#e9d5ff">🃏 ${p.unrevealedCount}</span>
        </div>
        <div class="trio-ask-btns">
          <button type="button" class="ask-btn low" ${!canAct || p.unrevealedCount === 0 ? 'disabled' : ''}>↓ Pedir Menor</button>
          <button type="button" class="ask-btn high" ${!canAct || p.unrevealedCount === 0 ? 'disabled' : ''}>↑ Pedir Mayor</button>
        </div>
      `;
      card.querySelector('.low').addEventListener('click', () => {
        client.send({ type: 'trio_reveal_hand', targetSeat: p.seatIndex, side: 'min' });
      });
      card.querySelector('.high').addEventListener('click', () => {
        client.send({ type: 'trio_reveal_hand', targetSeat: p.seatIndex, side: 'max' });
      });
      trioDockContent.appendChild(card);
    });
  }
}

// =========================================================================
// MACHI KORO 2 HUD RENDERERS (Preserved & Polished)
// =========================================================================
function renderMachiKoroHUD() {
  const g = appState.game;

  // Players bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const active = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `player-chip ${active ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    chip.innerHTML = `
      <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span></div>
      <div class="chip-stats">
        <span>🪙 ${p.coins}</span>
        <span style="color:#e2e8f0">🏛️ ${p.landmarks.length}/3</span>
      </div>
    `;
    chip.addEventListener('click', () => cameraCtrl?.focusSeat(p.seatIndex));
    playersBar.appendChild(chip);
  });

  // Turn banner
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();
  if (g.phase === 'setup_buy') {
    turnBanner.textContent = mine
      ? `🏗️ Ronda Inicial ${g.setupRound}/${g.setupTotalRounds} · ¡Compra un establecimiento inicial!`
      : `🏗️ Ronda Inicial ${g.setupRound}/${g.setupTotalRounds} · Elige ${active?.name}...`;
  } else if (g.phase === 'roll') {
    turnBanner.textContent = mine ? '🎲 ¡TU TURNO! Elige tirar 1 o 2 dados' : `🎲 Turno de ${active?.name} · Tirando dados...`;
  } else if (g.phase === 'reroll_decision') {
    turnBanner.textContent = mine
      ? `📡 Torre de Radio · Sacaste ${g.lastRoll?.sum}: ¿mantener o relanzar?`
      : `📡 ${active?.name} decide con la Torre de Radio...`;
  } else if (g.phase === 'swap_decision') {
    turnBanner.textContent = mine ? '💼 Centro de Negocios · Elige el intercambio' : `💼 ${active?.name} intercambia cartas...`;
  } else if (g.phase === 'buy') {
    const r = g.lastRoll ? `🎲 ${g.lastRoll.dice.join('+')} = ${g.lastRoll.sum} · ` : '';
    turnBanner.textContent = mine ? `${r}¡Compra 1 carta o pasa turno!` : `${r}${active?.name} está construyendo...`;
  } else if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  }

  // Global Landmarks Strip
  const builtGlobals = [];
  for (const p of g.players) {
    for (const lmId of p.landmarks) {
      const lm = LANDMARKS[lmId];
      if (lm && lm.scope === 'global') builtGlobals.push(lm);
    }
  }
  if (builtGlobals.length === 0) {
    globalLandmarksStrip.classList.add('hidden');
  } else {
    globalLandmarksStrip.classList.remove('hidden');
    globalLandmarksStrip.innerHTML = builtGlobals
      .map((lm) => `<span class="global-lm-pill" title="${lm.desc}">${lm.emoji} ${lm.name}</span>`)
      .join('');
  }

  // Action Bar
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.dockCollapsed);
  if (!mine || g.phase === 'finished' || g.phase === 'swap_decision') {
    actionBar.classList.add('hidden');
  } else {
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
      const bK = document.createElement('button');
      bK.className = 'act-btn act-keep';
      bK.textContent = `✅ Mantener (${g.lastRoll?.sum})`;
      bK.addEventListener('click', () => client.send({ type: 'keep_roll' }));
      const b1 = document.createElement('button');
      b1.className = 'act-btn act-roll-1';
      b1.textContent = '🔄 Relanzar 1 Dado';
      b1.addEventListener('click', () => client.send({ type: 'roll', diceCount: 1 }));
      const b2 = document.createElement('button');
      b2.className = 'act-btn act-roll-2';
      b2.textContent = '🔄 Relanzar 2 Dados';
      b2.addEventListener('click', () => client.send({ type: 'roll', diceCount: 2 }));
      actionBar.append(bK, b1, b2);
    } else if (g.phase === 'buy' || g.phase === 'setup_buy') {
      const hasAirport = g.phase === 'buy' && g.players.some((p) => p.landmarks.includes('airport'));
      const bPass = document.createElement('button');
      bPass.className = 'act-btn act-pass';
      bPass.textContent = hasAirport ? '✈️ Pasar (+5🪙 Aeropuerto)' : '⏭️ Pasar / Ahorrar';
      bPass.addEventListener('click', () => client.send({ type: 'pass' }));
      actionBar.appendChild(bPass);
    }
  }

  renderMachiKoroMarket();
  renderSwapModal();
}

function renderMachiKoroMarket() {
  const g = appState.game;
  const me = getMe();
  const canBuyNow = isMyTurn() && (g.phase === 'buy' || g.phase === 'setup_buy');

  document.getElementById('badge-low').textContent = `(${g.deckCounts.low})`;
  document.getElementById('badge-high').textContent = `(${g.deckCounts.high})`;
  document.getElementById('badge-lm').textContent = `(${g.deckCounts.landmarks})`;

  marketCards.classList.toggle('hidden', appState.dockCollapsed);
  if (appState.dockCollapsed) return;
  marketCards.innerHTML = '';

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
        <div class="mk-card-body"><div class="mk-card-title">${lm.emoji} ${lm.name}</div><div class="mk-card-desc">${lm.desc}</div></div>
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
      if (allowed) btn.addEventListener('click', () => client.send({ type: 'buy', rowKey: 'landmarks', cardId: slot.cardId }));
      marketCards.appendChild(btn);
    }
    return;
  }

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
        <span>🎲 ${formatRolls(c.rolls)}</span><span>${ICONS[c.icon].emoji} ×${slot.count}</span>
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
    if (allowed) btn.addEventListener('click', () => client.send({ type: 'buy', rowKey, cardId: slot.cardId }));
    marketCards.appendChild(btn);
  }
}

function renderSwapModal() {
  const g = appState.game;
  if (g.gameType !== 'machikoro2' || g.phase !== 'swap_decision' || !isMyTurn()) {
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

function spawnVictoryConfetti() {
  const colors = ['#facc15', '#38bdf8', '#ec4899', '#10b981', '#a855f7', '#fb923c'];
  for (let i = 0; i < 42; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    el.style.left = `${Math.random() * 100}%`;
    el.style.background = colors[i % colors.length];
    el.style.animationDelay = `${(Math.random() * 0.9).toFixed(2)}s`;
    el.style.animationDuration = `${(2.1 + Math.random() * 1.4).toFixed(2)}s`;
    el.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
    worldOverlay.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }
}

// === SHARED VICTORY & LOG/CHAT ===
function renderVictoryModal() {
  const g = appState.game;
  if (g.phase !== 'finished') {
    victoryModal.classList.add('hidden');
    appState.victoryConfettiFired = false;
    return;
  }
  if (!appState.victoryConfettiFired) {
    appState.victoryConfettiFired = true;
    spawnVictoryConfetti();
  }
  victoryModal.classList.remove('hidden');
  const isTrio = g.gameType === 'trio';
  const isFuji = g.gameType === 'fujiflush';
  const isTavern = g.gameType === 'littletavern';
  const isPets = g.gameType === 'powerhungrypets';
  const isCamel = g.gameType === 'camelup';

  if ((isFuji || isCamel) && Array.isArray(g.winnerSeats) && g.winnerSeats.length > 1) {
    const names = g.winnerSeats.map((s) => g.players[s]?.name).filter(Boolean).join(' & ');
    victoryTitle.textContent = `🤝 ¡${names} Ganan!`;
  } else {
    const winner = g.players[g.winnerSeat];
    victoryTitle.textContent = winner ? `🏆 ¡${winner.name} Gana!` : '¡Fin de la Partida!';
  }
  victoryReason.textContent = g.winReason;

  const sorted = [...g.players].sort((a, b) =>
    isTrio
      ? b.trios.length - a.trios.length
      : isFuji
        ? a.handCount - b.handCount
        : isTavern || isCamel
          ? b.coins - a.coins
          : isPets
            ? b.tokens - a.tokens
            : b.landmarks.length - a.landmarks.length || b.coins - a.coins
  );
  victoryStandings.innerHTML = sorted
    .map((p, i) => {
      const right = isTrio
        ? `🃏 ${p.trios.length} Tríos (${p.trios.join(', ') || '-'})`
        : isFuji
          ? p.handCount === 0
            ? '🏆 ¡Sin cartas!'
            : `🃏 ${p.handCount} cartas`
          : isTavern
            ? `🍺 🪙 ${p.coins} monedas`
            : isCamel
              ? `🐪 🪙 ${p.coins} monedas`
              : isPets
                ? `👑 ${p.tokens}/${g.tokensToWin} Fichas`
                : `🏛️ ${p.landmarks.length}/3 · 🪙 ${p.coins}`;
      return `<div class="seat-row" style="border-left-color:${p.color}">
        <span>#${i + 1} ${p.name}</span>
        <span>${right}</span>
      </div>`;
    })
    .join('');
}

function renderLogAndChat() {
  const g = appState.game;
  if (!g) return;
  logList.innerHTML = (g.log || [])
    .map((item) => `<div class="log-item" style="border-left-color:${item.color}">${item.text}</div>`)
    .join('');
  chatList.innerHTML = (g.chat || [])
    .map((m) => `<div class="log-item" style="border-left-color:${m.color}"><strong style="color:${m.color}">${m.sender}:</strong> ${m.text}</div>`)
    .join('');
  chatList.scrollTop = chatList.scrollHeight;
}

// === INIT PORTAL, LOBBY & CONTROLS ===
function initUI() {
  inputName.value = safeGet('tag_name', safeGet('mk2_name', 'Ander'));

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

  // Home & Back buttons
  document.getElementById('btn-back-home').addEventListener('click', () => openHomePortal(false));
  document.getElementById('btn-wait-leave').addEventListener('click', () => openHomePortal(true));
  document.getElementById('btn-hud-home').addEventListener('click', () => openHomePortal(true));
  document.getElementById('btn-victory-home').addEventListener('click', () => openHomePortal(true));

  // Trio variant selector (Lobby)
  const btnVarSimple = document.getElementById('btn-var-simple');
  const btnVarSpicy = document.getElementById('btn-var-spicy');
  btnVarSimple.addEventListener('click', () => {
    appState.trioVariant = 'simple';
    btnVarSimple.classList.add('active');
    btnVarSpicy.classList.remove('active');
  });
  btnVarSpicy.addEventListener('click', () => {
    appState.trioVariant = 'spicy';
    btnVarSpicy.classList.add('active');
    btnVarSimple.classList.remove('active');
  });

  // Trio variant selector (Waiting Room)
  document.getElementById('btn-wait-simple').addEventListener('click', () => {
    client.send({ type: 'trio_set_variant', variant: 'simple' });
  });
  document.getElementById('btn-wait-spicy').addEventListener('click', () => {
    client.send({ type: 'trio_set_variant', variant: 'spicy' });
  });

  const joinWithMode = (mode) => {
    lobbyError.classList.add('hidden');
    const name = inputName.value.trim() || 'Jugador';
    safeSet('tag_name', name);
    const sentImmediately = client.send({
      type: 'join',
      gameType: appState.selectedGame,
      mode,
      roomCode: inputRoomCode.value.trim().toUpperCase(),
      name,
      color: appState.selectedColor,
      sessionToken: appState.sessionToken,
      variant: appState.trioVariant
    });
    if (!sentImmediately) {
      lobbyError.textContent = '⏳ Conectando con el servidor... entrarás en cuanto responda.';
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
      lobbyError.textContent = 'Escribe el código de la sala privada.';
      lobbyError.classList.remove('hidden');
      return;
    }
    joinWithMode('private');
  });

  const shareInvite = async () => {
    if (!appState.roomId) return;
    const gameName = GAMES_REGISTRY[appState.selectedGame]?.name || 'Tabletop Ander Games';
    const url = `${window.location.origin}/?room=${encodeURIComponent(appState.roomId)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Tabletop Ander Games — ${gameName} (${appState.roomId})`,
          text: `¡Únete a mi partida de ${gameName}! Código: ${appState.roomId}`,
          url
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(`🔗 Enlace copiado (${appState.roomId}) — ¡compártelo con tus amigos!`);
    } catch {
      showToast(`Código de sala: ${appState.roomId}`);
    }
  };

  document.getElementById('btn-copy-invite').addEventListener('click', shareInvite);
  document.getElementById('btn-room-badge').addEventListener('click', shareInvite);

  const getDefaultSeats = () => GAMES_REGISTRY[appState.selectedGame]?.defaultBotsTotal || 4;
  btnStartBots.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: true, totalSeats: getDefaultSeats() }));
  btnStartHumans.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: false }));
  document.getElementById('btn-rematch').addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: true, totalSeats: getDefaultSeats() }));

  // Machi Koro 2 Dock tabs
  document.querySelectorAll('.dock-tab[data-row]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.activeMarketRow = tab.dataset.row;
      appState.dockCollapsed = false;
      document.getElementById('btn-collapse-dock').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-row]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderMachiKoroMarket();
    });
  });

  document.getElementById('btn-collapse-dock').addEventListener('click', (e) => {
    appState.dockCollapsed = !appState.dockCollapsed;
    e.currentTarget.textContent = appState.dockCollapsed ? '▴' : '▾';
    renderMachiKoroHUD();
  });

  // Trio Dock tabs
  document.querySelectorAll('.dock-tab[data-trio-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.trioDockTab = tab.dataset.trioTab;
      appState.trioDockCollapsed = false;
      document.getElementById('btn-collapse-trio').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-trio-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderTrioHUD();
    });
  });

  document.getElementById('btn-collapse-trio').addEventListener('click', (e) => {
    appState.trioDockCollapsed = !appState.trioDockCollapsed;
    e.currentTarget.textContent = appState.trioDockCollapsed ? '▴' : '▾';
    renderTrioHUD();
  });

  // Fuji Flush Dock collapse toggle
  document.getElementById('btn-collapse-fuji').addEventListener('click', (e) => {
    appState.fujiDockCollapsed = !appState.fujiDockCollapsed;
    e.currentTarget.textContent = appState.fujiDockCollapsed ? '▴' : '▾';
    renderFujiHUD();
  });

  // Little Tavern Dock tabs & collapse toggle
  document.querySelectorAll('.dock-tab[data-tavern-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.tavernDockTab = tab.dataset.tavernTab;
      appState.tavernDockCollapsed = false;
      document.getElementById('btn-collapse-tavern').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-tavern-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderTavernHUD();
    });
  });

  document.getElementById('btn-collapse-tavern').addEventListener('click', (e) => {
    appState.tavernDockCollapsed = !appState.tavernDockCollapsed;
    e.currentTarget.textContent = appState.tavernDockCollapsed ? '▴' : '▾';
    renderTavernHUD();
  });

  // Little Tavern Event Scroll modal confirm / cancel
  document.getElementById('btn-confirm-tav-ev').addEventListener('click', () => {
    client.send({
      type: 'tavern_event',
      params: {
        myGuestIdx: appState.tavEvMyGuestIdx,
        rivalSeat: appState.tavEvRivalSeat,
        rivalGuestIdx: appState.tavEvRivalGuestIdx
      }
    });
    appState.tavEvModalOpen = false;
    tavernEventModal.classList.add('hidden');
  });
  document.getElementById('btn-cancel-tav-ev').addEventListener('click', () => {
    appState.tavEvModalOpen = false;
    tavernEventModal.classList.add('hidden');
  });

  // Power Hungry Pets Dock tabs & collapse toggle
  document.querySelectorAll('.dock-tab[data-pets-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.petsDockTab = tab.dataset.petsTab;
      appState.petsDockCollapsed = false;
      document.getElementById('btn-collapse-pets').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-pets-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderPetsHUD();
    });
  });

  document.getElementById('btn-collapse-pets').addEventListener('click', (e) => {
    appState.petsDockCollapsed = !appState.petsDockCollapsed;
    e.currentTarget.textContent = appState.petsDockCollapsed ? '▴' : '▾';
    renderPetsHUD();
  });

  // Power Hungry Pets Target & Guess modal confirm / cancel
  document.getElementById('btn-confirm-pets-play').addEventListener('click', () => {
    const card = appState.petsPendingCard;
    if (!card) return;
    const def = PETS_CARDS[card.value];

    if (card.value !== 10) {
      if (appState.petsTargetSeat === null) {
        showToast('Selecciona un jugador objetivo.', 'error');
        return;
      }
      if (def.target === 'rival_and_guess' && appState.petsGuessValue === null) {
        showToast('Selecciona qué carta crees que tiene (0 o 2–10).', 'error');
        return;
      }
    }

    client.send({
      type: 'pets_play',
      cardUid: card.uid,
      targetSeat: appState.petsTargetSeat,
      guessValue: appState.petsGuessValue
    });
    appState.petsPendingCard = null;
    appState.petsTargetSeat = null;
    appState.petsGuessValue = null;
    petsTargetModal.classList.add('hidden');
  });

  document.getElementById('btn-cancel-pets-play').addEventListener('click', () => {
    appState.petsPendingCard = null;
    appState.petsTargetSeat = null;
    appState.petsGuessValue = null;
    petsTargetModal.classList.add('hidden');
  });

  // Camel Up Dock tabs & collapse toggle
  document.querySelectorAll('.dock-tab[data-camel-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.camelDockTab = tab.dataset.camelTab;
      appState.camelDockCollapsed = false;
      document.getElementById('btn-collapse-camel').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-camel-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderCamelHUD();
    });
  });

  document.getElementById('btn-collapse-camel').addEventListener('click', (e) => {
    appState.camelDockCollapsed = !appState.camelDockCollapsed;
    e.currentTarget.textContent = appState.camelDockCollapsed ? '▴' : '▾';
    renderCamelHUD();
  });

  // Camera buttons
  document.getElementById('btn-cam-table').addEventListener('click', () => {
    if (
      (appState.selectedGame === 'trio' ||
        appState.selectedGame === 'fujiflush' ||
        appState.selectedGame === 'littletavern' ||
        appState.selectedGame === 'powerhungrypets' ||
        appState.selectedGame === 'camelup') &&
      cameraCtrl
    ) {
      cameraCtrl.desiredTarget.set(0, 0, 0);
      cameraCtrl.desiredDistance =
        appState.selectedGame === 'camelup'
          ? 48
          : appState.selectedGame === 'fujiflush'
            ? 46
            : appState.selectedGame === 'powerhungrypets'
              ? 42
              : 43;
      cameraCtrl.desiredPhi = 0.72;
    } else {
      cameraCtrl?.focusTable(Math.max(0, appState.mySeatIndex));
    }
  });
  document.getElementById('btn-cam-my-town').addEventListener('click', () => {
    if (
      (appState.selectedGame === 'trio' ||
        appState.selectedGame === 'fujiflush' ||
        appState.selectedGame === 'littletavern' ||
        appState.selectedGame === 'powerhungrypets' ||
        appState.selectedGame === 'camelup') &&
      cameraCtrl
    ) {
      cameraCtrl.desiredTarget.set(0, 0, 10);
      cameraCtrl.desiredDistance = 26;
      cameraCtrl.desiredPhi = 0.88;
    } else {
      cameraCtrl?.focusSeat(Math.max(0, appState.mySeatIndex));
    }
  });
  document.getElementById('btn-cam-dice').addEventListener('click', () => cameraCtrl?.focusDice());
  document.getElementById('btn-cam-rotate').addEventListener('click', () => cameraCtrl?.rotateStep(45));

  document.getElementById('btn-toggle-quality').addEventListener('click', () => {
    if (!mkScene) return;
    const next = mkScene.qualityMode === 'high' ? 'perf' : 'high';
    mkScene.setQuality(next);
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

  // Machi Koro 2 Swap modal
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
  document.getElementById('btn-skip-swap').addEventListener('click', () => client.send({ type: 'swap', skip: true }));

  // Check if opened via direct invite link (?room=CAM-XXXX, PET-XXXX, TAV-XXXX, FUJ-XXXX, TRI-XXXX or MK2-XXXX)
  renderHomeGrid();
  const params = new URLSearchParams(window.location.search);
  const invited = params.get('room');
  if (invited) {
    const cleanCode = invited.trim().toUpperCase();
    const inferred = inferGameTypeFromRoomCode(cleanCode) || 'machikoro2';
    selectGameForLobby(inferred);
    inputRoomCode.value = cleanCode;
    inviteBannerCode.textContent = cleanCode;
    inviteBanner.classList.remove('hidden');
  }
}

// === 60FPS RENDER LOOP (Switches cleanly across all 6 Tabletop Ander Games 3D scenes!) ===
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const idleOrbit = appState.screen === 'home' || appState.screen === 'lobby' || appState.screen === 'waiting';
  cameraCtrl?.update(dt, idleOrbit);

  const activeType =
    appState.game?.gameType ||
    (appState.screen === 'lobby' ? appState.selectedGame : appState.previewGame || 'camelup');

  if (activeType === 'trio' && trioScene) {
    trioScene.render(dt);
  } else if (activeType === 'fujiflush' && fujiScene) {
    fujiScene.render(dt);
  } else if (activeType === 'littletavern' && tavernScene) {
    tavernScene.render(dt);
  } else if (activeType === 'powerhungrypets' && petsScene) {
    petsScene.render(dt);
  } else if (activeType === 'camelup' && camelScene) {
    camelScene.render(dt);
  } else {
    mkScene?.render(dt);
  }
}

initUI();
requestAnimationFrame(loop);
