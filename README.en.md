# sensor-history-card

**English** | [Français](README.md)

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/jpthony)

Custom Lovelace card for Home Assistant - long-term history for a sensor.
Reproduces Domoticz-style graphs (monthly table, bar chart, variation curve, year N vs N-1 comparison).

## Screenshots

<img src="docs/screenshot-desktop.png" width="420" alt="Monthly table view">

<details>
<summary>More views (Averages, Variation, Comparison, Settings, monthly drill-down)</summary>
<br>

<img src="docs/screenshot-averages.png" width="420" alt="Averages view">
<img src="docs/screenshot-variation.png" width="420" alt="Variation view">
<img src="docs/screenshot-compare.png" width="420" alt="Comparison view">
<img src="docs/screenshot-settings.png" width="420" alt="Settings view">
<img src="docs/screenshot-drilldown.png" width="420" alt="Month detail (click on a table row)">

</details>

## Architecture

```
HA sensor   →  Python custom_component  →  SQLite  →  Lovelace card (JS)
(entity)       (records min/max/avg         (config/     (4 yearly chart views
                daily + hourly safety        sensor_       + monthly
                flush)                       history.db)   drill-down)
```

## Installation

> **Important**: HACS only installs the Python backend (the "Integration" category). The
> Lovelace card itself is always copied manually (step 2 below) - that's a HACS limitation,
> not an oversight.

### 1. Python backend (the integration)

**Option A - via HACS (recommended)**

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=jpthony&repository=ha-sensor-history&category=integration)

Click the badge above (requires HACS to already be installed on your Home Assistant), confirm
adding the repository, then download "Sensor History (SQLite)" from HACS → Integrations.
Don't restart HA yet - do step 2 first.

**Option B - manual copy**

Copy the `custom_components/sensor_history/` folder into your HA config directory:

```
config/
  custom_components/
    sensor_history/
      __init__.py
      manifest.json
```

**Either way**, add this to `configuration.yaml`:

```yaml
sensor_history:
  sensors:
    - entity_id: sensor.indoor_temperature
      name: Indoor Temperature
    - entity_id: sensor.outdoor_temperature
      name: Outdoor Temperature
```

### 2. Lovelace card (always manual)

Copy `sensor-history-card.js` to `config/www/community/sensor-history-card/sensor-history-card.js`.

Add this to your Lovelace resources (Settings → Dashboards → ⋮ → Resources):

```
/local/community/sensor-history-card/sensor-history-card.js
```

Type: **JavaScript Module**

### 3. Restart Home Assistant

### 4. Add the card

In your dashboard, add a manual card:

```yaml
type: custom:sensor-history-card
entity: sensor.outdoor_temperature
name: Outdoor Temperature
unit: °C
language: en   # or "fr" - optional, defaults to "fr"
```

The language can also be changed from the card's visual editor (the "visual editor" icon in the
configuration dialog).

---

## SQLite database

The `sensor_history.db` file is created automatically in `config/` on first startup.

### `daily_stats` table

```sql
CREATE TABLE daily_stats (
  entity_id  TEXT,
  date       TEXT,        -- 'YYYY-MM-DD'
  min_val    REAL,        -- day's minimum
  max_val    REAL,        -- day's maximum
  avg_val    REAL,        -- day's average
  sample_cnt INTEGER,     -- number of recorded samples
  PRIMARY KEY (entity_id, date)
);
```

### Backup strategy

| When | Action |
|---|---|
| On every sensor state change | Value added to the in-memory buffer |
| Every hour (`:00:30`) | Partial flush - SQLite updated, buffer kept |
| At `00:01` every night | Final flush for the day - SQLite updated, buffer cleared |
| On HA startup | Today's stats reloaded from SQLite (protects against data loss) |

> Maximum data loss on an unplanned restart is **1 hour**.

---

## REST API

The component exposes 10 authenticated endpoints (a long-lived access token is required).

> **Create a token**: HA profile → Long-Lived Access Tokens → Create Token

### GET - Read

| Endpoint | Parameters | Description |
|---|---|---|
| `/api/sensor_history/years` | `entity_id` | Years available in the database |
| `/api/sensor_history/monthly` | `entity_id`, `year` | Min/max/avg stats per month |
| `/api/sensor_history/daily` | `entity_id`, `year`, `month` | Min/max/avg stats per day |

**Examples:**
```bash
# Available years
curl -H "Authorization: Bearer TOKEN" \
  "http://[HA-IP]:8123/api/sensor_history/years?entity_id=sensor.outdoor_temperature"

# 2026 monthly stats
curl -H "Authorization: Bearer TOKEN" \
  "http://[HA-IP]:8123/api/sensor_history/monthly?entity_id=sensor.outdoor_temperature&year=2026"

# March 2026 daily stats
curl -H "Authorization: Bearer TOKEN" \
  "http://[HA-IP]:8123/api/sensor_history/daily?entity_id=sensor.outdoor_temperature&year=2026&month=3"
```

### PATCH - Correct a value

Corrects `min`, `max` and/or `avg` for an existing day.
Only the fields provided are updated.

```bash
curl -X PATCH \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.outdoor_temperature", "date": "2026-03-29", "max": 14.5}' \
  "http://[HA-IP]:8123/api/sensor_history/daily"
```

Returns the corrected row:
```json
{"date": "2026-03-29", "min": 10.3, "max": 14.5, "avg": 11.05, "samples": 48}
```

### POST - Manual flush

Forces an immediate write of the in-memory buffer to SQLite without waiting for the next hour.

```bash
# Flush a specific sensor
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.outdoor_temperature"}' \
  "http://[HA-IP]:8123/api/sensor_history/flush"

# Flush every sensor
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' \
  "http://[HA-IP]:8123/api/sensor_history/flush"
```

### POST - Import from the HA recorder

Pulls the *long-term statistics* Home Assistant already has for this sensor (the `statistics`
table, never purged automatically - unlike the 10 days of raw history) and fills in the days
missing from `daily_stats`. Never overwrites a day that's already there.

Only works if the sensor has (or had) `state_class: measurement` in HA - without it, the
recorder has no long-term statistics to pull from.

Also available from the card: ⚙️ Settings tab → "Import Home Assistant history".

```bash
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.outdoor_temperature"}' \
  "http://[HA-IP]:8123/api/sensor_history/import"
```

Returns a summary of the import:
```json
{"entity_id": "sensor.outdoor_temperature", "imported_days": 742, "first_date": "2023-11-02", "last_date": "2025-12-07"}
```

### GET - Export CSV

Downloads a sensor's complete history as CSV (`entity_id,date,min,max,avg,samples`).
Also available from the card: ⚙️ Settings tab → "Export as CSV".

```bash
curl -H "Authorization: Bearer TOKEN" \
  "http://[HA-IP]:8123/api/sensor_history/export_csv?entity_id=sensor.outdoor_temperature" \
  -o history.csv
```

### POST - Import CSV

Imports a CSV file in the same format (`entity_id,date,min,max,avg,samples`, with a header row;
the `entity_id` column is optional, for compatibility with older exports).
Unlike the recorder import, **this import overwrites** any day already present for the dates in
the file - it's an explicit action on data the user is deliberately supplying themselves (restoring
a backup, a bulk correction, a migration from another system). Malformed rows (invalid date,
non-numeric value) are skipped and counted separately; a row whose `entity_id` doesn't match the
request's is also skipped (counted separately) instead of being imported onto the wrong sensor.

Also available from the card: ⚙️ Settings tab → "Import a CSV" (file picker).

```bash
jq -n --arg entity_id "sensor.outdoor_temperature" --rawfile csv history.csv \
  '{entity_id: $entity_id, csv: $csv}' | \
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d @- \
  "http://[HA-IP]:8123/api/sensor_history/import_csv"
```

Returns a summary of the import:
```json
{"entity_id": "sensor.outdoor_temperature", "imported_rows": 365, "skipped_rows": 0, "mismatched_rows": 0, "first_date": "2025-01-01", "last_date": "2025-12-31"}
```

---

## Available views

### Yearly view

| Tab | Description |
|---|---|
| 📋 Monthly table | Min / Avg / Max per month + trend, sortable columns |
| 📊 Averages | Bar chart (red = hottest month, blue = current month) |
| 📈 Variation | Curve with a shaded min/max band and an average line |
| 🔄 Comparison | Side-by-side average comparison across 3 years |

### Monthly drill-down

Clicking a month (table or bar chart) opens a detailed monthly view:
- Breadcrumb with a **← Back** button
- Monthly stats (hottest day, coldest day, average)
- Daily table: day number, day name, avg/min/max, trend
- Daily bar chart
- Daily min/max/avg variation curve

---

## HA logs

To check that the component is working correctly:

**Settings → System → Logs** → search for `sensor_history`

> Log messages are in French regardless of the card's `language` setting - they're an internal
> implementation detail, not user-facing text.

Expected messages:
```
sensor_history: base initialisée → /config/sensor_history.db
sensor_history: surveillance active pour ['sensor.outdoor_temperature']
sensor_history: flush horaire → 2026-03-29
sensor_history: flush minuit → 2026-03-29
```

---

## Roadmap

- [x] Import HA's existing history (recorder long-term statistics)
- [ ] Hour-by-hour daily detail view
- [x] CSV export / import
- [ ] Multi-sensor support on a single chart
- [ ] Alerts (min/max threshold exceeded)
