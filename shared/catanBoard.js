/**
 * Official Catan 19-Hex Island Geometry, 54-Vertex / 72-Edge Topological Graph,
 * Resources, Costs, Development Cards & Coastal Ports.
 */

export const CATAN_RESOURCES = {
  wood: { id: 'wood', name: 'Madera', emoji: '🌲', hex: '#15803d', bg: '#14532d' },
  brick: { id: 'brick', name: 'Arcilla', emoji: '🧱', hex: '#c2410c', bg: '#7c2d12' },
  sheep: { id: 'sheep', name: 'Lana', emoji: '🐑', hex: '#65a30d', bg: '#365314' },
  wheat: { id: 'wheat', name: 'Trigo', emoji: '🌾', hex: '#ca8a04', bg: '#713f12' },
  ore: { id: 'ore', name: 'Piedra', emoji: '⛰️', hex: '#64748b', bg: '#1e293b' }
};

export const CATAN_RESOURCE_IDS = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const CATAN_TERRAINS = {
  forest: { id: 'forest', name: 'Bosque', resource: 'wood', color: '#166534', top: '#22c55e', emoji: '🌲' },
  hills: { id: 'hills', name: 'Colinas', resource: 'brick', color: '#9a3412', top: '#ea580c', emoji: '🧱' },
  pasture: { id: 'pasture', name: 'Pastos', resource: 'sheep', color: '#4d7c0f', top: '#84cc16', emoji: '🐑' },
  fields: { id: 'fields', name: 'Campos', resource: 'wheat', color: '#a16207', top: '#eab308', emoji: '🌾' },
  mountains: { id: 'mountains', name: 'Montañas', resource: 'ore', color: '#475569', top: '#94a3b8', emoji: '⛰️' },
  desert: { id: 'desert', name: 'Desierto', resource: null, color: '#b45309', top: '#f59e0b', emoji: '🏜️' }
};

export const CATAN_COSTS = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev: { sheep: 1, wheat: 1, ore: 1 }
};

export const CATAN_DEV_CARDS = {
  knight: { id: 'knight', name: 'Caballero', emoji: '⚔️', desc: 'Mueve al Ladrón, roba 1 carta rival y suma al Mayor Ejército (+2 PV con 3+).' },
  vp: { id: 'vp', name: 'Punto de Victoria', emoji: '🏛️', desc: '+1 Punto de Victoria secreto inmediato.' },
  road_building: { id: 'road_building', name: 'Carreteras', emoji: '🛣️', desc: 'Construye 2 carreteras gratis de inmediato.' },
  year_of_plenty: { id: 'year_of_plenty', name: 'Abundancia', emoji: '🎁', desc: 'Toma 2 recursos cualesquiera de la banca.' },
  monopoly: { id: 'monopoly', name: 'Monopolio', emoji: '💰', desc: 'Elige un recurso: todos los rivales te entregan todas sus cartas de ese recurso.' }
};

export const CATAN_SEAT_COLORS = ['#ef4444', '#2563eb', '#f59e0b', '#f8fafc'];

// 19 axial coordinates of the classic radius-2 Catan island
export const CATAN_HEX_COORDS = (() => {
  const coords = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) <= 2) coords.push({ q, r });
    }
  }
  return coords;
})();

export const HEX_RADIUS = 3.25; // World units for 3D scene

/**
 * Generates deterministic 19-hex / 54-vertex / 72-edge Catan topology graph.
 * Pointy-top hexes: vertex angles 30°, 90°, 150°, 210°, 270°, 330°.
 */
export function buildCatanTopology() {
  const hexes = CATAN_HEX_COORDS.map((c, id) => {
    const x = HEX_RADIUS * Math.sqrt(3) * (c.q + c.r / 2);
    const z = HEX_RADIUS * 1.5 * c.r;
    return { id, q: c.q, r: c.r, x, z, vertexIds: [] };
  });

  const vertexMap = new Map();
  const vertices = [];
  const edgeMap = new Map();
  const edges = [];

  const getOrCreateVertex = (x, z) => {
    const existing = vertices.find((v) => Math.hypot(v.x - x, v.z - z) < 0.15);
    if (existing) return existing;
    const v = {
      id: vertices.length,
      x: Math.round(x * 1000) / 1000,
      z: Math.round(z * 1000) / 1000,
      hexIds: [],
      edgeIds: [],
      neighbors: [],
      port: null
    };
    vertices.push(v);
    return v;
  };

  const getOrCreateEdge = (v1, v2) => {
    const a = Math.min(v1, v2);
    const b = Math.max(v1, v2);
    const key = `${a}-${b}`;
    if (edgeMap.has(key)) return edgeMap.get(key);
    const e = {
      id: edges.length,
      v1: a,
      v2: b,
      x: (vertices[a].x + vertices[b].x) / 2,
      z: (vertices[a].z + vertices[b].z) / 2,
      angle: Math.atan2(vertices[b].x - vertices[a].x, vertices[b].z - vertices[a].z)
    };
    edges.push(e);
    edgeMap.set(key, e);
    vertices[a].edgeIds.push(e.id);
    vertices[b].edgeIds.push(e.id);
    if (!vertices[a].neighbors.includes(b)) vertices[a].neighbors.push(b);
    if (!vertices[b].neighbors.includes(a)) vertices[b].neighbors.push(a);
    return e;
  };

  for (const h of hexes) {
    const ringV = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i - 30);
      const vx = h.x + HEX_RADIUS * Math.cos(ang);
      const vz = h.z + HEX_RADIUS * Math.sin(ang);
      const v = getOrCreateVertex(vx, vz);
      if (!v.hexIds.includes(h.id)) v.hexIds.push(h.id);
      ringV.push(v.id);
    }
    h.vertexIds = ringV;
    for (let i = 0; i < 6; i++) {
      getOrCreateEdge(ringV[i], ringV[(i + 1) % 6]);
    }
  }

  // Assign 9 official coastal ports (4 generic 3:1 + 5 resource 2:1) along outer perimeter edges
  const outerVertices = vertices
    .filter((v) => v.hexIds.length <= 2)
    .sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  const portTypes = ['any', 'wood', 'any', 'brick', 'sheep', 'any', 'wheat', 'any', 'ore'];
  const step = Math.floor(outerVertices.length / portTypes.length);
  portTypes.forEach((pType, idx) => {
    const vA = outerVertices[(idx * step) % outerVertices.length];
    const vB = outerVertices[(idx * step + 1) % outerVertices.length];
    const ratio = pType === 'any' ? 3 : 2;
    vA.port = { type: pType, ratio };
    if (vB && vA.neighbors.includes(vB.id)) {
      vB.port = { type: pType, ratio };
    }
  });

  return { hexes, vertices, edges };
}

export const CATAN_TOPOLOGY = buildCatanTopology();
