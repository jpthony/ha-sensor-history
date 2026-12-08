# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: the author, running this on their own Home Assistant instance. Now that the project is distributed as a HACS custom repository, the audience also includes other advanced Home Assistant self-hosters who install it without direct support from the author - people comfortable editing `configuration.yaml`, adding a Lovelace custom-card resource, and generating a long-lived access token, but who are strangers to this specific codebase.

## Product Purpose

Keep long-term daily min/max/avg history per sensor beyond Home Assistant's default short-term recorder retention, stored in a dedicated SQLite file, and make it explorable through a custom Lovelace card that reproduces Domoticz-style long-term graphs (monthly table, bar chart, variation curve, year-over-year comparison, daily drill-down). Success means a sensor's multi-year history survives HA restarts and recorder purges, and stays browsable without leaving the dashboard.

## Positioning

Reproduces Domoticz's long-term sensor-history visualizations - monthly min/max/avg table and bar charts, year-over-year comparison, daily drill-down - directly inside Home Assistant's own Lovelace dashboard. HA's native history/statistics graphs, and other HACS history cards, don't replicate this exact Domoticz-derived shape.

## Operating Context

- Self-hosted Home Assistant instance; configured via YAML (`configuration.yaml`) plus a Lovelace custom-card resource.
- Distributed as a HACS custom repository (`github.com/jpthony/ha-sensor-history`): install and updates go through HACS, not manual file copy.
- The card calls a REST API on the user's own HA instance, authenticated with the ambient Home Assistant frontend session token (`hass.auth.data.access_token`) - nothing to configure. A separately created long-lived access token is needed only for the curl-based admin endpoints (flush/purge/patch) documented in the README; the card itself never uses one.
- Runs continuously in the background: RAM buffering on every sensor state change, hourly partial flush, midnight final flush, and a reload-from-SQLite recovery step on HA startup.

## Capabilities and Constraints

- Backend: Python custom integration (`custom_components/sensor_history`), one SQLite file (`sensor_history.db`) in the HA config directory, table `daily_stats` (entity_id, date, min/max/avg, sample_cnt).
- REST API (`/api/sensor_history/*`, all `requires_auth`): GET `years` / `monthly` / `daily` / `backup` / `export_csv`, PATCH `daily` (correct a day's recorded values), POST `flush` / `purge` / `import` (backfill `daily_stats` from the HA recorder's long-term statistics, gap-filling only - never overwrites an existing day) / `import_csv` (upsert from a user-supplied CSV - overwrites existing days for dates in the file, unlike the recorder import, since it's the user's own deliberate data). Both imports and the CSV export are exposed as buttons in the card's Settings tab.
- Maximum data loss on an unplanned HA restart: 1 hour (the hourly flush interval).
- Frontend: a Lovelace custom card (`www/community/sensor-history-card`), a vanilla-JS web component with 4 yearly views (table / bar chart / variation curve / year comparison) plus a monthly drill-down. Shipped with a `getConfigElement()` visual editor (entity/name/unit/language) built on HA's own `ha-form`, so the card is configurable without hand-written YAML.
- Card UI is bilingual (`language: fr|en` in config, `fr` default) via an in-file `I18N` dictionary - labels, table headers, chart titles, and month/day names all translate; the backend's REST payloads and logs stay French-only (internal, not user-facing copy).
- Undecided / future, per the README's own roadmap - not committed scope: an hourly drill-down view, combined multi-sensor charts, threshold alerts.

## Evidence on Hand

No real screenshots, live demo data, or user feedback have been captured yet. Future design or documentation work must not invent testimonials, sample graphs, or usage numbers beyond what the README's SQL schema and curl examples already show.

## Product Principles

1. Never lose more than 1 hour of sensor data, even across an unplanned HA restart.
2. The card should read as a native HA dashboard element, not a bolted-on external tool.
3. Every write path (flush, purge, patch) is a deliberate, auditable action - never silent data loss.
4. Must be installable and usable by HA users the author has never met, not just the author's own instance.
5. The card's UI ships in French and English (config-selectable); any new user-facing card string must be added to both.
