# Progress

Milestones follow `docs/SPEC.md` §10 with the changes in `docs/DECISIONS.md`.

| Milestone                            | Status |
| ------------------------------------ | ------ |
| M0: Setup                            | Done   |
| M1: Vertical slice + round-trip test | Done   |
| M2: Registry, controls, undo/redo    | Done   |
| M3: Series & panes                   | Done   |
| M4: Codegen targets, highlighting    | Done   |
| M5: Data controls & annotations      | Done   |
| M6: Persistence & sharing            | Done   |
| M7: Polish & launch                  | Next   |

## M0: Setup (done)

- Vite 8 + React 19 + TypeScript 6.0.3 (strict, erasable syntax, `.ts` import extensions).
- Tailwind CSS 4 via `@tailwindcss/vite`.
- ESLint 10 (typescript-eslint strict + stylistic, type-checked; react-hooks 7) and Prettier 3.
- Vitest 5 with three projects: `unit` (node), `browser` (Chromium via `@vitest/browser-playwright`)
  and `live` (real Binance, manual only).
- Playwright 1.65 e2e against a fresh production build.
- `scripts/check-bundle.ts`, which enforces the 250 KB gzipped budget on initial JS (Vite manifest,
  lazy chunks excluded).
- CI on GitHub Actions: lint, format, typecheck, unit + browser tests, build, bundle budget, e2e.
  Pushes to `main` deploy to GitHub Pages.
- TradingView's `lightweight-charts` agent skill installed in `.claude/skills/` (pinned in
  `skills-lock.json`).
- `CLAUDE.md`, `docs/SPEC.md` (verbatim), `docs/DECISIONS.md`, MIT `LICENSE`.

## M1: Vertical slice (done)

- **Config:** `StudioConfig` types, runtime defaults read from a hidden chart (chart, every series
  type, price scales, price lines, pane stretch factors), `normalizeConfig`/`diffAgainst` so the
  config only holds non-default values, `ChartPlan` (memoized per config).
- **Preview:** `ChartController` makes the smallest set of library calls per change and rebuilds
  only when the library can't change something in place (undefined defaults, creation-only
  options). Options are cloned at the library boundary because the config is frozen.
- **Data:** BTCUSDT klines from `data-api.binance.vision`, then `api.binance.com`, 4 s timeout per
  host, then the bundled 1000-candle snapshot (lazy chunk). Loaded windows are kept in a store, and
  derived arrays are cached so option edits never re-set data.
- **UI:** three panels (options, preview, code), five controls (background, text color, both grid
  line colors, crosshair mode) with modified dot, docs link, default in the tooltip and per-field
  reset. Colors are stored exactly as typed. Light/dark app theme follows the system.
- **Codegen:** Vanilla HTML from a line model (each line tagged with option paths). Output is a
  Prettier fixed point (asserted for every fixture with three settings variants), enum names
  instead of numbers, only used imports.
- **Tests:** 43 unit, 20 browser, 10 e2e, plus `npm run test:live`. The round-trip e2e test loads
  each fixture in the app, runs the exported HTML in a fresh page on a fake origin (unpkg and
  Binance served locally, every other request blocked) and compares the full chart snapshot:
  options, price scales, series options and data. It already caught one real bug (main pane
  stretch factor).

## M2: Registry, controls, undo/redo (done)

- **Generated registry:** `scripts/extract-options.ts` walks the typings with the TS 6 compiler
  API: 295 chart and series options with declaring interface, JSDoc, `@defaultValue` and type.
- **Curated registry:** 106 chart options in eight sections (Layout, Grid, Crosshair, Price
  scales, Time scale, Interaction, Localization, Advanced), each with a fitting control. The rest
  are excluded with a reason (sizing is an export setting; formatters come in M5). The registry
  test fails on any uncovered or unknown path.
- **Controls:** color (picker with alpha, swatches from the chart, eyedropper, keeps the typed
  format), number with optional slider, toggle, enum and literal selects, text with suggestions
  (locales are validated), solid/gradient background. Each row has the modified dot, a tooltip
  with description, default and path, the docs link, and a reset.
- **Panel:** search over label, group, section, path and description; "modified only"; section
  and global resets; Radix accordion.
- **Undo/redo:** zundo on the config, Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z (text fields keep native
  undo), toolbar buttons. Edits within 400 ms (a drag, typing) are one step.
- **Property test:** random edit sequences from the registry, checked against a fresh mount.
  It found four library quirks (see `docs/DECISIONS.md`), now handled with rebuild rules, whole
  groups and a store constraint.
- **Preview:** keeps zoom and scroll across edits, but opens on the latest bars when the data
  changes, as the exported page does.
- **Tests:** 56 unit, 24 browser, 16 e2e. A fourth round-trip fixture (`kitchen-sink`) sets
  options from every section.

## M3: Series & panes (done)

- **Series:** all six types. Add, duplicate, remove, reorder within a pane, hide, change type
  (options the new type also has are kept). Each series is a card with its type, pane and price
  scale, then its options in groups.
- **Series registry:** `src/registry/series.ts` curates 63 series options (Candlestick 23, Bar
  19, Line 28, Area 32, Baseline 35, Histogram 17), including `priceFormat` (type, precision,
  minimum move) and the baseline value. The registry test covers every option of every type in
  the typings, or says why it's left out.
- **Panes:** a series moves to another pane or to a new one; a pane goes away with its last
  series, as in the library. Pane heights (stretch factors) and pane removal in the panel.
- **Price scales:** right, left, or an overlay scale per pane with its own margins, mode and
  inversion. Overlay settings move with a series to a new pane when nothing else uses them.
- **Volume helper:** "Add volume" puts histogram bars under the price (an overlay in the bottom
  fifth) or in their own pane. The bars take each candle's direction color, and the up/down
  colors are editable. The export maps candles with `toVolumeData` functions.
- **Codegen:** series in other panes get their pane index, overlay settings go through
  `series.priceScale().applyOptions()`, and variables are named after the series type
  (`volumeSeries` for volume bars).
- **Preview:** keeps zoom and scroll while the bars stay the same (a volume color, a series type,
  a new pane). New bars open on the latest bars, also when they arrive after a loading pause.
- **Property test:** now also adds, removes, duplicates, moves and retypes series, moves them
  between panes and scales, and edits overlay scales, pane heights and volume colors. It caught
  the creation-only Candlestick colors and the auto-scale reset (see `docs/DECISIONS.md`).
  `VITE_PROPERTY_RUNS=5000 npm test` runs it longer.
- **Tests:** 77 unit, 43 browser, 23 e2e. Two new round-trip fixtures: `series-types` (every type,
  three panes, left and overlay scales) and `volume` (overlay and pane volume, custom colors, a
  log overlay).

## M4: Codegen targets, highlighting (done)

- **Targets:** Vanilla HTML, ES module, TypeScript, React (TSX) and JSON, all from one line model
  (`src/codegen/emit/`). React creates the chart in an effect, removes it on cleanup and updates
  the series when the `candles` prop changes; `App` and `loadCandles()` make the file run on its
  own. JSON has the chart, series (type, pane, options, overlay scale) and pane heights.
- **Export fixes:** series are created pane by pane (the library clamps the pane index), pane
  heights go through `series.getPane()`, and a chart without series isn't assigned to an unused
  variable.
- **Code panel:** tabs, lazy Prism highlighting (light and dark), line numbers, copy, download of
  the file or a Vite project (zip), "Open in" StackBlitz and CodePen, and a settings menu (fetch
  or embed the loaded candles, autoSize or fixed size, semicolons, quotes).
- **Learn by watching:** lines an edit changes flash and scroll into view. Hovering a control
  highlights its lines; hovering a line highlights its control; clicking a line opens its control.
- **Tests:**
  - Every target × fixture is snapshotted and checked to be a Prettier fixed point with five
    settings variants (including embedded candles); every option a fixture sets tags a line.
  - Every fixture's TS and React project type-checks with TypeScript 6 and 7 (strict, plus
    `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`).
  - The round trip now also runs each fixture's ES module project (through an import map), an
    embedded-candles export, and six fuzzed configs built from random store edits.
  - Two new fixtures: `pane-order` (series listed out of pane order) and `no-series`.
  - 378 unit, 45 browser and 48 e2e tests. Initial JS is 211.9 KB of the 250 KB budget; the
    highlighter, fflate and the StackBlitz SDK load on demand.

## M5: Data controls & annotations (done)

- **Data section:** interval, candle count, refresh with the load time, and "Pin window", which pins
  `endTime` to the last candle's close. A warning shows when the bundled snapshot stands in for
  Binance (cut at the pinned end), and intraday intervals get a one-click "Show times" hint. The
  exported `loadCandles()` sends the same `endTime`.
- **Markers:** a list per series with an editor in place: time in UTC, all six positions (a price
  for the `atPrice*` ones), shape, color, text and size. Add one at the last candle, add five
  random Buy/Sell markers, remove one or all. Markers outside the loaded window are flagged, and
  the plugin's draw order and auto-scale sit under the list.
- **Price lines** per series: the price and every price line option (title, color, width, style,
  line and axis label visibility, label colors).
- **Watermarks:** a text watermark per pane, with alignment and any number of lines.
- **Formatter presets** in Localization & formatters: price (currency, compact, number, percent,
  decimals) and time (time zone, crosshair date and time styles, 12-hour clock). The preview and
  the export build the same `Intl` formatters; the export prints them as small named functions.
- **One kind of row:** price lines, marker options, watermarks and watermark lines are option
  scopes, so they use the same rows as chart options (tooltip, docs link, default, reset, code
  tags). `src/registry/annotations.ts` curates them and is checked against the typings like the
  rest; `extract-options` now also reads `TextWatermarkLineOptions` and `SeriesMarkerBase`.
- **Panel:** the Data, Markers & price lines and Watermark sections take part in search,
  "modified only", the counts and code-line reveal. Clicking a marker, price line, watermark or
  data line in the code opens its control.
- **Property test:** also adds, edits and removes markers and price lines, sets watermarks and
  formatter presets, and changes the data window. It passes at 5,000 runs.
- **Tests:** 439 unit, 53 browser and 59 e2e. A new round-trip fixture, `annotations`, has two
  panes with watermarks, markers in both (one with `zOrder: 'top'`), two price lines, both
  formatter presets and a pinned 300-candle window. Initial JS is 227.3 KB of the 250 KB budget.

## M6: Persistence & sharing (done)

- **Looks** (Presets section): six built-in styles shown as small chart swatches, with the one
  matching the chart checked. One click is one undo step. Series, data and annotations stay.
- **Saved charts:** save under a name, open, and delete with an undo. They're kept in this
  browser. "Save file" and "Open file" move a config as `customchart.json`.
- **Share** (header): a popover with the link, Copy and "Same candles" (pinned by default).
  - A link opens the same chart on the same candles, also when pasted into an open tab.
  - A notice lists anything that was left out.
  - Opening a link over real work keeps that work as a saved chart.
- **Session:** the chart and the code tab survive a reload.
- **One importer** for links, files, saved charts and the session (`importConfig`). It is lenient
  field by field, with a warning for each part it leaves out. Version migrations are ready;
  there are none yet.
- **Preview header:** "Fit the data" and "Download PNG".
- **Fixes:**
  - Negative scale margins were accepted and made the library throw. Now the store refuses them
    and the import drops them.
  - Opening a config, a look or a reset is now always an undo step of its own.
- **Tests:** 458 unit, 98 browser and 68 e2e.
  - Fixtures and random store configs import unchanged, through a share link too.
  - Every kind of damaged part is reported.
  - A fuzz damages random configs, then checks that the import refuses them or keeps a config
    that paints cleanly and re-imports without warnings.
  - Looks never leave traces of each other.
  - e2e covers links across browsers, sessions, looks, saved charts, files and PNG.
- **Initial JS** is 246.0 KB of the 250 KB budget. zod/mini and lz-string load up front because
  the session is read at startup.

## Side panels (done, owner's request before M7)

- Toggles at both ends of the preview header hide the options and the code. With both hidden,
  only the chart is left. The choice survives a reload.
- "Fit the data" got a horizontal icon; the diagonal arrows looked like "maximize".
- **Tests:** 461 unit, 98 browser and 69 e2e. The e2e test hides both panels, checks that the
  chart fills the width, reloads, and brings the options back from a code line.
- **Initial JS** is 246.8 KB of the 250 KB budget.

## Next: M7

Polish and launch: mobile layout, the accessibility pass, resizable panels, an app theme toggle,
preview size presets, the README and the launch deploy.

## Known issues

- At 1440 px the code panel shows about 68 columns of the 80-column output; it scrolls
  sideways. Hiding the options gives it room; resizable panels come in M7.
- Clicking a code line to reach its control is mouse-only; the controls stay reachable through
  search and the keyboard.
- No mobile layout yet (M7).
- Initial JS has about 3 KB of headroom. If M7 needs more, the importer can load after the first
  paint when there is no session or link to read.
- The incremental property test doesn't paint, so errors that only happen while drawing aren't
  caught there. The import fuzz paints every run.
- Controls are named by their visible label only, so a series card has several "Color" or
  "Visible" fields that a screen reader can't tell apart without the group heading. To fix in
  the M7 accessibility pass.
- Labels are sized for the macOS and Windows system fonts; wider fallback fonts can truncate the
  longest ones (the tooltip still shows the description).
- With a time zone preset west of UTC, day ticks sit at UTC midnight and show the previous day's
  date (see `docs/DECISIONS.md`). The crosshair label is exact.
