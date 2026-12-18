/**
 * Modular Interactive HUD Controllers for the 11 New Tabletop Games:
 * Exploding Kittens, Dixit, El Mus, El Parchís, El Dominó, La Oca,
 * El Continental, El Kaboom, El Impostor, 7 Wonders & Ciudadelas.
 */

import { PARCHIS_SAFE_SQUARES, OCA_GEESE, OCA_SPECIALS, SW_RES_ICONS, SW_SCI_ICONS, CITADELS_ROLES, CITADELS_DISTRICT_COLORS } from '@shared/classicGamesData.js';
import { getGameArtUrl, getOcaSquareArtInfo } from '@shared/gameArtRegistry.js';

function moreCardArtHtml(artUrl, alt, accent = '#38bdf8', compact = true) {
  if (!artUrl) return '';
  return `<div class="pets-card-art-wrap${compact ? ' is-compact' : ''}" style="border-bottom-color:${accent};">
    <img class="pets-card-art-img" src="${artUrl}" alt="${alt}" loading="lazy" />
    <span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span>
  </div>`;
}

function attachMoreArtZoom(containerEl, openCardPreview, payload) {
  if (!containerEl || !openCardPreview || !payload?.artUrl) return;
  const z = containerEl.querySelector('[data-art-zoom]');
  if (!z) return;
  z.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    openCardPreview(payload);
  });
}

const uiMem = {
  dixitClue: '',
  dixitCardId: null,
  musDiscardUids: new Set(),
  impClue: '',
  contSelectedCard: null,
  kabTargetSeat: null,
  kabTab: 'hand',
  kabPendingActionUid: null,
  citTargetRank: 4,
  citTargetSeat: null
};

function chipBar(playersBar, g, me, extraLineFn) {
  playersBar.innerHTML = (g.players || [])
    .map((p) => {
      const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
      return `<div class="player-chip ${isTurn ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats">${extraLineFn(p)}</div>
      </div>`;
    })
    .join('');
}

function mkBtn(text, cls, onClick, style = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  if (style) b.style.cssText = style;
  b.addEventListener('click', onClick);
  return b;
}

export function renderMoreGamesHUD(ctx, setTabs) {
  const { game: g, me, isMyTurn: mine, els, send, rerender, openCardPreview } = ctx;
  switch (g.gameType) {
    case 'explodingkittens': return renderEK(g, me, mine, els, send, setTabs, openCardPreview);
    case 'dixit': return renderDixit(g, me, els, send, setTabs, rerender, openCardPreview);
    case 'mus': return renderMus(g, me, mine, els, send, setTabs, rerender);
    case 'parchis': return renderParchis(g, me, mine, els, send, setTabs, ctx.activeTab || 'main');
    case 'domino': return renderDomino(g, me, mine, els, send, setTabs);
    case 'oca': return renderOca(g, me, mine, els, send, setTabs, openCardPreview);
    case 'continental': return renderContinental(g, me, mine, els, send, setTabs, rerender);
    case 'kaboom': return renderKaboom(g, me, mine, els, send, setTabs, rerender, openCardPreview);
    case 'impostor': return renderImpostor(g, me, mine, els, send, setTabs, rerender);
    case 'sevenwonders': return renderSevenWonders(g, me, els, send, setTabs, openCardPreview);
    case 'citadels': return renderCitadels(g, me, mine, els, send, setTabs, rerender, openCardPreview);
    default: return false;
  }
}

// =========================================================================
// 1. EXPLODING KITTENS
// =========================================================================
function renderEK(g, me, mine, els, send, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];
  const isDefusing = g.phase === 'defuse_insert' && g.pendingDefuseSeat === me?.seatIndex;

  chipBar(playersBar, g, me, (p) =>
    p.alive ? `<span style="color:#4ade80">😸 Vivo</span><span>🃏 ${p.handCount}</span>` : `<span style="color:#f87171">💥 Eliminado</span>`
  );

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : isDefusing
        ? `<strong>🔧 ¡DESACTIVASTE AL GATITO!</strong> · Elige en qué posición del mazo esconderlo`
        : mine
          ? `<strong>💣 ¡Tu turno!</strong> · Juega cartas de acción o roba del mazo (${g.turnsRemaining} robo${g.turnsRemaining > 1 ? 's' : ''})`
          : `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#f97316;gap:10px;flex-wrap:wrap;">
    <span>🃏 Mazo: <b>${g.deckCount}</b></span>
    <span>💣 Gatitos restantes: <b style="color:#f87171">${g.kittensInDeck}</b></span>
    ${g.topDiscard ? `<span>| Última jugada: ${g.topDiscard.emoji} <b>${g.topDiscard.name}</b></span>` : ''}
    ${g.peekCards?.length ? `<span>| 🔮 Futuro: <b>${g.peekCards.map((c) => `${c.emoji}${c.name}`).join(' → ')}</b></span>` : ''}
  </div>`;

  if (isDefusing) {
    actionBar.classList.remove('hidden');
    [
      { label: '⬆️ Arriba del todo (Siguiente jugador!)', depth: 0 },
      { label: '2️⃣ 2ª posición', depth: 1 },
      { label: '3️⃣ 3ª posición', depth: 2 },
      { label: '⬇️ Al fondo del mazo', depth: g.deckCount }
    ].forEach((opt) => actionBar.appendChild(mkBtn(opt.label, 'act-btn act-roll-1', () => send({ type: 'ek_insert', depth: opt.depth }))));
  } else if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    actionBar.appendChild(mkBtn('📥 Robar Carta (Fin de Turno)', 'act-btn act-roll-2', () => send({ type: 'ek_draw' })));
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([{ id: 'main', label: `🃏 Tu Mano (${me?.hand?.length || 0})` }]);
  const hand = me?.hand || [];
  hand.forEach((c) => {
    const canPlay = mine && g.phase === 'playing' && c.id !== 'defuse' && c.id !== 'nope' && c.id !== 'explode';
    const artUrl = getGameArtUrl('ek', c.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mk-card ${canPlay ? 'can-buy' : 'disabled'}`;
    card.style.cssText = `width:${artUrl ? '162px' : '142px'};border-color:${c.color};text-align:left;`;
    card.innerHTML = `<div class="mk-card-head" style="background:#1c1917;border-bottom:2px solid ${c.color};"><span>${c.emoji}</span><span style="font-size:11px;color:${c.color}">${c.name}</span></div>
      ${moreCardArtHtml(artUrl, c.name, c.color, true)}
      <div class="mk-card-body"><div class="mk-card-desc">${c.desc}</div></div>`;
    attachMoreArtZoom(card, openCardPreview, {
      badge: 'EXPLODING KITTENS',
      pill: c.emoji,
      title: c.name,
      desc: c.desc,
      footerLeft: canPlay ? '▶ Jugable ahora' : 'Carta pasiva / reactiva',
      artUrl,
      accent: c.color,
      bg: '#1c1917',
      emoji: c.emoji
    });
    if (canPlay) card.addEventListener('click', () => send({ type: 'ek_play', cardUid: c.uid }));
    extraDockContent.appendChild(card);
  });
  return true;
}

// =========================================================================
// 2. DIXIT
// =========================================================================
function renderDixit(g, me, els, send, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const st = g.players[g.storytellerSeat];
  const amStoryteller = me && me.seatIndex === g.storytellerSeat;
  const alreadySubmitted = me && (g.submittedSeats || []).includes(me.seatIndex);
  const alreadyVoted = me && (g.votedSeats || []).includes(me.seatIndex);

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#c084fc">⭐ ${p.score}/${g.targetScore}</span><span>${p.seatIndex === g.storytellerSeat ? '📖 Cuenta' : '🎨'}</span>`
  );

  if (g.phase === 'finished') turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  else if (g.phase === 'storyteller') turnBanner.innerHTML = amStoryteller ? `<strong>📖 ¡Eres el Cuentacuentos!</strong> · Elige 1 carta y escribe una pista creativa` : `<span>⏳ <strong>${st?.name}</strong> está inventando una pista...</span>`;
  else if (g.phase === 'submit') turnBanner.innerHTML = amStoryteller || alreadySubmitted ? `<span>⏳ Esperando a que los demás entreguen su carta...</span>` : `<strong>🎨 Pista: "${g.clue}"</strong> · ¡Entrega 1 carta de tu mano que despiste!`;
  else if (g.phase === 'vote') turnBanner.innerHTML = amStoryteller || alreadyVoted ? `<span>⏳ Esperando los votos...</span>` : `<strong>🗳️ Pista: "${g.clue}"</strong> · ¡Vota cuál es la carta de ${st?.name}!`;

  const last = g.lastRoundSummary;
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#c084fc;gap:10px;flex-wrap:wrap;">
    <span>📖 Cuentacuentos: <b>${st?.name || '-'}</b></span>
    ${g.clue ? `<span>| ✨ Pista: <b style="color:#fde047">"${g.clue}"</b></span>` : ''}
    ${last ? `<span>| Anterior: ${last.storytellerCard.emoji} <b>${last.storytellerCard.title}</b> ("${last.clue}")</span>` : ''}
  </div>`;

  if (g.phase === 'storyteller' && amStoryteller) {
    actionBar.classList.remove('hidden');
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Escribe tu pista poética...';
    inp.maxLength = 48;
    inp.value = uiMem.dixitClue;
    inp.style.cssText = 'padding:8px 12px;border-radius:10px;border:1px solid #c084fc;background:#0f172a;color:#fff;width:220px;';
    inp.addEventListener('input', () => { uiMem.dixitClue = inp.value; });
    actionBar.appendChild(inp);
    actionBar.appendChild(mkBtn('📖 Enviar Pista + Carta', 'act-btn act-roll-2', () => {
      const cardId = uiMem.dixitCardId || me?.hand?.[0]?.id;
      if (!cardId || !uiMem.dixitClue.trim()) return;
      send({ type: 'dixit_clue', cardId, clue: uiMem.dixitClue.trim() });
      uiMem.dixitClue = '';
      uiMem.dixitCardId = null;
    }));
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: g.phase === 'vote' ? '🗳️ Cartas en la Mesa (Votar)' : `🎨 Tu Mano (${me?.hand?.length || 0})` }
  ]);

  const list = g.phase === 'vote' ? g.tableCards || [] : me?.hand || [];
  list.forEach((c) => {
    const canVote = g.phase === 'vote' && !amStoryteller && !alreadyVoted && !c.isMine;
    const canSubmit = g.phase === 'submit' && !amStoryteller && !alreadySubmitted;
    const canSelectSt = g.phase === 'storyteller' && amStoryteller;
    const selected = canSelectSt && uiMem.dixitCardId === c.id;
    const artUrl = getGameArtUrl('dixit', c.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mk-card ${canVote || canSubmit || canSelectSt ? 'can-buy' : ''}`;
    btn.style.cssText = `width:${artUrl ? '174px' : '142px'};background:${c.bg};border:2px solid ${selected ? '#fde047' : c.accent};text-align:center;`;
    btn.innerHTML = artUrl
      ? `${moreCardArtHtml(artUrl, c.title, selected ? '#fde047' : c.accent, false)}
         <div class="mk-card-body" style="align-items:center;padding:6px 8px;">
           <div class="mk-card-title" style="font-size:12px;">${c.emoji} ${c.title}</div>
           ${c.isMine ? '<div style="font-size:10px;color:#fde047;font-weight:700;">(Tu carta)</div>' : ''}
         </div>`
      : `<div style="font-size:34px;padding:10px 0 4px;">${c.emoji}</div>
         <div style="font-size:12px;font-weight:800;color:#f8fafc;padding:0 6px 8px;">${c.title}</div>
         ${c.isMine ? '<div style="font-size:10px;color:#fde047;padding-bottom:6px;">(Tu carta)</div>' : ''}`;
    attachMoreArtZoom(btn, openCardPreview, {
      badge: 'DIXIT · OBRA ONÍRICA',
      pill: c.emoji,
      title: c.title,
      desc: g.clue ? `Pista actual: "${g.clue}"` : 'Observa los detalles simbólicos para dar o adivinar la pista perfecta.',
      footerLeft: c.isMine ? 'Tu carta enviada' : 'Carta ilustrada Dixit',
      artUrl,
      accent: c.accent || '#c084fc',
      bg: '#1e1b4b',
      emoji: c.emoji
    });
    if (canSelectSt) {
      btn.addEventListener('click', () => { uiMem.dixitCardId = c.id; rerender(); });
    } else if (canSubmit) {
      btn.addEventListener('click', () => send({ type: 'dixit_submit', cardId: c.id }));
    } else if (canVote) {
      btn.addEventListener('click', () => send({ type: 'dixit_vote', cardId: c.id }));
    }
    extraDockContent.appendChild(btn);
  });
  return true;
}

// =========================================================================
// 3. EL MUS (2v2 Baraja Española)
// =========================================================================
function renderMus(g, me, mine, els, send, setTabs, rerender) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:${p.pair === 0 ? '#f87171' : '#38bdf8'}">${p.pair === 0 ? '🔴 Pareja A' : '🔵 Pareja B'}</span><span>${p.seatIndex === g.manoSeat ? '🖐️ Mano' : ''}</span>`
  );

  const lanceTitle = { mus: '¿MUS?', discard: 'DESCARTE', grande: 'GRANDE', chica: 'CHICA', pares: 'PARES', juego: 'JUEGO / PUNTO' }[g.lance] || g.lance;
  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? `<strong>🃏 ¡Tu turno en ${lanceTitle}!</strong>${g.pendingBet ? ` · Hay envite de ${g.pendingBet.ordago ? '¡ÓRDAGO!' : `${g.pendingBet.amount} piedras`}` : ''}`
        : `<span>⏳ Turno de <strong>${active?.name}</strong> en ${lanceTitle}...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#22c55e;gap:12px;flex-wrap:wrap;">
    <span>🔴 Pareja A: <b>${g.pairScores?.[0] || 0}/${g.targetPiedras}</b></span>
    <span>🔵 Pareja B: <b>${g.pairScores?.[1] || 0}/${g.targetPiedras}</b></span>
    <span>| Lance: <b style="color:#fde047">${lanceTitle}</b></span>
    ${me?.paresLabel ? `<span>| Tus datos: <b>${me.paresLabel}</b> · <b>${me.juegoLabel}</b></span>` : ''}
  </div>`;

  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    if (g.lance === 'mus') {
      actionBar.appendChild(mkBtn('🗣️ ¡Mus!', 'act-btn act-roll-2', () => send({ type: 'mus_action', action: 'mus' })));
      actionBar.appendChild(mkBtn('✋ ¡No hay Mus! (Cortar)', 'act-btn act-roll-1', () => send({ type: 'mus_action', action: 'no_mus' })));
    } else if (g.lance === 'discard') {
      actionBar.appendChild(mkBtn(`🔄 Descartar (${uiMem.musDiscardUids.size})`, 'act-btn act-roll-2', () => {
        if (uiMem.musDiscardUids.size === 0) return;
        send({ type: 'mus_action', action: 'discard', payload: { uids: Array.from(uiMem.musDiscardUids) } });
        uiMem.musDiscardUids.clear();
      }));
    } else if (g.pendingBet) {
      actionBar.appendChild(mkBtn('✅ ¡Quiero!', 'act-btn act-roll-2', () => send({ type: 'mus_action', action: 'quiero' })));
      actionBar.appendChild(mkBtn('🙅 No Quiero', 'act-btn act-pass', () => send({ type: 'mus_action', action: 'no_quiero' })));
      if (!g.pendingBet.ordago) {
        actionBar.appendChild(mkBtn('💰 Subir +2', 'act-btn act-roll-1', () => send({ type: 'mus_action', action: 'envido' })));
        actionBar.appendChild(mkBtn('🔥 ¡ÓRDAGO!', 'act-btn act-roll-1', () => send({ type: 'mus_action', action: 'ordago' }), 'background:#dc2626;'));
      }
    } else {
      actionBar.appendChild(mkBtn('👋 Paso', 'act-btn act-pass', () => send({ type: 'mus_action', action: 'paso' })));
      actionBar.appendChild(mkBtn('💰 Envido (2)', 'act-btn act-roll-2', () => send({ type: 'mus_action', action: 'envido', payload: { amount: 2 } })));
      actionBar.appendChild(mkBtn('🔥 ¡ÓRDAGO!', 'act-btn act-roll-1', () => send({ type: 'mus_action', action: 'ordago' }), 'background:#dc2626;'));
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([{ id: 'main', label: '🃏 Tus 4 Cartas (Baraja Española)' }]);
  (me?.hand || []).forEach((c) => {
    const sel = uiMem.musDiscardUids.has(c.uid);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mk-card ${g.lance === 'discard' && mine ? 'clickable' : ''}`;
    card.style.cssText = `width:118px;border:2px solid ${sel ? '#fde047' : c.suitColor};text-align:center;`;
    card.innerHTML = `<div style="font-size:28px;padding-top:10px;">${c.suitEmoji}</div>
      <div style="font-size:22px;font-weight:900;color:#f8fafc;">${c.rank}</div>
      <div style="font-size:11px;color:${c.suitColor};padding-bottom:8px;">${c.suit.toUpperCase()}${sel ? ' · ☑️' : ''}</div>`;
    if (g.lance === 'discard' && mine) {
      card.addEventListener('click', () => {
        if (uiMem.musDiscardUids.has(c.uid)) uiMem.musDiscardUids.delete(c.uid);
        else uiMem.musDiscardUids.add(c.uid);
        rerender();
      });
    }
    extraDockContent.appendChild(card);
  });
  return true;
}

// =========================================================================
// 4. EL PARCHÍS
// =========================================================================
function formatParchisPawnPos(p, prog) {
  if (prog === -1) return '🏠 Casa (Reserva)';
  if (prog === 71) return '🏆 ¡EN META!';
  if (prog >= 64) return `🌟 Pasillo ${prog - 63}/7`;
  const sq = ((p.startSq - 1 + prog) % 68) + 1;
  const safe = PARCHIS_SAFE_SQUARES.has(sq) ? ' ★' : '';
  return `📍 Casilla ${sq}${safe}`;
}

function renderParchis(g, me, mine, els, send, setTabs, activeTab = 'main') {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) => {
    const pawns = p.pawns || [];
    const inHome = pawns.filter((x) => x === -1).length;
    const onBoard = pawns.filter((x) => x >= 0 && x < 71).length;
    const inGoal = pawns.filter((x) => x === 71).length;
    return `<span style="color:${p.color};font-weight:800;">● ${p.colorName}</span><span>🏠${inHome}</span><span>♟️${onBoard}</span><span style="color:#4ade80">🏁${inGoal}/4</span>`;
  });

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? g.phase === 'roll'
          ? `<strong>🎲 ¡Tu turno en El Parchís!</strong> · Tira el dado`
          : `<strong>♟️ Elige ficha a mover</strong> · ${g.bonusSteps > 0 ? `¡BONUS +${g.bonusSteps} casillas!` : `Dado: ${g.lastDie}`}`
        : `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;

  const myPawns = me?.pawns || [];
  const myHome = myPawns.filter((x) => x === -1).length;
  const myBoard = myPawns.filter((x) => x >= 0 && x < 71).length;
  const myGoal = myPawns.filter((x) => x === 71).length;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#eab308;gap:10px;flex-wrap:wrap;">
    <span>🎲 Dado: <b>${g.lastDie ?? '—'}</b></span>
    ${g.bonusSteps > 0 ? `<span style="color:#4ade80">🔥 BONUS ACTIVO: +${g.bonusSteps}</span>` : ''}
    <span>| Tus fichas: <b>🏠 ${myHome} Casa · ♟️ ${myBoard} Tablero · 🏁 ${myGoal}/4 Meta</b></span>
    ${mine && g.phase === 'move' ? '<span style="color:#4ade80">| 👆 Toca una ficha iluminada en el tablero 3D o abajo</span>' : ''}
  </div>`;

  if (mine && g.phase === 'roll') {
    actionBar.classList.remove('hidden');
    actionBar.appendChild(mkBtn('🎲 Tirar Dado', 'act-btn act-roll-2', () => send({ type: 'parchis_roll' })));
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: `♟️ Tus 4 Fichas (${me?.colorName || ''})` },
    { id: 'all', label: '🗺️ Mesa y Reservas' }
  ]);

  if (activeTab === 'all') {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;gap:8px;width:100%;flex-wrap:nowrap;';
    (g.players || []).forEach((p) => {
      const pawns = p.pawns || [];
      const inHome = pawns.filter((x) => x === -1).length;
      const onBoard = pawns.filter((x) => x >= 0 && x < 71).length;
      const inGoal = pawns.filter((x) => x === 71).length;
      const card = document.createElement('div');
      card.className = 'mk-card';
      card.style.cssText = `width:215px;min-width:215px;border:2px solid ${p.color};padding:0;`;
      card.innerHTML = `
        <div class="mk-card-head" style="background:#1e293b;border-bottom:2px solid ${p.color};">
          <span>● ${p.name}</span>
          <span style="color:${p.color}">${p.colorName}</span>
        </div>
        <div style="padding:7px 9px;font-size:11px;display:flex;flex-direction:column;gap:3px;">
          <div style="color:#fde047;font-weight:700;margin-bottom:2px;">🏠 ${inHome} Casa · ♟️ ${onBoard} Tablero · 🏁 ${inGoal}/4</div>
          ${pawns.map((pr, idx) => `<div style="display:flex;justify-content:space-between;color:#e2e8f0;"><span><b>#${idx + 1}</b></span><span>${formatParchisPawnPos(p, pr)}</span></div>`).join('')}
        </div>
      `;
      wrap.appendChild(card);
    });
    extraDockContent.appendChild(wrap);
    return true;
  }

  const moveByPawn = new Map((g.legalMoves || []).map((m) => [m.pawnIdx, m]));
  myPawns.forEach((prog, idx) => {
    const move = mine && g.phase === 'move' ? moveByPawn.get(idx) : null;
    const canMove = Boolean(move);
    const label = formatParchisPawnPos(me, prog);
    let destHint = '';
    if (move) {
      if (move.type === 'exit') destHint = `→ 🚪 Sale a Casilla ${me.startSq}`;
      else if (move.type === 'goal') destHint = '→ 🏁 ¡META (+10)!';
      else if (move.nextProg >= 64) destHint = `→ 🌟 Pasillo ${move.nextProg - 63}/7`;
      else {
        const destSq = ((me.startSq - 1 + move.nextProg) % 68) + 1;
        destHint = `→ Casilla ${destSq}${PARCHIS_SAFE_SQUARES.has(destSq) ? ' ★' : ''}`;
      }
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mk-card ${canMove ? 'can-buy' : ''}`;
    btn.disabled = !canMove;
    btn.style.cssText = `width:176px;min-width:176px;border:2px solid ${canMove ? '#4ade80' : me?.color || '#eab308'};text-align:center;opacity:${canMove || prog === 71 ? 1 : 0.86};`;
    btn.innerHTML = `
      <div class="mk-card-head" style="background:#1e293b;justify-content:space-between;">
        <span style="display:inline-flex;align-items:center;gap:5px;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#fff;color:#0f172a;border:2.5px solid ${me?.color || '#eab308'};font-weight:900;font-size:11px;">${idx + 1}</span>
          Ficha #${idx + 1}
        </span>
        <span style="font-size:10px;color:${me?.color || '#fde047'};">${me?.colorName || ''}</span>
      </div>
      <div class="mk-card-body" style="font-size:11.5px;color:#f8fafc;align-items:center;text-align:center;gap:4px;">
        <div style="font-weight:700;">${label}</div>
        ${prog === -1 && !canMove ? '<div style="font-size:10px;color:#94a3b8;">Sale con 5</div>' : ''}
        ${canMove ? `<div style="color:#4ade80;font-weight:800;font-size:11px;">${destHint}</div>` : ''}
      </div>`;
    if (canMove) btn.addEventListener('click', () => send({ type: 'parchis_move', pawnIdx: idx }));
    extraDockContent.appendChild(btn);
  });
  return true;
}

// =========================================================================
// 5. EL DOMINÓ
// =========================================================================
function renderDomino(g, me, mine, els, send, setTabs) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#fde047">⭐ ${p.score}/${g.targetScore}</span><span>🁣 ${p.handCount}</span>`
  );

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? `<strong>🁣 ¡Tu turno en El Dominó!</strong> · Coloca una ficha en un extremo (${g.leftEnd ?? 'libre'} — ${g.rightEnd ?? 'libre'})`
        : `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;

  const chainArr = g.chain || [];
  const chainStr =
    chainArr.length <= 8
      ? chainArr.map((t) => `[${t.a}|${t.b}]`).join(' ')
      : `${chainArr.slice(0, 3).map((t) => `[${t.a}|${t.b}]`).join(' ')} ⋯ (${chainArr.length} fichas) ⋯ ${chainArr.slice(-3).map((t) => `[${t.a}|${t.b}]`).join(' ')}`;
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#14b8a6;gap:10px;flex-wrap:wrap;">
    <span>Ronda ${g.roundNumber} · Pozo: <b>${g.boneyardCount}</b></span>
    <span>| ⬅️ Izq: <b style="color:#2dd4bf">${g.leftEnd ?? '—'}</b> · Der ➡️: <b style="color:#fde047">${g.rightEnd ?? '—'}</b></span>
    ${chainStr ? `<span style="font-size:11px;color:#cbd5e1;">${chainStr}</span>` : ''}
  </div>`;

  const hasPlayable = (me?.hand || []).some((t) => g.chain.length === 0 || t.a === g.leftEnd || t.b === g.leftEnd || t.a === g.rightEnd || t.b === g.rightEnd);
  if (mine && g.phase === 'playing' && !hasPlayable) {
    actionBar.classList.remove('hidden');
    actionBar.appendChild(mkBtn(g.boneyardCount > 0 ? '📥 Robar del Pozo' : '⏭️ Pasar Turno', 'act-btn act-roll-1', () => send({ type: 'domino_draw' })));
  } else {
    actionBar.classList.add('hidden');
  }

  const domPips = {
    0: [],
    1: [[16, 16]],
    2: [[8, 8], [24, 24]],
    3: [[8, 8], [16, 16], [24, 24]],
    4: [[8, 8], [24, 8], [8, 24], [24, 24]],
    5: [[8, 8], [24, 8], [16, 16], [8, 24], [24, 24]],
    6: [[8, 7], [24, 7], [8, 16], [24, 16], [8, 25], [24, 25]]
  };
  const renderMiniHalf = (val) =>
    `<svg width="34" height="34" viewBox="0 0 32 32" style="display:block;flex:0 0 34px;">${(domPips[val] || [])
      .map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3.3" fill="#0f172a"/>`)
      .join('')}</svg>`;

  setTabs([{ id: 'main', label: `🁣 Tus Fichas (${me?.hand?.length || 0})` }]);
  (me?.hand || []).forEach((t) => {
    const fitL = g.chain.length === 0 || t.a === g.leftEnd || t.b === g.leftEnd;
    const fitR = g.chain.length === 0 || t.a === g.rightEnd || t.b === g.rightEnd;
    const playable = mine && g.phase === 'playing' && (fitL || fitR);
    const box = document.createElement('div');
    box.className = `mk-card ${playable ? 'can-buy' : ''}`;
    box.style.cssText = `width:152px;min-width:152px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:6px;border:2px solid ${playable ? '#14b8a6' : '#334155'};text-align:center;padding:8px 7px 7px;box-sizing:border-box;`;
    box.innerHTML = `
      <div style="width:84px;height:42px;flex:0 0 auto;align-self:center;display:flex;align-items:center;justify-content:center;gap:3px;background:#fdfbf7;border:2px solid #334155;border-radius:8px;box-shadow:0 3px 8px rgba(0,0,0,0.42);position:relative;">
        ${renderMiniHalf(t.a)}
        <div style="width:2px;height:28px;background:#334155;flex:0 0 2px;border-radius:1px;"></div>
        <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:5px;height:5px;border-radius:50%;background:#d97706;"></div>
        ${renderMiniHalf(t.b)}
      </div>
      <div style="font-size:12px;color:#e2e8f0;font-weight:800;letter-spacing:0.04em;line-height:1;">${t.a} │ ${t.b}</div>
    `;
    const row = document.createElement('div');
    row.style.cssText = 'width:100%;display:flex;gap:5px;justify-content:center;align-items:center;min-height:28px;';
    if (playable) {
      if (g.chain.length === 0) {
        row.appendChild(
          mkBtn(
            'Colocar',
            'var-btn active',
            () => send({ type: 'domino_play', tileUid: t.uid, side: 'right' }),
            'flex:1;padding:5px 8px;font-size:11.5px;white-space:nowrap;border-color:#14b8a6;background:rgba(20,184,166,0.25);'
          )
        );
      } else {
        if (fitL) {
          row.appendChild(
            mkBtn(
              `⬅️ Izq ${g.leftEnd}`,
              'var-btn active',
              () => send({ type: 'domino_play', tileUid: t.uid, side: 'left' }),
              'flex:1;padding:5px 4px;font-size:11px;white-space:nowrap;border-color:#14b8a6;background:rgba(20,184,166,0.24);color:#ccfbf1;'
            )
          );
        }
        if (fitR) {
          row.appendChild(
            mkBtn(
              `Der ${g.rightEnd} ➡️`,
              'var-btn active',
              () => send({ type: 'domino_play', tileUid: t.uid, side: 'right' }),
              'flex:1;padding:5px 4px;font-size:11px;white-space:nowrap;border-color:#eab308;background:rgba(234,179,8,0.22);color:#fef08a;'
            )
          );
        }
      }
    } else {
      row.innerHTML = `<span style="font-size:10.5px;color:#64748b;">${mine && g.phase === 'playing' ? 'No encaja' : 'En mano'}</span>`;
    }
    box.appendChild(row);
    extraDockContent.appendChild(box);
  });
  return true;
}

// =========================================================================
// 6. LA OCA
// =========================================================================
function renderOca(g, me, mine, els, send, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#facc15">🦆 Casilla ${p.square}/63</span>${p.skipTurns > 0 ? `<span style="color:#f87171">⏳ -${p.skipTurns}</span>` : ''}`
  );

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? `<strong>🦆 ¡Tu turno en La Oca!</strong> · Tira el dado hacia el Jardín de la Oca (63)`
        : `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#facc15;">
    <span>${g.lastEventText || '🦆 ¡De oca a oca y tiro porque me toca!'}</span>
  </div>`;

  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    actionBar.appendChild(mkBtn('🎲 Tirar Dado', 'act-btn act-roll-2', () => send({ type: 'oca_roll' })));
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([{ id: 'main', label: '🗺️ Recorrido Ilustrado de La Oca (1–63)' }]);
  const grid = document.createElement('div');
  grid.style.cssText =
    'display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:6px;width:100%;max-height:192px;overflow-y:auto;padding:2px;';

  for (let sq = 1; sq <= 63; sq++) {
    const isGoose = OCA_GEESE.includes(sq);
    const sp = OCA_SPECIALS[sq];
    const info = getOcaSquareArtInfo(sq, isGoose, sp);
    const artUrl = getGameArtUrl('oca', info.artId);
    const here = g.players.filter((p) => p.square === sq);
    const hasMe = me && here.some((p) => p.id === me.id);
    const isSpecial = sq === 1 || sq === 63 || isGoose || Boolean(sp);

    const cell = document.createElement('div');
    cell.title = `Casilla ${sq}: ${info.title} — ${info.desc} (clic para ampliar)`;
    cell.style.cssText = `position:relative;border-radius:10px;overflow:hidden;cursor:pointer;background:#0f172a;border:${hasMe ? '2px solid #ffffff' : here.length ? '2px solid #facc15' : `1.5px solid ${info.accent}`};box-shadow:${hasMe ? '0 0 12px rgba(250,204,21,0.55)' : 'none'};transition:transform 0.14s ease;`;

    const dots = here
      .map(
        (p) =>
          `<span title="${p.name}" style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${p.color};border:1.5px solid #ffffff;box-shadow:0 0 4px rgba(0,0,0,0.85);"></span>`
      )
      .join('');

    cell.innerHTML = `
      <div style="position:relative;width:100%;height:64px;background:${info.bg};overflow:hidden;">
        ${artUrl ? `<img src="${artUrl}" alt="${info.title}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;" />` : ''}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,13,24,0.28) 0%,rgba(8,13,24,0) 45%,rgba(8,13,24,0.82) 100%);"></div>
        <span style="position:absolute;top:3px;left:4px;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:800;color:#fff;background:${isGoose ? 'rgba(161,98,7,0.92)' : sp?.type === 'death' ? 'rgba(153,27,27,0.94)' : 'rgba(15,23,42,0.88)'};border:1px solid ${info.accent};line-height:1.25;">${sq}</span>
        ${isSpecial ? `<span style="position:absolute;top:2px;right:4px;font-size:13px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.9));">${info.emoji}</span>` : ''}
        ${dots ? `<div style="position:absolute;bottom:4px;right:4px;display:flex;gap:3px;align-items:center;">${dots}</div>` : ''}
      </div>
      <div style="padding:4px;font-size:11px;font-weight:700;text-align:center;color:${isSpecial ? '#fef08a' : '#e2e8f0'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:rgba(15,23,42,0.96);border-top:1px solid ${info.accent}66;">
        ${info.short}
      </div>
    `;

    if (openCardPreview && artUrl) {
      cell.addEventListener('click', () => {
        openCardPreview({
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
      });
    }

    grid.appendChild(cell);
  }

  extraDockContent.appendChild(grid);
  return true;
}

// =========================================================================
// 7. EL CONTINENTAL
// =========================================================================
function renderContinental(g, me, mine, els, send, setTabs, rerender) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#38bdf8">${p.score} pts</span><span>${p.melded ? '✅ Bajado' : `🃏 ${p.handCount}`}</span>`
  );

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? !g.hasDrawn
          ? `<strong>🂡 ¡Tu turno!</strong> · Roba del Mazo o coge el Descarte`
          : `<strong>🂡 Fase de jugada</strong> · Bájate si cumples contrato o descarta 1 carta`
        : `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#0ea5e9;gap:10px;flex-wrap:wrap;">
    <span>📋 <b>${g.roundSpec?.label || ''}</b></span>
    <span>| 🃏 Mazo: ${g.deckCount}</span>
    ${g.topDiscard ? `<span>| Descarte: <b style="color:${g.topDiscard.color}">${g.topDiscard.label}</b></span>` : ''}
  </div>`;

  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    if (!g.hasDrawn) {
      actionBar.appendChild(mkBtn('📥 Robar del Mazo', 'act-btn act-roll-2', () => send({ type: 'cont_draw', fromDiscard: false })));
      if (g.topDiscard) actionBar.appendChild(mkBtn(`♻️ Coger ${g.topDiscard.label}`, 'act-btn act-roll-1', () => send({ type: 'cont_draw', fromDiscard: true })));
    } else if (g.canMeldNow) {
      actionBar.appendChild(mkBtn('🎉 ¡BAJARSE A LA MESA!', 'act-btn act-roll-2', () => send({ type: 'cont_meld' })));
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: `🃏 Tu Mano (${me?.hand?.length || 0})` },
    { id: 'melds', label: `📋 Combinaciones en Mesa (${g.tableMelds?.length || 0})` }
  ]);

  if (els.extraDockTabs.querySelector('.active')?.textContent?.includes('Combinaciones')) {
    (g.tableMelds || []).forEach((m) => {
      const box = document.createElement('button');
      box.type = 'button';
      box.className = `mk-card ${mine && g.hasDrawn && me?.melded && uiMem.contSelectedCard ? 'clickable' : ''}`;
      box.style.cssText = 'width:190px;border-color:#38bdf8;text-align:left;';
      box.innerHTML = `<div class="mk-card-head" style="background:#0c4a6e;"><span>${m.type === 'run' ? '📈 Escalera' : '🔱 Trío'}</span><span>${m.ownerName}</span></div>
        <div class="mk-card-body" style="font-size:13px;">${(m.cards || []).map((c) => c.label).join(' ')}</div>`;
      if (mine && g.hasDrawn && me?.melded && uiMem.contSelectedCard) {
        box.addEventListener('click', () => {
          send({ type: 'cont_layoff', cardUid: uiMem.contSelectedCard, meldId: m.id });
          uiMem.contSelectedCard = null;
        });
      }
      extraDockContent.appendChild(box);
    });
    return true;
  }

  (me?.hand || []).forEach((c) => {
    const canAct = mine && g.phase === 'playing' && g.hasDrawn;
    const card = document.createElement('div');
    card.className = 'mk-card';
    card.style.cssText = `width:96px;border:2px solid ${uiMem.contSelectedCard === c.uid ? '#fde047' : c.color};text-align:center;padding:6px;`;
    card.innerHTML = `<div style="font-size:20px;font-weight:900;color:${c.color};margin-bottom:6px;">${c.label}</div>`;
    if (canAct) {
      card.appendChild(mkBtn('Descartar', 'var-btn', () => send({ type: 'cont_discard', cardUid: c.uid }), 'padding:3px 6px;font-size:10px;width:100%;'));
      if (me?.melded && g.tableMelds?.length) {
        card.appendChild(mkBtn('Colocar', 'var-btn active', () => { uiMem.contSelectedCard = c.uid; rerender(); }, 'padding:3px 6px;font-size:10px;width:100%;margin-top:3px;'));
      }
    }
    extraDockContent.appendChild(card);
  });
  return true;
}

// =========================================================================
// 8. KABOOM UNIVERSE (ALIENÍGENAS, DINOSAURIOS Y DADO d12 DE ICONOS)
// =========================================================================
function renderKaboom(g, me, mine, els, send, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];
  const pendingThreat = g.myPendingThreat;
  const threatPlayer = g.pendingThreatSeat !== null && g.pendingThreatSeat !== undefined ? g.players[g.pendingThreatSeat] : null;
  const myHand = g.myHand || [];
  const maxTurnHand = g.maxTurnHand || 4;
  const maxEndHand = g.maxEndHand || 3;
  const mustDiscardExcess = mine && g.phase === 'discard_excess';

  if (mustDiscardExcess) {
    uiMem.kabTab = 'hand';
  }

  chipBar(playersBar, g, me, (p) => {
    const warn = g.pendingThreatSeat === p.seatIndex ? ' <span style="color:#fb923c">☄️¡METEORITO!</span>' : '';
    return `<span style="color:#fde047">🪙 ${p.kredits || 0} Kr</span><span>🦖 ${(p.platform || []).length}/5 (${p.uniqueSpecies || 0} esp.)</span>${warn}`;
  });

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : pendingThreat
        ? `<strong style="color:#fde047">☄️ ¡LLUVIA DE METEORITOS SOBRE TU PLATAFORMA!</strong> · ${pendingThreat.canDeflect ? 'Usa 🛡️ Escudo Rebote o lanza el dado d12' : 'Lanza el dado d12 de iconos'}`
        : g.phase === 'threat_react' && threatPlayer
          ? `<span>☄️ Esperando reacción de <strong>${threatPlayer.name}</strong> ante el Meteorito...</span>`
          : mustDiscardExcess
            ? `<strong style="color:#fde047">🗑️ LÍMITE DE MANO (máx. ${maxEndHand}):</strong> tienes <b>${myHand.length} cartas</b> · elige <b>${Math.max(1, myHand.length - maxEndHand)}</b> carta(s) para descartar antes de pasar el turno`
            : g.phase === 'discard_excess'
              ? `<span>🗑️ <strong>${active?.name}</strong> está descartando exceso de mano (máx. ${maxEndHand})...</span>`
              : mine
                ? `<strong>🛸 ¡Tu turno en Kaboom Universe!</strong> · <b>${g.actionsLeft} acc.</b> · Mano <b>${myHand.length}/${maxEndHand}</b> (máx. ${maxTurnHand} en turno)`
                : `<span>⏳ Turno de <strong>${active?.name}</strong> (${g.actionsLeft} acc.)...</span>`;

  const lastRollsHtml = (g.lastDiceRolls || []).length
    ? `<span style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">| 🎲 Dado d12: ${g.lastDiceRolls
        .map(
          (r) =>
            `<span style="display:inline-flex;align-items:center;gap:3px;padding:1px 7px;border-radius:999px;background:rgba(15,23,42,0.92);border:1.5px solid ${r.color || '#f97316'};font-weight:800;font-size:11px;color:#fff;">${r.dinoEmoji} ${r.icon || '☄️'} ${r.killed ? '💥' : r.hit ? '🩹' : r.short || 'SALVO'}</span>`
        )
        .join('')}</span>`
    : `<span style="color:#94a3b8;font-size:11px;">| 🎲 Dado d12: 6×✨ Salvo · 4×☄️ Herida · 2×💀 Crítico</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#06b6d4;gap:10px;flex-wrap:wrap;">
    <span>🌌 Ronda <b>${g.round || 1}/${g.maxRounds || 2}</b></span>
    <span>| 🃏 Mazo: <b>${g.deckCount ?? 0}</b></span>
    ${g.topDiscard ? `<span>| Descarte: ${g.topDiscard.emoji || ''} <b>${g.topDiscard.name}</b></span>` : ''}
    ${lastRollsHtml}
  </div>`;

  // Clear pending action selection if card is no longer in hand or turn ended
  const selectedActCard = myHand.find((c) => c.uid === uiMem.kabPendingActionUid);
  if (!mine || g.phase !== 'playing' || !selectedActCard) {
    uiMem.kabPendingActionUid = null;
  }

  // Action bar: Meteor Reaction OR Discard Excess OR Normal Turn Actions
  if (pendingThreat) {
    actionBar.classList.remove('hidden');
    actionBar.appendChild(
      mkBtn(
        '🎲 Lanzar Dado d12 (✨/☄️/💀)',
        'act-btn act-roll-1',
        () => send({ type: 'kab_react', params: { deflect: false } }),
        'background:#ea580c;'
      )
    );

    if (pendingThreat.canDeflect) {
      const rivalsWithDinos = (g.players || []).filter((r) => r.id !== me?.id && (r.platform || []).length > 0);
      if (rivalsWithDinos.length > 0) {
        const chosen = rivalsWithDinos.find((r) => r.seatIndex === uiMem.kabTargetSeat) || rivalsWithDinos[0];
        uiMem.kabTargetSeat = chosen.seatIndex;
        rivalsWithDinos.forEach((rv) => {
          actionBar.appendChild(
            mkBtn(`${rv.seatIndex === chosen.seatIndex ? '🎯 ' : ''}${rv.name} (${rv.platform.length}🦖)`, 'var-btn', () => {
              uiMem.kabTargetSeat = rv.seatIndex;
              rerender();
            })
          );
        });
        actionBar.appendChild(
          mkBtn(
            `🛡️ ¡REBOTAR Meteorito a ${chosen.name}!`,
            'act-btn act-roll-2',
            () => send({ type: 'kab_react', params: { deflect: true, targetSeat: chosen.seatIndex } }),
            'background:linear-gradient(135deg,#eab308,#f59e0b);color:#111827;'
          )
        );
      } else {
        actionBar.appendChild(
          mkBtn('🛡️ ¡Desviar al espacio!', 'act-btn act-roll-2', () => send({ type: 'kab_react', params: { deflect: true } }))
        );
      }
    }
  } else if (mustDiscardExcess) {
    actionBar.classList.add('hidden');
  } else if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    if (selectedActCard) {
      const rivalsWithDinos = (g.players || []).filter((r) => r.id !== me?.id && (r.platform || []).length > 0);
      rivalsWithDinos.forEach((rv) => {
        (rv.platform || []).forEach((d) => {
          actionBar.appendChild(
            mkBtn(
              `${selectedActCard.emoji} ${rv.name.slice(0, 8)}: ${d.emoji}${d.name.slice(0, 8)}${d.injured ? '🩹' : ''}`,
              'act-btn act-roll-1',
              () => {
                send({
                  type: 'kab_action',
                  cardUid: selectedActCard.uid,
                  params: { targetSeat: rv.seatIndex, targetDinoUid: d.uid }
                });
                uiMem.kabPendingActionUid = null;
              }
            )
          );
        });
      });
      actionBar.appendChild(
        mkBtn('✕ Cancelar', 'act-btn act-pass', () => {
          uiMem.kabPendingActionUid = null;
          rerender();
        })
      );
    } else {
      const handFull = myHand.length >= maxTurnHand;
      const drawBtn = mkBtn(
        handFull ? `🚫 Mano máx. (${maxTurnHand}/${maxTurnHand})` : '📥 Robar Carta (1 acc.)',
        `act-btn ${handFull ? 'act-pass' : 'act-roll-2'}`,
        () => !handFull && send({ type: 'kab_draw' })
      );
      drawBtn.disabled = handFull;
      actionBar.appendChild(drawBtn);
      actionBar.appendChild(
        mkBtn(
          myHand.length > maxEndHand ? '⏭️ Terminar (descartar a 3)' : '⏭️ Terminar Turno',
          'act-btn act-pass',
          () => send({ type: 'kab_end_turn' })
        )
      );
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([{ id: 'main', label: `🛸 Kaboom Universe · Mano (${myHand.length}/${maxEndHand}) y Plataformas` }]);

  // Clean inline switcher between Your Hand and All Teleport Platforms
  const switcher = document.createElement('div');
  switcher.style.cssText = 'display:flex;flex-direction:column;gap:6px;min-width:132px;justify-content:center;';
  switcher.appendChild(
    mkBtn(`🃏 Mano (${myHand.length}/${maxEndHand})`, `var-btn ${uiMem.kabTab === 'hand' ? 'active' : ''}`, () => {
      uiMem.kabTab = 'hand';
      rerender();
    })
  );
  switcher.appendChild(
    mkBtn('🦖 Plataformas', `var-btn ${uiMem.kabTab === 'platforms' ? 'active' : ''}`, () => {
      uiMem.kabTab = 'platforms';
      rerender();
    })
  );
  extraDockContent.appendChild(switcher);

  if (uiMem.kabTab === 'platforms') {
    (g.players || []).forEach((p) => {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.cssText = `width:215px;border:2px solid ${p.color};padding:0;`;
      const dinosHtml = (p.platform || []).length
        ? p.platform
            .map((d) => {
              const dArt = getGameArtUrl('kaboom', d.id);
              return `<div style="display:flex;align-items:center;gap:6px;padding:3px 5px;border-radius:6px;background:rgba(15,23,42,0.85);border:1px solid ${d.injured ? '#ef4444' : d.color};">
                ${dArt ? `<img src="${dArt}" alt="${d.name}" style="width:32px;height:22px;object-fit:cover;border-radius:4px;" />` : `<span>${d.emoji}</span>`}
                <span style="font-size:11px;font-weight:700;color:#f8fafc;flex:1;">${d.name}</span>
                <span style="font-size:10px;font-weight:800;color:${d.injured ? '#f87171' : '#4ade80'};">${d.injured ? '🩹' : '✅'}</span>
              </div>`;
            })
            .join('')
        : '<div style="font-size:11px;color:#94a3b8;padding:6px 0;text-align:center;">Plataforma vacía (0/5)</div>';

      box.innerHTML = `<div class="mk-card-head" style="background:${p.color};color:#0f172a;font-weight:800;">
          <span>${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span>
          <span>🪙${p.kredits} (+${p.roundEstimate || 0})</span>
        </div>
        <div class="mk-card-body" style="display:flex;flex-direction:column;gap:4px;">
          ${dinosHtml}
        </div>`;
      extraDockContent.appendChild(box);
    });
    return true;
  }

  // Tab: Your Hand (full illustrated cards!)
  const myDinos = me?.platform || [];
  const rivalsWithDinos = (g.players || []).filter((r) => r.id !== me?.id && (r.platform || []).length > 0);
  myHand.forEach((c) => {
    const artUrl = getGameArtUrl('kaboom', c.id);
    const card = document.createElement('div');
    card.className = 'mk-card';
    const isSel = uiMem.kabPendingActionUid === c.uid;
    card.style.cssText = `width:176px;border:2px solid ${mustDiscardExcess ? '#ef4444' : isSel ? '#facc15' : c.color};`;

    const kindBadge = c.kind === 'dino' ? 'DINO' : c.kind === 'reaction' ? 'REACCIÓN' : 'ACCIÓN';
    card.innerHTML = `<div class="mk-card-head" style="background:${c.bg};border-bottom:1px solid ${c.color};">
        <span>${c.emoji} ${kindBadge}</span>
        <span style="color:${c.color};font-size:10px;">${c.kind === 'dino' ? `${myDinos.length}/5` : ''}</span>
      </div>
      ${moreCardArtHtml(artUrl, c.name, c.color, true)}
      <div class="mk-card-body">
        <div class="mk-card-title">${c.name}</div>
        <div class="mk-card-desc">${c.desc}</div>
        <div class="ku-btn-slot" style="margin-top:6px;"></div>
      </div>`;

    attachMoreArtZoom(card, openCardPreview, {
      badge: `KABOOM UNIVERSE · ${kindBadge}`,
      pill: c.emoji,
      title: c.name,
      desc: c.desc,
      footerLeft: c.kind === 'dino' ? '🛸 Rescata en plataforma (máx. 5)' : c.kind === 'reaction' ? '🛡️ Solo contra Meteoritos (no frena Láser)' : '⚡ Carta de Acción',
      artUrl,
      accent: c.color,
      bg: c.bg,
      emoji: c.emoji
    });

    const slot = card.querySelector('.ku-btn-slot');
    if (mustDiscardExcess) {
      slot.appendChild(
        mkBtn(
          '🗑️ Descartar esta carta',
          'var-btn active',
          () => send({ type: 'kab_discard_excess', cardUid: c.uid }),
          'width:100%;padding:6px;font-size:11px;background:#dc2626;border-color:#fca5a5;color:#fff;'
        )
      );
    } else if (mine && g.phase === 'playing' && g.actionsLeft > 0) {
      if (c.kind === 'dino') {
        const canRescue = !g.rescuedThisTurn && myDinos.length < 5;
        const btn = mkBtn(
          canRescue ? '🛸 Rescatar (1 acc.)' : g.rescuedThisTurn ? '⏳ 1 dino/turno' : '🚫 Llena (5/5)',
          `var-btn ${canRescue ? 'active' : ''}`,
          () => canRescue && send({ type: 'kab_rescue', cardUid: c.uid }),
          'width:100%;padding:5px;font-size:11px;'
        );
        btn.disabled = !canRescue;
        slot.appendChild(btn);
      } else if (c.kind === 'action') {
        const hasInjured = myDinos.some((d) => d.injured);
        const canPlay =
          c.id === 'act_medkit'
            ? hasInjured
            : c.id === 'act_abduct'
              ? myDinos.length < 5 && rivalsWithDinos.length > 0
              : rivalsWithDinos.length > 0;
        const btn = mkBtn(
          c.needsTargetDino ? (isSel ? '🎯 Elige arriba...' : `${c.emoji} Elegir Objetivo`) : `${c.emoji} Usar (1 acc.)`,
          `var-btn ${canPlay ? 'active' : ''}`,
          () => {
            if (!canPlay) return;
            if (c.needsTargetDino) {
              uiMem.kabPendingActionUid = isSel ? null : c.uid;
              rerender();
            } else {
              send({ type: 'kab_action', cardUid: c.uid });
            }
          },
          'width:100%;padding:5px;font-size:11px;'
        );
        btn.disabled = !canPlay;
        slot.appendChild(btn);
      } else if (c.kind === 'reaction') {
        slot.innerHTML = '<div style="font-size:10px;color:#fde047;text-align:center;font-weight:700;">🛡️ Solo ante Meteoritos</div>';
      }
    }
    extraDockContent.appendChild(card);
  });
  return true;
}

// =========================================================================
// 9. EL IMPOSTOR
// =========================================================================
function renderImpostor(g, me, mine, els, send, setTabs) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];
  const votedAlready = me && (g.votedSeats || []).includes(me.seatIndex);

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#fde047">⭐ ${p.score} pts</span><span>${(g.votedSeats || []).includes(p.seatIndex) ? '🗳️' : ''}</span>`
  );

  if (g.phase === 'finished') turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  else if (g.phase === 'clues') turnBanner.innerHTML = mine ? `<strong>💬 ¡Tu turno!</strong> · Escribe 1 pista breve sin delatar la palabra` : `<span>⏳ <strong>${active?.name}</strong> está pensando una pista...</span>`;
  else if (g.phase === 'vote') turnBanner.innerHTML = votedAlready ? `<span>⏳ Esperando los demás votos...</span>` : `<strong>🗳️ ¡VOTA AL IMPOSTOR!</strong> · Toca al jugador más sospechoso`;
  else if (g.phase === 'impostor_guess') turnBanner.innerHTML = mine ? `<strong>🚨 ¡TE ATRAPARON!</strong> · Adivina la palabra secreta para robar la victoria` : `<span>⏳ El Impostor tiene 1 última oportunidad de adivinar la palabra...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#f43f5e;gap:10px;flex-wrap:wrap;">
    <span>📂 Categoría: <b>${g.category}</b></span>
    <span>| ${g.yourRole === 'impostor' ? '<b style="color:#f43f5e">🤫 ERES EL IMPOSTOR (¡disimula!)</b>' : `🔑 Palabra secreta: <b style="color:#4ade80">${g.secretWord}</b>`}</span>
  </div>`;

  if (g.phase === 'clues' && mine) {
    actionBar.classList.remove('hidden');
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = 32;
    inp.placeholder = 'Escribe tu pista (1 palabra)...';
    inp.value = uiMem.impClue;
    inp.style.cssText = 'padding:8px 12px;border-radius:10px;border:1px solid #f43f5e;background:#0f172a;color:#fff;width:210px;';
    inp.addEventListener('input', () => { uiMem.impClue = inp.value; });
    actionBar.appendChild(inp);
    actionBar.appendChild(mkBtn('💬 Enviar Pista', 'act-btn act-roll-2', () => {
      if (!uiMem.impClue.trim()) return;
      send({ type: 'imp_clue', text: uiMem.impClue.trim() });
      uiMem.impClue = '';
    }));
  } else if (g.phase === 'impostor_guess' && mine) {
    actionBar.classList.remove('hidden');
    (g.guessChoices || []).forEach((w) => actionBar.appendChild(mkBtn(`🎯 ${w}`, 'act-btn act-roll-1', () => send({ type: 'imp_guess', word: w }))));
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([{ id: 'main', label: g.phase === 'vote' ? '🗳️ Votar Sospechoso' : `💬 Pistas dadas (${g.clues?.length || 0}/${g.players.length})` }]);
  if (g.phase === 'vote' && !votedAlready) {
    g.players.forEach((p) => {
      if (p.id === me?.id) return;
      const clueObj = (g.clues || []).find((c) => c.seatIndex === p.seatIndex);
      const btn = mkBtn('', 'mk-card clickable', () => send({ type: 'imp_vote', suspectSeat: p.seatIndex }), `width:165px;border:2px solid ${p.color};text-align:center;padding:10px;`);
      btn.innerHTML = `<div style="font-weight:800;font-size:14px;color:#f8fafc;">🎭 ${p.name}</div><div style="font-size:12px;color:#fde047;margin:6px 0;">"${clueObj?.text || '...'}"</div><div style="font-size:11px;color:#f43f5e;font-weight:700;">🗳️ VOTAR IMPOSTOR</div>`;
      extraDockContent.appendChild(btn);
    });
  } else {
    (g.clues || []).forEach((c) => {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.cssText = `width:155px;border-color:${c.color};padding:8px;text-align:center;`;
      box.innerHTML = `<div style="font-size:11px;color:#94a3b8;">${c.name}</div><div style="font-size:15px;font-weight:800;color:#fde047;margin-top:4px;">"${c.text}"</div>`;
      extraDockContent.appendChild(box);
    });
  }
  return true;
}

// =========================================================================
// 10. 7 WONDERS
// =========================================================================
function renderSevenWonders(g, me, els, send, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const picked = me && (g.pickedSeats || []).includes(me.seatIndex);

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#fde047">⭐ ${p.score}</span><span>🪙${p.coins} ⚔️${p.shields} 🏛️${p.wonderStage}/3</span>`
  );

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : picked
        ? `<span>⏳ Esperando a las demás civilizaciones (Era ${g.age} · Turno ${g.ageTurn}/6)...</span>`
        : `<strong>🏛️ Era ${g.age} (Turno ${g.ageTurn}/6)</strong> · Elige 1 carta: Construir, Maravilla o +3🪙`;

  const myRes = Object.entries(me?.resources || {}).map(([r, q]) => `${SW_RES_ICONS[r] || r}×${q}`).join(' ');
  const mySci = Object.entries(me?.science || {}).filter(([, q]) => q > 0).map(([s, q]) => `${SW_SCI_ICONS[s]}×${q}`).join(' ');
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#d97706;gap:10px;flex-wrap:wrap;">
    <span>${me?.wonder?.icon || '🏛️'} <b>${me?.wonder?.name || ''}</b> (Fase ${me?.wonderStage || 0}/3)</span>
    <span>| Recursos: ${myRes || '—'}</span>
    ${mySci ? `<span>| Ciencia: ${mySci}</span>` : ''}
    <span>| 🪙 ${me?.coins ?? 3}</span>
  </div>`;
  actionBar.classList.add('hidden');

  setTabs([{ id: 'main', label: `🃏 Mano de Draft (${me?.hand?.length || 0})` }]);
  const canWonder = !picked && g.phase === 'draft' && (me?.wonderStage || 0) < 3 && (g.nextWonderCost ?? Infinity) <= (me?.coins || 0);

  (me?.hand || []).forEach((c) => {
    const canBuild = !picked && g.phase === 'draft' && !c.alreadyBuilt && (c.tradeCoins ?? Infinity) <= (me?.coins || 0);
    const costStr = Object.entries(c.cost || {}).map(([r, q]) => `${SW_RES_ICONS[r] || '🪙'}${q}`).join(' ') || 'Gratis';
    const ef = c.effect || {};
    const efStr = [
      ef.vp ? `+${ef.vp}⭐` : '',
      ef.shields ? `+${ef.shields}⚔️` : '',
      ef.coins ? `+${ef.coins}🪙` : '',
      ef.sci ? `${SW_SCI_ICONS[ef.sci]}` : '',
      ef.res ? Object.entries(ef.res).map(([r, q]) => `+${q}${SW_RES_ICONS[r]}`).join('') : ''
    ].filter(Boolean).join(' ');

    const artUrl = getGameArtUrl('sevenwonders', c.id);
    const card = document.createElement('div');
    card.className = 'mk-card';
    card.style.cssText = `width:${artUrl ? '176px' : '154px'};border:2px solid ${c.color};`;
    card.innerHTML = `<div class="mk-card-head" style="background:${c.color};"><span>${c.name}</span><span>Era ${c.age || g.age}</span></div>
      ${moreCardArtHtml(artUrl, c.name, c.color, true)}
      <div class="mk-card-body">
        <div style="font-size:11px;color:#cbd5e1;">Coste: ${costStr}${c.tradeCoins > 0 && c.tradeCoins < 99 ? ` (${c.tradeCoins}🪙)` : ''}</div>
        <div style="font-size:13px;font-weight:800;color:#fde047;">${efStr || 'Bonus'}</div>
      </div>`;
    attachMoreArtZoom(card, openCardPreview, {
      badge: `7 WONDERS · ERA ${c.age || g.age}`,
      pill: efStr || '🏛️',
      title: c.name,
      desc: `Coste: ${costStr}. Efecto: ${efStr || 'Bonus de civilización'}.`,
      footerLeft: me?.wonder?.name || 'Civilización',
      artUrl,
      accent: c.color,
      bg: '#1c1917',
      emoji: '🏛️'
    });
    if (!picked && g.phase === 'draft') {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;';
      if (canBuild) row.appendChild(mkBtn('🏗️', 'var-btn active', () => send({ type: 'sw_pick', cardUid: c.uid, action: 'build' }), 'padding:4px 7px;font-size:11px;flex:1;'));
      if (canWonder) row.appendChild(mkBtn('🏛️', 'var-btn active', () => send({ type: 'sw_pick', cardUid: c.uid, action: 'wonder' }), 'padding:4px 7px;font-size:11px;flex:1;'));
      row.appendChild(mkBtn('+3🪙', 'var-btn', () => send({ type: 'sw_pick', cardUid: c.uid, action: 'sell' }), 'padding:4px 6px;font-size:10.5px;'));
      card.querySelector('.mk-card-body').appendChild(row);
    }
    extraDockContent.appendChild(card);
  });
  return true;
}

// =========================================================================
// 11. CIUDADELAS (CITADELS)
// =========================================================================
function renderCitadels(g, me, mine, els, send, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  chipBar(playersBar, g, me, (p) =>
    `<span style="color:#fde047">🪙${p.gold} ⭐${p.score}</span><span>🏰${p.city.length}/${g.targetDistricts} ${p.role ? p.role.icon : '❓'}</span>`
  );

  if (g.phase === 'finished') turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  else if (g.phase === 'draft_role') turnBanner.innerHTML = mine ? `<strong>👑 ¡Elige tu Personaje Secreto!</strong>` : `<span>⏳ <strong>${active?.name}</strong> está eligiendo personaje...</span>`;
  else turnBanner.innerHTML = mine ? `<strong>${me?.role?.icon || '🏰'} ¡Tu turno como ${me?.role?.name}!</strong> · ${!g.hasTakenIncome ? 'Cobra 2🪙 o roba carta' : `Construye (${g.buildsLeft} rest.) o acaba turno`}` : `<span>⏳ Turno de <strong>${active?.name}</strong> (${active?.role?.name || ''})...</span>`;

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#8b5cf6;gap:10px;flex-wrap:wrap;">
    <span>Tu personaje: <b>${me?.role ? `${me.role.icon} #${me.role.rank} ${me.role.name}` : 'Sin elegir'}</b></span>
    <span>| 🪙 ${me?.gold ?? 2} · 🏰 ${me?.city?.length || 0}/${g.targetDistricts} distritos</span>
  </div>`;

  if (mine && g.phase === 'turn') {
    actionBar.classList.remove('hidden');
    if (!g.hasTakenIncome) {
      actionBar.appendChild(mkBtn('🪙 Cobrar +2 Oro', 'act-btn act-roll-2', () => send({ type: 'cit_income', choice: 'gold' })));
      actionBar.appendChild(mkBtn('🃏 Robar Distrito', 'act-btn act-roll-1', () => send({ type: 'cit_income', choice: 'cards' })));
    } else {
      const rk = me?.role?.rank;
      if (!g.hasUsedPower && (rk === 1 || rk === 2)) {
        const minR = rk === 1 ? 2 : 3;
        CITADELS_ROLES.filter((r) => r.rank >= minR).forEach((r) => {
          actionBar.appendChild(mkBtn(`${rk === 1 ? '🗡️' : '🧤'} ${r.name}`, 'var-btn', () => send({ type: 'cit_power', params: { targetRank: r.rank } }), 'padding:4px 7px;font-size:11px;'));
        });
      } else if (!g.hasUsedPower && rk === 3) {
        const rival = g.players.find((p) => p.id !== me.id && p.handCount > 0);
        if (rival) actionBar.appendChild(mkBtn(`🧙 Cambiar mano con ${rival.name}`, 'act-btn act-roll-1', () => send({ type: 'cit_power', params: { targetSeat: rival.seatIndex } })));
        actionBar.appendChild(mkBtn('🧙 Renovar mano', 'act-btn act-pass', () => send({ type: 'cit_power', params: {} })));
      } else if (!g.hasUsedPower && rk === 8) {
        const rival = g.players.find((p) => p.id !== me.id && p.city.length > 0 && p.city.length < g.targetDistricts);
        if (rival) actionBar.appendChild(mkBtn(`⚔️ Destruir distrito de ${rival.name}`, 'act-btn act-roll-1', () => send({ type: 'cit_power', params: { targetSeat: rival.seatIndex, districtUid: rival.city[0].uid } })));
      }
      actionBar.appendChild(mkBtn('⏭️ Terminar Turno', 'act-btn act-roll-2', () => send({ type: 'cit_end' })));
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: g.phase === 'draft_role' && mine ? '👑 Personajes Disponibles' : `🃏 Tu Mano (${me?.hand?.length || 0})` },
    { id: 'city', label: `🏰 Tu Ciudad (${me?.city?.length || 0}/${g.targetDistricts})` }
  ]);

  if (g.phase === 'draft_role' && mine) {
    (g.availableRoles || []).forEach((r) => {
      const artUrl = getGameArtUrl('citadels', `role_${r.rank}`);
      const btn = mkBtn('', 'mk-card can-buy', () => send({ type: 'cit_pick_role', rank: r.rank }), `width:${artUrl ? '174px' : '155px'};border:2px solid ${r.color};text-align:left;`);
      btn.innerHTML = `<div class="mk-card-head" style="background:#1e1b4b;border-bottom:2px solid ${r.color};"><span>${r.icon} #${r.rank}</span><span>${r.name}</span></div>
        ${moreCardArtHtml(artUrl, r.name, r.color, true)}
        <div class="mk-card-body"><div class="mk-card-desc">${r.desc}</div></div>`;
      attachMoreArtZoom(btn, openCardPreview, {
        badge: `CIUDADELAS · PERSONAJE #${r.rank}`,
        pill: r.icon,
        title: r.name,
        desc: r.desc,
        footerLeft: `Orden de turno #${r.rank}`,
        artUrl,
        accent: r.color,
        bg: '#1e1b4b',
        emoji: r.icon
      });
      extraDockContent.appendChild(btn);
    });
    return true;
  }

  const showingCity = els.extraDockTabs.querySelector('.active')?.textContent?.includes('Ciudad');
  const cards = showingCity ? me?.city || [] : me?.hand || [];
  cards.forEach((d) => {
    const colDef = CITADELS_DISTRICT_COLORS[d.color] || { hex: '#94a3b8', icon: '🏰' };
    const canBuild = !showingCity && mine && g.phase === 'turn' && g.hasTakenIncome && g.buildsLeft > 0 && (me?.gold || 0) >= d.cost && !(me?.city || []).some((x) => x.id === d.id);
    const artUrl = getGameArtUrl('citadels', `d_${d.id}`);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mk-card ${canBuild ? 'can-buy' : 'disabled'}`;
    card.style.cssText = `width:${artUrl ? '166px' : '142px'};border:2px solid ${colDef.hex};text-align:left;`;
    card.innerHTML = `<div class="mk-card-head" style="background:#1e1b4b;border-bottom:2px solid ${colDef.hex};"><span>${colDef.icon} ${d.name}</span><span style="color:#fde047">${d.cost}🪙</span></div>
      ${moreCardArtHtml(artUrl, d.name, colDef.hex, true)}
      <div class="mk-card-body"><div class="mk-card-foot"><span>Valor: ${d.vp} ⭐</span>${canBuild ? '<span style="color:#4ade80;font-weight:800;">🏗️ Construir</span>' : ''}</div></div>`;
    attachMoreArtZoom(card, openCardPreview, {
      badge: 'CIUDADELAS · DISTRITO',
      pill: `${d.cost}🪙`,
      title: `${colDef.icon} ${d.name}`,
      desc: `Coste: ${d.cost} monedas de oro · Puntos de prestigio: ${d.vp} ⭐.`,
      footerLeft: showingCity ? 'Construido en tu ciudad' : 'En tu mano',
      artUrl,
      accent: colDef.hex,
      bg: '#1e1b4b',
      emoji: colDef.icon
    });
    if (canBuild) card.addEventListener('click', () => send({ type: 'cit_build', cardUid: d.uid }));
    extraDockContent.appendChild(card);
  });
  return true;
}
