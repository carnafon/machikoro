import './styles/main.css';
import { GAMES_REGISTRY, getSortedGamesList, inferGameTypeFromRoomCode } from '@shared/gamesRegistry.js';
import {
  CARD_COLORS,
  ESTABLISHMENTS,
  LANDMARKS,
  ICONS,
  getCardArtUrl,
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
import { PETS_CARDS, getPetsCardArtUrl } from '@shared/petsCards.js';
import { getGameArtUrl, getOcaSquareArtInfo } from '@shared/gameArtRegistry.js';
import { OCA_GEESE, OCA_SPECIALS } from '@shared/classicGamesData.js';
import { RACING_CAMELS, ALL_CAMELS_BY_ID } from '@shared/camelCards.js';
import { DOW_LOCATIONS, DOW_LOCATION_LIST, DOW_ITEM_TYPES } from '@shared/dowCards.js';
import { CATAN_RESOURCES, CATAN_RESOURCE_IDS, CATAN_COSTS, CATAN_DEV_CARDS } from '@shared/catanBoard.js';
import { IBERIA_TRAIN_COLORS, IBERIA_NORMAL_COLORS, IBERIA_CITIES, IBERIA_ROUTES, ROUTE_POINTS } from '@shared/iberiaMap.js';
import { TOKYO_FACE_INFO, TOKYO_TARGET_VP } from '@shared/tokyoCards.js';
import { TabletopScene } from './graphics/TabletopScene.js';
import { EXTRA_GAME_TYPES, ensureScene } from './graphics/sceneLoader.js';
import { renderInviteQR } from './utils/qrHelper.js';
import {
  PROFILE_AVATARS,
  ACHIEVEMENTS,
  loadProfile,
  setProfileAvatar,
  recordMatchOutcome,
  exportProfileCode,
  importProfileCode,
  resetProfile,
  didLocalPlayerWin
} from './profile/PlayerProfile.js';
import { HITSTER_PACKS } from '@shared/hitsterSongs.js';
import { hitsterAudio } from './audio/HitsterAudio.js';
import { sfx } from './audio/TabletopSFX.js';
import { CameraController } from './controls/CameraController.js';
import { GameClient } from './network/GameClient.js';

// === LAZY-LOADED MODULES (Code-Splitting for fast initial mobile load) ===
let cachedGameRules = null;
let gameRulesPromise = null;
function loadGameRules() {
  if (cachedGameRules) return Promise.resolve(cachedGameRules);
  if (!gameRulesPromise) {
    gameRulesPromise = import('@shared/gameRules.js').then((m) => {
      cachedGameRules = m.GAME_RULES;
      return cachedGameRules;
    });
  }
  return gameRulesPromise;
}

let extraUIMod = null;
let extraUIPromise = null;
function ensureExtraUI(onReady) {
  if (extraUIMod) return extraUIMod;
  if (!extraUIPromise) {
    extraUIPromise = import('./newGamesUI.js').then((m) => {
      extraUIMod = m;
      return m;
    });
  }
  if (typeof onReady === 'function') {
    extraUIPromise.then((m) => onReady(m)).catch((err) => console.error('Extra UI chunk load error:', err));
  }
  return null;
}

const HITSTER_INIT_TEAMS = [
  { id: 'team-0', name: 'Equipo Neón', icon: '🟣', color: '#ec4899' },
  { id: 'team-1', name: 'Equipo Turbo', icon: '🔵', color: '#38bdf8' },
  { id: 'team-2', name: 'Equipo Verde', icon: '🟢', color: '#22c55e' },
  { id: 'team-3', name: 'Equipo Oro', icon: '🟡', color: '#eab308' },
  { id: 'team-4', name: 'Equipo Morado', icon: '🟣', color: '#a855f7' }
];
function createDefaultHitsterConfig(firstPlayerName = 'Jugador 1') {
  return {
    playMode: 'online',
    targetPlayers: 4,
    teamMode: false,
    teamCount: 2,
    teams: HITSTER_INIT_TEAMS.map((t) => ({ ...t })),
    localPlayers: Array.from({ length: 10 }, (_, i) => ({
      name: i === 0 ? firstPlayerName : `Jugador ${i + 1}`,
      teamId: HITSTER_INIT_TEAMS[i % 2].id
    }))
  };
}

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
  selectedGame: 'machikoro2',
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

  // Dead of Winter UI state
  dowDockTab: 'actions', // 'actions' | 'hand' | 'map' | 'secret'
  dowDockCollapsed: false,
  dowSelectedSurvivorId: null,
  dowSelectedDieIdx: 0,

  // Catan UI state
  catanDockTab: 'build', // 'build' | 'trade' | 'dev'
  catanDockCollapsed: false,
  catanBuildMode: null, // 'road' | 'settlement' | 'city' | null
  catanTradeGive: 'wood',
  catanTradeGet: 'brick',

  // Ticket to Ride: Iberia UI state
  iberiaDockTab: 'station', // 'station' | 'routes' | 'tickets'
  iberiaDockCollapsed: false,
  iberiaKeptTickets: new Set(),

  // King of Tokyo UI state
  kotDockTab: 'dice', // 'dice' | 'market' | 'monsters'
  kotDockCollapsed: false,

  // Munchkin, Bang!, Codenames & Hitster pre-game room configuration
  munchkinExpansions: ['exp2_hacha', 'exp4_monturas'],
  bangMode: 'cards', // 'cards' | 'dice'
  codenamesMode: 'words', // 'words' | 'pictures'
  hitsterPacks: HITSTER_PACKS.map((p) => p.id),
  hitsterConfig: createDefaultHitsterConfig(safeGet('tag_name', '') || 'Jugador 1'),

  // Universal Room Config, Spectator, Camera & UX Feedback State
  targetSeatsByGame: {},
  aiDifficulty: safeGet('tag_ai_diff', 'normal'), // 'easy' | 'normal' | 'hard'
  turnTimerSec: Number(safeGet('tag_turn_timer', '0')) || 0, // 0 | 30 | 60
  isSpectator: false,
  topDownActive: false,
  savedCameraPhi: null,
  wasMyTurn: false,
  baseDocTitle: document.title || 'Tabletop Ander Games — Juegos de Mesa 3D Multijugador',
  titleBlinkTimer: null,
  lastTimerWarnDeadline: null,

  // Visual showcase & Home portal filter state
  previewGame: 'machikoro2',
  qrOpen: false,
  deferredInstallPrompt: null,
  profileTab: 'achievements',
  lastProfileRecordedSig: '',
  profileResetArmedAt: 0,
  victoryConfettiFired: false,
  homeQuery: '',
  homeCategory: 'all',
  homeSort: 'az',
  favoriteGames: (() => {
    try {
      const parsed = JSON.parse(safeGet('tag_favorite_games', '[]'));
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  })()
};

// === DOM REFS ===
const canvas = document.getElementById('game-canvas');
const worldOverlay = document.getElementById('world-overlay');

const homeOverlay = document.getElementById('home-overlay');
const homeOnlinePill = document.getElementById('home-online-pill');
const homeSearchInput = document.getElementById('home-search-input');
const homeSearchClear = document.getElementById('home-search-clear');
const homeSortSelect = document.getElementById('home-sort-select');
const btnHomeRandom = document.getElementById('btn-home-random');
const btnOpenProfile = document.getElementById('btn-open-profile');
const btnInstallPwa = document.getElementById('btn-install-pwa');
const profileModal = document.getElementById('profile-modal');
const profileModalTitle = document.getElementById('profile-modal-title');
const profileAvatarRow = document.getElementById('profile-avatar-row');
const profileKpiGrid = document.getElementById('profile-kpi-grid');
const profileAchCount = document.getElementById('profile-ach-count');
const profileModalBody = document.getElementById('profile-modal-body');
const homeFilterPills = document.getElementById('home-filter-pills');
const homeResultsCount = document.getElementById('home-results-count');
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
const munchkinExpRow = document.getElementById('munchkin-expansions-row');
const munchkinExpPicker = document.getElementById('munchkin-expansions-picker');
const bangModeRow = document.getElementById('bang-mode-row');
const codenamesModeRow = document.getElementById('codenames-mode-row');
const hitsterConfigRow = document.getElementById('hitster-config-row');
const hitsterSetupPanel = document.getElementById('hitster-setup-panel');
const hitsterPacksRow = document.getElementById('hitster-packs-row');
const hitsterPacksPicker = document.getElementById('hitster-packs-picker');
const roomSeatsRow = document.getElementById('room-seats-row');
const roomSeatsRange = document.getElementById('room-seats-range');
const roomSeatsPicker = document.getElementById('room-seats-picker');
const roomOptionsRow = document.getElementById('room-options-row');
const roomAiPicker = document.getElementById('room-ai-picker');
const roomTimerPicker = document.getElementById('room-timer-picker');
const btnSpectatePrivate = document.getElementById('btn-spectate-private');
const btnHitsterLocalStart = document.getElementById('btn-hitster-local-start');
const hitsterLocalSummary = document.getElementById('hitster-local-summary');
const inputName = document.getElementById('input-name');
const inputRoomCode = document.getElementById('input-room-code');
const colorPicker = document.getElementById('color-picker');

const waitingOverlay = document.getElementById('waiting-overlay');
const waitRoomId = document.getElementById('wait-room-id');
const waitGameName = document.getElementById('wait-game-name');
const waitTrioVariant = document.getElementById('wait-trio-variant');
const waitMunchkinExp = document.getElementById('wait-munchkin-expansions');
const waitMunchkinPicker = document.getElementById('wait-munchkin-picker');
const waitBangMode = document.getElementById('wait-bang-mode');
const waitCodenamesMode = document.getElementById('wait-codenames-mode');
const waitHitsterConfig = document.getElementById('wait-hitster-config');
const waitHitsterSetup = document.getElementById('wait-hitster-setup');
const waitHitsterPacks = document.getElementById('wait-hitster-packs');
const waitHitsterPicker = document.getElementById('wait-hitster-picker');
const waitRoomConfig = document.getElementById('wait-room-config');
const waitSeatsRow = document.getElementById('wait-seats-row');
const waitSeatsRange = document.getElementById('wait-seats-range');
const waitSeatsPicker = document.getElementById('wait-seats-picker');
const waitAiPicker = document.getElementById('wait-ai-picker');
const waitTimerPicker = document.getElementById('wait-timer-picker');
const waitSessionNight = document.getElementById('wait-session-night');
const btnToggleQr = document.getElementById('btn-toggle-qr');
const waitQrBox = document.getElementById('wait-qr-box');
const waitQrSvg = document.getElementById('wait-qr-svg');
const waitQrCode = document.getElementById('wait-qr-code');
const btnWaitSwitchGame = document.getElementById('btn-wait-switch-game');
const waitingSeats = document.getElementById('waiting-seats');
const btnStartBots = document.getElementById('btn-start-bots');
const btnStartHumans = document.getElementById('btn-start-humans');
const waitHostNote = document.getElementById('wait-host-note');

const hud = document.getElementById('hud');
const playersBar = document.getElementById('players-bar');
const hudRoomId = document.getElementById('hud-room-id');
const btnToggleSfx = document.getElementById('btn-toggle-sfx');
const btnToggleFullscreen = document.getElementById('btn-toggle-fullscreen');
const btnReactions = document.getElementById('btn-reactions');
const reactionTray = document.getElementById('reaction-tray');
const reactionStage = document.getElementById('reaction-stage');
const btnCamTopdown = document.getElementById('btn-cam-topdown');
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
const petsModalBadge = document.getElementById('pets-modal-badge');
const petsModalTitle = document.getElementById('pets-modal-title');
const petsModalDesc = document.getElementById('pets-modal-desc');
const petsModalBody = document.getElementById('pets-modal-body');
const petsModalActions = petsTargetModal?.querySelector('.lobby-actions');
const camelDock = document.getElementById('camel-dock');
const camelDockContent = document.getElementById('camel-dock-content');
const dowDock = document.getElementById('dow-dock');
const dowDockContent = document.getElementById('dow-dock-content');
const dowCrossroadModal = document.getElementById('dow-crossroad-modal');
const dowCrTitle = document.getElementById('dow-cr-title');
const dowCrStory = document.getElementById('dow-cr-story');
const btnDowCrA = document.getElementById('btn-dow-cr-a');
const btnDowCrB = document.getElementById('btn-dow-cr-b');
const catanDock = document.getElementById('catan-dock');
const catanDockContent = document.getElementById('catan-dock-content');
const iberiaDock = document.getElementById('iberia-dock');
const iberiaDockContent = document.getElementById('iberia-dock-content');
const iberiaTicketsModal = document.getElementById('iberia-tickets-modal');
const iberiaTicketsChoices = document.getElementById('iberia-tickets-choices');
const kotDock = document.getElementById('kot-dock');
const kotDockContent = document.getElementById('kot-dock-content');
const kotYieldModal = document.getElementById('kot-yield-modal');
const kotYieldDesc = document.getElementById('kot-yield-desc');
const extraDock = document.getElementById('extra-dock');
const extraDockTabs = document.getElementById('extra-dock-tabs');
const extraDockContent = document.getElementById('extra-dock-content');

const logDrawer = document.getElementById('log-drawer');
const logList = document.getElementById('log-list');
const chatList = document.getElementById('chat-list');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');

const swapModal = document.getElementById('swap-modal');
const swapContent = document.getElementById('swap-content');
const cardPreviewModal = document.getElementById('card-preview-modal');
const cardPreviewBox = document.getElementById('card-preview-box');
const victoryModal = document.getElementById('victory-modal');
const victoryTitle = document.getElementById('victory-title');
const victoryReason = document.getElementById('victory-reason');
const victoryStandings = document.getElementById('victory-standings');
const victorySessionNight = document.getElementById('victory-session-night');
const btnVictorySwitchGame = document.getElementById('btn-victory-switch-game');
const btnCopyResult = document.getElementById('btn-copy-result');
const switchGameModal = document.getElementById('switch-game-modal');
const switchGameSearch = document.getElementById('switch-game-search');
const switchGameList = document.getElementById('switch-game-list');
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
let dowScene = null;
let catanScene = null;
let iberiaScene = null;
let tokyoScene = null;
let extraScene = null;
let cameraCtrl = null;

function assignLoadedScene(gameType, inst) {
  if (!inst) return;
  if (gameType === 'trio') trioScene = inst;
  else if (gameType === 'fujiflush') fujiScene = inst;
  else if (gameType === 'littletavern') tavernScene = inst;
  else if (gameType === 'powerhungrypets') petsScene = inst;
  else if (gameType === 'camelup') camelScene = inst;
  else if (gameType === 'deadofwinter') dowScene = inst;
  else if (gameType === 'catan') catanScene = inst;
  else if (gameType === 'iberia') iberiaScene = inst;
  else if (gameType === 'kingoftokyo') tokyoScene = inst;
  else if (EXTRA_GAME_TYPES.includes(gameType)) {
    extraScene = inst;
    extraScene.ensureTheme?.(gameType);
  }
}

function requestSceneForGame(gameType) {
  if (!mkScene || !gameType || gameType === 'machikoro2') return mkScene;
  const existing = ensureScene(gameType, mkScene, (inst) => {
    assignLoadedScene(gameType, inst);
    if (appState.game && appState.game.gameType === gameType) {
      syncActive3DScene(appState.game);
    }
  });
  if (existing) assignLoadedScene(gameType, existing);
  return existing;
}

try {
  mkScene = new TabletopScene(canvas);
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
      } else if (appState.game?.gameType === 'catan' && isMyTurn() && catanScene) {
        const pick = catanScene.pickInteraction(clientX, clientY, canvas);
        if (pick) {
          if (pick.action === 'settlement') {
            client.send({ type: 'catan_settlement', vertexId: pick.id });
            appState.catanBuildMode = null;
          } else if (pick.action === 'road') {
            client.send({ type: 'catan_road', edgeId: pick.id });
            appState.catanBuildMode = null;
          } else if (pick.action === 'city') {
            client.send({ type: 'catan_city', vertexId: pick.id });
            appState.catanBuildMode = null;
          } else if (pick.action === 'robber') {
            client.send({ type: 'catan_robber', hexId: pick.id });
          }
        }
      } else if (appState.game?.gameType === 'iberia' && appState.game.phase === 'playing' && isMyTurn() && iberiaScene) {
        const routeId = iberiaScene.pickRoute(clientX, clientY, canvas);
        if (routeId) {
          client.send({ type: 'iberia_claim_route', routeId });
        }
      } else if (
        appState.game?.gameType === 'kingoftokyo' &&
        appState.game.phase === 'rolling' &&
        isMyTurn() &&
        appState.game.rollsUsed > 0 &&
        appState.game.rollsUsed < appState.game.maxRolls &&
        tokyoScene
      ) {
        const dieIndex = tokyoScene.pickDie(clientX, clientY, canvas);
        if (dieIndex !== null) {
          client.send({ type: 'kot_toggle_keep', dieIndex });
        }
      } else if (EXTRA_GAME_TYPES.includes(appState.game?.gameType) && extraScene) {
        const pick = extraScene.pick3D(clientX, clientY, canvas);
        if (pick?.action === 'codenames_card' && appState.game.phase === 'guess' && !appState.isSpectator && !appState.game?.isSpectator) {
          const cardObj = (appState.game.board || [])[pick.index];
          const uiState = extraUIMod?.extraUIState;
          if (cardObj && !cardObj.revealed && uiState) {
            const now = Date.now();
            const armed = uiState.codenamesArmedIdx === pick.index && now - uiState.codenamesArmedAt < 4500;
            if (!armed) {
              uiState.codenamesArmedIdx = pick.index;
              uiState.codenamesArmedAt = now;
              showToast(`⚠️ Toca de nuevo "${cardObj.word}" para confirmar la selección`);
              renderAll();
              setTimeout(() => {
                if (uiState.codenamesArmedIdx === pick.index && uiState.codenamesArmedAt === now) {
                  uiState.codenamesArmedIdx = null;
                  uiState.codenamesArmedAt = 0;
                  renderAll();
                }
              }, 4600);
            } else {
              uiState.codenamesArmedIdx = null;
              uiState.codenamesArmedAt = 0;
              client.send({ type: 'codenames_guess', cardIndex: pick.index });
            }
          }
        } else if (pick?.action === 'island_tile' && isMyTurn() && appState.game.phase === 'playing') {
          if (extraUIMod?.extraUIState?.islandMode === 'shore' && pick.state === 'flooded') {
            client.send({ type: 'island_shore', tileId: pick.tileId });
          } else {
            client.send({ type: 'island_move', tileId: pick.tileId });
          }
        } else if (pick?.action === 'parchis_move' && typeof pick.pawnIdx === 'number') {
          if (isMyTurn() && appState.game?.phase === 'move') {
            client.send({ type: 'parchis_move', pawnIdx: pick.pawnIdx });
          }
        } else if (pick?.action === 'oca_square' && pick.square) {
          const sq = pick.square;
          const isGoose = OCA_GEESE.includes(sq);
          const sp = OCA_SPECIALS[sq];
          const info = getOcaSquareArtInfo(sq, isGoose, sp);
          const artUrl = getGameArtUrl('oca', info.artId);
          const here = (appState.game?.players || []).filter((p) => p.square === sq);
          if (artUrl) {
            openGenericCardPreviewModal({
              badge: `EL JUEGO DE LA OCA · CASILLA ${sq}`,
              pill: info.emoji,
              title: `${sq}. ${info.title}`,
              desc: info.desc,
              footerLeft: here.length ? `👥 Aquí: ${here.map((p) => p.name).join(', ')}` : '🗺️ Casilla del tablero',
              footerRight: 'La Oca',
              artUrl,
              accent: info.accent,
              bg: info.bg,
              emoji: info.emoji
            });
          }
        }
      }
    }
  });
} catch (err) {
  console.error('WebGL initialization warning:', err);
}

function showToast(text, level = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${level === 'error' ? 'error' : level === 'achievement' ? 'achievement' : ''}`;
  el.textContent = text;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), level === 'achievement' ? 4800 : 3200);
}

// === LOCAL PLAYER PROFILE, HISTORY & ACHIEVEMENTS UI ===
function syncProfileButtonUI() {
  if (!btnOpenProfile) return;
  const p = loadProfile();
  const unlocked = Object.keys(p.achievements || {}).length;
  btnOpenProfile.textContent = `${p.avatar || '🎲'} Perfil · ${unlocked}/${ACHIEVEMENTS.length}`;
}

function renderProfileModal() {
  const p = loadProfile();
  const playerName = (inputName?.value || safeGet('tag_name', 'Jugador')).trim() || 'Jugador';
  const unlockedCount = Object.keys(p.achievements || {}).length;
  const winRate = p.totalGames > 0 ? Math.round((p.totalWins / p.totalGames) * 100) : 0;

  let favGameName = '—';
  let favCount = 0;
  for (const [gid, rec] of Object.entries(p.gamesById || {})) {
    if ((rec.played || 0) > favCount) {
      favCount = rec.played;
      const def = GAMES_REGISTRY[gid];
      favGameName = def ? `${def.icon} ${def.name}` : gid;
    }
  }

  if (profileModalTitle) {
    profileModalTitle.innerHTML = `${p.avatar || '🎲'} <span>${playerName}</span>`;
  }
  if (profileAchCount) {
    profileAchCount.textContent = `(${unlockedCount}/${ACHIEVEMENTS.length})`;
  }

  if (profileAvatarRow) {
    profileAvatarRow.innerHTML = '';
    for (const av of PROFILE_AVATARS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `profile-avatar-btn ${p.avatar === av ? 'active' : ''}`;
      b.textContent = av;
      b.title = `Elegir avatar ${av}`;
      b.addEventListener('click', () => {
        setProfileAvatar(av);
        sfx.playClick();
        syncProfileButtonUI();
        renderProfileModal();
      });
      profileAvatarRow.appendChild(b);
    }
  }

  if (profileKpiGrid) {
    profileKpiGrid.innerHTML = `
      <div class="profile-kpi">
        <div class="profile-kpi-val">${p.totalGames}</div>
        <div class="profile-kpi-lbl">Partidas</div>
      </div>
      <div class="profile-kpi">
        <div class="profile-kpi-val" style="color:#4ade80;">${p.totalWins} <small style="font-size:12px;">(${winRate}%)</small></div>
        <div class="profile-kpi-lbl">Victorias</div>
      </div>
      <div class="profile-kpi">
        <div class="profile-kpi-val" style="color:#fb923c;">🔥 ${p.currentStreak} <small style="font-size:11px;color:#94a3b8;">/ máx ${p.bestStreak}</small></div>
        <div class="profile-kpi-lbl">Racha</div>
      </div>
      <div class="profile-kpi">
        <div class="profile-kpi-val" style="font-size:13px;color:#38bdf8;" title="${favGameName}">${favGameName}</div>
        <div class="profile-kpi-lbl">Favorito${favCount ? ` (${favCount})` : ''}</div>
      </div>
    `;
  }

  document.querySelectorAll('.profile-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.profileTab === appState.profileTab);
  });

  if (!profileModalBody) return;
  profileModalBody.innerHTML = '';

  if (appState.profileTab === 'achievements') {
    const grid = document.createElement('div');
    grid.className = 'ach-grid';
    const sorted = [...ACHIEVEMENTS].sort(
      (a, b) => Number(Boolean(p.achievements[b.id])) - Number(Boolean(p.achievements[a.id]))
    );
    for (const ach of sorted) {
      const unlocked = Boolean(p.achievements[ach.id]);
      const card = document.createElement('div');
      card.className = `ach-card ${unlocked ? 'unlocked' : 'locked'}`;
      card.innerHTML = `
        <span class="ach-icon">${unlocked ? ach.icon : '🔒'}</span>
        <div>
          <div class="ach-title">${ach.name}</div>
          <div class="ach-desc">${ach.desc}</div>
        </div>
      `;
      grid.appendChild(card);
    }
    profileModalBody.appendChild(grid);
  } else if (appState.profileTab === 'history') {
    if (!p.history || p.history.length === 0) {
      profileModalBody.innerHTML =
        '<div style="padding:20px;text-align:center;color:#94a3b8;font-size:13px;">Todavía no has completado partidas en este dispositivo. ¡Juega tu primera mesa para ver tu historial aquí!</div>';
      return;
    }
    const list = document.createElement('div');
    list.className = 'history-list';
    const diffNames = { easy: 'IA Relajada', normal: 'IA Normal', hard: 'IA Estratégica' };
    for (const h of p.history) {
      const def = GAMES_REGISTRY[h.gameId];
      const dateStr = new Date(h.ts).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const row = document.createElement('div');
      row.className = `history-row ${h.won ? 'won' : 'lost'}`;
      row.innerHTML = `
        <div>
          <div style="font-weight:800;color:#f8fafc;">${def?.icon || '🎲'} ${h.gameName} · <span style="color:${h.won ? '#4ade80' : '#94a3b8'}">${h.won ? '🏆 Victoria' : 'Partida completada'}</span></div>
          <div style="font-size:11px;color:#94a3b8;margin-top:2px;">👥 ${h.playersCount} jug. · ${diffNames[h.aiDifficulty] || 'IA Normal'}${h.summary ? ` · ${h.summary.slice(0, 52)}` : ''}</div>
        </div>
        <div style="font-size:11px;color:#94a3b8;white-space:nowrap;">${dateStr}</div>
      `;
      list.appendChild(row);
    }
    profileModalBody.appendChild(list);
  } else {
    const code = exportProfileCode();
    const box = document.createElement('div');
    box.className = 'profile-sync-box';
    box.innerHTML = `
      <div style="font-size:12px;color:#cbd5e1;">
        Tu perfil se guarda localmente sin crear cuentas. Copia este código corto para llevarte tu historial y logros a otro móvil o navegador:
      </div>
      <textarea id="profile-export-text" readonly>${code}</textarea>
      <button type="button" id="btn-copy-profile-code" class="btn-secondary">📋 Copiar mi código de perfil</button>
      <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">¿Tienes un código de respaldo? Pégalo aquí para restaurarlo:</div>
      <textarea id="profile-import-text" placeholder="Pega aquí tu código TAGP1-..."></textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="btn-import-profile-code" class="btn-accent" style="flex:1;padding:10px;">📥 Restaurar Perfil</button>
        <button type="button" id="btn-reset-profile" class="btn-secondary" style="border-color:rgba(248,113,113,0.45);color:#fca5a5;">🗑️ Reiniciar</button>
      </div>
    `;
    box.querySelector('#btn-copy-profile-code')?.addEventListener('click', async () => {
      sfx.playClick();
      try {
        await navigator.clipboard.writeText(code);
        showToast('📋 Código de perfil copiado');
      } catch {
        box.querySelector('#profile-export-text')?.select();
        showToast('Selecciona y copia el código manualmente.');
      }
    });
    box.querySelector('#btn-import-profile-code')?.addEventListener('click', () => {
      const raw = box.querySelector('#profile-import-text')?.value || '';
      const res = importProfileCode(raw, GAMES_REGISTRY);
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      sfx.playWin();
      syncProfileButtonUI();
      renderProfileModal();
      showToast('✅ ¡Perfil, historial y logros restaurados!');
    });
    const resetBtn = box.querySelector('#btn-reset-profile');
    resetBtn?.addEventListener('click', () => {
      const now = Date.now();
      if (!appState.profileResetArmedAt || now - appState.profileResetArmedAt > 4500) {
        appState.profileResetArmedAt = now;
        resetBtn.textContent = '⚠️ Toca otra vez para borrar';
        resetBtn.classList.add('confirm-armed');
        return;
      }
      appState.profileResetArmedAt = 0;
      resetProfile();
      syncProfileButtonUI();
      renderProfileModal();
      showToast('🗑️ Perfil local reiniciado.');
    });
    profileModalBody.appendChild(box);
  }
}

function openProfileModal() {
  if (!profileModal) return;
  appState.profileResetArmedAt = 0;
  renderProfileModal();
  profileModal.classList.remove('hidden');
}

function closeProfileModal() {
  profileModal?.classList.add('hidden');
}

function recordVictoryIntoProfile(g) {
  if (!g || g.phase !== 'finished' || appState.isSpectator || g.isSpectator) return;
  const sig = `${g.roomId}|${g.gameType}|${g.winReason || ''}|${g.turnNumber || 0}|${g.round || 0}`;
  if (sig === appState.lastProfileRecordedSig) return;
  appState.lastProfileRecordedSig = sig;

  const def = GAMES_REGISTRY[g.gameType || appState.selectedGame] || GAMES_REGISTRY.machikoro2;
  const won = didLocalPlayerWin(g, appState.myPlayerId, appState.mySeatIndex);
  const rivals = (g.players || []).filter((p) => p.id !== appState.myPlayerId).map((p) => p.name);
  const { newlyUnlocked } = recordMatchOutcome({
    gameId: def.id,
    gameName: def.name,
    won,
    place: won ? 1 : 2,
    playersCount: (g.players || []).length || 2,
    aiDifficulty: g.roomConfig?.aiDifficulty || appState.aiDifficulty || 'normal',
    summary: g.winReason || '',
    rivals
  });
  syncProfileButtonUI();
  newlyUnlocked.forEach((ach, idx) => {
    setTimeout(() => {
      sfx.playWin();
      showToast(`🏅 ¡Logro desbloqueado: ${ach.icon} ${ach.name}! — ${ach.desc}`, 'achievement');
    }, 550 + idx * 1100);
  });
}

function getMe() {
  if (!appState.game) return null;
  return appState.game.players.find((p) => p.id === appState.myPlayerId) || null;
}

function isMyTurn() {
  const g = appState.game;
  if (!g || appState.isSpectator || g.isSpectator) return false;
  const active = g.players[g.turnIndex];
  if (!active) return false;
  if (g.gameType === 'hitster') {
    if (g.playMode === 'local') {
      return g.hostPlayerId === appState.myPlayerId && !active.isAI;
    }
    if (g.teamMode && !active.isAI) {
      const me = getMe();
      if (me && me.teamId && active.teamId === me.teamId) return true;
    }
  }
  return active.id === appState.myPlayerId;
}

function getTargetSeatsForGame(gameId) {
  const def = GAMES_REGISTRY[gameId] || GAMES_REGISTRY.machikoro2;
  const min = def.minPlayers || 2;
  const max = def.maxPlayers || 4;
  const saved = appState.targetSeatsByGame[gameId];
  const base = saved !== undefined ? Number(saved) : def.defaultBotsTotal || min;
  return Math.max(min, Math.min(max, Number.isFinite(base) ? base : min));
}

function getDefaultCameraPreset(gameId) {
  return {
    targetZ: gameId === 'domino' ? 1.8 : gameId === 'parchis' ? 3.6 : 0,
    distance:
      gameId === 'domino'
        ? 40
        : gameId === 'oca'
          ? 42
          : gameId === 'parchis'
            ? 56
            : gameId === 'iberia' || gameId === 'codenames'
              ? 50
              : 47,
    phi:
      gameId === 'oca'
        ? 0.48
        : gameId === 'parchis'
          ? 0.36
          : gameId === 'domino'
            ? 0.50
            : gameId === 'iberia' || gameId === 'catan' || gameId === 'codenames' || gameId === 'forbiddenisland'
              ? 0.64
              : 0.72
  };
}

function syncSfxButtonUI() {
  if (!btnToggleSfx) return;
  const muted = sfx.isMuted();
  btnToggleSfx.textContent = muted ? '🔇' : '🔊';
  btnToggleSfx.title = muted ? 'Activar sonidos de mesa' : 'Silenciar sonidos de mesa';
}

function clearTitleBlink() {
  if (appState.titleBlinkTimer) {
    clearInterval(appState.titleBlinkTimer);
    appState.titleBlinkTimer = null;
  }
  document.title = appState.baseDocTitle;
}

function startBackgroundTurnBlink() {
  if (appState.titleBlinkTimer) return;
  let flip = false;
  document.title = '🔔 ¡Tu turno! — Tabletop Ander Games';
  appState.titleBlinkTimer = setInterval(() => {
    if (!document.hidden || appState.screen !== 'playing') {
      clearTitleBlink();
      return;
    }
    flip = !flip;
    document.title = flip ? '🎲 ¡Juega ahora! — Tabletop Ander Games' : '🔔 ¡Tu turno! — Tabletop Ander Games';
  }, 1400);
}

function checkTurnNotification() {
  const g = appState.game;
  const nowMyTurn = Boolean(
    g &&
      appState.screen === 'playing' &&
      !appState.isSpectator &&
      !g.isSpectator &&
      g.phase !== 'lobby' &&
      g.phase !== 'finished' &&
      isMyTurn()
  );
  if (nowMyTurn && !appState.wasMyTurn) {
    sfx.playAlert();
    if (document.hidden) {
      startBackgroundTurnBlink();
    }
  } else if (!nowMyTurn && appState.wasMyTurn) {
    clearTitleBlink();
  }
  appState.wasMyTurn = nowMyTurn;
}

function updateTurnTimerDisplay() {
  const g = appState.game;
  const pill = document.getElementById('hud-turn-timer');
  if (!g || appState.screen !== 'playing' || !g.turnDeadlineAt || g.phase === 'lobby' || g.phase === 'finished') {
    if (pill) pill.remove();
    return;
  }
  const secs = Math.max(0, Math.ceil((g.turnDeadlineAt - Date.now()) / 1000));
  if (!pill) return;
  pill.textContent = `⏱️ ${secs}s`;
  pill.classList.toggle('warn', secs <= 10 && secs > 5);
  pill.classList.toggle('urgent', secs <= 5);
  if (secs === 5 && isMyTurn() && appState.lastTimerWarnDeadline !== g.turnDeadlineAt) {
    appState.lastTimerWarnDeadline = g.turnDeadlineAt;
    sfx.playDanger();
  }
}

function enhanceTurnBannerMeta() {
  const g = appState.game;
  if (!g || !turnBanner) return;
  const isSpec = Boolean(appState.isSpectator || g.isSpectator);
  if (isSpec) {
    const sp = document.createElement('span');
    sp.className = 'spectator-pill';
    sp.textContent = '👁️ ESPECTADOR';
    turnBanner.prepend(sp);
  }
  if ((g.spectatorCount || 0) > 0) {
    const cnt = document.createElement('span');
    cnt.className = 'spectator-count-pill';
    cnt.title = 'Espectadores viendo la mesa';
    cnt.textContent = `👁️ ${g.spectatorCount}`;
    turnBanner.appendChild(cnt);
  }
  if (g.turnDeadlineAt && g.phase !== 'lobby' && g.phase !== 'finished') {
    const tp = document.createElement('span');
    tp.id = 'hud-turn-timer';
    tp.className = 'turn-timer-pill';
    turnBanner.appendChild(tp);
    updateTurnTimerDisplay();
  }
}

function spawnTableReaction(msg) {
  if (!reactionStage || !msg?.emoji) return;
  sfx.playReaction();
  let x = window.innerWidth * 0.5;
  let y = 112;
  if (typeof msg.seatIndex === 'number' && msg.seatIndex >= 0 && playersBar) {
    const chip = playersBar.children[msg.seatIndex];
    if (chip) {
      const rect = chip.getBoundingClientRect();
      x = Math.max(64, Math.min(window.innerWidth - 64, rect.left + rect.width / 2));
      y = Math.min(window.innerHeight - 90, rect.bottom + 14);
    }
  }
  const bubble = document.createElement('div');
  bubble.className = 'reaction-float';
  bubble.style.left = `${x}px`;
  bubble.style.top = `${y}px`;
  if (msg.color) bubble.style.borderColor = msg.color;
  const em = document.createElement('span');
  em.className = 'rf-emoji';
  em.textContent = msg.emoji;
  const nm = document.createElement('span');
  nm.textContent = msg.sender || msg.name || 'Mesa';
  bubble.append(em, nm);
  reactionStage.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2200);
}

function playActionSfx(type) {
  if (!type) return;
  if (type === 'ping' || type === 'join' || type === 'rejoin' || type === 'leave_room' || type === 'chat' || type === 'reaction' || type === 'set_room_config') {
    return;
  }
  if (type.includes('roll') || type === 'camel_roll') {
    sfx.playDice();
  } else if (type.includes('buy') || type.includes('coin') || type.includes('income') || type.includes('take_tokens') || type.includes('trade')) {
    sfx.playCoin();
  } else if (type.includes('move') || type.includes('place') || type.includes('build') || type.includes('settlement') || type.includes('road') || type.includes('city') || type.includes('claim') || type.includes('shore')) {
    sfx.playPiece();
  } else if (type.includes('play') || type.includes('draw') || type.includes('reveal') || type.includes('pick') || type.includes('discard') || type.includes('meld') || type.includes('guess') || type.includes('pass')) {
    sfx.playCard();
  } else {
    sfx.playClick();
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clearTitleBlink();
});
setInterval(updateTurnTimerDisplay, 500);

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
      sfx.playDice();
      mkScene?.triggerDiceRoll(ev.dice);
    } else if (ev.type === 'coin_transfer') {
      sfx.playCoin();
      mkScene?.spawnCoinTransfer(ev.fromSeat, ev.toSeat, ev.amount);
      if (ev.toSeat >= 0) spawnCoinPopup(ev.toSeat, `+${ev.amount}🪙`, false);
      if (ev.fromSeat >= 0 && ev.toSeat >= 0) spawnCoinPopup(ev.fromSeat, `-${ev.amount}🪙`, true);
    } else if (ev.type === 'trio_won') {
      sfx.playWin();
      trioScene?.triggerCelebration();
      const def = TRIO_CARDS[ev.value];
      showToast(`🎉 ¡TRÍO de ${def.emoji} ${ev.value} (${def.name})!`);
    } else if (ev.type === 'fuji_flushed') {
      sfx.playDanger();
      fujiScene?.triggerFlush(ev.flushedSeat, ev.flushedValue);
    } else if (ev.type === 'fuji_survived') {
      sfx.playCoin();
      const seats = Array.isArray(ev.seats) ? ev.seats : [ev.seat];
      fujiScene?.triggerSurvive(seats, ev.value);
      if (seats.includes(appState.mySeatIndex)) {
        if (ev.seat === appState.mySeatIndex) {
          showToast(
            seats.length > 1
              ? `✅ ¡Tu ${ev.value} sobrevivió con aliados! Todos descartáis sin robar.`
              : `✅ ¡Tu ${ev.value} sobrevivió toda la ronda! Descartas sin robar.`
          );
        } else {
          const leader = appState.game?.players?.[ev.seat]?.name || 'tu aliado';
          showToast(`🤝 ¡Alianza exitosa! Descartas tu ${ev.value} sin robar junto a ${leader}.`);
        }
      }
    } else if (ev.type === 'tavern_round_scored') {
      sfx.playCoin();
      tavernScene?.triggerRoundPayouts(ev.payouts || []);
      showToast(`💰 ¡Fin de Ronda ${ev.round}! Propinas cobradas.`);
    } else if (ev.type === 'pets_eliminated') {
      sfx.playDanger();
      const pName = appState.game?.players?.[ev.seat]?.name || 'Jugador';
      showToast(`💀 ${pName} eliminado: ${ev.reason}`, 'error');
    } else if (ev.type === 'pets_juggled') {
      sfx.playCard();
      petsScene?.triggerCelebration();
      const pName = appState.game?.players?.[ev.seat]?.name || 'Jugador';
      showToast(`🐹 ¡${pName} barajó todas las manos sin escudo en el mazo!`);
    } else if (ev.type === 'pets_king_stolen') {
      sfx.playCoin();
      petsScene?.triggerCelebration();
      const thief = appState.game?.players?.[ev.toSeat]?.name || 'Jugador';
      const victim = appState.game?.players?.[ev.fromSeat]?.name || 'rival';
      showToast(`🪴 ¡${thief} robó al 👑 Rey Gato (10) de ${victim}!`);
    } else if (ev.type === 'pets_round_won') {
      sfx.playWin();
      petsScene?.triggerCelebration();
      const wName = appState.game?.players?.[ev.winnerSeat]?.name || 'Ganador';
      showToast(`👑 ¡${wName} gana la Ronda ${ev.round || appState.game?.round || ''}!`);
    } else if (ev.type === 'camel_roll') {
      sfx.playDice();
      camelScene?.triggerPyramidRoll(ev);
    } else if (ev.type === 'camel_leg_scored') {
      sfx.playCoin();
      const f = ALL_CAMELS_BY_ID[ev.first];
      const s = ALL_CAMELS_BY_ID[ev.second];
      showToast(`💰 ¡Fin Etapa ${ev.leg}! 1.º ${f?.emoji} ${f?.name} · 2.º ${s?.emoji} ${s?.name}`);
    } else if (ev.type === 'dow_kill') {
      sfx.playPiece();
      dowScene?.triggerKill(ev.location);
    } else if (ev.type === 'dow_exposure') {
      dowScene?.triggerExposure(ev.location, ev.roll);
      if (ev.roll === 'bite') {
        sfx.playDanger();
        showToast('🧟‍♂️ ¡MORDEDURA LETAL en el Dado de Exposición!', 'error');
      } else if (ev.roll === 'frostbite') {
        sfx.playDanger();
        showToast('🥶 ¡Congelación en el Dado de Exposición!', 'error');
      } else if (ev.roll === 'wound') {
        sfx.playDanger();
        showToast('🩸 1 Herida por el Dado de Exposición', 'error');
      }
    } else if (ev.type === 'dow_colony_phase') {
      const cr = ev.crisis;
      if (cr?.passed) sfx.playCoin();
      else sfx.playDanger();
      showToast(
        cr?.passed
          ? `✅ Fase de Colonia: Crisis "${cr.name}" superada`
          : `💥 Fase de Colonia: ¡Crisis "${cr?.name}" fallida! (-2 Moral)`,
        cr?.passed ? 'info' : 'error'
      );
    } else if (ev.type === 'catan_build') {
      sfx.playPiece();
      catanScene?.triggerBuildSparkle(ev.kind, ev.id);
    } else if (ev.type === 'catan_roll') {
      sfx.playDice();
      showToast(`🎲 Catán: ${ev.d1} + ${ev.d2} = ${ev.sum}${ev.sum === 7 ? ' · ¡LADRÓN!' : ''}`, ev.sum === 7 ? 'error' : 'info');
    } else if (ev.type === 'iberia_route_claimed') {
      sfx.playPiece();
      iberiaScene?.triggerRouteClaimed(ev.routeId);
    } else if (ev.type === 'kot_roll') {
      sfx.playDice();
      tokyoScene?.triggerDiceRoll();
    } else if (ev.type === 'kot_attack') {
      sfx.playDanger();
      tokyoScene?.triggerAttack(ev.targetSeats || []);
    } else if (ev.type === 'kot_enter_tokyo') {
      sfx.playPiece();
      tokyoScene?.triggerEnterTokyo(ev.zone);
      const pName = appState.game?.players?.[ev.seat]?.name || 'Un Kaiju';
      showToast(`👑 ¡${pName} conquista ${ev.zone === 'bay' ? 'la Bahía de Tokio 🌊' : 'Tokyo City 🗼'} (+1⭐)!`);
    } else if (ev.type === 'kot_energy' || ev.type === 'kot_buy') {
      sfx.playCoin();
      tokyoScene?.triggerEnergy(ev.seat);
      if (ev.type === 'kot_buy') {
        const pName = appState.game?.players?.[ev.seat]?.name || 'Un Kaiju';
        showToast(`⚡ ${pName} adquirió ${ev.cardName}`);
      }
    } else if (ev.type === 'kot_eliminated') {
      sfx.playDanger();
      const pName = appState.game?.players?.[ev.seat]?.name || 'Un Kaiju';
      showToast(`💀 ¡${pName} ha caído en combate!`, 'error');
    } else if (ev.type === 'hitster_result') {
      if (ev.correct) sfx.playCoin();
      else sfx.playDanger();
      extraScene?.triggerBurst(ev.correct ? 0x4ade80 : 0xef4444);
      showToast(`${ev.correct ? '✅' : '❌'} ${ev.title} (${ev.artist}) — Año ${ev.year}`, ev.correct ? 'info' : 'error');
    } else if (ev.type === 'codenames_reveal' || ev.type === 'splendor_buy' || ev.type === 'island_treasure' || ev.type === 'munchkin_win_combat' || ev.type === 'virus_play' || ev.type === 'bang_hit') {
      if (ev.type === 'bang_hit') sfx.playDanger();
      else if (ev.type === 'splendor_buy' || ev.type === 'island_treasure' || ev.type === 'munchkin_win_combat') sfx.playCoin();
      else sfx.playCard();
      extraScene?.triggerBurst(ev.type === 'bang_hit' ? 0xef4444 : 0xfacc15);
    }
  }
}

// === NAVIGATION BETWEEN HOME PORTAL & GAMES ===
function openHomePortal(leaveServerRoom = false) {
  if (leaveServerRoom && appState.roomId) {
    client.send({ type: 'leave_room' });
  }
  hitsterAudio.stop();
  extraUIMod?.resetExtraUI();
  appState.screen = 'home';
  appState.roomId = null;
  appState.game = null;
  appState.mySeatIndex = -1;
  appState.isSpectator = false;
  appState.topDownActive = false;
  appState.savedCameraPhi = null;
  appState.wasMyTurn = false;
  appState.qrOpen = false;
  clearTitleBlink();
  btnCamTopdown?.classList.remove('active');
  reactionTray?.classList.add('hidden');
  waitQrBox?.classList.add('hidden');
  switchGameModal?.classList.add('hidden');
  appState.tavEvModalOpen = false;
  appState.petsPendingCard = null;
  appState.petsTargetSeat = null;
  appState.petsGuessValue = null;
  appState.catanBuildMode = null;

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
  dowCrossroadModal.classList.add('hidden');
  iberiaTicketsModal.classList.add('hidden');
  kotYieldModal.classList.add('hidden');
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
  if (def.id === 'machikoro2') {
    lobbyTitle.innerHTML = `
      <span class="mb-logo-lockup">
        <span class="mb-logo-machi">MACHI</span>
        <span class="mb-logo-bilba">BILBA<svg class="mb-logo-baldosa" viewBox="0 0 36 36" aria-label="O" role="img"><circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="11.5" cy="11.5" r="5.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="24.5" cy="11.5" r="5.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="11.5" cy="24.5" r="5.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="24.5" cy="24.5" r="5.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="18" cy="18" r="3.4" fill="currentColor"/></svg></span>
        <span class="mb-logo-3d">· 3D</span>
      </span>
      <span class="mb-logo-motto">CONSTRUYE · CONECTA · HAZ CRECER BILBAO</span>
    `;
  } else {
    lobbyTitle.innerHTML = `${def.name} <span>· 3D</span>`;
  }
  lobbySubtitle.textContent = def.tagline;
  inputRoomCode.placeholder = `${def.codePrefix}XXXX`;

  const isTrio = def.id === 'trio';
  const isMunchkin = def.id === 'munchkin';
  const isBang = def.id === 'bang';
  const isCodenames = def.id === 'codenames';
  const isHitster = def.id === 'hitster';
  trioVariantRow.classList.toggle('hidden', !isTrio);
  munchkinExpRow.classList.toggle('hidden', !isMunchkin);
  bangModeRow.classList.toggle('hidden', !isBang);
  codenamesModeRow.classList.toggle('hidden', !isCodenames);
  hitsterConfigRow.classList.toggle('hidden', !isHitster);
  hitsterPacksRow.classList.toggle('hidden', !isHitster);

  if (isMunchkin) {
    const uiMod = ensureExtraUI(() => {
      if (appState.screen === 'lobby' && appState.selectedGame === 'munchkin') selectGameForLobby('munchkin');
    });
    if (uiMod) {
      uiMod.renderMunchkinExpansionsPicker(munchkinExpPicker, appState.munchkinExpansions, (nextList) => {
        appState.munchkinExpansions = nextList;
        selectGameForLobby('munchkin');
      });
    } else if (munchkinExpPicker) {
      munchkinExpPicker.innerHTML = '<div style="font-size:12px;color:#94a3b8;padding:6px;">⏳ Cargando expansiones...</div>';
    }
  }
  if (isBang) {
    document.getElementById('btn-bang-cards').classList.toggle('active', appState.bangMode !== 'dice');
    document.getElementById('btn-bang-dice').classList.toggle('active', appState.bangMode === 'dice');
  }
  if (isCodenames) {
    document.getElementById('btn-codenames-words').classList.toggle('active', appState.codenamesMode !== 'pictures');
    document.getElementById('btn-codenames-pictures').classList.toggle('active', appState.codenamesMode === 'pictures');
  }

  const btnSolo = document.getElementById('btn-play-solo');
  const btnJoinPublic = document.getElementById('btn-join-public');
  const lobbyDivider = lobbyOverlay.querySelector('.lobby-divider');
  const privateRow = lobbyOverlay.querySelector('.private-row');

  const syncHitsterLobbyButtons = () => {
    const isHitsterLocal = isHitster && appState.hitsterConfig?.playMode === 'local';
    btnHitsterLocalStart.classList.toggle('hidden', !isHitsterLocal);
    btnSolo.classList.toggle('hidden', isHitsterLocal);
    btnJoinPublic.classList.toggle('hidden', isHitsterLocal);
    if (lobbyDivider) lobbyDivider.classList.toggle('hidden', isHitsterLocal);
    if (privateRow) privateRow.classList.toggle('hidden', isHitsterLocal);

    if (isHitsterLocal) {
      const cfg = appState.hitsterConfig;
      const teamTxt = cfg.teamMode ? ` · 🤝 ${cfg.teamCount} equipos` : ' · Individual';
      hitsterLocalSummary.textContent = `${cfg.targetPlayers} jugadores en esta tablet${teamTxt} · Sin Bots`;
    }
    btnSolo.style.background = def.gradient;
    const totalWanted = isHitster
      ? appState.hitsterConfig?.targetPlayers || 4
      : getTargetSeatsForGame(def.id);
    const botCount = Math.max(1, totalWanted - 1);
    btnSolo.querySelector('span').textContent = `🎲 Partida Rápida (Tú vs ${botCount} ${botCount === 1 ? 'Bot IA' : 'Bots IA'})`;
  };

  // Universal Player Count Picker (all games with minPlayers < maxPlayers except Hitster)
  const minP = def.minPlayers || 2;
  const maxP = def.maxPlayers || 4;
  const showSeatsPicker = !isHitster && minP < maxP;
  roomSeatsRow?.classList.toggle('hidden', !showSeatsPicker);
  if (showSeatsPicker && roomSeatsPicker) {
    const currentSeats = getTargetSeatsForGame(def.id);
    if (roomSeatsRange) roomSeatsRange.textContent = `(${minP}–${maxP})`;
    roomSeatsPicker.innerHTML = '';
    for (let n = minP; n <= maxP; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seat-pill ${n === currentSeats ? 'active' : ''}`;
      b.textContent = `${n}`;
      b.title = `${n} jugadores`;
      b.addEventListener('click', () => {
        appState.targetSeatsByGame[def.id] = n;
        sfx.playClick();
        roomSeatsPicker.querySelectorAll('.seat-pill').forEach((p) => {
          p.classList.toggle('active', Number(p.textContent) === n);
        });
        syncHitsterLobbyButtons();
      });
      roomSeatsPicker.appendChild(b);
    }
  }

  // Sync AI difficulty & turn timer active pills in Lobby
  roomAiPicker?.querySelectorAll('.mini-opt').forEach((b) => {
    b.classList.toggle('active', b.dataset.ai === appState.aiDifficulty);
  });
  roomTimerPicker?.querySelectorAll('.mini-opt').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.timer) === appState.turnTimerSec);
  });

  if (isHitster) {
    const uiMod = ensureExtraUI(() => {
      if (appState.screen === 'lobby' && appState.selectedGame === 'hitster') selectGameForLobby('hitster');
    });
    if (uiMod) {
      uiMod.renderHitsterSetupPanel(
        hitsterSetupPanel,
        appState.hitsterConfig,
        (nextCfg, shouldRerender) => {
          appState.hitsterConfig = nextCfg;
          if (shouldRerender) selectGameForLobby('hitster');
          else syncHitsterLobbyButtons();
        },
        { mode: 'lobby' }
      );
      uiMod.renderHitsterPacksPicker(hitsterPacksPicker, appState.hitsterPacks, (nextPacks) => {
        appState.hitsterPacks = nextPacks;
        selectGameForLobby('hitster');
      });
    } else if (hitsterSetupPanel) {
      hitsterSetupPanel.innerHTML = '<div style="font-size:12px;color:#94a3b8;padding:6px;">⏳ Cargando configuración de Hitster...</div>';
    }
  }
  syncHitsterLobbyButtons();

  requestSceneForGame(def.id);
  if (EXTRA_GAME_TYPES.includes(def.id)) {
    extraScene?.ensureTheme(def.id);
    ensureExtraUI();
  }

  if (def.id !== 'machikoro2') {
    cameraCtrl?.focusTable(0);
    if (cameraCtrl) {
      if (def.id === 'domino') cameraCtrl.desiredTarget.set(0, 0, 1.8);
      if (def.id === 'parchis') cameraCtrl.desiredTarget.set(0, 0, 3.6);
      cameraCtrl.desiredDistance = def.id === 'domino' ? 40 : def.id === 'oca' ? 42 : def.id === 'parchis' ? 56 : def.id === 'iberia' || def.id === 'codenames' ? 50 : 47;
      cameraCtrl.desiredPhi = def.id === 'oca' ? 0.48 : def.id === 'parchis' ? 0.36 : def.id === 'domino' ? 0.50 : def.id === 'iberia' || def.id === 'catan' || def.id === 'codenames' || def.id === 'forbiddenisland' ? 0.64 : 0.72;
    }
  } else {
    cameraCtrl?.focusTable(0);
  }

  renderPublicRooms(appState.latestStats);
}

// === GAME INSTRUCTIONS MODAL (ALL 30 GAMES — LAZY LOADED) ===
function renderRulesModalContent(gameId) {
  const def = GAMES_REGISTRY[gameId] || GAMES_REGISTRY.machikoro2;
  const header = document.getElementById('rules-modal-header');
  const body = document.getElementById('rules-modal-body');
  const sel = document.getElementById('rules-game-select');
  if (!header || !body) return;

  if (sel && sel.options.length === 0) {
    for (const g of getSortedGamesList('az')) {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `${g.icon} ${g.name}`;
      sel.appendChild(opt);
    }
  }
  if (sel) sel.value = def.id;

  header.style.background = def.gradient;
  header.innerHTML = `
    <div class="rules-modal-icon">${def.icon}</div>
    <div>
      <div style="font-size:19px;font-weight:800;line-height:1.15;">${def.name}</div>
      <div class="rules-modal-meta">
        <span>👥 ${def.playersLabel}</span>
        <span>⏱️ ${def.durationLabel}</span>
        <span>🏷️ ${def.badge}</span>
      </div>
    </div>
  `;

  if (!cachedGameRules) {
    body.innerHTML = '<div class="rules-section"><p style="color:#94a3b8;">⏳ Cargando instrucciones del juego...</p></div>';
    loadGameRules().then(() => renderRulesModalContent(def.id));
    return;
  }

  const rules = cachedGameRules[def.id];

  if (!rules) {
    body.innerHTML = `<div class="rules-section"><h4>Resumen</h4><p>${def.tagline}</p></div>`;
    return;
  }

  const stepsHtml = (rules.turnSteps || []).map((s) => `<li>${s}</li>`).join('');
  const specialHtml = (rules.specialRules || []).map((s) => `<li>${s}</li>`).join('');
  body.innerHTML = `
    <div class="rules-section">
      <h4>🎯 Objetivo</h4>
      <p>${rules.objective}</p>
    </div>
    <div class="rules-section">
      <h4>🃏 Preparación</h4>
      <p>${rules.setup}</p>
    </div>
    <div class="rules-section">
      <h4>🔄 Cómo se juega en tu turno</h4>
      <ul>${stepsHtml}</ul>
    </div>
    <div class="rules-section">
      <h4>✨ Reglas clave</h4>
      <ul>${specialHtml}</ul>
    </div>
    <div class="rules-section">
      <h4>🏆 Condición de victoria</h4>
      <p>${rules.victory}</p>
    </div>
    <div class="rules-tip">💡 <strong>Consejo:</strong> ${rules.tip}</div>
  `;
  body.scrollTop = 0;
}

function openRulesModal(gameId) {
  const modal = document.getElementById('rules-modal');
  if (!modal) return;
  const targetId = gameId || appState.game?.gameType || appState.selectedGame || 'machikoro2';
  renderRulesModalContent(targetId);
  modal.classList.remove('hidden');
}

function closeRulesModal() {
  document.getElementById('rules-modal')?.classList.add('hidden');
}

// === RENDER HOME WELCOME PORTAL ("Tabletop Ander Games") ===
const HOME_FILTERS = [
  { id: 'all', label: '🎲 Todos' },
  { id: 'favorites', label: '⭐ Favoritos' },
  { id: 'estrategia', label: '♟️ Estrategia' },
  { id: 'cartas', label: '🃏 Cartas' },
  { id: 'party', label: '🎉 Party' },
  { id: 'deduccion', label: '🔎 Misterio & Roles' },
  { id: 'coop', label: '🤝 Co-op / Equipos' },
  { id: 'clasicos', label: '🏛️ Clásicos' }
];

const HOME_GAME_META = {
  machikoro2: { cats: ['estrategia'], kw: 'machi koro 2 bilbao dados ciudad monumentos economia', cover: '/cards/temple.jpg' },
  trio: { cats: ['cartas', 'party', 'deduccion'], kw: 'memoria numeros sietes deduccion cartas', coverArt: ['trio', 'trio_7'] },
  fujiflush: { cats: ['cartas', 'party'], kw: 'alianzas numeros cartas rapido', coverArt: ['fuji', 'fuji_20'] },
  littletavern: { cats: ['cartas', 'party'], kw: 'taberna monedas clientes goblins pique', coverArt: ['tavern', 'clan_billy'] },
  powerhungrypets: { cats: ['cartas', 'party', 'deduccion'], kw: 'mascotas animales rey gato love letter farol', cover: '/cards/pets/pet_10.jpg' },
  camelup: { cats: ['party'], kw: 'camellos carreras apuestas dados piramide desierto', coverArt: ['camel', 'camel_yellow'] },
  deadofwinter: { cats: ['estrategia', 'deduccion', 'coop'], kw: 'zombis supervivencia traidor invierno colonia', coverArt: ['dow', 'loc_colony'] },
  catan: { cats: ['estrategia'], kw: 'colonos isla recursos comercio madera trigo piedra ladrillo', coverArt: ['catan', 'dev_vp'] },
  iberia: { cats: ['estrategia'], kw: 'aventureros al tren espana portugal rutas ferrocarril', coverArt: ['iberia', 'train_loco'] },
  kingoftokyo: { cats: ['estrategia', 'party'], kw: 'monstruos kaiju dados energia poderes tokio', cover: '/cards/tokyo/monster_gigazaur.jpg' },
  virus: { cats: ['cartas', 'party'], kw: 'organos medicinas tratamientos hospital contagio', cover: '/cards/virus/organ_wild.jpg' },
  munchkin: { cats: ['estrategia', 'cartas', 'party'], kw: 'mazmorra rol monstruos tesoros expansiones nivel 10', cover: '/cards/munchkin/m_dragon.jpg' },
  bang: { cats: ['cartas', 'party', 'deduccion'], kw: 'oeste sheriff forajidos renegado cartas dados roles', cover: '/cards/bang/bang.jpg' },
  sushigo: { cats: ['cartas'], kw: 'draft comida japonesa maki nigiri sashimi tempura wasabi pudin', cover: '/cards/sushi/maki3.jpg' },
  forbiddenisland: { cats: ['estrategia', 'coop'], kw: 'isla tesoros cooperativo inundacion helicoptero', cover: '/cards/island/fools_landing.jpg' },
  hitster: { cats: ['party', 'coop'], kw: 'musica canciones anos timeline equipos tablet fiesta', coverArt: ['covers', 'hitster'] },
  awkwardguests: { cats: ['deduccion'], kw: 'cluedo mansion misterio pistas asesino detective', coverArt: ['guests', 'r_despacho'] },
  splendor: { cats: ['estrategia'], kw: 'gemas diamantes zafiros esmeraldas rubies nobles renacimiento', cover: '/cards/splendor/t1_white.jpg' },
  codenames: { cats: ['party', 'deduccion', 'coop'], kw: 'palabras imagenes ilustraciones equipos espias pistas asesino', coverArt: ['covers', 'codenames'] },
  explodingkittens: { cats: ['cartas', 'party'], kw: 'gatos explosivos ruleta rusa cartas nope', coverArt: ['ek', 'explode'] },
  dixit: { cats: ['cartas', 'party'], kw: 'imaginacion ilustraciones pistas cuentacuentos creativo', coverArt: ['dixit', 'd16'] },
  mus: { cats: ['cartas', 'coop', 'clasicos'], kw: 'baraja espanola parejas 2v2 ordago grande chica pares juego', coverArt: ['covers', 'mus'] },
  parchis: { cats: ['clasicos'], kw: 'fichas tablero dado barreras tradicional espanol', coverArt: ['covers', 'parchis'] },
  domino: { cats: ['clasicos'], kw: 'fichas doble seis tradicional mesa', coverArt: ['covers', 'domino'] },
  oca: { cats: ['clasicos'], kw: 'tablero dado carrera espiral tradicional', coverArt: ['covers', 'oca'] },
  continental: { cats: ['cartas', 'clasicos'], kw: 'rummy trios escaleras 7 rondas baraja', coverArt: ['covers', 'continental'] },
  kaboom: { cats: ['cartas', 'party', 'estrategia'], kw: 'kaboom universe dinosaurios alienigenas ovnis meteoritos dado d12 rescate kredits cartas', coverArt: ['covers', 'kaboom'] },
  impostor: { cats: ['party', 'deduccion'], kw: 'palabra secreta infiltrado votacion social', coverArt: ['covers', 'impostor'] },
  sevenwonders: { cats: ['estrategia', 'cartas'], kw: 'maravillas draft eras civilizacion ciencia ejercito', coverArt: ['sevenwonders', 'w_babylon'] },
  citadels: { cats: ['estrategia', 'cartas', 'deduccion'], kw: 'roles ocultos distritos rey asesino ladron medieval', coverArt: ['citadels', 'd_castle'] }
};

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMinDuration(label) {
  const m = String(label || '').match(/(\d+)/);
  return m ? Number(m[1]) : 30;
}

function saveFavoriteGames() {
  safeSet('tag_favorite_games', JSON.stringify(Array.from(appState.favoriteGames)));
}

function toggleFavoriteGame(gameId) {
  if (appState.favoriteGames.has(gameId)) {
    appState.favoriteGames.delete(gameId);
  } else {
    appState.favoriteGames.add(gameId);
  }
  saveFavoriteGames();
  renderHomeGrid();
}

function matchesHomeFilter(game, category, queryTokens) {
  const meta = HOME_GAME_META[game.id] || { cats: [], kw: '' };
  if (category === 'favorites') {
    if (!appState.favoriteGames.has(game.id)) return false;
  } else if (category !== 'all') {
    if (!meta.cats.includes(category)) return false;
  }

  if (queryTokens.length > 0) {
    const haystack = normalizeSearchText(
      `${game.name} ${game.tagline} ${game.badge} ${game.playersLabel} ${game.durationLabel} ${game.id} ${meta.kw}`
    );
    for (const tok of queryTokens) {
      if (!haystack.includes(tok)) return false;
    }
  }
  return true;
}

function getFilteredSortedGames() {
  const stats = appState.latestStats;
  const queryNorm = normalizeSearchText(appState.homeQuery);
  const queryTokens = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];
  const base = getSortedGamesList(appState.homeSort === 'za' ? 'za' : 'az');
  const filtered = base.filter((g) => matchesHomeFilter(g, appState.homeCategory, queryTokens));

  if (appState.homeSort === 'live') {
    filtered.sort((a, b) => {
      const la = stats?.byGame?.[a.id] || 0;
      const lb = stats?.byGame?.[b.id] || 0;
      if (lb !== la) return lb - la;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true });
    });
  } else if (appState.homeSort === 'fast') {
    filtered.sort((a, b) => {
      const da = parseMinDuration(a.durationLabel);
      const db = parseMinDuration(b.durationLabel);
      if (da !== db) return da - db;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true });
    });
  }

  return filtered;
}

function renderHomeFilterPills() {
  if (!homeFilterPills) return;
  const allGames = Object.values(GAMES_REGISTRY);
  const queryNorm = normalizeSearchText(appState.homeQuery);
  const queryTokens = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];

  homeFilterPills.innerHTML = '';
  for (const f of HOME_FILTERS) {
    const cnt = allGames.filter((g) => matchesHomeFilter(g, f.id, queryTokens)).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.setAttribute('aria-selected', String(appState.homeCategory === f.id));
    btn.className = `home-filter-pill ${appState.homeCategory === f.id ? 'active' : ''}`;
    btn.innerHTML = `<span>${f.label}</span><span class="pill-cnt">${cnt}</span>`;
    btn.addEventListener('click', () => {
      appState.homeCategory = f.id;
      renderHomeGrid();
    });
    homeFilterPills.appendChild(btn);
  }
}

function renderHomeGrid() {
  const stats = appState.latestStats;
  const totalOnline = stats?.totalPlayers || 0;
  const gameCount = Object.keys(GAMES_REGISTRY).length;
  homeOnlinePill.textContent = stats
    ? `🟢 ${totalOnline} jugadores en línea · ${gameCount} juegos 3D`
    : '⏳ Conectando con Tabletop Ander Games...';

  if (homeSearchClear) {
    homeSearchClear.classList.toggle('hidden', !appState.homeQuery);
  }

  renderHomeFilterPills();

  const visibleGames = getFilteredSortedGames();
  if (homeResultsCount) {
    const sortLabels = { az: 'A–Z', za: 'Z–A', live: 'Jugando ahora', fast: 'Más rápidos' };
    const sortTxt = sortLabels[appState.homeSort] || 'A–Z';
    homeResultsCount.textContent =
      visibleGames.length === gameCount
        ? `${gameCount} juegos · ${sortTxt}`
        : `Mostrando ${visibleGames.length} de ${gameCount} · ${sortTxt}`;
  }

  gamesGrid.innerHTML = '';

  if (visibleGames.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'home-empty-state';
    const isFavEmpty = appState.homeCategory === 'favorites' && appState.favoriteGames.size === 0;
    empty.innerHTML = `
      <div class="home-empty-icon">${isFavEmpty ? '⭐' : '🔍'}</div>
      <h3>${isFavEmpty ? 'Aún no tienes juegos favoritos' : 'No encontramos juegos con ese filtro'}</h3>
      <p>${
        isFavEmpty
          ? 'Pulsa la estrella ☆ en cualquier juego para guardarlo aquí y tenerlo siempre a mano.'
          : 'Prueba con otro nombre, mecánica (cartas, dados, cooperativo) o limpia los filtros activos.'
      }</p>
      <button type="button" class="btn-secondary" id="btn-home-reset-filters">🔄 Mostrar los ${gameCount} juegos</button>
    `;
    empty.querySelector('#btn-home-reset-filters')?.addEventListener('click', () => {
      appState.homeQuery = '';
      appState.homeCategory = 'all';
      if (homeSearchInput) homeSearchInput.value = '';
      renderHomeGrid();
      homeSearchInput?.focus();
    });
    gamesGrid.appendChild(empty);
    return;
  }

  for (const game of visibleGames) {
    const count = stats?.byGame?.[game.id] || 0;
    const meta = HOME_GAME_META[game.id] || {};
    const coverUrl = meta.cover || (meta.coverArt ? getGameArtUrl(meta.coverArt[0], meta.coverArt[1]) : null);
    const isFav = appState.favoriteGames.has(game.id);
    const bannerStyle = coverUrl
      ? `background-color:${game.accent};background-image:linear-gradient(125deg, rgba(8,12,24,0.72) 0%, rgba(8,12,24,0.34) 55%, rgba(8,12,24,0.72) 100%), url('${coverUrl}');`
      : `background:${game.gradient};`;

    const card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.className = 'game-tile';
    card.style.setProperty('--tile-accent', game.accent);
    card.style.setProperty('--tile-gradient', game.gradient);
    card.innerHTML = `
      <div class="game-tile-banner${coverUrl ? ' has-cover' : ''}" style="${bannerStyle}">
        <span class="game-tile-icon">${game.icon}</span>
        <div class="game-tile-banner-right">
          <span class="game-tile-badge">${game.badge}</span>
          <button type="button" class="game-tile-fav-btn ${isFav ? 'is-fav' : ''}" title="${isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}" aria-label="${isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${isFav ? '★' : '☆'}</button>
        </div>
      </div>
      <h3>${game.name}</h3>
      <p title="${game.tagline.replace(/"/g, '&quot;')}">${game.tagline}</p>
      <div class="game-tile-meta">
        <span>👥 ${game.playersLabel}</span>
        <span>⏱️ ${game.durationLabel}</span>
        <span class="${count > 0 ? 'has-live' : ''}">🟢 ${count} jugando</span>
      </div>
      <div class="game-tile-footer">
        <button type="button" class="game-tile-rules-btn" title="Ver instrucciones de ${game.name}">📖 Reglas</button>
        <div class="game-tile-cta" style="background:${game.gradient}">Jugar →</div>
      </div>
    `;
    const favBtn = card.querySelector('.game-tile-fav-btn');
    favBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavoriteGame(game.id);
    });
    const rulesBtn = card.querySelector('.game-tile-rules-btn');
    rulesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRulesModal(game.id);
    });
    card.addEventListener('mouseenter', () => {
      appState.previewGame = game.id;
    });
    card.addEventListener('focus', () => {
      appState.previewGame = game.id;
    });
    card.addEventListener('click', () => selectGameForLobby(game.id));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectGameForLobby(game.id);
      }
    });
    gamesGrid.appendChild(card);
  }

  // Future games teaser card (shown only when viewing the full unfiltered catalog)
  if (!appState.homeQuery && appState.homeCategory === 'all') {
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
}

function initHomePortalControls() {
  if (homeSearchInput) {
    homeSearchInput.addEventListener('input', () => {
      appState.homeQuery = homeSearchInput.value;
      renderHomeGrid();
    });
    homeSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        appState.homeQuery = '';
        homeSearchInput.value = '';
        renderHomeGrid();
        homeSearchInput.blur();
      } else if (e.key === 'Enter') {
        const list = getFilteredSortedGames();
        if (list.length === 1) {
          selectGameForLobby(list[0].id);
        }
      }
    });
  }

  homeSearchClear?.addEventListener('click', () => {
    appState.homeQuery = '';
    if (homeSearchInput) {
      homeSearchInput.value = '';
      homeSearchInput.focus();
    }
    renderHomeGrid();
  });

  homeSortSelect?.addEventListener('change', () => {
    appState.homeSort = homeSortSelect.value || 'az';
    renderHomeGrid();
  });

  btnHomeRandom?.addEventListener('click', () => {
    const pool = getFilteredSortedGames();
    const candidates = pool.length > 0 ? pool : getSortedGamesList('az');
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (pick) {
      showToast(`🎲 Elegido al azar: ${pick.icon} ${pick.name}`, 'info');
      selectGameForLobby(pick.id);
    }
  });

  // Press "/" on home portal to jump right into search
  window.addEventListener('keydown', (e) => {
    if (appState.screen !== 'home') return;
    const rulesOpen = !document.getElementById('rules-modal')?.classList.contains('hidden');
    if (rulesOpen) return;
    const tag = document.activeElement?.tagName;
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      e.preventDefault();
      homeSearchInput?.focus();
    }
  });
}

function renderPublicRooms(stats) {
  if (!stats) return;
  const count = stats.byGame?.[appState.selectedGame] || 0;
  lobbyOnlineInfo.textContent = `${count} jugadores en ${GAMES_REGISTRY[appState.selectedGame].name} · Listo para jugar`;

  const visibleRooms = (stats.publicRooms || []).filter(
    (r) => r.gameType === appState.selectedGame && r.humans > 0 && (r.canJoin || r.canSpectate)
  );
  if (visibleRooms.length === 0) {
    publicRoomsBox.classList.add('hidden');
    return;
  }

  publicRoomsBox.classList.remove('hidden');
  publicRoomsList.innerHTML = '';
  for (const r of visibleRooms) {
    const row = document.createElement('div');
    row.className = 'room-join-row';
    const seatCap = r.targetSeats || r.maxPlayers;
    const modeTag = r.modeLabel ? ` · ${r.modeLabel}` : '';
    const specTag = r.spectatorCount > 0 ? ` · 👁️${r.spectatorCount}` : '';
    const statusLabel =
      r.phase === 'lobby'
        ? `Esperando (${r.humans}/${seatCap})${modeTag}`
        : `En juego (${r.humans}/${seatCap} humanos)${modeTag}${specTag}`;
    const info = document.createElement('span');
    info.innerHTML = `<strong>${r.id}</strong> · ${statusLabel}`;
    row.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'room-join-actions';
    if (r.canJoin) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Unirse';
      btn.addEventListener('click', () => joinSpecificRoom(r.id, false));
      actions.appendChild(btn);
    }
    if (r.canSpectate || r.phase !== 'lobby') {
      const btnSpec = document.createElement('button');
      btnSpec.type = 'button';
      btnSpec.className = 'btn-room-spectate';
      btnSpec.textContent = '👁️ Ver';
      btnSpec.title = 'Entrar como espectador';
      btnSpec.addEventListener('click', () => joinSpecificRoom(r.id, true));
      actions.appendChild(btnSpec);
    }
    row.appendChild(actions);
    publicRoomsList.appendChild(row);
  }
}

function joinSpecificRoom(roomCode, spectate = false) {
  lobbyError.classList.add('hidden');
  const name = inputName.value.trim() || 'Jugador';
  safeSet('tag_name', name);
  const sent = client.send({
    type: 'join',
    gameType: inferGameTypeFromRoomCode(roomCode) || appState.selectedGame,
    mode: spectate ? 'spectate' : 'private',
    roomCode: String(roomCode).trim().toUpperCase(),
    name,
    color: appState.selectedColor,
    sessionToken: appState.sessionToken,
    spectate: Boolean(spectate)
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
      appState.isSpectator = Boolean(msg.spectator || msg.state?.isSpectator);
      appState.topDownActive = false;
      appState.savedCameraPhi = null;
      appState.wasMyTurn = false;
      btnCamTopdown?.classList.remove('active');

      homeOverlay.classList.add('hidden');
      lobbyOverlay.classList.add('hidden');
      lobbyError.classList.add('hidden');

      syncActive3DScene(msg.state);
      if (appState.selectedGame !== 'machikoro2') {
        if (cameraCtrl) {
          const preset = getDefaultCameraPreset(appState.selectedGame);
          cameraCtrl.desiredTarget.set(0, 0, preset.targetZ);
          cameraCtrl.desiredDistance = preset.distance;
          cameraCtrl.desiredPhi = preset.phi;
          cameraCtrl.desiredTheta = 0;
        }
      } else {
        cameraCtrl?.focusTable(Math.max(0, msg.seatIndex));
      }

      processEvents(msg.events);
      renderAll();
      if (appState.isSpectator) showToast(`👁️ Estás viendo la mesa ${msg.roomId} en modo espectador`);
      else if (msg.rejoined) showToast(`✅ Reconectado a la mesa ${msg.roomId}`);
    } else if (msg.type === 'state') {
      appState.game = msg.state;
      appState.isSpectator = Boolean(msg.state?.isSpectator);
      const me = getMe();
      if (me) appState.mySeatIndex = me.seatIndex;
      syncActive3DScene(msg.state);
      processEvents(msg.events);
      renderAll();
    } else if (msg.type === 'kicked') {
      openHomePortal(false);
      if (msg.stats) appState.latestStats = msg.stats;
      renderHomeGrid();
      showToast(msg.text || 'El anfitrión te ha retirado de la mesa.', 'error');
    } else if (msg.type === 'room_switched') {
      const nextType = msg.gameType || msg.state?.gameType || 'machikoro2';
      const nextDef = GAMES_REGISTRY[nextType] || GAMES_REGISTRY.machikoro2;
      hitsterAudio.stop();
      extraUIMod?.resetExtraUI();
      appState.selectedGame = nextType;
      appState.previewGame = nextType;
      appState.mySeatIndex = msg.seatIndex;
      appState.roomId = msg.roomId || appState.roomId;
      appState.game = msg.state;
      appState.isSpectator = Boolean(msg.spectator || msg.state?.isSpectator);
      appState.topDownActive = false;
      appState.savedCameraPhi = null;
      appState.wasMyTurn = false;
      appState.victoryConfettiFired = false;
      clearTitleBlink();
      btnCamTopdown?.classList.remove('active');
      switchGameModal?.classList.add('hidden');
      victoryModal.classList.add('hidden');

      requestSceneForGame(nextType);
      syncActive3DScene(msg.state);
      if (nextType !== 'machikoro2') {
        if (cameraCtrl) {
          const preset = getDefaultCameraPreset(nextType);
          cameraCtrl.desiredTarget.set(0, 0, preset.targetZ);
          cameraCtrl.desiredDistance = preset.distance;
          cameraCtrl.desiredPhi = preset.phi;
          cameraCtrl.desiredTheta = 0;
        }
      } else {
        cameraCtrl?.focusTable(Math.max(0, msg.seatIndex));
      }
      processEvents(msg.events);
      renderAll();
      sfx.playAlert();
      showToast(`🎲 Noche de Juegos: ¡la mesa cambió a ${nextDef.icon} ${nextDef.name}!`);
    } else if (msg.type === 'reaction') {
      spawnTableReaction(msg);
    } else if (msg.type === 'chat' && appState.game) {
      appState.game.chat.push(msg.message);
      renderLogAndChat();
    }
  }
});
const rawClientSend = client.send.bind(client);
client.send = (payload) => {
  playActionSfx(payload?.type);
  return rawClientSend(payload);
};
client.connect();

function syncActive3DScene(gameState) {
  if (!gameState) return;
  requestSceneForGame(gameState.gameType);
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
  } else if (gameState.gameType === 'deadofwinter') {
    dowScene?.syncState(gameState);
  } else if (gameState.gameType === 'catan') {
    catanScene?.syncState(gameState, appState.catanBuildMode, isMyTurn());
  } else if (gameState.gameType === 'iberia') {
    iberiaScene?.syncState(gameState);
  } else if (gameState.gameType === 'kingoftokyo') {
    tokyoScene?.syncState(gameState);
  } else if (EXTRA_GAME_TYPES.includes(gameState.gameType)) {
    extraScene?.syncState(gameState);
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
    dowCrossroadModal.classList.add('hidden');
    iberiaTicketsModal.classList.add('hidden');
    kotYieldModal.classList.add('hidden');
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
  const isDow = g.gameType === 'deadofwinter';
  const isCatan = g.gameType === 'catan';
  const isIberia = g.gameType === 'iberia';
  const isKot = g.gameType === 'kingoftokyo';
  const isExtra = EXTRA_GAME_TYPES.includes(g.gameType);
  const isMK = !isTrio && !isFuji && !isTavern && !isPets && !isCamel && !isDow && !isCatan && !isIberia && !isKot && !isExtra;

  marketDock.classList.toggle('hidden', !isMK);
  globalLandmarksStrip.classList.toggle('hidden', !isMK);
  trioDock.classList.toggle('hidden', !isTrio);
  trioRevealsStrip.classList.toggle('hidden', !isTrio);
  fujiDock.classList.toggle('hidden', !isFuji);
  fujiStatusStrip.classList.toggle('hidden', !isFuji && !isTavern && !isPets && !isCamel && !isDow && !isCatan && !isIberia && !isKot && !isExtra);
  tavernDock.classList.toggle('hidden', !isTavern);
  petsDock.classList.toggle('hidden', !isPets);
  camelDock.classList.toggle('hidden', !isCamel);
  dowDock.classList.toggle('hidden', !isDow);
  catanDock.classList.toggle('hidden', !isCatan);
  iberiaDock.classList.toggle('hidden', !isIberia);
  kotDock.classList.toggle('hidden', !isKot);
  extraDock.classList.toggle('hidden', !isExtra);
  actionBar.classList.toggle('hidden', !isMK && !isTavern && !isPets && !isCamel && !isDow && !isCatan && !isIberia && !isKot && !isExtra);

  if (!isTavern) tavernEventModal.classList.add('hidden');
  if (!isPets) petsTargetModal.classList.add('hidden');
  if (!isDow) dowCrossroadModal.classList.add('hidden');
  if (!isIberia) iberiaTicketsModal.classList.add('hidden');
  if (!isKot) kotYieldModal.classList.add('hidden');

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
  } else if (isDow) {
    swapModal.classList.add('hidden');
    renderDeadOfWinterHUD();
  } else if (isCatan) {
    swapModal.classList.add('hidden');
    renderCatanHUD();
  } else if (isIberia) {
    swapModal.classList.add('hidden');
    renderIberiaHUD();
  } else if (isKot) {
    swapModal.classList.add('hidden');
    renderTokyoHUD();
  } else if (isExtra) {
    swapModal.classList.add('hidden');
    const uiMod = ensureExtraUI(() => {
      if (appState.game && appState.game.gameType === g.gameType) renderAll();
    });
    if (uiMod) {
      uiMod.renderExtraGameHUD({
        game: g,
        me: getMe(),
        isMyTurn: isMyTurn(),
        els: { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockTabs, extraDockContent },
        send: (payload) => client.send(payload),
        showToast,
        rerender: () => renderAll(),
        openCardPreview: openGenericCardPreviewModal
      });
    } else {
      turnBanner.textContent = '⏳ Cargando tablero y cartas del juego...';
      extraDockContent.innerHTML = '<div style="padding:14px;color:#94a3b8;font-size:13px;">⏳ Cargando interfaz...</div>';
    }
  } else {
    renderMachiKoroHUD();
  }

  enhanceTurnBannerMeta();
  checkTurnNotification();
  renderLogAndChat();
  renderVictoryModal();
  syncActionBarOffset();
}

function syncActionBarOffset() {
  if (!actionBar) return;
  requestAnimationFrame(() => {
    const visibleDock = document.querySelector('#hud footer.hud-bottom:not(.hidden)');
    if (!visibleDock) {
      actionBar.style.bottom = '';
      return;
    }
    const h = Math.ceil(visibleDock.getBoundingClientRect().height);
    if (h > 0) {
      actionBar.style.bottom = `calc(${h + 18}px + var(--safe-bottom))`;
    }
  });
}

window.addEventListener('resize', syncActionBarOffset);

// =========================================================================
// KING OF TOKYO HUD RENDERER
// =========================================================================
function renderTokyoHUD() {
  const g = appState.game;
  const me = getMe();
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();

  // 1. Top Kaiju Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const tokyoBadge =
      p.inTokyo === 'city'
        ? '<span style="background:#dc2626;color:#fff;padding:1px 5px;border-radius:6px;font-size:10px;font-weight:700;">🗼 CITY</span>'
        : p.inTokyo === 'bay'
          ? '<span style="background:#0284c7;color:#fff;padding:1px 5px;border-radius:6px;font-size:10px;font-weight:700;">🌊 BAY</span>'
          : '';
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    chip.style.opacity = p.alive ? '1' : '0.42';
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.monster?.emoji || '🦖'} ${p.name}${isMe ? ' (Tú)' : ''} ${tokyoBadge}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#fde047">⭐ ${p.vp}/${g.targetVP || TOKYO_TARGET_VP}</span>
        <span style="color:${p.hp <= 3 ? '#f87171' : '#fb7185'}">${p.alive ? `❤️ ${p.hp}/${p.maxHp}` : '💀 KO'}</span>
        <span style="color:#4ade80">⚡ ${p.energy}</span>
      </div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  const myYieldPrompt = (g.pendingYields || []).find((y) => g.players[y.seatIndex]?.id === appState.myPlayerId);
  if (g.phase === 'finished') {
    turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  } else if (myYieldPrompt) {
    turnBanner.innerHTML = `<strong>🗼 ¡Te han atacado en Tokio!</strong> · Elige si aguantas o abandonas`;
  } else if (g.phase === 'yield_decision') {
    const waitNames = (g.pendingYields || []).map((y) => g.players[y.seatIndex]?.name).filter(Boolean).join(', ');
    turnBanner.innerHTML = `<span>⏳ Esperando decisión de Tokio de <strong>${waitNames}</strong>...</span>`;
  } else if (mine && g.phase === 'rolling') {
    if (g.rollsUsed === 0) {
      turnBanner.innerHTML = `<strong>🎲 ¡Tu turno (${me?.monster?.name || 'Kaiju'})!</strong> · Lanza los dados para atacar Tokio`;
    } else if (g.rollsUsed < g.maxRolls) {
      turnBanner.innerHTML = `<strong>🎲 Tirada ${g.rollsUsed}/${g.maxRolls}</strong> · Toca dados para bloquearlos, relanza o resuelve`;
    } else {
      turnBanner.innerHTML = `<strong>⚡ Tirada final (${g.rollsUsed}/${g.maxRolls})</strong> · Pulsa Resolver Dados`;
    }
  } else if (mine && g.phase === 'buy') {
    turnBanner.innerHTML = `<strong>⚡ Fase de Poderes</strong> · Tienes <b style="color:#4ade80">${me?.energy || 0}⚡</b> para comprar cartas o terminar turno`;
  } else if (active) {
    turnBanner.innerHTML = `<span>${active.monster?.emoji || '🦖'} Turno de <strong>${active.name}</strong> (${g.phase === 'buy' ? 'comprando poderes' : 'tirando dados'})...</span>`;
  }

  // 3. Tokyo City / Tokyo Bay Status Strip
  const cityKing = g.players.find((p) => p.alive && p.inTokyo === 'city');
  const bayKing = g.players.find((p) => p.alive && p.inTokyo === 'bay');
  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:#22c55e;gap:10px;">
      <span>🗼 <b>Tokyo City:</b> ${cityKing ? `${cityKing.monster.emoji} ${cityKing.name}` : '<i style="color:#94a3b8">Vacía</i>'}</span>
      ${g.bayActive ? `<span style="color:#64748b">|</span><span>🌊 <b>Bahía:</b> ${bayKing ? `${bayKing.monster.emoji} ${bayKing.name}` : '<i style="color:#94a3b8">Vacía</i>'}</span>` : ''}
      <span style="color:#64748b">|</span>
      <span>🃏 Mazo: ${g.deckCount}</span>
    </div>
  `;

  // 4. Floating Action Bar
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.kotDockCollapsed);

  if (mine && g.phase === 'rolling') {
    actionBar.classList.remove('hidden');
    if (g.rollsUsed === 0) {
      const btnRoll = document.createElement('button');
      btnRoll.className = 'act-btn act-roll-2';
      btnRoll.textContent = '🎲 Lanzar Dados (1/' + g.maxRolls + ')';
      btnRoll.addEventListener('click', () => client.send({ type: 'kot_roll' }));
      actionBar.appendChild(btnRoll);
    } else {
      if (g.rollsUsed < g.maxRolls) {
        const hasUnkept = (g.dice || []).some((d) => !d.kept);
        const btnReroll = document.createElement('button');
        btnReroll.className = 'act-btn act-roll-1';
        btnReroll.disabled = !hasUnkept;
        btnReroll.style.opacity = hasUnkept ? '1' : '0.45';
        btnReroll.textContent = `🔄 Relanzar Libres (${g.rollsUsed + 1}/${g.maxRolls})`;
        btnReroll.addEventListener('click', () => client.send({ type: 'kot_roll' }));
        actionBar.appendChild(btnReroll);
      }
      const btnResolve = document.createElement('button');
      btnResolve.className = 'act-btn act-roll-2';
      btnResolve.textContent = '⚡ Resolver Dados';
      btnResolve.addEventListener('click', () => client.send({ type: 'kot_resolve' }));
      actionBar.appendChild(btnResolve);
    }
  } else if (mine && g.phase === 'buy') {
    actionBar.classList.remove('hidden');
    if ((me?.energy || 0) >= 2) {
      const btnSweep = document.createElement('button');
      btnSweep.className = 'act-btn act-roll-1';
      btnSweep.textContent = '🔄 Renovar Mercado (-2⚡)';
      btnSweep.addEventListener('click', () => client.send({ type: 'kot_sweep' }));
      actionBar.appendChild(btnSweep);
    }
    const btnEnd = document.createElement('button');
    btnEnd.className = 'act-btn act-pass';
    btnEnd.textContent = g.extraTurnQueued ? '🔥 Terminar e iniciar Turno Extra' : '✅ Terminar Turno';
    btnEnd.addEventListener('click', () => client.send({ type: 'kot_end_turn' }));
    actionBar.appendChild(btnEnd);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Yield Tokyo Modal
  if (myYieldPrompt && g.phase === 'yield_decision') {
    kotYieldModal.classList.remove('hidden');
    const attacker = g.players[myYieldPrompt.attackerSeat];
    const hasJets = myYieldPrompt.pendingDamageIfStay > 0;
    const zoneLabel = myYieldPrompt.zone === 'bay' ? 'la Bahía de Tokio 🌊' : 'Tokyo City 🗼';
    kotYieldDesc.innerHTML = hasJets
      ? `<b>${attacker?.name || 'Un rival'}</b> te ha golpeado en ${zoneLabel} por <b style="color:#f87171">${myYieldPrompt.pendingDamageIfStay} daño</b>. Con <b>🚀 Propulsores Jet</b>, si abandonas Tokio ¡evitarás todo el daño! (Vida actual: <b>${me?.hp}/${me?.maxHp} ❤️</b>)`
      : `<b>${attacker?.name || 'Un rival'}</b> te ha dañado en ${zoneLabel}. Te quedan <b style="color:${(me?.hp || 0) <= 4 ? '#f87171' : '#4ade80'}">${me?.hp}/${me?.maxHp} ❤️</b>. ¿Aguantas el trono o sales para curarte?`;
  } else {
    kotYieldModal.classList.add('hidden');
  }

  // 6. Bottom Dock Badges & Content
  const bRolls = document.getElementById('badge-kot-rolls');
  if (bRolls) bRolls.textContent = g.phase === 'rolling' ? `(${g.rollsUsed}/${g.maxRolls})` : '';
  const bEnergy = document.getElementById('badge-kot-energy');
  if (bEnergy) bEnergy.textContent = `(${me?.energy || 0}⚡)`;

  // Auto-switch dock tab smoothly when entering Buy phase on my turn (unless user chose monsters)
  if (mine && g.phase === 'buy' && appState.kotDockTab === 'dice') {
    appState.kotDockTab = 'market';
    document.querySelectorAll('.dock-tab[data-kot-tab]').forEach((t) => {
      t.classList.toggle('active', t.dataset.kotTab === 'market');
    });
  } else if (mine && g.phase === 'rolling' && g.rollsUsed === 0 && appState.kotDockTab === 'market') {
    appState.kotDockTab = 'dice';
    document.querySelectorAll('.dock-tab[data-kot-tab]').forEach((t) => {
      t.classList.toggle('active', t.dataset.kotTab === 'dice');
    });
  }

  kotDockContent.classList.toggle('hidden', appState.kotDockCollapsed);
  if (appState.kotDockCollapsed) return;
  kotDockContent.innerHTML = '';

  if (appState.kotDockTab === 'dice') {
    const dice = g.dice || [];
    if (dice.length === 0) {
      kotDockContent.innerHTML = `<div style="padding:14px;color:#cbd5e1;font-size:13px;">${
        mine && g.phase === 'rolling'
          ? '🎲 Pulsa <b>Lanzar Dados</b> arriba para empezar tu turno de Kaiju (3 tiradas, bloquea los dados que quieras conservar).'
          : `Esperando la tirada de <b>${active?.name || 'el Kaiju activo'}</b>...`
      }</div>`;
    } else {
      const canToggle = mine && g.phase === 'rolling' && g.rollsUsed > 0 && g.rollsUsed < g.maxRolls;
      dice.forEach((d, idx) => {
        const info = TOKYO_FACE_INFO[d.face] || TOKYO_FACE_INFO['1'];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `kot-die-card ${d.kept ? 'kept' : ''} ${canToggle ? 'clickable' : ''}`;
        btn.style.borderColor = d.kept ? '#4ade80' : 'rgba(148,163,184,0.3)';
        btn.innerHTML = `
          <div class="kot-die-lock">${d.kept ? '🔒 GUARDADO' : canToggle ? '👆 Tocar' : '🎲'}</div>
          <div class="kot-die-face" style="color:${info.color}">${info.icon}</div>
          <div class="kot-die-label">${info.label}</div>
        `;
        btn.title = info.desc;
        if (canToggle) {
          btn.addEventListener('click', () => client.send({ type: 'kot_toggle_keep', dieIndex: idx }));
        }
        kotDockContent.appendChild(btn);
      });
    }
  } else if (appState.kotDockTab === 'market') {
    (g.market || []).forEach((card, idx) => {
      const canBuy = mine && g.phase === 'buy' && (me?.energy || 0) >= card.cost;
      const isKeep = card.type === 'keep';
      const artUrl = getGameArtUrl('tokyo', card.id);
      const accent = canBuy ? '#4ade80' : isKeep ? '#a855f7' : '#f59e0b';
      const artHtml = artUrl
        ? `<div class="pets-card-art-wrap" style="border-bottom-color:${accent};">
            <img class="pets-card-art-img" src="${artUrl}" alt="${card.name}" loading="lazy" />
            <span class="pets-zoom-btn" data-kot-zoom="1" title="Ver ilustración en grande">🔍</span>
          </div>`
        : '';
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `mk-card ${canBuy ? 'can-buy' : ''}`;
      el.style.width = '210px';
      el.style.borderColor = accent;
      el.innerHTML = `
        <div class="mk-card-head" style="background:${isKeep ? '#4c1d95' : '#78350f'};">
          <span>${card.icon} ${isKeep ? 'PERMANENTE' : 'DESCARTAR'}</span>
          <span style="color:#4ade80;font-weight:800;">⚡ ${card.cost}</span>
        </div>
        ${artHtml}
        <div class="mk-card-body">
          <div class="mk-card-title">${card.name}</div>
          <div style="font-size:11px;color:#cbd5e1;line-height:1.35;margin-top:4px;text-align:left;">${card.desc}</div>
          <div class="mk-card-foot" style="margin-top:6px;">
            <span style="color:${canBuy ? '#4ade80' : '#94a3b8'};font-weight:700;">
              ${canBuy ? '⚡ Comprar ahora' : mine && g.phase === 'buy' ? `Faltan ${card.cost - (me?.energy || 0)}⚡` : 'Disponible en fase Compra'}
            </span>
          </div>
        </div>
      `;
      const zBtn = el.querySelector('[data-kot-zoom]');
      if (zBtn) {
        zBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          openGenericCardPreviewModal({
            badge: `KING OF TOKYO · ${isKeep ? 'PERMANENTE' : 'DESCARTAR'}`,
            pill: `⚡ ${card.cost}`,
            title: `${card.icon} ${card.name}`,
            desc: card.desc,
            footerLeft: isKeep ? '⚡ Poder Permanente' : '💥 Efecto Inmediato',
            artUrl,
            accent,
            bg: isKeep ? '#2e1065' : '#451a03',
            emoji: card.icon
          });
        });
      }
      if (canBuy) {
        el.addEventListener('click', () => client.send({ type: 'kot_buy', marketIndex: idx }));
      }
      kotDockContent.appendChild(el);
    });
  } else {
    // Kaiju Roster & Purchased Keep Cards
    g.players.forEach((p) => {
      const mArtUrl = p.monster?.id ? getGameArtUrl('tokyo', `monster_${p.monster.id}`) : null;
      const mArtHtml = mArtUrl
        ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${p.color};">
            <img class="pets-card-art-img" src="${mArtUrl}" alt="${p.monster.name}" loading="lazy" />
            <span class="pets-zoom-btn" data-kot-mzoom="1" title="Ver Kaiju en grande">🔍</span>
          </div>`
        : '';
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.width = '225px';
      el.style.borderColor = p.alive ? p.color : '#475569';
      el.style.opacity = p.alive ? '1' : '0.5';
      const cardsHtml =
        (p.cards || []).length > 0
          ? p.cards
              .map((c) => `<div style="font-size:11px;color:#e9d5ff;margin-top:3px;" title="${c.desc}">${c.icon} <b>${c.name}</b></div>`)
              .join('')
          : '<div style="font-size:11px;color:#64748b;margin-top:4px;">Sin poderes permanentes aún</div>';
      el.innerHTML = `
        <div class="mk-card-head" style="background:rgba(15,23,42,0.92);border-bottom:2px solid ${p.color};">
          <span>${p.monster?.emoji || '🦖'} ${p.name}</span>
          <span>${p.inTokyo === 'city' ? '🗼' : p.inTokyo === 'bay' ? '🌊' : p.alive ? '🌍' : '💀'}</span>
        </div>
        ${mArtHtml}
        <div class="mk-card-body" style="text-align:left;">
          <div style="display:flex;gap:10px;font-size:12px;font-weight:700;margin-bottom:4px;">
            <span style="color:#fde047">⭐ ${p.vp}/20</span>
            <span style="color:#fb7185">❤️ ${p.hp}/${p.maxHp}</span>
            <span style="color:#4ade80">⚡ ${p.energy}</span>
          </div>
          ${cardsHtml}
        </div>
      `;
      const mzBtn = el.querySelector('[data-kot-mzoom]');
      if (mzBtn && p.monster) {
        mzBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          openGenericCardPreviewModal({
            badge: 'KING OF TOKYO · KAIJU',
            pill: `⭐ ${p.vp}/20`,
            title: `${p.monster.emoji} ${p.monster.name}`,
            desc: p.monster.tagline || `${p.name} controla a ${p.monster.name}.`,
            footerLeft: `❤️ ${p.hp}/${p.maxHp} · ⚡ ${p.energy}`,
            artUrl: mArtUrl,
            accent: p.color,
            bg: '#0f172a',
            emoji: p.monster.emoji
          });
        });
      }
      kotDockContent.appendChild(el);
    });
  }
}

// =========================================================================
// CATÁN HUD RENDERER
// =========================================================================
function renderCatanHUD() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  const mine = isMyTurn();
  const res = g.myResources || {};
  const canAfford = (cost) => Object.entries(cost).every(([r, amt]) => (res[r] || 0) >= amt);

  // Sync 3D targets whenever buildMode or turn changes
  catanScene?.syncState(g, appState.catanBuildMode, mine);

  // 1. Top Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const awards = `${g.longestRoadSeat === p.seatIndex ? '🛣️' : ''}${g.largestArmySeat === p.seatIndex ? '⚔️' : ''}`;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''} ${awards}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#fde047">🏆 ${p.vp}/10 PV</span>
        <span style="color:#cbd5e1">🃏 ${p.resourceCount}</span>
        <span>⚔️ ${p.knightsPlayed}</span>
      </div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (!mine) {
    turnBanner.textContent = `🏝️ Turno de ${active?.name || '...'} colonizando Catán...`;
  } else if (g.phase === 'setup_settlement') {
    turnBanner.textContent = '🏠 ¡TU TURNO! Toca una esfera DORADA en la isla 3D para fundar tu Poblado inicial';
  } else if (g.phase === 'setup_road' || g.phase === 'road_building') {
    turnBanner.textContent = '🛣️ Toca una arista DORADA en la isla 3D para colocar tu Carretera';
  } else if (g.phase === 'roll') {
    turnBanner.textContent = '🎲 ¡TU TURNO! Tira los 2 dados para producir recursos';
  } else if (g.phase === 'move_robber') {
    turnBanner.textContent = '🦹 ¡LADRÓN! Toca cualquier hexágono ROJO en la isla 3D para moverlo y robar';
  } else if (appState.catanBuildMode) {
    const label = appState.catanBuildMode === 'road' ? 'Carretera' : appState.catanBuildMode === 'settlement' ? 'Poblado' : 'Ciudad';
    turnBanner.textContent = `✨ Modo ${label}: toca un punto DORADO en la isla 3D para construir`;
  } else {
    turnBanner.textContent = '🏝️ Fase Principal: construye, comercia en puertos/banca o termina tu turno';
  }

  // 3. Status Strip (Your 5 Resources + Last Roll)
  fujiStatusStrip.classList.remove('hidden');
  const resHtml = CATAN_RESOURCE_IDS.map((r) => `<span>${CATAN_RESOURCES[r].emoji} <b>${res[r] || 0}</b></span>`).join(' ');
  const rollHtml = g.lastRoll ? `<span style="color:#94a3b8">|</span><span>🎲 ${g.lastRoll.d1}+${g.lastRoll.d2}=${g.lastRoll.sum}</span>` : '';
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#22c55e;gap:10px;">${resHtml}${rollHtml}</div>`;

  // 4. Floating Action Bar (Roll Dice / End Turn / Cancel Build)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.catanDockCollapsed);
  if (mine && g.phase === 'roll') {
    actionBar.classList.remove('hidden');
    const bRoll = document.createElement('button');
    bRoll.className = 'act-btn act-roll-2';
    bRoll.textContent = '🎲🎲 Tirar 2 Dados';
    bRoll.addEventListener('click', () => client.send({ type: 'catan_roll' }));
    actionBar.appendChild(bRoll);
  } else if (mine && g.phase === 'main') {
    actionBar.classList.remove('hidden');
    if (appState.catanBuildMode) {
      const bCan = document.createElement('button');
      bCan.className = 'act-btn act-pass';
      bCan.textContent = '✖️ Cancelar modo construcción';
      bCan.addEventListener('click', () => {
        appState.catanBuildMode = null;
        renderCatanHUD();
      });
      actionBar.appendChild(bCan);
    }
    const bEnd = document.createElement('button');
    bEnd.className = 'act-btn act-keep';
    bEnd.textContent = '⏭️ Terminar Turno';
    bEnd.addEventListener('click', () => {
      appState.catanBuildMode = null;
      client.send({ type: 'catan_end_turn' });
    });
    actionBar.appendChild(bEnd);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Bottom Catan Dock
  const badgeDev = document.getElementById('badge-catan-dev');
  if (badgeDev) badgeDev.textContent = `(${(g.myDevCards || []).length + (g.myVpCards || 0)})`;

  catanDockContent.classList.toggle('hidden', appState.catanDockCollapsed);
  if (appState.catanDockCollapsed) return;
  catanDockContent.innerHTML = '';

  if (appState.catanDockTab === 'build') {
    const canMain = mine && g.phase === 'main';
    const items = [
      {
        id: 'road',
        title: '🛣️ Carretera',
        costTxt: '🌲1 🧱1',
        desc: 'Expande tu red (+2 PV con 5+)',
        ok: canMain && canAfford(CATAN_COSTS.road) && (g.validEdges || []).length > 0,
        onClick: () => {
          appState.catanBuildMode = appState.catanBuildMode === 'road' ? null : 'road';
          renderCatanHUD();
        }
      },
      {
        id: 'settlement',
        title: '🏠 Poblado',
        costTxt: '🌲1 🧱1 🐑1 🌾1',
        desc: '+1 PV y produce recursos',
        ok: canMain && canAfford(CATAN_COSTS.settlement) && (g.validVertices || []).length > 0,
        onClick: () => {
          appState.catanBuildMode = appState.catanBuildMode === 'settlement' ? null : 'settlement';
          renderCatanHUD();
        }
      },
      {
        id: 'city',
        title: '🏰 Ciudad',
        costTxt: '🌾2 ⛰️3',
        desc: 'Mejora poblado (+2 PV, doble producción)',
        ok:
          canMain &&
          canAfford(CATAN_COSTS.city) &&
          Object.values(g.vertices || {}).some((v) => v.seatIndex === appState.mySeatIndex && v.type === 'settlement'),
        onClick: () => {
          appState.catanBuildMode = appState.catanBuildMode === 'city' ? null : 'city';
          renderCatanHUD();
        }
      },
      {
        id: 'dev',
        title: `🃏 Desarrollo (${g.devDeckCount})`,
        costTxt: '🐑1 🌾1 ⛰️1',
        desc: 'Caballeros, +1 PV, Monopolio...',
        ok: canMain && canAfford(CATAN_COSTS.dev) && g.devDeckCount > 0,
        onClick: () => client.send({ type: 'catan_buy_dev' })
      }
    ];

    for (const it of items) {
      const activeMode = appState.catanBuildMode === it.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `mk-card ${it.ok ? 'can-buy' : 'disabled'}`;
      b.style.width = '166px';
      if (activeMode) b.style.borderColor = '#facc15';
      b.innerHTML = `
        <div class="mk-card-head" style="background:${activeMode ? '#854d0e' : '#14532d'};border-bottom:2px solid #22c55e;">
          <span>${it.title}</span>
        </div>
        <div class="mk-card-body">
          <div class="mk-card-desc">${it.desc}</div>
          <div class="mk-card-foot">
            <span class="price-tag">${it.costTxt}</span>
            <span style="color:${activeMode ? '#fde047' : it.ok ? '#4ade80' : '#94a3b8'}">${activeMode ? 'Toca 3D' : it.ok ? 'Construir' : 'Falta'}</span>
          </div>
        </div>
      `;
      if (it.ok) b.addEventListener('click', it.onClick);
      catanDockContent.appendChild(b);
    }
  } else if (appState.catanDockTab === 'trade') {
    const ratio = g.myTradeRatios?.[appState.catanTradeGive] || 4;
    const canTrade =
      mine &&
      g.phase === 'main' &&
      appState.catanTradeGive !== appState.catanTradeGet &&
      (res[appState.catanTradeGive] || 0) >= ratio;

    const wrap = document.createElement('div');
    wrap.className = 'trio-rival-ask-card';
    wrap.style.minWidth = '340px';
    wrap.innerHTML = `<div style="font-size:12px;color:#cbd5e1;font-weight:700;">🚢 Comercio Marítimo / Banca (Entregas ${ratio} → Recibes 1):</div>`;

    const rowGive = document.createElement('div');
    rowGive.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;';
    CATAN_RESOURCE_IDS.forEach((r) => {
      const rt = g.myTradeRatios?.[r] || 4;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dock-tab ${appState.catanTradeGive === r ? 'active' : ''}`;
      b.textContent = `Dar ${rt}${CATAN_RESOURCES[r].emoji}`;
      b.addEventListener('click', () => {
        appState.catanTradeGive = r;
        renderCatanHUD();
      });
      rowGive.appendChild(b);
    });

    const rowGet = document.createElement('div');
    rowGet.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;';
    CATAN_RESOURCE_IDS.forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dock-tab ${appState.catanTradeGet === r ? 'active' : ''}`;
      b.textContent = `Recibir 1${CATAN_RESOURCES[r].emoji}`;
      b.addEventListener('click', () => {
        appState.catanTradeGet = r;
        renderCatanHUD();
      });
      rowGet.appendChild(b);
    });

    const bGo = document.createElement('button');
    bGo.type = 'button';
    bGo.className = 'ask-btn low';
    bGo.style.marginTop = '6px';
    bGo.disabled = !canTrade;
    bGo.textContent = `🚢 Cambiar ${ratio}${CATAN_RESOURCES[appState.catanTradeGive].emoji} → 1${CATAN_RESOURCES[appState.catanTradeGet].emoji}`;
    bGo.addEventListener('click', () =>
      client.send({ type: 'catan_trade', giveRes: appState.catanTradeGive, getRes: appState.catanTradeGet })
    );

    wrap.append(rowGive, rowGet, bGo);
    catanDockContent.appendChild(wrap);
  } else {
    const devs = g.myDevCards || [];
    if (g.myVpCards > 0) {
      const vpArt = getGameArtUrl('catan', 'dev_vp');
      const vpEl = document.createElement('div');
      vpEl.className = 'mk-card';
      vpEl.style.width = vpArt ? '168px' : '155px';
      vpEl.innerHTML = `
        <div class="mk-card-head" style="background:#854d0e;"><span>🏛️ +1 PV Secreto</span><span>×${g.myVpCards}</span></div>
        ${vpArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:#facc15;"><img class="pets-card-art-img" src="${vpArt}" alt="Punto de Victoria" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
        <div class="mk-card-body"><div class="mk-card-desc">Ya sumados automáticamente a tu puntuación secreta.</div></div>
      `;
      if (vpArt) {
        vpEl.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openGenericCardPreviewModal({ badge: 'CATÁN · DESARROLLO', pill: '+1 PV', title: '🏛️ Punto de Victoria', desc: 'Sumado automáticamente a tu puntuación secreta.', footerLeft: `Tienes ×${g.myVpCards}`, artUrl: vpArt, accent: '#facc15', bg: '#451a03', emoji: '🏛️' });
        });
      }
      catanDockContent.appendChild(vpEl);
    }
    if (devs.length === 0 && g.myVpCards === 0) {
      catanDockContent.innerHTML = `<div style="padding:14px;color:#94a3b8;font-size:13px;">Aún no tienes Cartas de Desarrollo. Cómpralas por 🐑1 🌾1 ⛰️1.</div>`;
    } else {
      devs.forEach((type) => {
        const def = CATAN_DEV_CARDS[type];
        const canPlay = mine && (g.phase === 'main' || g.phase === 'roll');
        const dArt = getGameArtUrl('catan', `dev_${type}`);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mk-card ${canPlay ? 'can-buy' : 'disabled'}`;
        btn.style.width = dArt ? '174px' : '165px';
        btn.innerHTML = `
          <div class="mk-card-head" style="background:#3b0764;border-bottom:2px solid #c084fc;">
            <span>${def.emoji} ${def.name}</span>
          </div>
          ${dArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:#c084fc;"><img class="pets-card-art-img" src="${dArt}" alt="${def.name}" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
          <div class="mk-card-body">
            <div class="mk-card-desc">${def.desc}</div>
            <div class="mk-card-foot"><span style="color:${canPlay ? '#4ade80' : '#94a3b8'}">${canPlay ? '▶ Jugar' : 'Espera turno'}</span></div>
          </div>
        `;
        if (dArt) {
          btn.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
            e.stopPropagation();
            openGenericCardPreviewModal({ badge: 'CATÁN · DESARROLLO', pill: def.emoji, title: def.name, desc: def.desc, footerLeft: 'Carta de Desarrollo', artUrl: dArt, accent: '#c084fc', bg: '#3b0764', emoji: def.emoji });
          });
        }
        if (canPlay) {
          btn.addEventListener('click', () =>
            client.send({ type: 'catan_play_dev', cardType: type, extraRes: appState.catanTradeGet })
          );
        }
        catanDockContent.appendChild(btn);
      });
    }
  }
}

// =========================================================================
// TICKET TO RIDE: IBERIA HUD RENDERER
// =========================================================================
function renderIberiaHUD() {
  const g = appState.game;
  const active = g.players[g.turnIndex];
  const mine = isMyTurn() && g.phase === 'playing';
  const handCounts = g.myHandCounts || {};
  const myTickets = g.myTickets || [];

  // 1. Top Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span style="color:#fde047">🏆 ${p.score} pts</span>
        <span style="color:#fca5a5">🚂 ${p.trainsLeft}</span>
        <span>🃏 ${p.handCount} · 🎫 ${p.ticketCount}</span>
      </div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (g.phase === 'choose_tickets') {
    turnBanner.textContent = mine || isMyTurn() ? '🎫 Elige al menos 1 Billete de Destino para quedártelo' : `🎫 ${active?.name} elige Billetes de Destino...`;
  } else if (mine) {
    const warn = g.finalRoundActive ? '🔔 ¡ÚLTIMA RONDA! · ' : '';
    turnBanner.textContent =
      g.drawsLeftThisTurn === 1
        ? `${warn}🃏 Elige tu 2.ª carta de vagón (de la estación o del mazo oculto)`
        : `${warn}🚂 ¡TU TURNO! Roba 2 vagones, toca una ruta iluminada en Iberia 3D o roba billetes`;
  } else {
    turnBanner.textContent = `🚂 Turno de ${active?.name || '...'} planificando su ruta ibérica...`;
  }

  // 3. Status Strip (Your Hand by Color)
  fujiStatusStrip.classList.remove('hidden');
  const handHtml = [...IBERIA_NORMAL_COLORS, 'loco']
    .filter((c) => (handCounts[c] || 0) > 0)
    .map((c) => `<span>${IBERIA_TRAIN_COLORS[c].emoji}<b>${handCounts[c]}</b></span>`)
    .join(' ');
  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:#ef4444;gap:9px;">
      <span>Tu mano: ${handHtml || 'Vacía'}</span>
      <span style="color:#94a3b8">|</span>
      <span>🎴 Mazo: ${g.trainDeckCount}</span>
    </div>
  `;

  // 4. Action Bar (Draw 3 Destination Tickets)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.iberiaDockCollapsed);
  if (mine && g.drawsLeftThisTurn === 2 && g.ticketDeckCount > 0) {
    actionBar.classList.remove('hidden');
    const bTix = document.createElement('button');
    bTix.className = 'act-btn act-roll-1';
    bTix.textContent = `🎫 Robar 3 Billetes de Destino (${g.ticketDeckCount})`;
    bTix.addEventListener('click', () => client.send({ type: 'iberia_draw_tickets' }));
    actionBar.appendChild(bTix);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Pending Tickets Choice Modal
  if (g.phase === 'choose_tickets' && (g.pendingTickets || []).length > 0) {
    iberiaTicketsModal.classList.remove('hidden');
    iberiaTicketsChoices.innerHTML = '';
    g.pendingTickets.forEach((t) => {
      const selected = appState.iberiaKeptTickets.has(t.id);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `swap-item ${selected ? 'selected' : ''}`;
      row.style.width = '100%';
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.innerHTML = `<span>${selected ? '✅' : '⬜'} ${IBERIA_CITIES[t.from].name} ↔ ${IBERIA_CITIES[t.to].name}</span><b style="color:#fde047">+${t.points} pts</b>`;
      row.addEventListener('click', () => {
        if (appState.iberiaKeptTickets.has(t.id)) appState.iberiaKeptTickets.delete(t.id);
        else appState.iberiaKeptTickets.add(t.id);
        renderIberiaHUD();
      });
      iberiaTicketsChoices.appendChild(row);
    });
  } else {
    iberiaTicketsModal.classList.add('hidden');
    appState.iberiaKeptTickets.clear();
  }

  // 6. Bottom Iberia Dock
  const claimable = g.claimableRouteIds || [];
  const bRoutes = document.getElementById('badge-iberia-routes');
  if (bRoutes) bRoutes.textContent = `(${claimable.length})`;
  const bTix = document.getElementById('badge-iberia-tickets');
  if (bTix) bTix.textContent = `(${myTickets.length})`;

  iberiaDockContent.classList.toggle('hidden', appState.iberiaDockCollapsed);
  if (appState.iberiaDockCollapsed) return;
  iberiaDockContent.innerHTML = '';

  if (appState.iberiaDockTab === 'station') {
    // 5 Face-up train cards + Blind deck draw button
    (g.faceUpCards || []).forEach((col, idx) => {
      const def = IBERIA_TRAIN_COLORS[col];
      const blockedLoco = col === 'loco' && g.drawsLeftThisTurn < 2;
      const canDraw = mine && !blockedLoco;
      const tArt = getGameArtUrl('iberia', `train_${col}`);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `trio-hand-card ${canDraw ? 'actionable' : ''}`;
      btn.style.background = tArt
        ? `linear-gradient(180deg, rgba(11,17,32,0.52) 0%, rgba(11,17,32,0.88) 100%), url('${tArt}') center/cover`
        : `linear-gradient(155deg, ${def.bg}, #0b1120)`;
      btn.style.borderColor = canDraw ? def.hex : 'rgba(255,255,255,0.18)';
      btn.style.width = tArt ? '118px' : '98px';
      btn.innerHTML = `
        <div style="font-size:11px;font-weight:800;color:#ffffff;text-shadow:0 1px 3px rgba(0,0,0,0.9);">${def.name}</div>
        <div class="trio-card-emoji" style="text-shadow:0 2px 6px rgba(0,0,0,0.85);">${def.emoji}</div>
        <div class="trio-card-spicy" style="background:rgba(15,23,42,0.72);padding:2px 6px;border-radius:6px;">${col === 'loco' ? 'Cuenta ×2' : 'Robar'}</div>
      `;
      if (canDraw) {
        btn.addEventListener('click', () => client.send({ type: 'iberia_draw_card', slotIndex: idx }));
      }
      iberiaDockContent.appendChild(btn);
    });

    const deckBtn = document.createElement('button');
    deckBtn.type = 'button';
    deckBtn.className = `trio-hand-card ${mine && g.trainDeckCount > 0 ? 'actionable' : ''}`;
    deckBtn.style.background = 'linear-gradient(155deg, #334155, #0f172a)';
    deckBtn.style.width = '104px';
    deckBtn.innerHTML = `
      <div style="font-size:11px;font-weight:700;">Mazo Oculto</div>
      <div class="trio-card-emoji">🎴</div>
      <div class="trio-card-spicy">${g.trainDeckCount} cartas</div>
    `;
    if (mine && g.trainDeckCount > 0) {
      deckBtn.addEventListener('click', () => client.send({ type: 'iberia_draw_card', slotIndex: -1 }));
    }
    iberiaDockContent.appendChild(deckBtn);
  } else if (appState.iberiaDockTab === 'routes') {
    if (claimable.length === 0) {
      iberiaDockContent.innerHTML = `<div style="padding:14px;color:#cbd5e1;font-size:13px;">${mine ? 'Aún no puedes reclamar ninguna ruta libre: roba más vagones en la pestaña Estación.' : 'En tu turno podrás tocar rutas directamente en el mapa 3D o aquí.'}</div>`;
    } else {
      for (const rid of claimable) {
        const r = IBERIA_ROUTES.find((x) => x.id === rid);
        if (!r) continue;
        const cDef = r.color === 'gray' ? { emoji: '⚙️', name: 'Cualquier color', hex: '#94a3b8', bg: '#334155' } : IBERIA_TRAIN_COLORS[r.color];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mk-card can-buy';
        b.style.width = '178px';
        b.style.borderColor = cDef.hex;
        b.innerHTML = `
          <div class="mk-card-head" style="background:${cDef.bg};border-bottom:2px solid ${cDef.hex};">
            <span>${cDef.emoji} ×${r.length}</span>
            <span style="color:#fde047">+${ROUTE_POINTS[r.length]} pts</span>
          </div>
          <div class="mk-card-body">
            <div class="mk-card-title">${IBERIA_CITIES[r.from].name} ↔ ${IBERIA_CITIES[r.to].name}</div>
            <div class="mk-card-foot"><span style="color:#4ade80">🚂 Reclamar ruta</span></div>
          </div>
        `;
        b.addEventListener('click', () => client.send({ type: 'iberia_claim_route', routeId: r.id }));
        iberiaDockContent.appendChild(b);
      }
    }
  } else {
    for (const t of myTickets) {
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.width = '188px';
      el.style.borderColor = t.completed ? '#4ade80' : '#f59e0b';
      el.innerHTML = `
        <div class="mk-card-head" style="background:${t.completed ? '#14532d' : '#78350f'};">
          <span>🎫 Billete</span>
          <span style="color:#fde047">+${t.points} pts</span>
        </div>
        <div class="mk-card-body">
          <div class="mk-card-title">${IBERIA_CITIES[t.from].name} ↔ ${IBERIA_CITIES[t.to].name}</div>
          <div class="mk-card-foot">
            <span style="color:${t.completed ? '#4ade80' : '#fbbf24'}">${t.completed ? '✅ ¡CONECTADO!' : '⏳ Pendiente'}</span>
          </div>
        </div>
      `;
      iberiaDockContent.appendChild(el);
    }
  }
}

// =========================================================================
// DEAD OF WINTER HUD & CROSSROADS RENDERER
// =========================================================================
function renderDeadOfWinterHUD() {
  const g = appState.game;
  const me = getMe();
  const active = g.players[g.turnIndex];
  const mine = isMyTurn() && g.phase === 'playing';
  const myAlive = (me?.survivors || []).filter((s) => s.alive);
  const myDice = me?.dice || [];
  const myHand = g.myHand || [];

  // Ensure valid selected survivor & die index
  if (!myAlive.some((s) => s.id === appState.dowSelectedSurvivorId)) {
    appState.dowSelectedSurvivorId = myAlive[0]?.id || null;
  }
  if (appState.dowSelectedDieIdx >= myDice.length) {
    appState.dowSelectedDieIdx = 0;
  }
  const selSurv = myAlive.find((s) => s.id === appState.dowSelectedSurvivorId) || myAlive[0] || null;
  const selDieVal = myDice[appState.dowSelectedDieIdx] ?? null;

  // 1. Top Players Bar
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && g.phase === 'playing';
    const isMe = p.id === appState.myPlayerId;
    const chip = document.createElement('div');
    chip.className = `player-chip ${isTurn ? 'active-turn' : ''}`;
    chip.style.borderTopColor = p.color;

    const survIcons = (p.survivors || [])
      .map((s) => (s.alive ? `${s.emoji}${DOW_LOCATIONS[s.location]?.emoji || ''}` : '💀'))
      .join(' ');
    chip.innerHTML = `
      <div class="chip-top">
        <span>${p.isAI ? '🤖' : '👤'} ${p.name}${isMe ? ' (Tú)' : ''}</span>
      </div>
      <div class="chip-stats">
        <span>🎲 ${p.dice.length}</span>
        <span style="color:#cbd5e1">🎒 ${p.handCount}</span>
        <span>${p.contributedThisRound ? '📦✓' : ''}</span>
      </div>
      <div style="font-size:11.5px;margin-top:2px;">${survIcons}</div>
    `;
    playersBar.appendChild(chip);
  });

  // 2. Turn Banner
  if (g.phase === 'finished') {
    turnBanner.textContent = g.winReason;
  } else if (g.phase === 'round_summary') {
    const cr = g.lastColonyReport?.crisis;
    turnBanner.textContent = cr
      ? `❄️ Fin Ronda ${g.round} · Crisis "${cr.name}": ${cr.passed ? '✅ Superada' : '💥 Fallida'} (${cr.matching} válidas${cr.sabotage ? `, ⚠️ ${cr.sabotage} sabotaje` : ''})`
      : `❄️ Fin Ronda ${g.round} · Fase de Colonia resuelta`;
  } else if (g.phase === 'crossroad_choice') {
    turnBanner.textContent = `🔀 ¡ENCRUCIJADA INVERNAL! ${active?.name} debe tomar una decisión difícil...`;
  } else if (mine) {
    turnBanner.textContent = `❄️ Ronda ${g.round}/${g.maxRounds} · ¡TU TURNO! Usa tus dados, mueve supervivientes o aporta a la Crisis`;
  } else {
    turnBanner.textContent = `❄️ Ronda ${g.round}/${g.maxRounds} · Turno de ${active?.name || '...'} sobreviviendo al frío...`;
  }

  // 3. Colony Status Strip (Morale, Food, Waste, Main Objective Progress & Active Crisis)
  fujiStatusStrip.classList.remove('hidden');
  const mainObj = g.mainObjective;
  const mainProg =
    mainObj?.id === 'samples'
      ? `🧬 ${g.totalKills}/${mainObj.targetKills} zombis`
      : mainObj?.id === 'stockpile'
        ? `🥫 ${g.foodSupply}/6 comida`
        : `🛡️ ${g.totalBarricades}/${mainObj?.targetBarricades || 4} barr.`;
  const cr = g.currentCrisis;
  fujiStatusStrip.innerHTML = `
    <div class="trio-reveal-pill" style="border-color:${g.morale <= 2 ? '#ef4444' : '#38bdf8'};">
      <span style="color:${g.morale <= 2 ? '#f87171' : '#f472b6'}">❤️ Moral ${g.morale}</span>
      <span>🥫 ${g.foodSupply}</span>
      <span style="color:${g.waste >= 7 ? '#fb923c' : '#cbd5e1'}">🗑️ ${g.waste}/10</span>
      <span style="color:#94a3b8">|</span>
      <span style="color:#fde047">🎯 ${mainProg}</span>
      ${cr ? `<span style="color:#94a3b8">|</span><span>⚠️ ${cr.emoji} ${cr.name} (${g.crisisContributedCount}/${g.crisisGoal})</span>` : ''}
    </div>
  `;

  // 4. Floating Action Bar (End Turn OR Start Next Round)
  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', appState.dowDockCollapsed);
  if (g.phase === 'round_summary') {
    actionBar.classList.remove('hidden');
    const bNext = document.createElement('button');
    bNext.className = 'act-btn act-keep';
    bNext.textContent = `▶️ Empezar Ronda ${g.round + 1}/${g.maxRounds}`;
    bNext.addEventListener('click', () => client.send({ type: 'dow_next_round' }));
    actionBar.appendChild(bNext);
  } else if (mine) {
    actionBar.classList.remove('hidden');
    const bEnd = document.createElement('button');
    bEnd.className = 'act-btn act-pass';
    bEnd.style.borderColor = '#38bdf8';
    bEnd.textContent = '⏭️ Terminar mi Turno';
    bEnd.addEventListener('click', () => client.send({ type: 'dow_end_turn' }));
    actionBar.appendChild(bEnd);
  } else {
    actionBar.classList.add('hidden');
  }

  // 5. Crossroad Choice Modal
  if (g.phase === 'crossroad_choice' && g.activeCrossroad) {
    const card = g.activeCrossroad.card;
    dowCrossroadModal.classList.remove('hidden');
    dowCrTitle.textContent = card.title;
    dowCrStory.textContent = card.story;
    btnDowCrA.textContent = card.optionA.label;
    btnDowCrB.textContent = card.optionB.label;
  } else {
    dowCrossroadModal.classList.add('hidden');
  }

  // 6. Bottom Dock Badges & Content
  const bDice = document.getElementById('badge-dow-dice');
  if (bDice) bDice.textContent = `(${myDice.length}🎲)`;
  const bHand = document.getElementById('badge-dow-hand');
  if (bHand) bHand.textContent = `(${myHand.length})`;

  dowDockContent.classList.toggle('hidden', appState.dowDockCollapsed);
  if (appState.dowDockCollapsed) return;
  dowDockContent.innerHTML = '';

  if (appState.dowDockTab === 'actions') {
    // Panel 1: Selectable Action Dice & Survivors
    const leftBox = document.createElement('div');
    leftBox.className = 'trio-rival-ask-card';
    leftBox.style.minWidth = '225px';
    leftBox.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;font-weight:700;">1. TUS DADOS DE ACCIÓN:</div>`;
    const diceRow = document.createElement('div');
    diceRow.style.display = 'flex';
    diceRow.style.gap = '6px';
    diceRow.style.flexWrap = 'wrap';
    if (myDice.length === 0) {
      diceRow.innerHTML = `<span style="font-size:12px;color:#64748b;">Sin dados restantes (puedes mover, usar cartas o terminar turno)</span>`;
    } else {
      myDice.forEach((val, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dock-tab ${appState.dowSelectedDieIdx === idx ? 'active' : ''}`;
        b.style.minWidth = '42px';
        b.style.fontSize = '15px';
        b.textContent = `🎲${val}`;
        b.addEventListener('click', () => {
          appState.dowSelectedDieIdx = idx;
          renderDeadOfWinterHUD();
        });
        diceRow.appendChild(b);
      });
    }
    leftBox.appendChild(diceRow);

    const survTitle = document.createElement('div');
    survTitle.style.cssText = 'font-size:11.5px;color:#94a3b8;font-weight:700;margin-top:6px;';
    survTitle.textContent = '2. ELIGE SUPERVIVIENTE:';
    leftBox.appendChild(survTitle);

    myAlive.forEach((s) => {
      const loc = DOW_LOCATIONS[s.location];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swap-item ${selSurv?.id === s.id ? 'selected' : ''}`;
      b.style.padding = '6px 8px';
      b.style.fontSize = '11.5px';
      const dmg = `${'🩸'.repeat(s.wounds)}${'🥶'.repeat(s.frostbite)}` || '💚 Sano';
      b.textContent = `${s.emoji} ${s.name} · ${loc?.emoji} ${loc?.name} · ⚔️${s.attack}+ 🔍${s.search}+ (${dmg})`;
      b.addEventListener('click', () => {
        appState.dowSelectedSurvivorId = s.id;
        renderDeadOfWinterHUD();
      });
      leftBox.appendChild(b);
    });
    dowDockContent.appendChild(leftBox);

    // Panel 2: Direct 1-Tap Actions for Selected Survivor
    if (selSurv) {
      const locState = g.locations?.[selSurv.location] || { zombies: 0, barricades: 0, deckCount: 0 };
      const actBox = document.createElement('div');
      actBox.className = 'trio-rival-ask-card';
      actBox.style.minWidth = '240px';
      actBox.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;font-weight:700;">3. ACCIONES DE ${selSurv.name.toUpperCase()} (${DOW_LOCATIONS[selSurv.location]?.name}):</div>`;

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;';

      const addAct = (label, enabled, bg, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ask-btn';
        b.style.background = bg;
        b.style.padding = '9px 7px';
        b.disabled = !mine || !enabled;
        b.textContent = label;
        b.addEventListener('click', onClick);
        grid.appendChild(b);
      };

      addAct(
        `⚔️ Atacar (${selSurv.attack}+)`,
        selDieVal !== null && selDieVal >= selSurv.attack && locState.zombies > 0,
        'linear-gradient(135deg,#dc2626,#991b1b)',
        () => client.send({ type: 'dow_attack', survivorId: selSurv.id, dieIndex: appState.dowSelectedDieIdx })
      );
      addAct(
        `🔍 Buscar (${selSurv.search}+)`,
        selDieVal !== null && selDieVal >= selSurv.search && selSurv.location !== 'colony' && locState.deckCount > 0,
        'linear-gradient(135deg,#0284c7,#2563eb)',
        () => client.send({ type: 'dow_search', survivorId: selSurv.id, dieIndex: appState.dowSelectedDieIdx })
      );
      addAct(
        '🧱 Barricada (cualq.)',
        selDieVal !== null && locState.barricades < 4,
        'linear-gradient(135deg,#b45309,#d97706)',
        () => client.send({ type: 'dow_barricade', survivorId: selSurv.id, dieIndex: appState.dowSelectedDieIdx })
      );
      addAct(
        `🧹 Limpiar (${g.waste})`,
        selDieVal !== null && selSurv.location === 'colony' && g.waste > 0,
        'linear-gradient(135deg,#059669,#10b981)',
        () => client.send({ type: 'dow_clean', survivorId: selSurv.id, dieIndex: appState.dowSelectedDieIdx })
      );

      actBox.appendChild(grid);
      dowDockContent.appendChild(actBox);

      // Panel 3: Quick Move to Another Zone (Free 1x/round or Safe with Fuel!)
      const moveBox = document.createElement('div');
      moveBox.className = 'trio-rival-ask-card';
      moveBox.style.minWidth = '245px';
      const hasFuel = myHand.some((c) => c.type === 'fuel');
      moveBox.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;font-weight:700;">4. MOVER (${selSurv.movedThisRound ? 'Ya se movió esta ronda' : 'Gratis · Dado Exposición'}):</div>`;
      const mGrid = document.createElement('div');
      mGrid.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;';
      for (const loc of DOW_LOCATION_LIST) {
        if (loc.id === selSurv.location) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip-mini-btn';
        b.style.background = 'rgba(56,189,248,0.18)';
        b.style.border = `1px solid ${loc.color}`;
        b.style.padding = '6px 8px';
        b.disabled = !mine || selSurv.movedThisRound;
        b.style.opacity = mine && !selSurv.movedThisRound ? '1' : '0.4';
        b.textContent = `${loc.emoji} ${loc.name}`;
        b.addEventListener('click', () =>
          client.send({ type: 'dow_move', survivorId: selSurv.id, targetLocId: loc.id, useFuel: false })
        );
        mGrid.appendChild(b);
      }
      moveBox.appendChild(mGrid);
      if (hasFuel && mine && !selSurv.movedThisRound) {
        const fuelNote = document.createElement('div');
        fuelNote.style.cssText = 'font-size:10.5px;color:#fdba74;margin-top:4px;';
        fuelNote.textContent = '⛽ Tienes Combustible: viaja sin peligro desde la pestaña Mapa.';
        moveBox.appendChild(fuelNote);
      }
      dowDockContent.appendChild(moveBox);
    }
  } else if (appState.dowDockTab === 'hand') {
    if (myHand.length === 0) {
      dowDockContent.innerHTML = `<div style="padding:14px;color:#94a3b8;font-size:13px;">Sin cartas en tu mochila. ¡Muévete a un edificio exterior y busca suministros!</div>`;
    } else {
      for (const card of myHand) {
        const def = DOW_ITEM_TYPES[card.type] || DOW_ITEM_TYPES.junk;
        const matchesCrisis = g.currentCrisis?.needType === card.type;
        const iArt = getGameArtUrl('dow', `item_${card.type}`);
        const el = document.createElement('div');
        el.className = 'mk-card';
        el.style.width = '184px';
        el.style.borderColor = matchesCrisis ? '#facc15' : def.color;
        el.innerHTML = `
          <div class="mk-card-head" style="background:${def.bg};border-bottom:2px solid ${def.color};">
            <span>${def.emoji} ${def.name}</span>
            <span>${matchesCrisis ? '⚠️ CRISIS' : ''}</span>
          </div>
          ${iArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${def.color};"><img class="pets-card-art-img" src="${iArt}" alt="${def.name}" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
          <div class="mk-card-body">
            <div class="mk-card-desc">${def.desc}</div>
            <div style="display:flex;gap:5px;margin-top:4px;">
              ${
                ['food', 'medicine', 'weapon', 'tool'].includes(card.type)
                  ? `<button type="button" class="ask-btn low btn-use-item" ${!mine ? 'disabled' : ''}>▶ Usar</button>`
                  : ''
              }
              <button type="button" class="ask-btn high btn-crisis-item" ${!mine ? 'disabled' : ''}>📦 Crisis</button>
            </div>
          </div>
        `;
        if (iArt) {
          el.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
            e.stopPropagation();
            openGenericCardPreviewModal({ badge: 'DEAD OF WINTER · OBJETO', pill: def.emoji, title: def.name, desc: def.desc, footerLeft: matchesCrisis ? '⚠️ Sirve para la Crisis actual' : 'Suministro de supervivencia', artUrl: iArt, accent: def.color, bg: def.bg, emoji: def.emoji });
          });
        }
        const useBtn = el.querySelector('.btn-use-item');
        if (useBtn) {
          useBtn.addEventListener('click', () =>
            client.send({ type: 'dow_use_card', cardUid: card.uid, survivorId: selSurv?.id || null })
          );
        }
        el.querySelector('.btn-crisis-item').addEventListener('click', () =>
          client.send({ type: 'dow_contribute_crisis', cardUid: card.uid })
        );
        dowDockContent.appendChild(el);
      }
    }
  } else if (appState.dowDockTab === 'map') {
    const hasFuel = myHand.some((c) => c.type === 'fuel');
    for (const loc of DOW_LOCATION_LIST) {
      const st = g.locations?.[loc.id] || { zombies: 0, barricades: 0, deckCount: 0 };
      const canMoveHere = mine && selSurv && !selSurv.movedThisRound && selSurv.location !== loc.id;
      const lArt = getGameArtUrl('dow', `loc_${loc.id}`);
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.width = '182px';
      el.style.borderColor = st.zombies >= loc.maxZombies ? '#ef4444' : loc.color;
      el.innerHTML = `
        <div class="mk-card-head" style="background:${loc.roofColor};border-bottom:2px solid ${loc.color};">
          <span>${loc.emoji} ${loc.name}</span>
          <span>🧟${st.zombies}/${loc.maxZombies}</span>
        </div>
        ${lArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${loc.color};"><img class="pets-card-art-img" src="${lArt}" alt="${loc.name}" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
        <div class="mk-card-body">
          <div class="mk-card-desc">${loc.specialty}<br/>🧱 Barricadas: ${st.barricades} ${loc.isColony ? '' : `· 📦 ${st.deckCount}`}</div>
          <div style="display:flex;gap:4px;margin-top:4px;">
            <button type="button" class="ask-btn low btn-mv" ${!canMoveHere ? 'disabled' : ''}>🏃 Mover</button>
            ${
              hasFuel
                ? `<button type="button" class="ask-btn high btn-mv-fuel" ${!canMoveHere ? 'disabled' : ''}>⛽ Seguro</button>`
                : ''
            }
          </div>
        </div>
      `;
      if (lArt) {
        el.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openGenericCardPreviewModal({ badge: 'DEAD OF WINTER · LOCALIZACIÓN', pill: `🧟 ${st.zombies}/${loc.maxZombies}`, title: `${loc.emoji} ${loc.name}`, desc: `${loc.specialty} · Barricadas: ${st.barricades}`, footerLeft: loc.isColony ? 'Refugio Principal' : `Mazo: ${st.deckCount} cartas`, artUrl: lArt, accent: loc.color, bg: loc.roofColor, emoji: loc.emoji });
        });
      }
      el.querySelector('.btn-mv').addEventListener('click', () =>
        client.send({ type: 'dow_move', survivorId: selSurv.id, targetLocId: loc.id, useFuel: false })
      );
      const fb = el.querySelector('.btn-mv-fuel');
      if (fb) {
        fb.addEventListener('click', () =>
          client.send({ type: 'dow_move', survivorId: selSurv.id, targetLocId: loc.id, useFuel: true })
        );
      }
      dowDockContent.appendChild(el);
    }
  } else {
    // Secret Objective Dossier (Private to Viewer!)
    const obj = g.myObjective;
    const isBetrayer = Boolean(obj?.isBetrayer);
    const card = document.createElement('div');
    card.className = 'trio-rival-ask-card';
    card.style.minWidth = '310px';
    card.style.borderLeftColor = isBetrayer ? '#ef4444' : '#38bdf8';
    card.innerHTML = `
      <div class="chip-top">
        <span style="color:${isBetrayer ? '#f87171' : '#38bdf8'};font-size:13.5px;">${isBetrayer ? '🗡️ ERES EL TRAIDOR SECRETO' : '🛡️ SUPERVIVIENTE LEAL'}</span>
        <span style="color:${g.myObjectiveMet ? '#4ade80' : '#fde047'}">${g.myObjectiveMet ? '✅ Cumplida' : '⏳ En curso'}</span>
      </div>
      <div style="font-size:13px;font-weight:700;">${obj?.emoji || '🎯'} ${obj?.name || 'Objetivo Secreto'}</div>
      <div style="font-size:12px;color:#cbd5e1;line-height:1.4;">${obj?.desc || ''}</div>
      <div style="font-size:11px;color:#94a3b8;margin-top:4px;border-top:1px solid rgba(255,255,255,0.08);padding-top:4px;">
        🎯 Objetivo Principal de la Colonia: <b>${g.mainObjective?.name}</b> — ${g.mainObjective?.desc}
      </div>
    `;
    dowDockContent.appendChild(card);
  }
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

      const cArt = getGameArtUrl('camel', `camel_${c.id}`);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mk-card ${canBuy ? 'can-buy' : 'disabled'}`;
      btn.style.width = cArt ? '174px' : '166px';
      btn.style.borderColor = canBuy ? c.light : 'rgba(255,255,255,0.16)';
      btn.innerHTML = `
        <div class="mk-card-head" style="background:${c.dark};border-bottom:2px solid ${c.hex};">
          <span>${c.emoji} ${c.name}</span>
          <span style="color:#fde047">#${rankIdx + 1}</span>
        </div>
        ${cArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${c.hex};"><img class="pets-card-art-img" src="${cArt}" alt="${c.name}" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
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
      if (cArt) {
        btn.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openGenericCardPreviewModal({ badge: 'CAMEL UP · CAMELLO CORREDOR', pill: `#${rankIdx + 1}`, title: `${c.emoji} Camello ${c.name}`, desc: `Boletos disponibles: ${stack.length ? stack.join(' / ') : 'Agotados'}.`, footerLeft: stillInPyramid ? '🎲 En la pirámide' : '✅ Ya corrió', artUrl: cArt, accent: c.hex, bg: c.dark, emoji: c.emoji });
        });
      }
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
// POWER HUNGRY PETS HUD & TARGET/GUESS/DECISION MODAL RENDERERS
// =========================================================================
function renderPetsHUD() {
  const g = appState.game;
  const me = getMe();
  const active = g.players[g.turnIndex];
  const isTurnPhase = g.phase === 'playing' || g.phase === 'mouse_decision' || g.phase === 'digger_decision';
  const mine = isMyTurn() && g.phase === 'playing' && me && !me.eliminated;
  const myPendingDecision =
    (g.phase === 'mouse_decision' || g.phase === 'digger_decision') &&
    g.pendingAction &&
    g.pendingAction.seatIndex === appState.mySeatIndex;

  const myHand = g.myHand || [];

  // 1. Top Players Bar (Crowns, Shield/Eliminated state, and discard trail)
  playersBar.innerHTML = '';
  g.players.forEach((p) => {
    const isTurn = p.seatIndex === g.turnIndex && isTurnPhase;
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
    turnBanner.textContent = g.lastRoundSummary?.reason || `👑 Fin de Ronda ${g.round}`;
  } else if (g.phase === 'mouse_decision') {
    turnBanner.textContent = myPendingDecision
      ? '🐭 Ratón Trampero (2) · Mira la carta superior del mazo y elige dónde esconderla'
      : `🐭 ${active?.name || '...'} está espiando la carta superior del mazo...`;
  } else if (g.phase === 'digger_decision') {
    turnBanner.textContent = myPendingDecision
      ? '🐶 Perro Excavador (6) · Mira la carta oculta y decide si intercambiarla'
      : `🐶 ${active?.name || '...'} está inspeccionando la carta oculta apartada...`;
  } else if (mine) {
    turnBanner.textContent = `🐾 Ronda ${g.round} · ¡TU TURNO! Elige 1 de tus cartas para jugarla`;
  } else if (me?.eliminated) {
    turnBanner.textContent = `💀 Eliminado esta ronda · Turno de ${active?.name || '...'}`;
  } else {
    turnBanner.textContent = `🐾 Ronda ${g.round} · Turno de ${active?.name || '...'} tramando jugada...`;
  }

  // 3. Status Strip (Deck count + 2p removed face-up + Private Hint!)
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
          const canPlayCard = mine;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `mk-card ${canPlayCard ? 'can-buy' : 'disabled'}`;
          btn.style.width = '188px';
          btn.style.borderColor = canPlayCard ? def.color : 'rgba(255,255,255,0.18)';

          let footBadge = `<span style="color:#94a3b8">${def.short}</span>`;
          if (canPlayCard && card.value === 10) {
            footBadge = `<span style="color:#f87171;font-weight:800;">⚠️ ¡TE ELIMINA!</span>`;
          } else if (canPlayCard) {
            footBadge = `<span style="color:#4ade80;font-weight:700;">▶ Jugar carta</span>`;
          }

          const artUrl = getPetsCardArtUrl(card.value);
          const artHtml = artUrl
            ? `<div class="pets-card-art-wrap" style="border-bottom-color:${def.color};">
                <img class="pets-card-art-img" src="${artUrl}" alt="${def.name}" loading="lazy" />
                <span class="pets-zoom-btn" data-pet-preview="${card.value}" title="Ver ilustración en grande">🔍</span>
              </div>`
            : '';

          btn.innerHTML = `
            <div class="mk-card-head" style="background:${def.bg};border-bottom:2px solid ${def.color};">
              <span style="font-size:14px;font-weight:900;">${card.value} · ${def.emoji} ${def.name}</span>
              <span>×${def.copies}</span>
            </div>
            ${artHtml}
            <div class="mk-card-body">
              <div class="mk-card-desc">${def.desc}</div>
              <div class="mk-card-foot">${footBadge}</div>
            </div>
          `;

          const zoomEl = btn.querySelector('[data-pet-preview]');
          if (zoomEl) {
            zoomEl.addEventListener('click', (e) => {
              e.stopPropagation();
              e.preventDefault();
              openPetsCardPreviewModal(card.value);
            });
          }

          if (canPlayCard) {
            btn.addEventListener('click', () => {
              const validRivals = g.players.filter(
                (p) => p.seatIndex !== appState.mySeatIndex && !p.eliminated && !p.protected
              );
              const needsModal =
                card.value === 10 ||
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
        const artUrl = getPetsCardArtUrl(v);
        const artHtml = artUrl
          ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${def.color};">
              <img class="pets-card-art-img" src="${artUrl}" alt="${def.name}" loading="lazy" />
              <span class="pets-zoom-btn" data-pet-preview="${v}" title="Ver ilustración en grande">🔍</span>
            </div>`
          : '';
        const el = document.createElement('div');
        el.className = 'mk-card';
        el.style.width = '164px';
        el.style.opacity = exhausted ? '0.52' : '1';
        el.innerHTML = `
          <div class="mk-card-head" style="background:${def.bg};border-bottom:2px solid ${def.color};">
            <span>${v} · ${def.emoji} ${def.name}</span>
            <span style="color:${exhausted ? '#f87171' : '#fde047'}">${seen}/${def.copies}</span>
          </div>
          ${artHtml}
          <div class="mk-card-body">
            <div class="mk-card-desc">${def.desc}</div>
          </div>
        `;
        const zEl = el.querySelector('[data-pet-preview]');
        if (zEl) {
          zEl.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            openPetsCardPreviewModal(v);
          });
        }
        petsDockContent.appendChild(el);
      }
    }
  }

  // Keep interactive decision modal OR target modal synced
  if (myPendingDecision) {
    appState.petsPendingCard = null;
    appState.petsTargetSeat = null;
    appState.petsGuessValue = null;
    renderPetsDecisionModal();
  } else if (appState.petsPendingCard) {
    renderPetsTargetModal();
  } else {
    petsTargetModal.classList.add('hidden');
  }
}

function closeCardPreviewModal() {
  cardPreviewModal?.classList.add('hidden');
}

function openGenericCardPreviewModal({ badge = 'CARTA', pill = '', title = '', desc = '', footerLeft = '', artUrl = null, accent = '#38bdf8', bg = '#0f172a', emoji = '🃏' }) {
  if (!cardPreviewModal || !cardPreviewBox) return;
  cardPreviewBox.innerHTML = `
    <div class="mk-preview-card" style="background:${bg};border-color:${accent};color:#f8fafc;">
      <div class="mk-preview-head" style="background:rgba(9,13,22,0.74);border-bottom:2px solid ${accent};">
        ${pill ? `<span class="mk-preview-roll-pill" style="background:${accent};color:#090d16;">${pill}</span>` : ''}
        <span>${badge}</span>
      </div>
      <div class="mk-preview-title-band" style="color:#ffffff;">${title}</div>
      <div class="mk-preview-art" style="background:#090d16;">
        ${artUrl ? `<img src="${artUrl}" alt="${title}" />` : `<span style="font-size:84px;">${emoji}</span>`}
      </div>
      <div class="mk-preview-body" style="padding-top:14px;">
        <p class="mk-preview-desc" style="color:#e2e8f0;">${desc}</p>
        <div class="mk-preview-foot" style="border-top-color:rgba(255,255,255,0.16);">
          <span class="mk-preview-cost-pill" style="background:rgba(255,255,255,0.12);border-color:${accent};color:#fde047;">${footerLeft || badge}</span>
          <button type="button" class="mk-preview-close-btn" id="btn-close-card-preview">Cerrar</button>
        </div>
      </div>
    </div>
  `;
  cardPreviewModal.classList.remove('hidden');
  document.getElementById('btn-close-card-preview')?.addEventListener('click', closeCardPreviewModal);
}

function openPetsCardPreviewModal(value) {
  if (!cardPreviewModal || !cardPreviewBox) return;
  const def = PETS_CARDS[value];
  if (!def) return;
  const artUrl = getPetsCardArtUrl(value);
  cardPreviewBox.innerHTML = `
    <div class="mk-preview-card" style="background:${def.bg};border-color:${def.color};color:#f8fafc;">
      <div class="mk-preview-head" style="background:rgba(9,13,22,0.72);border-bottom:2px solid ${def.color};">
        <span class="mk-preview-roll-pill" style="background:${def.color};color:#090d16;">${value}</span>
        <span>POWER HUNGRY PETS · ×${def.copies}</span>
      </div>
      <div class="mk-preview-title-band" style="color:#ffffff;">${def.emoji} ${def.name.toUpperCase()}</div>
      <div class="mk-preview-art" style="background:#090d16;">
        ${
          artUrl
            ? `<img src="${artUrl}" alt="${def.name}" />`
            : `<span style="font-size:88px;">${def.emoji}</span>`
        }
      </div>
      <div class="mk-preview-body" style="padding-top:14px;">
        <p class="mk-preview-desc" style="color:#e2e8f0;">${def.desc}</p>
        <div class="mk-preview-foot" style="border-top-color:rgba(255,255,255,0.16);">
          <span class="mk-preview-cost-pill" style="background:rgba(255,255,255,0.12);border-color:${def.color};color:#fde047;">🐾 Valor ${value}</span>
          <button type="button" class="mk-preview-close-btn" id="btn-close-card-preview">Cerrar</button>
        </div>
      </div>
    </div>
  `;
  cardPreviewModal.classList.remove('hidden');
  document.getElementById('btn-close-card-preview')?.addEventListener('click', closeCardPreviewModal);
}

function renderPetsCardPreviewBox(label, value, accentOverride = null) {
  const def = PETS_CARDS[value];
  const accent = accentOverride || def.color;
  const artUrl = getPetsCardArtUrl(value);
  const visualHtml = artUrl
    ? `<div style="width:100%;aspect-ratio:3/2;border-radius:10px;overflow:hidden;border:2px solid ${accent};margin:4px 0 8px;">
        <img src="${artUrl}" alt="${def.name}" style="width:100%;height:100%;object-fit:cover;display:block;" />
      </div>`
    : `<div style="font-size:40px;line-height:1.1;">${def.emoji}</div>`;
  return `
    <div style="background:${def.bg};border:2px solid ${accent};border-radius:14px;padding:12px 14px;text-align:center;">
      <div style="font-size:11px;font-weight:800;letter-spacing:0.8px;color:#cbd5e1;text-transform:uppercase;margin-bottom:6px;">${label}</div>
      ${visualHtml}
      <div style="font-size:17px;font-weight:900;color:#ffffff;margin-top:4px;">${value} · ${def.emoji} ${def.name}</div>
      <div style="font-size:12px;color:#e2e8f0;margin-top:4px;line-height:1.35;">${def.desc}</div>
    </div>
  `;
}

function renderPetsDecisionModal() {
  const g = appState.game;
  const pa = g?.pendingAction;
  if (!g || g.gameType !== 'powerhungrypets' || !pa || pa.seatIndex !== appState.mySeatIndex) {
    petsTargetModal.classList.add('hidden');
    return;
  }

  petsTargetModal.classList.remove('hidden');
  if (petsModalActions) petsModalActions.classList.add('hidden');
  petsModalBody.innerHTML = '';

  if (g.phase === 'mouse_decision' && pa.type === 'mouse_trapper' && pa.peekedValue !== undefined) {
    petsModalBody.style.gridTemplateColumns = '1fr';
    if (petsModalBadge) petsModalBadge.textContent = '🐭 RATÓN TRAMPERO (2) · SECRETO';
    petsModalTitle.innerHTML = 'Carta superior del <span>Mazo</span>';
    const rem = Number(pa.remainingCount) || 0;
    petsModalDesc.textContent =
      rem === 0
        ? 'Solo queda 1 carta en el mazo: mírala en secreto y devuélvela arriba.'
        : `Solo tú puedes ver esta carta. Elige en qué posición meterla dentro del mazo (${rem + 1} cartas en total) sin alterar el resto:`;

    const cardWrap = document.createElement('div');
    cardWrap.innerHTML = renderPetsCardPreviewBox('Carta superior espiada', pa.peekedValue);
    petsModalBody.appendChild(cardWrap);

    const posWrap = document.createElement('div');
    posWrap.className = 'swap-col';
    posWrap.innerHTML = '<h4>Elige dónde esconderla en el mazo:</h4>';

    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = rem === 0 ? '1fr' : 'repeat(2, minmax(0, 1fr))';
    grid.style.gap = '8px';
    grid.style.maxHeight = '220px';
    grid.style.overflowY = 'auto';

    for (let depth = 0; depth <= rem; depth++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swap-item';
      b.style.textAlign = 'center';
      b.style.fontWeight = '700';
      if (rem === 0) {
        b.textContent = '📥 Devolver arriba (única carta del mazo)';
        b.style.borderColor = '#60a5fa';
      } else if (depth === 0) {
        b.textContent = '⬆️ Arriba del todo (1.ª — próxima en robar)';
        b.style.borderColor = '#4ade80';
      } else if (depth === rem) {
        b.textContent = `⬇️ Al fondo del mazo (#${rem + 1})`;
        b.style.borderColor = '#f59e0b';
      } else {
        b.textContent = `Posición #${depth + 1} desde arriba`;
      }
      b.addEventListener('click', () => {
        client.send({ type: 'pets_mouse_place', depthFromTop: depth });
        petsTargetModal.classList.add('hidden');
      });
      grid.appendChild(b);
    }

    posWrap.appendChild(grid);
    petsModalBody.appendChild(posWrap);
    return;
  }

  if (g.phase === 'digger_decision' && pa.type === 'grave_digger' && pa.setAsideValue !== undefined && pa.myCardValue !== undefined) {
    petsModalBody.style.gridTemplateColumns = '1fr';
    if (petsModalBadge) petsModalBadge.textContent = '🐶 PERRO EXCAVADOR (6) · SECRETO';
    petsModalTitle.innerHTML = 'Carta oculta <span>apartada</span>';
    petsModalDesc.textContent =
      'Solo tú puedes ver ambas cartas. Decide en secreto si quieres intercambiar tu carta por la apartada al inicio de la ronda o quedarte la tuya:';

    const compareRow = document.createElement('div');
    compareRow.style.display = 'grid';
    compareRow.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    compareRow.style.gap = '10px';
    compareRow.innerHTML =
      renderPetsCardPreviewBox('Tu carta actual', pa.myCardValue) +
      renderPetsCardPreviewBox('Carta oculta apartada', pa.setAsideValue, '#facc15');
    petsModalBody.appendChild(compareRow);

    const myDef = PETS_CARDS[pa.myCardValue];
    const asideDef = PETS_CARDS[pa.setAsideValue];
    const btnRow = document.createElement('div');
    btnRow.style.display = 'grid';
    btnRow.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    btnRow.style.gap = '10px';
    btnRow.style.marginTop = '6px';

    const btnKeep = document.createElement('button');
    btnKeep.type = 'button';
    btnKeep.className = 'btn-secondary';
    btnKeep.style.padding = '12px 10px';
    btnKeep.textContent = `✅ Quedarme mi ${myDef.emoji} ${pa.myCardValue}`;
    btnKeep.addEventListener('click', () => {
      client.send({ type: 'pets_digger_decide', doSwap: false });
      petsTargetModal.classList.add('hidden');
    });

    const btnSwap = document.createElement('button');
    btnSwap.type = 'button';
    btnSwap.className = 'btn-primary';
    btnSwap.style.padding = '12px 10px';
    btnSwap.textContent = `🔄 Cambiar por ${asideDef.emoji} ${pa.setAsideValue}`;
    btnSwap.addEventListener('click', () => {
      client.send({ type: 'pets_digger_decide', doSwap: true });
      petsTargetModal.classList.add('hidden');
    });

    btnRow.appendChild(btnKeep);
    btnRow.appendChild(btnSwap);
    petsModalBody.appendChild(btnRow);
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
  if (petsModalActions) petsModalActions.classList.remove('hidden');
  petsModalBody.style.gridTemplateColumns = '';
  if (petsModalBadge) {
    petsModalBadge.textContent = card.value === 10 ? '⚠️ REY GATO (10)' : '🐾 ELEGIR OBJETIVO';
  }
  petsModalTitle.innerHTML = `${def.emoji} ${card.value} · <span>${def.name}</span>`;
  petsModalDesc.textContent =
    card.value === 10
      ? '⚠️ ¡ATENCIÓN! Si pones boca arriba al Rey Gato (10), quedarás ELIMINADO al instante. ¿Seguro que quieres jugarlo?'
      : def.desc;
  petsModalBody.innerHTML = '';

  if (card.value === 10) return;

  // Target selection column (only non-eliminated, non-shielded rivals)
  const validTargets = g.players.filter(
    (p) => p.seatIndex !== appState.mySeatIndex && !p.eliminated && !p.protected
  );

  const targetCol = document.createElement('div');
  targetCol.className = 'swap-col';
  targetCol.innerHTML = '<h4>Elige un rival objetivo:</h4>';

  validTargets.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `swap-item ${appState.petsTargetSeat === p.seatIndex ? 'selected' : ''}`;
    b.style.borderLeft = `4px solid ${p.color}`;
    b.textContent = `${p.isAI ? '🤖' : '👤'} ${p.name} · 👑 ${p.tokens}`;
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
        const tArt = getGameArtUrl('tavern', `clan_${c.id}`);
        const el = document.createElement('div');
        el.className = 'mk-card';
        el.style.width = tArt ? '172px' : '155px';
        el.style.borderColor = c.color;
        el.innerHTML = `
          <div class="mk-card-head" style="background:${c.bg};border-bottom:2px solid ${c.color};">
            <span>${c.emoji} ${c.name}</span><span>×${c.copies}</span>
          </div>
          ${tArt ? `<div class="pets-card-art-wrap is-compact" style="border-bottom-color:${c.color};"><img class="pets-card-art-img" src="${tArt}" alt="${c.name}" loading="lazy" /><span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span></div>` : ''}
          <div class="mk-card-body"><div class="mk-card-desc">${c.desc}</div></div>
        `;
        if (tArt) {
          el.querySelector('[data-art-zoom]')?.addEventListener('click', (e) => {
            e.stopPropagation();
            openGenericCardPreviewModal({ badge: 'LITTLE TAVERN · CLAN', pill: `×${c.copies}`, title: `${c.emoji} ${c.name}`, desc: c.desc, footerLeft: 'Cliente de la Taberna', artUrl: tArt, accent: c.color, bg: c.bg, emoji: c.emoji });
          });
        }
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

// === GAME NIGHT SCOREBOARD & SWITCH GAME MODAL HELPERS ===
function renderSessionNightBox(container, sessionNight) {
  if (!container) return;
  if (!sessionNight || !sessionNight.gamesPlayed || !(sessionNight.standings || []).length) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }
  const gp = sessionNight.gamesPlayed;
  container.classList.remove('hidden');
  const medals = ['🥇', '🥈', '🥉'];
  const pillsHtml = sessionNight.standings
    .map((s, idx) => {
      const m = idx < 3 && s.wins > 0 ? `${medals[idx]} ` : '';
      return `<span class="session-night-pill" style="border-left-color:${s.color || '#38bdf8'}">
        <span>${m}${s.isAI ? '🤖 ' : ''}${s.name}</span>
        <span class="sn-wins">${s.wins}🏆</span>
      </span>`;
    })
    .join('');
  container.innerHTML = `
    <div class="session-night-head">
      <span>🌙 Marcador Noche de Juegos</span>
      <span>${gp} ${gp === 1 ? 'partida' : 'partidas'}</span>
    </div>
    <div class="session-night-pills">${pillsHtml}</div>
  `;
}

function renderSwitchGameList(filterText = '') {
  if (!switchGameList) return;
  const q = normalizeSearchText(filterText);
  const currentType = appState.game?.gameType || appState.selectedGame;
  const games = getSortedGamesList('az').filter((g) => {
    if (!q) return true;
    const hay = normalizeSearchText(`${g.name} ${g.tagline} ${g.badge} ${g.playersLabel}`);
    return hay.includes(q);
  });
  switchGameList.innerHTML = '';
  for (const g of games) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `switch-game-item ${g.id === currentType ? 'is-current' : ''}`;
    btn.innerHTML = `
      <span class="sg-icon">${g.icon}</span>
      <span class="sg-meta">
        <span class="sg-name">${g.name}</span>
        <span class="sg-sub">${g.playersLabel} · ${g.durationLabel}${g.id === currentType ? ' · Actual' : ''}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      sfx.playClick();
      client.send({ type: 'switch_game', gameType: g.id });
      closeSwitchGameModal();
    });
    switchGameList.appendChild(btn);
  }
}

function openSwitchGameModal() {
  if (!switchGameModal) return;
  if (switchGameSearch) switchGameSearch.value = '';
  renderSwitchGameList('');
  switchGameModal.classList.remove('hidden');
  setTimeout(() => switchGameSearch?.focus(), 40);
}

function closeSwitchGameModal() {
  switchGameModal?.classList.add('hidden');
}

function buildWhatsAppVictoryText() {
  const g = appState.game;
  if (!g) return '';
  const def = GAMES_REGISTRY[g.gameType || appState.selectedGame] || GAMES_REGISTRY.machikoro2;
  const medals = ['🥇', '🥈', '🥉'];
  const rows = Array.from(victoryStandings?.querySelectorAll('.seat-row') || []).map((row, idx) => {
    const spans = row.querySelectorAll('span');
    const left = (spans[0]?.textContent || '').replace(/^#\d+\s*/, '').trim();
    const right = (spans[1]?.textContent || '').trim();
    const badge = medals[idx] || `#${idx + 1}`;
    return `${badge} ${left} — ${right}`;
  });
  const lines = [
    `🏆 *Tabletop Ander Games* · ${def.icon} *${def.name}*`,
    victoryTitle?.textContent || '¡Fin de la Partida!',
    victoryReason?.textContent ? `_${victoryReason.textContent}_` : '',
    '',
    ...rows
  ].filter((l) => l !== '');

  if (g.sessionNight?.gamesPlayed > 1 && g.sessionNight.standings?.length) {
    const topNight = g.sessionNight.standings
      .slice(0, 4)
      .map((s) => `${s.name} ${s.wins}🏆`)
      .join(' · ');
    lines.push('', `🌙 Noche de Juegos (${g.sessionNight.gamesPlayed} partidas): ${topNight}`);
  }
  lines.push('', `🎲 Juega gratis en: ${window.location.origin}`);
  return lines.join('\n');
}

async function copyVictoryResultForWhatsApp() {
  const text = buildWhatsAppVictoryText();
  if (!text) return;
  sfx.playClick();
  try {
    await navigator.clipboard.writeText(text);
    showToast('📋 ¡Resultado copiado! Listo para pegar en WhatsApp');
  } catch {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Resultado — Tabletop Ander Games', text });
        return;
      } catch {}
    }
    showToast('No se pudo acceder al portapapeles en este navegador.', 'error');
  }
}

// === SHARED WAITING ROOM ===
function renderWaitingRoom() {
  const g = appState.game;
  const isTrio = g.gameType === 'trio';
  const def = GAMES_REGISTRY[g.gameType || 'machikoro2'];
  const isHost = g.hostPlayerId === appState.myPlayerId;
  const maxSeats = def.maxPlayers || 4;
  const minSeats = def.minPlayers || 2;
  const isHitster = g.gameType === 'hitster';
  const cfgSeats = Math.max(minSeats, Math.min(maxSeats, g.roomConfig?.targetSeats || def.defaultBotsTotal || 4));
  const displaySlots = isHitster
    ? Math.max(2, Math.min(10, Math.max(g.targetPlayers || 4, g.players.length)))
    : Math.max(cfgSeats, g.players.length);

  waitRoomId.textContent = g.roomId;
  waitGameName.textContent = def.name;

  // Universal Waiting Room Config (Target Seats, AI Difficulty, Turn Timer)
  const showWaitSeats = !isHitster && minSeats < maxSeats;
  waitSeatsRow?.classList.toggle('hidden', !showWaitSeats);
  if (showWaitSeats && waitSeatsPicker) {
    if (waitSeatsRange) waitSeatsRange.textContent = `(${minSeats}–${maxSeats})`;
    waitSeatsPicker.innerHTML = '';
    for (let n = minSeats; n <= maxSeats; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seat-pill ${n === cfgSeats ? 'active' : ''}`;
      b.textContent = `${n}`;
      b.disabled = !isHost || n < g.players.length;
      b.title = n < g.players.length ? 'Ya hay más jugadores sentados' : `${n} jugadores`;
      if (isHost && n >= g.players.length) {
        b.addEventListener('click', () => {
          appState.targetSeatsByGame[g.gameType] = n;
          sfx.playClick();
          client.send({ type: 'set_room_config', targetSeats: n });
        });
      }
      waitSeatsPicker.appendChild(b);
    }
  }
  const activeAi = g.roomConfig?.aiDifficulty || appState.aiDifficulty || 'normal';
  const activeTimer = Number(g.roomConfig?.turnTimerSec ?? appState.turnTimerSec ?? 0);
  waitAiPicker?.querySelectorAll('.mini-opt').forEach((b) => {
    b.classList.toggle('active', b.dataset.ai === activeAi);
    b.disabled = !isHost;
  });
  waitTimerPicker?.querySelectorAll('.mini-opt').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.timer) === activeTimer);
    b.disabled = !isHost;
  });

  // Trio Simple/Spicy toggle in Waiting Room
  waitTrioVariant.classList.toggle('hidden', !isTrio);
  if (isTrio) {
    document.getElementById('btn-wait-simple').classList.toggle('active', g.variant !== 'spicy');
    document.getElementById('btn-wait-spicy').classList.toggle('active', g.variant === 'spicy');
    document.getElementById('btn-wait-simple').disabled = !isHost;
    document.getElementById('btn-wait-spicy').disabled = !isHost;
  }

  // Munchkin Selectable Expansions in Waiting Room (editable by Host before starting!)
  const isMunchkin = g.gameType === 'munchkin';
  waitMunchkinExp.classList.toggle('hidden', !isMunchkin);
  if (isMunchkin) {
    const uiMod = ensureExtraUI(() => {
      if (appState.screen === 'waiting' && appState.game?.gameType === 'munchkin') renderWaitingRoom();
    });
    if (uiMod) {
      uiMod.renderMunchkinExpansionsPicker(
        waitMunchkinPicker,
        g.enabledExpansions || [],
        (nextList) => {
          appState.munchkinExpansions = nextList;
          client.send({ type: 'munchkin_set_expansions', expansions: nextList });
        },
        !isHost
      );
    } else if (waitMunchkinPicker) {
      waitMunchkinPicker.innerHTML = '<div style="font-size:12px;color:#94a3b8;padding:4px;">⏳ Cargando expansiones...</div>';
    }
  }

  // Bang! Cards OR Dice Mode Toggle in Waiting Room (editable by Host before starting!)
  const isBang = g.gameType === 'bang';
  waitBangMode.classList.toggle('hidden', !isBang);
  if (isBang) {
    document.getElementById('btn-wait-bang-cards').classList.toggle('active', g.mode !== 'dice');
    document.getElementById('btn-wait-bang-dice').classList.toggle('active', g.mode === 'dice');
    document.getElementById('btn-wait-bang-cards').disabled = !isHost;
    document.getElementById('btn-wait-bang-dice').disabled = !isHost;
  }

  // Codenames Words OR Pictures Mode Toggle in Waiting Room (editable by Host before starting!)
  const isCodenames = g.gameType === 'codenames';
  waitCodenamesMode.classList.toggle('hidden', !isCodenames);
  if (isCodenames) {
    document.getElementById('btn-wait-codenames-words').classList.toggle('active', g.mode !== 'pictures');
    document.getElementById('btn-wait-codenames-pictures').classList.toggle('active', g.mode === 'pictures');
    document.getElementById('btn-wait-codenames-words').disabled = !isHost;
    document.getElementById('btn-wait-codenames-pictures').disabled = !isHost;
  }

  // Hitster Players (2-10), Teams & Thematic Song Packs in Waiting Room (editable by Host before starting!)
  waitHitsterConfig.classList.toggle('hidden', !isHitster);
  waitHitsterPacks.classList.toggle('hidden', !isHitster);
  if (isHitster) {
    const uiMod = ensureExtraUI(() => {
      if (appState.screen === 'waiting' && appState.game?.gameType === 'hitster') renderWaitingRoom();
    });
    if (uiMod) {
      uiMod.renderHitsterSetupPanel(
        waitHitsterSetup,
        {
          playMode: g.playMode || 'online',
          targetPlayers: g.targetPlayers || 4,
          teamMode: Boolean(g.teamMode),
          teamCount: g.teamCount || 2,
          teams: g.teams || []
        },
        (nextCfg) => {
          appState.hitsterConfig = { ...appState.hitsterConfig, ...nextCfg };
          client.send({
            type: 'hitster_set_config',
            config: {
              targetPlayers: nextCfg.targetPlayers,
              teamMode: nextCfg.teamMode,
              teamCount: nextCfg.teamCount,
              teams: nextCfg.teams
            }
          });
        },
        { mode: 'waiting', readOnly: !isHost, minPlayers: Math.max(2, g.players.length) }
      );
      uiMod.renderHitsterPacksPicker(
        waitHitsterPicker,
        g.enabledPacks || HITSTER_PACKS.map((p) => p.id),
        (nextPacks) => {
          appState.hitsterPacks = nextPacks;
          client.send({ type: 'hitster_set_packs', packs: nextPacks });
        },
        !isHost
      );
    } else if (waitHitsterSetup) {
      waitHitsterSetup.innerHTML = '<div style="font-size:12px;color:#94a3b8;padding:4px;">⏳ Cargando Hitster...</div>';
    }
  }

  // Game Night Session Scoreboard in Waiting Room
  renderSessionNightBox(waitSessionNight, g.sessionNight);

  const hitsterTeams = isHitster && g.teamMode ? g.teams || [] : [];
  waitingSeats.innerHTML = '';
  for (let idx = 0; idx < Math.min(maxSeats, displaySlots); idx++) {
    const p = g.players[idx];
    const row = document.createElement('div');
    row.className = 'seat-row';
    if (p) {
      const assignedTeam = hitsterTeams.find((t) => t.id === p.teamId);
      row.style.borderLeftColor = assignedTeam ? assignedTeam.color : p.color;
      const dot = p.connected === false ? '🟡' : '🟢';
      const left = document.createElement('span');
      left.textContent = `${dot} ${p.name} ${p.id === g.hostPlayerId ? '👑' : ''}`;
      row.appendChild(left);

      const rightWrap = document.createElement('div');
      rightWrap.className = 'seat-controls';

      if (hitsterTeams.length > 0) {
        const canChange = isHost || p.id === appState.myPlayerId;
        for (const t of hitsterTeams) {
          const isMember = p.teamId === t.id;
          const tb = document.createElement('button');
          tb.type = 'button';
          tb.disabled = !canChange;
          tb.style.cssText = `padding:2px 6px;border-radius:6px;font-size:10.5px;font-weight:700;cursor:${canChange ? 'pointer' : 'default'};border:1px solid ${isMember ? t.color : 'rgba(148,163,184,0.28)'};background:${isMember ? 'rgba(30,41,59,0.95)' : 'transparent'};color:${isMember ? '#f8fafc' : '#94a3b8'};`;
          tb.textContent = `${t.icon} ${t.name.slice(0, 10)}`;
          if (canChange) {
            tb.addEventListener('click', () => {
              client.send({ type: 'hitster_join_team', targetPlayerId: p.id, teamId: t.id });
            });
          }
          rightWrap.appendChild(tb);
        }
      } else {
        const lbl = document.createElement('span');
        lbl.style.cssText = 'color:#94a3b8;font-size:11.5px;margin-right:4px;';
        lbl.textContent = p.connected === false ? 'Reconectando...' : `Asiento ${idx + 1}`;
        rightWrap.appendChild(lbl);
      }

      // Host seat controls: reorder (↑/↓), transfer host (👑), kick (✕)
      if (isHost && g.players.length > 1) {
        const bUp = document.createElement('button');
        bUp.type = 'button';
        bUp.className = 'seat-ctrl-btn';
        bUp.textContent = '↑';
        bUp.title = 'Subir asiento';
        bUp.disabled = idx === 0;
        bUp.addEventListener('click', () => client.send({ type: 'move_seat', fromIndex: idx, toIndex: idx - 1 }));
        rightWrap.appendChild(bUp);

        const bDown = document.createElement('button');
        bDown.type = 'button';
        bDown.className = 'seat-ctrl-btn';
        bDown.textContent = '↓';
        bDown.title = 'Bajar asiento';
        bDown.disabled = idx >= g.players.length - 1;
        bDown.addEventListener('click', () => client.send({ type: 'move_seat', fromIndex: idx, toIndex: idx + 1 }));
        rightWrap.appendChild(bDown);

        if (p.id !== g.hostPlayerId && !p.isAI) {
          const bCrown = document.createElement('button');
          bCrown.type = 'button';
          bCrown.className = 'seat-ctrl-btn crown';
          bCrown.textContent = '👑';
          bCrown.title = `Ceder anfitrión a ${p.name}`;
          bCrown.addEventListener('click', () => client.send({ type: 'transfer_host', targetPlayerId: p.id }));
          rightWrap.appendChild(bCrown);

          const bKick = document.createElement('button');
          bKick.type = 'button';
          bKick.className = 'seat-ctrl-btn danger';
          bKick.textContent = '✕';
          bKick.title = `Retirar a ${p.name} de la mesa`;
          bKick.addEventListener('click', () => client.send({ type: 'kick_player', targetPlayerId: p.id }));
          rightWrap.appendChild(bKick);
        }
      }
      row.appendChild(rightWrap);
    } else {
      row.style.borderLeftColor = '#334155';
      row.style.opacity = '0.55';
      row.innerHTML = `<span>Asiento libre (Bot IA o amigo)</span><span style="color:#64748b;font-size:11.5px;">Asiento ${idx + 1}</span>`;
    }
    waitingSeats.appendChild(row);
  }

  // Keep QR box synced if open
  if (appState.qrOpen && waitQrBox && waitQrSvg && appState.roomId) {
    waitQrBox.classList.remove('hidden');
    if (waitQrCode) waitQrCode.textContent = appState.roomId;
    if (waitQrBox.dataset.renderedRoom !== appState.roomId) {
      waitQrBox.dataset.renderedRoom = appState.roomId;
      const url = `${window.location.origin}/?room=${encodeURIComponent(appState.roomId)}`;
      renderInviteQR(waitQrSvg, url);
    }
  } else if (waitQrBox) {
    waitQrBox.classList.add('hidden');
  }

  btnStartBots.style.background = def.gradient;
  if (isHitster) {
    const tSeats = g.targetPlayers || 4;
    btnStartBots.querySelector('span').textContent = g.teamMode
      ? `🎲 Iniciar Partida (${tSeats} jug. · ${g.teamCount || 2} equipos)`
      : `🎲 Iniciar Partida (${tSeats} jugadores con Bots IA)`;
  } else {
    btnStartBots.querySelector('span').textContent = `🎲 Iniciar Partida (${displaySlots} jugadores · completar con Bots IA)`;
  }
  btnStartBots.classList.toggle('hidden', !isHost);
  btnStartHumans.classList.toggle('hidden', !isHost || g.players.length < minSeats);
  btnWaitSwitchGame?.classList.toggle('hidden', !isHost);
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
    fujiHandCards.innerHTML = `<div style="padding:14px;color:#fde047;font-weight:700;font-size:13px;">🚨 ¡0 cartas en mano! Si tu carta (o tu alianza) sobrevive hasta descartarse sin ser barrida, ¡GANAS!</div>`;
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

    const fArt = getGameArtUrl('fuji', `fuji_${v}`);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `trio-hand-card ${canPlay ? 'actionable' : ''}`;
    btn.style.background = fArt
      ? `linear-gradient(180deg, rgba(11,17,32,0.18) 0%, rgba(11,17,32,0.34) 55%, rgba(11,17,32,0.92) 100%), url('${fArt}') center/cover`
      : `linear-gradient(155deg, ${st.bg}, #0b1120)`;
    btn.style.borderColor = canPlay ? (existing ? '#facc15' : st.border) : 'rgba(255,255,255,0.2)';
    btn.style.position = 'relative';
    if (fArt) {
      btn.style.width = '112px';
      btn.style.minHeight = '126px';
      btn.style.justifyContent = 'space-between';
      btn.style.padding = '6px 6px 7px';
    }
    btn.title = `${v} · ${st.title} (${st.tier})`;
    btn.innerHTML = `
      <span class="hand-card-zoom-btn" data-fuji-zoom="1" title="Ver carta en grande">🔍</span>
      <div style="width:100%;display:flex;justify-content:space-between;align-items:center;padding-right:20px;">
        <span class="trio-card-num" style="font-size:24px;line-height:1;color:${v >= 16 ? '#fde047' : '#fff'};text-shadow:0 2px 8px rgba(0,0,0,0.98);">${v}</span>
        <span style="font-size:16px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.9));">${st.emoji}</span>
      </div>
      <div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:2px;">
        <div style="font-size:9.5px;font-weight:800;color:#f8fafc;text-shadow:0 1px 4px rgba(0,0,0,0.98);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${st.title}</div>
        ${tagHtml}
      </div>
    `;
    btn.querySelector('[data-fuji-zoom]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      openGenericCardPreviewModal({
        badge: `FUJI FLUSH · ${st.tier.toUpperCase()}`,
        pill: `${v}`,
        title: `${st.emoji} ${v} · ${st.title}`,
        desc: `Hay ×${copies} copia(s) del ${v} en el mazo. Si otros jugadores juegan el mismo número, sumáis vuestras fuerzas en una alianza; cuando el líder vuelve a jugar, todos los aliados descartan sin robar.`,
        footerLeft: existing ? `🔥 En mesa ahora: alianza = ${existing.total}` : `🗻 Fuerza individual: ${v}`,
        artUrl: fArt,
        accent: st.border,
        bg: st.bg,
        emoji: st.emoji
      });
    });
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

      const tArt = getGameArtUrl('trio', `trio_${card.value}`);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `trio-hand-card ${actionable ? 'actionable' : ''} ${card.revealed ? 'revealed-card' : ''}`;
      el.style.background = tArt
        ? `linear-gradient(180deg, rgba(11,17,32,0.42) 0%, rgba(11,17,32,0.88) 100%), url('${tArt}') center/cover`
        : `linear-gradient(155deg, ${def.bg}, #0b1120)`;
      el.style.borderColor = actionable ? '#facc15' : def.color;
      el.style.position = 'relative';
      if (tArt) el.style.width = '102px';

      const edgeLabel = isMin && isMax ? '↓/↑ Tocar' : isMin ? '↓ Menor' : isMax ? '↑ Mayor' : '';
      const bottomBadge = actionable
        ? `<div class="trio-card-edge-tag">${edgeLabel}</div>`
        : `<div class="trio-card-spicy">${def.isGolden ? '👑 GANA' : `🌶️ ${linked.join('·')}`}</div>`;

      el.innerHTML = `
        <span class="hand-card-zoom-btn" data-trio-zoom="1" title="Ver carta en grande">🔍</span>
        <div class="trio-card-num" style="color:${def.isGolden ? '#fde047' : '#fff'};text-shadow:0 2px 6px rgba(0,0,0,0.95);">${card.value}</div>
        <div class="trio-card-emoji" style="text-shadow:0 2px 6px rgba(0,0,0,0.9);">${def.emoji}</div>
        ${bottomBadge}
      `;

      el.querySelector('[data-trio-zoom]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        openGenericCardPreviewModal({
          badge: `TRÍO · CARTA ${card.value}`,
          pill: `${card.value}`,
          title: `${def.emoji} ${card.value} · ${def.name}`,
          desc: def.isGolden
            ? '¡El 7 Dorado! Consigue el Trío de Sietes para ganar la partida instantáneamente en cualquier modo.'
            : `Reúne las 3 copias del ${card.value} para ganar su Trío. En modo Picante conecta con: ${linked.join(' · ')}.`,
          footerLeft: def.isGolden ? '👑 Victoria Instantánea' : `🌶️ Enlaces Picantes: ${linked.join(' · ')}`,
          artUrl: tArt,
          accent: def.color,
          bg: def.bg,
          emoji: def.emoji
        });
      });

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
// MACHI BILBAO HUD RENDERERS (Preserved & Polished)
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
    const rt = LANDMARKS.radio_tower;
    turnBanner.textContent = mine
      ? `${rt.emoji} ${rt.name} · Sacaste ${g.lastRoll?.sum}: ¿mantener o relanzar?`
      : `${rt.emoji} ${active?.name} decide con ${rt.name}...`;
  } else if (g.phase === 'swap_decision') {
    const bc = ESTABLISHMENTS.business_center;
    turnBanner.textContent = mine
      ? `${bc.emoji} ${bc.name} · Elige el intercambio`
      : `${bc.emoji} ${active?.name} intercambia establecimientos...`;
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
      bPass.textContent = hasAirport ? `✈️ Pasar (+5🪙 ${LANDMARKS.airport.name})` : '⏭️ Pasar / Ahorrar';
      bPass.addEventListener('click', () => client.send({ type: 'pass' }));
      actionBar.appendChild(bPass);
    }
  }

  renderMachiKoroMarket();
  renderSwapModal();
}

function renderCardArtHTML(cardId, name, emoji, colorKey) {
  const artUrl = getCardArtUrl(cardId);
  if (artUrl) {
    return `
      <div class="mk-card-art">
        <img class="mk-card-img" src="${artUrl}" alt="${name}" loading="lazy" decoding="async" />
        <span class="mk-card-zoom" role="button" tabindex="0" data-zoom-card="${cardId}" title="Ampliar ilustración">🔍</span>
      </div>
    `;
  }
  return `
    <div class="mk-card-art art-placeholder art-${colorKey}">
      <div class="mk-art-skyline"></div>
      <span class="mk-art-emblem">${emoji}</span>
      <span class="mk-art-tag">BILBAO</span>
    </div>
  `;
}

function openCardPreviewModal(cardId) {
  if (!cardPreviewModal || !cardPreviewBox) return;
  const lm = LANDMARKS[cardId];
  const est = ESTABLISHMENTS[cardId];
  const artUrl = getCardArtUrl(cardId);
  if (!lm && !est) return;

  if (lm) {
    const scopeTxt =
      lm.scope === 'global'
        ? '🌍 Efecto Global (Todos)'
        : lm.scope === 'owner'
          ? '★ Efecto Personal (Solo tú)'
          : '⚡ Efecto Instantáneo';
    cardPreviewBox.innerHTML = `
      <div class="mk-preview-card mk-theme-landmark is-landmark">
        <div class="mk-preview-head" style="background:linear-gradient(90deg,#b45309,#d97706);">
          <span>🏛️ MONUMENTO DE BILBAO</span>
          <span>${scopeTxt}</span>
        </div>
        <div class="mk-preview-title-band">${lm.name.toUpperCase()}</div>
        ${artUrl ? `<div class="mk-preview-art"><img src="${artUrl}" alt="${lm.name}" /></div>` : `<div class="mk-preview-art art-placeholder art-landmark"><span class="mk-art-emblem" style="font-size:64px;">${lm.emoji}</span></div>`}
        <div class="mk-preview-seal" style="background:#d97706;">${lm.emoji}</div>
        <div class="mk-preview-body">
          <p class="mk-preview-desc">${lm.desc}</p>
          <div class="mk-preview-foot">
            <span class="mk-preview-cost-pill">${lm.costs.join(' / ')} 🪙</span>
            <button type="button" id="btn-close-card-preview" class="mk-preview-close-btn">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  } else {
    const col = CARD_COLORS[est.color];
    const iconDef = ICONS[est.icon];
    cardPreviewBox.innerHTML = `
      <div class="mk-preview-card mk-theme-${est.color}">
        <div class="mk-preview-head" style="background:${col.hex};">
          <span class="mk-preview-roll-pill">${formatRolls(est.rolls)}</span>
          <span>${col.label} · ${col.triggerText}</span>
        </div>
        <div class="mk-preview-title-band">${est.name.toUpperCase()}</div>
        ${artUrl ? `<div class="mk-preview-art"><img src="${artUrl}" alt="${est.name}" /></div>` : `<div class="mk-preview-art art-placeholder art-${est.color}"><span class="mk-art-emblem" style="font-size:64px;">${est.emoji}</span></div>`}
        <div class="mk-preview-seal" style="background:${col.hex};">${iconDef.emoji}</div>
        <div class="mk-preview-body">
          <p class="mk-preview-desc">${est.desc}</p>
          <div class="mk-preview-foot">
            <span class="mk-coin-medallion lg">${est.cost}</span>
            <button type="button" id="btn-close-card-preview" class="mk-preview-close-btn">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  cardPreviewModal.classList.remove('hidden');
  document.getElementById('btn-close-card-preview')?.addEventListener('click', () => {
    cardPreviewModal.classList.add('hidden');
  });
}

function attachCardZoomHandler(cardEl, cardId) {
  const zBtn = cardEl.querySelector('.mk-card-zoom');
  if (!zBtn) return;
  zBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    openCardPreviewModal(cardId);
  });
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
      marketCards.innerHTML = `<div style="padding:14px;color:#94a3b8;font-size:13px;">Aún no tienes edificios en tu Bilbao. ¡Compra tu primer establecimiento en el Mazo 1–6!</div>`;
      return;
    }
    for (const lmId of me.landmarks) {
      const lm = LANDMARKS[lmId];
      const el = document.createElement('div');
      el.className = 'mk-card mk-card-landmark mk-theme-landmark';
      el.innerHTML = `
        <div class="mk-card-head" style="background:linear-gradient(90deg,#b45309,#d97706);">
          <span class="mk-lm-badge">🏛️ MONUMENTO</span>
          <span class="mk-stock-pill">${lm.scope === 'global' ? '🌍' : '★'}</span>
        </div>
        <div class="mk-card-namebar">${lm.name}</div>
        ${renderCardArtHTML(lmId, lm.name, lm.emoji, 'landmark')}
        <div class="mk-card-seal" style="background:#d97706;">${lm.emoji}</div>
        <div class="mk-card-body">
          <div class="mk-card-desc">${lm.desc}</div>
          <div class="mk-card-foot"><span class="mk-owned-tag">CONSTRUIDO</span></div>
        </div>
      `;
      attachCardZoomHandler(el, lmId);
      marketCards.appendChild(el);
    }
    for (const [cardId, qty] of ests) {
      const c = ESTABLISHMENTS[cardId];
      const col = CARD_COLORS[c.color];
      const el = document.createElement('div');
      el.className = `mk-card mk-theme-${c.color}`;
      el.innerHTML = `
        <div class="mk-card-head" style="background:${col.hex};">
          <span class="mk-roll-pill">${formatRolls(c.rolls)}</span>
          <span class="mk-stock-pill">×${qty}</span>
        </div>
        <div class="mk-card-namebar">${c.name}</div>
        ${renderCardArtHTML(cardId, c.name, c.emoji, c.color)}
        <div class="mk-card-seal" style="background:${col.hex};">${ICONS[c.icon].emoji}</div>
        <div class="mk-card-body">
          <div class="mk-card-desc">${c.desc}</div>
          <div class="mk-card-foot"><span class="mk-owned-tag">${col.triggerText}</span></div>
        </div>
      `;
      attachCardZoomHandler(el, cardId);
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
      btn.className = `mk-card mk-card-landmark mk-theme-landmark ${allowed ? 'can-buy' : 'disabled'}`;
      btn.innerHTML = `
        <div class="mk-card-head" style="background:linear-gradient(90deg,#b45309,#d97706);">
          <span class="mk-lm-badge">🏛️ MONUMENTO</span>
          <span class="mk-stock-pill">${lm.scope === 'global' ? '🌍' : lm.scope === 'owner' ? '★' : '⚡'}</span>
        </div>
        <div class="mk-card-namebar">${lm.name}</div>
        ${renderCardArtHTML(slot.cardId, lm.name, lm.emoji, 'landmark')}
        <div class="mk-card-seal" style="background:#d97706;">${lm.emoji}</div>
        <div class="mk-card-body">
          <div class="mk-card-desc">${lm.desc}</div>
          <div class="mk-card-foot">
            <span class="tier-prices">${lm.costs.map((c, idx) => (idx === ownedCount ? `<b>${c}</b>` : c)).join(' / ')}</span>
            ${allowed ? '<span class="mk-buy-pill gold">Construir</span>' : ''}
          </div>
        </div>
      `;
      attachCardZoomHandler(btn, slot.cardId);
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
    btn.className = `mk-card mk-theme-${c.color} ${allowed ? 'can-buy' : 'disabled'}`;
    btn.innerHTML = `
      <div class="mk-card-head" style="background:${col.hex};">
        <span class="mk-roll-pill">${formatRolls(c.rolls)}</span>
        <span class="mk-stock-pill">×${slot.count}</span>
      </div>
      <div class="mk-card-namebar">${c.name}</div>
      ${renderCardArtHTML(slot.cardId, c.name, c.emoji, c.color)}
      <div class="mk-card-seal" style="background:${col.hex};">${ICONS[c.icon].emoji}</div>
      <div class="mk-card-body">
        <div class="mk-card-desc">${c.desc}</div>
        <div class="mk-card-foot">
          <span class="mk-coin-medallion">${c.cost}</span>
          ${allowed ? '<span class="mk-buy-pill">Comprar</span>' : ''}
        </div>
      </div>
    `;
    attachCardZoomHandler(btn, slot.cardId);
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
    if (!c || c.color === 'purple') continue;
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
      if (!c || c.color === 'purple') continue;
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
    sfx.playWin();
    spawnVictoryConfetti();
    recordVictoryIntoProfile(g);
  }
  victoryModal.classList.remove('hidden');
  const isTrio = g.gameType === 'trio';
  const isFuji = g.gameType === 'fujiflush';
  const isTavern = g.gameType === 'littletavern';
  const isPets = g.gameType === 'powerhungrypets';
  const isCamel = g.gameType === 'camelup';
  const isDow = g.gameType === 'deadofwinter';
  const isCatan = g.gameType === 'catan';
  const isIberia = g.gameType === 'iberia';
  const isKot = g.gameType === 'kingoftokyo';
  const isExtra = EXTRA_GAME_TYPES.includes(g.gameType);

  if (isDow) {
    if (Array.isArray(g.winnerSeats) && g.winnerSeats.length > 0) {
      const names = g.winnerSeats.map((s) => g.players[s]?.name).filter(Boolean).join(', ');
      victoryTitle.textContent = `❄️ ¡Sobreviven y Ganan: ${names}!`;
    } else {
      victoryTitle.textContent = '💀 ¡El Invierno ha Vencido!';
    }
  } else if (g.gameType === 'forbiddenisland') {
    victoryTitle.textContent = g.coopWon ? '🚁 ¡Victoria Cooperativa!' : '🌊 ¡La Isla se Hundió!';
  } else if (g.gameType === 'codenames' || g.gameType === 'bang' || g.gameType === 'mus' || g.gameType === 'impostor') {
    victoryTitle.textContent = '🏆 ¡Fin de la Partida!';
  } else if (g.gameType === 'hitster' && g.teamMode && g.teams?.length) {
    const winTeam = g.teams.find((t) => t.id === g.winnerTeamId) || g.teams[0];
    victoryTitle.textContent = winTeam ? `🏆 ¡${winTeam.icon} ${winTeam.name} Gana!` : '🏆 ¡Fin de la Partida!';
  } else if ((isFuji || isCamel || isIberia) && Array.isArray(g.winnerSeats) && g.winnerSeats.length > 1) {
    const names = g.winnerSeats.map((s) => g.players[s]?.name).filter(Boolean).join(' & ');
    victoryTitle.textContent = `🤝 ¡${names} Ganan!`;
  } else {
    const winner = g.players[g.winnerSeat];
    victoryTitle.textContent = winner ? `🏆 ¡${winner.name} Gana!` : '¡Fin de la Partida!';
  }
  victoryReason.textContent = g.winReason;

  // Game Night cumulative scoreboard & Host Switch-Game button (shown on ALL 30 games!)
  const isVictoryHost = g.hostPlayerId === appState.myPlayerId && !appState.isSpectator && !g.isSpectator;
  btnVictorySwitchGame?.classList.toggle('hidden', !isVictoryHost);
  renderSessionNightBox(victorySessionNight, g.sessionNight);

  if (g.gameType === 'hitster' && g.teamMode && g.teams?.length) {
    const sortedTeams = [...g.teams].sort((a, b) => (b.timeline?.length || 0) - (a.timeline?.length || 0) || (b.tokens || 0) - (a.tokens || 0));
    victoryStandings.innerHTML = sortedTeams
      .map(
        (t, i) => `<div class="seat-row" style="border-left-color:${t.color}">
          <span><strong>#${i + 1}</strong> ${t.icon} ${t.name} <small style="color:#94a3b8">(${(t.members || []).map((m) => m.name).join(', ')})</small></span>
          <span>💿 ${t.timeline?.length || 0}/${g.targetCards} éxitos · 🪙 ${t.tokens}</span>
        </div>`
      )
      .join('');
    return;
  }

  if (g.gameType === 'mus' && g.pairScores) {
    const pairs = [
      { idx: 0, label: '🟥 Pareja A', color: '#ef4444', score: g.pairScores[0] || 0, members: g.players.filter((p) => p.pair === 0) },
      { idx: 1, label: '🟦 Pareja B', color: '#3b82f6', score: g.pairScores[1] || 0, members: g.players.filter((p) => p.pair === 1) }
    ].sort((a, b) => b.score - a.score);
    victoryStandings.innerHTML = pairs
      .map(
        (pr, i) => `<div class="seat-row" style="border-left-color:${pr.color}">
          <span><strong>#${i + 1}</strong> ${pr.label} <small style="color:#94a3b8">(${pr.members.map((m) => m.name).join(' & ')})</small></span>
          <span>🫘 ${pr.score}/${g.targetScore || 40} piedras</span>
        </div>`
      )
      .join('');
    return;
  }

  const sorted = [...g.players].sort((a, b) =>
    isTrio
      ? b.trios.length - a.trios.length
      : isFuji
        ? a.handCount - b.handCount
        : isTavern || isCamel
          ? b.coins - a.coins
          : isPets
            ? b.tokens - a.tokens
            : isDow
              ? Number(b.wonMatch) - Number(a.wonMatch)
              : isCatan || g.gameType === 'splendor'
                ? b.vp - a.vp
                : isIberia || g.gameType === 'sushigo' || g.gameType === 'dixit' || g.gameType === 'domino' || g.gameType === 'impostor' || g.gameType === 'sevenwonders' || g.gameType === 'citadels'
                  ? (b.score || 0) - (a.score || 0)
                  : g.gameType === 'continental'
                    ? (a.score || 0) - (b.score || 0)
                    : g.gameType === 'kaboom'
                      ? (b.kredits || 0) - (a.kredits || 0)
                      : g.gameType === 'parchis'
                        ? (b.inGoal || 0) - (a.inGoal || 0)
                        : g.gameType === 'oca'
                          ? (b.square || 0) - (a.square || 0)
                          : g.gameType === 'explodingkittens'
                            ? Number(b.alive) - Number(a.alive)
                            : isKot
                              ? Number(b.alive) - Number(a.alive) || b.vp - a.vp || b.hp - a.hp
                              : g.gameType === 'virus'
                                ? (b.healthyCount || 0) - (a.healthyCount || 0)
                                : g.gameType === 'munchkin'
                                  ? (b.level || 1) - (a.level || 1)
                                  : g.gameType === 'hitster'
                                    ? (b.timeline?.length || 0) - (a.timeline?.length || 0)
                                    : g.gameType === 'bang'
                                      ? Number(b.alive) - Number(a.alive) || (b.hp || 0) - (a.hp || 0)
                                      : isExtra
                                        ? 0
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
                : isDow
                  ? `${p.revealedObjective?.isBetrayer ? '🗡️ TRAIDOR' : '🛡️ Leal'} · ${p.wonMatch ? '🏆 ¡GANÓ!' : '💀 Falló'}`
                  : isCatan
                    ? `🏝️ ${p.vp} PV`
                    : isIberia
                      ? `🚂 ${p.score} pts`
                      : isKot
                        ? `${p.monster?.emoji || '🦖'} ⭐ ${p.vp} · ${p.alive ? `❤️ ${p.hp}` : '💀 KO'}`
                        : g.gameType === 'virus'
                          ? `🏥 ${p.healthyCount}/4 órganos sanos`
                          : g.gameType === 'munchkin'
                            ? `🪓 Nivel ${p.level}/10 · ⚔️ ${p.strength}`
                            : g.gameType === 'bang'
                              ? `${p.role?.emoji || '🤠'} ${p.role?.name || ''} · ${p.alive ? `❤️ ${p.hp}` : '💀 KO'}`
                              : g.gameType === 'sushigo'
                                ? `🍣 ${p.score} pts · 🍮 ${p.puddings}`
                                : g.gameType === 'forbiddenisland'
                                  ? `${p.role?.emoji || '🏝️'} ${p.role?.name || ''}`
                                  : g.gameType === 'hitster'
                                    ? `💿 ${p.timeline?.length || 0}/${g.targetCards} éxitos · 🪙 ${p.tokens}`
                                    : g.gameType === 'awkwardguests'
                                      ? `🔎 ${p.cluesCount || 0} pistas`
                                      : g.gameType === 'splendor'
                                        ? `💎 ${p.vp} Prestigio · 🃏 ${p.cardsCount}`
                                        : g.gameType === 'codenames'
                                          ? `${p.team === 'red' ? '🔴 Rojo' : '🔵 Azul'} (${p.role === 'spymaster' ? 'Jefe' : 'Agente'})`
                                          : g.gameType === 'explodingkittens'
                                            ? `${p.alive ? '😼 ¡Superviviente!' : '💥 Explotó'}`
                                            : g.gameType === 'dixit'
                                              ? `🎨 ${p.score} pts`
                                              : g.gameType === 'parchis'
                                                ? `🏁 ${p.inGoal || 0}/4 fichas en meta`
                                                : g.gameType === 'domino'
                                                  ? `🁣 ${p.score} pts`
                                                  : g.gameType === 'oca'
                                                    ? `🦆 Casilla ${p.square}/63`
                                                    : g.gameType === 'continental'
                                                      ? `🂡 ${p.score} pts (menor gana)`
                                                      : g.gameType === 'kaboom'
                                                        ? `🛸 🪙 ${p.kredits || 0} Kréditos · 🦖 ${(p.platform || []).length} dinos`
                                                        : g.gameType === 'impostor'
                                                          ? `${p.seatIndex === g.impostorSeat ? '🔪 Impostor' : '🕵️ Tripulante'} · ⭐ ${p.score || 0} pts`
                                                          : g.gameType === 'sevenwonders'
                                                            ? `🏛️ ${p.score} PV · ⚔️ ${p.militaryTokens}`
                                                            : g.gameType === 'citadels'
                                                              ? `🏰 ${p.score} PV · ${(p.city || []).length} distritos`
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

  // Bang! Cards OR Dice mode selector (Lobby)
  const btnBangCards = document.getElementById('btn-bang-cards');
  const btnBangDice = document.getElementById('btn-bang-dice');
  btnBangCards.addEventListener('click', () => {
    appState.bangMode = 'cards';
    btnBangCards.classList.add('active');
    btnBangDice.classList.remove('active');
  });
  btnBangDice.addEventListener('click', () => {
    appState.bangMode = 'dice';
    btnBangDice.classList.add('active');
    btnBangCards.classList.remove('active');
  });

  // Bang! Cards OR Dice mode selector (Waiting Room)
  document.getElementById('btn-wait-bang-cards').addEventListener('click', () => {
    appState.bangMode = 'cards';
    client.send({ type: 'bang_set_mode', mode: 'cards' });
  });
  document.getElementById('btn-wait-bang-dice').addEventListener('click', () => {
    appState.bangMode = 'dice';
    client.send({ type: 'bang_set_mode', mode: 'dice' });
  });

  // Codenames Words OR Pictures mode selector (Lobby)
  const btnCodeWords = document.getElementById('btn-codenames-words');
  const btnCodePics = document.getElementById('btn-codenames-pictures');
  btnCodeWords.addEventListener('click', () => {
    appState.codenamesMode = 'words';
    btnCodeWords.classList.add('active');
    btnCodePics.classList.remove('active');
  });
  btnCodePics.addEventListener('click', () => {
    appState.codenamesMode = 'pictures';
    btnCodePics.classList.add('active');
    btnCodeWords.classList.remove('active');
  });

  // Codenames Words OR Pictures mode selector (Waiting Room)
  document.getElementById('btn-wait-codenames-words').addEventListener('click', () => {
    appState.codenamesMode = 'words';
    client.send({ type: 'codenames_set_mode', mode: 'words' });
  });
  document.getElementById('btn-wait-codenames-pictures').addEventListener('click', () => {
    appState.codenamesMode = 'pictures';
    client.send({ type: 'codenames_set_mode', mode: 'pictures' });
  });

  // Universal AI Difficulty & Turn Timer toggles (Lobby)
  roomAiPicker?.querySelectorAll('.mini-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.aiDifficulty = btn.dataset.ai || 'normal';
      safeSet('tag_ai_diff', appState.aiDifficulty);
      sfx.playClick();
      roomAiPicker.querySelectorAll('.mini-opt').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  roomTimerPicker?.querySelectorAll('.mini-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.turnTimerSec = Number(btn.dataset.timer) || 0;
      safeSet('tag_turn_timer', String(appState.turnTimerSec));
      sfx.playClick();
      roomTimerPicker.querySelectorAll('.mini-opt').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // Universal AI Difficulty & Turn Timer toggles (Waiting Room - Host)
  waitAiPicker?.querySelectorAll('.mini-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      appState.aiDifficulty = btn.dataset.ai || 'normal';
      safeSet('tag_ai_diff', appState.aiDifficulty);
      sfx.playClick();
      client.send({ type: 'set_room_config', aiDifficulty: appState.aiDifficulty });
    });
  });
  waitTimerPicker?.querySelectorAll('.mini-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      appState.turnTimerSec = Number(btn.dataset.timer) || 0;
      safeSet('tag_turn_timer', String(appState.turnTimerSec));
      sfx.playClick();
      client.send({ type: 'set_room_config', turnTimerSec: appState.turnTimerSec });
    });
  });

  const joinWithMode = (mode) => {
    lobbyError.classList.add('hidden');
    const name = inputName.value.trim() || 'Jugador';
    safeSet('tag_name', name);
    const isHitster = appState.selectedGame === 'hitster';
    const hitsterConfigPayload = isHitster
      ? {
          ...appState.hitsterConfig,
          playMode: mode === 'local' ? 'local' : 'online',
          localPlayers: (appState.hitsterConfig.localPlayers || []).slice(0, appState.hitsterConfig.targetPlayers || 4)
        }
      : undefined;
    const sentImmediately = client.send({
      type: 'join',
      gameType: appState.selectedGame,
      mode,
      roomCode: inputRoomCode.value.trim().toUpperCase(),
      name,
      color: appState.selectedColor,
      sessionToken: appState.sessionToken,
      variant: appState.trioVariant,
      munchkinExpansions: appState.munchkinExpansions,
      bangMode: appState.bangMode,
      codenamesMode: appState.codenamesMode,
      hitsterPacks: appState.hitsterPacks,
      hitsterConfig: hitsterConfigPayload,
      targetSeats: isHitster ? appState.hitsterConfig?.targetPlayers || 4 : getTargetSeatsForGame(appState.selectedGame),
      aiDifficulty: appState.aiDifficulty,
      turnTimerSec: appState.turnTimerSec,
      spectate: mode === 'spectate'
    });
    if (!sentImmediately) {
      lobbyError.textContent = '⏳ Conectando con el servidor... entrarás en cuanto responda.';
      lobbyError.classList.remove('hidden');
    }
  };

  document.getElementById('btn-accept-invite').addEventListener('click', () => {
    joinSpecificRoom(inputRoomCode.value.trim().toUpperCase(), false);
  });
  btnHitsterLocalStart.addEventListener('click', () => joinWithMode('local'));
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
  btnSpectatePrivate?.addEventListener('click', () => {
    const code = inputRoomCode.value.trim().toUpperCase();
    if (!code) {
      lobbyError.textContent = 'Escribe el código de la sala que quieres ver como espectador.';
      lobbyError.classList.remove('hidden');
      return;
    }
    joinSpecificRoom(code, true);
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

  const getDefaultSeats = () => {
    if (appState.selectedGame === 'hitster') {
      return appState.game?.targetPlayers || appState.hitsterConfig?.targetPlayers || 4;
    }
    return appState.game?.roomConfig?.targetSeats || getTargetSeatsForGame(appState.selectedGame);
  };
  btnStartBots.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: true, totalSeats: getDefaultSeats() }));
  btnStartHumans.addEventListener('click', () => client.send({ type: 'start_game', fillWithBots: false }));
  document.getElementById('btn-rematch').addEventListener('click', () => {
    const isHitsterLocal = appState.game?.gameType === 'hitster' && appState.game?.playMode === 'local';
    client.send({ type: 'start_game', fillWithBots: !isHitsterLocal, totalSeats: getDefaultSeats() });
  });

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

  // Dead of Winter Dock tabs, collapse toggle & Crossroad choice buttons
  document.querySelectorAll('.dock-tab[data-dow-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.dowDockTab = tab.dataset.dowTab;
      appState.dowDockCollapsed = false;
      document.getElementById('btn-collapse-dow').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-dow-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderDeadOfWinterHUD();
    });
  });

  document.getElementById('btn-collapse-dow').addEventListener('click', (e) => {
    appState.dowDockCollapsed = !appState.dowDockCollapsed;
    e.currentTarget.textContent = appState.dowDockCollapsed ? '▴' : '▾';
    renderDeadOfWinterHUD();
  });

  btnDowCrA.addEventListener('click', () => client.send({ type: 'dow_crossroad_choice', choice: 'A' }));
  btnDowCrB.addEventListener('click', () => client.send({ type: 'dow_crossroad_choice', choice: 'B' }));

  // Catan Dock tabs & collapse toggle
  document.querySelectorAll('.dock-tab[data-catan-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.catanDockTab = tab.dataset.catanTab;
      appState.catanDockCollapsed = false;
      document.getElementById('btn-collapse-catan').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-catan-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderCatanHUD();
    });
  });

  document.getElementById('btn-collapse-catan').addEventListener('click', (e) => {
    appState.catanDockCollapsed = !appState.catanDockCollapsed;
    e.currentTarget.textContent = appState.catanDockCollapsed ? '▴' : '▾';
    renderCatanHUD();
  });

  // Ticket to Ride: Iberia Dock tabs, collapse toggle & ticket confirmation
  document.querySelectorAll('.dock-tab[data-iberia-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.iberiaDockTab = tab.dataset.iberiaTab;
      appState.iberiaDockCollapsed = false;
      document.getElementById('btn-collapse-iberia').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-iberia-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderIberiaHUD();
    });
  });

  document.getElementById('btn-collapse-iberia').addEventListener('click', (e) => {
    appState.iberiaDockCollapsed = !appState.iberiaDockCollapsed;
    e.currentTarget.textContent = appState.iberiaDockCollapsed ? '▴' : '▾';
    renderIberiaHUD();
  });

  document.getElementById('btn-confirm-iberia-tickets').addEventListener('click', () => {
    const keptIds = Array.from(appState.iberiaKeptTickets);
    if (keptIds.length < 1) {
      showToast('Debes quedarte al menos con 1 Billete de Destino.', 'error');
      return;
    }
    client.send({ type: 'iberia_keep_tickets', keptIds });
    appState.iberiaKeptTickets.clear();
  });

  // King of Tokyo Dock tabs, collapse toggle & Yield Tokyo modal
  document.querySelectorAll('.dock-tab[data-kot-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.kotDockTab = tab.dataset.kotTab;
      appState.kotDockCollapsed = false;
      document.getElementById('btn-collapse-kot').textContent = '▾';
      document.querySelectorAll('.dock-tab[data-kot-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderTokyoHUD();
    });
  });

  document.getElementById('btn-collapse-kot').addEventListener('click', (e) => {
    appState.kotDockCollapsed = !appState.kotDockCollapsed;
    e.currentTarget.textContent = appState.kotDockCollapsed ? '▴' : '▾';
    renderTokyoHUD();
  });

  document.getElementById('btn-kot-stay').addEventListener('click', () => {
    client.send({ type: 'kot_yield', yieldTokyo: false });
  });
  document.getElementById('btn-kot-leave').addEventListener('click', () => {
    client.send({ type: 'kot_yield', yieldTokyo: true });
  });

  // Universal Extra Dock collapse toggle
  document.getElementById('btn-collapse-extra').addEventListener('click', (e) => {
    const uiState = extraUIMod?.extraUIState;
    if (!uiState) return;
    uiState.dockCollapsed = !uiState.dockCollapsed;
    e.currentTarget.textContent = uiState.dockCollapsed ? '▴' : '▾';
    renderAll();
  });

  // Waiting Room QR code toggle
  btnToggleQr?.addEventListener('click', () => {
    if (!appState.roomId) return;
    appState.qrOpen = !appState.qrOpen;
    sfx.playClick();
    if (appState.qrOpen) {
      waitQrBox?.classList.remove('hidden');
      if (waitQrCode) waitQrCode.textContent = appState.roomId;
      if (waitQrBox) waitQrBox.dataset.renderedRoom = appState.roomId;
      const url = `${window.location.origin}/?room=${encodeURIComponent(appState.roomId)}`;
      renderInviteQR(waitQrSvg, url);
    } else {
      waitQrBox?.classList.add('hidden');
    }
  });

  // Game Night: Switch Game in Same Room modal & Copy WhatsApp Result
  btnWaitSwitchGame?.addEventListener('click', () => {
    sfx.playClick();
    openSwitchGameModal();
  });
  btnVictorySwitchGame?.addEventListener('click', () => {
    sfx.playClick();
    openSwitchGameModal();
  });
  document.getElementById('btn-close-switch-game')?.addEventListener('click', closeSwitchGameModal);
  switchGameModal?.addEventListener('click', (e) => {
    if (e.target === switchGameModal) closeSwitchGameModal();
  });
  switchGameSearch?.addEventListener('input', () => renderSwitchGameList(switchGameSearch.value));
  btnCopyResult?.addEventListener('click', copyVictoryResultForWhatsApp);

  // Fullscreen toggle in HUD
  const supportsFs = Boolean(document.fullscreenEnabled || document.documentElement.webkitRequestFullscreen);
  if (btnToggleFullscreen) {
    if (!supportsFs) {
      btnToggleFullscreen.classList.add('hidden');
    } else {
      const syncFsBtn = () => {
        const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        btnToggleFullscreen.classList.toggle('is-active', active);
        btnToggleFullscreen.title = active ? 'Salir de pantalla completa' : 'Pantalla completa';
      };
      btnToggleFullscreen.addEventListener('click', () => {
        sfx.playClick();
        const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        if (!active) {
          (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)?.call(document.documentElement)?.catch?.(() => {});
        } else {
          (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
        }
      });
      document.addEventListener('fullscreenchange', syncFsBtn);
      document.addEventListener('webkitfullscreenchange', syncFsBtn);
      syncFsBtn();
    }
  }

  // Player Local Profile, History & Achievements modal
  syncProfileButtonUI();
  btnOpenProfile?.addEventListener('click', () => {
    sfx.playClick();
    openProfileModal();
  });
  document.getElementById('btn-close-profile')?.addEventListener('click', closeProfileModal);
  profileModal?.addEventListener('click', (e) => {
    if (e.target === profileModal) closeProfileModal();
  });
  document.querySelectorAll('.profile-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      appState.profileTab = tab.dataset.profileTab || 'achievements';
      sfx.playClick();
      renderProfileModal();
    });
  });

  // PWA Service Worker & Install App Prompt
  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    const regSw = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (document.readyState === 'complete') regSw();
    else window.addEventListener('load', regSw);
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    appState.deferredInstallPrompt = e;
    btnInstallPwa?.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    appState.deferredInstallPrompt = null;
    btnInstallPwa?.classList.add('hidden');
    showToast('📲 ¡Tabletop Ander Games instalada como App!');
  });
  btnInstallPwa?.addEventListener('click', async () => {
    const promptEv = appState.deferredInstallPrompt;
    if (!promptEv) return;
    sfx.playClick();
    promptEv.prompt();
    try {
      const choice = await promptEv.userChoice;
      if (choice?.outcome === 'accepted') {
        appState.deferredInstallPrompt = null;
        btnInstallPwa.classList.add('hidden');
      }
    } catch {}
  });

  // Tabletop SFX mute button & Quick Reactions popover
  syncSfxButtonUI();
  btnToggleSfx?.addEventListener('click', () => {
    const muted = sfx.toggleMute();
    syncSfxButtonUI();
    showToast(muted ? '🔇 Sonidos de mesa silenciados' : '🔊 Sonidos de mesa activados');
  });

  btnReactions?.addEventListener('click', (e) => {
    e.stopPropagation();
    reactionTray?.classList.toggle('hidden');
    sfx.playClick();
  });
  reactionTray?.querySelectorAll('.reaction-opt').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const emoji = btn.dataset.emoji;
      if (emoji) client.send({ type: 'reaction', emoji });
      reactionTray.classList.add('hidden');
    });
  });
  document.addEventListener('click', (e) => {
    if (reactionTray && !reactionTray.classList.contains('hidden') && !e.target.closest('.reaction-anchor')) {
      reactionTray.classList.add('hidden');
    }
  });

  // Camera buttons
  const clearTopDownFlag = () => {
    appState.topDownActive = false;
    btnCamTopdown?.classList.remove('active');
  };
  document.getElementById('btn-cam-table').addEventListener('click', () => {
    clearTopDownFlag();
    sfx.playClick();
    if (appState.selectedGame !== 'machikoro2' && cameraCtrl) {
      const preset = getDefaultCameraPreset(appState.selectedGame);
      cameraCtrl.desiredTarget.set(0, 0, preset.targetZ);
      cameraCtrl.desiredDistance = preset.distance;
      cameraCtrl.desiredPhi = preset.phi;
    } else {
      cameraCtrl?.focusTable(Math.max(0, appState.mySeatIndex));
    }
  });
  btnCamTopdown?.addEventListener('click', () => {
    if (!cameraCtrl) return;
    sfx.playClick();
    if (!appState.topDownActive) {
      appState.savedCameraPhi = cameraCtrl.desiredPhi;
      appState.topDownActive = true;
      btnCamTopdown.classList.add('active');
      const preset = getDefaultCameraPreset(appState.selectedGame);
      cameraCtrl.desiredTarget.set(0, 0, appState.selectedGame === 'machikoro2' ? 0 : preset.targetZ);
      cameraCtrl.desiredPhi = 0.14;
      showToast('📐 Vista cenital activada');
    } else {
      appState.topDownActive = false;
      btnCamTopdown.classList.remove('active');
      const fallbackPhi = appState.selectedGame === 'machikoro2' ? 0.84 : getDefaultCameraPreset(appState.selectedGame).phi;
      cameraCtrl.desiredPhi = Math.max(0.32, appState.savedCameraPhi || fallbackPhi);
      showToast('🎥 Vista 3D angular restaurada');
    }
  });
  document.getElementById('btn-cam-my-town').addEventListener('click', () => {
    clearTopDownFlag();
    sfx.playClick();
    if (appState.selectedGame !== 'machikoro2' && cameraCtrl) {
      cameraCtrl.desiredTarget.set(0, 0, 10);
      cameraCtrl.desiredDistance = 26;
      cameraCtrl.desiredPhi = 0.88;
    } else {
      cameraCtrl?.focusSeat(Math.max(0, appState.mySeatIndex));
    }
  });
  document.getElementById('btn-cam-dice').addEventListener('click', () => {
    clearTopDownFlag();
    sfx.playClick();
    cameraCtrl?.focusDice();
  });
  document.getElementById('btn-cam-rotate').addEventListener('click', () => {
    sfx.playClick();
    cameraCtrl?.rotateStep(45);
  });

  document.getElementById('btn-toggle-quality').addEventListener('click', () => {
    if (!mkScene) return;
    const next = mkScene.qualityMode === 'high' ? 'perf' : 'high';
    mkScene.setQuality(next);
    showToast(next === 'high' ? '✨ Calidad Ultra 3D activada' : '⚡ Modo Rendimiento Móvil activado');
  });

  // Log & Chat drawer
  document.getElementById('btn-toggle-log').addEventListener('click', () => logDrawer.classList.toggle('hidden'));
  document.getElementById('btn-close-log').addEventListener('click', () => logDrawer.classList.add('hidden'));

  // Game Instructions modal (Lobby, Waiting Room, In-Game HUD & Selector)
  document.getElementById('btn-lobby-rules')?.addEventListener('click', () => openRulesModal(appState.selectedGame));
  document.getElementById('btn-wait-rules')?.addEventListener('click', () => openRulesModal(appState.game?.gameType || appState.selectedGame));
  document.getElementById('btn-hud-rules')?.addEventListener('click', () => openRulesModal(appState.game?.gameType || appState.selectedGame));
  document.getElementById('btn-close-rules')?.addEventListener('click', closeRulesModal);
  document.getElementById('btn-close-rules-x')?.addEventListener('click', closeRulesModal);
  document.getElementById('rules-game-select')?.addEventListener('change', (e) => renderRulesModalContent(e.target.value));
  document.getElementById('rules-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'rules-modal') closeRulesModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeRulesModal();
      closeCardPreviewModal();
      closeSwitchGameModal();
      closeProfileModal();
      reactionTray?.classList.add('hidden');
    }
  });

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

  // Machi Bilbao Card Artwork Lightbox backdrop close
  cardPreviewModal?.addEventListener('click', (e) => {
    if (e.target === cardPreviewModal) cardPreviewModal.classList.add('hidden');
  });

  // Machi Bilbao Swap modal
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

  // Check if opened via direct invite link (?room=XXXX)
  initHomePortalControls();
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

// === 60FPS RENDER LOOP (Switches cleanly across all 19 Tabletop Ander Games 3D scenes!) ===
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const idleOrbit = appState.screen === 'home' || appState.screen === 'lobby' || appState.screen === 'waiting';
  cameraCtrl?.update(dt, idleOrbit);

  const activeType =
    appState.game?.gameType ||
    (appState.screen === 'lobby' ? appState.selectedGame : appState.previewGame || 'machikoro2');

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
  } else if (activeType === 'deadofwinter' && dowScene) {
    dowScene.render(dt);
  } else if (activeType === 'catan' && catanScene) {
    catanScene.render(dt);
  } else if (activeType === 'iberia' && iberiaScene) {
    iberiaScene.render(dt);
  } else if (activeType === 'kingoftokyo' && tokyoScene) {
    tokyoScene.render(dt);
  } else if (EXTRA_GAME_TYPES.includes(activeType) && extraScene) {
    extraScene.ensureTheme(activeType);
    extraScene.render(dt);
  } else {
    mkScene?.render(dt);
  }
}

initUI();
requestAnimationFrame(loop);
