// On-demand 3D Scene lazy loader: only downloads & instantiates a game's 3D scene when selected/played!

export const EXTRA_GAME_TYPES = [
  'virus',
  'munchkin',
  'bang',
  'sushigo',
  'forbiddenisland',
  'hitster',
  'awkwardguests',
  'splendor',
  'codenames',
  'explodingkittens',
  'dixit',
  'mus',
  'parchis',
  'domino',
  'oca',
  'continental',
  'kaboom',
  'impostor',
  'sevenwonders',
  'citadels'
];

const EXTRA_SET = new Set(EXTRA_GAME_TYPES);

export function isExtraGameType(gameType) {
  return EXTRA_SET.has(gameType);
}

function resolveSceneKey(gameType) {
  if (!gameType || gameType === 'machikoro2') return 'machikoro2';
  if (EXTRA_SET.has(gameType)) return 'extra';
  return gameType;
}

const instances = new Map();
const pending = new Map();

async function createSceneForKey(key, mkScene) {
  const { renderer, camera, mats, scene } = mkScene;
  const env = scene?.environment;
  if (key === 'trio') {
    const { TrioScene } = await import('./TrioScene.js');
    return new TrioScene(renderer, camera, mats, env);
  }
  if (key === 'fujiflush') {
    const { FujiScene } = await import('./FujiScene.js');
    return new FujiScene(renderer, camera, mats, env);
  }
  if (key === 'littletavern') {
    const { TavernScene } = await import('./TavernScene.js');
    return new TavernScene(renderer, camera, mats, env);
  }
  if (key === 'powerhungrypets') {
    const { PetsScene } = await import('./PetsScene.js');
    return new PetsScene(renderer, camera, mats, env);
  }
  if (key === 'camelup') {
    const { CamelScene } = await import('./CamelScene.js');
    return new CamelScene(renderer, camera, env);
  }
  if (key === 'deadofwinter') {
    const { DeadOfWinterScene } = await import('./DeadOfWinterScene.js');
    return new DeadOfWinterScene(renderer, camera, env);
  }
  if (key === 'catan') {
    const { CatanScene } = await import('./CatanScene.js');
    return new CatanScene(renderer, camera, env);
  }
  if (key === 'iberia') {
    const { IberiaScene } = await import('./IberiaScene.js');
    return new IberiaScene(renderer, camera, env);
  }
  if (key === 'kingoftokyo') {
    const { TokyoScene } = await import('./TokyoScene.js');
    return new TokyoScene(renderer, camera, env);
  }
  if (key === 'extra') {
    const { ExtraGamesScene } = await import('./ExtraGamesScene.js');
    return new ExtraGamesScene(renderer, camera, env);
  }
  return mkScene;
}

export function getLoadedScene(gameType, mkScene) {
  const key = resolveSceneKey(gameType);
  if (key === 'machikoro2') return mkScene;
  return instances.get(key) || null;
}

export function ensureScene(gameType, mkScene, onReady) {
  if (!mkScene) return null;
  const key = resolveSceneKey(gameType);
  if (key === 'machikoro2') return mkScene;
  if (instances.has(key)) return instances.get(key);

  if (!pending.has(key)) {
    const prom = createSceneForKey(key, mkScene)
      .then((inst) => {
        instances.set(key, inst);
        pending.delete(key);
        return inst;
      })
      .catch((err) => {
        console.error(`Error loading 3D scene "${key}":`, err);
        pending.delete(key);
        return null;
      });
    pending.set(key, prom);
  }

  if (typeof onReady === 'function') {
    pending.get(key)?.then((inst) => {
      if (inst) onReady(inst);
    });
  }
  return null;
}
