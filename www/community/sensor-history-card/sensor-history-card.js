/**
 * sensor-history-card.js
 * Carte Lovelace custom — Historique capteur longue durée
 *
 * Configuration YAML :
 *   type: custom:sensor-history-card
 *   entity: sensor.temperature_entree
 *   name: Température Entrée
 *   unit: °C
 */

let _chartJsReady = null;
function loadChartJs() {
  if (_chartJsReady) return _chartJsReady;
  _chartJsReady = new Promise((resolve) => {
    if (window.Chart) { resolve(true); return; }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
    script.onload  = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
    setTimeout(() => resolve(!!window.Chart), 8000);
  });
  return _chartJsReady;
}

const MONTHS_FR    = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const MONTHS_SHORT = ['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
const DAYS_FR      = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];



// ─────────────────────────────────────────────────────────────────────────────
const TEMPLATE = `
<style>
  :host { display:block; font-family:'Segoe UI',system-ui,sans-serif; }
  .card {
    background: linear-gradient(160deg,#0d1b2a 0%,#1a2744 60%,#0f2233 100%);
    border-radius:12px; overflow:hidden; color:#e0eaff;
    box-shadow:0 8px 32px rgba(0,0,0,0.5);
  }
  /* Header */
  .header {
    padding:16px 20px 12px; border-bottom:1px solid rgba(255,255,255,0.07);
    display:flex; justify-content:space-between; align-items:flex-start;
    flex-wrap:wrap; gap:8px;
  }
  .header-left h2 { margin:0 0 4px; font-size:1.2rem; font-weight:600; color:#fff; }
  .header-meta    { font-size:0.78rem; color:#7eb8d4; line-height:1.6; }
  .header-meta span { display:block; }
  .header-right   { display:flex; align-items:center; gap:8px; }
  .year-label     { font-size:0.85rem; color:#7eb8d4; }
  .year-select {
    background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2);
    color:#fff; border-radius:6px; padding:4px 8px; font-size:0.9rem; cursor:pointer;
  }
  .year-select option { background:#1a2744; }

  /* Breadcrumb */
  .breadcrumb {
    padding:8px 20px; background:rgba(0,0,0,0.2);
    display:flex; align-items:center; gap:8px; font-size:0.82rem;
  }
  .breadcrumb-back {
    background:rgba(79,195,247,0.15); border:1px solid rgba(79,195,247,0.3);
    color:#4fc3f7; border-radius:6px; padding:4px 10px; cursor:pointer;
    font-size:0.8rem; transition:background 0.2s;
  }
  .breadcrumb-back:hover { background:rgba(79,195,247,0.3); }
  .breadcrumb-sep  { color:rgba(126,184,212,0.4); }
  .breadcrumb-curr { color:#c8dff0; font-weight:500; }

  /* Tabs */
  .tabs {
    display:flex; flex-wrap:wrap; border-bottom:1px solid rgba(255,255,255,0.07);
    padding:0 20px; gap:4px;
  }
  .tab {
    padding:10px 16px; font-size:0.82rem; color:#7eb8d4; cursor:pointer;
    border-bottom:2px solid transparent; transition:all 0.2s; white-space:nowrap;
  }
  .tab:hover { color:#c8dff0; }
  .tab.active { color:#4fc3f7; border-bottom-color:#4fc3f7; font-weight:600; }

  /* Content */
  .content { padding:16px 20px 20px; }

  /* Stats bar */
  .stats-bar { display:flex; gap:12px; margin-bottom:16px; flex-wrap:wrap; }
  .stat-chip {
    background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1);
    border-radius:8px; padding:7px 12px; display:flex; flex-direction:column; gap:2px;
  }
  .stat-chip .label { font-size:0.7rem; color:#7eb8d4; text-transform:uppercase; letter-spacing:0.05em; }
  .stat-chip .value { font-size:1rem; font-weight:700; color:#fff; }
  .stat-chip.hot .value  { color:#ff7043; }
  .stat-chip.cold .value { color:#4fc3f7; }

  /* Table */
  .data-table { width:100%; border-collapse:collapse; font-size:0.85rem; }
  .data-table th {
    background:rgba(79,195,247,0.12); color:#4fc3f7; font-weight:600;
    text-align:right; padding:8px 12px; font-size:0.78rem;
    text-transform:uppercase; letter-spacing:0.04em; cursor:pointer; user-select:none;
  }
  .data-table th:first-child  { text-align:left; }
  .data-table th:hover { background:rgba(79,195,247,0.2); }
  .data-table th.sorted .sort-arrow { opacity:1; }
  .data-table th .sort-arrow { margin-left:4px; opacity:0.4; }
  .data-table td {
    padding:7px 12px; text-align:right;
    border-bottom:1px solid rgba(255,255,255,0.05); color:#c8dff0;
  }
  .data-table td:first-child  { text-align:right; color:#7eb8d4; font-size:0.8rem; width:1px; white-space:nowrap; }
  .data-table td.col-name { text-align:left; color:#e0f0ff; }
  .data-table tr:hover td     { background:rgba(255,255,255,0.04); }
  .data-table tr:last-child td { border-bottom:none; }
  .trend-up   { color:#ff7043; }
  .trend-down { color:#66bb6a; }
  .trend-same { color:#90a4ae; }
  .month-btn {
    background:none; border:none; cursor:pointer;
    color:#4fc3f7; font-size:0.85rem; padding:0;
    display:flex; align-items:center; gap:6px; white-space:nowrap;
  }
  .month-btn:hover { text-decoration:underline; }

  /* Charts */
  .chart-wrap  { position:relative; width:100%; height:180px; margin-bottom:24px; }
  .chart-title { font-size:0.9rem; color:#7eb8d4; text-align:center; margin-bottom:10px; font-weight:500; }
  canvas       { border-radius:8px; }

  /* Settings */
  .settings-panel { display:flex; flex-direction:column; gap:12px; }
  .settings-row { display:flex; justify-content:space-between; align-items:center; font-size:0.85rem; }
  .settings-row--stack { flex-direction:column; align-items:flex-start; gap:8px; }
  .settings-label { color:#7eb8d4; font-size:0.7rem; text-transform:uppercase; letter-spacing:0.05em; }
  .settings-value { color:#e0f0ff; }
  .settings-sub { color:#7eb8d4; font-size:0.82rem; max-width:420px; }
  .settings-divider { height:1px; background:rgba(255,255,255,0.07); margin:4px 0; }
  .settings-btn {
    background:rgba(79,195,247,0.15); border:1px solid rgba(79,195,247,0.3);
    color:#4fc3f7; border-radius:6px; padding:8px 14px; cursor:pointer;
    font-size:0.85rem; transition:background 0.2s;
  }
  .settings-btn:hover:not(:disabled) { background:rgba(79,195,247,0.3); }
  .settings-btn:disabled { opacity:0.6; cursor:default; }
  .settings-status { font-size:0.8rem; }
  .settings-status--ok    { color:#66bb6a; }
  .settings-status--error { color:#ff7043; }

  /* Focus */
  .year-select:focus-visible,
  .breadcrumb-back:focus-visible,
  .tab:focus-visible,
  .month-btn:focus-visible,
  .settings-btn:focus-visible,
  .data-table th[tabindex]:focus-visible {
    outline:2px solid #4fc3f7; outline-offset:2px;
  }

  /* Loading */
  .loading { display:flex; justify-content:center; align-items:center; height:100px; color:#7eb8d4; }
  .spinner {
    width:22px; height:22px; border:2px solid rgba(79,195,247,0.2);
    border-top-color:#4fc3f7; border-radius:50%;
    animation:spin 0.8s linear infinite; margin-right:10px;
  }
  @keyframes spin { to { transform:rotate(360deg); } }
  /* No data */
  .no-data {
    display:flex; flex-direction:column; align-items:center;
    justify-content:center; padding:40px 20px; gap:8px;
  }
  .no-data-icon  { font-size:2.5rem; }
  .no-data-title { font-size:1rem; font-weight:600; color:#c8dff0; }
  .no-data-sub   { font-size:0.82rem; color:#7eb8d4; text-align:center; max-width:280px; }
</style>

<div class="card">
  <div class="header">
    <div class="header-left">
      <h2 id="card-title">Historique capteur</h2>
      <div class="header-meta" id="header-meta"></div>
    </div>
    <div class="header-right">
      <span class="year-label" id="year-label">Année :</span>
      <select class="year-select" id="year-select" aria-labelledby="year-label"></select>
    </div>
  </div>

  <div id="breadcrumb" style="display:none" class="breadcrumb">
    <button class="breadcrumb-back" id="btn-back">← Retour</button>
    <span class="breadcrumb-sep">›</span>
    <span class="breadcrumb-curr" id="breadcrumb-label"></span>
  </div>

  <div class="tabs" id="tabs-bar" role="tablist">
    <div class="tab active" data-tab="table" role="tab" aria-selected="true" tabindex="0">📋 Tableau mensuel</div>
    <div class="tab" data-tab="bars" role="tab" aria-selected="false" tabindex="-1">📊 Moyennes</div>
    <div class="tab" data-tab="variation" role="tab" aria-selected="false" tabindex="-1">📈 Variation</div>
    <div class="tab" data-tab="compare" role="tab" aria-selected="false" tabindex="-1">🔄 Comparaison</div>
    <div class="tab" data-tab="settings" role="tab" aria-selected="false" tabindex="-1">⚙️ Paramètres</div>
  </div>

  <div class="content">
    <div class="stats-bar" id="stats-bar"></div>
    <div id="tab-content" role="tabpanel"></div>
  </div>
</div>
`;

// ─────────────────────────────────────────────────────────────────────────────
const BAR_LABELS_PLUGIN = {
  id: 'barLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    chart.data.datasets.forEach((dataset, i) => {
      chart.getDatasetMeta(i).data.forEach((bar, index) => {
        const val = dataset.data[index];
        if (val === null) return;
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Segoe UI,sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(val, bar.x, bar.y - 5);
      });
    });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
class SensorHistoryCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config      = {};
    this._charts      = {};
    this._data        = {};       // cache mensuel  {year: [...]}
    this._dailyData   = {};       // cache journalier {year_month: [...]}
    this._currentYear = new Date().getFullYear();
    this._loadError   = false;
    this._activeTab   = 'table';
    this._sortCol     = 'month';
    this._sortDir     = 1;
    // Drill-down
    this._drillMonth  = null;     // null = vue annuelle, 1-12 = vue mensuelle
  }

  _onChartReady(canvasId, cb) {
    loadChartJs().then(ok => {
      if (!ok) {
        const wrap = this.shadowRoot.getElementById(canvasId)?.closest('.chart-wrap');
        if (wrap) wrap.innerHTML = '<div class="no-data-sub" style="padding:20px;text-align:center">Graphique indisponible — bibliothèque de graphiques non chargée (vérifiez votre connexion).</div>';
        return;
      }
      requestAnimationFrame(cb);
    });
  }

  _emptyChartHtml() {
    return this._loadError
      ? `<div class="no-data">
          <div class="no-data-icon">⚠️</div>
          <div class="no-data-title">Connexion à l'API impossible</div>
          <div class="no-data-sub">Vérifiez que le jeton d'accès longue durée de la carte est valide et que Home Assistant répond.</div>
        </div>`
      : `<div class="no-data">
          <div class="no-data-icon">📭</div>
          <div class="no-data-title">Aucune donnée disponible</div>
          <div class="no-data-sub">Consultez l'onglet Tableau mensuel pour plus de détails.</div>
        </div>`;
  }

  setConfig(config) {
    if (!config.entity) {
      throw new Error('sensor-history-card: "entity" est obligatoire dans la configuration de la carte.');
    }
    this._config = config;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._initialized) { this._init(); }
  }

  async _init() {
    this._initialized = true;
    this.shadowRoot.innerHTML = TEMPLATE;
    this._setupTabs();
    this._setupBackBtn();
    await this._initYearSelect();
    await this._loadMonthly(this._currentYear);
    this._render();
  }

  // ── Year select ───────────────────────────────────────────────────────────
  async _initYearSelect() {
    const sel         = this.shadowRoot.getElementById('year-select');
    const currentYear = new Date().getFullYear();
    let years         = [];
    try {
      const entity = this._config.entity || 'sensor.unknown';
      const resp   = await fetch(`/api/sensor_history/years?entity_id=${entity}`, {
        headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` }
      });
      if (resp.ok) years = await resp.json();
    } catch (e) {}
    if (!years.length) years = [currentYear];
    if (!years.includes(currentYear)) years.unshift(currentYear);
    years.sort((a,b) => b-a);
    sel.innerHTML = '';
    years.forEach(y => {
      const opt = document.createElement('option');
      opt.value = y; opt.textContent = y;
      if (y === currentYear) opt.selected = true;
      sel.appendChild(opt);
    });
    this._currentYear = currentYear;
    sel.addEventListener('change', async (e) => {
      this._currentYear = parseInt(e.target.value);
      this._drillMonth  = null;
      this.shadowRoot.getElementById('tab-content').innerHTML =
        `<div class="loading"><div class="spinner"></div> Chargement…</div>`;
      await this._loadMonthly(this._currentYear);
      this._render();
    });
  }

  // ── Tabs ──────────────────────────────────────────────────────────────────
  _setupTabs() {
    const tabs = () => Array.from(this.shadowRoot.querySelectorAll('.tab'));
    const activate = (tab) => {
      tabs().forEach(t => {
        const isActive = t === tab;
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', String(isActive));
        t.tabIndex = isActive ? 0 : -1;
      });
      tab.focus();
      this._activeTab = tab.dataset.tab;
      this._renderTabContent();
    };
    tabs().forEach((tab, i) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(tab); return; }
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const list = tabs();
        const next = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
        activate(next);
      });
    });
  }

  // ── Back button ───────────────────────────────────────────────────────────
  _setupBackBtn() {
    this.shadowRoot.getElementById('btn-back').addEventListener('click', () => {
      this._drillMonth = null;
      this._render();
    });
  }

  // ── Data loading ──────────────────────────────────────────────────────────
  async _loadMonthly(year) {
    try {
      const entity = this._config.entity || 'sensor.unknown';
      const resp   = await fetch(
        `/api/sensor_history/monthly?entity_id=${entity}&year=${year}`,
        { headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` } }
      );
      if (resp.ok) { this._data[year] = await resp.json(); this._loadError = false; return; }
      this._loadError = resp.status !== 404;
    } catch (e) { this._loadError = true; }
    this._data[year] = []; // Aucune donnée en base pour cette année (ou erreur réseau/auth — voir _loadError)
  }

  async _loadDaily(year, month) {
    const key = `${year}_${month}`;
    if (this._dailyData[key]) return;
    try {
      const entity = this._config.entity || 'sensor.unknown';
      const resp   = await fetch(
        `/api/sensor_history/daily?entity_id=${entity}&year=${year}&month=${month}`,
        { headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` } }
      );
      if (resp.ok) {
        const rows = await resp.json();
        // Enrichir avec le nom du jour
        this._dailyData[key] = rows.map(r => {
          const d = new Date(r.date);
          return { ...r, day: d.getDate(), dayName: DAYS_FR[d.getDay()] };
        });
        this._loadError = false;
        return;
      }
      this._loadError = resp.status !== 404;
    } catch (e) { this._loadError = true; }
    this._dailyData[key] = []; // Aucune donnée en base pour ce mois (ou erreur réseau/auth — voir _loadError)
  }

  // ── Drill-down entry ──────────────────────────────────────────────────────
  async _drillInto(monthIndex) {
    this._drillMonth = monthIndex; // 1-based
    const container  = this.shadowRoot.getElementById('tab-content');
    container.innerHTML = `<div class="loading"><div class="spinner"></div> Chargement…</div>`;
    await this._loadDaily(this._currentYear, monthIndex);
    this._render();
  }

  // ── Main render ───────────────────────────────────────────────────────────
  _render() {
    const name  = this._config.name || this._config.entity || 'Capteur';
    const crumb = this.shadowRoot.getElementById('breadcrumb');
    const tabs  = this.shadowRoot.getElementById('tabs-bar');

    if (this._drillMonth) {
      // Vue mensuelle détaillée
      const monthName = MONTHS_FR[this._drillMonth - 1];
      this.shadowRoot.getElementById('card-title').textContent =
        `${name} — ${monthName} ${this._currentYear}`;
      this.shadowRoot.getElementById('header-meta').innerHTML = '';
      this.shadowRoot.getElementById('breadcrumb-label').textContent =
        `${monthName} ${this._currentYear}`;
      crumb.style.display = 'flex';
      tabs.style.display  = 'none';
      this._renderDrillStats();
      this._renderDrillContent();
    } else {
      // Vue annuelle
      const data  = this._data[this._currentYear] || [];
      const stats = this._getStats(data);
      this.shadowRoot.getElementById('card-title').textContent =
        `Log : ${name} ${this._currentYear}`;
      const metaEl = this.shadowRoot.getElementById('header-meta');
      if (stats) metaEl.innerHTML = `
        <span>Jour le plus chaud : ${stats.hotDay.month}, ${stats.hotDay.max.toFixed(1)} ${this._config.unit||'°C'}</span>
        <span>Jour le plus froid : ${stats.coldDay.month}, ${stats.coldDay.min.toFixed(1)} ${this._config.unit||'°C'}</span>
      `;
      crumb.style.display = 'none';
      tabs.style.display  = 'flex';
      this._renderAnnualStats(data, stats);
      this._renderTabContent();
    }
  }

  // ── Annual stats bar ──────────────────────────────────────────────────────
  _getStats(data) {
    if (!data || !data.length) return null;
    return {
      hotDay:  data.reduce((a,b) => b.max > a.max ? b : a),
      coldDay: data.reduce((a,b) => b.min < a.min ? b : a),
      yearAvg: (data.reduce((s,d) => s+d.avg, 0) / data.length).toFixed(1),
    };
  }

  _renderAnnualStats(data, stats) {
    const el = this.shadowRoot.getElementById('stats-bar');
    if (!stats) { el.innerHTML=''; return; }
    const u = this._config.unit||'°C';
    el.innerHTML = `
      <div class="stat-chip hot">
        <span class="label">Max annuel</span>
        <span class="value">${stats.hotDay.max.toFixed(1)} ${u} — ${stats.hotDay.month}</span>
      </div>
      <div class="stat-chip cold">
        <span class="label">Min annuel</span>
        <span class="value">${stats.coldDay.min.toFixed(1)} ${u} — ${stats.coldDay.month}</span>
      </div>
      <div class="stat-chip">
        <span class="label">Moyenne annuelle</span>
        <span class="value">${stats.yearAvg} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">Mois enregistrés</span>
        <span class="value">${data.length} / 12</span>
      </div>
    `;
  }

  // ── Drill stats bar ───────────────────────────────────────────────────────
  _renderDrillStats() {
    const key  = `${this._currentYear}_${this._drillMonth}`;
    const data = this._dailyData[key] || [];
    const el   = this.shadowRoot.getElementById('stats-bar');
    if (!data.length) { el.innerHTML=''; return; }
    const u      = this._config.unit||'°C';
    const hotDay = data.reduce((a,b) => b.max > a.max ? b : a);
    const cldDay = data.reduce((a,b) => b.min < a.min ? b : a);
    const avg    = (data.reduce((s,d) => s+d.avg, 0) / data.length).toFixed(1);
    el.innerHTML = `
      <div class="stat-chip hot">
        <span class="label">Jour le plus chaud</span>
        <span class="value">${hotDay.day} ${hotDay.dayName}, ${hotDay.max.toFixed(1)} ${u}</span>
      </div>
      <div class="stat-chip cold">
        <span class="label">Jour le plus froid</span>
        <span class="value">${cldDay.day} ${cldDay.dayName}, ${cldDay.min.toFixed(1)} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">Moyenne du mois</span>
        <span class="value">${avg} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">Jours enregistrés</span>
        <span class="value">${data.length}</span>
      </div>
    `;
  }

  // ── Tab content dispatcher ────────────────────────────────────────────────
  _renderTabContent() {
    Object.values(this._charts).forEach(c => c.destroy());
    this._charts = {};
    const container = this.shadowRoot.getElementById('tab-content');
    const data      = this._data[this._currentYear] || [];
    switch (this._activeTab) {
      case 'table':     this._renderMonthlyTable(container, data);   break;
      case 'bars':      this._renderMonthlyBars(container, data);    break;
      case 'variation': this._renderMonthlyVariation(container, data); break;
      case 'compare':   this._renderCompare(container);              break;
      case 'settings':  this._renderSettings(container);             break;
    }
  }

  _renderSettings(container) {
    const entity = this._config.entity || 'sensor.unknown';
    const name   = this._config.name || entity;
    container.innerHTML = `
      <div class="settings-panel">
        <div class="settings-row">
          <span class="settings-label">Capteur</span>
          <span class="settings-value">${name}</span>
        </div>
        <div class="settings-row">
          <span class="settings-label">Entity ID</span>
          <span class="settings-value">${entity}</span>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row settings-row--stack">
          <span class="settings-label">Sauvegarde</span>
          <span class="settings-sub">Télécharge une copie de la base SQLite complète (tous les capteurs suivis, toutes les années). Les mesures de l'heure en cours sont enregistrées avant le téléchargement.</span>
          <button class="settings-btn" id="btn-backup">💾 Télécharger une sauvegarde (.db)</button>
          <span class="settings-status" id="backup-status"></span>
        </div>
      </div>
    `;
    const btn    = container.querySelector('#btn-backup');
    const status = container.querySelector('#backup-status');
    btn.addEventListener('click', async () => {
      btn.disabled    = true;
      btn.textContent = '⏳ Préparation…';
      status.textContent = '';
      status.className   = 'settings-status';
      try {
        const resp = await fetch('/api/sensor_history/backup', {
          headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` }
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `sensor_history-${new Date().toISOString().slice(0,10)}.db`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        status.textContent = '✓ Sauvegarde téléchargée.';
        status.className   = 'settings-status settings-status--ok';
      } catch (e) {
        status.textContent = "✗ Échec du téléchargement — vérifiez la connexion à Home Assistant.";
        status.className   = 'settings-status settings-status--error';
      } finally {
        btn.disabled    = false;
        btn.textContent = '💾 Télécharger une sauvegarde (.db)';
      }
    });
  }

  // ── Drill content (table + bars + variation, journalier) ─────────────────
  _renderDrillContent() {
    Object.values(this._charts).forEach(c => c.destroy());
    this._charts = {};
    const key       = `${this._currentYear}_${this._drillMonth}`;
    const data      = this._dailyData[key] || [];
    const container = this.shadowRoot.getElementById('tab-content');
    this._renderDailyTable(container, data);
    // Les canvas existent déjà dans le DOM (au-dessus du tableau) ; Chart.js s'y attache ensuite
    setTimeout(() => {
      this._renderDailyBars(data);
      this._renderDailyVariation(data);
    }, 50);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  VUES ANNUELLES
  // ═══════════════════════════════════════════════════════════════════════════

  async _renderMonthlyTable(container, data) {
    const u = this._config.unit||'°C';
    if (!data.length) {
      container.innerHTML = this._loadError
        ? `<div class="no-data">
            <div class="no-data-icon">⚠️</div>
            <div class="no-data-title">Connexion à l'API impossible</div>
            <div class="no-data-sub">Vérifiez que le jeton d'accès longue durée de la carte est valide et que Home Assistant répond.</div>
          </div>`
        : `<div class="no-data">
            <div class="no-data-icon">📭</div>
            <div class="no-data-title">Aucune donnée disponible</div>
            <div class="no-data-sub">Les données seront enregistrées à partir de ce soir à minuit.</div>
          </div>`;
      return;
    }
    const sorted = [...data].sort((a,b) => {
      const col = this._sortCol;
      const va = col === 'month' ? MONTHS_FR.indexOf(a.month) : a[col];
      const vb = col === 'month' ? MONTHS_FR.indexOf(b.month) : b[col];
      return typeof va === 'string' ? va.localeCompare(vb)*this._sortDir : (va-vb)*this._sortDir;
    });
    const trendIcon = (curr, prev) => {
      if (!prev) return '<span class="trend-same">—</span>';
      if (curr.avg > prev.avg + 0.2) return '<span class="trend-up">🔴 ▲</span>';
      if (curr.avg < prev.avg - 0.2) return '<span class="trend-down">🟢 ▼</span>';
      return '<span class="trend-same">⚪ =</span>';
    };
    const th = (col, label) => {
      const active = this._sortCol === col ? ' sorted' : '';
      const arr    = this._sortCol === col ? (this._sortDir > 0 ? ' ▲' : ' ▼') : ' ↕';
      const sort   = this._sortCol === col ? (this._sortDir > 0 ? 'ascending' : 'descending') : 'none';
      return `<th class="${active}" data-col="${col}" tabindex="0" role="button" aria-sort="${sort}">${label}<span class="sort-arrow">${arr}</span></th>`;
    };
    container.innerHTML = `
      <table class="data-table">
        <thead><tr>
          ${th('month','Mois')} ${th('avg',`Avg (${u})`)}
          ${th('min',`Min (${u})`)} ${th('max',`Max (${u})`)}
          <th title="Variation de plus de 0.2° par rapport au mois précédent">Tendance</th>
        </tr></thead>
        <tbody>${sorted.map((row, i) => {
          const prev = i > 0 ? sorted[i-1] : null;
          const idx  = MONTHS_FR.indexOf(row.month) + 1;
          return `<tr>
            <td colspan="1" style="text-align:left">
              <button class="month-btn" data-month="${idx}">
                ▶ ${String(idx).padStart(2,'0')}. ${row.month}
              </button>
            </td>
            <td>${row.avg.toFixed(1)}</td>
            <td>${row.min.toFixed(1)}</td>
            <td>${row.max.toFixed(1)}</td>
            <td>${trendIcon(row, prev)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
      <div class="chart-title" style="margin-top:24px">Variation sur l'année passée (données journalières)</div>
      <div class="chart-wrap" style="height:220px"><canvas id="chart-yearly-trend"></canvas></div>`;
    container.querySelectorAll('th[data-col]').forEach(th => {
      const sort = () => {
        if (this._sortCol === th.dataset.col) this._sortDir *= -1;
        else { this._sortCol = th.dataset.col; this._sortDir = 1; }
        this._renderTabContent();
      };
      th.addEventListener('click', sort);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(); }
      });
    });
    container.querySelectorAll('.month-btn').forEach(btn => {
      btn.addEventListener('click', () => this._drillInto(parseInt(btn.dataset.month)));
    });
    // Année glissante : 12 mois se terminant au mois courant (date du jour)
    const today      = new Date();
    const todayMonth = today.getMonth();   // 0-based
    const todayYear  = today.getFullYear();
    // Générer les 12 slots mensuels (du plus ancien au plus récent)
    const slots = Array.from({length: 12}, (_, i) => {
      let m = todayMonth - (11 - i);
      let y = todayYear;
      if (m < 0) { m += 12; y -= 1; }
      return { monthIdx: m, year: y };
    });
    // Charger les données journalières de chaque slot
    for (const slot of slots) {
      await this._loadDaily(slot.year, slot.monthIdx + 1);
    }
    // Aplatir tous les jours dans l'ordre chronologique
    const dailyPts = [];
    for (const slot of slots) {
      const key  = `${slot.year}_${slot.monthIdx + 1}`;
      const days = (this._dailyData[key] || []).slice().sort((a,b) => a.day - b.day);
      days.forEach(d => {
        dailyPts.push({
          label:        `${d.day} ${MONTHS_SHORT[slot.monthIdx]} ${slot.year}`,
          monthLabel:   `${MONTHS_SHORT[slot.monthIdx]} ${slot.year}`,
          isFirstOfMonth: d.day === 1,
          avg: d.avg, min: d.min, max: d.max,
        });
      });
    }
    if (!dailyPts.length) return;
    // Régression linéaire sur la moyenne journalière
    const vn     = dailyPts.length;
    const vsumX  = (vn*(vn-1))/2;
    const vsumY  = dailyPts.reduce((s,p)=>s+p.avg,0);
    const vsumXY = dailyPts.reduce((s,p,i)=>s+i*p.avg,0);
    const vsumX2 = dailyPts.reduce((s,_,i)=>s+i*i,0);
    const slope  = (vn*vsumXY - vsumX*vsumY) / (vn*vsumX2 - vsumX*vsumX);
    const interc = (vsumY - slope*vsumX) / vn;
    const trend  = dailyPts.map((_,i) => parseFloat((slope*i+interc).toFixed(1)));
    this._onChartReady('chart-yearly-trend', () => {
      const ctx = this.shadowRoot.getElementById('chart-yearly-trend')?.getContext('2d');
      if (!ctx) return;
      this._charts.yearlyTrend = new Chart(ctx, {
        type: 'line',
        data: {
          labels: dailyPts.map(p => p.label),
          datasets: [
            { label:`Max (${u})`, data: dailyPts.map(p=>parseFloat(p.max.toFixed(1))),
              borderColor:'rgba(79,195,247,0.45)', backgroundColor:'rgba(79,195,247,0.1)',
              borderWidth:1, pointRadius:0, tension:0.3, fill:'+1' },
            { label:`Avg (${u})`, data: dailyPts.map(p=>parseFloat(p.avg.toFixed(1))),
              borderColor:'#c6e234', backgroundColor:'transparent',
              borderWidth:2, pointRadius:0, tension:0.3, fill:false },
            { label:`Min (${u})`, data: dailyPts.map(p=>parseFloat(p.min.toFixed(1))),
              borderColor:'rgba(79,195,247,0.45)', backgroundColor:'rgba(79,195,247,0.1)',
              borderWidth:1, pointRadius:0, tension:0.3, fill:false },
            { label:'Tendance', data: trend,
              borderColor:'rgba(200,200,200,0.45)', backgroundColor:'transparent',
              borderWidth:1.5, borderDash:[5,4], pointRadius:0, tension:0, fill:false }
          ]
        },
        options: {
          responsive:true, maintainAspectRatio:false,
          interaction:{ mode:'index', intersect:false },
          plugins:{
            legend:{ labels:{color:'#7eb8d4',font:{size:11},boxWidth:16} },
            tooltip:{ callbacks:{
              title: items => items[0]?.label || '',
              label: c=>` ${c.dataset.label}: ${c.raw} ${u}`
            }}
          },
          scales:{
            x:{
              ticks:{
                color:'#7eb8d4', font:{size:10}, maxRotation:0,
                callback: (_, i) => dailyPts[i]?.isFirstOfMonth ? dailyPts[i].monthLabel : ''
              },
              grid:{color:'rgba(255,255,255,0.05)'}
            },
            y:{ ticks:{color:'#7eb8d4',callback:v=>`${v}°`}, grid:{color:'rgba(255,255,255,0.07)'} }
          }
        }
      });
    });
  }

  _renderMonthlyBars(container, data) {
    const u = this._config.unit||'°C';
    if (!data.length) { container.innerHTML = this._emptyChartHtml(); return; }
    const maxAvg = Math.max(...data.map(d => d.avg));
    const now    = new Date();
    container.innerHTML = `
      <div class="chart-title">Température Moyenne par Mois</div>
      <div class="chart-wrap"><canvas id="chart-bars"></canvas></div>`;
    this._onChartReady('chart-bars', () => {
      const ctx = this.shadowRoot.getElementById('chart-bars')?.getContext('2d');
      if (!ctx) return;
      this._charts.bars = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: data.map(d => `${d.monthShort} ${d.year}`),
          datasets: [{
            data: data.map(d => parseFloat(d.avg.toFixed(1))),
            backgroundColor: data.map((d,i) => {
              if (d.avg === maxAvg) return '#ef5350';
              if (i === now.getMonth() && d.year === now.getFullYear()) return '#1565c0';
              return '#29b6f6';
            }),
            borderRadius: 4, borderSkipped: false,
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: {display:false},
            tooltip: { callbacks: { label: c => ` ${c.raw} ${u}` } } },
          scales: {
            x: { ticks: {color:'#7eb8d4',font:{size:11}}, grid: {color:'rgba(255,255,255,0.05)'} },
            y: { ticks: {color:'#7eb8d4', callback: v=>`${v}°`}, grid: {color:'rgba(255,255,255,0.07)'} }
          },
          onClick: (e, els) => {
            if (els.length) this._drillInto(MONTHS_FR.indexOf(data[els[0].index].month) + 1);
          },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        },
        plugins: [BAR_LABELS_PLUGIN]
      });
    });
  }

  _renderMonthlyVariation(container, data) {
    const u = this._config.unit||'°C';
    if (!data.length) { container.innerHTML = this._emptyChartHtml(); return; }
    container.innerHTML = `
      <div class="chart-title">Variation de température — Min / Moy / Max</div>
      <div class="chart-wrap"><canvas id="chart-var"></canvas></div>`;
    this._onChartReady('chart-var', () => {
      const ctx = this.shadowRoot.getElementById('chart-var')?.getContext('2d');
      if (!ctx) return;
      this._charts.variation = new Chart(ctx, {
        type: 'line',
        data: {
          labels: data.map(d => `${d.monthShort} ${d.year}`),
          datasets: [
            { label:`Max (${u})`, data: data.map(d=>parseFloat(d.max.toFixed(1))),
              borderColor:'rgba(79,195,247,0.6)', backgroundColor:'rgba(79,195,247,0.25)',
              borderWidth:2, pointBackgroundColor:'#4fc3f7', pointRadius:4, fill:'+1', tension:0.4 },
            { label:`Avg (${u})`, data: data.map(d=>parseFloat(d.avg.toFixed(1))),
              borderColor:'#c6e234', backgroundColor:'transparent',
              borderWidth:2.5, pointBackgroundColor:'#c6e234', pointRadius:4, fill:false, tension:0.4 },
            { label:`Min (${u})`, data: data.map(d=>parseFloat(d.min.toFixed(1))),
              borderColor:'rgba(79,195,247,0.4)', backgroundColor:'rgba(79,195,247,0.1)',
              borderWidth:2, pointBackgroundColor:'#4fc3f7', pointRadius:4, fill:'-1', tension:0.4 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode:'index', intersect:false },
          plugins: {
            legend: { labels: {color:'#7eb8d4',font:{size:11},boxWidth:16} },
            tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw} ${u}` } }
          },
          scales: {
            x: { ticks:{color:'#7eb8d4',font:{size:11}}, grid:{color:'rgba(255,255,255,0.05)'} },
            y: { ticks:{color:'#7eb8d4',callback:v=>`${v}°`}, grid:{color:'rgba(255,255,255,0.07)'} }
          }
        }
      });
    });
  }

  async _renderCompare(container) {
    container.innerHTML = `<div class="loading"><div class="spinner"></div> Chargement…</div>`;
    const years = [this._currentYear, this._currentYear-1, this._currentYear-2];
    for (const y of years) { if (!this._data[y]) await this._loadMonthly(y); }
    if (years.every(y => !(this._data[y]||[]).length)) {
      container.innerHTML = this._emptyChartHtml();
      return;
    }
    const u      = this._config.unit||'°C';
    const colors = ['#4fc3f7','#ffca28','#ef9a9a'];
    container.innerHTML = `
      <div class="chart-title">Comparaison — ${years.join(' / ')}</div>
      <div class="chart-wrap"><canvas id="chart-cmp"></canvas></div>`;
    this._onChartReady('chart-cmp', () => {
      const ctx = this.shadowRoot.getElementById('chart-cmp')?.getContext('2d');
      if (!ctx) return;
      this._charts.compare = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: MONTHS_SHORT,
          datasets: years.map((y,i) => ({
            label: String(y),
            data: MONTHS_SHORT.map((_,mi) => {
              const d = (this._data[y]||[]).find(r => MONTHS_FR.indexOf(r.month) === mi);
              return d ? parseFloat(d.avg.toFixed(1)) : null;
            }),
            backgroundColor: colors[i], borderRadius: 3,
          }))
        },
        options: {
          responsive: true, maintainAspectRatio: false, interaction: {mode:'index', intersect:false},
          plugins: {
            legend: { labels:{color:'#7eb8d4',font:{size:11}} },
            tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw} ${u}` } }
          },
          scales: {
            x: { ticks:{color:'#7eb8d4',font:{size:11}}, grid:{color:'rgba(255,255,255,0.05)'} },
            y: { ticks:{color:'#7eb8d4',callback:v=>`${v}°`}, grid:{color:'rgba(255,255,255,0.07)'} }
          }
        }
      });
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  VUES JOURNALIÈRES (drill-down)
  // ═══════════════════════════════════════════════════════════════════════════

  _renderDailyTable(container, data) {
    const u = this._config.unit||'°C';
    if (!data.length) {
      container.innerHTML = this._loadError
        ? `<div class="no-data">
            <div class="no-data-icon">⚠️</div>
            <div class="no-data-title">Connexion à l'API impossible</div>
            <div class="no-data-sub">Vérifiez que le jeton d'accès longue durée de la carte est valide et que Home Assistant répond.</div>
          </div>`
        : `<div class="no-data">
            <div class="no-data-icon">📭</div>
            <div class="no-data-title">Aucune donnée pour ce mois</div>
            <div class="no-data-sub">Ce mois n'a pas encore été enregistré en base.</div>
          </div>`;
      return;
    }
    const trendIcon = (curr, prev) => {
      if (!prev) return '<span class="trend-same">—</span>';
      if (curr.avg > prev.avg + 0.1) return '<span class="trend-up">🔴 ▲</span>';
      if (curr.avg < prev.avg - 0.1) return '<span class="trend-down">🟢 ▼</span>';
      return '<span class="trend-same">⚪ =</span>';
    };
    container.innerHTML = `
      <div class="chart-title">Température moyenne</div>
      <div class="chart-wrap"><canvas id="chart-daily-bars"></canvas></div>
      <div class="chart-title" style="margin-top:16px">Variation de température</div>
      <div class="chart-wrap"><canvas id="chart-daily-var"></canvas></div>
      <table class="data-table" style="margin-top:24px">
        <thead><tr>
          <th style="text-align:right">#</th>
          <th style="text-align:left">Jour</th>
          <th>Avg (${u})</th><th>Min (${u})</th><th>Max (${u})</th>
          <th title="Variation de plus de 0.1° par rapport au jour précédent">Tendance</th>
        </tr></thead>
        <tbody>${data.map((row, i) => `
          <tr>
            <td>${row.day}</td>
            <td class="col-name" style="text-align:left">${row.dayName}</td>
            <td>${row.avg.toFixed(1)}</td>
            <td>${row.min.toFixed(1)}</td>
            <td>${row.max.toFixed(1)}</td>
            <td>${trendIcon(row, i>0 ? data[i-1] : null)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    `;
  }

  _renderDailyBars(data) {
    const u           = this._config.unit||'°C';
    const month       = this._drillMonth;
    const year        = this._currentYear;
    const daysInMonth = new Date(year, month, 0).getDate();
    const dataMap     = {};
    data.forEach(d => { dataMap[d.day] = d; });
    const allDays     = Array.from({length: daysInMonth}, (_, i) => i + 1);
    const avgs        = allDays.map(day => dataMap[day] ? parseFloat(dataMap[day].avg.toFixed(1)) : null);
    const validAvgs   = avgs.filter(v => v !== null);
    const maxAvg      = validAvgs.length ? Math.max(...validAvgs) : null;
    const minAvg      = validAvgs.length ? Math.min(...validAvgs) : null;
    this._onChartReady('chart-daily-bars', () => {
    const ctx         = this.shadowRoot.getElementById('chart-daily-bars')?.getContext('2d');
    if (!ctx) return;
    this._charts.dailyBars = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: allDays.map(day => `${day} ${MONTHS_SHORT[month-1]}`),
        datasets: [{
          data: avgs,
          backgroundColor: avgs.map(v => {
            if (v === null) return 'transparent';
            if (v === maxAvg) return '#ef5350';
            if (v === minAvg) return '#4fc3f7';
            return '#29b6f6';
          }),
          borderRadius: 3, borderSkipped: false,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend:{display:false},
          tooltip: { callbacks: { label: c => c.raw !== null ? ` ${c.raw} ${u}` : ' Pas de données' } } },
        scales: {
          x: { ticks:{color:'#7eb8d4',font:{size:10},maxRotation:45}, grid:{color:'rgba(255,255,255,0.05)'} },
          y: { ticks:{color:'#7eb8d4',callback:v=>`${v}°`}, grid:{color:'rgba(255,255,255,0.07)'} }
        }
      },
      plugins: [BAR_LABELS_PLUGIN]
    });
    });
  }

  _renderDailyVariation(data) {
    const u           = this._config.unit||'°C';
    const month       = this._drillMonth;
    const year        = this._currentYear;
    const daysInMonth = new Date(year, month, 0).getDate();
    const dataMap     = {};
    data.forEach(d => { dataMap[d.day] = d; });
    const allDays     = Array.from({length: daysInMonth}, (_, i) => i + 1);
    const allData     = allDays.map(day => dataMap[day] || null);
    this._onChartReady('chart-daily-var', () => {
    const ctx = this.shadowRoot.getElementById('chart-daily-var')?.getContext('2d');
    if (!ctx) return;
    const labels = allDays.map(day => `${day} ${MONTHS_SHORT[month-1]}`);
    this._charts.dailyVar = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label:`Max (${u})`, data: allData.map(d=>d?d.max:null),
            borderColor:'rgba(79,195,247,0.6)', backgroundColor:'rgba(79,195,247,0.25)',
            borderWidth:2, pointBackgroundColor:'#4fc3f7', pointRadius:4, fill:'+1', tension:0.4, spanGaps:false },
          { label:`Avg (${u})`, data: allData.map(d=>d?d.avg:null),
            borderColor:'#c6e234', backgroundColor:'transparent',
            borderWidth:2.5, pointBackgroundColor:'#c6e234', pointRadius:4, fill:false, tension:0.4, spanGaps:false },
          { label:`Min (${u})`, data: allData.map(d=>d?d.min:null),
            borderColor:'rgba(79,195,247,0.4)', backgroundColor:'rgba(79,195,247,0.1)',
            borderWidth:2, pointBackgroundColor:'#4fc3f7', pointRadius:4, fill:'-1', tension:0.4, spanGaps:false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { labels:{color:'#7eb8d4',font:{size:11},boxWidth:16} },
          tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw} ${u}` } }
        },
        scales: {
          x: { ticks:{color:'#7eb8d4',font:{size:10},maxRotation:45}, grid:{color:'rgba(255,255,255,0.05)'} },
          y: { ticks:{color:'#7eb8d4',callback:v=>`${v}°`}, grid:{color:'rgba(255,255,255,0.07)'} }
        }
      }
    });
    });
  }

  getCardSize() { return 8; }

  static getConfigElement() {
    return document.createElement('sensor-history-card-editor');
  }

  static getStubConfig(hass) {
    const sensors = hass ? Object.keys(hass.states).filter(e => e.startsWith('sensor.')) : [];
    return { entity: sensors[0] || '', name: '', unit: '°C' };
  }
}

// ── Éditeur visuel (Paramètres → carte → icône éditeur visuel) ──────────────
const EDITOR_SCHEMA = [
  { name: 'entity', required: true, selector: { entity: { domain: 'sensor' } } },
  { name: 'name',   selector: { text: {} } },
  { name: 'unit',   selector: { text: {} } },
];
const EDITOR_LABELS = {
  entity: 'Capteur',
  name:   'Nom affiché (facultatif)',
  unit:   'Unité (ex. °C — facultatif)',
};

class SensorHistoryCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.schema = EDITOR_SCHEMA;
      this._form.computeLabel = (s) => EDITOR_LABELS[s.name] || s.name;
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        this.dispatchEvent(new CustomEvent('config-changed', {
          detail: { config: ev.detail.value }, bubbles: true, composed: true
        }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = this._config;
  }
}

customElements.define('sensor-history-card', SensorHistoryCard);
customElements.define('sensor-history-card-editor', SensorHistoryCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'sensor-history-card',
  name: 'Sensor History (SQLite)',
  description: "Historique long terme d'un capteur (SQLite), façon Domoticz.",
});

console.info('%c sensor-history-card chargée ✓', 'color:#4fc3f7;font-weight:bold;');
