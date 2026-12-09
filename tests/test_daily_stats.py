"""Regression tests with real SQLite and minimal Home Assistant doubles.

Run: python -m unittest discover -s tests -v
"""
import asyncio
from datetime import date, datetime, timezone
import importlib.util
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
MODULE = ROOT / "custom_components/sensor_history/__init__.py"
SENSOR = "sensor.demo_temperature"
DAY = "2026-12-08"


def load_integration():
    modules = {name: ModuleType(name) for name in (
        "homeassistant", "homeassistant.core", "homeassistant.helpers",
        "homeassistant.helpers.event", "homeassistant.components",
        "homeassistant.components.http", "voluptuous", "aiohttp",
    )}
    modules["homeassistant.core"].HomeAssistant = object
    modules["homeassistant.components.http"].HomeAssistantView = object
    modules["homeassistant.helpers"].config_validation = SimpleNamespace(
        entity_id=str, string=str, ensure_list=list,
    )
    event = modules["homeassistant.helpers.event"]
    event.async_track_state_change_event = lambda *args, **kwargs: None
    event.async_track_time_change = lambda *args, **kwargs: None
    vol = modules["voluptuous"]
    vol.Schema = lambda schema, **kwargs: schema
    vol.Required = vol.Optional = lambda name, **kwargs: name
    vol.All = lambda *args: args
    vol.ALLOW_EXTRA = object()
    modules["aiohttp"].web = SimpleNamespace(
        Request=object, Response=object, FileResponse=lambda **kwargs: kwargs,
    )
    spec = importlib.util.spec_from_file_location("sensor_history_test_module", MODULE)
    integration = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {**modules, spec.name: integration}):
        spec.loader.exec_module(integration)
    return integration


integration = load_integration()


def instant(day, hour, minute=0, second=0):
    return datetime(2026, 12, day, hour, minute, second, tzinfo=timezone.utc)


class FixedDateTime(datetime):
    @classmethod
    def now(cls, tz=None):
        now = instant(8, 12)
        return now.replace(tzinfo=None) if tz is None else now.astimezone(tz)


class FixedDate(date):
    @classmethod
    def today(cls):
        return cls(2026, 12, 8)


class SensorHistoryTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "statistics.db"
        patch_time = patch.object(integration, "datetime", FixedDateTime)
        patch_time.start()
        self.addCleanup(patch_time.stop)
        patch_date = patch.object(integration, "date", FixedDate)
        patch_date.start()
        self.addCleanup(patch_date.stop)

    def recorder(self, state=None):
        async def executor(function, *args):
            return await asyncio.to_thread(function, *args)
        hass = SimpleNamespace(
            config=SimpleNamespace(time_zone="Europe/Paris"),
            states={} if state is None else {SENSOR: SimpleNamespace(state=str(state))},
            async_add_executor_job=executor,
        )
        obj = integration.SensorHistoryRecorder(hass, self.db, [{"entity_id": SENSOR}])
        obj.init_db()
        return obj

    def stats(self, day=DAY):
        conn = sqlite3.connect(self.db)
        try:
            return conn.execute(
                "SELECT min_val, max_val, avg_val, sample_cnt FROM daily_stats "
                "WHERE entity_id = ? AND date = ?", (SENSOR, day)
            ).fetchone()
        finally:
            conn.close()

    def test_resume_without_changing_legacy_count_or_average(self):
        with sqlite3.connect(self.db) as conn:
            conn.execute(
                "CREATE TABLE daily_stats (entity_id TEXT, date TEXT, min_val REAL, "
                "max_val REAL, avg_val REAL, sample_cnt INTEGER, PRIMARY KEY(entity_id,date))"
            )
            conn.execute("INSERT INTO daily_stats VALUES (?, ?, 0, 30, 10, 6)", (SENSOR, DAY))
        r = self.recorder(state=10)
        self.assertEqual(self.stats(), (0, 30, 10, 6))
        asyncio.run(r.async_setup())
        r.flush_now()
        self.assertEqual(self.stats(), (0, 30, 10, 7))
        r.flush_now()
        self.assertEqual(self.stats(), (0, 30, 10, 7))

    def test_repeated_restarts_keep_unrounded_sum(self):
        r = self.recorder()
        r._push_value(SENSOR, "0.004")
        r.flush_now()
        for _ in range(2):
            r = self.recorder(state=0.006)
            asyncio.run(r.async_setup())
            r.flush_now()
        self.assertEqual(self.stats(), (0, 0.01, 0.01, 3))

    def test_backup_and_rollover_do_not_mix_local_dates(self):
        async def scenario():
            r = self.recorder()
            view = integration.SensorHistoryView(r)
            for value, timestamp in [(8, instant(8, 22, 59, 50)), (22, instant(8, 23, 0, 20))]:
                await r._on_state_change(SimpleNamespace(time_fired=timestamp, data={
                    "entity_id": SENSOR, "new_state": SimpleNamespace(state=str(value))
                }))
            request = SimpleNamespace(app={"hass": r.hass})
            response = await view.get(request, "backup")
            self.assertEqual(response["path"], str(self.db))
            await r._midnight_flush(instant(8, 23, 1))
            self.assertEqual(self.stats(), (8, 8, 8, 1))
            self.assertEqual(self.stats("2026-12-09"), (22, 22, 22, 1))
        asyncio.run(scenario())

    def test_failed_write_can_retry_without_losing_samples(self):
        r = self.recorder()
        r._push_value(SENSOR, "10")
        with patch.object(integration.sqlite3, "connect", side_effect=sqlite3.OperationalError):
            with self.assertRaises(sqlite3.OperationalError):
                r.flush_now()
        r._push_value(SENSOR, "20")
        r.flush_now()
        self.assertEqual(self.stats(), (10, 20, 15, 2))

    def test_import_from_recorder_groups_by_ha_date(self):
        r = self.recorder()
        r._import_rows(SENSOR, [{"start": instant(7, 23).timestamp(), "mean": 10}])
        self.assertIsNone(self.stats("2026-12-07"))
        self.assertEqual(self.stats(), (10, 10, 10, 1))

    def test_corrected_average_replaces_stale_sum(self):
        r = self.recorder()
        for value in ("0", "20"):
            r._push_value(SENSOR, value)
        r.flush_now()
        r.patch_daily(SENSOR, DAY, avg_val=15)
        r._push_value(SENSOR, "0")
        r.flush_now()
        self.assertEqual(self.stats(), (0, 20, 10, 3))

    def test_invalid_sensor_values_do_not_affect_stats(self):
        r = self.recorder()
        for value in ("unknown", "unavailable", "nan", "inf", "-inf", None):
            r._push_value(SENSOR, value)
        r.flush_now()
        self.assertIsNone(self.stats())
