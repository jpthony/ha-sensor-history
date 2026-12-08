/**
 * sensor-history-card.js
 * Carte Lovelace custom - Historique capteur longue durée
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

// Noms français canoniques : utilisés pour trier/associer les données du backend
// (qui renvoie toujours "month" en français), jamais affichés tels quels si la
// langue de la carte est "en" - voir MONTHS / MONTHS_SHORT / DAYS ci-dessous.
const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

const MONTHS = {
  fr: MONTHS_FR,
  en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
};
const MONTHS_SHORT = {
  fr: ['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'],
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
};
const DAYS = {
  fr: ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'],
  en: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
};

const TAB_KEYS = { table:'tabTable', bars:'tabBars', variation:'tabVariation', compare:'tabCompare', settings:'tabSettings' };

const I18N = {
  fr: {
    yearLabel: 'Année :', back: '← Retour',
    tabTable: '📋 Tableau mensuel', tabBars: '📊 Moyennes', tabVariation: '📈 Variation',
    tabCompare: '🔄 Comparaison', tabSettings: '⚙️ Paramètres',
    loading: 'Chargement…',
    hottestDay: 'Jour le plus chaud', coldestDay: 'Jour le plus froid',
    yearlyMax: 'Max annuel', yearlyMin: 'Min annuel', yearlyAvg: 'Moyenne annuelle',
    monthsRecorded: 'Mois enregistrés', monthlyAvg: 'Moyenne du mois', daysRecorded: 'Jours enregistrés',
    colMonth: 'Mois', colDay: 'Jour', colTrend: 'Tendance',
    trendTitleMonthly: 'Variation de plus de 0.2° par rapport au mois précédent',
    trendTitleDaily:   'Variation de plus de 0.1° par rapport au jour précédent',
    noDataTitle: 'Aucune donnée disponible',
    noDataSubYear: 'Les données seront enregistrées à partir de ce soir à minuit.',
    noDataTitleMonth: 'Aucune donnée pour ce mois',
    noDataSubMonth: "Ce mois n'a pas encore été enregistré en base.",
    noDataSubChart: "Consultez l'onglet Tableau mensuel pour plus de détails.",
    errorTitle: "Connexion à l'API impossible",
    errorSub: "Vérifiez que le jeton d'accès longue durée de la carte est valide et que Home Assistant répond.",
    chartUnavailable: 'Graphique indisponible - bibliothèque de graphiques non chargée (vérifiez votre connexion).',
    noDataPoint: 'Pas de données',
    chartMonthlyAvg: 'Moyenne par mois',
    chartMonthlyVar: 'Variation - Min / Moy / Max',
    chartYearlyTrend: "Variation sur l'année passée (données journalières)",
    chartCompare: 'Comparaison', chartDailyAvg: 'Moyenne', chartDailyVar: 'Variation',
    trendLabel: 'Tendance',
    settingsSensor: 'Capteur', settingsEntityId: 'Entity ID', settingsBackup: 'Sauvegarde',
    settingsBackupDesc: "Télécharge une copie de la base SQLite complète (tous les capteurs suivis, toutes les années). Les mesures de l'heure en cours sont enregistrées avant le téléchargement.",
    settingsBackupBtn: '💾 Télécharger une sauvegarde (.db)',
    settingsBackupBusy: '⏳ Préparation…',
    settingsBackupOk: '✓ Sauvegarde téléchargée.',
    settingsBackupErr: '✗ Échec du téléchargement - vérifiez la connexion à Home Assistant.',
    settingsImport: 'Historique Home Assistant',
    settingsImportDesc: "Récupère l'historique déjà enregistré par Home Assistant (statistiques long terme) pour ce capteur et comble les jours manquants dans cette base. N'écrase jamais une journée déjà enregistrée ici.",
    settingsImportBtn: "📥 Importer l'historique Home Assistant",
    settingsImportBusy: '⏳ Import en cours…',
    settingsImportOk: '✓ {n} jour(s) importé(s) ({from} → {to}).',
    settingsImportEmpty: 'Aucune nouvelle donnée trouvée. Vérifiez que ce capteur a des statistiques long terme dans Home Assistant (state_class: measurement).',
    settingsImportErr: "✗ Échec de l'import - vérifiez la connexion à Home Assistant.",
    settingsCsv: 'Export / Import CSV',
    settingsCsvDesc: "Exporte l'historique de ce capteur en CSV (entity_id,date,min,max,avg,samples), ou importe un fichier CSV dans ce format. Une ligne pour un autre capteur est ignorée. L'import écrase les journées déjà présentes en base pour les dates du fichier.",
    settingsCsvExportBtn: '📄 Exporter en CSV',
    settingsCsvImportBtn: '📂 Importer un CSV',
    settingsCsvBusy: '⏳ Traitement…',
    settingsCsvExportOk: '✓ Export téléchargé.',
    settingsCsvExportErr: "✗ Échec de l'export - vérifiez la connexion à Home Assistant.",
    settingsCsvImportOk: '✓ {n} ligne(s) importée(s) ({from} → {to}){skippedTxt}.',
    settingsCsvImportSkipped: ', {k} ignorée(s)',
    settingsCsvImportMismatch: ', {m} pour un autre capteur',
    settingsCsvImportAllMismatch: "✗ Ce fichier contient {m} ligne(s) pour un autre capteur (entity_id différent) - rien n'a été importé ici.",
    settingsCsvImportEmpty: 'Aucune ligne valide dans ce fichier. Format attendu : entity_id,date,min,max,avg,samples.',
    settingsCsvImportErr: "✗ Échec de l'import - vérifiez le fichier et la connexion à Home Assistant.",
    configEntityRequired: 'sensor-history-card: "entity" est obligatoire dans la configuration de la carte.',
    editorSensor: 'Capteur', editorName: 'Nom affiché (facultatif)',
    editorUnit: 'Unité (ex. °C - facultatif)', editorLanguage: 'Langue',
  },
  en: {
    yearLabel: 'Year:', back: '← Back',
    tabTable: '📋 Monthly table', tabBars: '📊 Averages', tabVariation: '📈 Variation',
    tabCompare: '🔄 Comparison', tabSettings: '⚙️ Settings',
    loading: 'Loading…',
    hottestDay: 'Hottest day', coldestDay: 'Coldest day',
    yearlyMax: 'Yearly max', yearlyMin: 'Yearly min', yearlyAvg: 'Yearly average',
    monthsRecorded: 'Months recorded', monthlyAvg: 'Monthly average', daysRecorded: 'Days recorded',
    colMonth: 'Month', colDay: 'Day', colTrend: 'Trend',
    trendTitleMonthly: 'More than 0.2° change from the previous month',
    trendTitleDaily:   'More than 0.1° change from the previous day',
    noDataTitle: 'No data available',
    noDataSubYear: 'Data will start recording from tonight.',
    noDataTitleMonth: 'No data for this month',
    noDataSubMonth: 'This month has not been recorded yet.',
    noDataSubChart: 'See the Monthly table tab for details.',
    errorTitle: 'Cannot reach the API',
    errorSub: "Check that the card's long-lived access token is valid and that Home Assistant is responding.",
    chartUnavailable: 'Chart unavailable - charting library failed to load (check your connection).',
    noDataPoint: 'No data',
    chartMonthlyAvg: 'Average by Month',
    chartMonthlyVar: 'Variation - Min / Avg / Max',
    chartYearlyTrend: 'Variation over the past year (daily data)',
    chartCompare: 'Comparison', chartDailyAvg: 'Average', chartDailyVar: 'Variation',
    trendLabel: 'Trend',
    settingsSensor: 'Sensor', settingsEntityId: 'Entity ID', settingsBackup: 'Backup',
    settingsBackupDesc: "Downloads a copy of the complete SQLite database (all tracked sensors, all years). The current hour's readings are saved before the download.",
    settingsBackupBtn: '💾 Download a backup (.db)',
    settingsBackupBusy: '⏳ Preparing…',
    settingsBackupOk: '✓ Backup downloaded.',
    settingsBackupErr: '✗ Download failed - check the connection to Home Assistant.',
    settingsImport: 'Home Assistant history',
    settingsImportDesc: "Pulls this sensor's existing Home Assistant history (long-term statistics) and fills in missing days in this database. Never overwrites a day already recorded here.",
    settingsImportBtn: '📥 Import Home Assistant history',
    settingsImportBusy: '⏳ Importing…',
    settingsImportOk: '✓ Imported {n} day(s) ({from} → {to}).',
    settingsImportEmpty: 'No new data found. Check that this sensor has long-term statistics in Home Assistant (state_class: measurement).',
    settingsImportErr: '✗ Import failed - check the connection to Home Assistant.',
    settingsCsv: 'CSV export / import',
    settingsCsvDesc: "Exports this sensor's history as CSV (entity_id,date,min,max,avg,samples), or imports a CSV file in that format. A row for another sensor is skipped. Importing overwrites any day already in the database for the dates in the file.",
    settingsCsvExportBtn: '📄 Export as CSV',
    settingsCsvImportBtn: '📂 Import a CSV',
    settingsCsvBusy: '⏳ Processing…',
    settingsCsvExportOk: '✓ Export downloaded.',
    settingsCsvExportErr: '✗ Export failed - check the connection to Home Assistant.',
    settingsCsvImportOk: '✓ Imported {n} row(s) ({from} → {to}){skippedTxt}.',
    settingsCsvImportSkipped: ', {k} skipped',
    settingsCsvImportMismatch: ', {m} for another sensor',
    settingsCsvImportAllMismatch: "✗ This file contains {m} row(s) for another sensor (different entity_id) - nothing was imported here.",
    settingsCsvImportEmpty: 'No valid rows in this file. Expected format: entity_id,date,min,max,avg,samples.',
    settingsCsvImportErr: '✗ Import failed - check the file and the connection to Home Assistant.',
    configEntityRequired: 'sensor-history-card: "entity" is required in the card configuration.',
    editorSensor: 'Sensor', editorName: 'Display name (optional)',
    editorUnit: 'Unit (e.g. °C - optional)', editorLanguage: 'Language',
  },
};



// ─────────────────────────────────────────────────────────────────────────────
const TEMPLATE = `
<style>
  :host { display:block; font-family:'Segoe UI',system-ui,sans-serif; container-type:inline-size; }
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
  .settings-btn-group { display:flex; gap:8px; flex-wrap:wrap; }
  .settings-label { color:#7eb8d4; font-size:0.7rem; text-transform:uppercase; letter-spacing:0.05em; }
  .settings-value { color:#e0f0ff; }
  .settings-sub { color:#7eb8d4; font-size:0.82rem; max-width:420px; }
  .settings-divider { height:1px; background:rgba(255,255,255,0.07); margin:4px 0; }
  .settings-btn {
    background:rgba(79,195,247,0.15); border:1px solid rgba(79,195,247,0.3);
    color:#4fc3f7; border-radius:6px; padding:8px 14px; cursor:pointer;
    font-size:0.85rem; transition:background 0.2s; box-sizing:border-box;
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

  /* Mobile: reacts to the card's own width (container query), not the viewport -
     this card can sit in a narrow dashboard column even on a wide screen. */
  @container (max-width: 480px) {
    .tab { padding:12px 14px; min-height:44px; }
    .table-scroll { overflow-x:auto; -webkit-overflow-scrolling:touch; margin:0 -20px; padding:0 20px; }
    .data-table th, .data-table td { padding:10px; }
    .month-btn { padding:10px 0; min-height:44px; }
    .settings-row { flex-wrap:wrap; row-gap:6px; }
    .settings-btn-group { flex-direction:column; }
    .settings-btn { width:100%; min-height:44px; }
  }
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

  get _lang() { return this._config.language === 'en' ? 'en' : 'fr'; }
  _t(key) { return (I18N[this._lang] || I18N.fr)[key] ?? key; }
  _monthName(frName)  { const i = MONTHS_FR.indexOf(frName); return i >= 0 ? MONTHS[this._lang][i] : frName; }
  _monthShort(frName) { const i = MONTHS_FR.indexOf(frName); return i >= 0 ? MONTHS_SHORT[this._lang][i] : frName; }

  _stateHtml(icon, titleKey, subKey) {
    return `<div class="no-data">
        <div class="no-data-icon">${icon}</div>
        <div class="no-data-title">${this._t(titleKey)}</div>
        <div class="no-data-sub">${this._t(subKey)}</div>
      </div>`;
  }
  _errorHtml() { return this._stateHtml('⚠️', 'errorTitle', 'errorSub'); }

  _onChartReady(canvasId, cb) {
    loadChartJs().then(ok => {
      if (!ok) {
        const wrap = this.shadowRoot.getElementById(canvasId)?.closest('.chart-wrap');
        if (wrap) wrap.innerHTML = `<div class="no-data-sub" style="padding:20px;text-align:center">${this._t('chartUnavailable')}</div>`;
        return;
      }
      requestAnimationFrame(cb);
    });
  }

  _emptyChartHtml() {
    return this._loadError ? this._errorHtml() : this._stateHtml('📭', 'noDataTitle', 'noDataSubChart');
  }

  setConfig(config) {
    if (!config.entity) {
      const lang = config.language === 'en' ? 'en' : 'fr';
      throw new Error(I18N[lang].configEntityRequired);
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
    this.shadowRoot.getElementById('year-label').textContent = this._t('yearLabel');
    this.shadowRoot.getElementById('btn-back').textContent   = this._t('back');
    this.shadowRoot.querySelectorAll('.tab').forEach(el => {
      el.textContent = this._t(TAB_KEYS[el.dataset.tab]);
    });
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
        `<div class="loading"><div class="spinner"></div> ${this._t('loading')}</div>`;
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
    this._data[year] = []; // Aucune donnée en base pour cette année (ou erreur réseau/auth - voir _loadError)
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
          return { ...r, day: d.getDate(), dayName: DAYS[this._lang][d.getDay()] };
        });
        this._loadError = false;
        return;
      }
      this._loadError = resp.status !== 404;
    } catch (e) { this._loadError = true; }
    this._dailyData[key] = []; // Aucune donnée en base pour ce mois (ou erreur réseau/auth - voir _loadError)
  }

  // ── Drill-down entry ──────────────────────────────────────────────────────
  async _drillInto(monthIndex) {
    this._drillMonth = monthIndex; // 1-based
    const container  = this.shadowRoot.getElementById('tab-content');
    container.innerHTML = `<div class="loading"><div class="spinner"></div> ${this._t('loading')}</div>`;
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
      const monthName = MONTHS[this._lang][this._drillMonth - 1];
      this.shadowRoot.getElementById('card-title').textContent =
        `${name} - ${monthName} ${this._currentYear}`;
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
        <span>${this._t('hottestDay')} : ${this._monthName(stats.hotDay.month)}, ${stats.hotDay.max.toFixed(1)} ${this._config.unit||'°C'}</span>
        <span>${this._t('coldestDay')} : ${this._monthName(stats.coldDay.month)}, ${stats.coldDay.min.toFixed(1)} ${this._config.unit||'°C'}</span>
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
        <span class="label">${this._t('yearlyMax')}</span>
        <span class="value">${stats.hotDay.max.toFixed(1)} ${u} - ${this._monthName(stats.hotDay.month)}</span>
      </div>
      <div class="stat-chip cold">
        <span class="label">${this._t('yearlyMin')}</span>
        <span class="value">${stats.coldDay.min.toFixed(1)} ${u} - ${this._monthName(stats.coldDay.month)}</span>
      </div>
      <div class="stat-chip">
        <span class="label">${this._t('yearlyAvg')}</span>
        <span class="value">${stats.yearAvg} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">${this._t('monthsRecorded')}</span>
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
        <span class="label">${this._t('hottestDay')}</span>
        <span class="value">${hotDay.day} ${hotDay.dayName}, ${hotDay.max.toFixed(1)} ${u}</span>
      </div>
      <div class="stat-chip cold">
        <span class="label">${this._t('coldestDay')}</span>
        <span class="value">${cldDay.day} ${cldDay.dayName}, ${cldDay.min.toFixed(1)} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">${this._t('monthlyAvg')}</span>
        <span class="value">${avg} ${u}</span>
      </div>
      <div class="stat-chip">
        <span class="label">${this._t('daysRecorded')}</span>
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
          <span class="settings-label">${this._t('settingsSensor')}</span>
          <span class="settings-value">${name}</span>
        </div>
        <div class="settings-row">
          <span class="settings-label">${this._t('settingsEntityId')}</span>
          <span class="settings-value">${entity}</span>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row settings-row--stack">
          <span class="settings-label">${this._t('settingsImport')}</span>
          <span class="settings-sub">${this._t('settingsImportDesc')}</span>
          <button class="settings-btn" id="btn-import">${this._t('settingsImportBtn')}</button>
          <span class="settings-status" id="import-status"></span>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row settings-row--stack">
          <span class="settings-label">${this._t('settingsCsv')}</span>
          <span class="settings-sub">${this._t('settingsCsvDesc')}</span>
          <div class="settings-btn-group">
            <button class="settings-btn" id="btn-csv-export">${this._t('settingsCsvExportBtn')}</button>
            <button class="settings-btn" id="btn-csv-import">${this._t('settingsCsvImportBtn')}</button>
          </div>
          <input type="file" id="csv-file-input" accept=".csv,text/csv" style="display:none">
          <span class="settings-status" id="csv-status"></span>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row settings-row--stack">
          <span class="settings-label">${this._t('settingsBackup')}</span>
          <span class="settings-sub">${this._t('settingsBackupDesc')}</span>
          <button class="settings-btn" id="btn-backup">${this._t('settingsBackupBtn')}</button>
          <span class="settings-status" id="backup-status"></span>
        </div>
      </div>
    `;
    const btnImport    = container.querySelector('#btn-import');
    const importStatus = container.querySelector('#import-status');
    btnImport.addEventListener('click', async () => {
      btnImport.disabled    = true;
      btnImport.textContent = this._t('settingsImportBusy');
      importStatus.textContent = '';
      importStatus.className   = 'settings-status';
      try {
        const resp = await fetch('/api/sensor_history/import', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ entity_id: this._config.entity }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const result = await resp.json();
        if (result.imported_days > 0) {
          importStatus.textContent = this._t('settingsImportOk')
            .replace('{n}', result.imported_days)
            .replace('{from}', result.first_date)
            .replace('{to}', result.last_date);
          importStatus.className = 'settings-status settings-status--ok';
          await this._initYearSelect();
          await this._loadMonthly(this._currentYear);
        } else {
          importStatus.textContent = this._t('settingsImportEmpty');
          importStatus.className   = 'settings-status';
        }
      } catch (e) {
        importStatus.textContent = this._t('settingsImportErr');
        importStatus.className   = 'settings-status settings-status--error';
      } finally {
        btnImport.disabled    = false;
        btnImport.textContent = this._t('settingsImportBtn');
      }
    });
    const btnCsvExport = container.querySelector('#btn-csv-export');
    const btnCsvImport = container.querySelector('#btn-csv-import');
    const csvFileInput = container.querySelector('#csv-file-input');
    const csvStatus    = container.querySelector('#csv-status');

    btnCsvExport.addEventListener('click', async () => {
      btnCsvExport.disabled    = true;
      btnCsvExport.textContent = this._t('settingsCsvBusy');
      csvStatus.textContent = '';
      csvStatus.className   = 'settings-status';
      try {
        const resp = await fetch(`/api/sensor_history/export_csv?entity_id=${this._config.entity}`, {
          headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` }
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `${this._config.entity}-${new Date().toISOString().slice(0,10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        csvStatus.textContent = this._t('settingsCsvExportOk');
        csvStatus.className   = 'settings-status settings-status--ok';
      } catch (e) {
        csvStatus.textContent = this._t('settingsCsvExportErr');
        csvStatus.className   = 'settings-status settings-status--error';
      } finally {
        btnCsvExport.disabled    = false;
        btnCsvExport.textContent = this._t('settingsCsvExportBtn');
      }
    });

    btnCsvImport.addEventListener('click', () => csvFileInput.click());
    csvFileInput.addEventListener('change', async () => {
      const file = csvFileInput.files[0];
      csvFileInput.value = '';
      if (!file) return;
      btnCsvImport.disabled    = true;
      btnCsvImport.textContent = this._t('settingsCsvBusy');
      csvStatus.textContent = '';
      csvStatus.className   = 'settings-status';
      try {
        const text = await file.text();
        const resp = await fetch('/api/sensor_history/import_csv', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ entity_id: this._config.entity, csv: text }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const result = await resp.json();
        if (result.imported_rows > 0) {
          let skippedTxt = result.skipped_rows > 0
            ? this._t('settingsCsvImportSkipped').replace('{k}', result.skipped_rows)
            : '';
          if (result.mismatched_rows > 0) {
            skippedTxt += this._t('settingsCsvImportMismatch').replace('{m}', result.mismatched_rows);
          }
          csvStatus.textContent = this._t('settingsCsvImportOk')
            .replace('{n}', result.imported_rows)
            .replace('{from}', result.first_date)
            .replace('{to}', result.last_date)
            .replace('{skippedTxt}', skippedTxt);
          csvStatus.className = 'settings-status settings-status--ok';
          await this._initYearSelect();
          await this._loadMonthly(this._currentYear);
        } else if (result.mismatched_rows > 0) {
          csvStatus.textContent = this._t('settingsCsvImportAllMismatch').replace('{m}', result.mismatched_rows);
          csvStatus.className   = 'settings-status settings-status--error';
        } else {
          csvStatus.textContent = this._t('settingsCsvImportEmpty');
          csvStatus.className   = 'settings-status';
        }
      } catch (e) {
        csvStatus.textContent = this._t('settingsCsvImportErr');
        csvStatus.className   = 'settings-status settings-status--error';
      } finally {
        btnCsvImport.disabled    = false;
        btnCsvImport.textContent = this._t('settingsCsvImportBtn');
      }
    });

    const btn    = container.querySelector('#btn-backup');
    const status = container.querySelector('#backup-status');
    btn.addEventListener('click', async () => {
      btn.disabled    = true;
      btn.textContent = this._t('settingsBackupBusy');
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
        status.textContent = this._t('settingsBackupOk');
        status.className   = 'settings-status settings-status--ok';
      } catch (e) {
        status.textContent = this._t('settingsBackupErr');
        status.className   = 'settings-status settings-status--error';
      } finally {
        btn.disabled    = false;
        btn.textContent = this._t('settingsBackupBtn');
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
      container.innerHTML = this._loadError ? this._errorHtml() : this._stateHtml('📭', 'noDataTitle', 'noDataSubYear');
      return;
    }
    const sorted = [...data].sort((a,b) => {
      const col = this._sortCol;
      const va = col === 'month' ? MONTHS_FR.indexOf(a.month) : a[col];
      const vb = col === 'month' ? MONTHS_FR.indexOf(b.month) : b[col];
      return typeof va === 'string' ? va.localeCompare(vb)*this._sortDir : (va-vb)*this._sortDir;
    });
    const trendIcon = (curr, prev) => {
      if (!prev) return '<span class="trend-same">-</span>';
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
      <div class="table-scroll"><table class="data-table">
        <thead><tr>
          ${th('month',this._t('colMonth'))} ${th('avg',`Avg (${u})`)}
          ${th('min',`Min (${u})`)} ${th('max',`Max (${u})`)}
          <th title="${this._t('trendTitleMonthly')}">${this._t('colTrend')}</th>
        </tr></thead>
        <tbody>${sorted.map((row, i) => {
          const prev = i > 0 ? sorted[i-1] : null;
          const idx  = MONTHS_FR.indexOf(row.month) + 1;
          return `<tr>
            <td colspan="1" style="text-align:left">
              <button class="month-btn" data-month="${idx}">
                ▶ ${String(idx).padStart(2,'0')}. ${this._monthName(row.month)}
              </button>
            </td>
            <td>${row.avg.toFixed(1)}</td>
            <td>${row.min.toFixed(1)}</td>
            <td>${row.max.toFixed(1)}</td>
            <td>${trendIcon(row, prev)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
      <div class="chart-title" style="margin-top:24px">${this._t('chartYearlyTrend')}</div>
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
          label:        `${d.day} ${MONTHS_SHORT[this._lang][slot.monthIdx]} ${slot.year}`,
          monthLabel:   `${MONTHS_SHORT[this._lang][slot.monthIdx]} ${slot.year}`,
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
            { label: this._t('trendLabel'), data: trend,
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
            y:{ ticks:{color:'#7eb8d4',callback:v=>`${v}${u}`}, grid:{color:'rgba(255,255,255,0.07)'} }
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
      <div class="chart-title">${this._t('chartMonthlyAvg')}</div>
      <div class="chart-wrap"><canvas id="chart-bars"></canvas></div>`;
    this._onChartReady('chart-bars', () => {
      const ctx = this.shadowRoot.getElementById('chart-bars')?.getContext('2d');
      if (!ctx) return;
      this._charts.bars = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: data.map(d => `${this._monthShort(d.month)} ${d.year}`),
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
            y: { ticks: {color:'#7eb8d4', callback: v=>`${v}${u}`}, grid: {color:'rgba(255,255,255,0.07)'} }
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
      <div class="chart-title">${this._t('chartMonthlyVar')}</div>
      <div class="chart-wrap"><canvas id="chart-var"></canvas></div>`;
    this._onChartReady('chart-var', () => {
      const ctx = this.shadowRoot.getElementById('chart-var')?.getContext('2d');
      if (!ctx) return;
      this._charts.variation = new Chart(ctx, {
        type: 'line',
        data: {
          labels: data.map(d => `${this._monthShort(d.month)} ${d.year}`),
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
            y: { ticks:{color:'#7eb8d4',callback:v=>`${v}${u}`}, grid:{color:'rgba(255,255,255,0.07)'} }
          }
        }
      });
    });
  }

  async _renderCompare(container) {
    container.innerHTML = `<div class="loading"><div class="spinner"></div> ${this._t('loading')}</div>`;
    const years = [this._currentYear, this._currentYear-1, this._currentYear-2];
    for (const y of years) { if (!this._data[y]) await this._loadMonthly(y); }
    if (years.every(y => !(this._data[y]||[]).length)) {
      container.innerHTML = this._emptyChartHtml();
      return;
    }
    const u      = this._config.unit||'°C';
    const colors = ['#4fc3f7','#ffca28','#ef9a9a'];
    container.innerHTML = `
      <div class="chart-title">${this._t('chartCompare')} - ${years.join(' / ')}</div>
      <div class="chart-wrap"><canvas id="chart-cmp"></canvas></div>`;
    this._onChartReady('chart-cmp', () => {
      const ctx = this.shadowRoot.getElementById('chart-cmp')?.getContext('2d');
      if (!ctx) return;
      this._charts.compare = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: MONTHS_SHORT[this._lang],
          datasets: years.map((y,i) => ({
            label: String(y),
            data: MONTHS_FR.map((_,mi) => {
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
            y: { ticks:{color:'#7eb8d4',callback:v=>`${v}${u}`}, grid:{color:'rgba(255,255,255,0.07)'} }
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
      container.innerHTML = this._loadError ? this._errorHtml() : this._stateHtml('📭', 'noDataTitleMonth', 'noDataSubMonth');
      return;
    }
    const trendIcon = (curr, prev) => {
      if (!prev) return '<span class="trend-same">-</span>';
      if (curr.avg > prev.avg + 0.1) return '<span class="trend-up">🔴 ▲</span>';
      if (curr.avg < prev.avg - 0.1) return '<span class="trend-down">🟢 ▼</span>';
      return '<span class="trend-same">⚪ =</span>';
    };
    container.innerHTML = `
      <div class="chart-title">${this._t('chartDailyAvg')}</div>
      <div class="chart-wrap"><canvas id="chart-daily-bars"></canvas></div>
      <div class="chart-title" style="margin-top:16px">${this._t('chartDailyVar')}</div>
      <div class="chart-wrap"><canvas id="chart-daily-var"></canvas></div>
      <div class="table-scroll"><table class="data-table" style="margin-top:24px">
        <thead><tr>
          <th style="text-align:right">#</th>
          <th style="text-align:left">${this._t('colDay')}</th>
          <th>Avg (${u})</th><th>Min (${u})</th><th>Max (${u})</th>
          <th title="${this._t('trendTitleDaily')}">${this._t('colTrend')}</th>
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
      </table></div>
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
        labels: allDays.map(day => `${day} ${MONTHS_SHORT[this._lang][month-1]}`),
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
          tooltip: { callbacks: { label: c => c.raw !== null ? ` ${c.raw} ${u}` : ` ${this._t('noDataPoint')}` } } },
        scales: {
          x: { ticks:{color:'#7eb8d4',font:{size:10},maxRotation:45}, grid:{color:'rgba(255,255,255,0.05)'} },
          y: { ticks:{color:'#7eb8d4',callback:v=>`${v}${u}`}, grid:{color:'rgba(255,255,255,0.07)'} }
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
    const labels = allDays.map(day => `${day} ${MONTHS_SHORT[this._lang][month-1]}`);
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
          y: { ticks:{color:'#7eb8d4',callback:v=>`${v}${u}`}, grid:{color:'rgba(255,255,255,0.07)'} }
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
  { name: 'language', selector: { select: { mode: 'dropdown', options: [
    { value: 'fr', label: 'Français' },
    { value: 'en', label: 'English' },
  ] } } },
];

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
    const lang = this._config.language === 'en' ? 'en' : 'fr';
    const labels = {
      entity: I18N[lang].editorSensor,
      name:   I18N[lang].editorName,
      unit:   I18N[lang].editorUnit,
      language: I18N[lang].editorLanguage,
    };
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.schema = EDITOR_SCHEMA;
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        this.dispatchEvent(new CustomEvent('config-changed', {
          detail: { config: ev.detail.value }, bubbles: true, composed: true
        }));
      });
      this.appendChild(this._form);
    }
    this._form.computeLabel = (s) => labels[s.name] || s.name;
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
