# LWC Studio — Visual Playground for TradingView Lightweight Charts™

> Working name: **LWC Studio** (rename freely, but do NOT put "TradingView" in the product name or domain — it is their trademark).
> Audience of this document: you, Claude Code. It is both the product spec and your working instructions.

---

## 0. How you should work (read first)

1. **Read this whole file before doing anything.** Then reply with:
   - an implementation plan (architecture, folder structure, milestone breakdown),
   - every dependency you intend to add, each with a one-line justification,
   - open questions / anything in this spec you think is wrong or risky.
   **Wait for my approval before writing code.**
2. **Source of truth for the library API** is `node_modules/lightweight-charts/dist/typings.d.ts` of the installed version — not your memory, not old blog posts. Before you start, install the official agent skill from TradingView:
   ```bash
   npx skills add tradingview/lightweight-charts --skill lightweight-charts
   ```
   and follow its v5 conventions.
3. **Use the v5 API only.** These are v3/v4 patterns and are forbidden in both the app and the generated code:
   - `chart.addLineSeries()`, `chart.addCandlestickSeries()`, etc. → use `chart.addSeries(LineSeries, options, paneIndex)`
   - `series.setMarkers()` → use `createSeriesMarkers(series, markers)`
   - `watermark` inside chart options → use `createTextWatermark(pane, options)` / image watermark plugin
4. Work **milestone by milestone** (section 10). After each milestone:
   - run lint, typecheck, unit tests and e2e tests — all green,
   - take Playwright screenshots of the app and look at them yourself to verify the UI,
   - commit with a clear message,
   - update `PROGRESS.md` (what's done, what's next, known issues).
5. Create and maintain a `CLAUDE.md` in the repo with: commands (dev, build, test, e2e, lint), architecture summary, conventions, and "how to add a new option to the registry".
6. Ask me before adding any dependency heavier than ~30 KB gzipped that isn't listed in section 8.
7. Prefer boring, readable code. No clever abstractions without a reason. TypeScript `strict: true`, no `any` unless justified in a comment.

---

## 1. Product summary

An open-source, **client-only** web app where anyone can:

1. **See** a live Lightweight Charts™ chart,
2. **Customize** every option visually (colors, grid, crosshair, scales, series, panes, markers…),
3. **Export** clean, idiomatic, copy-paste-ready code for the exact chart they built (Vanilla HTML, ES module, TypeScript, React, JSON options).

There is no such tool today. Developers currently tweak options by trial and error in CodePen/JSFiddle, often with outdated v3/v4 snippets. LWC Studio should become the default place to design a Lightweight Charts™ chart — and a learning tool: watching the code change while you move a slider teaches the API.

**Non-negotiables**
- 100% static site, no backend, no accounts, no tracking.
- The exported code must run and must reproduce exactly what the preview shows (proven by tests — section 7).
- Exported code contains **only non-default options** and **only the imports it uses**.

**Non-goals (v1)**: drawing tools, a technical-indicator math library, user accounts/cloud saves, TradingView Advanced Charts / Trading Platform (proprietary, different product).

---

## 2. Layout & UX

Three panels on desktop:

```
┌──────────────┬───────────────────────────────┬──────────────────┐
│  CONTROLS    │  PREVIEW                      │  CODE            │
│  (accordion) │  toolbar: size presets, fit,  │  tabs: HTML │ JS │
│  + search    │  reset view, PNG, theme       │  TS │ React │ JSON│
│              │                               │  copy / download │
│              │       live chart              │  open in CodePen │
│              │                               │  / StackBlitz    │
└──────────────┴───────────────────────────────┴──────────────────┘
```

- Panels are resizable; code panel is collapsible (can dock right or bottom).
- On mobile (< 900 px): tabs **Controls / Preview / Code**.
- App has its own light/dark theme, independent from the chart's theme.

**Control sections (accordion, in this order)**
1. Presets
2. Data
3. Series & Panes
4. Layout (background solid/vertical gradient, text color, font size, font family, attribution logo, pane separators)
5. Grid
6. Crosshair
7. Price scales (right, left, overlay scales)
8. Time scale
9. Interaction (handleScroll, handleScale, kineticScroll, tracking mode)
10. Localization & formatters
11. Markers & price lines
12. Watermark
13. Advanced (everything else in `ChartOptions` that doesn't fit above, e.g. conflation, `hoveredSeriesOnTop`, `defaultVisiblePriceScaleId`)

**Every control has**
- label + tooltip (description pulled from the typings' JSDoc),
- link to the official API docs for that exact property,
- the library default shown as a hint,
- a "modified" dot when it differs from the default,
- a per-field reset button (and reset-section, reset-all).

**Global UX**
- Search box that filters controls by name/path/description (e.g. typing "border" shows every border color).
- "Show modified only" toggle.
- Undo/redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z) for every change.
- Live updates while dragging sliders/color pickers (throttle to `requestAnimationFrame`).
- When an option changes, the corresponding lines in the code panel briefly highlight. (This is the "learn by watching" feature — important.)
- Stretch goal: hovering a control highlights its line in the code; clicking a line in the code scrolls to its control.
- Stretch goal: Ctrl/Cmd+K command palette to jump to any option.

**Color control**: accepts hex (3/6/8 digits), `rgb()`, `rgba()`, named colors; alpha slider; swatches from the current preset; EyeDropper API where supported. Output the color in the same format the user typed.

---

## 3. Core architecture: the config is the product

Everything flows from one serializable object. The UI edits it, the preview renders it, the code generators read it.

```ts
interface StudioConfig {
  version: 1;                         // config schema version, for migrations
  libVersion: string;                 // lightweight-charts version this config targets
  chartKind: 'time';                  // later: 'yieldCurve' | 'options' (price-based axis)
  chart: DeepPartial<ChartOptions>;   // ONLY values that differ from library defaults
  panes: PaneConfig[];                // index 0 is the main pane
  series: SeriesConfig[];
  watermarks: WatermarkConfig[];      // per pane
  dataSources: Record<string, DataSourceConfig>;
}

interface PaneConfig { id: string; stretchFactor?: number; }

interface SeriesConfig {
  id: string;
  type: 'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram';
  paneIndex: number;
  options: DeepPartial<SeriesOptionsMap[keyof SeriesOptionsMap]>; // only non-defaults
  dataSourceId: string;
  markers: SeriesMarker<Time>[];
  priceLines: Partial<PriceLineOptions>[];
}

type DataSourceConfig =
  | { kind: 'binance'; symbol: 'BTCUSDT'; interval: BinanceInterval; limit: number }   // v1: the only raw source
  | { kind: 'derived'; from: string; transform: 'closeToLine' | 'volumeHistogram' };  // e.g. Line/Area from close, volume histogram

type BinanceInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';
```

**Data in v1 = BTC/USDT from Binance only.** No generators, no CSV/JSON import. Keep the data layer behind a small interface (`fetchCandles(source) → CandlestickData[]`) so other sources can be added later without touching the rest of the app. See section 6 → Data for details.

Rules:
- **Defaults come from the library at runtime, not from hand-written constants.** On startup, create a hidden chart, read `chart.options()`, add one series of each type and read `series.options()`, then destroy it. Cache per `libVersion`. This keeps the app correct when the library is upgraded.
- `diff(defaults, current)` → the minimal `DeepPartial` that goes into the config and into the exported code.
- Validate every config with a schema (zod) at the boundaries: URL import, JSON import, localStorage restore. Invalid parts are dropped with a visible warning, never crash.
- `migrations/` folder: `migrate(config)` upgrades old `version`s so old share links keep working forever.

### 3.1 Option registry (drives the UI)

A typed table of metadata, one entry per option path:

```ts
interface OptionMeta {
  path: string;                      // e.g. 'grid.vertLines.color' or 'series:Area.topColor'
  section: SectionId;
  control: 'color' | 'number' | 'slider' | 'boolean' | 'enum' | 'text' | 'margins' | 'formatter';
  min?: number; max?: number; step?: number;
  enumRef?: 'LineStyle' | 'LineType' | 'CrosshairMode' | 'PriceScaleMode' | 'ColorType'
          | 'LastPriceAnimationMode' | 'PriceLineSource' | 'TrackingModeExitMode' | string;
  label: string;
  description: string;               // from typings JSDoc
  docsUrl: string;                   // https://tradingview.github.io/lightweight-charts/docs/api/interfaces/<Interface>#<prop>
  dependsOn?: { path: string; equals: unknown };  // e.g. gradient colors only when background.type is VerticalGradient
}
```

- Write `scripts/extract-options.ts` using the TypeScript compiler API to parse `typings.d.ts` and produce `src/registry/generated/options.json` (paths, types, JSDoc descriptions, `@defaultValue` tags, owning interface for the docs URL).
- The hand-curated registry adds UI-only info (section, control type, min/max, label).
- A unit test fails if the registry references a path that doesn't exist in the typings. A second test prints (does not fail) the list of typings options not yet covered by the registry — that's our coverage report and a good-first-issue list for contributors.

### 3.2 Function-valued options

Some options are functions (`localization.priceFormatter`, `localization.timeFormatter`, `timeScale.tickMarkFormatter`, custom `priceFormat`). They can't live in JSON.
- Offer **formatter presets** stored as data, e.g. `{ preset: 'currency', currency: 'USD', locale: 'en-US' }`, `{ preset: 'compact' }` (1.2K, 3.4M), `{ preset: 'percent', decimals: 2 }`, `{ preset: 'dateFormat', pattern: ... }`. The preview builds the function; the code generator emits readable function code.
- Optional "custom formatter" textarea for power users. **Security:** custom code is only ever executed when the user typed it in this browser session. It is **never** included in share links and never executed from URL/JSON imports without an explicit "This config contains custom code. Run it?" confirmation.

---

## 4. Live preview engine

`ChartController` (plain TS class, no React inside) owns the chart instance:

- `mount(container)`, `apply(next: StudioConfig, prev: StudioConfig)`, `destroy()`.
- `apply` diffs and makes the minimal calls: `chart.applyOptions(...)`, `series.applyOptions(...)`, `series.setData(...)` only when data changed, remove + re-add only when a series' `type` or `paneIndex` changed, `markersPlugin.setMarkers(...)`, price line create/remove, watermark plugin updates, pane stretch factors.
- The chart instance survives edits: no flicker, visible range preserved where possible.
- `autoSize: true` in the preview. Toolbar size presets: Fill, 1200×600, 800×400, 600×300, Mobile 375×300 — plus drag-to-resize. (Size is a preview concern; export uses `autoSize` or explicit width/height depending on a codegen setting.)
- React integration: a thin `<Preview />` component that creates the controller in `useEffect` and destroys it in cleanup (must survive React StrictMode double-mount).
- Toolbar: fit content, reset view, **download PNG** via `chart.takeScreenshot()`.

---

## 5. Code generation

Pure functions: `generate(config, target, settings) → { files: { name: string; content: string }[] }`. No DOM access, fully unit-testable.

**Targets (MVP)**
1. **Vanilla HTML** — one self-contained file using the standalone CDN build pinned to the exact version (`https://unpkg.com/lightweight-charts@<libVersion>/dist/lightweight-charts.standalone.production.js`) and the `LightweightCharts` global. Must work by double-clicking the file.
2. **ES module (JS)** — `import { createChart, CandlestickSeries, LineStyle } from 'lightweight-charts'`.
3. **TypeScript** — same, typed.
4. **React (TSX)** — function component: `useRef` container, chart created in `useEffect`, `chart.remove()` in cleanup, `autoSize: true`, data passed via props, series updated when props change.
5. **JSON** — just the options objects (chart + each series), for people who already have their own setup.

**Later targets**: Vue 3 SFC, Svelte, lightweight-charts-python.

**Code quality rules**
- Only non-default options. Only used imports.
- Use enum names, never magic numbers: `LineStyle.Dashed`, `CrosshairMode.Magnet`, `PriceScaleMode.Logarithmic`, `ColorType.Solid`.
- Preserve color strings exactly as the user wrote them.
- Format with Prettier (standalone build, lazy-loaded).
- Comments: one short comment per logical block at most. No noise.
- Data in the exported code: by default the code fetches BTCUSDT klines from Binance itself (same endpoint, interval and limit as the preview) and maps them to Lightweight Charts™ data — so the exported file shows real data out of the box. Keep that fetch + mapping as one small, clearly named function (`loadCandles()`) so users can swap in their own data source easily. Optional setting: "inline snapshot" (embeds the currently loaded candles as a JSON array; warn above ~1,000 points).
- Codegen settings (small gear menu): data mode (`fetch from Binance` | `inline snapshot`), sizing (`autoSize` | fixed width/height), semicolons, quotes.
- Attribution: `layout.attributionLogo` defaults to `true`. If the user turns it off, show an inline notice: the Lightweight Charts™ license (Apache-2.0 + NOTICE) requires attributing TradingView, e.g. a visible link to tradingview.com elsewhere on their page.

**Code panel actions**: copy, download (single file, or `.zip` via JSZip for multi-file targets), "Open in CodePen" (prefill POST API), "Open in StackBlitz" (`@stackblitz/sdk`).

---

## 6. Feature list

### MVP
- **Series**: Candlestick, Bar, Line, Area, Baseline, Histogram. Add / remove / duplicate / reorder / hide. Assign to pane and to price scale (`right`, `left`, or a custom overlay `priceScaleId` with its own `scaleMargins`).
- **Panes**: add / remove panes, stretch factor, separator color / hover color / resize toggle.
- **"Add volume" one-click helper**: histogram series derived from the OHLC source, colored by up/down, either as an overlay at the bottom (`scaleMargins: { top: 0.8, bottom: 0 }`) or in its own pane — user picks.
- **All chart option groups** from section 2, plus all series options per type (colors, line width/style/type, point markers, `lastValueVisible`, `priceLineVisible` and price line styling, `title`, `priceFormat` (price / volume / percent, precision, minMove), baseline value, etc.).
- **Markers editor**: table of markers per series (time, position `aboveBar`/`belowBar`/`inBar`, shape `circle`/`square`/`arrowUp`/`arrowDown`, color, text, size) + "add random markers" helper. Uses `createSeriesMarkers`.
- **Price lines editor** per series (`series.createPriceLine`).
- **Text watermark** per pane (`createTextWatermark`).
- **Data — BTC/USDT from Binance (the only source in v1)**:
  - Endpoint: `GET /api/v3/klines?symbol=BTCUSDT&interval=<interval>&limit=<limit>`. Public, no API key, callable from the browser. Try `https://data-api.binance.vision` first (Binance's public market-data-only domain), fall back to `https://api.binance.com`.
  - Controls in the Data section: interval (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`, `1w`, default `1h`), number of candles (`limit`, 50–1000, default 500), a refresh button, and "last loaded at …".
  - Mapping: each kline is an array `[openTime(ms), open, high, low, close, volume, closeTime, …]` with prices as strings → `{ time: Math.floor(openTime / 1000) as UTCTimestamp, open: +open, high: +high, low: +low, close: +close }`; volume kept for the volume helper. Line/Area/Baseline series use `close` as `value` (derived source).
  - For intraday intervals, suggest (don't force) `timeScale.timeVisible: true` with a one-click hint.
  - **Offline fallback**: ship a bundled snapshot (`src/data/btcusdt-1h-snapshot.json`, ~500 candles) used when both Binance hosts fail (network error, geo-block, rate limit). Show a small, non-blocking banner: "Live Binance data unavailable — showing a saved snapshot." The app must never show an empty chart because of the network.
  - Cache responses in memory per `(interval, limit)` so toggling back and forth doesn't refetch. Don't refetch on every option change — only when interval/limit changes or the user presses refresh.
  - v1.1: live updates via the Binance kline WebSocket (`wss://data-stream.binance.vision/ws/btcusdt@kline_<interval>`) using `series.update()`, behind a "Live" toggle.
- **Presets gallery** (one click applies the full look): "TradingView Dark", "TradingView Light", "Minimal", "Terminal", "Pastel", "High contrast (accessible)". Users can save their own presets (localStorage), and export / import a config as JSON.
- **Share link**: config compressed with lz-string into the URL hash. Data is shared only as `{ symbol, interval, limit }` (never the candles themselves), so links stay short; the recipient's browser fetches fresh candles. Warn if the URL exceeds ~8,000 characters.
- **Persistence**: last session auto-restored from localStorage.
- **PNG export** of the chart.

### v1.1+
- Official TradingView plugin packages (`@tradingview/lwc-plugin-*`, e.g. image watermark, vertical line) as optional extras — check the repo for the current list.
- Chart kinds: yield curve chart and price-based (options) chart.
- More data sources: other Binance symbols (symbol picker), live WebSocket updates, CSV/JSON import with column mapping, seeded sample-data generators.
- More codegen targets (Vue, Svelte, Python).
- Embed mode (`?embed=1`) to show a read-only chart + code in blog posts.

---

## 7. Testing — this is what makes the tool trustworthy

0. **Tests never hit the real Binance API.** Unit tests mock `fetch`; Playwright intercepts both Binance hosts and serves the bundled snapshot. One separate, optional smoke test (`npm run test:live`, not in CI) checks the real endpoint still answers in the expected shape.
1. **Unit (Vitest)**: diff/merge, migrations, schema validation, Binance kline mapping (string → number, ms → seconds), host fallback order and snapshot fallback, every code generator (snapshot tests on a set of fixture configs in `tests/fixtures/`).
2. **Round-trip e2e (Playwright) — the most important test.** For each fixture config:
   - generate the Vanilla HTML,
   - load it in a headless browser (intercept the unpkg request and serve `lightweight-charts` from `node_modules`, and intercept Binance and serve the snapshot, so CI works offline),
   - capture the chart instance with `page.addInitScript` by wrapping `LightweightCharts.createChart` — **no test hooks in the generated code**,
   - assert: zero console errors/warnings, and `chart.options()` and every `series.options()` deep-equal what the app's preview produces for the same config.
3. **Typecheck test**: write the generated TS and React outputs to a temp dir and run `tsc --noEmit --strict` against the real `lightweight-charts` types.
4. **Fuzz (fast-check)**: random valid configs built from the registry → generate → typecheck + round-trip a sample of them.
5. **App e2e**: change a few controls, verify preview + code update; share link restores identical state; undo/redo works; import/export JSON works.
6. **Visual check**: Playwright screenshots of the main states; you look at them after each milestone.

CI (GitHub Actions): lint, typecheck, unit, e2e, build, bundle-size check — on every PR.

---

## 8. Tech stack

- **Vite + React + TypeScript (strict)**
- **lightweight-charts**: latest v5 (5.3.0 at the time of writing). Pin the exact version; show it in the UI footer. Upgrading the library = bump version, run `extract-options`, run tests.
- **State**: Zustand + immer, `zundo` for undo/redo.
- **UI**: Tailwind CSS + Radix UI primitives (or shadcn/ui). Accessible by default.
- **Color picker**: react-colorful.
- **Validation**: zod.
- **Share links**: lz-string.
- **Code**: prettier/standalone (lazy), Shiki or prism-react-renderer for highlighting (lazy), JSZip (lazy), @stackblitz/sdk (lazy).
- **Tests**: Vitest, Playwright, fast-check.
- **Deploy**: static — GitHub Pages or Cloudflare Pages, via GitHub Actions.

**Performance budget**: initial JS ≤ 250 KB gzipped (lazy chunks excluded). Time to interactive chart < 1.5 s on a mid-range laptop. Lighthouse performance & accessibility ≥ 90.

Suggested structure (adjust in your plan if you have a better idea):
```
src/
  app/            layout, panels, theme
  config/         types.ts, runtimeDefaults.ts, diff.ts, schema.ts, migrations/, share.ts
  registry/       chart.ts, series/*.ts, enums.ts, generated/options.json
  preview/        ChartController.ts, Preview.tsx, formatters.ts
  codegen/        index.ts, emit/ (values, enums, imports), targets/ (html, esm, ts, react, json)
  data/           binance.ts (fetch + host fallback + cache), mapKlines.ts, derive.ts, btcusdt-1h-snapshot.json
  presets/        *.json
  ui/controls/    ColorControl, NumberControl, SliderControl, EnumControl, ToggleControl, MarginsControl, FormatterControl
scripts/          extract-options.ts
tests/            unit/, e2e/, fixtures/
```

---

## 9. Open-source & legal hygiene

- License for this project: **MIT**. (Lightweight Charts™ itself is Apache-2.0 — a normal dependency.)
- The preview chart keeps TradingView's attribution logo on by default. Add an "About / Licenses" dialog containing the Lightweight Charts™ NOTICE text and a link to tradingview.com.
- README footer and About dialog: *"LWC Studio is an independent project and is not affiliated with or endorsed by TradingView. Lightweight Charts™ is a trademark of TradingView, Inc."*
- `README.md`: one-sentence pitch, animated GIF of the workflow, live demo link, feature list, quick start, "How to add an option to the registry", roadmap.
- `CONTRIBUTING.md`, issue templates (bug / feature / missing option), PR template.
- Label good-first-issues from the registry coverage report.

---

## 10. Milestones

Build a thin vertical slice first, then widen it.

- **M0 — Setup**: scaffold, strict TS, lint/format, Vitest, Playwright, CI, `CLAUDE.md`, `PROGRESS.md`, install the TradingView agent skill.
- **M1 — Vertical slice (end to end)**: config types, runtime defaults, diff, `ChartController`, one candlestick series with BTCUSDT 1h data from Binance (with snapshot fallback), ~5 controls (background, text color, grid line colors, crosshair mode), Vanilla HTML codegen, **round-trip e2e test passing**. Nothing else until this works.
- **M2 — Registry**: `extract-options` script, registry for all chart options, generic control components, search, show-modified, reset field/section/all, docs links & tooltips.
- **M3 — Series & panes**: all 6 series types, multiple series, panes, price scale assignment, all series options, volume helper.
- **M4 — Codegen targets**: ESM, TS, React, JSON; Prettier; highlighting; changed-line highlight; copy / download / CodePen / StackBlitz; typecheck tests; codegen settings menu.
- **M5 — Data controls & annotations**: Binance interval/limit controls, refresh, caching, fallback banner; markers editor, price lines editor, text watermark, formatter presets.
- **M6 — Persistence & sharing**: presets gallery, user presets, JSON import/export, share links + migrations, localStorage session, undo/redo, PNG export.
- **M7 — Polish & launch**: mobile layout, keyboard & screen-reader pass, empty/error states, first-visit hints, performance budget, fuzz tests, README + GIF, deploy.

## 11. Definition of done (v1)

- Any config built in the UI exports to Vanilla HTML that reproduces the preview exactly (round-trip tests green for all fixtures + fuzz sample).
- TS and React exports typecheck under `--strict`.
- Zero console errors in the app and in exported code.
- Exported code has only non-default options and only used imports, uses v5 APIs only.
- Share link → identical state, including after a config `version` migration.
- Works in latest Chrome, Firefox, Safari; usable on a phone.
- Lighthouse performance & accessibility ≥ 90; bundle budget met.
- Deployed, README live, CI green.
