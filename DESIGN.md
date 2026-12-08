---
name: Sensor History (SQLite) - Lovelace Card
description: A night-instrument console for long-term sensor history inside Home Assistant.
colors:
  beacon-cyan: "#4fc3f7"
  reactor-lime: "#c6e234"
  canvas-abyss: "#0d1b2a"
  canvas-deep: "#1a2744"
  canvas-trench: "#0f2233"
  ice-white: "#e0eaff"
  pure-white: "#ffffff"
  pale-sky: "#7eb8d4"
  frost: "#c8dff0"
  frost-bright: "#e0f0ff"
  hot-coral: "#ff7043"
  hot-red: "#ef5350"
  cold-deep-blue: "#1565c0"
  sky-blue: "#29b6f6"
  trend-green: "#66bb6a"
  slate-grey: "#90a4ae"
  compare-amber: "#ffca28"
  compare-rose: "#ef9a9a"
typography:
  title:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 600
  body:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 400
  label:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.7rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0.05em"
  metric:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
  caption:
    fontFamily: "'Segoe UI', system-ui, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 500
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  stat-chip:
    backgroundColor: "rgba(255,255,255,0.06)"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.lg}"
    padding: "7px 12px"
  stat-chip-hot:
    textColor: "{colors.hot-coral}"
  stat-chip-cold:
    textColor: "{colors.beacon-cyan}"
  tab-active:
    textColor: "{colors.beacon-cyan}"
  breadcrumb-back:
    backgroundColor: "rgba(79,195,247,0.15)"
    textColor: "{colors.beacon-cyan}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
  year-select:
    backgroundColor: "rgba(255,255,255,0.1)"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
---

# Design System: Sensor History (SQLite) - Lovelace Card

## Overview

**Creative North Star: "The Observatory Console"**

This card reads as an instrument panel for watching a quantity change over years, not a glance at the current moment. The deep navy gradient recedes like a night sky; data is what glows against it. Every color exists to answer one question at a glance - which month is hottest, which trend points down, which line is the average - never to decorate.

Density is deliberate and earned: this is an Operate-mode surface for advanced Home Assistant users who already chose to track long-term history, not a casual glanceable tile. Nothing here is loud for its own sake - the palette stays dark and desaturated so the few genuinely meaningful colors (the hot/cold reds and blues, the lime average line) keep their authority.

**Key Characteristics:**
- Dark navy gradient canvas, flat interior, one soft ambient shadow lifting the whole card off the dashboard.
- A single accent (Beacon Cyan) carries every interactive and "current series" role; color is budgeted, not scattered.
- Semantic color is load-bearing: red/orange means hot, blue means cold, lime means average, never swapped.
- Typography stays small and quiet throughout; numbers earn weight (700), nothing else does.

## Colors

A near-monochrome navy base with one cyan accent for interaction and a small, fixed semantic set for data meaning.

### Primary
- **Beacon Cyan** (`#4fc3f7`): the one interactive/accent color. Active tab label and underline, year-select borders, breadcrumb-back button, chart min/max series and points, "cold" stat-chip value.

### Secondary
- **Reactor Lime** (`#c6e234`): reserved exclusively for the average line across every chart (yearly trend, monthly variation, daily variation). Never used anywhere else - its rarity is what makes "average" instantly findable.

### Neutral
- **Canvas Abyss** (`#0d1b2a`), **Canvas Deep** (`#1a2744`), **Canvas Trench** (`#0f2233`): the three stops of the card's background gradient (`linear-gradient(160deg, canvas-abyss 0%, canvas-deep 60%, canvas-trench 100%)`). Canvas Deep doubles as the `<select>` option background.
- **Pure White** (`#ffffff`): the card's own title (`h2`) and chart bar-value labels. The only text with no tint - reserved for the card's own identity and for numbers printed directly on a chart.
- **Ice White** (`#e0eaff`): the host's default text color (`:host` font color), the fallback body tone.
- **Pale Sky** (`#7eb8d4`): the dominant secondary-text tone - header metadata, inactive tab labels, chip labels, axis ticks, chart-title captions, loading/empty-state copy. This single color carries almost all "quiet" text in the system.
- **Frost** (`#c8dff0`) / **Frost Bright** (`#e0f0ff`): data-table body text and the table's leading (name) column, one step brighter than Pale Sky for readable tabular data.

### Semantic / Data
- **Hot Coral** (`#ff7043`) and **Hot Red** (`#ef5350`): the hot/maximum pairing. Coral is used as text (stat-chip hot value, upward-trend arrow); Red fills the hottest bar in a bar chart. Two shades of the same meaning, chosen per surface (text vs. fill) for contrast.
- **Cold Deep Blue** (`#1565c0`) and **Sky Blue** (`#29b6f6`): bar-chart markers. Deep Blue flags the current month/day specifically (a temporal marker, not a temperature judgment); Sky Blue is the default, unremarkable bar fill. "Cold" as a *value* judgment reuses Beacon Cyan instead (see Primary).
- **Trend Green** (`#66bb6a`): the downward-trend arrow only.
- **Slate Grey** (`#90a4ae`): the "no change" trend indicator - the one deliberately unremarkable semantic color.
- **Compare Amber** (`#ffca28`) and **Compare Rose** (`#ef9a9a`): a fixed categorical pair used only in the 3-year comparison chart, alongside Beacon Cyan for the current year. This triplet is a closed set - never used for anything but year-over-year comparison.

### Named Rules
**The One Meaning Rule.** Semantic colors never swap roles: red/orange always means hot or rising, blue always means cold or current-period, lime always means average, grey always means unchanged. A future chart reusing these hues must reuse their meaning.

**The Alpha-Overlay Rule.** Structural surfaces are expressed as alpha overlays rather than new solid colors, so they always sit correctly on the gradient beneath them: low-alpha white or Beacon Cyan to raise a surface (chip backgrounds, hover states, chart fills - e.g. `rgba(255,255,255,0.06)`, `rgba(79,195,247,0.15)`), low-alpha black to recess one (the breadcrumb bar's `rgba(0,0,0,0.2)`, reading as a shallow sunken strip beneath the header).

## Typography

**Body Font:** 'Segoe UI' (with `system-ui, sans-serif` fallback) - the only family in the system; there is no separate display face.

**Character:** Small, quiet, and numeric-first. Prose almost never appears above 0.9rem; the type system exists to label and tabulate, not to make a statement.

### Hierarchy
- **Title** (600, 1.2rem): the card's own name (`<h2 id="card-title">`) - in Pure White, the only large text in the system.
- **Metric** (700, 1rem): the bold readout inside a stat chip (e.g. "14.5 °C"). The heaviest weight in the system, reserved for the one number the chip exists to show.
- **Body** (400, 0.85rem): table cells, breadcrumb current-label text.
- **Label** (400, 0.7–0.82rem, uppercase, 0.05em tracking where used on stat-chip labels; 1.6 line-height on multi-line header metadata): axis ticks, tab labels, chip labels, header metadata.
- **Caption** (500, 0.9rem, centered): the `.chart-title` above every chart (e.g. "Température Moyenne par Mois"). One step larger and heavier than Label so a chart's own heading doesn't compete with the axis ticks beneath it.

### Named Rules
**The One Bold Rule.** Weight 700 exists for exactly one job - the metric value inside a stat chip. Headings use 600, nothing else goes above 400.

## Layout

A single vertically stacked card: header → optional breadcrumb (drill-down only) → optional tab bar (hidden during drill-down) → content. Content itself stacks a wrapping stats row (`stats-bar`, `flex-wrap`) above the active tab's table or chart.

Spacing is a tight, literal 4px-stepped scale (4 / 8 / 12 / 16 / 20px) - no 8-only scale; the 4px and 12px steps do real work (icon gaps, chip internal gaps) that an 8-only scale would miss. Header and content share a 20px horizontal margin; vertical rhythm is denser (12–16px).

There are no explicit breakpoints. The header and stats-bar rely on `flex-wrap` to reflow at whatever width Home Assistant's dashboard grid gives the card; charts are `responsive: true, maintainAspectRatio: false` inside a fixed-height (`180–220px`) wrapper rather than a fluid aspect ratio.

## Elevation & Depth

One elevation level only: the card itself floats off the Home Assistant dashboard on a single soft shadow (`0 8px 32px rgba(0,0,0,0.5)`). Everything inside the card is flat - internal regions (header, breadcrumb, tabs) separate from each other with a 1px white hairline at 7% opacity, never with a shadow. Depth inside the card is communicated by surface tint (a slightly lighter translucent white fill, e.g. chip backgrounds at 6–10% opacity) rather than by elevation.

### Shadow Vocabulary
- **Card lift** (`box-shadow: 0 8px 32px rgba(0,0,0,0.5)`): the only shadow in the system. Use on the outermost card container only.

### Named Rules
**The Flat Interior Rule.** No shadow ever appears inside the card. A new internal panel separates with a hairline border or a tint change, never a shadow - the card has exactly one elevation level.

## Shapes

Three corner sizes cover everything: 12px on the outer card (`xl`), 6–8px on controls and containers (`md`/`lg`: year-select, breadcrumb-back, stat-chip, canvas corners), and ~3–4px on chart bar columns (`sm`). Text-only controls (the month drill-down button) carry no radius at all - they read as links, not buttons. Borders are rare and always a low-alpha white or Beacon Cyan tint, never a solid neutral grey.

## Components

### Stat Chip
- **Shape:** 8px radius (`{rounded.lg}`), 7px/12px padding.
- **Default:** `rgba(255,255,255,0.06)` background, 10% white border, label in Pale Sky (uppercase, 0.05em tracking), value in Pure White at weight 700.
- **Hot variant:** value color becomes Hot Coral.
- **Cold variant:** value color becomes Beacon Cyan.

### Tabs
- **Style:** flat text labels in Pale Sky, 10px/16px padding, 2px transparent bottom border.
- **Hover:** label brightens to Frost.
- **Active:** label and 2px bottom border both switch to Beacon Cyan, weight 600.

### Breadcrumb
- Appears only inside a monthly drill-down, replacing the tab bar.
- **Back button:** Beacon Cyan text on a 15%-alpha cyan fill, 6px radius, darkens to 30%-alpha on hover.
- **Separator / current label:** Slate-toned `›` separator, current label in Frost at weight 500.

### Data Table
- **Header:** 12%-alpha Beacon Cyan background, Beacon Cyan text, uppercase labels, sortable columns show a dimmed `↕` that brightens and orients (`▲`/`▼`) once sorted.
- **Rows:** no vertical rules; a 5%-alpha white hairline separates rows, the last row has none. Row hover tints the whole row to 4%-alpha white.
- **Leading column:** right-aligned, Pale Sky, used for a row index or date.
- **Trend cell:** a colored icon only - red ▲ for rising, green ▼ for falling, grey = for unchanged - never a bare number.

### Charts (Chart.js)
- Canvas corners are rounded 8px; the chart itself stays fully flat (no card/shadow around it, just a title in Pale Sky above a fixed-height wrapper).
- Bar fills use the semantic palette (Hot Red for the period's max, Cold Deep Blue for the current period, Sky Blue otherwise); value labels print in Pure White directly above each bar.
- Line charts always separate Max/Avg/Min into Beacon Cyan (max, with a translucent cyan fill to the average), Reactor Lime (avg, no fill), Beacon Cyan again at lower opacity (min, filling down to average) - the lime line is the only series that never gets a fill.
- Axis ticks and gridlines are Pale Sky text on near-invisible (5–7%-alpha) white gridlines.

### Settings
- A fifth tab (`⚙️ Paramètres`), annual view only - hidden during drill-down like every other tab.
- Info rows pair a Label-style key (Pale Sky, uppercase) with a Frost Bright value, separated from the action area by a single hairline (`.settings-divider`), per the Flat Interior Rule.
- **Primary action button** reuses the Breadcrumb back-button's exact visual language (Beacon Cyan text on a 15%-alpha cyan fill, 6px radius, 30%-alpha on hover) rather than inventing a new button style - the system's one "button" treatment, now used for a second real action.
- Action feedback is a short status line below the button: Trend Green for success, Hot Coral for failure - reusing the existing trend-color vocabulary instead of introducing new semantic colors for success/error.

### Loading / Empty States
- **Loading:** a 22px spinning ring (Beacon Cyan arc on a 20%-alpha cyan track, 0.8s linear spin) beside "Chargement…" in Pale Sky.
- **Empty:** a centered emoji icon, a Frost-toned title, and a Pale Sky explanatory line - never a bare blank panel.

## Do's and Don'ts

### Do:
- **Do** keep Reactor Lime exclusive to average/trend lines - introducing it elsewhere breaks the one visual cue users have for "this is the average."
- **Do** express new surfaces (chip backgrounds, hover fills, dividers) as alpha overlays of white or Beacon Cyan rather than new solid neutrals.
- **Do** keep every shadow at the card's outer boundary; new internal components use a hairline border or a tint change for separation, never a shadow.
- **Do** reserve weight 700 for the single numeric readout a component exists to show.

### Don't:
- **Don't** introduce a second font family - the system has deliberately stayed to one.
- **Don't** reuse Cold Deep Blue (`#1565c0`) to mean "cold" - it marks the current time period; "cold" reuses Beacon Cyan.
- **Don't** add a drop shadow to any element other than the outer card container.
- **Don't** use the Compare Amber/Rose pair outside the year-over-year comparison chart - it is a closed categorical set, not a general-purpose accent duo.
