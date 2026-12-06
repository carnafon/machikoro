import {
  BUILDINGS,
  MARKETING_CAMPAIGNS,
  SHOPPER_ARCHETYPES,
  SHOP_CATEGORIES,
  MAX_BUILDING_LEVEL,
  getUpgradeCost,
  getDemolishRefund
} from '../shared/catalog.js';
import {
  CITY_PLOTS,
  PLOT_GRID_SIZE,
  gridToWorld,
  getPlotEntryPoint,
  tileKey
} from '../shared/cityLayout.js';

const STARTING_CASH = 16500;
const MAX_SHOPPERS = 136;

const AI_PROFILES = [
  {
    name: 'Apex Galleria',
    ownerName: 'IA · Elena Vance',
    color: '#f59e0b',
    style: 'luxury',
    targetPrice: 1.12,
    buildOrder: [
      { id: 'marble_hall', gx: 4, gz: 5 },
      { id: 'tech_megastore', gx: 3, gz: 5 },
      { id: 'fountain_garden', gx: 5, gz: 4 },
      { id: 'janitor_hq', gx: 6, gz: 3 },
      { id: 'beauty_spa', gx: 3, gz: 3 },
      { id: 'luxury_jewelry', gx: 6, gz: 5 },
      { id: 'security_desk', gx: 2, gz: 4 },
      { id: 'atrium_skylight', gx: 5, gz: 5 },
      { id: 'cinema_imax', gx: 2, gz: 6 },
      { id: 'parking_hub', gx: 7, gz: 6 }
    ]
  },
  {
    name: 'Solstice Plaza',
    ownerName: 'IA · Marco Rossi',
    color: '#10b981',
    style: 'discount',
    targetPrice: 0.86,
    buildOrder: [
      { id: 'marble_hall', gx: 5, gz: 5 },
      { id: 'burger_grill', gx: 4, gz: 6 },
      { id: 'supermarket', gx: 6, gz: 4 },
      { id: 'janitor_hq', gx: 3, gz: 4 },
      { id: 'sports_gear', gx: 6, gz: 6 },
      { id: 'lounge_wifi', gx: 5, gz: 3 },
      { id: 'parking_hub', gx: 2, gz: 5 },
      { id: 'tech_megastore', gx: 3, gz: 6 },
      { id: 'fountain_garden', gx: 5, gz: 5 },
      { id: 'cinema_imax', gx: 7, gz: 5 }
    ]
  },
  {
    name: 'Velvet Heights',
    ownerName: 'IA · Sofía Lin',
    color: '#ec4899',
    style: 'balanced',
    targetPrice: 0.98,
    buildOrder: [
      { id: 'marble_hall', gx: 4, gz: 4 },
      { id: 'beauty_spa', gx: 3, gz: 5 },
      { id: 'fountain_garden', gx: 5, gz: 5 },
      { id: 'sports_gear', gx: 6, gz: 4 },
      { id: 'janitor_hq', gx: 3, gz: 3 },
      { id: 'security_desk', gx: 6, gz: 3 },
      { id: 'cinema_imax', gx: 3, gz: 6 },
      { id: 'lounge_wifi', gx: 6, gz: 6 },
      { id: 'tech_megastore', gx: 7, gz: 4 },
      { id: 'solar_climate', gx: 2, gz: 4 }
    ]
  }
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createStarterTiles(slotIndex) {
  // Orient starter entrance toward the central avenue
  const plot = CITY_PLOTS[slotIndex];
  const nearX = plot.centerX < 0 ? 8 : 1;
  const nearZ = plot.centerZ < 0 ? 8 : 1;
  const dirX = plot.centerX < 0 ? -1 : 1;
  const dirZ = plot.centerZ < 0 ? -1 : 1;

  const tiles = {};
  const place = (gx, gz, buildingId, priceMultiplier = 1.0) => {
    const def = BUILDINGS[buildingId];
    tiles[tileKey(gx, gz)] = {
      gx,
      gz,
      buildingId,
      level: 1,
      rotation: 0,
      priceMultiplier: def.kind === 'shop' ? priceMultiplier : 1.0,
      revenueTotal: 0,
      visitorsTotal: 0,
      recentVisitors: 0
    };
  };

  // Entrance & central marble spine
  place(nearX, 4, 'entrance_plaza');
  place(nearX + dirX, 4, 'marble_hall');
  place(nearX + dirX * 2, 4, 'marble_hall');
  place(nearX + dirX * 3, 4, 'atrium_skylight');
  place(nearX + dirX * 3, 5, 'marble_hall');

  // Starter shops + essential restrooms
  place(nearX + dirX * 2, 3, 'fashion_boutique', 1.0);
  place(nearX + dirX * 2, 5, 'gourmet_cafe', 1.0);
  place(nearX + dirX * 4, 4, 'restrooms');
  // Subtle accent toward the secondary avenue side
  place(nearX + dirX, 5, 'marble_hall');
  if (nearZ === 8) {
    place(nearX + dirX * 3, 6, 'fountain_garden');
  } else {
    place(nearX + dirX * 3, 3, 'fountain_garden');
  }

  return tiles;
}

export class CitySimulation {
  constructor(roomId, isPublic = true) {
    this.roomId = roomId;
    this.isPublic = isPublic;
    this.createdAt = Date.now();
    this.lastHumanActivity = Date.now();

    // City clock: 0..24 hours (1 real second = 0.08 in-game hours => 1 full day = 5 min)
    this.cityTime = 10.5;
    this.day = 1;
    this.tickCount = 0;

    // 4 competing malls
    this.malls = CITY_PLOTS.map((plot, idx) => this.createAIMall(idx));

    // Active simulated shoppers
    this.shoppers = [];
    this.nextShopperId = 1;

    // Recent events drained on each broadcast
    this.pendingPopups = [];
    this.pendingThoughts = [];
    this.newsFeed = [];
    this.chatMessages = [];

    this.recomputeCityMetrics();
    // Seed initial shoppers so the city is alive immediately
    for (let i = 0; i < 42; i++) {
      this.spawnShopper(true);
    }
  }

  createAIMall(slotIndex) {
    const profile = AI_PROFILES[slotIndex % AI_PROFILES.length];
    const tiles = createStarterTiles(slotIndex);
    // Apply AI price preference to starter shops
    for (const tile of Object.values(tiles)) {
      if (BUILDINGS[tile.buildingId]?.kind === 'shop') {
        tile.priceMultiplier = profile.targetPrice;
      }
    }
    return {
      slotIndex,
      isAI: true,
      playerId: null,
      ownerName: profile.ownerName,
      mallName: profile.name,
      color: profile.color,
      cash: STARTING_CASH,
      netIncomePerMin: 0,
      revenueWindow: 0,
      upkeepWindow: 0,
      tiles,
      activeCampaign: null, // { id, endsAt }
      metrics: {
        attractiveness: 40,
        rating: 3.5,
        marketShare: 25,
        cleanliness: 82,
        comfort: 68,
        security: 60,
        prestige: 30,
        avgPriceIndex: profile.targetPrice,
        shopCount: 2,
        categoryCount: 2,
        activeShoppers: 0,
        totalVisits: 0
      },
      aiProfile: profile,
      aiStepIndex: 0,
      aiNextActionAt: Date.now() + 8000 + slotIndex * 3500
    };
  }

  assignHumanPlayer(playerId, ownerName, mallName, color) {
    // Find an AI slot first
    let slot = this.malls.find((m) => m.isAI);
    if (!slot) return null;

    this.lastHumanActivity = Date.now();
    const cleanName = (mallName || `Galería ${ownerName}`).trim().slice(0, 24);
    const cleanOwner = (ownerName || 'Arquitecto').trim().slice(0, 18);

    slot.isAI = false;
    slot.playerId = playerId;
    slot.ownerName = cleanOwner;
    slot.mallName = cleanName;
    slot.color = color || CITY_PLOTS[slot.slotIndex].defaultColor;
    slot.cash = STARTING_CASH;
    slot.netIncomePerMin = 0;
    slot.revenueWindow = 0;
    slot.upkeepWindow = 0;
    slot.tiles = createStarterTiles(slot.slotIndex);
    slot.activeCampaign = null;
    slot.metrics.totalVisits = 0;

    this.pushNews(`🏙️ ${cleanOwner} inauguró "${cleanName}" en ${CITY_PLOTS[slot.slotIndex].districtName}.`, slot.color);
    this.recomputeCityMetrics();
    return slot.slotIndex;
  }

  releaseHumanPlayer(playerId) {
    const slot = this.malls.find((m) => m.playerId === playerId);
    if (!slot) return;
    const prevName = slot.mallName;
    const replacement = this.createAIMall(slot.slotIndex);
    this.malls[slot.slotIndex] = replacement;
    this.pushNews(`🤖 ${replacement.mallName} asumió la parcela tras la salida de ${prevName}.`, replacement.color);
    this.recomputeCityMetrics();
  }

  getHumanCount() {
    return this.malls.filter((m) => !m.isAI).length;
  }

  getMallByPlayer(playerId) {
    return this.malls.find((m) => m.playerId === playerId) || null;
  }

  pushNews(text, color = '#38bdf8') {
    this.newsFeed.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      color,
      time: this.formatCityClock()
    });
    if (this.newsFeed.length > 24) this.newsFeed.length = 24;
  }

  addChatMessage(playerId, text) {
    const mall = this.getMallByPlayer(playerId);
    if (!mall) return null;
    const clean = String(text || '').trim().slice(0, 160);
    if (!clean) return null;
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: mall.ownerName,
      mallName: mall.mallName,
      color: mall.color,
      text: clean,
      time: this.formatCityClock()
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) this.chatMessages.shift();
    return msg;
  }

  formatCityClock() {
    const h = Math.floor(this.cityTime) % 24;
    const m = Math.floor((this.cityTime - Math.floor(this.cityTime)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // === PLAYER ACTIONS ===

  placeBuilding(slotIndex, gx, gz, buildingId, rotation = 0) {
    const mall = this.malls[slotIndex];
    const def = BUILDINGS[buildingId];
    if (!mall || !def) return { ok: false, error: 'Edificio no válido.' };
    if (gx < 0 || gx >= PLOT_GRID_SIZE || gz < 0 || gz >= PLOT_GRID_SIZE) {
      return { ok: false, error: 'Fuera de tu parcela.' };
    }
    const key = tileKey(gx, gz);
    if (mall.tiles[key]) {
      return { ok: false, error: 'Esa casilla ya está ocupada.' };
    }
    if (mall.cash < def.cost) {
      return { ok: false, error: 'Fondos insuficientes.' };
    }

    mall.cash -= def.cost;
    mall.tiles[key] = {
      gx,
      gz,
      buildingId,
      level: 1,
      rotation: ((rotation % 4) + 4) % 4,
      priceMultiplier: def.kind === 'shop' ? 1.0 : 1.0,
      revenueTotal: 0,
      visitorsTotal: 0,
      recentVisitors: 0
    };

    if (!mall.isAI) this.lastHumanActivity = Date.now();
    if (def.cost >= 4000) {
      this.pushNews(`✨ ${mall.mallName} construyó ${def.icon} ${def.name}.`, mall.color);
    }
    this.recomputeCityMetrics();
    return { ok: true, tile: mall.tiles[key] };
  }

  upgradeBuilding(slotIndex, gx, gz) {
    const mall = this.malls[slotIndex];
    if (!mall) return { ok: false, error: 'Centro comercial no encontrado.' };
    const tile = mall.tiles[tileKey(gx, gz)];
    if (!tile) return { ok: false, error: 'No hay edificio en esa casilla.' };
    if (tile.level >= MAX_BUILDING_LEVEL) {
      return { ok: false, error: 'Nivel máximo alcanzado.' };
    }
    const cost = getUpgradeCost(tile.buildingId, tile.level);
    if (mall.cash < cost) {
      return { ok: false, error: 'Fondos insuficientes para mejorar.' };
    }
    mall.cash -= cost;
    tile.level += 1;
    if (!mall.isAI) this.lastHumanActivity = Date.now();
    this.recomputeCityMetrics();
    return { ok: true, tile };
  }

  setTilePrice(slotIndex, gx, gz, priceMultiplier) {
    const mall = this.malls[slotIndex];
    if (!mall) return { ok: false, error: 'Centro no encontrado.' };
    const tile = mall.tiles[tileKey(gx, gz)];
    if (!tile) return { ok: false, error: 'Tienda no encontrada.' };
    const def = BUILDINGS[tile.buildingId];
    if (!def || def.kind !== 'shop') {
      return { ok: false, error: 'Solo puedes ajustar precios en tiendas.' };
    }
    tile.priceMultiplier = clamp(Math.round(Number(priceMultiplier) * 100) / 100, 0.65, 1.5);
    if (!mall.isAI) this.lastHumanActivity = Date.now();
    this.recomputeCityMetrics();
    return { ok: true, tile };
  }

  setGlobalPrice(slotIndex, priceMultiplier) {
    const mall = this.malls[slotIndex];
    if (!mall) return { ok: false, error: 'Centro no encontrado.' };
    const clamped = clamp(Math.round(Number(priceMultiplier) * 100) / 100, 0.65, 1.5);
    for (const tile of Object.values(mall.tiles)) {
      if (BUILDINGS[tile.buildingId]?.kind === 'shop') {
        tile.priceMultiplier = clamped;
      }
    }
    if (!mall.isAI) this.lastHumanActivity = Date.now();
    this.recomputeCityMetrics();
    return { ok: true };
  }

  demolishBuilding(slotIndex, gx, gz) {
    const mall = this.malls[slotIndex];
    if (!mall) return { ok: false, error: 'Centro no encontrado.' };
    const key = tileKey(gx, gz);
    const tile = mall.tiles[key];
    if (!tile) return { ok: false, error: 'Casilla vacía.' };

    const refund = getDemolishRefund(tile.buildingId, tile.level);
    delete mall.tiles[key];
    mall.cash += refund;
    if (!mall.isAI) this.lastHumanActivity = Date.now();
    this.recomputeCityMetrics();
    return { ok: true, refund };
  }

  launchMarketing(slotIndex, campaignId) {
    const mall = this.malls[slotIndex];
    const camp = MARKETING_CAMPAIGNS[campaignId];
    if (!mall || !camp) return { ok: false, error: 'Campaña inválida.' };
    if (mall.cash < camp.cost) return { ok: false, error: 'Fondos insuficientes.' };
    const now = Date.now();
    if (mall.activeCampaign && mall.activeCampaign.endsAt > now) {
      return { ok: false, error: 'Ya tienes una campaña activa.' };
    }
    mall.cash -= camp.cost;
    mall.activeCampaign = {
      id: camp.id,
      name: camp.name,
      endsAt: now + camp.durationSec * 1000
    };
    if (!mall.isAI) this.lastHumanActivity = Date.now();
    this.pushNews(`📣 ${mall.mallName} lanzó "${camp.name}" para atraer clientes de la ciudad.`, mall.color);
    this.recomputeCityMetrics();
    return { ok: true, activeCampaign: mall.activeCampaign };
  }

  // === METRICS & COMPETITION MODEL ===

  recomputeCityMetrics() {
    const now = Date.now();

    // Compute city-wide average price per category for direct competitor comparison
    const catPriceSum = {};
    const catPriceCount = {};

    for (const mall of this.malls) {
      for (const tile of Object.values(mall.tiles)) {
        const def = BUILDINGS[tile.buildingId];
        if (def?.kind === 'shop') {
          catPriceSum[def.category] = (catPriceSum[def.category] || 0) + tile.priceMultiplier;
          catPriceCount[def.category] = (catPriceCount[def.category] || 0) + 1;
        }
      }
    }

    const cityAvgByCategory = {};
    for (const cat of Object.keys(SHOP_CATEGORIES)) {
      cityAvgByCategory[cat] = catPriceCount[cat] ? catPriceSum[cat] / catPriceCount[cat] : 1.0;
    }

    // Count shoppers currently assigned to each mall
    const shopperCounts = [0, 0, 0, 0];
    for (const s of this.shoppers) {
      if (s.targetSlot >= 0 && s.targetSlot < 4) {
        shopperCounts[s.targetSlot]++;
      }
    }

    let totalAttractiveness = 0;

    for (const mall of this.malls) {
      if (mall.activeCampaign && mall.activeCampaign.endsAt <= now) {
        mall.activeCampaign = null;
      }

      const tiles = Object.values(mall.tiles);
      let shopCount = 0;
      let shopAppeal = 0;
      let prestige = 0;
      let comfort = 34;
      let cleanliness = 66;
      let security = 46;
      let trafficBonus = 0;
      let restroomCount = 0;
      let priceSum = 0;
      let priceAdvantageSum = 0;
      let upkeepPerMin = 0;
      let upkeepDiscount = 0;
      const categories = new Set();

      for (const tile of tiles) {
        const def = BUILDINGS[tile.buildingId];
        if (!def) continue;
        const lvBoost = 1 + (tile.level - 1) * 0.42;

        prestige += (def.prestige || 0) * lvBoost;
        comfort += (def.comfort || 0) * lvBoost;
        cleanliness += (def.cleanliness || 0) * lvBoost;
        security += (def.security || 0) * lvBoost;
        trafficBonus += (def.trafficBonus || 0) * lvBoost;
        upkeepPerMin += (def.upkeep || 0) * (1 + (tile.level - 1) * 0.35);
        if (def.upkeepDiscount) upkeepDiscount = Math.min(0.4, upkeepDiscount + def.upkeepDiscount);
        if (def.serviceType === 'restroom') restroomCount += tile.level;

        if (def.kind === 'shop') {
          shopCount++;
          categories.add(def.category);
          shopAppeal += (def.appeal || 15) * lvBoost;
          priceSum += tile.priceMultiplier;
          const rivalAvg = cityAvgByCategory[def.category] || 1.0;
          // Positive if cheaper than city rivals, negative if pricier
          priceAdvantageSum += (rivalAvg - tile.priceMultiplier) * 42;
        }
      }

      // Crowd load reduces cleanliness & comfort unless covered by janitors/restrooms
      const crowd = shopperCounts[mall.slotIndex] || 0;
      const crowdCleanPenalty = Math.max(0, crowd * 0.72);
      const restroomNeed = Math.max(0, shopCount * 0.45 - restroomCount * 1.4);
      cleanliness = clamp(Math.round(cleanliness - crowdCleanPenalty), 15, 100);
      comfort = clamp(Math.round(comfort - restroomNeed * 9), 15, 100);
      security = clamp(Math.round(security), 20, 100);
      prestige = clamp(Math.round(prestige), 0, 140);

      const avgPriceIndex = shopCount > 0 ? Math.round((priceSum / shopCount) * 100) / 100 : 1.0;
      const varietyBonus = categories.size * 7.5;
      const avgPriceAdvantage = shopCount > 0 ? priceAdvantageSum / shopCount : 0;

      // Active marketing campaign bonus
      const campDef = mall.activeCampaign ? MARKETING_CAMPAIGNS[mall.activeCampaign.id] : null;
      const campAppeal = campDef ? campDef.appealBonus : 0;
      const campPricePerception = campDef?.pricePerceptionBonus ? campDef.pricePerceptionBonus * 45 : 0;

      // Final attractiveness index (0..120+)
      let attractiveness = 0;
      if (shopCount > 0) {
        const base =
          Math.min(58, shopAppeal * 0.36) +
          varietyBonus +
          prestige * 0.16 +
          (comfort - 50) * 0.25 +
          (cleanliness - 55) * 0.22 +
          (security - 50) * 0.14 +
          avgPriceAdvantage +
          campPricePerception +
          campAppeal;
        attractiveness = clamp(Math.round(base * (1 + Math.min(0.45, trafficBonus))), 8, 130);
      }

      const rating = shopCount > 0
        ? clamp(Math.round((1.5 + (attractiveness / 100) * 2.5 + (cleanliness + comfort) / 220) * 10) / 10, 1.0, 5.0)
        : 1.0;

      mall.metrics = {
        attractiveness,
        rating,
        marketShare: mall.metrics.marketShare || 25,
        cleanliness,
        comfort,
        security,
        prestige,
        avgPriceIndex,
        shopCount,
        categoryCount: categories.size,
        activeShoppers: crowd,
        totalVisits: mall.metrics.totalVisits || 0,
        upkeepPerMin: Math.round(upkeepPerMin * (1 - upkeepDiscount))
      };

      totalAttractiveness += attractiveness;
    }

    // Compute live market share %
    for (const mall of this.malls) {
      mall.metrics.marketShare =
        totalAttractiveness > 0
          ? Math.round((mall.metrics.attractiveness / totalAttractiveness) * 100)
          : 25;
    }

    this.cityAvgByCategory = cityAvgByCategory;
  }

  // === SIMULATION LOOP (called every 500ms) ===

  step(dtSec = 0.5) {
    this.tickCount++;
    // Advance city clock (24h cycle)
    this.cityTime += dtSec * 0.075;
    if (this.cityTime >= 24) {
      this.cityTime -= 24;
      this.day += 1;
      this.pushNews(`🌅 Amanece el Día ${this.day} en la ciudad. ¡Nuevas oleadas de compradores!`, '#facc15');
    }

    // Deduct operating upkeep smoothly every tick (per-minute rate scaled to dtSec)
    for (const mall of this.malls) {
      const upkeepCost = ((mall.metrics.upkeepPerMin || 0) / 60) * dtSec;
      mall.cash = Math.max(-2500, mall.cash - upkeepCost);
      mall.upkeepWindow += upkeepCost;
    }

    // Rush hour multiplier: lunch (12-15) & evening (18-22)
    const h = this.cityTime;
    const rushMultiplier =
      (h >= 12 && h <= 15) || (h >= 18 && h <= 22)
        ? 1.35
        : h >= 2 && h <= 7
          ? 0.58
          : 1.0;

    const totalShops = this.malls.reduce((acc, m) => acc + m.metrics.shopCount, 0);
    const desiredShoppers = clamp(Math.round((32 + totalShops * 4.5) * rushMultiplier), 28, MAX_SHOPPERS);

    // Spawn new city shoppers
    const toSpawn = Math.min(4, desiredShoppers - this.shoppers.length);
    for (let i = 0; i < toSpawn; i++) {
      this.spawnShopper(false);
    }

    // Move & simulate shoppers
    this.updateShoppers(dtSec);

    // Update rolling net income/min every 4 seconds (8 ticks)
    if (this.tickCount % 8 === 0) {
      for (const mall of this.malls) {
        const net4s = mall.revenueWindow - mall.upkeepWindow;
        const projectedMin = Math.round((net4s / 4) * 60);
        mall.netIncomePerMin = Math.round(mall.netIncomePerMin * 0.45 + projectedMin * 0.55);
        mall.revenueWindow = 0;
        mall.upkeepWindow = 0;
      }
      this.recomputeCityMetrics();
    }

    // Run AI rivals periodically
    if (this.tickCount % 6 === 0) {
      this.stepAIRivals();
    }
  }

  pickMallForShopper(archetype, desiredCategory) {
    const scores = this.malls.map((mall) => {
      const shops = Object.values(mall.tiles).filter((t) => BUILDINGS[t.buildingId]?.kind === 'shop');
      if (shops.length === 0) return { mall, score: 0.01, chosenTile: null };

      // Prefer a shop matching desiredCategory
      const matching = shops.filter((t) => BUILDINGS[t.buildingId].category === desiredCategory);
      const chosenTile =
        matching.length > 0
          ? matching[Math.floor(Math.random() * matching.length)]
          : shops[Math.floor(Math.random() * shops.length)];

      const hasMatch = matching.length > 0;
      const campDef = mall.activeCampaign ? MARKETING_CAMPAIGNS[mall.activeCampaign.id] : null;
      const effectivePrice = chosenTile.priceMultiplier - (campDef?.pricePerceptionBonus || 0);

      // Utility formula: attractiveness + match bonus - price sensitivity penalty
      let utility = mall.metrics.attractiveness * 0.65;
      if (hasMatch) utility += 34;
      utility += (1.0 - effectivePrice) * 48 * archetype.priceSensitivity;
      utility += (chosenTile.level - 1) * 9;

      // Cinema gets evening boost; luxury attracts VIPs
      if (BUILDINGS[chosenTile.buildingId].category === 'entertainment' && (this.cityTime >= 18 || this.cityTime <= 1)) {
        utility += 22;
      }
      if (archetype.id === 'vip' && mall.metrics.prestige > 40) {
        utility += mall.metrics.prestige * 0.32;
      }

      // Exponential softmax weight
      const weight = Math.exp(clamp(utility / 24, -4, 7));
      return { mall, score: weight, chosenTile };
    });

    const sum = scores.reduce((acc, s) => acc + s.score, 0);
    let r = Math.random() * sum;
    for (const item of scores) {
      r -= item.score;
      if (r <= 0 && item.chosenTile) return item;
    }
    return scores.find((s) => s.chosenTile) || null;
  }

  spawnShopper(prewarm = false) {
    const archetypeIdx = Math.floor(Math.random() * SHOPPER_ARCHETYPES.length);
    const archetype = SHOPPER_ARCHETYPES[archetypeIdx];
    const desiredCategory = archetype.needs[Math.floor(Math.random() * archetype.needs.length)];

    const decision = this.pickMallForShopper(archetype, desiredCategory);
    if (!decision || !decision.chosenTile) return;

    const { mall, chosenTile } = decision;
    const entry = getPlotEntryPoint(mall.slotIndex);
    const shopPos = gridToWorld(mall.slotIndex, chosenTile.gx, chosenTile.gz);

    // Spawn around Central Metro Plaza or Grand Avenues
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = 4 + Math.random() * 7;
    const startX = Math.cos(angle) * spawnDist;
    const startZ = Math.sin(angle) * spawnDist;

    const shopper = {
      id: this.nextShopperId++,
      archetypeIdx,
      desiredCategory,
      targetSlot: mall.slotIndex,
      targetKey: tileKey(chosenTile.gx, chosenTile.gz),
      x: prewarm ? (startX + entry.x) * 0.5 : startX,
      z: prewarm ? (startZ + entry.z) * 0.5 : startZ,
      entryX: entry.x + (Math.random() - 0.5) * 2.4,
      entryZ: entry.z + (Math.random() - 0.5) * 2.4,
      shopX: shopPos.x + (Math.random() - 0.5) * 1.8,
      shopZ: shopPos.z + (Math.random() - 0.5) * 1.8,
      exitX: startX,
      exitZ: startZ,
      speed: 4.4 + Math.random() * 1.6,
      state: 'to_entry', // to_entry -> to_shop -> shopping -> to_exit -> done
      dwellRemaining: 0,
      hasBag: false
    };

    this.shoppers.push(shopper);
  }

  moveTowards(shopper, tx, tz, stepDist) {
    const dx = tx - shopper.x;
    const dz = tz - shopper.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stepDist || dist < 0.15) {
      shopper.x = tx;
      shopper.z = tz;
      return true;
    }
    shopper.x += (dx / dist) * stepDist;
    shopper.z += (dz / dist) * stepDist;
    return false;
  }

  updateShoppers(dtSec) {
    const remaining = [];

    for (const s of this.shoppers) {
      const stepDist = s.speed * dtSec;
      const mall = this.malls[s.targetSlot];

      if (s.state === 'to_entry') {
        if (this.moveTowards(s, s.entryX, s.entryZ, stepDist)) {
          s.state = 'to_shop';
        }
      } else if (s.state === 'to_shop') {
        if (this.moveTowards(s, s.shopX, s.shopZ, stepDist)) {
          s.state = 'shopping';
          s.dwellRemaining = 2.0 + Math.random() * 2.5;
        }
      } else if (s.state === 'shopping') {
        s.dwellRemaining -= dtSec;
        if (s.dwellRemaining <= 0) {
          this.resolvePurchase(s, mall);
          s.state = 'to_exit_entry';
        }
      } else if (s.state === 'to_exit_entry') {
        if (this.moveTowards(s, s.entryX, s.entryZ, stepDist)) {
          s.state = 'to_exit';
        }
      } else if (s.state === 'to_exit') {
        if (this.moveTowards(s, s.exitX, s.exitZ, stepDist)) {
          s.state = 'done';
        }
      }

      if (s.state !== 'done') {
        remaining.push(s);
      }
    }

    this.shoppers = remaining;
  }

  resolvePurchase(shopper, mall) {
    if (!mall) return;
    const tile = mall.tiles[shopper.targetKey];
    if (!tile) return;
    const def = BUILDINGS[tile.buildingId];
    if (!def || def.kind !== 'shop') return;

    const archetype = SHOPPER_ARCHETYPES[shopper.archetypeIdx];
    const price = def.basePrice * tile.priceMultiplier;
    const campDef = mall.activeCampaign ? MARKETING_CAMPAIGNS[mall.activeCampaign.id] : null;
    const vipMult = campDef?.vipSpendMultiplier || 1.0;

    // Will the shopper actually buy or walk away complaining about price?
    const comfortBonus = (mall.metrics.comfort - 50) * 0.004;
    const buyProbability = clamp(
      1.08 - (tile.priceMultiplier - 0.85) * 0.58 * archetype.priceSensitivity + comfortBonus,
      0.22,
      0.98
    );

    mall.metrics.totalVisits += 1;

    if (Math.random() <= buyProbability) {
      const levelMult = 1 + (tile.level - 1) * 0.35;
      const profit = Math.round(price * def.baseMargin * levelMult * vipMult);
      mall.cash += profit;
      mall.revenueWindow += profit;
      tile.revenueTotal += profit;
      tile.visitorsTotal += 1;
      shopper.hasBag = true;

      // Floating +$ popup (throttled so UI stays crisp)
      if (this.pendingPopups.length < 18) {
        this.pendingPopups.push({
          slotIndex: mall.slotIndex,
          x: shopper.x,
          z: shopper.z,
          amount: profit
        });
      }

      // Emit occasional RCT-style thought bubble
      if (Math.random() < 0.14 && this.pendingThoughts.length < 6) {
        let text = '';
        let mood = 'good';
        if (tile.priceMultiplier <= 0.88) {
          text = `¡Chollazo en ${def.name}!`;
        } else if (mall.metrics.cleanliness < 48) {
          text = 'El suelo necesita limpieza...';
          mood = 'warn';
        } else if (mall.metrics.comfort < 48) {
          text = '¡Faltan aseos o zonas de descanso!';
          mood = 'warn';
        } else if (mall.metrics.prestige >= 55) {
          text = `¡${mall.mallName} es espectacular!`;
        } else {
          text = `Me encanta esta ${def.name}`;
        }
        this.pendingThoughts.push({
          slotIndex: mall.slotIndex,
          x: shopper.x,
          z: shopper.z,
          text,
          mood
        });
      }
    } else if (Math.random() < 0.32 && this.pendingThoughts.length < 6) {
      this.pendingThoughts.push({
        slotIndex: mall.slotIndex,
        x: shopper.x,
        z: shopper.z,
        text: `¡${def.name} está carísima! Me voy a otro centro`,
        mood: 'bad'
      });
    }
  }

  stepAIRivals() {
    const now = Date.now();
    for (const mall of this.malls) {
      if (!mall.isAI || now < mall.aiNextActionAt) continue;
      mall.aiNextActionAt = now + 9000 + Math.random() * 8000;

      const profile = mall.aiProfile;
      // 1) Try to build next planned structure if affordable
      if (mall.aiStepIndex < profile.buildOrder.length) {
        const plan = profile.buildOrder[mall.aiStepIndex];
        const def = BUILDINGS[plan.id];
        if (def && mall.cash >= def.cost + 800) {
          const res = this.placeBuilding(mall.slotIndex, plan.gx, plan.gz, plan.id);
          if (res.ok) {
            if (def.kind === 'shop') {
              res.tile.priceMultiplier = profile.targetPrice;
            }
            mall.aiStepIndex++;
            continue;
          } else {
            mall.aiStepIndex++;
          }
        }
      }

      // 2) React dynamically to competitor prices or upgrade existing shops
      const shops = Object.values(mall.tiles).filter((t) => BUILDINGS[t.buildingId]?.kind === 'shop');
      if (shops.length > 0 && Math.random() < 0.45) {
        const pick = shops[Math.floor(Math.random() * shops.length)];
        const upCost = getUpgradeCost(pick.buildingId, pick.level);
        if (upCost && mall.cash >= upCost + 1400) {
          this.upgradeBuilding(mall.slotIndex, pick.gx, pick.gz);
          continue;
        }
      }

      // 3) Occasionally run a marketing campaign when trailing in market share
      if (mall.metrics.marketShare < 24 && !mall.activeCampaign && mall.cash >= 3400 && Math.random() < 0.35) {
        this.launchMarketing(mall.slotIndex, 'social_ads');
      }
    }
  }

  // === SERIALIZATION ===

  getFullSnapshot() {
    return {
      roomId: this.roomId,
      isPublic: this.isPublic,
      cityTime: Math.round(this.cityTime * 100) / 100,
      day: this.day,
      clock: this.formatCityClock(),
      cityAvgByCategory: this.cityAvgByCategory,
      malls: this.malls.map((m) => ({
        slotIndex: m.slotIndex,
        isAI: m.isAI,
        ownerName: m.ownerName,
        mallName: m.mallName,
        color: m.color,
        cash: Math.round(m.cash),
        netIncomePerMin: m.netIncomePerMin,
        activeCampaign: m.activeCampaign,
        metrics: m.metrics,
        tiles: m.tiles
      })),
      shoppers: this.serializeShoppers(),
      newsFeed: this.newsFeed,
      chatMessages: this.chatMessages
    };
  }

  getTickDelta() {
    const popups = this.pendingPopups;
    const thoughts = this.pendingThoughts;
    this.pendingPopups = [];
    this.pendingThoughts = [];

    return {
      cityTime: Math.round(this.cityTime * 100) / 100,
      day: this.day,
      clock: this.formatCityClock(),
      cityAvgByCategory: this.cityAvgByCategory,
      malls: this.malls.map((m) => ({
        slotIndex: m.slotIndex,
        isAI: m.isAI,
        ownerName: m.ownerName,
        mallName: m.mallName,
        color: m.color,
        cash: Math.round(m.cash),
        netIncomePerMin: m.netIncomePerMin,
        activeCampaign: m.activeCampaign,
        metrics: m.metrics,
        tiles: m.tiles
      })),
      shoppers: this.serializeShoppers(),
      popups,
      thoughts,
      newsFeed: this.newsFeed.slice(0, 8)
    };
  }

  serializeShoppers() {
    // Compact tuple per shopper: [id, x, z, slotIndex, archetypeIdx, hasBag(0|1)]
    return this.shoppers.map((s) => [
      s.id,
      Math.round(s.x * 10) / 10,
      Math.round(s.z * 10) / 10,
      s.targetSlot,
      s.archetypeIdx,
      s.hasBag ? 1 : 0
    ]);
  }
}
