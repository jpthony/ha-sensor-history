/**
 * sensor-history-card.js
 * Carte Lovelace custom — Historique capteur longue durée
 * Stockage SQLite via custom_component, affichage Chart.js
 *
 * Configuration YAML :
 *   type: custom:sensor-history-card
 *   entity: sensor.temperature_entree
 *   name: Température Entrée
 *   unit: °C
 */

// Charger Chart.js depuis CDN si pas déjà présent
if (!window.Chart) {
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
  document.head.appendChild(script);
}

const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const MONTHS_SHORT = ['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];

// ─── Données de démonstration (seront remplacées par l'API) ──────────────────
function generateMockData(year) {
  const baseTemps = [19, 19.2, 19.7, 20.3, 22.4, 27.6, 28.2, 28.0, 24.7, 21.6, 20.1, 18.5];
  const minOffset = [-1.8, -1.9, -1.9, -1.4, -1.9, -2.8, -2.1, -3.0, -2.6, -1.6, -2.0, -1.8];
  const maxOffset = [+1.1, +1.3, +1.5, +2.0, +3.2, +3.6, +3.5, +3.4, +1.6, +1.1, +1.3, +1.2];
  return MONTHS_FR.map((month, i) => ({
    month,
    monthShort: MONTHS_SHORT[i],
    avg: baseTemps[i] + (Math.random() - 0.5) * 0.4,
    min: baseTemps[i] + minOffset[i] + (Math.random() - 0.5) * 0.3,
    max: baseTemps[i] + maxOffset[i] + (Math.random() - 0.5) * 0.3,
    year,
    hasData: i <= 10 // novembre = dernier mois avec données
  })).filter(d => d.hasData);
}

const TEMPLATE = `
<style>
  :host {
    display: block;
    font-family: 'Segoe UI', system-ui, sans-serif;
  }
  .card {
    background: linear-gradient(160deg, #0d1b2a 0%, #1a2744 60%, #0f2233 100%);
    border-radius: 12px;
    overflow: hidden;
    color: #e0eaff;
    box-shadow: 0 8px 32px rgba(0,0,0,0.5);
  }

  /* ── Header ── */
  .header {
    padding: 16px 20px 12px;
    border-bottom: 1px solid rgba(255,255,255,0.07);
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 8px;
  }
  .header-left h2 {
    margin: 0 0 4px;
    font-size: 1.25rem;
    font-weight: 600;
    color: #fff;
  }
  .header-meta {
    font-size: 0.78rem;
    color: #7eb8d4;
    line-height: 1.6;
  }
  .header-meta span { display: block; }
  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .year-label { font-size: 0.85rem; color: #7eb8d4; }
  .year-select {
    background: rgba(255,255,255,0.1);
    border: 1px solid rgba(255,255,255,0.2);
    color: #fff;
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .year-select option { background: #1a2744; }

  /* ── Tabs ── */
  .tabs {
    display: flex;
    border-bottom: 1px solid rgba(255,255,255,0.07);
    padding: 0 20px;
    gap: 4px;
  }
  .tab {
    padding: 10px 16px;
    font-size: 0.82rem;
    color: #7eb8d4;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
    white-space: nowrap;
  }
  .tab:hover { color: #c0e0f0; }
  .tab.active {
    color: #4fc3f7;
    border-bottom-color: #4fc3f7;
    font-weight: 600;
  }

  /* ── Content ── */
  .content { padding: 16px 20px 20px; }

  /* ── Stats bar ── */
  .stats-bar {
    display: flex;
    gap: 16px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .stat-chip {
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 8px;
    padding: 8px 14px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .stat-chip .label { font-size: 0.72rem; color: #7eb8d4; text-transform: uppercase; letter-spacing: 0.05em; }
  .stat-chip .value { font-size: 1.05rem; font-weight: 700; color: #fff; }
  .stat-chip.hot .value { color: #ff7043; }
  .stat-chip.cold .value { color: #4fc3f7; }

  /* ── Table ── */
  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  .data-table th {
    background: rgba(79,195,247,0.12);
    color: #4fc3f7;
    font-weight: 600;
    text-align: right;
    padding: 8px 12px;
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    cursor: pointer;
    user-select: none;
  }
  .data-table th:first-child { text-align: left; }
  .data-table th:hover { background: rgba(79,195,247,0.2); }
  .data-table th .sort-arrow { margin-left: 4px; opacity: 0.5; }
  .data-table th.sorted .sort-arrow { opacity: 1; }
  .data-table td {
    padding: 7px 12px;
    text-align: right;
    border-bottom: 1px solid rgba(255,255,255,0.05);
    color: #c8dff0;
  }
  .data-table td:first-child { text-align: left; color: #e0f0ff; }
  .data-table tr:hover td { background: rgba(255,255,255,0.04); }
  .data-table tr:last-child td { border-bottom: none; }
  .trend-icon { font-size: 0.9rem; }
  .trend-up { color: #ff7043; }
  .trend-down { color: #66bb6a; }
  .trend-same { color: #90a4ae; }
  .month-btn {
    background: none; border: none; cursor: pointer;
    color: #4fc3f7; font-size: 0.85rem; padding: 0;
    display: flex; align-items: center; gap: 6px;
  }
  .month-btn:hover { text-decoration: underline; }

  /* ── Charts ── */
  .chart-wrap {
    position: relative;
    width: 100%;
  }
  .chart-title {
    font-size: 0.9rem;
    color: #7eb8d4;
    text-align: center;
    margin-bottom: 10px;
    font-weight: 500;
  }
  canvas { border-radius: 8px; }

  /* ── Loading ── */
  .loading {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 120px;
    color: #7eb8d4;
    font-size: 0.9rem;
  }
  .spinner {
    width: 24px; height: 24px;
    border: 2px solid rgba(79,195,247,0.2);
    border-top-color: #4fc3f7;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    margin-right: 10px;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>

<div class="card">
  <div class="header">
    <div class="header-left">
      <h2 id="card-title">Historique capteur</h2>
      <div class="header-meta" id="header-meta"></div>
    </div>
    <div class="header-right">
      <span class="year-label">Année :</span>
      <select class="year-select" id="year-select"></select>
    </div>
  </div>

  <div class="tabs">
    <div class="tab active" data-tab="table">📋 Tableau mensuel</div>
    <div class="tab" data-tab="bars">📊 Moyennes</div>
    <div class="tab" data-tab="variation">📈 Variation</div>
    <div class="tab" data-tab="compare">🔄 Comparaison</div>
  </div>

  <div class="content">
    <div class="stats-bar" id="stats-bar"></div>
    <div id="tab-content"></div>
  </div>
</div>
`;

class SensorHistoryCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {};
    this._charts = {};
    this._data = {};
    this._currentYear = new Date().getFullYear();
    this._activeTab = 'table';
    this._sortCol = 'month';
    this._sortDir = 1;
  }

  setConfig(config) {
    this._config = config;
  }

  set hass(hass) {
    if (!this._initialized) {
      this._hass = hass;
      this._init();
    }
  }

  async _init() {
    this._initialized = true;
    this.shadowRoot.innerHTML = TEMPLATE;
    this._setupTabs();
    await this._initYearSelect();   // charge les années AVANT les données
    await this._loadData(this._currentYear);
    this._render();
  }

  async _initYearSelect() {
    const sel = this.shadowRoot.getElementById('year-select');
    const currentYear = new Date().getFullYear();
    let years = [];

    // Tenter de récupérer les années réellement disponibles en base
    try {
      const entity = this._config.entity || 'sensor.unknown';
      const resp = await fetch(`/api/sensor_history/years?entity_id=${entity}`, {
        headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` }
      });
      if (resp.ok) {
        years = await resp.json(); // [2025, 2024, ...]
      }
    } catch (e) { /* API non disponible */ }

    // Si aucune donnée en base → afficher seulement l'année courante
    if (!years.length) {
      years = [currentYear];
    }

    // S'assurer que l'année courante est toujours présente en premier
    if (!years.includes(currentYear)) years.unshift(currentYear);

    years.sort((a, b) => b - a); // tri décroissant

    sel.innerHTML = '';
    years.forEach(y => {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      if (y === currentYear) opt.selected = true;
      sel.appendChild(opt);
    });

    this._currentYear = currentYear;

    sel.addEventListener('change', async (e) => {
      this._currentYear = parseInt(e.target.value);
      await this._loadData(this._currentYear);
      this._render();
    });
  }

  _setupTabs() {
    this.shadowRoot.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.shadowRoot.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._activeTab = tab.dataset.tab;
        this._renderTabContent();
      });
    });
  }

  async _loadData(year) {
    // Tentative d'appel à l'API du custom_component
    // Si pas disponible, on utilise les données mock
    try {
      const entity = this._config.entity || 'sensor.unknown';
      const resp = await fetch(`/api/sensor_history/monthly?entity_id=${entity}&year=${year}`, {
        headers: { Authorization: `Bearer ${this._hass?.auth?.data?.access_token || ''}` }
      });
      if (resp.ok) {
        this._data[year] = await resp.json();
        return;
      }
    } catch (e) {
      // API non disponible → données mock
    }
    this._data[year] = generateMockData(year);
  }

  _getStats(data) {
    if (!data || !data.length) return null;
    const hotDay = data.reduce((a, b) => b.max > a.max ? b : a);
    const coldDay = data.reduce((a, b) => b.min < a.min ? b : a);
    const yearAvg = (data.reduce((s, d) => s + d.avg, 0) / data.length).toFixed(1);
    return { hotDay, coldDay, yearAvg };
  }

  _render() {
    const data = this._data[this._currentYear] || [];
    const stats = this._getStats(data);
    const name = this._config.name || this._config.entity || 'Capteur';

    this.shadowRoot.getElementById('card-title').textContent = `Log : ${name} ${this._currentYear}`;

    const metaEl = this.shadowRoot.getElementById('header-meta');
    if (stats) {
      metaEl.innerHTML = `
        <span>Jour le plus chaud : ${stats.hotDay.month}, ${stats.hotDay.max.toFixed(1)} ${this._config.unit || '°C'}</span>
        <span>Jour le plus froid : ${stats.coldDay.month}, ${stats.coldDay.min.toFixed(1)} ${this._config.unit || '°C'}</span>
      `;
    }

    const statsBar = this.shadowRoot.getElementById('stats-bar');
    if (stats) {
      statsBar.innerHTML = `
        <div class="stat-chip hot">
          <span class="label">Max annuel</span>
          <span class="value">${stats.hotDay.max.toFixed(1)} ${this._config.unit || '°C'} — ${stats.hotDay.month}</span>
        </div>
        <div class="stat-chip cold">
          <span class="label">Min annuel</span>
          <span class="value">${stats.coldDay.min.toFixed(1)} ${this._config.unit || '°C'} — ${stats.coldDay.month}</span>
        </div>
        <div class="stat-chip">
          <span class="label">Moyenne annuelle</span>
          <span class="value">${stats.yearAvg} ${this._config.unit || '°C'}</span>
        </div>
        <div class="stat-chip">
          <span class="label">Mois enregistrés</span>
          <span class="value">${data.length} / 12</span>
        </div>
      `;
    }

    this._renderTabContent();
  }

  _renderTabContent() {
    // Détruire les charts existants
    Object.values(this._charts).forEach(c => c.destroy());
    this._charts = {};

    const container = this.shadowRoot.getElementById('tab-content');
    const data = this._data[this._currentYear] || [];

    switch (this._activeTab) {
      case 'table':   this._renderTable(container, data); break;
      case 'bars':    this._renderBars(container, data); break;
      case 'variation': this._renderVariation(container, data); break;
      case 'compare': this._renderCompare(container); break;
    }
  }

  // ── TAB 1 : Tableau mensuel ──────────────────────────────────────────────
  _renderTable(container, data) {
    const unit = this._config.unit || '°C';
    const sorted = [...data].sort((a, b) => {
      const va = a[this._sortCol] ?? a.month;
      const vb = b[this._sortCol] ?? b.month;
      return typeof va === 'string'
        ? va.localeCompare(vb) * this._sortDir
        : (va - vb) * this._sortDir;
    });

    const trendIcon = (curr, prev) => {
      if (!prev) return '<span class="trend-icon trend-same">—</span>';
      if (curr.avg > prev.avg + 0.2) return '<span class="trend-icon trend-up">🔴 ▲</span>';
      if (curr.avg < prev.avg - 0.2) return '<span class="trend-icon trend-down">🟢 ▼</span>';
      return '<span class="trend-icon trend-same">⚪ =</span>';
    };

    const th = (col, label) => {
      const active = this._sortCol === col ? ' sorted' : '';
      const arrow = this._sortCol === col ? (this._sortDir > 0 ? ' ▲' : ' ▼') : ' ↕';
      return `<th class="${active}" data-col="${col}">${label}<span class="sort-arrow">${arrow}</span></th>`;
    };

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            ${th('month', 'Mois')}
            ${th('avg', `Avg (${unit})`)}
            ${th('min', `Min (${unit})`)}
            ${th('max', `Max (${unit})`)}
            <th>Tendance</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map((row, i) => {
            const prev = i > 0 ? sorted[i - 1] : null;
            const idx = MONTHS_FR.indexOf(row.month) + 1;
            return `
              <tr>
                <td>
                  <button class="month-btn" data-month="${idx}">
                    ▶ ${String(idx).padStart(2, '0')}. ${row.month}
                  </button>
                </td>
                <td>${row.avg.toFixed(1)}</td>
                <td>${row.min.toFixed(1)}</td>
                <td>${row.max.toFixed(1)}</td>
                <td>${trendIcon(row, prev)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    // Tri au clic header
    container.querySelectorAll('th[data-col]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.col;
        if (this._sortCol === col) this._sortDir *= -1;
        else { this._sortCol = col; this._sortDir = 1; }
        this._renderTabContent();
      });
    });
  }

  // ── TAB 2 : Barres moyennes ──────────────────────────────────────────────
  _renderBars(container, data) {
    const unit = this._config.unit || '°C';
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    container.innerHTML = `
      <div class="chart-title">Température Moyenne par Mois</div>
      <div class="chart-wrap"><canvas id="chart-bars" height="200"></canvas></div>
    `;

    requestAnimationFrame(() => {
      const ctx = this.shadowRoot.getElementById('chart-bars').getContext('2d');
      const maxAvg = Math.max(...data.map(d => d.avg));

      this._charts.bars = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: data.map(d => `${d.monthShort} ${d.year}`),
          datasets: [{
            label: `Avg (${unit})`,
            data: data.map(d => parseFloat(d.avg.toFixed(1))),
            backgroundColor: data.map((d, i) => {
              if (d.avg === maxAvg) return '#ef5350';
              if (i === currentMonth && d.year === currentYear) return '#1565c0';
              return '#29b6f6';
            }),
            borderRadius: 4,
            borderSkipped: false,
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: ctx => ` ${ctx.raw} ${unit}` } },
            datalabels: { display: false }
          },
          scales: {
            x: { ticks: { color: '#7eb8d4', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#7eb8d4', callback: v => `${v}°` }, grid: { color: 'rgba(255,255,255,0.07)' } }
          }
        },
        plugins: [{
          id: 'barLabels',
          afterDatasetsDraw(chart) {
            const { ctx } = chart;
            chart.data.datasets.forEach((dataset, i) => {
              chart.getDatasetMeta(i).data.forEach((bar, index) => {
                const val = dataset.data[index];
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 11px Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(`${val} ${unit}`, bar.x, bar.y - 6);
              });
            });
          }
        }]
      });
    });
  }

  // ── TAB 3 : Courbe variation min/max/avg ────────────────────────────────
  _renderVariation(container, data) {
    const unit = this._config.unit || '°C';
    container.innerHTML = `
      <div class="chart-title">Temperature Variation — Min / Moy / Max</div>
      <div class="chart-wrap"><canvas id="chart-var" height="220"></canvas></div>
    `;

    requestAnimationFrame(() => {
      const ctx = this.shadowRoot.getElementById('chart-var').getContext('2d');
      const labels = data.map(d => `${d.monthShort} ${d.year}`);

      this._charts.variation = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: `Max (${unit})`,
              data: data.map(d => parseFloat(d.max.toFixed(1))),
              borderColor: 'rgba(79,195,247,0.6)',
              backgroundColor: 'rgba(38,166,154,0.25)',
              borderWidth: 2,
              pointBackgroundColor: '#4fc3f7',
              pointRadius: 4,
              fill: '+1',
              tension: 0.4,
            },
            {
              label: `Avg (${unit})`,
              data: data.map(d => parseFloat(d.avg.toFixed(1))),
              borderColor: '#c6e234',
              backgroundColor: 'transparent',
              borderWidth: 2.5,
              pointBackgroundColor: '#c6e234',
              pointRadius: 4,
              fill: false,
              tension: 0.4,
            },
            {
              label: `Min (${unit})`,
              data: data.map(d => parseFloat(d.min.toFixed(1))),
              borderColor: 'rgba(79,195,247,0.4)',
              backgroundColor: 'rgba(38,166,154,0.1)',
              borderWidth: 2,
              pointBackgroundColor: '#4fc3f7',
              pointRadius: 4,
              fill: '-1',
              tension: 0.4,
            }
          ]
        },
        options: {
          responsive: true,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              labels: { color: '#7eb8d4', font: { size: 11 }, boxWidth: 16 }
            },
            tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw} ${unit}` } }
          },
          scales: {
            x: { ticks: { color: '#7eb8d4', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: {
              ticks: { color: '#7eb8d4', callback: v => `${v}°` },
              grid: { color: 'rgba(255,255,255,0.07)' }
            }
          }
        }
      });
    });
  }

  // ── TAB 4 : Comparaison années ──────────────────────────────────────────
  async _renderCompare(container) {
    container.innerHTML = `<div class="loading"><div class="spinner"></div> Chargement des années précédentes…</div>`;

    const currentYear = this._currentYear;
    const years = [currentYear, currentYear - 1, currentYear - 2];

    // Charger les données des 3 années
    for (const y of years) {
      if (!this._data[y]) await this._loadData(y);
    }

    const unit = this._config.unit || '°C';
    const colors = ['#4fc3f7', '#ffca28', '#ef9a9a'];
    const allMonths = MONTHS_SHORT;

    container.innerHTML = `
      <div class="chart-title">Comparaison des moyennes mensuelles — ${years.join(' / ')}</div>
      <div class="chart-wrap"><canvas id="chart-cmp" height="220"></canvas></div>
    `;

    requestAnimationFrame(() => {
      const ctx = this.shadowRoot.getElementById('chart-cmp').getContext('2d');
      this._charts.compare = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: allMonths,
          datasets: years.map((y, i) => ({
            label: String(y),
            data: allMonths.map((_, mi) => {
              const d = (this._data[y] || []).find(r => MONTHS_FR.indexOf(r.month) === mi);
              return d ? parseFloat(d.avg.toFixed(1)) : null;
            }),
            backgroundColor: colors[i],
            borderRadius: 3,
          }))
        },
        options: {
          responsive: true,
          interaction: { mode: 'index' },
          plugins: {
            legend: { labels: { color: '#7eb8d4', font: { size: 11 } } },
            tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw} ${unit}` } }
          },
          scales: {
            x: { ticks: { color: '#7eb8d4', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#7eb8d4', callback: v => `${v}°` }, grid: { color: 'rgba(255,255,255,0.07)' } }
          }
        }
      });
    });
  }

  getCardSize() { return 6; }
}

customElements.define('sensor-history-card', SensorHistoryCard);
console.info('%c sensor-history-card chargée ✓', 'color: #4fc3f7; font-weight: bold;');
