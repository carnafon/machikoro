/**
 * Self-contained Real-Time Traffic & Analytics Dashboard HTML served at:
 *   /trafico   (primary Spanish URL)
 *   /analytics (alias)
 *   /stats     (alias)
 */

export function renderAnalyticsDashboardHTML() {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Tráfico en Vivo — Tabletop Ander Games</title>
  <style>
    :root {
      --bg: #070b14;
      --panel: rgba(15, 23, 42, 0.88);
      --border: rgba(148, 163, 184, 0.18);
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --green: #4ade80;
      --amber: #f59e0b;
      --purple: #a855f7;
      --pink: #ec4899;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top right, #172554 0%, #070b14 55%);
      color: var(--text);
      min-height: 100vh;
      padding: 20px 16px 48px;
      line-height: 1.45;
    }
    .wrap { max-width: 1180px; margin: 0 auto; }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    .brand h1 { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
    .brand h1 span { color: var(--accent); }
    .brand p { font-size: 13px; color: var(--muted); margin-top: 3px; }
    .hdr-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(30, 41, 59, 0.9);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 13px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      transition: transform .15s, border-color .15s, background .15s;
    }
    .btn:hover { border-color: var(--accent); background: rgba(30, 58, 138, 0.45); transform: translateY(-1px); }
    .btn-primary { background: linear-gradient(135deg, #0284c7, #2563eb); border-color: transparent; }
    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(34, 197, 94, 0.14);
      border: 1px solid rgba(74, 222, 128, 0.35);
      color: var(--green);
      font-size: 12px;
      font-weight: 700;
    }
    .persist-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.4);
      color: #fde68a;
    }
    .persist-pill.is-cloud {
      background: rgba(56, 189, 248, 0.14);
      border-color: rgba(56, 189, 248, 0.42);
      color: #7dd3fc;
    }
    .dot {
      width: 8px; height: 8px; border-radius: 50%; background: var(--green);
      box-shadow: 0 0 10px var(--green);
      animation: pulse 1.6s infinite;
    }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 15px 16px;
      backdrop-filter: blur(10px);
    }
    .kpi-label { font-size: 11.5px; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
    .kpi-val { font-size: 28px; font-weight: 800; margin: 6px 0 3px; letter-spacing: -0.02em; }
    .kpi-sub { font-size: 12px; color: var(--muted); }

    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 14px;
      margin-bottom: 16px;
    }
    .panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px;
      backdrop-filter: blur(10px);
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 14px;
    }
    .panel h2 { font-size: 15px; font-weight: 700; }
    .panel-sub { font-size: 12px; color: var(--muted); }

    .chart-box { width: 100%; overflow-x: auto; }
    svg.bar-chart { width: 100%; height: 195px; display: block; }

    .bar-list { display: flex; flex-direction: column; gap: 9px; }
    .bar-row { display: grid; grid-template-columns: 155px 1fr 78px; align-items: center; gap: 10px; font-size: 13px; }
    .bar-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
    .bar-track { height: 10px; background: rgba(51, 65, 85, 0.65); border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; transition: width .35s ease; }
    .bar-num { text-align: right; font-weight: 700; color: #e2e8f0; font-size: 12.5px; }

    .games-table { max-height: 360px; overflow-y: auto; padding-right: 4px; }
    .events-list { max-height: 320px; overflow-y: auto; display: flex; flex-direction: column; gap: 7px; }
    .ev-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(30, 41, 59, 0.55);
      border-left: 3px solid var(--accent);
      font-size: 12.5px;
    }
    .ev-item.game { border-left-color: var(--green); }
    .ev-item.finish { border-left-color: #facc15; }
    .ev-item.room { border-left-color: var(--amber); }
    .range-pills { display: inline-flex; gap: 4px; background: rgba(15, 23, 42, 0.7); padding: 3px; border-radius: 10px; border: 1px solid var(--border); }
    .range-pill { border: none; background: transparent; color: var(--muted); font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 7px; cursor: pointer; }
    .range-pill.active { background: rgba(56, 189, 248, 0.24); color: #e0f2fe; }
    .rank-row { display: grid; grid-template-columns: 168px 1fr 148px; align-items: center; gap: 10px; font-size: 12.5px; }
    .rank-sub { font-size: 11px; color: var(--muted); font-weight: 500; }
    .ev-time { color: var(--muted); font-size: 11px; white-space: nowrap; }

    .footer-note {
      margin-top: 20px;
      padding: 13px 16px;
      border-radius: 12px;
      background: rgba(30, 41, 59, 0.5);
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
    }
    @media (max-width: 600px) {
      .bar-row { grid-template-columns: 120px 1fr 64px; font-size: 12px; }
      .kpi-val { font-size: 24px; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <h1>📊 Tráfico · Tabletop <span>Ander Games</span></h1>
        <p id="subtitle">Cargando métricas en tiempo real...</p>
      </div>
      <div class="hdr-actions">
        <span class="live-pill"><span class="dot"></span><span id="live-status">En vivo · 10s</span></span>
        <span class="persist-pill" id="persist-pill">💾 Comprobando persistencia...</span>
        <button class="btn" id="btn-refresh">🔄 Actualizar</button>
        <button class="btn" id="btn-export">⬇️ Exportar JSON</button>
        <a class="btn btn-primary" href="/">🎲 Ir a los Juegos</a>
      </div>
    </header>

    <section class="kpi-grid" id="kpi-grid"></section>

    <section class="grid-2">
      <div class="panel">
        <div class="panel-head">
          <h2>📈 Visitas y partidas (últimas 24 horas · UTC)</h2>
          <span class="panel-sub">Azul = visitas · Verde = partidas</span>
        </div>
        <div class="chart-box" id="chart-hourly"></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h2 id="daily-title">📅 Evolución diaria (últimos 14 días)</h2>
          <div class="range-pills" id="range-pills">
            <button type="button" class="range-pill" data-days="7">7 días</button>
            <button type="button" class="range-pill active" data-days="14">14 días</button>
            <button type="button" class="range-pill" data-days="30">30 días</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:-6px 0 8px;">
          <span class="panel-sub" id="daily-legend">Morado = visitas · Ámbar = únicos</span>
          <div class="range-pills" id="daily-metric-pills">
            <button type="button" class="range-pill active" data-metric="traffic">Visitas</button>
            <button type="button" class="range-pill" data-metric="games">Partidas</button>
          </div>
        </div>
        <div class="chart-box" id="chart-daily"></div>
      </div>
    </section>

    <section class="grid-2">
      <div class="panel">
        <div class="panel-head">
          <h2>🏆 Top Juegos más Jugados (30 juegos)</h2>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="panel-sub" id="games-summary"></span>
            <button type="button" class="range-pill active" id="btn-toggle-all-games">Solo jugados</button>
          </div>
        </div>
        <div class="bar-list games-table" id="games-ranking"></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h2>📱 Dispositivos, SO y Orígenes</h2>
          <span class="panel-sub">Sin cookies ni rastreo invasivo</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div>
            <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:8px;">DISPOSITIVOS</div>
            <div class="bar-list" id="devices-list"></div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:8px;">SISTEMAS OPERATIVOS</div>
            <div class="bar-list" id="os-list"></div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:8px;">ORIGEN DEL TRÁFICO</div>
            <div class="bar-list" id="referrers-list"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>⚡ Actividad reciente en tiempo real</h2>
        <span class="panel-sub" id="server-meta"></span>
      </div>
      <div class="events-list" id="events-list"></div>
    </section>

    <div class="footer-note">
      <span>🔒 Privacidad: los visitantes únicos se calculan mediante hash anónimo temporal (sin guardar IPs en claro ni cookies de terceros).</span>
      <span id="persist-footer-note">💾 Comprobando almacenamiento persistente...</span>
    </div>
  </div>

  <script>
    let lastData = null;
    let selectedDays = 14;
    let selectedDailyMetric = 'traffic'; // 'traffic' | 'games'
    let showOnlyPlayedGames = false;

    function fmtUptime(sec) {
      const d = Math.floor(sec / 86400);
      const h = Math.floor((sec % 86400) / 3600);
      const m = Math.floor((sec % 3600) / 60);
      if (d > 0) return d + 'd ' + h + 'h ' + m + 'm';
      if (h > 0) return h + 'h ' + m + 'm';
      return m + 'm ' + (sec % 60) + 's';
    }

    function fmtDuration(sec) {
      if (!sec || sec < 5) return '—';
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m > 0 ? m + 'm ' + s + 's' : s + 's';
    }

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function renderDualBarChart(containerId, items, keyA, keyB, colorA, colorB) {
      const el = document.getElementById(containerId);
      const maxVal = Math.max(1, ...items.map((x) => Math.max(x[keyA] || 0, x[keyB] || 0)));
      const W = 540, H = 190, padL = 26, padB = 26, padT = 16, padR = 8;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const step = plotW / Math.max(1, items.length);
      const bw = Math.max(4, Math.min(14, step * 0.36));

      let bars = '';
      items.forEach((it, idx) => {
        const cx = padL + idx * step + step / 2;
        const vA = it[keyA] || 0;
        const vB = it[keyB] || 0;
        const hA = Math.round((vA / maxVal) * plotH);
        const hB = Math.round((vB / maxVal) * plotH);
        bars += '<rect x="' + (cx - bw - 1).toFixed(1) + '" y="' + (padT + plotH - hA) + '" width="' + bw.toFixed(1) + '" height="' + hA + '" rx="3" fill="' + colorA + '"><title>' + esc(it.key) + ': ' + vA + '</title></rect>';
        bars += '<rect x="' + (cx + 1).toFixed(1) + '" y="' + (padT + plotH - hB) + '" width="' + bw.toFixed(1) + '" height="' + hB + '" rx="3" fill="' + colorB + '"><title>' + esc(it.key) + ': ' + vB + '</title></rect>';
        const showLabel = items.length <= 14 || idx % 3 === 0 || idx === items.length - 1;
        if (showLabel) {
          bars += '<text x="' + cx.toFixed(1) + '" y="' + (H - 7) + '" fill="#94a3b8" font-size="9.5" text-anchor="middle">' + esc(it.label) + '</text>';
        }
      });

      const grid = [0, 0.5, 1].map((r) => {
        const y = padT + plotH * (1 - r);
        const lbl = Math.round(maxVal * r);
        return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" />' +
          '<text x="' + (padL - 5) + '" y="' + (y + 3) + '" fill="#64748b" font-size="9.5" text-anchor="end">' + lbl + '</text>';
      }).join('');

      el.innerHTML = '<svg class="bar-chart" viewBox="0 0 ' + W + ' ' + H + '">' + grid + bars + '</svg>';
    }

    function renderBarDict(containerId, dict, color) {
      const el = document.getElementById(containerId);
      const entries = Object.entries(dict || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const total = entries.reduce((s, e) => s + e[1], 0) || 1;
      if (!entries.length || entries.every((e) => e[1] === 0)) {
        el.innerHTML = '<div style="font-size:12px;color:#64748b;">Sin datos registrados todavía.</div>';
        return;
      }
      el.innerHTML = entries.map(([k, v]) => {
        const pct = Math.round((v / total) * 100);
        return '<div class="bar-row">' +
          '<div class="bar-name">' + esc(k) + '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + color + '"></div></div>' +
          '<div class="bar-num">' + v + ' (' + pct + '%)</div>' +
        '</div>';
      }).join('');
    }

    function renderAll(d) {
      lastData = d;
      const nowStr = new Date(d.generatedAt).toLocaleTimeString('es-ES');
      document.getElementById('subtitle').textContent =
        'Última actualización: ' + nowStr + ' · Seguimiento activo desde ' + new Date(d.firstTrackedAt).toLocaleDateString('es-ES');

      const persist = d.persistence || { persistent: false, label: 'Disco local (efímero)' };
      const pill = document.getElementById('persist-pill');
      const footerNote = document.getElementById('persist-footer-note');
      if (pill) {
        pill.className = 'persist-pill' + (persist.persistent ? ' is-cloud' : '');
        const syncStr = persist.lastSyncedAt ? ' · sync ' + new Date(persist.lastSyncedAt).toLocaleTimeString('es-ES') : '';
        pill.textContent = persist.persistent
          ? '☁️ ' + persist.label
          : '⚠️ Almacenamiento efímero';
        pill.title = persist.lastError ? 'Último aviso: ' + persist.lastError : (persist.label + syncStr);
      }
      if (footerNote) {
        if (persist.persistent) {
          const syncStr = persist.lastSyncedAt ? ' Última sincronización: ' + new Date(persist.lastSyncedAt).toLocaleString('es-ES') + '.' : '';
          const errStr = persist.lastError ? ' (Aviso: ' + persist.lastError + ')' : '';
          footerNote.textContent = '☁️ Persistencia activa (' + persist.label + '): las estadísticas se conservan entre reinicios y redespliegues de Render.' + syncStr + errStr;
        } else {
          footerNote.textContent = '💾 Modo efímero (Render Free): añade STATS_GIST_ID + STATS_GITHUB_TOKEN o UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN en Render → Environment para conservar /stats entre reinicios.';
        }
      }

      document.getElementById('kpi-grid').innerHTML = [
        { label: 'Usuarios online ahora', val: d.live.onlineSockets, sub: d.live.playersInRooms + ' en mesas · pico: ' + d.live.peakConcurrentUsers, color: '#4ade80' },
        { label: 'Visitas hoy', val: d.today.views, sub: d.today.uniqueVisitors + ' únicos · ' + d.periods.views7d + ' (7d) · ' + d.periods.views30d + ' (30d)', color: '#38bdf8' },
        { label: 'Visitas totales', val: d.totals.pageViews, sub: d.totals.uniqueVisitors + ' visitantes únicos acumulados', color: '#a855f7' },
        { label: 'Partidas iniciadas', val: d.totals.gamesStarted, sub: d.today.gamesStarted + ' hoy · ' + d.periods.games7d + ' (7d) · ' + (d.periods.games30d || 0) + ' (30d)', color: '#f59e0b' },
        { label: 'Partidas completadas', val: d.totals.gamesCompleted || 0, sub: 'Finalización: ' + (d.totals.completionRatePct || 0) + '% · ' + (d.today.gamesCompleted || 0) + ' hoy', color: '#facc15' },
        { label: 'Humanos / mesa', val: d.totals.avgHumansPerMatch ? d.totals.avgHumansPerMatch.toFixed(1) : '—', sub: 'Duración media: ' + fmtDuration(d.totals.avgMatchDurationSec), color: '#fb7185' },
        { label: 'Salas creadas', val: d.totals.roomsCreated, sub: d.live.activeRooms + ' salas activas ahora', color: '#ec4899' },
        { label: 'Salud del servidor', val: fmtUptime(d.uptimeSec), sub: 'RAM ' + d.memoryRssMb + ' MB · ' + d.totalRegisteredGames + ' juegos', color: '#22d3ee' }
      ].map((k) =>
        '<div class="kpi"><div class="kpi-label">' + k.label + '</div>' +
        '<div class="kpi-val" style="color:' + k.color + '">' + esc(k.val) + '</div>' +
        '<div class="kpi-sub">' + esc(k.sub) + '</div></div>'
      ).join('');

      renderDualBarChart('chart-hourly', d.hourlySeries, 'views', 'gamesStarted', '#38bdf8', '#4ade80');
      const fullDaily = d.dailySeries30d || d.dailySeries || [];
      const sliceDaily = fullDaily.slice(-selectedDays);
      document.getElementById('daily-title').textContent = '📅 Evolución diaria (últimos ' + selectedDays + ' días)';
      if (selectedDailyMetric === 'games') {
        document.getElementById('daily-legend').textContent = 'Verde = iniciadas · Amarillo = completadas';
        renderDualBarChart('chart-daily', sliceDaily, 'gamesStarted', 'gamesCompleted', '#4ade80', '#facc15');
      } else {
        document.getElementById('daily-legend').textContent = 'Morado = visitas · Ámbar = únicos';
        renderDualBarChart('chart-daily', sliceDaily, 'views', 'uniqueVisitors', '#a855f7', '#f59e0b');
      }

      const maxG = Math.max(1, ...d.gamesRanking.map((g) => g.gamesStarted));
      const playedCount = d.gamesRanking.filter((g) => g.gamesStarted > 0).length;
      document.getElementById('games-summary').textContent = playedCount + ' de ' + d.totalRegisteredGames + ' jugados';
      const visibleGames = showOnlyPlayedGames ? d.gamesRanking.filter((g) => g.gamesStarted > 0 || g.livePlayers > 0) : d.gamesRanking;
      const listToShow = visibleGames.length ? visibleGames : d.gamesRanking;
      document.getElementById('games-ranking').innerHTML = listToShow.map((g, idx) => {
        const pct = Math.max(g.gamesStarted > 0 ? 6 : 0, Math.round((g.gamesStarted / maxG) * 100));
        const liveBadge = g.livePlayers > 0 ? ' · 🟢' + g.livePlayers : '';
        const compInfo = g.gamesStarted > 0 ? (g.gamesCompleted || 0) + ' fin (' + (g.completionPct || 0) + '%)' : '0 fin';
        const medal = idx === 0 && g.gamesStarted > 0 ? '🥇 ' : idx === 1 && g.gamesStarted > 0 ? '🥈 ' : idx === 2 && g.gamesStarted > 0 ? '🥉 ' : '';
        return '<div class="rank-row">' +
          '<div class="bar-name">' + esc(medal + g.icon + ' ' + g.name) + '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + esc(g.accent || '#38bdf8') + '"></div></div>' +
          '<div class="bar-num">' + g.gamesStarted + ' ini · <span class="rank-sub">' + esc(compInfo + liveBadge) + '</span></div>' +
        '</div>';
      }).join('');

      renderBarDict('devices-list', {
        '📱 Móvil': d.devices.mobile || 0,
        '📲 Tablet': d.devices.tablet || 0,
        '💻 Ordenador': d.devices.desktop || 0
      }, '#38bdf8');
      renderBarDict('os-list', d.os, '#a855f7');
      renderBarDict('referrers-list', d.referrers, '#4ade80');

      document.getElementById('server-meta').textContent = 'Conexiones WS acumuladas: ' + d.totals.wsConnections;
      const evEl = document.getElementById('events-list');
      if (!d.recentEvents.length) {
        evEl.innerHTML = '<div style="font-size:13px;color:#64748b;">Aún no hay eventos recientes. ¡Abre el portal o inicia una partida!</div>';
      } else {
        evEl.innerHTML = d.recentEvents.map((ev) => {
          const icon = ev.type === 'finish' ? '🏆' : ev.type === 'game' ? '🎮' : ev.type === 'room' ? '🪑' : '👁️';
          const t = new Date(ev.ts).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit' });
          return '<div class="ev-item ' + esc(ev.type) + '"><span>' + icon + ' ' + esc(ev.detail) + '</span><span class="ev-time">' + esc(t) + '</span></div>';
        }).join('');
      }
    }

    document.querySelectorAll('#range-pills .range-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDays = Number(btn.dataset.days) || 14;
        document.querySelectorAll('#range-pills .range-pill').forEach((b) => b.classList.toggle('active', b === btn));
        if (lastData) renderAll(lastData);
      });
    });
    document.querySelectorAll('#daily-metric-pills .range-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDailyMetric = btn.dataset.metric || 'traffic';
        document.querySelectorAll('#daily-metric-pills .range-pill').forEach((b) => b.classList.toggle('active', b === btn));
        if (lastData) renderAll(lastData);
      });
    });
    const btnToggleGames = document.getElementById('btn-toggle-all-games');
    if (btnToggleGames) {
      btnToggleGames.classList.remove('active');
      btnToggleGames.textContent = 'Todos (30)';
      btnToggleGames.addEventListener('click', () => {
        showOnlyPlayedGames = !showOnlyPlayedGames;
        btnToggleGames.classList.toggle('active', showOnlyPlayedGames);
        btnToggleGames.textContent = showOnlyPlayedGames ? 'Solo jugados' : 'Todos (30)';
        if (lastData) renderAll(lastData);
      });
    }

    async function loadAnalytics() {
      try {
        const res = await fetch('/api/analytics', { cache: 'no-store' });
        const data = await res.json();
        if (data && data.ok) renderAll(data);
      } catch (e) {
        document.getElementById('subtitle').textContent = 'Error cargando datos: ' + e.message;
      }
    }

    document.getElementById('btn-refresh').addEventListener('click', loadAnalytics);
    document.getElementById('btn-export').addEventListener('click', () => {
      if (!lastData) return;
      const blob = new Blob([JSON.stringify(lastData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tabletop-ander-games-trafico-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    });

    loadAnalytics();
    setInterval(loadAnalytics, 10000);
  </script>
</body>
</html>`;
}
