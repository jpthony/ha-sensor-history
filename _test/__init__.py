"""
custom_components/sensor_history/__init__.py

Module Home Assistant — Historique capteur longue durée (SQLite)
Enregistre min/max/avg par jour, expose une API REST pour la carte Lovelace.

Installation :
  1. Copier ce dossier dans config/custom_components/sensor_history/
  2. Ajouter dans configuration.yaml :
       sensor_history:
         sensors:
           - entity_id: sensor.temperature_entree
             name: Température Entrée
  3. Redémarrer Home Assistant
"""

import logging
import sqlite3
import os
from datetime import datetime, date, timedelta
from pathlib import Path

import voluptuous as vol
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_change
from homeassistant.components.http import HomeAssistantView
from aiohttp import web

_LOGGER = logging.getLogger(__name__)

DOMAIN = "sensor_history"
DB_FILE = "sensor_history.db"

# ── Schéma de configuration ──────────────────────────────────────────────────

SENSOR_SCHEMA = vol.Schema({
    vol.Required("entity_id"): cv.entity_id,
    vol.Optional("name", default=""): cv.string,
})

CONFIG_SCHEMA = vol.Schema({
    DOMAIN: vol.Schema({
        vol.Required("sensors"): vol.All(cv.ensure_list, [SENSOR_SCHEMA]),
    })
}, extra=vol.ALLOW_EXTRA)


# ── Setup ────────────────────────────────────────────────────────────────────

async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Initialise le composant."""
    conf = config.get(DOMAIN, {})
    sensors = conf.get("sensors", [])

    db_path = Path(hass.config.config_dir) / DB_FILE
    recorder = SensorHistoryRecorder(hass, db_path, sensors)

    await hass.async_add_executor_job(recorder.init_db)
    await recorder.async_setup()

    # Enregistrer la vue HTTP (API REST)
    hass.http.register_view(SensorHistoryView(recorder))

    _LOGGER.info("sensor_history: démarré, %d capteurs surveillés", len(sensors))
    return True


# ── Enregistreur ─────────────────────────────────────────────────────────────

class SensorHistoryRecorder:
    """Écoute les capteurs, accumule les valeurs, écrit en SQLite à minuit."""

    def __init__(self, hass, db_path, sensors):
        self.hass = hass
        self.db_path = str(db_path)
        self.sensors = sensors
        # Buffer : {entity_id: [valeur, ...]}
        self._buffer: dict[str, list[float]] = {
            s["entity_id"]: [] for s in sensors
        }

    def init_db(self):
        """Crée la base et les tables si elles n'existent pas."""
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        c.execute("""
            CREATE TABLE IF NOT EXISTS daily_stats (
                entity_id  TEXT    NOT NULL,
                date       TEXT    NOT NULL,   -- format YYYY-MM-DD
                min_val    REAL,
                max_val    REAL,
                avg_val    REAL,
                sample_cnt INTEGER DEFAULT 0,
                PRIMARY KEY (entity_id, date)
            )
        """)
        c.execute("""
            CREATE INDEX IF NOT EXISTS idx_entity_date
            ON daily_stats (entity_id, date)
        """)
        conn.commit()
        conn.close()
        _LOGGER.debug("sensor_history: base initialisée → %s", self.db_path)

    async def async_setup(self):
        """Abonnements : changements d'état + cron minuit."""
        entity_ids = [s["entity_id"] for s in self.sensors]

        async_track_state_change_event(
            self.hass, entity_ids, self._on_state_change
        )
        # Flush à 00:01 chaque jour
        async_track_time_change(
            self.hass, self._midnight_flush, hour=0, minute=1, second=0
        )
        # Charger les valeurs actuelles dans le buffer (démarrage à chaud)
        for entity_id in entity_ids:
            state = self.hass.states.get(entity_id)
            if state:
                self._push_value(entity_id, state.state)

    def _push_value(self, entity_id: str, raw_state: str):
        """Ajoute une valeur au buffer si elle est numérique."""
        try:
            value = float(raw_state)
            self._buffer.setdefault(entity_id, []).append(value)
        except (ValueError, TypeError):
            pass

    async def _on_state_change(self, event):
        """Appelé à chaque changement d'état d'un capteur surveillé."""
        entity_id = event.data.get("entity_id")
        new_state = event.data.get("new_state")
        if new_state and entity_id in self._buffer:
            self._push_value(entity_id, new_state.state)

    async def _midnight_flush(self, now):
        """Calcule et enregistre les statistiques du jour précédent."""
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        await self.hass.async_add_executor_job(self._flush_to_db, yesterday)

    def _flush_to_db(self, target_date: str):
        """Écrit les stats du buffer dans SQLite."""
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        for entity_id, values in self._buffer.items():
            if not values:
                continue
            min_v = round(min(values), 2)
            max_v = round(max(values), 2)
            avg_v = round(sum(values) / len(values), 2)
            cnt = len(values)
            c.execute("""
                INSERT INTO daily_stats (entity_id, date, min_val, max_val, avg_val, sample_cnt)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(entity_id, date) DO UPDATE SET
                    min_val    = MIN(min_val, excluded.min_val),
                    max_val    = MAX(max_val, excluded.max_val),
                    avg_val    = ROUND((avg_val * sample_cnt + excluded.avg_val * excluded.sample_cnt)
                                       / (sample_cnt + excluded.sample_cnt), 2),
                    sample_cnt = sample_cnt + excluded.sample_cnt
            """, (entity_id, target_date, min_v, max_v, avg_v, cnt))
            _LOGGER.debug("sensor_history: flush %s %s → min=%.1f max=%.1f avg=%.1f (%d mesures)",
                          entity_id, target_date, min_v, max_v, avg_v, cnt)
            self._buffer[entity_id] = []
        conn.commit()
        conn.close()

    # ── Méthodes de lecture pour l'API ─────────────────────────────────────

    def get_monthly_stats(self, entity_id: str, year: int) -> list[dict]:
        """Retourne les stats agrégées par mois pour une année donnée."""
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        c.execute("""
            SELECT
                strftime('%m', date)          AS month_num,
                ROUND(MIN(min_val), 1)         AS min,
                ROUND(MAX(max_val), 1)         AS max,
                ROUND(AVG(avg_val), 1)         AS avg,
                COUNT(*)                       AS days
            FROM daily_stats
            WHERE entity_id = ?
              AND strftime('%Y', date) = ?
            GROUP BY month_num
            ORDER BY month_num
        """, (entity_id, str(year)))
        rows = c.fetchall()
        conn.close()

        months_fr = ['Janvier','Février','Mars','Avril','Mai','Juin',
                     'Juillet','Août','Septembre','Octobre','Novembre','Décembre']
        months_short = ['Janv.','Févr.','Mars','Avr.','Mai','Juin',
                        'Juil.','Août','Sept.','Oct.','Nov.','Déc.']
        result = []
        for row in rows:
            idx = int(row[0]) - 1
            result.append({
                "month":      months_fr[idx],
                "monthShort": months_short[idx],
                "min":        row[1],
                "max":        row[2],
                "avg":        row[3],
                "days":       row[4],
                "year":       year,
                "hasData":    True
            })
        return result

    def get_daily_stats(self, entity_id: str, year: int, month: int) -> list[dict]:
        """Retourne les stats jour par jour pour un mois donné."""
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        c.execute("""
            SELECT date, min_val, max_val, avg_val, sample_cnt
            FROM daily_stats
            WHERE entity_id = ?
              AND strftime('%Y', date) = ?
              AND strftime('%m', date) = ?
            ORDER BY date
        """, (entity_id, str(year), str(month).zfill(2)))
        rows = c.fetchall()
        conn.close()
        return [{"date": r[0], "min": r[1], "max": r[2], "avg": r[3], "samples": r[4]}
                for r in rows]

    def get_available_years(self, entity_id: str) -> list[int]:
        """Retourne les années disponibles pour un capteur."""
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        c.execute("""
            SELECT DISTINCT strftime('%Y', date) AS year
            FROM daily_stats
            WHERE entity_id = ?
            ORDER BY year DESC
        """, (entity_id,))
        years = [int(r[0]) for r in c.fetchall()]
        conn.close()
        return years


# ── Vue HTTP (API REST) ───────────────────────────────────────────────────────

class SensorHistoryView(HomeAssistantView):
    """
    Expose les données SQLite à la carte Lovelace.

    Endpoints :
      GET /api/sensor_history/monthly?entity_id=...&year=...
      GET /api/sensor_history/daily?entity_id=...&year=...&month=...
      GET /api/sensor_history/years?entity_id=...
    """
    url  = "/api/sensor_history/{action}"
    name = "api:sensor_history"
    requires_auth = True

    def __init__(self, recorder: SensorHistoryRecorder):
        self._recorder = recorder

    async def get(self, request: web.Request, action: str) -> web.Response:
        params    = request.rel_url.query
        entity_id = params.get("entity_id", "")

        if not entity_id:
            return self.json_message("entity_id manquant", status_code=400)

        hass: HomeAssistant = request.app["hass"]

        if action == "monthly":
            year = int(params.get("year", date.today().year))
            data = await hass.async_add_executor_job(
                self._recorder.get_monthly_stats, entity_id, year
            )
            return self.json(data)

        elif action == "daily":
            year  = int(params.get("year",  date.today().year))
            month = int(params.get("month", date.today().month))
            data  = await hass.async_add_executor_job(
                self._recorder.get_daily_stats, entity_id, year, month
            )
            return self.json(data)

        elif action == "years":
            data = await hass.async_add_executor_job(
                self._recorder.get_available_years, entity_id
            )
            return self.json(data)

        return self.json_message("action inconnue", status_code=404)
