/**
 * Sushi Go! — Official 108-Card Deck & Exact 3-Round Scoring Rules.
 */

export const SUSHI_CARDS = {
  tempura: { id: 'tempura', name: 'Tempura', emoji: '🍤', color: '#c084fc', bg: '#581c87', desc: 'Pareja (×2) = 5 pts' },
  sashimi: { id: 'sashimi', name: 'Sashimi', emoji: '🍣', color: '#4ade80', bg: '#14532d', desc: 'Trío (×3) = 10 pts' },
  dumpling: { id: 'dumpling', name: 'Gyoza', emoji: '🥟', color: '#60a5fa', bg: '#1e3a8a', desc: '1/3/6/10/15 pts según cantidad' },
  maki1: { id: 'maki1', name: 'Maki ×1', emoji: '🍙', color: '#f87171', bg: '#7f1d1d', makiCount: 1, desc: 'Mayoría: 6 pts / 2.º: 3 pts' },
  maki2: { id: 'maki2', name: 'Maki ×2', emoji: '🍙🍙', color: '#ef4444', bg: '#991b1b', makiCount: 2, desc: 'Mayoría: 6 pts / 2.º: 3 pts' },
  maki3: { id: 'maki3', name: 'Maki ×3', emoji: '🍱', color: '#dc2626', bg: '#7f1d1d', makiCount: 3, desc: 'Mayoría: 6 pts / 2.º: 3 pts' },
  nigiri_egg: { id: 'nigiri_egg', name: 'Nigiri Tortilla', emoji: '🍳', color: '#fde047', bg: '#713f12', nigiriValue: 1, desc: '1 pt (×3 con Wasabi)' },
  nigiri_salmon: { id: 'nigiri_salmon', name: 'Nigiri Salmón', emoji: '🐟', color: '#fb923c', bg: '#7c2d12', nigiriValue: 2, desc: '2 pts (×3 con Wasabi)' },
  nigiri_squid: { id: 'nigiri_squid', name: 'Nigiri Calamar', emoji: '🦑', color: '#f59e0b', bg: '#78350f', nigiriValue: 3, desc: '3 pts (×3 con Wasabi)' },
  wasabi: { id: 'wasabi', name: 'Wasabi', emoji: '🟢', color: '#a3e635', bg: '#365314', desc: 'Multiplica ×3 tu próximo Nigiri' },
  chopsticks: { id: 'chopsticks', name: 'Palillos', emoji: '🥢', color: '#38bdf8', bg: '#0c4a6e', desc: 'Úsalos para bajar 2 cartas en un turno' },
  pudding: { id: 'pudding', name: 'Pudín', emoji: '🍮', color: '#f472b6', bg: '#831843', desc: 'Final: Más +6 pts / Menos -6 pts' }
};

export function getSushiHandSize(playerCount) {
  if (playerCount <= 2) return 10;
  if (playerCount === 3) return 9;
  if (playerCount === 4) return 8;
  return 7;
}

export function buildSushiDeck() {
  const counts = {
    tempura: 14,
    sashimi: 14,
    dumpling: 14,
    maki2: 12,
    maki3: 8,
    maki1: 6,
    nigiri_salmon: 10,
    nigiri_squid: 5,
    nigiri_egg: 5,
    pudding: 10,
    wasabi: 6,
    chopsticks: 4
  };
  const deck = [];
  let uid = 1;
  for (const [id, cnt] of Object.entries(counts)) {
    for (let i = 0; i < cnt; i++) {
      deck.push({ uid: `su-${uid++}`, ...SUSHI_CARDS[id] });
    }
  }
  return deck;
}
