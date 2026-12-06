/**
 * Shared 3D City Layout & Coordinate Helpers.
 * 4 Prime Mall Plots arranged around a Central Metropolitan Plaza & Metro Hub.
 */

export const TILE_SIZE = 4; // 4 meters per modular tile
export const PLOT_GRID_SIZE = 10; // 10 x 10 buildable tiles = 40m x 40m per mall
export const PLOT_WORLD_SIZE = TILE_SIZE * PLOT_GRID_SIZE; // 40m
export const AVENUE_WIDTH = 18; // Central grand avenue & plaza separation

// Half offset from city origin (0,0) to center of each mall plot
const OFFSET = PLOT_WORLD_SIZE / 2 + AVENUE_WIDTH / 2 + 4; // 20 + 9 + 4 = 33m

export const CITY_PLOTS = [
  {
    slotIndex: 0,
    id: 'plot-nw',
    districtName: 'Distrito Norte-Oeste',
    defaultColor: '#38bdf8',
    centerX: -OFFSET,
    centerZ: -OFFSET,
    entranceSide: 'se' // faces central metro plaza
  },
  {
    slotIndex: 1,
    id: 'plot-ne',
    districtName: 'Distrito Financiero',
    defaultColor: '#f59e0b',
    centerX: OFFSET,
    centerZ: -OFFSET,
    entranceSide: 'sw'
  },
  {
    slotIndex: 2,
    id: 'plot-sw',
    districtName: 'Avenida del Parque',
    defaultColor: '#10b981',
    centerX: -OFFSET,
    centerZ: OFFSET,
    entranceSide: 'ne'
  },
  {
    slotIndex: 3,
    id: 'plot-se',
    districtName: 'Bulevar Central',
    defaultColor: '#ec4899',
    centerX: OFFSET,
    centerZ: OFFSET,
    entranceSide: 'nw'
  }
];

export const BRAND_COLORS = [
  '#38bdf8', // Azul Zafiro
  '#f59e0b', // Oro Urbano
  '#10b981', // Esmeralda
  '#ec4899', // Magenta Chic
  '#a855f7', // Violeta Lujo
  '#ef4444'  // Carmesí
];

/**
 * Convert a plot's local grid (gx, gz in 0..9) to 3D world center coordinates (x, z).
 */
export function gridToWorld(slotIndex, gx, gz) {
  const plot = CITY_PLOTS[slotIndex];
  const half = PLOT_WORLD_SIZE / 2;
  const x = plot.centerX - half + (gx + 0.5) * TILE_SIZE;
  const z = plot.centerZ - half + (gz + 0.5) * TILE_SIZE;
  return { x, z };
}

/**
 * Convert world (x, z) to { slotIndex, gx, gz } if inside any mall plot, else null.
 */
export function worldToGrid(x, z) {
  const half = PLOT_WORLD_SIZE / 2;
  for (const plot of CITY_PLOTS) {
    const localX = x - (plot.centerX - half);
    const localZ = z - (plot.centerZ - half);
    if (localX >= 0 && localX < PLOT_WORLD_SIZE && localZ >= 0 && localZ < PLOT_WORLD_SIZE) {
      const gx = Math.floor(localX / TILE_SIZE);
      const gz = Math.floor(localZ / TILE_SIZE);
      return { slotIndex: plot.slotIndex, gx, gz };
    }
  }
  return null;
}

/**
 * World entry point for shoppers approaching a given plot from the central avenue.
 */
export function getPlotEntryPoint(slotIndex) {
  const plot = CITY_PLOTS[slotIndex];
  const signX = plot.centerX < 0 ? 1 : -1;
  const signZ = plot.centerZ < 0 ? 1 : -1;
  const half = PLOT_WORLD_SIZE / 2;
  return {
    x: plot.centerX + signX * (half + 2.5),
    z: plot.centerZ + signZ * (half * 0.35)
  };
}

export function tileKey(gx, gz) {
  return `${gx},${gz}`;
}
