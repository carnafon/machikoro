/**
 * Splendor — Official Gem Tokens, 3-Tier Development Cards & Noble Tiles.
 * First player to reach 15 Prestige Points (at end of equal round) wins!
 */

export const SPLENDOR_GEMS = {
  white: { id: 'white', name: 'Diamante', emoji: '💎', hex: '#f8fafc', bg: '#334155' },
  blue: { id: 'blue', name: 'Zafiro', emoji: '💙', hex: '#3b82f6', bg: '#1e3a8a' },
  green: { id: 'green', name: 'Esmeralda', emoji: '💚', hex: '#22c55e', bg: '#14532d' },
  red: { id: 'red', name: 'Rubí', emoji: '❤️', hex: '#ef4444', bg: '#7f1d1d' },
  black: { id: 'black', name: 'Ónice', emoji: '⚫', hex: '#64748b', bg: '#0f172a' },
  gold: { id: 'gold', name: 'Oro (Comodín)', emoji: '🪙', hex: '#facc15', bg: '#78350f' }
};

export const SPLENDOR_COLOR_IDS = ['white', 'blue', 'green', 'red', 'black'];
export const SPLENDOR_TARGET_VP = 15;

export const SPLENDOR_NOBLES = [
  { id: 'n1', name: 'Isabel de Castilla', vp: 3, icon: '👑', req: { white: 4, blue: 4 } },
  { id: 'n2', name: 'Carlos V', vp: 3, icon: '🤴', req: { black: 3, red: 3, white: 3 } },
  { id: 'n3', name: 'Catalina de Médici', vp: 3, icon: '👸', req: { blue: 3, green: 3, red: 3 } },
  { id: 'n4', name: 'Suleimán el Magnífico', vp: 3, icon: '🕌', req: { blue: 4, green: 4 } },
  { id: 'n5', name: 'Enrique VIII', vp: 3, icon: '🏰', req: { black: 4, red: 4 } },
  { id: 'n6', name: 'María Estuardo', vp: 3, icon: '🌹', req: { red: 4, green: 4 } },
  { id: 'n7', name: 'Nicolás Maquiavelo', vp: 3, icon: '📜', req: { white: 4, black: 4 } },
  { id: 'n8', name: 'Ana de Bretaña', vp: 3, icon: '⚜️', req: { white: 3, blue: 3, green: 3 } }
];

export function buildSplendorDecks() {
  const mk = (tier, bonus, vp, cost) => ({ tier, bonus, vp, cost });
  const cols = SPLENDOR_COLOR_IDS;

  // Tier 1 (30 balanced cheap cards, 0–1 VP)
  const tier1 = [];
  for (let i = 0; i < 5; i++) {
    const b = cols[i];
    const c1 = cols[(i + 1) % 5];
    const c2 = cols[(i + 2) % 5];
    const c3 = cols[(i + 3) % 5];
    const c4 = cols[(i + 4) % 5];
    tier1.push(mk(1, b, 0, { [c1]: 3 }));
    tier1.push(mk(1, b, 0, { [c2]: 2, [c3]: 1 }));
    tier1.push(mk(1, b, 0, { [c1]: 1, [c2]: 1, [c3]: 1, [c4]: 1 }));
    tier1.push(mk(1, b, 0, { [c1]: 2, [c4]: 2 }));
    tier1.push(mk(1, b, 1, { [c2]: 4 }));
    tier1.push(mk(1, b, 0, { [c3]: 1, [c4]: 2, [c1]: 1 }));
  }

  // Tier 2 (25 medium cards, 1–3 VP)
  const tier2 = [];
  for (let i = 0; i < 5; i++) {
    const b = cols[i];
    const c1 = cols[(i + 1) % 5];
    const c2 = cols[(i + 2) % 5];
    const c3 = cols[(i + 3) % 5];
    tier2.push(mk(2, b, 1, { [c1]: 3, [c2]: 2, [c3]: 2 }));
    tier2.push(mk(2, b, 2, { [c1]: 5 }));
    tier2.push(mk(2, b, 2, { [c2]: 4, [c3]: 2, [b]: 1 }));
    tier2.push(mk(2, b, 2, { [c1]: 3, [c3]: 5 }));
    tier2.push(mk(2, b, 3, { [b]: 6 }));
  }

  // Tier 3 (20 luxury cards, 3–5 VP)
  const tier3 = [];
  for (let i = 0; i < 5; i++) {
    const b = cols[i];
    const c1 = cols[(i + 1) % 5];
    const c2 = cols[(i + 2) % 5];
    const c3 = cols[(i + 3) % 5];
    const c4 = cols[(i + 4) % 5];
    tier3.push(mk(3, b, 3, { [c1]: 3, [c2]: 3, [c3]: 5, [c4]: 3 }));
    tier3.push(mk(3, b, 4, { [c1]: 7 }));
    tier3.push(mk(3, b, 4, { [c2]: 6, [c3]: 3, [b]: 3 }));
    tier3.push(mk(3, b, 5, { [c1]: 7, [b]: 3 }));
  }

  let uid = 1;
  const tag = (arr) => arr.map((c) => ({ uid: `sp-${uid++}`, ...c }));
  return { tier1: tag(tier1), tier2: tag(tier2), tier3: tag(tier3) };
}
