"""
custom_components/sensor_history/__init__.py

Module Home Assistant - Historique capteur longue durée (SQLite)

Stratégie de sauvegarde :
  - Toutes les heures : flush partiel dans SQLite (buffer conservé)
  - À 00h01 : flush final + vidage buffer (nouveau jour)
  - Au démarrage : rechargement des stats du jour depuis SQLite
    (protection contre perte de données si HA redémarre en cours de journée)

Installation :
  1. Copier ce dossier dans config/custom_components/sensor_history/
  2. Ajouter dans configuration.yaml :
       sensor_history:
         sensors:
           - entity_id: sensor.temperature_entree
             name: Température Entrée
  3. Redémarrer Home Assistant
"""

import csv
import io
import logging
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import voluptuous as vol
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_change
from homeassistant.components.http import HomeAssistantView
from aiohttp import web

_LOGGER = logging.getLogger(__name__)
DOMAIN  = "sensor_history"
DB_FILE = "sensor_history.db"

SENSOR_SCHEMA = vol.Schema({
    vol.Required("entity_id"): cv.entity_id,
    vol.Optional("name", default=""): cv.string,
})

CONFIG_SCHEMA = vol.Schema({
    DOMAIN: vol.Schema({
        vol.Required("sensors"): vol.All(cv.ensure_list, [SENSOR_SCHEMA]),
    })
}, extra=vol.ALLOW_EXTRA)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    conf     = config.get(DOMAIN, {})
    sensors  = conf.get("sensors", [])
    db_path  = Path(hass.config.config_dir) / DB_FILE
    recorder = SensorHistoryRecorder(hass, db_path, sensors)
    await hass.async_add_executor_job(recorder.init_db)
    await recorder.async_setup()
    hass.http.register_view(SensorHistoryView(recorder))
    _LOGGER.info("sensor_history: démarré, %d capteurs surveillés", len(sensors))
    return True


class SensorHistoryRecorder:
    """
    Accumule les valeurs en RAM, sauvegarde dans SQLite :
      - Flush partiel toutes les heures (buffer conservé)
      - Flush final à 00h01 (buffer vidé)
      - Au démarrage : reprise des stats du jour depuis SQLite
    """

    def __init__(self, hass, db_path, sensors):
        self.hass    = hass
        self.db_path = str(db_path)
        self.sensors = sensors
        self._buffer: dict[str, list[float]] = {s["entity_id"]: [] for s in sensors}

    def init_db(self):
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("""
            CREATE TABLE IF NOT EXISTS daily_stats (
                entity_id  TEXT    NOT NULL,
                date       TEXT    NOT NULL,
                min_val    REAL,
                max_val    REAL,
                avg_val    REAL,
                sample_cnt INTEGER DEFAULT 0,
                PRIMARY KEY (entity_id, date)
            )
        """)
        c.execute("CREATE INDEX IF NOT EXISTS idx_entity_date ON daily_stats (entity_id, date)")
        conn.commit()
        conn.close()
        _LOGGER.debug("sensor_history: base initialisée → %s", self.db_path)

    def load_today_from_db(self):
        """
        Recharge les stats du jour courant depuis SQLite dans le buffer.
        Protège contre la perte de données si HA redémarre en cours de journée.
        """
        today = date.today().isoformat()
        conn  = sqlite3.connect(self.db_path)
        c     = conn.cursor()
        for entity_id in self._buffer:
            c.execute("""
                SELECT min_val, max_val, avg_val, sample_cnt
                FROM daily_stats WHERE entity_id = ? AND date = ?
            """, (entity_id, today))
            row = c.fetchone()
            if row and row[3] and row[3] > 0:
                min_v, max_v, avg_v, cnt = row
                # Buffer synthétique : avg répété, min et max aux extrêmes
                synthetic     = [avg_v] * max(int(cnt) - 2, 1)
                synthetic[0]  = min_v
                synthetic[-1] = max_v
                self._buffer[entity_id] = synthetic
                _LOGGER.info(
                    "sensor_history: reprise %s - %d mesures (min=%.1f max=%.1f avg=%.1f)",
                    entity_id, cnt, min_v, max_v, avg_v
                )
        conn.close()

    async def async_setup(self):
        entity_ids = [s["entity_id"] for s in self.sensors]

        # 1. Reprise depuis SQLite (protection redémarrage)
        await self.hass.async_add_executor_job(self.load_today_from_db)

        # 2. Écoute des changements d'état
        async_track_state_change_event(self.hass, entity_ids, self._on_state_change)

        # 3. Flush partiel toutes les heures (:00:30)
        async_track_time_change(self.hass, self._hourly_flush, minute=0, second=30)

        # 4. Flush final à 00h01
        async_track_time_change(self.hass, self._midnight_flush, hour=0, minute=1, second=0)

        # 5. Valeur courante dans le buffer
        for entity_id in entity_ids:
            state = self.hass.states.get(entity_id)
            if state:
                self._push_value(entity_id, state.state)

        _LOGGER.info("sensor_history: surveillance active pour %s", entity_ids)

    def _push_value(self, entity_id: str, raw_state: str):
        try:
            self._buffer.setdefault(entity_id, []).append(float(raw_state))
        except (ValueError, TypeError):
            pass

    async def _on_state_change(self, event):
        entity_id = event.data.get("entity_id")
        new_state = event.data.get("new_state")
        if new_state and entity_id in self._buffer:
            self._push_value(entity_id, new_state.state)

    async def _hourly_flush(self, now):
        """Flush partiel toutes les heures - buffer conservé."""
        if now.hour == 0:
            return  # le flush minuit s'en charge
        today = date.today().isoformat()
        await self.hass.async_add_executor_job(self._write_to_db, today, False)
        _LOGGER.debug("sensor_history: flush horaire → %s", today)

    async def _midnight_flush(self, now):
        """Flush final à 00h01 - buffer vidé."""
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        await self.hass.async_add_executor_job(self._write_to_db, yesterday, True)
        _LOGGER.info("sensor_history: flush minuit → %s", yesterday)

    def _write_to_db(self, target_date: str, clear_buffer: bool):
        """Écrit les stats du buffer dans SQLite (UPSERT)."""
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        for entity_id, values in self._buffer.items():
            if not values:
                continue
            min_v = round(min(values), 2)
            max_v = round(max(values), 2)
            avg_v = round(sum(values) / len(values), 2)
            cnt   = len(values)
            c.execute("""
                INSERT INTO daily_stats (entity_id, date, min_val, max_val, avg_val, sample_cnt)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(entity_id, date) DO UPDATE SET
                    min_val    = excluded.min_val,
                    max_val    = excluded.max_val,
                    avg_val    = excluded.avg_val,
                    sample_cnt = excluded.sample_cnt
            """, (entity_id, target_date, min_v, max_v, avg_v, cnt))
            _LOGGER.debug("sensor_history: %s %s → min=%.1f max=%.1f avg=%.1f (%d pts)",
                          entity_id, target_date, min_v, max_v, avg_v, cnt)
            if clear_buffer:
                self._buffer[entity_id] = []
        conn.commit()
        conn.close()

    # ── Lecture pour l'API ──────────────────────────────────────────────────

    def get_monthly_stats(self, entity_id: str, year: int) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("""
            SELECT strftime('%m', date), ROUND(MIN(min_val),1),
                   ROUND(MAX(max_val),1), ROUND(AVG(avg_val),1), COUNT(*)
            FROM daily_stats
            WHERE entity_id = ? AND strftime('%Y', date) = ?
            GROUP BY strftime('%m', date) ORDER BY 1
        """, (entity_id, str(year)))
        rows = c.fetchall()
        conn.close()
        months_fr    = ['Janvier','Février','Mars','Avril','Mai','Juin',
                        'Juillet','Août','Septembre','Octobre','Novembre','Décembre']
        months_short = ['Janv.','Févr.','Mars','Avr.','Mai','Juin',
                        'Juil.','Août','Sept.','Oct.','Nov.','Déc.']
        return [{
            "month": months_fr[int(r[0])-1], "monthShort": months_short[int(r[0])-1],
            "min": r[1], "max": r[2], "avg": r[3], "days": r[4],
            "year": year, "hasData": True
        } for r in rows]

    def get_daily_stats(self, entity_id: str, year: int, month: int) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("""
            SELECT date, min_val, max_val, avg_val, sample_cnt
            FROM daily_stats
            WHERE entity_id = ? AND strftime('%Y', date) = ? AND strftime('%m', date) = ?
            ORDER BY date
        """, (entity_id, str(year), str(month).zfill(2)))
        rows = c.fetchall()
        conn.close()
        return [{"date": r[0], "min": r[1], "max": r[2], "avg": r[3], "samples": r[4]}
                for r in rows]

    def get_available_years(self, entity_id: str) -> list[int]:
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("""
            SELECT DISTINCT strftime('%Y', date) FROM daily_stats
            WHERE entity_id = ? ORDER BY 1 DESC
        """, (entity_id,))
        years = [int(r[0]) for r in c.fetchall()]
        conn.close()
        return years

    def get_csv(self, entity_id: str) -> str:
        """Exporte toutes les journées enregistrées pour un capteur au format CSV."""
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("""
            SELECT date, min_val, max_val, avg_val, sample_cnt
            FROM daily_stats WHERE entity_id = ? ORDER BY date
        """, (entity_id,))
        rows = c.fetchall()
        conn.close()
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["entity_id", "date", "min", "max", "avg", "samples"])
        writer.writerows((entity_id, *row) for row in rows)
        return buf.getvalue()

    def import_csv(self, entity_id: str, csv_text: str) -> dict:
        """Importe un CSV (entity_id,date,min,max,avg,samples) ; écrase les journées déjà
        présentes (action explicite de l'utilisateur, contrairement à l'import automatique
        du recorder). Une colonne entity_id absente est tolérée (anciens exports) ; si elle
        est présente, une ligne pour un autre capteur est ignorée plutôt qu'importée ici."""
        reader = csv.DictReader(io.StringIO(csv_text))
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        imported, skipped, mismatched = [], 0, 0
        for row in reader:
            row_entity = (row.get("entity_id") or "").strip()
            if row_entity and row_entity != entity_id:
                mismatched += 1
                continue
            try:
                target_date = date.fromisoformat(row["date"].strip())
                min_v = round(float(row["min"]), 2)
                max_v = round(float(row["max"]), 2)
                avg_v = round(float(row["avg"]), 2)
                cnt   = int(row.get("samples") or 0)
            except (KeyError, ValueError, AttributeError):
                skipped += 1
                continue
            c.execute("""
                INSERT INTO daily_stats (entity_id, date, min_val, max_val, avg_val, sample_cnt)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(entity_id, date) DO UPDATE SET
                    min_val    = excluded.min_val,
                    max_val    = excluded.max_val,
                    avg_val    = excluded.avg_val,
                    sample_cnt = excluded.sample_cnt
            """, (entity_id, target_date.isoformat(), min_v, max_v, avg_v, cnt))
            imported.append(target_date.isoformat())
        conn.commit()
        conn.close()
        imported.sort()
        _LOGGER.info("sensor_history: import CSV %s → %d lignes (%d ignorées, %d autre capteur)",
                     entity_id, len(imported), skipped, mismatched)
        return {
            "entity_id": entity_id,
            "imported_rows": len(imported),
            "skipped_rows": skipped,
            "mismatched_rows": mismatched,
            "first_date": imported[0]  if imported else None,
            "last_date":  imported[-1] if imported else None,
        }

    def patch_daily(self, entity_id: str, target_date: str,
                    min_val=None, max_val=None, avg_val=None) -> dict:
        """Corrige une ou plusieurs valeurs d'une journée existante."""
        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        c.execute("SELECT min_val, max_val, avg_val, sample_cnt FROM daily_stats "
                  "WHERE entity_id = ? AND date = ?", (entity_id, target_date))
        if not c.fetchone():
            conn.close()
            return None
        fields, values = [], []
        if min_val is not None:
            fields.append("min_val = ?"); values.append(round(float(min_val), 2))
        if max_val is not None:
            fields.append("max_val = ?"); values.append(round(float(max_val), 2))
        if avg_val is not None:
            fields.append("avg_val = ?"); values.append(round(float(avg_val), 2))
        if fields:
            values += [entity_id, target_date]
            c.execute(f"UPDATE daily_stats SET {', '.join(fields)} "
                      f"WHERE entity_id = ? AND date = ?", values)
            conn.commit()
            _LOGGER.info("sensor_history: patch %s %s", entity_id, target_date)
        c.execute("SELECT date, min_val, max_val, avg_val, sample_cnt FROM daily_stats "
                  "WHERE entity_id = ? AND date = ?", (entity_id, target_date))
        row = c.fetchone()
        conn.close()
        return {"date": row[0], "min": row[1], "max": row[2], "avg": row[3], "samples": row[4]}

    async def async_import_from_recorder(self, entity_id: str) -> dict:
        """Importe les long-term statistics de HA (recorder) dans daily_stats.
        Ne comble que les jours absents ; n'écrase jamais une entrée existante."""
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.statistics import statistics_during_period

        start = datetime(2000, 1, 1, tzinfo=timezone.utc)  # le recorder borne lui-même à ce qu'il a
        stats = await get_instance(self.hass).async_add_executor_job(
            statistics_during_period, self.hass, start, None, {entity_id}, "hour", None,
            {"mean", "min", "max"},
        )
        rows = stats.get(entity_id, [])
        return await self.hass.async_add_executor_job(self._import_rows, entity_id, rows)

    def _import_rows(self, entity_id: str, rows: list) -> dict:
        """Agrège des lignes horaires de long-term statistics par jour et les
        insère dans daily_stats pour les jours absents uniquement."""
        by_day: dict[str, list] = {}
        for row in rows:
            if row.get("mean") is None:
                continue
            start = row["start"]
            if isinstance(start, (int, float)):
                start = datetime.fromtimestamp(start, tz=timezone.utc)
            by_day.setdefault(start.date().isoformat(), []).append(row)

        conn = sqlite3.connect(self.db_path)
        c    = conn.cursor()
        imported = []
        for day, day_rows in sorted(by_day.items()):
            mins  = [r["min"]  for r in day_rows if r.get("min")  is not None]
            maxs  = [r["max"]  for r in day_rows if r.get("max")  is not None]
            means = [r["mean"] for r in day_rows if r.get("mean") is not None]
            if not means:
                continue
            min_v = round(min(mins) if mins else min(means), 2)
            max_v = round(max(maxs) if maxs else max(means), 2)
            avg_v = round(sum(means) / len(means), 2)
            c.execute("""
                INSERT OR IGNORE INTO daily_stats
                (entity_id, date, min_val, max_val, avg_val, sample_cnt)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (entity_id, day, min_v, max_v, avg_v, len(day_rows)))
            if c.rowcount:
                imported.append(day)
        conn.commit()
        conn.close()
        _LOGGER.info("sensor_history: import recorder %s → %d jours ajoutés", entity_id, len(imported))
        return {
            "entity_id": entity_id,
            "imported_days": len(imported),
            "first_date": imported[0]  if imported else None,
            "last_date":  imported[-1] if imported else None,
        }

    def purge_today(self, entity_id: str = None) -> list:
        """Supprime la ligne du jour en DB, vide le buffer, re-seed avec la valeur courante."""
        today   = date.today().isoformat()
        purged  = []
        conn    = sqlite3.connect(self.db_path)
        c       = conn.cursor()
        targets = [entity_id] if entity_id else list(self._buffer.keys())
        for eid in targets:
            c.execute("DELETE FROM daily_stats WHERE entity_id = ? AND date = ?", (eid, today))
            self._buffer[eid] = []
            state = self.hass.states.get(eid)
            if state:
                try:
                    self._buffer[eid].append(float(state.state))
                except (ValueError, TypeError):
                    pass
            purged.append(eid)
            _LOGGER.info("sensor_history: purge %s → buffer vidé, ligne %s supprimée", eid, today)
        conn.commit()
        conn.close()
        return purged

    def flush_now(self, entity_id: str = None) -> list:
        """Force un flush immédiat du buffer vers SQLite."""
        today   = date.today().isoformat()
        flushed = []
        conn    = sqlite3.connect(self.db_path)
        c       = conn.cursor()
        targets = [entity_id] if entity_id else list(self._buffer.keys())
        for eid in targets:
            values = self._buffer.get(eid, [])
            if not values:
                continue
            min_v = round(min(values), 2)
            max_v = round(max(values), 2)
            avg_v = round(sum(values) / len(values), 2)
            cnt   = len(values)
            c.execute("""
                INSERT INTO daily_stats (entity_id, date, min_val, max_val, avg_val, sample_cnt)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(entity_id, date) DO UPDATE SET
                    min_val    = excluded.min_val,
                    max_val    = excluded.max_val,
                    avg_val    = excluded.avg_val,
                    sample_cnt = excluded.sample_cnt
            """, (eid, today, min_v, max_v, avg_v, cnt))
            flushed.append(eid)
            _LOGGER.info("sensor_history: flush manuel %s → min=%.1f max=%.1f avg=%.1f", eid, min_v, max_v, avg_v)
        conn.commit()
        conn.close()
        return flushed


class SensorHistoryView(HomeAssistantView):
    """
    API REST pour la carte Lovelace.
    GET   /api/sensor_history/monthly?entity_id=...&year=...
    GET   /api/sensor_history/daily?entity_id=...&year=...&month=...
    GET   /api/sensor_history/years?entity_id=...
    GET   /api/sensor_history/backup  → télécharge une copie de la base SQLite (flush préalable)
    GET   /api/sensor_history/export_csv?entity_id=...  → télécharge l'historique d'un capteur en CSV
    PATCH /api/sensor_history/daily  {"entity_id":..,"date":"YYYY-MM-DD","min":..,"max":..,"avg":..}
    POST  /api/sensor_history/flush  {"entity_id":..}
    POST  /api/sensor_history/purge  {"entity_id":..}  ← vide buffer + supprime ligne du jour
    POST  /api/sensor_history/import {"entity_id":..}  ← importe les long-term statistics du recorder HA
    POST  /api/sensor_history/import_csv {"entity_id":..,"csv":"..."}  ← importe un CSV (écrase les doublons)
    """
    url           = "/api/sensor_history/{action}"
    name          = "api:sensor_history"
    requires_auth = True

    def __init__(self, recorder: SensorHistoryRecorder):
        self._recorder = recorder

    async def get(self, request: web.Request, action: str) -> web.Response:
        hass: HomeAssistant = request.app["hass"]

        if action == "backup":
            # Flush du buffer en cours pour inclure les données du jour dans la sauvegarde
            await hass.async_add_executor_job(self._recorder.flush_now, None)
            filename = f"sensor_history-{date.today().isoformat()}.db"
            return web.FileResponse(
                path=self._recorder.db_path,
                headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )

        params    = request.rel_url.query
        entity_id = params.get("entity_id", "")
        if not entity_id:
            return self.json_message("entity_id manquant", status_code=400)

        if action == "monthly":
            year = int(params.get("year", date.today().year))
            data = await hass.async_add_executor_job(
                self._recorder.get_monthly_stats, entity_id, year)
            return self.json(data)

        if action == "daily":
            year  = int(params.get("year",  date.today().year))
            month = int(params.get("month", date.today().month))
            data  = await hass.async_add_executor_job(
                self._recorder.get_daily_stats, entity_id, year, month)
            return self.json(data)

        if action == "years":
            data = await hass.async_add_executor_job(
                self._recorder.get_available_years, entity_id)
            return self.json(data)

        if action == "export_csv":
            csv_text = await hass.async_add_executor_job(self._recorder.get_csv, entity_id)
            filename = f"{entity_id}-{date.today().isoformat()}.csv"
            return web.Response(
                text=csv_text, content_type="text/csv",
                headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )

        return self.json_message("action inconnue", status_code=404)

    async def patch(self, request: web.Request, action: str) -> web.Response:
        """Corrige min/max/avg d'une journée existante."""
        if action != "daily":
            return self.json_message("action inconnue", status_code=404)
        try:
            body        = await request.json()
            entity_id   = body.get("entity_id", "")
            target_date = body.get("date", "")
            if not entity_id or not target_date:
                return self.json_message("entity_id et date requis", status_code=400)
            hass: HomeAssistant = request.app["hass"]
            updated = await hass.async_add_executor_job(
                self._recorder.patch_daily, entity_id, target_date,
                body.get("min"), body.get("max"), body.get("avg"))
            if updated is None:
                return self.json_message(
                    f"Aucune entrée trouvée pour {entity_id} le {target_date}", status_code=404)
            return self.json(updated)
        except Exception as e:
            return self.json_message(f"Erreur: {e}", status_code=500)

    async def post(self, request: web.Request, action: str) -> web.Response:
        """Force un flush, une purge du buffer, ou un import (recorder HA ou CSV)."""
        if action not in ("flush", "purge", "import", "import_csv"):
            return self.json_message("action inconnue", status_code=404)
        try:
            body      = await request.json()
            entity_id = body.get("entity_id")
        except Exception:
            body, entity_id = {}, None
        hass: HomeAssistant = request.app["hass"]
        if action == "purge":
            purged = await hass.async_add_executor_job(self._recorder.purge_today, entity_id)
            return self.json({"purged": purged, "date": date.today().isoformat()})
        if action == "import":
            if not entity_id:
                return self.json_message("entity_id requis", status_code=400)
            try:
                result = await self._recorder.async_import_from_recorder(entity_id)
            except Exception as e:
                return self.json_message(f"Erreur: {e}", status_code=500)
            return self.json(result)
        if action == "import_csv":
            csv_text = body.get("csv", "")
            if not entity_id or not csv_text:
                return self.json_message("entity_id et csv requis", status_code=400)
            try:
                result = await hass.async_add_executor_job(
                    self._recorder.import_csv, entity_id, csv_text)
            except Exception as e:
                return self.json_message(f"Erreur: {e}", status_code=500)
            return self.json(result)
        flushed = await hass.async_add_executor_job(self._recorder.flush_now, entity_id)
        return self.json({"flushed": flushed, "date": date.today().isoformat()})