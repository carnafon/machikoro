/**
 * Unified Modular HUD & Interactive Dock Controller for the 9 New Tabletop Games:
 * Virus!, Munchkin (+8 Expansions), Bang! (Cards & Dice), Sushi Go!,
 * Forbidden Island (Co-op), Hitster (Web Audio), Awkward Guests, Splendor & Codenames.
 */

import { VIRUS_COLORS, VIRUS_TREATMENTS } from '@shared/virusCards.js';
import {
  getGameArtUrl,
  getGuestsArtKey,
  getVirusCardArtKey,
  getSplendorCardArtKey,
  getIslandCardArtKey
} from '@shared/gameArtRegistry.js';
import {
  MUNCHKIN_EXPANSIONS,
  canEquipMunchkinCard,
  getMunchkinCardSlotLabel,
  getMunchkinEquipLimits
} from '@shared/munchkinCards.js';
import { BANG_DICE_INFO } from '@shared/bangCards.js';
import { ISLAND_TREASURES } from '@shared/islandCards.js';
import { GUESTS_SUSPECTS, GUESTS_WEAPONS, GUESTS_MOTIVES, GUESTS_ROOMS } from '@shared/guestsCards.js';
import { SPLENDOR_GEMS, SPLENDOR_COLOR_IDS } from '@shared/splendorCards.js';
import { HITSTER_PACKS, HITSTER_SONGS } from '@shared/hitsterSongs.js';
import { hitsterAudio } from './audio/HitsterAudio.js';
import { renderMoreGamesHUD } from './moreGamesUI.js';

// Local ephemeral UI state for multi-step picks (e.g. target selection, gem selection, accusation)
export const extraUIState = {
  dockCollapsed: false,
  tab: 'main',
  virusTargetSeat: null,
  virusPendingCardUid: null, // Selected card awaiting organ/player choice
  virusTransplantA: null, // { seat, organUid } for step 1 of Transplant
  virusDiscardMode: false,
  virusSelectedDiscards: [],
  bangTargetSeat: null,
  bangSlabDouble: false,
  sushiSecondUid: null,
  islandMode: 'move', // 'move' | 'shore'
  hitsterShowAnswerHint: false,
  guestsKiller: GUESTS_SUSPECTS[0].id,
  guestsWeapon: GUESTS_WEAPONS[0].id,
  guestsMotive: GUESTS_MOTIVES[0].id,
  splendorSelectedGems: [],
  codenamesClueWord: '',
  codenamesClueCount: 2,
  codenamesArmedIdx: null,
  codenamesArmedAt: 0,
  guestsConfirmArmedAt: 0
};

export function resetExtraUI() {
  extraUIState.tab = 'main';
  extraUIState.virusTargetSeat = null;
  extraUIState.virusPendingCardUid = null;
  extraUIState.virusTransplantA = null;
  extraUIState.virusDiscardMode = false;
  extraUIState.virusSelectedDiscards = [];
  extraUIState.bangTargetSeat = null;
  extraUIState.bangSlabDouble = false;
  extraUIState.sushiSecondUid = null;
  extraUIState.islandMode = 'move';
  extraUIState.splendorSelectedGems = [];
  extraUIState.codenamesArmedIdx = null;
  extraUIState.codenamesArmedAt = 0;
  extraUIState.guestsConfirmArmedAt = 0;
  hitsterAudio.stop();
}

function cardArtHtml(artUrl, alt, accent = '#38bdf8', compact = false) {
  if (!artUrl) return '';
  return `<div class="pets-card-art-wrap${compact ? ' is-compact' : ''}" style="border-bottom-color:${accent};">
    <img class="pets-card-art-img" src="${artUrl}" alt="${alt}" loading="lazy" />
    <span class="pets-zoom-btn" data-art-zoom="1" title="Ver ilustración en grande">🔍</span>
  </div>`;
}

function attachArtZoom(containerEl, openCardPreview, previewPayload) {
  if (!containerEl || !openCardPreview || !previewPayload?.artUrl) return;
  const z = containerEl.querySelector('[data-art-zoom]');
  if (!z) return;
  z.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    openCardPreview(previewPayload);
  });
}

export function renderExtraGameHUD(ctx) {
  const { game: g, me, isMyTurn, els, send, showToast, rerender, openCardPreview } = ctx;
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockTabs, extraDockContent } = els;

  actionBar.innerHTML = '';
  actionBar.classList.toggle('dock-collapsed', extraUIState.dockCollapsed);

  const setTabs = (tabs) => {
    if (!tabs.some((t) => t.id === extraUIState.tab)) extraUIState.tab = tabs[0].id;
    extraDockTabs.innerHTML = '';
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dock-tab ${extraUIState.tab === t.id ? 'active' : ''}`;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        extraUIState.tab = t.id;
        extraUIState.dockCollapsed = false;
        rerender();
      });
      extraDockTabs.appendChild(b);
    }
  };

  extraDockContent.classList.toggle('hidden', extraUIState.dockCollapsed);
  extraDockContent.innerHTML = '';

  switch (g.gameType) {
    case 'virus':
      return renderVirus(g, me, isMyTurn, els, send, showToast, setTabs, rerender, openCardPreview);
    case 'munchkin':
      return renderMunchkin(g, me, isMyTurn, els, send, showToast, setTabs, openCardPreview);
    case 'bang':
      return renderBang(g, me, isMyTurn, els, send, showToast, setTabs, rerender, openCardPreview);
    case 'sushigo':
      return renderSushiGo(g, me, els, send, showToast, setTabs, openCardPreview);
    case 'forbiddenisland':
      return renderForbiddenIsland(g, me, isMyTurn, els, send, showToast, setTabs, rerender, openCardPreview);
    case 'hitster':
      return renderHitster(g, me, isMyTurn, els, send, showToast, setTabs, rerender);
    case 'awkwardguests':
      return renderAwkwardGuests(g, me, isMyTurn, els, send, showToast, setTabs, rerender, openCardPreview);
    case 'splendor':
      return renderSplendor(g, me, isMyTurn, els, send, showToast, setTabs, rerender, openCardPreview);
    case 'codenames':
      return renderCodenames(g, me, els, send, showToast, setTabs, openCardPreview);
    default:
      return renderMoreGamesHUD({ ...ctx, activeTab: extraUIState.tab }, setTabs);
  }
}

// =========================================================================
// 1. VIRUS! (Official 68-card rules + interactive organ/treatment/discard picker)
// =========================================================================
function virusColorMatches(cardColor, organColor) {
  return cardColor === 'wild' || organColor === 'wild' || cardColor === organColor;
}

function virusHasOrganColor(player, color) {
  return (player?.body || []).some((o) => o.color === color);
}

function virusCanTransplantPair(playerA, orgA, playerB, orgB) {
  if (!playerA || !playerB || playerA.seatIndex === playerB.seatIndex) return false;
  if (!orgA || !orgB || orgA.immune || orgB.immune) return false;
  const otherA = (playerA.body || []).filter((o) => o.uid !== orgA.uid).map((o) => o.color);
  const otherB = (playerB.body || []).filter((o) => o.uid !== orgB.uid).map((o) => o.color);
  return !otherA.includes(orgB.color) && !otherB.includes(orgA.color);
}

function getVirusValidTargetsForCard(g, me, card) {
  if (!card || !me) return { mode: 'none', targets: [] };
  const rivals = g.players.filter((p) => p.seatIndex !== me.seatIndex);

  if (card.kind === 'organ') {
    const ok = !virusHasOrganColor(me, card.color);
    return { mode: 'instant', ok, reason: ok ? '' : 'Ya tienes un órgano de ese color' };
  }

  if (card.kind === 'medicine') {
    const ownOrgans = (me.body || [])
      .filter((o) => !o.immune && virusColorMatches(card.color, o.color))
      .map((o) => ({ player: me, organ: o }));
    return {
      mode: 'organ',
      targets: ownOrgans,
      ok: ownOrgans.length > 0,
      reason: ownOrgans.length > 0 ? '' : 'Sin órgano tuyo compatible sin inmunizar'
    };
  }

  if (card.kind === 'virus') {
    const list = [];
    for (const r of rivals) {
      for (const o of r.body || []) {
        if (!o.immune && virusColorMatches(card.color, o.color)) {
          list.push({ player: r, organ: o });
        }
      }
    }
    return {
      mode: 'organ',
      targets: list,
      ok: list.length > 0,
      reason: list.length > 0 ? '' : 'Ningún rival tiene un órgano vulnerable compatible'
    };
  }

  if (card.kind === 'treatment') {
    const tid = card.treatmentId;
    if (tid === 'latex_glove') {
      return { mode: 'instant', ok: true, reason: '' };
    }
    if (tid === 'contagion') {
      const myInfected = (me.body || []).filter((o) => (o.viruses || []).length > 0);
      let canMove = false;
      for (const myOrg of myInfected) {
        const vColor = myOrg.viruses[0]?.color || 'wild';
        if (
          rivals.some((r) =>
            (r.body || []).some(
              (o) => !o.immune && (o.viruses || []).length === 0 && (o.medicines || []).length === 0 && virusColorMatches(vColor, o.color)
            )
          )
        ) {
          canMove = true;
          break;
        }
      }
      return {
        mode: 'instant',
        ok: canMove,
        reason: myInfected.length === 0 ? 'No tienes órganos infectados' : 'Ningún rival tiene órganos libres compatibles'
      };
    }
    if (tid === 'medical_error') {
      return { mode: 'rival', targets: rivals, ok: rivals.length > 0, reason: '' };
    }
    if (tid === 'organ_thief') {
      const list = [];
      for (const r of rivals) {
        for (const o of r.body || []) {
          if (!o.immune && !virusHasOrganColor(me, o.color)) {
            list.push({ player: r, organ: o });
          }
        }
      }
      return {
        mode: 'organ',
        targets: list,
        ok: list.length > 0,
        reason: list.length > 0 ? '' : 'No hay órganos rivales robables sin repetir color'
      };
    }
    if (tid === 'transplant') {
      // Official rule: any two players can swap a non-immune organ without duplicating colors!
      const validFirst = [];
      for (const pA of g.players) {
        for (const oA of pA.body || []) {
          if (oA.immune) continue;
          const hasPartner = g.players.some(
            (pB) =>
              pB.seatIndex !== pA.seatIndex &&
              (pB.body || []).some((oB) => virusCanTransplantPair(pA, oA, pB, oB))
          );
          if (hasPartner) validFirst.push({ player: pA, organ: oA });
        }
      }
      // Sort own organs first for convenience
      validFirst.sort((x, y) => (x.player.seatIndex === me.seatIndex ? -1 : y.player.seatIndex === me.seatIndex ? 1 : 0));
      return {
        mode: 'transplant',
        targets: validFirst,
        ok: validFirst.length > 0,
        reason: validFirst.length > 0 ? '' : 'No existe ningún trasplante legal disponible'
      };
    }
  }
  return { mode: 'instant', ok: true, reason: '' };
}

function renderVirus(g, me, mine, els, send, showToast, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];
  const myHand = g.myHand || [];

  // Reset ephemeral selection when turn ends or card is no longer in hand
  if (!mine || g.phase !== 'playing') {
    extraUIState.virusPendingCardUid = null;
    extraUIState.virusTransplantA = null;
    extraUIState.virusDiscardMode = false;
    extraUIState.virusSelectedDiscards = [];
  } else {
    if (extraUIState.virusPendingCardUid && !myHand.some((c) => c.uid === extraUIState.virusPendingCardUid)) {
      extraUIState.virusPendingCardUid = null;
      extraUIState.virusTransplantA = null;
    }
    extraUIState.virusSelectedDiscards = (extraUIState.virusSelectedDiscards || []).filter((uid) =>
      myHand.some((c) => c.uid === uid)
    );
  }

  const pendingCard = extraUIState.virusPendingCardUid
    ? myHand.find((c) => c.uid === extraUIState.virusPendingCardUid) || null
    : null;

  playersBar.innerHTML = g.players
    .map((p) => {
      const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
      const orgIcons = (p.body || [])
        .map((o) => {
          const st = o.immune ? '🛡️' : o.viruses?.length ? '🦠' : o.medicines?.length ? '💉' : '';
          return `${o.emoji}${st}`;
        })
        .join(' ');
      return `<div class="player-chip ${isTurn ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats"><span style="color:#4ade80">🏥 ${p.healthyCount}/4</span><span>${orgIcons || 'Vacío'}</span></div>
      </div>`;
    })
    .join('');

  const selDiscards = extraUIState.virusSelectedDiscards || [];
  const inDiscardFlow = mine && (extraUIState.virusDiscardMode || selDiscards.length > 0);

  if (g.phase === 'finished') {
    turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  } else if (inDiscardFlow) {
    turnBanner.innerHTML = `<strong>🗑️ Descartar (${selDiscards.length}/${myHand.length})</strong> · Marca 1, 2 o 3 cartas y roba el mismo número`;
  } else if (mine && pendingCard) {
    turnBanner.innerHTML = `<strong>${pendingCard.emoji} ${pendingCard.name}</strong> · Elige el objetivo exacto abajo`;
  } else if (mine) {
    turnBanner.innerHTML = `<strong>🦠 ¡Tu turno en Virus!</strong> · Juega 1 carta o marca 1, 2 o 3 para descartar y robar`;
  } else {
    turnBanner.innerHTML = `<span>⏳ Turno de <strong>${active?.name}</strong>...</span>`;
  }

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#10b981;gap:8px;">
    <span>🏥 Tu cuerpo: <b>${me?.healthyCount ?? 0}/4 sanos</b></span>
    <span style="color:#64748b">|</span>
    <span>🎴 Mazo: ${g.deckCount}</span>
  </div>`;

  // Floating Action Bar
  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    if (pendingCard) {
      const bCancel = document.createElement('button');
      bCancel.className = 'act-btn act-pass';
      bCancel.textContent = '✕ Cancelar selección';
      bCancel.addEventListener('click', () => {
        extraUIState.virusPendingCardUid = null;
        extraUIState.virusTransplantA = null;
        rerender();
      });
      actionBar.appendChild(bCancel);
    } else if (inDiscardFlow) {
      const selCount = selDiscards.length;
      const bConfirm = document.createElement('button');
      bConfirm.className = 'act-btn act-keep';
      bConfirm.disabled = selCount === 0;
      bConfirm.textContent =
        selCount === 0
          ? '🗑️ Toca 1, 2 o 3 cartas abajo'
          : `✅ Descartar ${selCount} ${selCount === 1 ? 'carta' : 'cartas'} y robar ${selCount}`;
      bConfirm.addEventListener('click', () => {
        if (extraUIState.virusSelectedDiscards.length === 0) return;
        send({ type: 'virus_discard', uids: [...extraUIState.virusSelectedDiscards] });
        extraUIState.virusDiscardMode = false;
        extraUIState.virusSelectedDiscards = [];
      });
      actionBar.appendChild(bConfirm);

      if (myHand.length > 0) {
        const allSelected = selCount === myHand.length;
        const bToggleAll = document.createElement('button');
        bToggleAll.className = 'act-btn act-pass';
        bToggleAll.textContent = allSelected ? '☐ Desmarcar todas' : `☑️ Marcar las ${myHand.length}`;
        bToggleAll.addEventListener('click', () => {
          extraUIState.virusDiscardMode = true;
          extraUIState.virusSelectedDiscards = allSelected ? [] : myHand.map((c) => c.uid);
          extraUIState.tab = 'main';
          extraUIState.dockCollapsed = false;
          rerender();
        });
        actionBar.appendChild(bToggleAll);
      }

      const bCancel = document.createElement('button');
      bCancel.className = 'act-btn act-pass';
      bCancel.textContent = '✕ Cancelar';
      bCancel.addEventListener('click', () => {
        extraUIState.virusDiscardMode = false;
        extraUIState.virusSelectedDiscards = [];
        rerender();
      });
      actionBar.appendChild(bCancel);
    } else {
      const bSelDrop = document.createElement('button');
      bSelDrop.className = 'act-btn act-roll-2';
      bSelDrop.textContent = '🗑️ Descartar 1, 2 o 3 cartas';
      bSelDrop.addEventListener('click', () => {
        extraUIState.virusDiscardMode = true;
        extraUIState.virusSelectedDiscards = [];
        extraUIState.tab = 'main';
        extraUIState.dockCollapsed = false;
        rerender();
      });
      actionBar.appendChild(bSelDrop);
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: pendingCard ? `🎯 Elegir objetivo (${pendingCard.name})` : `🃏 Tu Mano (${myHand.length})` },
    { id: 'bodies', label: '🏥 Cuerpos en Mesa' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    // Interactive Target / Organ Picker View when a targeted card is selected
    if (mine && pendingCard) {
      const info = getVirusValidTargetsForCard(g, me, pendingCard);

      if (info.mode === 'organ') {
        const heading = document.createElement('div');
        heading.style.cssText = 'width:100%;font-size:12px;font-weight:700;color:#fde047;padding:4px 6px;';
        heading.textContent =
          pendingCard.kind === 'medicine'
            ? `💊 Elige en qué órgano tuyo aplicar ${pendingCard.name}:`
            : pendingCard.kind === 'virus'
              ? `🦠 Elige qué órgano rival atacar con ${pendingCard.name}:`
              : `🕵️ Elige qué órgano rival robar con Ladrón de Órganos:`;
        extraDockContent.appendChild(heading);

        for (const t of info.targets) {
          const o = t.organ;
          const oCol = VIRUS_COLORS[o.color] || VIRUS_COLORS.wild;
          let actionLabel = '▶ Seleccionar';
          if (pendingCard.kind === 'medicine') {
            actionLabel = o.viruses?.length ? '💊 Curar virus' : o.medicines?.length ? '🛡️ ¡INMUNIZAR!' : '💉 Vacunar';
          } else if (pendingCard.kind === 'virus') {
            actionLabel = o.viruses?.length ? '💥 ¡EXTIRPAR!' : o.medicines?.length ? '🧪 Quitar vacuna' : '🦠 Infectar';
          } else if (pendingCard.treatmentId === 'organ_thief') {
            actionLabel = o.viruses?.length ? '🕵️ Robar (infectado)' : o.medicines?.length ? '🕵️ Robar (vacunado)' : '🕵️ Robar sano';
          }

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mk-card can-buy';
          btn.style.width = '184px';
          btn.style.borderColor = oCol.hex;
          const stTxt = o.viruses?.length ? '🦠 Infectado' : o.medicines?.length ? '💉 Vacunado' : '✅ Sano';
          btn.innerHTML = `
            <div class="mk-card-head" style="background:${oCol.bg};">
              <span>${o.emoji} ${o.name}</span>
              <span>${stTxt}</span>
            </div>
            <div class="mk-card-body">
              <div class="mk-card-title">${t.player.seatIndex === me.seatIndex ? 'Tu cuerpo' : t.player.name}</div>
              <div class="mk-card-foot" style="color:#4ade80;font-weight:700;">${actionLabel}</div>
            </div>
          `;
          btn.addEventListener('click', () => {
            send({
              type: 'virus_play',
              cardUid: pendingCard.uid,
              params: { targetSeat: t.player.seatIndex, organUid: o.uid }
            });
            extraUIState.virusPendingCardUid = null;
          });
          extraDockContent.appendChild(btn);
        }
        return;
      }

      if (info.mode === 'rival') {
        const heading = document.createElement('div');
        heading.style.cssText = 'width:100%;font-size:12px;font-weight:700;color:#f472b6;padding:4px 6px;';
        heading.textContent = '🩺 Error Médico — Elige con qué rival intercambiar TODO tu cuerpo (incluidos inmunizados):';
        extraDockContent.appendChild(heading);

        for (const r of info.targets) {
          const icons = (r.body || [])
            .map((o) => `${o.emoji}${o.immune ? '🛡️' : o.viruses?.length ? '🦠' : o.medicines?.length ? '💉' : ''}`)
            .join(' ');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mk-card can-buy';
          btn.style.width = '195px';
          btn.style.borderColor = r.color;
          btn.innerHTML = `
            <div class="mk-card-head" style="background:rgba(15,23,42,0.95);border-bottom:2px solid ${r.color};">
              <span>${r.name}</span>
              <span>${r.healthyCount}/4 ✅</span>
            </div>
            <div class="mk-card-body">
              <div style="font-size:16px;margin:4px 0;">${icons || 'Cuerpo vacío'}</div>
              <div class="mk-card-foot" style="color:#f472b6;font-weight:700;">🩺 Cambiar cuerpo entero</div>
            </div>
          `;
          btn.addEventListener('click', () => {
            send({ type: 'virus_play', cardUid: pendingCard.uid, params: { targetSeat: r.seatIndex } });
            extraUIState.virusPendingCardUid = null;
          });
          extraDockContent.appendChild(btn);
        }
        return;
      }

      if (info.mode === 'transplant') {
        const stepA = extraUIState.virusTransplantA;
        const playerA = stepA ? g.players[stepA.seat] : null;
        const orgA = playerA ? (playerA.body || []).find((o) => o.uid === stepA.organUid) : null;

        if (!playerA || !orgA) {
          extraUIState.virusTransplantA = null;
          const heading = document.createElement('div');
          heading.style.cssText = 'width:100%;font-size:12px;font-weight:700;color:#38bdf8;padding:4px 6px;';
          heading.textContent = '🔄 Trasplante (Paso 1/2) — Elige el PRIMER órgano a intercambiar (tuyo o de cualquier jugador):';
          extraDockContent.appendChild(heading);

          for (const t of info.targets) {
            const o = t.organ;
            const oCol = VIRUS_COLORS[o.color] || VIRUS_COLORS.wild;
            const stTxt = o.viruses?.length ? '🦠 Infectado' : o.medicines?.length ? '💉 Vacunado' : '✅ Sano';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mk-card can-buy';
            btn.style.width = '180px';
            btn.style.borderColor = oCol.hex;
            btn.innerHTML = `
              <div class="mk-card-head" style="background:${oCol.bg};">
                <span>${o.emoji} ${o.name}</span>
                <span>${stTxt}</span>
              </div>
              <div class="mk-card-body">
                <div class="mk-card-title">${t.player.seatIndex === me.seatIndex ? '👤 Tu cuerpo' : t.player.name}</div>
                <div class="mk-card-foot" style="color:#38bdf8;font-weight:700;">1️⃣ Elegir este órgano</div>
              </div>
            `;
            btn.addEventListener('click', () => {
              extraUIState.virusTransplantA = { seat: t.player.seatIndex, organUid: o.uid };
              rerender();
            });
            extraDockContent.appendChild(btn);
          }
          return;
        } else {
          const heading = document.createElement('div');
          heading.style.cssText = 'width:100%;font-size:12px;font-weight:700;color:#4ade80;padding:4px 6px;';
          heading.textContent = `🔄 Trasplante (Paso 2/2) — Cambiar ${orgA.emoji} ${orgA.name} (${playerA.name}) por:`;
          extraDockContent.appendChild(heading);

          for (const pB of g.players) {
            if (pB.seatIndex === playerA.seatIndex) continue;
            for (const oB of pB.body || []) {
              if (!virusCanTransplantPair(playerA, orgA, pB, oB)) continue;
              const oCol = VIRUS_COLORS[oB.color] || VIRUS_COLORS.wild;
              const stTxt = oB.viruses?.length ? '🦠 Infectado' : oB.medicines?.length ? '💉 Vacunado' : '✅ Sano';
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'mk-card can-buy';
              btn.style.width = '184px';
              btn.style.borderColor = oCol.hex;
              btn.innerHTML = `
                <div class="mk-card-head" style="background:${oCol.bg};">
                  <span>${oB.emoji} ${oB.name}</span>
                  <span>${stTxt}</span>
                </div>
                <div class="mk-card-body">
                  <div class="mk-card-title">${pB.seatIndex === me.seatIndex ? '👤 Tu cuerpo' : pB.name}</div>
                  <div class="mk-card-foot" style="color:#4ade80;font-weight:700;">🔄 ¡Confirmar trasplante!</div>
                </div>
              `;
              btn.addEventListener('click', () => {
                send({
                  type: 'virus_play',
                  cardUid: pendingCard.uid,
                  params: {
                    seatA: playerA.seatIndex,
                    organUidA: orgA.uid,
                    seatB: pB.seatIndex,
                    organUidB: oB.uid
                  }
                });
                extraUIState.virusPendingCardUid = null;
                extraUIState.virusTransplantA = null;
              });
              extraDockContent.appendChild(btn);
            }
          }
          return;
        }
      }
    }

    // Normal Hand View (with direct 1, 2, or 3 selective discard toggles on every card)
    const kindLabels = { organ: 'ÓRGANO', virus: 'VIRUS', medicine: 'MEDICINA', treatment: 'TRATAMIENTO' };
    const toggleDiscardUid = (uid) => {
      const idx = extraUIState.virusSelectedDiscards.indexOf(uid);
      if (idx >= 0) extraUIState.virusSelectedDiscards.splice(idx, 1);
      else extraUIState.virusSelectedDiscards.push(uid);
      if (extraUIState.virusSelectedDiscards.length === 0) extraUIState.virusDiscardMode = false;
      rerender();
    };

    for (const card of myHand) {
      const col = VIRUS_COLORS[card.color] || VIRUS_COLORS.wild;
      const tr = card.treatmentId ? VIRUS_TREATMENTS[card.treatmentId] : null;
      const info = mine ? getVirusValidTargetsForCard(g, me, card) : { ok: false, reason: '' };
      const isSelectedForDrop = mine && extraUIState.virusSelectedDiscards.includes(card.uid);
      const canClick = mine && (inDiscardFlow || info.ok);

      const el = document.createElement('button');
      el.type = 'button';
      el.className = `mk-card ${canClick ? 'can-buy' : 'disabled'}`;
      el.style.width = '196px';
      el.style.borderColor = isSelectedForDrop ? '#facc15' : canClick ? col.hex : 'rgba(255,255,255,0.22)';
      if (isSelectedForDrop) el.style.boxShadow = '0 0 0 2px #facc15, 0 8px 20px rgba(250, 204, 21, 0.25)';

      let footHtml = `<span style="color:#cbd5e1">${col.name}</span>`;
      if (inDiscardFlow) {
        footHtml = isSelectedForDrop
          ? '<span style="color:#fde047;font-weight:800;">✓ Se descartará</span>'
          : '<span style="color:#e2e8f0;">Toca para marcar (1–3)</span>';
      } else if (mine) {
        if (!info.ok) {
          footHtml = `<span style="color:#fca5a5;font-weight:700;">⚠️ ${info.reason}</span>`;
        } else if (info.mode === 'instant') {
          footHtml = '<span style="color:#4ade80;font-weight:800;">▶ Jugar carta</span>';
        } else if (info.mode === 'organ' && card.kind === 'medicine' && info.targets.length === 1) {
          const o = info.targets[0].organ;
          footHtml = `<span style="color:#4ade80;font-weight:800;">▶ ${o.viruses?.length ? 'Curar' : o.medicines?.length ? 'Inmunizar' : 'Vacunar'} ${o.emoji}</span>`;
        } else {
          footHtml = '<span style="color:#38bdf8;font-weight:800;">🎯 Elegir objetivo</span>';
        }
      }

      const vArtUrl = getGameArtUrl('virus', getVirusCardArtKey(card));
      const vDesc = tr
        ? tr.desc
        : card.kind === 'organ'
          ? 'Coloca este órgano en tu cuerpo (sin repetir color).'
          : card.kind === 'medicine'
            ? 'Cura 1 virus, vacuna un órgano sano o inmuniza uno vacunado.'
            : 'Destruye 1 vacuna, infecta un órgano sano o extirpa uno infectado.';
      const dropToggleHtml =
        mine && g.phase === 'playing'
          ? `<span class="virus-drop-toggle ${isSelectedForDrop ? 'is-marked' : ''}" role="button" tabindex="0" data-virus-drop="${card.uid}">${isSelectedForDrop ? '☑ Marcada para descartar' : '☐ Descartar esta carta'}</span>`
          : '';
      el.innerHTML = `
        <div class="mk-card-head" style="background:${col.bg};border-bottom:2px solid ${col.hex};">
          <span>${card.emoji} ${kindLabels[card.kind] || card.kind.toUpperCase()}</span>
          <span>${col.name}</span>
        </div>
        ${cardArtHtml(vArtUrl, card.name, col.hex, true)}
        <div class="mk-card-body">
          <div class="mk-card-title">${card.name}</div>
          <div class="mk-card-desc">${vDesc}</div>
          <div class="mk-card-foot">${footHtml}</div>
          ${dropToggleHtml}
        </div>
      `;
      attachArtZoom(el, openCardPreview, {
        badge: `VIRUS! · ${kindLabels[card.kind] || card.kind.toUpperCase()}`,
        pill: card.emoji,
        title: card.name,
        desc: vDesc,
        footerLeft: `Color: ${col.name}`,
        artUrl: vArtUrl,
        accent: col.hex,
        bg: col.bg,
        emoji: card.emoji
      });

      if (mine && g.phase === 'playing') {
        const dropBtn = el.querySelector('[data-virus-drop]');
        if (dropBtn) {
          dropBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            toggleDiscardUid(card.uid);
          });
        }
        el.addEventListener('click', () => {
          if (inDiscardFlow) {
            toggleDiscardUid(card.uid);
            return;
          }
          if (!info.ok) {
            toggleDiscardUid(card.uid);
            showToast(`${info.reason} · Marcada para descartar (puedes marcar 1, 2 o 3).`, 'info');
            return;
          }
          if (info.mode === 'instant') {
            send({ type: 'virus_play', cardUid: card.uid, params: {} });
          } else if (info.mode === 'organ' && card.kind === 'medicine' && info.targets.length === 1) {
            const only = info.targets[0];
            send({ type: 'virus_play', cardUid: card.uid, params: { targetSeat: only.player.seatIndex, organUid: only.organ.uid } });
          } else {
            extraUIState.virusPendingCardUid = card.uid;
            extraUIState.virusTransplantA = null;
            rerender();
          }
        });
      }
      extraDockContent.appendChild(el);
    }
  } else {
    for (const p of g.players) {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.width = '226px';
      box.style.borderColor = p.color;
      box.style.cursor = 'default';
      const bodyHtml =
        (p.body || []).length > 0
          ? p.body
              .map((o) => {
                const oCol = VIRUS_COLORS[o.color] || VIRUS_COLORS.wild;
                const st = o.immune
                  ? '<span style="color:#38bdf8;font-weight:700;">🛡️ Inmune</span>'
                  : o.viruses?.length
                    ? '<span style="color:#f87171;font-weight:700;">🦠 Infectado</span>'
                    : o.medicines?.length
                      ? '<span style="color:#4ade80;font-weight:700;">💉 Vacunado</span>'
                      : '<span style="color:#86efac;font-weight:700;">✅ Sano</span>';
                return `<div style="font-size:12px;color:#f1f5f9;margin-top:4px;padding:3px 6px;border-left:3px solid ${oCol.hex};background:rgba(255,255,255,0.05);border-radius:4px;display:flex;justify-content:space-between;gap:6px;"><span>${o.emoji} <b>${o.name}</b></span>${st}</div>`;
              })
              .join('')
          : '<div style="font-size:12px;color:#94a3b8;padding:6px 2px;">Sin órganos aún</div>';
      box.innerHTML = `<div class="mk-card-head" style="background:rgba(15,23,42,0.95);border-bottom:2px solid ${p.color};"><span>${p.name}</span><span style="color:#4ade80;">${p.healthyCount}/4 ✅</span></div>
        <div class="mk-card-body" style="text-align:left;">${bodyHtml}</div>`;
      extraDockContent.appendChild(box);
    }
  }
}

// =========================================================================
// 2. MUNCHKIN (+8 EXPANSIONS)
// =========================================================================
function renderMunchkin(g, me, mine, els, send, _toast, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  playersBar.innerHTML = g.players
    .map((p) => {
      const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
      return `<div class="player-chip ${isTurn ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats">
          <span style="color:#fde047">⭐ Nv.${p.level}/10</span>
          <span style="color:#38bdf8">⚔️ ${p.strength}</span>
          <span>${p.race?.icon || '🧑'}${p.classCard?.icon || ''}${p.steed?.icon || ''}</span>
        </div>
      </div>`;
    })
    .join('');

  if (g.phase === 'finished') {
    turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  } else if (g.phase === 'combat' && g.combat) {
    turnBanner.innerHTML = `<strong>⚔️ COMBATE: ${g.combat.monster.icon} ${g.combat.monster.name} (Fuerza ${g.combat.monsterStrength}) vs ${active?.name} (Fuerza ${g.combat.heroStrength})</strong>`;
  } else if (mine) {
    turnBanner.innerHTML =
      g.phase === 'kick_door'
        ? `<strong>🚪 ¡Tu turno Munchkin!</strong> · Equipa objetos o Patea la Puerta`
        : `<strong>🎒 Habitación despejada</strong> · Saquea la Habitación o Busca Problemas jugando un monstruo`;
  } else {
    turnBanner.innerHTML = `<span>🪓 Turno de <strong>${active?.name}</strong> (${g.phase})...</span>`;
  }

  const expNames = (g.enabledExpansions || []).length;
  const myLim = me?.equipLimits || getMunchkinEquipLimits(me);
  const bigLabel = myLim.unlimitedBig ? `${myLim.usedBig}/∞` : `${myLim.usedBig}/${myLim.maxBig}`;
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#f97316;gap:9px;flex-wrap:wrap;">
    <span>🪓 Expansiones: <b>${expNames}</b></span>
    <span>| ✋ Manos: <b>${myLim.usedHands}/${myLim.maxHands}</b></span>
    <span>· 📦 Grandes: <b>${bigLabel}</b></span>
    ${g.activeDungeon ? `<span>| 🏰 <b>${g.activeDungeon.name}</b>: ${g.activeDungeon.desc}</span>` : ''}
    <span>| 🚪 ${g.doorDeckCount} · 💰 ${g.treasureDeckCount}</span>
  </div>`;

  if (mine && g.phase !== 'finished') {
    actionBar.classList.remove('hidden');
    if (g.phase === 'kick_door') {
      const b = document.createElement('button');
      b.className = 'act-btn act-roll-2';
      b.textContent = '🚪 ¡Patear la Puerta!';
      b.addEventListener('click', () => send({ type: 'munchkin_kick_door' }));
      actionBar.appendChild(b);
    } else if (g.phase === 'combat' && g.combat) {
      if (g.combat.canWin) {
        const bWin = document.createElement('button');
        bWin.className = 'act-btn act-roll-2';
        bWin.textContent = `🏆 ¡Matar a ${g.combat.monster.name}! (+${g.combat.monster.levelsGain || 1} Nv)`;
        bWin.addEventListener('click', () => send({ type: 'munchkin_win_combat' }));
        actionBar.appendChild(bWin);
      }
      const bRun = document.createElement('button');
      bRun.className = 'act-btn act-pass';
      bRun.textContent = '🏃 Huir (Dado 5–6)';
      bRun.addEventListener('click', () => send({ type: 'munchkin_run' }));
      actionBar.appendChild(bRun);
    } else if (g.phase === 'loot_or_trouble') {
      const bLoot = document.createElement('button');
      bLoot.className = 'act-btn act-roll-1';
      bLoot.textContent = '🎒 Saquear Habitación (+1 Puerta y Fin Turno)';
      bLoot.addEventListener('click', () => send({ type: 'munchkin_loot' }));
      actionBar.appendChild(bLoot);
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: `🃏 Tu Mano (${(g.myHand || []).length})` },
    { id: 'gear', label: `🛡️ Tu Equipo (⚔️ ${me?.strength || 1})` }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    const minSellGold = me?.race?.raceName === 'Mediano' ? 250 : 500;
    for (const card of g.myHand || []) {
      const canInterfere = g.phase === 'combat' && (card.kind === 'enhancer' || card.kind === 'oneshot');
      const isGearCard = card.kind === 'item' || card.kind === 'steed';
      const inCombatBlocked = g.phase === 'combat' && (isGearCard || card.kind === 'race' || card.kind === 'class' || card.kind === 'dungeon');
      const equipCheck = isGearCard && me ? canEquipMunchkinCard(me, card) : { ok: true };
      const canUse = canInterfere || (mine && !inCombatBlocked);
      const el = document.createElement('div');
      el.className = `mk-card ${canUse && equipCheck.ok ? 'can-buy' : ''}`;
      el.style.width = '195px';
      el.style.borderColor = card.kind === 'monster' ? '#ef4444' : card.kind === 'item' ? '#facc15' : '#a855f7';
      const slotBadge = getMunchkinCardSlotLabel(card);
      const sub = card.kind === 'monster'
        ? `Monstruo Nv.${card.level} · ${card.treasures} Tesoros${card.undead ? ' · 💀 No-Muerto' : ''}`
        : card.kind === 'item'
          ? `+${card.bonus} Fuerza · ${slotBadge} · ${card.gold} oro${card.desc ? ` · ${card.desc}` : ''}`
          : card.kind === 'steed'
            ? `${slotBadge} · ${card.desc || `+${card.bonus} Fuerza`}`
            : card.desc || card.kind;

      const mArtUrl = getGameArtUrl('munchkin', card.id);
      const mAccent = card.kind === 'monster' ? '#ef4444' : card.kind === 'item' ? '#facc15' : '#a855f7';
      const headRight = card.kind === 'item' && card.slot === 'hand'
        ? `+${card.bonus} · ${card.hands === 2 ? '🙌2M' : '✋1M'}`
        : card.bonus
          ? `+${card.bonus}`
          : card.level
            ? `Nv.${card.level}`
            : '';
      el.innerHTML = `
        <div class="mk-card-head" style="background:#1e1b4b;">
          <span>${card.icon || '🃏'} ${card.kind === 'item' ? (card.big ? 'GRANDE' : 'EQUIPO') : card.kind.toUpperCase()}</span>
          <span>${headRight}</span>
        </div>
        ${cardArtHtml(mArtUrl, card.name, mAccent, true)}
        <div class="mk-card-body">
          <div class="mk-card-title">${card.name}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:4px;text-align:left;">${sub}</div>
          <div style="display:flex;gap:4px;margin-top:6px;"></div>
        </div>
      `;
      attachArtZoom(el, openCardPreview, {
        badge: slotBadge ? `MUNCHKIN · ${slotBadge}` : `MUNCHKIN · ${card.kind.toUpperCase()}`,
        pill: card.bonus ? `+${card.bonus}` : card.level ? `Nv.${card.level}` : card.icon || '🃏',
        title: `${card.icon || ''} ${card.name}`,
        desc: card.badStuff ? `${sub} · Mal Rollo: ${card.badStuff}` : sub,
        footerLeft: card.gold ? `💰 ${card.gold} oro` : `🪓 Munchkin`,
        artUrl: mArtUrl,
        accent: mAccent,
        bg: '#1e1b4b',
        emoji: card.icon || '🃏'
      });
      const btnRow = el.querySelector('.mk-card-body > div:last-child');
      if (canUse) {
        const bPlay = document.createElement('button');
        bPlay.type = 'button';
        bPlay.className = equipCheck.ok ? 'btn-accent' : 'btn-secondary';
        bPlay.style.cssText = 'flex:1;padding:5px;font-size:11px;';
        if (!equipCheck.ok) {
          bPlay.style.opacity = '0.72';
          bPlay.title = equipCheck.error;
          bPlay.textContent =
            equipCheck.reason === 'hands'
              ? `🚫 Manos (${myLim.usedHands}/${myLim.maxHands})`
              : equipCheck.reason === 'big'
                ? '🚫 Máx. Grandes'
                : '🚫 Ranura llena';
          bPlay.addEventListener('click', () => {
            if (_toast) _toast(equipCheck.error, 'error');
            send({ type: 'munchkin_play', cardUid: card.uid, targetSide: 'hero' });
          });
        } else {
          bPlay.textContent =
            g.phase === 'combat' && !mine
              ? '😈 Al Monstruo'
              : isGearCard
                ? '🛡️ Equipar'
                : card.kind === 'monster'
                  ? '⚔️ Buscar Lío'
                  : '▶ Jugar';
          bPlay.addEventListener('click', () =>
            send({ type: 'munchkin_play', cardUid: card.uid, targetSide: g.phase === 'combat' && !mine ? 'monster' : 'hero' })
          );
        }
        btnRow.appendChild(bPlay);

        if (mine && g.phase !== 'combat' && (card.gold || 0) >= minSellGold && (me?.level || 1) < 9) {
          const bSell = document.createElement('button');
          bSell.type = 'button';
          bSell.className = 'btn-secondary';
          bSell.style.cssText = 'padding:5px 7px;font-size:11px;';
          bSell.textContent = '💰+1Nv';
          bSell.addEventListener('click', () => send({ type: 'munchkin_sell', cardUid: card.uid }));
          btnRow.appendChild(bSell);
        }
      }
      extraDockContent.appendChild(el);
    }
  } else {
    const eq = me?.equipped || { head: null, armor: null, foot: null, hand: [], bonus: [] };
    const canManage = mine && g.phase !== 'combat' && g.phase !== 'finished';
    const minSellGold = me?.race?.raceName === 'Mediano' ? 250 : 500;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'padding:8px 12px;width:100%;display:flex;flex-direction:column;gap:8px;font-size:12px;color:#e2e8f0;';

    // Top live equipment limits bar
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 14px;padding:6px 10px;border-radius:10px;background:rgba(15,23,42,0.72);border:1px solid rgba(249,115,22,0.45);align-items:center;';
    bar.innerHTML = `
      <span>🧑 Raza: <b>${me?.race?.raceName || 'Humano'}</b></span>
      <span>🎭 Clase: <b>${me?.classCard?.className || 'Ninguna'}</b></span>
      <span>✋ Manos: <b style="color:${myLim.usedHands >= myLim.maxHands ? '#facc15' : '#4ade80'}">${myLim.usedHands}/${myLim.maxHands}</b></span>
      <span>🪖 Cabeza: <b>${eq.head ? '1/1' : '0/1'}</b></span>
      <span>🛡️ Armadura: <b>${eq.armor ? '1/1' : '0/1'}</b></span>
      <span>👢 Calzado: <b>${eq.foot ? '1/1' : '0/1'}</b></span>
      <span>🐉 Montura: <b>${me?.steed ? '1/1' : '0/1'}</b></span>
      <span>📦 Grandes: <b style="color:${!myLim.unlimitedBig && myLim.usedBig >= myLim.maxBig ? '#facc15' : '#4ade80'}">${bigLabel}</b>${myLim.unlimitedBig ? ' (Enano)' : ''}</span>
    `;
    wrap.appendChild(bar);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:stretch;';

    const equippedList = [
      me?.steed ? { slotLabel: '🐉 Montura (1/1)', card: me.steed } : null,
      eq.head ? { slotLabel: '🪖 Cabeza (1/1)', card: eq.head } : null,
      eq.armor ? { slotLabel: '🛡️ Armadura (1/1)', card: eq.armor } : null,
      eq.foot ? { slotLabel: '👢 Calzado (1/1)', card: eq.foot } : null,
      ...(eq.hand || []).map((w) => ({ slotLabel: w.hands === 2 ? '🙌 2 Manos' : '✋ 1 Mano', card: w })),
      ...(eq.bonus || []).map((x) => ({ slotLabel: '✨ Sin ranura', card: x }))
    ].filter(Boolean);

    if (equippedList.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:8px 10px;color:#94a3b8;font-style:italic;';
      empty.textContent = 'No llevas ningún objeto equipado todavía. Equipa cartas desde la pestaña 🃏 Tu Mano.';
      grid.appendChild(empty);
    } else {
      for (const entry of equippedList) {
        const c = entry.card;
        const itemBox = document.createElement('div');
        itemBox.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(30,27,75,0.85);border:1px solid rgba(250,204,21,0.4);min-width:210px;';
        const info = document.createElement('div');
        info.style.cssText = 'flex:1;line-height:1.25;';
        info.innerHTML = `
          <div style="font-size:10px;color:#fbbf24;font-weight:700;">${entry.slotLabel}${c.big ? ' · 📦 Grande' : ''}</div>
          <div style="font-weight:700;color:#fff;">${c.icon || '🛡️'} ${c.name} <span style="color:#4ade80;">+${c.bonus}</span></div>
          ${c.gold ? `<div style="font-size:10px;color:#cbd5e1;">💰 ${c.gold} oro</div>` : ''}
        `;
        itemBox.appendChild(info);
        if (canManage) {
          const btnCol = document.createElement('div');
          btnCol.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
          const bUneq = document.createElement('button');
          bUneq.type = 'button';
          bUneq.className = 'btn-secondary';
          bUneq.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
          bUneq.textContent = '↩ Desequipar';
          bUneq.addEventListener('click', () => send({ type: 'munchkin_unequip', cardUid: c.uid }));
          btnCol.appendChild(bUneq);

          if ((c.gold || 0) >= minSellGold && (me?.level || 1) < 9) {
            const bSell = document.createElement('button');
            bSell.type = 'button';
            bSell.className = 'btn-secondary';
            bSell.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
            bSell.textContent = '💰 Vender +1Nv';
            bSell.addEventListener('click', () => send({ type: 'munchkin_sell', cardUid: c.uid }));
            btnCol.appendChild(bSell);
          }
          itemBox.appendChild(btnCol);
        }
        grid.appendChild(itemBox);
      }
    }

    wrap.appendChild(grid);
    extraDockContent.appendChild(wrap);
  }
}

// =========================================================================
// 3. BANG! (CARDS MODE OR DICE MODE)
// =========================================================================
function renderBang(g, me, mine, els, send, _toast, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  playersBar.innerHTML = g.players
    .map((p) => {
      const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
      const roleTag = p.role ? `${p.role.emoji} ${p.role.name}` : '❓ Rol oculto';
      const extra = g.mode === 'dice' ? `🏹${p.arrows}` : `🔫${p.weapon?.range || 1} · 📏${p.distanceFromMe}`;
      return `<div class="player-chip ${isTurn ? 'active-turn' : ''}" style="border-top-color:${p.color};opacity:${p.alive ? 1 : 0.4}">
        <div class="chip-top"><span>${p.character?.emoji || '🤠'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats">
          <span style="color:#fb7185">${p.alive ? `❤️ ${p.hp}/${p.maxHp}` : '💀 KO'}</span>
          <span style="color:#fde047">${roleTag}</span>
          <span>${extra}</span>
        </div>
      </div>`;
    })
    .join('');

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? g.mode === 'dice'
          ? `<strong>🎲 Bang! Dados (${g.rollsUsed}/3)</strong> · ${g.phase === 'dice_assign' ? 'Asigna cada dado a un jugador' : 'Lanza o bloquea dados y resuelve'}`
          : `<strong>🃏 ¡Tu turno en Bang! Cartas</strong> · Elige objetivo y juega cartas o termina turno`
        : `<span>🤠 Turno de <strong>${active?.name}</strong> (${g.mode === 'dice' ? 'Dados' : 'Cartas'})...</span>`;

  const myRole = g.myRole;
  const myChar = me?.character;
  fujiStatusStrip.innerHTML = '';
  const pill = document.createElement('div');
  pill.className = 'trio-reveal-pill';
  pill.style.cssText = 'border-color:#eab308;gap:9px;flex-wrap:wrap;align-items:center;';
  pill.innerHTML = `
    <span>🎭 Tu Rol: <b style="color:${myRole?.color || '#fff'}">${myRole?.emoji || ''} ${myRole?.name || '-'}</b> (${myRole?.goal || ''})</span>
    ${myChar ? `<span>|</span><span>${myChar.emoji || '🤠'} <b>${myChar.name}</b>: ${myChar.power}</span>` : ''}
    <span>|</span>
    <span>${g.mode === 'dice' ? `🏹 Flechas restantes: <b>${g.arrowsPool}/9</b>` : `🃏 Mazo: ${g.deckCount}`}</span>
  `;
  if (g.mode === 'dice' && myChar?.id === 'bart' && me?.alive && g.phase !== 'finished') {
    const bBart = document.createElement('button');
    bBart.type = 'button';
    bBart.className = me.bartArrowShield !== false ? 'btn-accent' : 'btn-secondary';
    bBart.style.cssText = 'padding:3px 9px;font-size:11px;margin-left:4px;';
    bBart.textContent = me.bartArrowShield !== false ? '🏹 Escudo Flecha: SÍ' : '🏹 Escudo Flecha: NO';
    bBart.title = 'Cuando recibas daño de disparos o Gatling, coge 1 Flecha en vez de perder 1 vida (si queda >1 flecha).';
    bBart.addEventListener('click', () => send({ type: 'bang_toggle_bart' }));
    pill.appendChild(bBart);
  }
  fujiStatusStrip.appendChild(pill);

  const aliveRivals = g.players.filter((p) => p.alive && p.id !== me?.id);
  if (extraUIState.bangTargetSeat === null || !g.players[extraUIState.bangTargetSeat]?.alive || extraUIState.bangTargetSeat === me?.seatIndex) {
    extraUIState.bangTargetSeat = aliveRivals[0]?.seatIndex ?? 0;
  }

  if (mine && g.phase !== 'finished') {
    actionBar.classList.remove('hidden');
    if (g.mode === 'cards') {
      for (const r of aliveRivals) {
        const b = document.createElement('button');
        b.className = `act-btn ${r.seatIndex === extraUIState.bangTargetSeat ? 'act-roll-2' : 'act-pass'}`;
        b.textContent = `🎯 ${r.name} (Dist.${r.distanceFromMe})`;
        b.addEventListener('click', () => {
          extraUIState.bangTargetSeat = r.seatIndex;
          rerender();
        });
        actionBar.appendChild(b);
      }
      const bEnd = document.createElement('button');
      bEnd.className = 'act-btn act-roll-1';
      bEnd.textContent = '✅ Terminar Turno';
      bEnd.addEventListener('click', () => send({ type: 'bang_end_turn' }));
      actionBar.appendChild(bEnd);
    } else if (g.phase === 'dice_roll') {
      if (g.rollsUsed < 3) {
        const bRoll = document.createElement('button');
        bRoll.className = 'act-btn act-roll-2';
        bRoll.textContent = g.rollsUsed === 0 ? '🎲 Lanzar 5 Dados (1/3)' : `🔄 Relanzar Libres (${g.rollsUsed + 1}/3)`;
        bRoll.addEventListener('click', () => send({ type: 'bang_roll' }));
        actionBar.appendChild(bRoll);
      }
      if (g.rollsUsed > 0) {
        const bRes = document.createElement('button');
        bRes.className = 'act-btn act-roll-1';
        bRes.textContent = '⚡ Resolver Dados';
        bRes.addEventListener('click', () => send({ type: 'bang_resolve_dice' }));
        actionBar.appendChild(bRes);
      }
    } else if (g.phase === 'dice_assign' && g.pendingDiceAction) {
      const act = g.pendingDiceAction;
      const info = BANG_DICE_INFO[act.type];
      if (!g.canSlabDouble) extraUIState.bangSlabDouble = false;

      if (g.canSlabDouble) {
        const bSlab = document.createElement('button');
        bSlab.className = `act-btn ${extraUIState.bangSlabDouble ? 'act-roll-2' : 'act-pass'}`;
        bSlab.textContent = extraUIState.bangSlabDouble
          ? '💀🍺 Doble Daño (2❤️, gasta 🍺): SÍ'
          : '💀🍺 Doblar disparo con 🍺 (2❤️)';
        bSlab.addEventListener('click', () => {
          extraUIState.bangSlabDouble = !extraUIState.bangSlabDouble;
          rerender();
        });
        actionBar.appendChild(bSlab);
      }

      for (const s of g.validDiceTargets || []) {
        const p = g.players[s];
        const b = document.createElement('button');
        b.className = 'act-btn act-roll-2';
        const doubleOn = Boolean(g.canSlabDouble && extraUIState.bangSlabDouble);
        b.textContent = doubleOn
          ? `💀${info.icon} (2❤️) -> ${p.name} (❤️${p.hp}/${p.maxHp})`
          : `${info.icon} -> ${p.name} (❤️${p.hp}/${p.maxHp})`;
        b.addEventListener('click', () => {
          const useDbl = Boolean(g.canSlabDouble && extraUIState.bangSlabDouble);
          extraUIState.bangSlabDouble = false;
          send({ type: 'bang_assign_die', targetSeat: s, doubleWithBeer: useDbl });
        });
        actionBar.appendChild(b);
      }
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: g.mode === 'dice' ? '🎲 5 Dados del Oeste' : `🃏 Tu Mano (${(g.myHand || []).length})` },
    { id: 'info', label: '🤠 Pistoleros & Poderes' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    if (g.mode === 'dice') {
      if ((g.dice || []).length === 0) {
        extraDockContent.innerHTML = `<div style="padding:14px;color:#cbd5e1;font-size:13px;">${mine ? 'Pulsa <b>Lanzar 5 Dados</b> arriba para disparar o curarte.' : `Esperando a ${active?.name}...`}</div>`;
      } else {
        const canToggle = mine && g.phase === 'dice_roll' && g.rollsUsed > 0 && g.rollsUsed < 3;
        g.dice.forEach((d, idx) => {
          const info = BANG_DICE_INFO[d.face];
          const isDyn = d.face === 'dynamite';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `kot-die-card ${d.kept ? 'kept' : ''} ${canToggle && !isDyn ? 'clickable' : ''}`;
          btn.style.borderColor = isDyn ? '#ef4444' : d.kept ? '#facc15' : 'rgba(148,163,184,0.3)';
          btn.innerHTML = `
            <div class="kot-die-lock">${isDyn ? '🧨 FIJA' : d.kept ? '🔒 GUARDADO' : canToggle ? '👆 Tocar' : '🎲'}</div>
            <div class="kot-die-face" style="color:${info.color}">${info.icon}</div>
            <div class="kot-die-label">${info.label}</div>
          `;
          btn.title = info.desc;
          if (canToggle && !isDyn) {
            btn.addEventListener('click', () => send({ type: 'bang_toggle_die', dieIndex: idx }));
          }
          extraDockContent.appendChild(btn);
        });
      }
    } else {
      for (const card of g.myHand || []) {
        const bArtUrl = getGameArtUrl('bang', card.id);
        const bAccent = card.kind === 'weapon' || card.kind === 'equip' ? '#38bdf8' : '#eab308';
        const bBg = card.kind === 'weapon' || card.kind === 'equip' ? '#1e3a8a' : '#78350f';
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `mk-card ${mine ? 'can-buy' : ''}`;
        el.style.width = '182px';
        el.style.borderColor = bAccent;
        el.innerHTML = `
          <div class="mk-card-head" style="background:${bBg};">
            <span>${card.emoji} ${card.kind.toUpperCase()}</span>
          </div>
          ${cardArtHtml(bArtUrl, card.name, bAccent, true)}
          <div class="mk-card-body">
            <div class="mk-card-title">${card.name}</div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:4px;">${card.desc}</div>
          </div>
        `;
        attachArtZoom(el, openCardPreview, {
          badge: `BANG! · ${card.kind.toUpperCase()}`,
          pill: card.emoji,
          title: card.name,
          desc: card.desc,
          footerLeft: card.range ? `🎯 Alcance ${card.range}` : '🤠 Salvaje Oeste',
          artUrl: bArtUrl,
          accent: bAccent,
          bg: bBg,
          emoji: card.emoji
        });
        if (mine) {
          el.addEventListener('click', () =>
            send({ type: 'bang_play_card', cardUid: card.uid, targetSeat: extraUIState.bangTargetSeat })
          );
        }
        extraDockContent.appendChild(el);
      }
    }
  } else {
    for (const p of g.players) {
      const cArtUrl = p.character?.id ? getGameArtUrl('bang', `char_${p.character.id}`) : null;
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.width = '215px';
      box.style.borderColor = p.color;
      box.innerHTML = `<div class="mk-card-head" style="background:#1c1917;"><span>${p.character?.emoji} ${p.name}</span><span>❤️ ${p.hp}/${p.maxHp}</span></div>
        ${cardArtHtml(cArtUrl, p.character?.name || p.name, p.color, true)}
        <div class="mk-card-body" style="text-align:left;">
          <div class="mk-card-title">${p.character?.name}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:3px;">${p.character?.power}</div>
        </div>`;
      attachArtZoom(box, openCardPreview, {
        badge: g.mode === 'dice' ? 'BANG! DADOS · PISTOLERO' : 'BANG! CARTAS · PISTOLERO',
        pill: `❤️ ${p.maxHp}`,
        title: `${p.character?.emoji || '🤠'} ${p.character?.name || p.name}`,
        desc: p.character?.power || '',
        footerLeft: p.name,
        artUrl: cArtUrl,
        accent: p.color,
        bg: '#1c1917',
        emoji: p.character?.emoji || '🤠'
      });
      extraDockContent.appendChild(box);
    }
  }
}

// =========================================================================
// 4. SUSHI GO!
// =========================================================================
function renderSushiGo(g, me, els, send, _toast, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  actionBar.classList.add('hidden');

  playersBar.innerHTML = g.players
    .map(
      (p) => `<div class="player-chip ${!p.picked && g.phase === 'drafting' ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span><span>${p.picked ? '✅' : '⏳'}</span></div>
        <div class="chip-stats"><span style="color:#fde047">⭐ ${p.score} pts</span><span style="color:#f472b6">🍮 ${p.puddings}</span></div>
      </div>`
    )
    .join('');

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : g.iPicked
        ? `<span>✅ Sushi elegido · Esperando al resto de comensales...</span>`
        : `<strong>🍣 Ronda ${g.round}/${g.maxRounds}</strong> · Elige 1 carta de tu mano para bajar a la mesa (el resto gira a la izquierda)`;

  const myPlayed = (me?.played || []).map((c) => c.emoji).join(' ');
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#fb7185;gap:8px;">
    <span>🍱 Tu mesa esta ronda: ${myPlayed || 'Vacía'}</span>
    ${g.myHasChopsticks ? '<span style="color:#38bdf8">| 🥢 Tienes Palillos</span>' : ''}
  </div>`;

  setTabs([
    { id: 'main', label: `🍣 Elegir de tu Mano (${(g.myHand || []).length})` },
    { id: 'tables', label: '🍱 Mesas de Todos' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    for (const card of g.myHand || []) {
      const canPick = g.phase === 'drafting' && !g.iPicked;
      const sArtUrl = getGameArtUrl('sushi', card.id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `trio-hand-card ${canPick ? 'actionable' : ''}`;
      el.style.width = sArtUrl ? '148px' : '122px';
      el.style.padding = sArtUrl ? '0' : '';
      el.style.overflow = 'hidden';
      el.style.background = `linear-gradient(155deg, ${card.bg}, #0b1120)`;
      el.style.borderColor = card.color;
      el.innerHTML = sArtUrl
        ? `${cardArtHtml(sArtUrl, card.name, card.color, false)}
           <div style="padding:6px 7px 8px;">
             <div style="font-size:12px;font-weight:800;color:#fff;">${card.emoji} ${card.name}</div>
             <div style="font-size:10px;color:#e2e8f0;line-height:1.25;margin-top:2px;">${card.desc}</div>
           </div>`
        : `<div style="font-size:11px;font-weight:800;color:#fff;">${card.name}</div>
           <div class="trio-card-emoji">${card.emoji}</div>
           <div style="font-size:10px;color:#e2e8f0;line-height:1.2;">${card.desc}</div>`;
      attachArtZoom(el, openCardPreview, {
        badge: 'SUSHI GO!',
        pill: card.emoji,
        title: card.name,
        desc: card.desc,
        footerLeft: '🍣 Menú Japonés',
        artUrl: sArtUrl,
        accent: card.color,
        bg: card.bg,
        emoji: card.emoji
      });
      if (canPick) {
        el.addEventListener('click', () => send({ type: 'sushi_pick', cardUid: card.uid }));
      }
      extraDockContent.appendChild(el);
    }
  } else {
    for (const p of g.players) {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.width = '210px';
      box.style.borderColor = p.color;
      box.innerHTML = `<div class="mk-card-head" style="background:#1e293b;"><span>${p.name}</span><span>⭐ ${p.score} · 🍮${p.puddings}</span></div>
        <div class="mk-card-body" style="font-size:16px;text-align:left;">${(p.played || []).map((c) => c.emoji).join(' ') || '<span style="font-size:11px;color:#64748b">Sin platos aún</span>'}</div>`;
      extraDockContent.appendChild(box);
    }
  }
}

// =========================================================================
// 5. LA ISLA PROHIBIDA (FORBIDDEN ISLAND — COOPERATIVE)
// =========================================================================
function renderForbiddenIsland(g, me, mine, els, send, _toast, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  playersBar.innerHTML = g.players
    .map((p) => {
      const isTurn = p.seatIndex === g.turnIndex && g.phase !== 'finished';
      const tile = (g.tiles || []).find((t) => t.id === p.tileId);
      return `<div class="player-chip ${isTurn ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.role?.emoji} ${p.name} (${p.role?.name})</span></div>
        <div class="chip-stats"><span>📍 ${tile?.name?.split(' ')[0] || '-'}</span><span>🃏 ${p.hand?.length || 0}</span></div>
      </div>`;
    })
    .join('');

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>${g.coopWon ? '🏆' : '🌊'} ${g.winReason}</strong>`
      : mine
        ? `<strong>🏝️ ¡Tu turno (${me?.role?.name})!</strong> · Te quedan <b>${g.actionsLeft} acciones</b> (toca losetas en 3D o abajo)`
        : `<span>⏳ Turno cooperativo de <strong>${active?.name}</strong> (${g.actionsLeft} acc.)...</span>`;

  const trHtml = Object.values(ISLAND_TREASURES)
    .map((t) => `<span style="opacity:${g.capturedTreasures?.[t.id] ? 1 : 0.35}">${t.emoji}${g.capturedTreasures?.[t.id] ? '✅' : ''}</span>`)
    .join(' ');
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#0ea5e9;gap:10px;">
    <span>🌊 Agua: <b style="color:${g.waterLevel >= 7 ? '#f87171' : '#38bdf8'}">${g.waterLevel}/10</b> (${g.floodPerTurn}/turno)</span>
    <span>|</span>
    <span>Tesoros: ${trHtml}</span>
  </div>`;

  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    const bMove = document.createElement('button');
    bMove.className = `act-btn ${extraUIState.islandMode === 'move' ? 'act-roll-2' : 'act-pass'}`;
    bMove.textContent = '🚶 Modo Mover (clic 3D)';
    bMove.addEventListener('click', () => {
      extraUIState.islandMode = 'move';
      rerender();
    });
    const bShore = document.createElement('button');
    bShore.className = `act-btn ${extraUIState.islandMode === 'shore' ? 'act-roll-1' : 'act-pass'}`;
    bShore.textContent = '🪣 Modo Drenar (clic 3D)';
    bShore.addEventListener('click', () => {
      extraUIState.islandMode = 'shore';
      rerender();
    });
    const bCap = document.createElement('button');
    bCap.className = 'act-btn act-roll-2';
    bCap.textContent = '🏆 Capturar Tesoro (×4)';
    bCap.addEventListener('click', () => send({ type: 'island_capture' }));
    const bEnd = document.createElement('button');
    bEnd.className = 'act-btn act-pass';
    bEnd.textContent = '⏭️ Terminar Turno';
    bEnd.addEventListener('click', () => send({ type: 'island_end_turn' }));
    actionBar.append(bMove, bShore, bCap, bEnd);
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: `🎒 Tu Mano (${(g.myHand || []).length})` },
    { id: 'tiles', label: '🗺️ Losetas Rápidas' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    for (const c of g.myHand || []) {
      const iArtUrl = getGameArtUrl('island', getIslandCardArtKey(c));
      const iAccent = c.treasure ? ISLAND_TREASURES[c.treasure].color : '#38bdf8';
      const el = document.createElement('div');
      el.className = 'mk-card can-buy';
      el.style.width = '178px';
      el.style.borderColor = iAccent;
      el.innerHTML = `<div class="mk-card-head" style="background:#0c4a6e;"><span>${c.emoji} ${c.kind}</span></div>
        ${cardArtHtml(iArtUrl, c.name, iAccent, true)}
        <div class="mk-card-body"><div class="mk-card-title">${c.name}</div><div style="margin-top:6px;"></div></div>`;
      attachArtZoom(el, openCardPreview, {
        badge: 'LA ISLA PROHIBIDA',
        pill: c.emoji,
        title: c.name,
        desc:
          c.kind === 'helicopter'
            ? 'Mueve aventureros a cualquier loseta o despega del Helipuerto con los 4 Tesoros.'
            : c.kind === 'sandbags'
              ? 'Drena inmediatamente cualquier loseta inundada sin gastar acción.'
              : 'Reúne 4 cartas iguales de este Tesoro en su templo para capturarlo.',
        footerLeft: '🏝️ Carta de Tesoro',
        artUrl: iArtUrl,
        accent: iAccent,
        bg: '#0c4a6e',
        emoji: c.emoji
      });
      const slot = el.querySelector('.mk-card-body > div:last-child');
      if (c.kind === 'sandbags' || c.kind === 'helicopter') {
        const b = document.createElement('button');
        b.className = 'btn-accent';
        b.style.cssText = 'width:100%;padding:5px;font-size:11px;';
        b.textContent = c.kind === 'helicopter' ? '🚁 Despegar / Volar' : '🧱 Secar Loseta';
        b.addEventListener('click', () => {
          const targetTile =
            c.kind === 'sandbags'
              ? g.tiles.find((t) => t.state === 'flooded')?.id
              : 'fools_landing';
          send({ type: 'island_special', cardUid: c.uid, tileId: targetTile });
        });
        slot.appendChild(b);
      } else if (mine && c.kind === 'treasure') {
        const mate = g.players.find((p) => p.id !== me.id && (me.role.id === 'messenger' || p.tileId === me.tileId));
        if (mate) {
          const b = document.createElement('button');
          b.className = 'btn-secondary';
          b.style.cssText = 'width:100%;padding:5px;font-size:11px;';
          b.textContent = `🤝 Dar a ${mate.name}`;
          b.addEventListener('click', () => send({ type: 'island_give', cardUid: c.uid, targetSeat: mate.seatIndex }));
          slot.appendChild(b);
        }
      }
      extraDockContent.appendChild(el);
    }
  } else {
    const cur = g.tiles.find((t) => t.id === me?.tileId);
    const flooded = g.tiles.filter((t) => t.state === 'flooded');
    const nearby = g.tiles.filter((t) => t.state !== 'sunk' && cur && Math.abs(t.row - cur.row) + Math.abs(t.col - cur.col) <= (me?.role?.id === 'explorer' ? 2 : 1));
    const list = extraUIState.islandMode === 'shore' ? flooded : nearby;
    for (const t of list) {
      const tArtUrl = getGameArtUrl('island', t.id);
      const tAccent = t.state === 'flooded' ? '#38bdf8' : '#22c55e';
      const b = document.createElement('button');
      b.className = 'trio-hand-card actionable';
      b.style.width = tArtUrl ? '148px' : '126px';
      b.style.padding = tArtUrl ? '0' : '';
      b.style.overflow = 'hidden';
      b.style.borderColor = tAccent;
      b.innerHTML = tArtUrl
        ? `${cardArtHtml(tArtUrl, t.name, tAccent, true)}
           <div style="padding:6px;">
             <div style="font-size:11px;font-weight:700;">${t.emoji} ${t.name}</div>
             <div style="font-size:10px;margin-top:2px;">${t.state === 'flooded' ? '🌊 Drenar/Ir' : '🏝️ Seca'}</div>
           </div>`
        : `<div style="font-size:11px;font-weight:700;">${t.name}</div><div class="trio-card-emoji">${t.emoji}</div><div style="font-size:10px;">${t.state === 'flooded' ? '🌊 Drenar/Ir' : '🏝️ Seca'}</div>`;
      attachArtZoom(b, openCardPreview, {
        badge: 'ISLA PROHIBIDA · LOSETA',
        pill: t.emoji,
        title: t.name,
        desc: t.state === 'flooded' ? 'Estado actual: Inundada (puedes drenarla antes de que se hunda).' : 'Estado actual: Seca y segura.',
        footerLeft: t.treasure ? `Tesoro: ${ISLAND_TREASURES[t.treasure]?.name}` : '🗺️ Loseta de la Isla',
        artUrl: tArtUrl,
        accent: tAccent,
        bg: '#0c4a6e',
        emoji: t.emoji
      });
      b.addEventListener('click', () => {
        if (extraUIState.islandMode === 'shore' && t.state === 'flooded') send({ type: 'island_shore', tileId: t.id });
        else send({ type: 'island_move', tileId: t.id });
      });
      extraDockContent.appendChild(b);
    }
  }
}

// =========================================================================
// 6. HITSTER (REAL 30s STREAMING AUDIO VIA ITUNES/DEEZER + MUSICAL TIMELINE)
// =========================================================================
let hitsterAudioUnsub = null;

function renderHitster(g, me, mine, els, send, _toast, setTabs, rerender) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];
  const isLocal = g.playMode === 'local';
  const isTeams = Boolean(g.teamMode && g.teams?.length);
  const teamById = new Map((g.teams || []).map((t) => [t.id, t]));
  const activeTeam = isTeams && active ? teamById.get(active.teamId) : null;
  const myTeam = isTeams && me ? teamById.get(me.teamId) : null;

  // Determine whose timeline & tokens to display in the main dock
  const viewedPlayer = isLocal ? active : me || active;
  const viewedTeam = isTeams ? (isLocal ? activeTeam : myTeam || activeTeam) : null;
  const viewedTimeline = (viewedTeam ? viewedTeam.timeline : viewedPlayer?.timeline) || [];
  const viewedTokens = viewedTeam ? viewedTeam.tokens : viewedPlayer?.tokens || 0;
  const viewedLabel = viewedTeam ? `${viewedTeam.icon} ${viewedTeam.name}` : viewedPlayer?.name || 'Tu Línea';

  // Keep play/pause button synced cleanly with live audio stream status
  if (hitsterAudioUnsub) hitsterAudioUnsub();
  hitsterAudioUnsub = hitsterAudio.subscribe(() => {
    const btn = document.getElementById('btn-hitster-play');
    if (!btn || !g.currentSong) return;
    const st = hitsterAudio.getStatus();
    const isThis = st.songId === g.currentSong.id;
    if (isThis && st.status === 'loading') {
      btn.textContent = '⏳ Cargando canción real...';
    } else if (isThis && st.status === 'playing') {
      const srcTag = st.source === 'itunes' ? 'Apple Music' : st.source === 'deezer' ? 'Deezer' : 'Synth';
      btn.textContent = `⏸️ Pausar Música (${srcTag})`;
    } else if (isThis && st.status === 'paused') {
      btn.textContent = '▶️ Reanudar Canción (30s)';
    } else {
      btn.textContent = '▶️ Escuchar Canción Real (30s)';
    }
  });

  if (g.phase === 'handoff') {
    hitsterAudio.stop();
  }

  // Top Scoreboard: Team Chips in Team Mode, or Player Chips (compact for 7-10 players)
  if (isTeams) {
    playersBar.innerHTML = g.teams
      .map((t) => {
        const isTurnTeam = activeTeam?.id === t.id && g.phase !== 'finished';
        const memberNames = (t.members || []).map((m) => m.name).join(', ');
        return `<div class="player-chip ${isTurnTeam ? 'active-turn' : ''}" style="border-top-color:${t.color};min-width:132px;">
          <div class="chip-top"><span>${t.icon} ${t.name}</span>${isTurnTeam && active ? `<small style="color:#fde047;margin-left:4px;">🎤 ${active.name}</small>` : ''}</div>
          <div class="chip-stats"><span style="color:#e879f9">💿 ${t.timeline.length}/${g.targetCards}</span><span style="color:#fde047">🪙 ${t.tokens}</span></div>
          <div style="font-size:10px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:155px;" title="${memberNames}">${memberNames}</div>
        </div>`;
      })
      .join('');
  } else {
    const compact = g.players.length > 6;
    playersBar.innerHTML = g.players
      .map(
        (p) => `<div class="player-chip ${p.seatIndex === g.turnIndex && g.phase !== 'finished' ? 'active-turn' : ''}" style="border-top-color:${p.color};${compact ? 'padding:4px 7px;min-width:96px;font-size:11px;' : ''}">
          <div class="chip-top"><span>${p.isAI ? '🤖' : isLocal ? '📱' : '👤'} ${p.name}${!isLocal && p.id === me?.id ? ' (Tú)' : ''}</span></div>
          <div class="chip-stats"><span style="color:#e879f9">💿 ${p.timeline.length}/${g.targetCards}</span><span style="color:#fde047">🪙 ${p.tokens}</span></div>
        </div>`
      )
      .join('');
  }

  // Turn Banner
  if (g.phase === 'finished') {
    turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  } else if (g.phase === 'handoff') {
    const teamTxt = activeTeam ? ` · <span style="color:${activeTeam.color}">${activeTeam.icon} ${activeTeam.name}</span>` : '';
    turnBanner.innerHTML = `<strong>📱 ¡Pasa la tablet a ${active?.name}!</strong>${teamTxt} · Pulsa cuando estés listo`;
  } else if (mine) {
    const who = isLocal
      ? `${active?.name}${activeTeam ? ` (${activeTeam.icon} ${activeTeam.name})` : ''}`
      : isTeams && activeTeam
        ? `${activeTeam.icon} ${activeTeam.name} (turno de ${active?.name})`
        : '¡Tu turno';
    turnBanner.innerHTML = `<strong>🎵 ${isLocal ? `Turno de ${who}` : `${who} en Hitster!`}</strong> · Pulsa Escuchar y coloca el temazo en el hueco correcto`;
  } else {
    const teamTxt = activeTeam ? ` (${activeTeam.icon} ${activeTeam.name})` : '';
    turnBanner.innerHTML = `<span>💿 Turno musical de <strong>${active?.name}</strong>${teamTxt}...</span>`;
  }

  const song = g.currentSong;
  const lastRev = g.lastReveal?.song;
  const ytUrl = lastRev ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${lastRev.title} ${lastRev.artist}`)}` : '';
  const modePill = isLocal ? '<span>📱 Local (Tablet)</span>' : '';
  if (g.phase === 'handoff') {
    fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:${activeTeam?.color || active?.color || '#d946ef'};gap:10px;flex-wrap:wrap;">
      ${modePill}
      <span>⏭️ Siguiente turno: <b>${active?.name}</b>${activeTeam ? ` (${activeTeam.icon} ${activeTeam.name})` : ''}</span>
      ${lastRev ? `<span>| Anterior (${g.lastReveal.playerName}): ${g.lastReveal.correct ? '✅' : '❌'} <b>${lastRev.year}</b> ${lastRev.title} <a href="${ytUrl}" target="_blank" rel="noopener" style="color:#f87171;text-decoration:underline;margin-left:4px;">📺 YouTube</a></span>` : ''}
    </div>`;
  } else {
    fujiStatusStrip.innerHTML = song
      ? `<div class="trio-reveal-pill" style="border-color:#d946ef;gap:10px;flex-wrap:wrap;">
          ${modePill}
          <span>🎶 Género: <b>${song.genre}</b></span>
          ${extraUIState.hitsterShowAnswerHint ? `<span>| 🎤 <b>${song.title}</b> (${song.artist})</span>` : '<span>| 🔒 Título y año ocultos</span>'}
          ${lastRev ? `<span>| Anterior: ${g.lastReveal.correct ? '✅' : '❌'} <b>${lastRev.year}</b> ${lastRev.title} <a href="${ytUrl}" target="_blank" rel="noopener" style="color:#f87171;text-decoration:underline;margin-left:4px;">📺 YouTube</a></span>` : ''}
        </div>`
      : '';
  }

  // Action Bar
  if (g.phase === 'handoff') {
    actionBar.classList.remove('hidden');
    const bReady = document.createElement('button');
    bReady.className = 'act-btn act-roll-2';
    bReady.style.cssText = `background:linear-gradient(135deg,${activeTeam?.color || active?.color || '#c026d3'},#2563eb);padding:12px 22px;font-size:15px;font-weight:800;`;
    bReady.textContent = `✋ ¡Ya tengo la tablet! Empezar turno de ${active?.name}`;
    bReady.addEventListener('click', () => {
      extraUIState.hitsterShowAnswerHint = false;
      send({ type: 'hitster_ready_turn' });
    });
    actionBar.appendChild(bReady);
  } else if (g.phase === 'listening' && song) {
    actionBar.classList.remove('hidden');
    const st = hitsterAudio.getStatus();
    const isThis = st.songId === song.id;
    const bPlay = document.createElement('button');
    bPlay.id = 'btn-hitster-play';
    bPlay.className = 'act-btn act-roll-2';
    bPlay.textContent =
      isThis && st.status === 'loading'
        ? '⏳ Cargando canción real...'
        : isThis && st.status === 'playing'
          ? `⏸️ Pausar Música (${st.source === 'itunes' ? 'Apple Music' : st.source === 'deezer' ? 'Deezer' : 'Synth'})`
          : isThis && st.status === 'paused'
            ? '▶️ Reanudar Canción (30s)'
            : '▶️ Escuchar Canción Real (30s)';
    bPlay.addEventListener('click', () => hitsterAudio.toggleSong(song));
    actionBar.appendChild(bPlay);

    const bHint = document.createElement('button');
    bHint.className = 'act-btn act-pass';
    bHint.textContent = extraUIState.hitsterShowAnswerHint ? '🙈 Ocultar Pista' : '🎤 Pista (Título/Artista)';
    bHint.addEventListener('click', () => {
      extraUIState.hitsterShowAnswerHint = !extraUIState.hitsterShowAnswerHint;
      rerender();
    });
    actionBar.appendChild(bHint);

    if (mine && viewedTokens >= 1) {
      const bSkip = document.createElement('button');
      bSkip.className = 'act-btn act-roll-1';
      bSkip.textContent = '🪙 Cambiar Canción (-1 ficha)';
      bSkip.addEventListener('click', () => {
        hitsterAudio.stop();
        extraUIState.hitsterShowAnswerHint = false;
        send({ type: 'hitster_skip' });
      });
      actionBar.appendChild(bSkip);
    }
    if (mine && viewedTokens >= 3) {
      const bBuy = document.createElement('button');
      bBuy.className = 'act-btn act-roll-2';
      bBuy.textContent = '💿 Comprar Disco Directo (-3 fichas)';
      bBuy.addEventListener('click', () => send({ type: 'hitster_buy_card' }));
      actionBar.appendChild(bBuy);
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: `💿 ${viewedLabel} (${viewedTimeline.length}/${g.targetCards})` },
    { id: 'rivals', label: isTeams ? '🤝 Todos los Equipos' : `👥 Todos los Jugadores (${g.players.length})` }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (g.phase === 'handoff' && extraUIState.tab === 'main') {
    const handoffCard = document.createElement('div');
    handoffCard.className = 'mk-card';
    handoffCard.style.cssText = `width:min(520px,95%);border-color:${activeTeam?.color || active?.color || '#d946ef'};padding:14px 18px;text-align:center;`;
    const prevHtml = lastRev
      ? `<div style="margin-bottom:10px;padding:8px 10px;border-radius:10px;background:${g.lastReveal.correct ? 'rgba(34,197,94,0.16)' : 'rgba(239,68,68,0.16)'};border:1px solid ${g.lastReveal.correct ? '#4ade80' : '#f87171'};font-size:12.5px;">
          ${g.lastReveal.correct ? '✅ ¡ACIERTO!' : '❌ ¡FALLÓ!'} <b>${g.lastReveal.playerName}</b>${g.lastReveal.teamName ? ` (${g.lastReveal.teamName})` : ''}:
          <b style="color:#fde047;">${lastRev.year}</b> · ${lastRev.title} — <i>${lastRev.artist}</i>
        </div>`
      : '';
    handoffCard.innerHTML = `
      ${prevHtml}
      <div style="font-size:20px;font-weight:900;color:#f8fafc;margin-bottom:4px;">📱 Pasa la tablet a <span style="color:${activeTeam?.color || active?.color || '#e879f9'}">${active?.name}</span></div>
      ${activeTeam ? `<div style="font-size:13px;color:#e2e8f0;margin-bottom:8px;">${activeTeam.icon} <b>${activeTeam.name}</b> · 💿 ${viewedTimeline.length}/${g.targetCards} discos · 🪙 ${viewedTokens} fichas</div>` : `<div style="font-size:13px;color:#cbd5e1;margin-bottom:8px;">💿 ${viewedTimeline.length}/${g.targetCards} discos · 🪙 ${viewedTokens} fichas</div>`}
      <div style="font-size:12px;color:#94a3b8;">Pulsa el botón verde de arriba cuando ${active?.name} tenga la tablet para desbloquear la siguiente canción.</div>
    `;
    extraDockContent.appendChild(handoffCard);
    return;
  }

  if (extraUIState.tab === 'main') {
    const tl = viewedTimeline;
    for (let slot = 0; slot <= tl.length; slot++) {
      if (mine && g.phase === 'listening') {
        const bSlot = document.createElement('button');
        bSlot.type = 'button';
        bSlot.className = 'kot-die-card clickable kept';
        bSlot.style.width = '92px';
        bSlot.style.borderColor = viewedTeam?.color || '#e879f9';
        const leftY = slot > 0 ? tl[slot - 1].year : '←';
        const rightY = slot < tl.length ? tl[slot].year : '→';
        bSlot.innerHTML = `<div class="kot-die-lock">AQUÍ</div><div class="kot-die-face">➕</div><div class="kot-die-label">${leftY}..${rightY}</div>`;
        bSlot.addEventListener('click', () => {
          hitsterAudio.stop();
          extraUIState.hitsterShowAnswerHint = false;
          send({ type: 'hitster_place', slotIndex: slot });
        });
        extraDockContent.appendChild(bSlot);
      }
      if (slot < tl.length) {
        const s = tl[slot];
        const card = document.createElement('div');
        card.className = 'mk-card';
        card.style.width = '148px';
        card.style.borderColor = viewedTeam?.color || '#d946ef';
        card.innerHTML = `<div class="mk-card-head" style="background:#581c87;justify-content:center;font-size:18px;font-weight:900;color:#fde047;">${s.year}</div>
          <div class="mk-card-body"><div class="mk-card-title">${s.title}</div><div style="font-size:11px;color:#cbd5e1;">${s.artist}</div></div>`;
        extraDockContent.appendChild(card);
      }
    }
  } else if (isTeams) {
    for (const t of g.teams) {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.width = '235px';
      box.style.borderColor = t.color;
      const membersStr = (t.members || []).map((m) => m.name).join(', ');
      box.innerHTML = `<div class="mk-card-head" style="background:#1e1b4b;"><span>${t.icon} ${t.name}</span><span>💿 ${t.timeline.length}/${g.targetCards} · 🪙${t.tokens}</span></div>
        <div class="mk-card-body" style="font-size:11.5px;color:#cbd5e1;">
          <div style="margin-bottom:4px;color:#94a3b8;">👥 ${membersStr}</div>
          <div style="color:#e9d5ff;">${t.timeline.map((s) => `<b>${s.year}</b>`).join(' → ')}</div>
        </div>`;
      extraDockContent.appendChild(box);
    }
  } else {
    for (const p of g.players) {
      const box = document.createElement('div');
      box.className = 'mk-card';
      box.style.width = '210px';
      box.style.borderColor = p.color;
      box.innerHTML = `<div class="mk-card-head" style="background:#1e1b4b;"><span>${p.name}</span><span>💿 ${p.timeline.length}/${g.targetCards}</span></div>
        <div class="mk-card-body" style="font-size:12px;color:#e9d5ff;">${p.timeline.map((s) => `<b>${s.year}</b>`).join(' → ')}</div>`;
      extraDockContent.appendChild(box);
    }
  }
}

// =========================================================================
// 7. INCÓMODOS INVITADOS (AWKWARD GUESTS)
// =========================================================================
function renderAwkwardGuests(g, me, mine, els, send, _toast, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  playersBar.innerHTML = g.players
    .map(
      (p) => `<div class="player-chip ${p.seatIndex === g.turnIndex && g.phase !== 'finished' ? 'active-turn' : ''}" style="border-top-color:${p.color};opacity:${p.eliminated ? 0.4 : 1}">
        <div class="chip-top"><span>🔎 ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats"><span>📋 ${p.cluesCount} pistas</span><span>${p.eliminated ? '❌ Fuera' : '🕵️ Activo'}</span></div>
      </div>`
    )
    .join('');

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? `<strong>🔎 ¡Tu turno de Detective!</strong> · Investiga pistas (Sospechosos / Armas / Motivos) o Resuelve el Crimen`
        : `<span>🕵️ Investigando: <strong>${active?.name}</strong>...</span>`;

  const room = GUESTS_ROOMS.find((r) => r.id === g.crimeRoomId);
  const elim = g.myEliminated || { suspect: [], weapon: [], motive: [] };
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#f43f5e;gap:10px;">
    <span>🩸 Escena: <b>${room?.name || 'Despacho'}</b></span>
    <span>| Descartados: 👤 ${elim.suspect.length}/5 · 🗡️ ${elim.weapon.length}/5 · 💡 ${elim.motive.length}/5</span>
  </div>`;

  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    for (const [topic, label] of [
      ['suspect', '👤 Investigar Sospechosos'],
      ['weapon', '🗡️ Investigar Armas'],
      ['motive', '💡 Investigar Motivos']
    ]) {
      const b = document.createElement('button');
      b.className = 'act-btn act-roll-1';
      b.textContent = label;
      b.addEventListener('click', () => {
        const rival = g.players.find((p) => p.id !== me.id);
        send({ type: 'guests_investigate', topic, targetSeat: rival ? rival.seatIndex : -1 });
      });
      actionBar.appendChild(b);
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: '📓 Cuaderno de Deducción' },
    { id: 'clues', label: `📋 Mis Pistas (${(g.myClues || []).length})` },
    { id: 'solve', label: '⚖️ Acusar y Resolver' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'main') {
    const roomArt = room ? getGameArtUrl('guests', getGuestsArtKey('r', room.id)) : null;
    if (room && roomArt) {
      const sceneCard = document.createElement('div');
      sceneCard.className = 'mk-card';
      sceneCard.style.width = '186px';
      sceneCard.style.borderColor = '#f43f5e';
      sceneCard.innerHTML = `<div class="mk-card-head" style="background:#4c0519;"><span>🩸 Escena</span><span>Mansión</span></div>
        ${cardArtHtml(roomArt, room.name, '#f43f5e', true)}
        <div class="mk-card-body"><div class="mk-card-title">${room.name}</div><div class="mk-card-desc">Lugar del crimen en la Mansión Walton.</div></div>`;
      attachArtZoom(sceneCard, openCardPreview, {
        badge: 'INCÓMODOS INVITADOS · ESCENA DEL CRIMEN',
        pill: '🩸',
        title: room.name,
        desc: 'Escena principal del crimen en la Mansión Walton.',
        footerLeft: 'Estancia de la Mansión',
        artUrl: roomArt,
        accent: '#f43f5e',
        bg: '#4c0519',
        emoji: '🩸'
      });
      extraDockContent.appendChild(sceneCard);
    }

    const colBox = (title, items, elimArr, artPrefix = null) => {
      const set = new Set(elimArr || []);
      const card = document.createElement('div');
      card.className = 'mk-card';
      card.style.width = artPrefix ? '248px' : '225px';
      card.style.borderColor = '#f43f5e';
      card.innerHTML = `<div class="mk-card-head" style="background:#4c0519;"><span>${title}</span><span>${items.length - set.size} posibles</span></div>
        <div class="mk-card-body" style="text-align:left;font-size:12px;"></div>`;
      const bodyEl = card.querySelector('.mk-card-body');
      for (const it of items) {
        const out = set.has(it.id);
        const aUrl = artPrefix ? getGameArtUrl('guests', getGuestsArtKey(artPrefix, it.id)) : null;
        const row = document.createElement('div');
        row.style.cssText = `display:flex;align-items:center;gap:7px;margin-top:4px;opacity:${out ? 0.38 : 1};text-decoration:${out ? 'line-through' : 'none'};color:${out ? '#94a3b8' : '#fef08a'};cursor:${aUrl ? 'pointer' : 'default'};`;
        row.innerHTML = `${aUrl ? `<img src="${aUrl}" alt="${it.name}" style="width:36px;height:24px;object-fit:cover;border-radius:4px;border:1px solid rgba(244,63,94,0.55);flex-shrink:0;" />` : ''}<span>${it.emoji} ${it.name}</span>`;
        if (aUrl && openCardPreview) {
          row.title = 'Toca para ampliar';
          row.addEventListener('click', () =>
            openCardPreview({
              badge: `INCÓMODOS INVITADOS · ${title.toUpperCase()}`,
              pill: it.emoji,
              title: it.name,
              desc: it.role || (out ? 'Descartado en tu cuaderno.' : 'Aún posible en tu investigación.'),
              footerLeft: out ? '❌ Descartado' : '🔎 Posible',
              artUrl: aUrl,
              accent: '#f43f5e',
              bg: '#4c0519',
              emoji: it.emoji
            })
          );
        }
        bodyEl.appendChild(row);
      }
      return card;
    };
    extraDockContent.append(
      colBox('👤 Sospechosos', GUESTS_SUSPECTS, elim.suspect, 's'),
      colBox('🗡️ Armas', GUESTS_WEAPONS, elim.weapon, 'w'),
      colBox('💡 Motivos', GUESTS_MOTIVES, elim.motive, null)
    );
  } else if (extraUIState.tab === 'clues') {
    for (const c of g.myClues || []) {
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.width = '215px';
      el.style.borderColor = '#f43f5e';
      el.innerHTML = `<div class="mk-card-head" style="background:#3f0d1e;"><span>${c.icon} ${c.title}</span><span>★${c.value}</span></div>
        <div class="mk-card-body" style="font-size:11.5px;color:#e2e8f0;text-align:left;">${c.text}</div>`;
      extraDockContent.appendChild(el);
    }
  } else {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px;width:100%;';
    const makeSel = (label, items, key) => {
      const box = document.createElement('label');
      box.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;';
      box.innerHTML = `<span>${label}</span>`;
      const sel = document.createElement('select');
      sel.style.cssText = 'padding:8px;border-radius:10px;background:#0f172a;color:#fff;border:1px solid #f43f5e;';
      for (const it of items) {
        const opt = document.createElement('option');
        opt.value = it.id;
        opt.textContent = `${it.emoji} ${it.name}`;
        if (extraUIState[key] === it.id) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        extraUIState[key] = sel.value;
        extraUIState.guestsConfirmArmedAt = 0;
        rerender();
      });
      box.appendChild(sel);
      return box;
    };
    wrap.append(
      makeSel('Asesino', GUESTS_SUSPECTS, 'guestsKiller'),
      makeSel('Arma', GUESTS_WEAPONS, 'guestsWeapon'),
      makeSel('Móvil', GUESTS_MOTIVES, 'guestsMotive')
    );
    const isArmed = Boolean(extraUIState.guestsConfirmArmedAt && Date.now() - extraUIState.guestsConfirmArmedAt < 4500);
    const bAcc = document.createElement('button');
    bAcc.className = `act-btn act-roll-2 ${isArmed ? 'confirm-armed' : ''}`;
    bAcc.disabled = !mine || g.phase !== 'playing' || Boolean(g.isSpectator);
    bAcc.textContent = isArmed ? '⚠️ CONFIRMAR ACUSACIÓN FINAL (2/2)' : '⚖️ ¡RESOLVER EL CRIMEN!';
    bAcc.addEventListener('click', () => {
      const stillArmed = extraUIState.guestsConfirmArmedAt && Date.now() - extraUIState.guestsConfirmArmedAt < 4500;
      if (!stillArmed) {
        const armedStamp = Date.now();
        extraUIState.guestsConfirmArmedAt = armedStamp;
        rerender();
        setTimeout(() => {
          if (extraUIState.guestsConfirmArmedAt === armedStamp) {
            extraUIState.guestsConfirmArmedAt = 0;
            rerender();
          }
        }, 4600);
        return;
      }
      extraUIState.guestsConfirmArmedAt = 0;
      send({
        type: 'guests_solve',
        killerId: extraUIState.guestsKiller,
        weaponId: extraUIState.guestsWeapon,
        motiveId: extraUIState.guestsMotive
      });
    });
    wrap.appendChild(bAcc);
    extraDockContent.appendChild(wrap);
  }
}

// =========================================================================
// 8. SPLENDOR
// =========================================================================
function renderSplendor(g, me, mine, els, send, _toast, setTabs, rerender, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const active = g.players[g.turnIndex];

  playersBar.innerHTML = g.players
    .map(
      (p) => `<div class="player-chip ${p.seatIndex === g.turnIndex && g.phase !== 'finished' ? 'active-turn' : ''}" style="border-top-color:${p.color}">
        <div class="chip-top"><span>${p.isAI ? '🤖' : '👤'} ${p.name}${p.id === me?.id ? ' (Tú)' : ''}</span></div>
        <div class="chip-stats">
          <span style="color:#fde047">👑 ${p.vp}/${g.targetVP}</span>
          <span>🃏 ${p.cardsCount}</span>
          <span>🪙 ${p.tokens?.gold || 0}</span>
        </div>
      </div>`
    )
    .join('');

  turnBanner.innerHTML =
    g.phase === 'finished'
      ? `<strong>🏆 ${g.winReason}</strong>`
      : mine
        ? `<strong>💎 ¡Tu turno en Splendor!</strong> · Coge 3 gemas distintas (o 2 iguales), compra una carta o reserva (+1🪙)`
        : `<span>💎 Turno de <strong>${active?.name}</strong>...</span>`;

  const myGemsStr = [...SPLENDOR_COLOR_IDS, 'gold']
    .map((c) => `${SPLENDOR_GEMS[c].emoji}${me?.tokens?.[c] || 0}${me?.bonuses?.[c] ? `(+${me.bonuses[c]})` : ''}`)
    .join(' ');
  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:#3b82f6;gap:10px;">
    <span>Tus gemas (+minas): <b>${myGemsStr}</b></span>
  </div>`;

  // Gem taking controls in Action Bar
  if (mine && g.phase === 'playing') {
    actionBar.classList.remove('hidden');
    for (const col of SPLENDOR_COLOR_IDS) {
      const bankAmt = g.bank?.[col] || 0;
      const selCount = extraUIState.splendorSelectedGems.filter((x) => x === col).length;
      const b = document.createElement('button');
      b.className = `act-btn ${selCount > 0 ? 'act-roll-2' : 'act-pass'}`;
      b.disabled = bankAmt <= 0;
      b.textContent = `${SPLENDOR_GEMS[col].emoji} ${bankAmt}${selCount ? ` [×${selCount}]` : ''}`;
      b.addEventListener('click', () => {
        const arr = extraUIState.splendorSelectedGems;
        if (arr.includes(col)) {
          if (arr.length === 1 && bankAmt >= 4) arr.push(col); // take 2 of same!
          else extraUIState.splendorSelectedGems = arr.filter((x) => x !== col);
        } else if (arr.length < 3 && !(arr.length === 2 && arr[0] === arr[1])) {
          arr.push(col);
        }
        rerender();
      });
      actionBar.appendChild(b);
    }
    if (extraUIState.splendorSelectedGems.length > 0) {
      const bTake = document.createElement('button');
      bTake.className = 'act-btn act-roll-1';
      bTake.textContent = `✅ Coger (${extraUIState.splendorSelectedGems.map((c) => SPLENDOR_GEMS[c].emoji).join('')})`;
      bTake.addEventListener('click', () => {
        send({ type: 'splendor_take_gems', colors: [...extraUIState.splendorSelectedGems] });
        extraUIState.splendorSelectedGems = [];
      });
      actionBar.appendChild(bTake);
    }
  } else {
    actionBar.classList.add('hidden');
  }

  setTabs([
    { id: 'main', label: '💎 Nivel 1 (Básicas)' },
    { id: 't2', label: '🔷 Nivel 2 (Medias)' },
    { id: 't3', label: '👑 Nivel 3 (Lujo)' },
    { id: 'nobles', label: `⚜️ Nobles & Reservadas (${me?.reserved?.length || 0})` }
  ]);
  if (extraUIState.dockCollapsed) return;

  const canAfford = (card) => {
    let gold = 0;
    for (const [col, req] of Object.entries(card.cost || {})) {
      const eff = Math.max(0, req - (me?.bonuses?.[col] || 0));
      gold += Math.max(0, eff - (me?.tokens?.[col] || 0));
    }
    return gold <= (me?.tokens?.gold || 0);
  };

  if (extraUIState.tab === 'nobles') {
    for (const n of g.nobles || []) {
      const reqStr = Object.entries(n.req).map(([c, v]) => `${SPLENDOR_GEMS[c].emoji}${v}`).join(' ');
      const nArtUrl = getGameArtUrl('splendor', n.id);
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.width = '188px';
      el.style.borderColor = '#facc15';
      el.innerHTML = `<div class="mk-card-head" style="background:#713f12;"><span>${n.icon} Noble</span><span style="color:#fde047">+${n.vp}⭐</span></div>
        ${cardArtHtml(nArtUrl, n.name, '#facc15', true)}
        <div class="mk-card-body"><div class="mk-card-title">${n.name}</div><div style="font-size:12px;margin-top:4px;">Req. Minas: ${reqStr}</div></div>`;
      attachArtZoom(el, openCardPreview, {
        badge: 'SPLENDOR · NOBLE DEL RENACIMIENTO',
        pill: `+${n.vp}⭐`,
        title: `${n.icon} ${n.name}`,
        desc: `Te visita automáticamente al final de tu turno si posees estas minas: ${reqStr}.`,
        footerLeft: '⚜️ Mecenas Real',
        artUrl: nArtUrl,
        accent: '#facc15',
        bg: '#422006',
        emoji: n.icon
      });
      extraDockContent.appendChild(el);
    }
    for (const c of me?.reserved || []) {
      const aff = mine && canAfford(c);
      const costStr = Object.entries(c.cost).map(([k, v]) => `${SPLENDOR_GEMS[k].emoji}${v}`).join(' ');
      const rArtUrl = getGameArtUrl('splendor', getSplendorCardArtKey(c));
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `mk-card ${aff ? 'can-buy' : ''}`;
      el.style.width = '178px';
      el.style.borderColor = '#38bdf8';
      el.innerHTML = `<div class="mk-card-head" style="background:#1e3a8a;"><span>🔖 Reservada</span><span>${SPLENDOR_GEMS[c.bonus].emoji} +${c.vp}⭐</span></div>
        ${cardArtHtml(rArtUrl, `Nivel ${c.tier}`, '#38bdf8', true)}
        <div class="mk-card-body"><div style="font-size:12px;">Coste: ${costStr}</div><div class="mk-card-foot" style="color:${aff ? '#4ade80' : '#94a3b8'}">${aff ? '💎 Comprar ahora' : 'Reservada'}</div></div>`;
      attachArtZoom(el, openCardPreview, {
        badge: `SPLENDOR · RESERVADA NIVEL ${c.tier}`,
        pill: c.vp ? `+${c.vp}⭐` : 'Mina',
        title: `${SPLENDOR_GEMS[c.bonus].emoji} ${SPLENDOR_GEMS[c.bonus].name}`,
        desc: `Coste: ${costStr}. Otorga descuento permanente de ${SPLENDOR_GEMS[c.bonus].name}.`,
        footerLeft: '🔖 Carta Reservada',
        artUrl: rArtUrl,
        accent: '#38bdf8',
        bg: SPLENDOR_GEMS[c.bonus].bg,
        emoji: SPLENDOR_GEMS[c.bonus].emoji
      });
      if (aff) el.addEventListener('click', () => send({ type: 'splendor_buy', tier: c.tier, indexOrUid: c.uid, fromReserved: true }));
      extraDockContent.appendChild(el);
    }
  } else {
    const tier = extraUIState.tab === 't3' ? 3 : extraUIState.tab === 't2' ? 2 : 1;
    (g.rows?.[tier] || []).forEach((c, idx) => {
      const aff = mine && canAfford(c);
      const gDef = SPLENDOR_GEMS[c.bonus];
      const spArtUrl = getGameArtUrl('splendor', getSplendorCardArtKey(c));
      const costStr = Object.entries(c.cost).map(([k, v]) => `${SPLENDOR_GEMS[k].emoji}${v}`).join(' ');
      const el = document.createElement('div');
      el.className = `mk-card ${aff ? 'can-buy' : ''}`;
      el.style.width = '186px';
      el.style.borderColor = aff ? '#4ade80' : gDef.hex;
      el.innerHTML = `
        <div class="mk-card-head" style="background:${gDef.bg};">
          <span>${gDef.emoji} ${gDef.name}</span>
          <span style="color:#fde047;font-weight:800;">${c.vp ? `+${c.vp}⭐` : 'Mina'}</span>
        </div>
        ${cardArtHtml(spArtUrl, `${gDef.name} Nivel ${tier}`, gDef.hex, true)}
        <div class="mk-card-body">
          <div style="font-size:12.5px;font-weight:700;">Coste: ${costStr}</div>
          <div style="display:flex;gap:5px;margin-top:8px;"></div>
        </div>
      `;
      attachArtZoom(el, openCardPreview, {
        badge: `SPLENDOR · NIVEL ${tier}`,
        pill: c.vp ? `+${c.vp}⭐` : 'Mina',
        title: `${gDef.emoji} ${gDef.name}`,
        desc: `Coste: ${costStr}. Añade una gema permanente de ${gDef.name} a tu taller.`,
        footerLeft: `Nivel ${tier}`,
        artUrl: spArtUrl,
        accent: gDef.hex,
        bg: gDef.bg,
        emoji: gDef.emoji
      });
      const row = el.querySelector('.mk-card-body > div:last-child');
      if (mine) {
        if (aff) {
          const bBuy = document.createElement('button');
          bBuy.className = 'btn-accent';
          bBuy.style.cssText = 'flex:1;padding:5px;font-size:11px;';
          bBuy.textContent = '💎 Comprar';
          bBuy.addEventListener('click', () => send({ type: 'splendor_buy', tier, indexOrUid: idx, fromReserved: false }));
          row.appendChild(bBuy);
        }
        if ((me?.reserved?.length || 0) < 3) {
          const bRes = document.createElement('button');
          bRes.className = 'btn-secondary';
          bRes.style.cssText = 'padding:5px 8px;font-size:11px;';
          bRes.textContent = '🔖 +🪙';
          bRes.addEventListener('click', () => send({ type: 'splendor_reserve', tier, index: idx }));
          row.appendChild(bRes);
        }
      }
      extraDockContent.appendChild(el);
    });
  }
}

// =========================================================================
// 9. CÓDIGO SECRETO (CODENAMES: PALABRAS 5×5 & IMÁGENES 5×4)
// =========================================================================
function renderCodenames(g, me, els, send, _toast, setTabs, openCardPreview) {
  const { playersBar, turnBanner, fujiStatusStrip, actionBar, extraDockContent } = els;
  const isMyTeamTurn = g.activeTeam === g.myTeam && g.phase !== 'finished';
  const iAmSpymaster = g.myRole === 'spymaster';
  const isPics = g.mode === 'pictures';

  playersBar.innerHTML = `
    <div class="player-chip ${g.activeTeam === 'red' ? 'active-turn' : ''}" style="border-top-color:#ef4444;">
      <div class="chip-top"><span>🔴 EQUIPO ROJO</span></div>
      <div class="chip-stats"><span style="color:#fca5a5">Restan: ${g.redLeft}</span></div>
    </div>
    <div class="player-chip ${g.activeTeam === 'blue' ? 'active-turn' : ''}" style="border-top-color:#3b82f6;">
      <div class="chip-top"><span>🔵 EQUIPO AZUL</span></div>
      <div class="chip-stats"><span style="color:#93c5fd">Restan: ${g.blueLeft}</span></div>
    </div>
    <div class="player-chip" style="border-top-color:${g.myTeam === 'red' ? '#ef4444' : '#3b82f6'};">
      <div class="chip-top"><span>🎭 Tú: ${g.myTeam === 'red' ? '🔴 Rojo' : '🔵 Azul'}</span></div>
      <div class="chip-stats"><span>${iAmSpymaster ? '👁️ Jefe de Espías' : '🕵️ Agente'}</span></div>
    </div>
  `;

  if (g.phase === 'finished') {
    turnBanner.innerHTML = `<strong>🏆 ${g.winReason}</strong>`;
  } else if (g.phase === 'clue') {
    turnBanner.innerHTML =
      isMyTeamTurn && iAmSpymaster
        ? `<strong>👁️ ¡Da una pista a tu Equipo ${g.activeTeam === 'red' ? 'Rojo' : 'Azul'}!</strong>`
        : `<span>⏳ Jefe de Espías ${g.activeTeam === 'red' ? '🔴 Rojo' : '🔵 Azul'} pensando pista...</span>`;
  } else {
    turnBanner.innerHTML = `<strong>💬 PISTA ${g.activeTeam === 'red' ? '🔴' : '🔵'}: "${g.currentClue?.word}" · ${g.currentClue?.count}</strong> (intentos restantes: ${g.currentClue?.guessesLeft})`;
  }

  fujiStatusStrip.innerHTML = `<div class="trio-reveal-pill" style="border-color:${g.activeTeam === 'red' ? '#ef4444' : '#3b82f6'};gap:10px;flex-wrap:wrap;">
    <span>${isPics ? '🖼️ Modo Imágenes (5×4)' : '📝 Modo Palabras (5×5)'}</span>
    <span>|</span>
    <span>${iAmSpymaster ? '👁️ Ves la clave secreta de colores' : isPics ? '🕵️ Toca una imagen en el tablero 3D o abajo (🔍 para ampliar)' : '🕵️ Toca una palabra en el tablero 3D o abajo'}</span>
  </div>`;

  actionBar.classList.remove('hidden');
  if (g.phase === 'guess' && isMyTeamTurn && !iAmSpymaster) {
    const bPass = document.createElement('button');
    bPass.className = 'act-btn act-pass';
    bPass.textContent = '⏭️ Plantar Turno';
    bPass.addEventListener('click', () => send({ type: 'codenames_end' }));
    actionBar.appendChild(bPass);
  }
  const bSwap = document.createElement('button');
  bSwap.className = 'act-btn act-roll-1';
  bSwap.textContent = iAmSpymaster ? '🕵️ Cambiar a Agente' : '👁️ Cambiar a Jefe de Espías';
  bSwap.addEventListener('click', () => send({ type: 'codenames_toggle_role' }));
  actionBar.appendChild(bSwap);

  setTabs([
    { id: 'main', label: isPics ? '🖼️ Tablero 5×4 (20 Imágenes)' : '🕵️ Tablero 5×5 (25 Palabras)' },
    { id: 'clue', label: '💬 Dar Pista (Jefe de Espías)' }
  ]);
  if (extraUIState.dockCollapsed) return;

  if (extraUIState.tab === 'clue') {
    const form = document.createElement('div');
    form.style.cssText = 'display:flex;gap:8px;align-items:center;padding:10px;width:100%;flex-wrap:wrap;';
    form.innerHTML = `
      <input id="cod-clue-word" type="text" maxlength="20" placeholder="PALABRA PISTA (ej. MAR)" value="${extraUIState.codenamesClueWord}" style="flex:1;min-width:150px;padding:9px 12px;border-radius:10px;background:#0f172a;color:#fff;border:1px solid #38bdf8;" />
      <input id="cod-clue-num" type="number" min="1" max="9" value="${extraUIState.codenamesClueCount}" style="width:68px;padding:9px;border-radius:10px;background:#0f172a;color:#fff;border:1px solid #38bdf8;" />
    `;
    const bSend = document.createElement('button');
    bSend.className = 'act-btn act-roll-2';
    bSend.disabled = !(g.phase === 'clue' && isMyTeamTurn && iAmSpymaster && !g.isSpectator);
    bSend.textContent = '📤 Enviar Pista';
    bSend.addEventListener('click', () => {
      const w = form.querySelector('#cod-clue-word').value.trim();
      const n = Number(form.querySelector('#cod-clue-num').value) || 1;
      send({ type: 'codenames_clue', word: w, count: n });
    });
    form.appendChild(bSend);
    extraDockContent.appendChild(form);
  } else {
    const grid = document.createElement('div');
    grid.style.cssText = isPics
      ? 'display:grid;grid-template-columns:repeat(5,minmax(122px,1fr));gap:6px;width:100%;padding:4px;'
      : 'display:grid;grid-template-columns:repeat(5,minmax(108px,1fr));gap:6px;width:100%;padding:4px;';
    const canGuess = !g.isSpectator && g.phase === 'guess' && isMyTeamTurn && !iAmSpymaster;
    const handleCodenamesTap = (c) => {
      const now = Date.now();
      const stillArmed = extraUIState.codenamesArmedIdx === c.index && now - extraUIState.codenamesArmedAt < 4500;
      if (!stillArmed) {
        extraUIState.codenamesArmedIdx = c.index;
        extraUIState.codenamesArmedAt = now;
        rerender();
        setTimeout(() => {
          if (extraUIState.codenamesArmedIdx === c.index && extraUIState.codenamesArmedAt === now) {
            extraUIState.codenamesArmedIdx = null;
            extraUIState.codenamesArmedAt = 0;
            rerender();
          }
        }, 4600);
        return;
      }
      extraUIState.codenamesArmedIdx = null;
      extraUIState.codenamesArmedAt = 0;
      send({ type: 'codenames_guess', cardIndex: c.index });
    };
    const bgMap = {
      red: '#7f1d1d',
      blue: '#1e3a8a',
      neutral: '#57534e',
      assassin: '#09090b',
      hidden: '#1e293b'
    };
    const bdMap = {
      red: '#ef4444',
      blue: '#3b82f6',
      neutral: '#a8a29e',
      assassin: '#f43f5e',
      hidden: 'rgba(148,163,184,0.35)'
    };
    const badgeEmoji = { red: '🔴', blue: '🔵', neutral: '🟡', assassin: '☠️', hidden: '' };

    for (const c of g.board || []) {
      const isArmed =
        canGuess &&
        !c.revealed &&
        extraUIState.codenamesArmedIdx === c.index &&
        Date.now() - extraUIState.codenamesArmedAt < 4500;
      if (isPics && c.artId) {
        const artUrl = getGameArtUrl('codenames', c.artId);
        const cardEl = document.createElement('div');
        if (isArmed) cardEl.className = 'confirm-armed';
        cardEl.style.cssText = `position:relative;border-radius:10px;overflow:hidden;border:3px solid ${bdMap[c.team]};background:${bgMap[c.team]};cursor:${canGuess && !c.revealed ? 'pointer' : 'default'};height:84px;box-shadow:0 3px 10px rgba(0,0,0,0.4);`;
        cardEl.innerHTML = `
          ${artUrl ? `<img src="${artUrl}" alt="Imagen ${c.word}" style="width:100%;height:100%;object-fit:cover;display:block;opacity:${c.revealed ? 0.36 : 1};" loading="lazy" />` : ''}
          <span style="position:absolute;top:3px;left:4px;background:rgba(15,23,42,0.86);color:#f8fafc;border:1px solid ${bdMap[c.team]};border-radius:6px;padding:1px 5px;font-size:10px;font-weight:800;">${c.word}${c.team !== 'hidden' ? ` ${badgeEmoji[c.team]}` : ''}</span>
          ${c.revealed ? `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;text-align:center;font-weight:900;font-size:11px;color:#fff;text-shadow:0 2px 6px #000;"><span>${badgeEmoji[c.team]} ${c.team === 'red' ? 'ROJO' : c.team === 'blue' ? 'AZUL' : c.team === 'assassin' ? 'ASESINO' : 'CIVIL'}</span>${c.label ? `<span style="font-size:9.5px;font-weight:700;opacity:0.9;">${c.label}</span>` : ''}</div>` : ''}
          ${isArmed ? `<div class="cn-confirm-badge"><span>⚠️ CONFIRMAR</span><span>Toca otra vez</span></div>` : ''}
          ${artUrl ? `<button type="button" data-art-zoom="1" title="Ampliar imagen" style="position:absolute;top:3px;right:3px;z-index:7;width:22px;height:22px;border-radius:6px;border:1px solid rgba(255,255,255,0.4);background:rgba(15,23,42,0.82);color:#fff;font-size:11px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;">🔍</button>` : ''}
        `;
        attachArtZoom(cardEl, openCardPreview, {
          badge: `CÓDIGO SECRETO · IMAGEN ${c.word}`,
          pill: c.team !== 'hidden' ? `${badgeEmoji[c.team]} ${c.team.toUpperCase()}` : '🖼️',
          title: c.label ? `${c.word} · ${c.label}` : `Imagen ${c.word}`,
          desc: c.revealed
            ? `Revelada: ${c.team === 'red' ? 'Agente Rojo' : c.team === 'blue' ? 'Agente Azul' : c.team === 'assassin' ? 'Asesino' : 'Transeúnte inocente'}.`
            : 'Observa todos los detalles de la ilustración para conectarla con la pista del Jefe de Espías.',
          footerLeft: '🕵️ Código Secreto: Imágenes',
          artUrl,
          accent: bdMap[c.team],
          bg: bgMap[c.team],
          emoji: '🖼️'
        });
        if (canGuess && !c.revealed) {
          cardEl.addEventListener('click', () => handleCodenamesTap(c));
        }
        grid.appendChild(cardEl);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        if (isArmed) btn.className = 'confirm-armed';
        btn.style.cssText = `position:relative;padding:8px 5px;border-radius:10px;border:2px solid ${bdMap[c.team]};background:${bgMap[c.team]};color:#fff;font-size:11px;font-weight:800;cursor:${canGuess && !c.revealed ? 'pointer' : 'default'};opacity:${c.revealed ? 0.58 : 1};`;
        btn.textContent = isArmed ? `⚠️ Confirmar: ${c.word}` : `${c.revealed ? `${badgeEmoji[c.team]} ` : ''}${c.word}`;
        if (canGuess && !c.revealed) {
          btn.addEventListener('click', () => handleCodenamesTap(c));
        }
        grid.appendChild(btn);
      }
    }
    extraDockContent.appendChild(grid);
  }
}

/**
 * Helper to render the Munchkin Expansions Checklist inside Lobby OR Waiting Room!
 */
export function renderMunchkinExpansionsPicker(container, selectedIds, onToggle, readOnly = false) {
  container.innerHTML = '';
  const selectedSet = new Set(selectedIds || []);

  if (!readOnly) {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;';
    const bAll = document.createElement('button');
    bAll.type = 'button';
    bAll.className = 'var-btn';
    bAll.style.cssText = 'padding:5px 8px;font-size:11px;';
    bAll.textContent = '✅ Todas (8 expansiones)';
    bAll.addEventListener('click', () => onToggle(MUNCHKIN_EXPANSIONS.map((e) => e.id)));

    const bNone = document.createElement('button');
    bNone.type = 'button';
    bNone.className = 'var-btn';
    bNone.style.cssText = 'padding:5px 8px;font-size:11px;';
    bNone.textContent = '📦 Solo Base';
    bNone.addEventListener('click', () => onToggle([]));

    bar.append(bAll, bNone);
    container.appendChild(bar);
  }

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:6px;max-height:155px;overflow-y:auto;';
  for (const exp of MUNCHKIN_EXPANSIONS) {
    const active = selectedSet.has(exp.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `var-btn ${active ? 'active' : ''}`;
    btn.style.cssText = 'text-align:left;padding:6px 8px;font-size:11.5px;display:flex;align-items:center;gap:6px;';
    btn.disabled = readOnly;
    btn.title = exp.desc;
    btn.innerHTML = `<span>${active ? '☑️' : '⬜'}</span><span>${exp.icon} ${exp.name}</span>`;
    if (!readOnly) {
      btn.addEventListener('click', () => {
        const next = new Set(selectedSet);
        if (next.has(exp.id)) next.delete(exp.id);
        else next.add(exp.id);
        onToggle(Array.from(next));
      });
    }
    grid.appendChild(btn);
  }
  container.appendChild(grid);
}

/**
 * Helper to render the Hitster Thematic Song Packs Checklist inside Lobby OR Waiting Room!
 */
export function renderHitsterPacksPicker(container, selectedIds, onToggle, readOnly = false) {
  container.innerHTML = '';
  const selectedSet = new Set(selectedIds && selectedIds.length > 0 ? selectedIds : HITSTER_PACKS.map((p) => p.id));
  const countByPack = {};
  for (const s of HITSTER_SONGS) countByPack[s.pack] = (countByPack[s.pack] || 0) + 1;
  const activeTotal = HITSTER_SONGS.filter((s) => selectedSet.has(s.pack)).length;

  if (!readOnly) {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;align-items:center;';
    const makeQuick = (label, ids) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'var-btn';
      b.style.cssText = 'padding:5px 8px;font-size:11px;';
      b.textContent = label;
      b.addEventListener('click', () => onToggle(ids));
      return b;
    };
    bar.append(
      makeQuick(`✅ Todos (${HITSTER_SONGS.length})`, HITSTER_PACKS.map((p) => p.id)),
      makeQuick(`⚔️ Metal Total`, ['rock', 'power_metal', 'symphonic_metal']),
      makeQuick(`🏁 Ska & Reggae`, ['ska', 'reggae']),
      makeQuick(`🏰 Disney V.O. (${countByPack.disney || 0})`, ['disney']),
      makeQuick(`✨ Disney Castellano (${countByPack.disney_es || 0})`, ['disney_es']),
      makeQuick(`🇪🇸 Solo Español (${countByPack.spanish || 0})`, ['spanish']),
      makeQuick(`🎬 Cine + Anime`, ['soundtracks', 'anime_gaming'])
    );
    const badge = document.createElement('span');
    badge.style.cssText = 'margin-left:auto;font-size:11px;color:#e879f9;font-weight:700;';
    badge.textContent = `🎵 ${activeTotal} canciones`;
    bar.appendChild(badge);
    container.appendChild(bar);
  }

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:6px;max-height:220px;overflow-y:auto;';
  for (const pack of HITSTER_PACKS) {
    const active = selectedSet.has(pack.id);
    const cnt = countByPack[pack.id] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `var-btn ${active ? 'active' : ''}`;
    btn.style.cssText = 'text-align:left;padding:6px 8px;font-size:11.5px;display:flex;align-items:center;justify-content:space-between;gap:5px;';
    btn.disabled = readOnly;
    btn.title = pack.desc;
    btn.innerHTML = `<span>${active ? '☑️' : '⬜'} ${pack.icon} ${pack.name}</span><small style="opacity:0.75">${cnt}</small>`;
    if (!readOnly) {
      btn.addEventListener('click', () => {
        const next = new Set(selectedSet);
        if (next.has(pack.id)) {
          if (next.size <= 1) return; // keep at least 1 pack active
          next.delete(pack.id);
        } else {
          next.add(pack.id);
        }
        onToggle(Array.from(next));
      });
    }
    grid.appendChild(btn);
  }
  container.appendChild(grid);
}

export const HITSTER_DEFAULT_TEAMS = [
  { id: 'team-0', name: 'Equipo Rojo', icon: '🔴', color: '#ef4444' },
  { id: 'team-1', name: 'Equipo Azul', icon: '🔵', color: '#38bdf8' },
  { id: 'team-2', name: 'Equipo Verde', icon: '🟢', color: '#22c55e' },
  { id: 'team-3', name: 'Equipo Oro', icon: '🟡', color: '#eab308' },
  { id: 'team-4', name: 'Equipo Morado', icon: '🟣', color: '#a855f7' }
];

export function createDefaultHitsterConfig(firstPlayerName = 'Jugador 1') {
  return {
    playMode: 'online', // 'online' | 'local'
    targetPlayers: 4, // 2..10
    teamMode: false,
    teamCount: 2, // 2..5
    teams: HITSTER_DEFAULT_TEAMS.map((t) => ({ ...t })),
    localPlayers: Array.from({ length: 10 }, (_, i) => ({
      name: i === 0 ? firstPlayerName : `Jugador ${i + 1}`,
      teamId: HITSTER_DEFAULT_TEAMS[i % 2].id
    }))
  };
}

/**
 * Renders Hitster Setup Panel:
 * - Play Mode (Online vs Local Pass-and-Play Tablet)
 * - Player Count selector (2..10)
 * - Optional Teams toggle + Team Count (2..5) + editable team names
 * - Local Players roster (editable names + 1-tap team assignment)
 */
export function renderHitsterSetupPanel(container, cfg, onChange, opts = {}) {
  const { mode = 'lobby', readOnly = false, minPlayers = 2 } = opts;
  container.innerHTML = '';

  const teams = (cfg.teams && cfg.teams.length >= 5 ? cfg.teams : HITSTER_DEFAULT_TEAMS).map((t, i) => ({
    ...HITSTER_DEFAULT_TEAMS[i],
    ...t
  }));
  const targetPlayers = Math.max(2, Math.min(10, Number(cfg.targetPlayers) || 4));
  const teamCount = Math.max(2, Math.min(5, Math.min(targetPlayers, Number(cfg.teamCount) || 2)));
  const activeTeams = teams.slice(0, teamCount);

  // Ensure localPlayers array always has 10 valid entries
  const localPlayers = Array.from({ length: 10 }, (_, i) => {
    const existing = cfg.localPlayers?.[i];
    const validTeam = existing?.teamId && activeTeams.some((t) => t.id === existing.teamId)
      ? existing.teamId
      : activeTeams[i % activeTeams.length].id;
    return {
      name: existing?.name || `Jugador ${i + 1}`,
      teamId: validTeam
    };
  });

  const emit = (patch, shouldRerender = true) => {
    const next = {
      playMode: cfg.playMode || 'online',
      targetPlayers,
      teamMode: Boolean(cfg.teamMode),
      teamCount,
      teams,
      localPlayers,
      ...patch
    };
    if (next.teamCount > next.targetPlayers) {
      next.teamCount = Math.max(2, Math.min(5, next.targetPlayers));
    }
    const nextActiveTeams = next.teams.slice(0, next.teamCount);
    next.localPlayers = next.localPlayers.map((lp, idx) => ({
      ...lp,
      teamId: nextActiveTeams.some((t) => t.id === lp.teamId) ? lp.teamId : nextActiveTeams[idx % nextActiveTeams.length].id
    }));
    onChange(next, shouldRerender);
  };

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:8px;border-radius:10px;background:rgba(15,23,42,0.55);border:1px solid rgba(217,70,239,0.28);';

  // 1. Play Mode (Online vs Local Tablet Pass-and-Play) — Lobby only
  if (mode === 'lobby') {
    const row = document.createElement('div');
    row.className = 'variant-toggle';
    const bOnline = document.createElement('button');
    bOnline.type = 'button';
    bOnline.className = `var-btn ${cfg.playMode !== 'local' ? 'active' : ''}`;
    bOnline.textContent = '🌐 Multijugador Online / Bots';
    bOnline.addEventListener('click', () => emit({ playMode: 'online' }));

    const bLocal = document.createElement('button');
    bLocal.type = 'button';
    bLocal.className = `var-btn ${cfg.playMode === 'local' ? 'active' : ''}`;
    bLocal.textContent = '📱 Modo Local (Pasar Tablet)';
    bLocal.addEventListener('click', () => emit({ playMode: 'local' }));
    row.append(bOnline, bLocal);
    wrap.appendChild(row);
  }

  // 2. Player Count (2..10)
  const countBlock = document.createElement('div');
  countBlock.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
  const countLabel = document.createElement('div');
  countLabel.style.cssText = 'font-size:11.5px;color:#cbd5e1;font-weight:700;display:flex;justify-content:space-between;';
  countLabel.innerHTML = `<span>👥 Número de jugadores (2–10)</span><span style="color:#e879f9">${targetPlayers} jugadores</span>`;
  const pills = document.createElement('div');
  pills.style.cssText = 'display:grid;grid-template-columns:repeat(9,1fr);gap:4px;';
  for (let n = 2; n <= 10; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `var-btn ${targetPlayers === n ? 'active' : ''}`;
    b.style.cssText = 'padding:5px 0;font-size:12px;font-weight:800;text-align:center;';
    b.textContent = String(n);
    b.disabled = readOnly || n < minPlayers;
    if (!b.disabled) {
      b.addEventListener('click', () => emit({ targetPlayers: n }));
    }
    pills.appendChild(b);
  }
  countBlock.append(countLabel, pills);
  wrap.appendChild(countBlock);

  // 3. Individual vs Teams Toggle
  const teamToggleRow = document.createElement('div');
  teamToggleRow.className = 'variant-toggle';
  const bIndiv = document.createElement('button');
  bIndiv.type = 'button';
  bIndiv.className = `var-btn ${!cfg.teamMode ? 'active' : ''}`;
  bIndiv.textContent = '👤 Individual (Todos contra todos)';
  bIndiv.disabled = readOnly;
  bIndiv.addEventListener('click', () => emit({ teamMode: false }));

  const bTeam = document.createElement('button');
  bTeam.type = 'button';
  bTeam.className = `var-btn ${cfg.teamMode ? 'active' : ''}`;
  bTeam.textContent = '🤝 Por Equipos';
  bTeam.disabled = readOnly;
  bTeam.addEventListener('click', () => emit({ teamMode: true }));
  teamToggleRow.append(bIndiv, bTeam);
  wrap.appendChild(teamToggleRow);

  // 4. Teams Config (Number of Teams 2..5 + Editable Team Names)
  if (cfg.teamMode) {
    const tWrap = document.createElement('div');
    tWrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:6px;border-radius:8px;background:rgba(30,41,59,0.55);';

    const tRow = document.createElement('div');
    tRow.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
    const tLbl = document.createElement('span');
    tLbl.style.cssText = 'font-size:11.5px;color:#cbd5e1;font-weight:700;';
    tLbl.textContent = '🤝 Nº de Equipos:';
    tRow.appendChild(tLbl);
    for (let tc = 2; tc <= 5; tc++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `var-btn ${teamCount === tc ? 'active' : ''}`;
      b.style.cssText = 'padding:4px 10px;font-size:11.5px;font-weight:800;';
      b.textContent = String(tc);
      b.disabled = readOnly || tc > targetPlayers;
      if (!b.disabled) {
        b.addEventListener('click', () => {
          const nextActive = teams.slice(0, tc);
          const rebalanced = localPlayers.map((lp, idx) => ({
            ...lp,
            teamId: nextActive[idx % nextActive.length].id
          }));
          emit({ teamCount: tc, localPlayers: rebalanced });
        });
      }
      tRow.appendChild(b);
    }
    tWrap.appendChild(tRow);

    const namesGrid = document.createElement('div');
    namesGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:5px;';
    activeTeams.forEach((t, idx) => {
      const cell = document.createElement('div');
      cell.style.cssText = `display:flex;align-items:center;gap:4px;padding:3px 6px;border-radius:7px;background:rgba(15,23,42,0.75);border:1px solid ${t.color};`;
      const ico = document.createElement('span');
      ico.textContent = t.icon;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 20;
      inp.value = t.name;
      inp.disabled = readOnly;
      inp.style.cssText = 'width:100%;background:transparent;border:none;color:#f8fafc;font-size:11.5px;font-weight:700;outline:none;';
      inp.addEventListener('change', () => {
        const nextTeams = teams.map((x, j) => (j === idx ? { ...x, name: inp.value.trim() || HITSTER_DEFAULT_TEAMS[j].name } : x));
        emit({ teams: nextTeams }, mode === 'waiting');
      });
      cell.append(ico, inp);
      namesGrid.appendChild(cell);
    });
    tWrap.appendChild(namesGrid);
    wrap.appendChild(tWrap);
  }

  // 5. Local Pass-and-Play Players Roster (Lobby + Local Mode)
  if (mode === 'lobby' && cfg.playMode === 'local') {
    const rosterBox = document.createElement('div');
    rosterBox.style.cssText = 'display:flex;flex-direction:column;gap:5px;';
    const rTitle = document.createElement('div');
    rTitle.style.cssText = 'font-size:11.5px;color:#38bdf8;font-weight:700;';
    rTitle.textContent = cfg.teamMode
      ? `📱 Jugadores en la tablet (${targetPlayers}) — edita nombres y toca el equipo para cambiar:`
      : `📱 Jugadores en la tablet (${targetPlayers}) — personaliza sus nombres:`;
    rosterBox.appendChild(rTitle);

    const list = document.createElement('div');
    list.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:5px;max-height:175px;overflow-y:auto;';
    for (let i = 0; i < targetPlayers; i++) {
      const lp = localPlayers[i];
      const assignedTeam = activeTeams.find((t) => t.id === lp.teamId) || activeTeams[i % activeTeams.length];
      const item = document.createElement('div');
      item.style.cssText = `display:flex;align-items:center;gap:5px;padding:4px 6px;border-radius:8px;background:rgba(15,23,42,0.8);border:1px solid ${cfg.teamMode ? assignedTeam.color : 'rgba(148,163,184,0.3)'};`;

      const num = document.createElement('span');
      num.style.cssText = 'font-size:11px;color:#94a3b8;font-weight:800;min-width:18px;';
      num.textContent = `#${i + 1}`;

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 18;
      inp.value = lp.name;
      inp.placeholder = `Jugador ${i + 1}`;
      inp.style.cssText = 'flex:1;min-width:70px;background:transparent;border:none;color:#f8fafc;font-size:12px;font-weight:600;outline:none;';
      inp.addEventListener('input', () => {
        localPlayers[i].name = inp.value;
        emit({ localPlayers }, false);
      });

      item.append(num, inp);

      if (cfg.teamMode) {
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.style.cssText = `padding:3px 7px;border-radius:6px;border:1px solid ${assignedTeam.color};background:rgba(30,41,59,0.9);color:#f8fafc;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;`;
        tBtn.textContent = `${assignedTeam.icon} ${assignedTeam.name.slice(0, 11)}`;
        tBtn.title = 'Toca para cambiar de equipo';
        tBtn.addEventListener('click', () => {
          const curIdx = activeTeams.findIndex((t) => t.id === lp.teamId);
          const nextTeam = activeTeams[(curIdx + 1) % activeTeams.length];
          localPlayers[i].teamId = nextTeam.id;
          emit({ localPlayers }, true);
        });
        item.appendChild(tBtn);
      }

      list.appendChild(item);
    }
    rosterBox.appendChild(list);
    wrap.appendChild(rosterBox);
  }

  container.appendChild(wrap);
}

