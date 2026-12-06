# Progress

Milestones follow `docs/SPEC.md` §10 with the changes in `docs/DECISIONS.md`.

| Milestone                            | Status      |
| ------------------------------------ | ----------- |
| M0: Setup                            | Done        |
| M1: Vertical slice + round-trip test | Done        |
| M2: Registry, controls, undo/redo    | Done        |
| M3: Series & panes                   | Done        |
| M4: Codegen targets, highlighting    | Next        |
| M5: Data controls & annotations      | Not started |
| M6: Persistence & sharing            | Not started |
| M7: Polish & launch                  | Not started |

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

## Next: M4

Codegen targets and highlighting: ESM, TypeScript, React and JSON exports, syntax highlighting,
changed-line highlight and hover↔line sync, copy/download/CodePen/StackBlitz, typechecks of the
TS and React output under TS 6 and TS 7, and the fuzzed round-trip sample.

## Known issues

- At 1440 px the code panel shows about 68 columns of the 80-column output; it scrolls
  sideways. Resizable panels come in M7.
- No mobile layout yet (M7).
- Controls are named by their visible label only, so a series card has several "Color" or
  "Visible" fields that a screen reader can't tell apart without the group heading. To fix in
  the M7 accessibility pass.
- Labels are sized for the macOS and Windows system fonts; wider fallback fonts can truncate the
  longest ones (the tooltip still shows the description).
