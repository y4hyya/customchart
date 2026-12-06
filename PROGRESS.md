# Progress

Milestones follow `docs/SPEC.md` §10 with the changes in `docs/DECISIONS.md`.

| Milestone                            | Status      |
| ------------------------------------ | ----------- |
| M0: Setup                            | Done        |
| M1: Vertical slice + round-trip test | Done        |
| M2: Registry, controls, undo/redo    | Done        |
| M3: Series & panes                   | Next        |
| M4: Codegen targets, highlighting    | Not started |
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

## Next: M3

Series & panes: add, remove and reorder series of every type, panes with stretch factors,
per-pane price scales and overlay scales, the volume helper, and series options in the registry.

## Known issues

- At 1440 px the code panel shows about 68 columns of the 80-column output; it scrolls
  sideways. Resizable panels come in M7.
- No mobile layout yet (M7).
