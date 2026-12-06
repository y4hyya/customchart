# Progress

Milestones follow `docs/SPEC.md` §10 with the changes in `docs/DECISIONS.md`.

| Milestone                            | Status      |
| ------------------------------------ | ----------- |
| M0: Setup                            | Done        |
| M1: Vertical slice + round-trip test | Done        |
| M2: Registry, controls, undo/redo    | Next        |
| M3: Series & panes                   | Not started |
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

## Next: M2

Generated option registry (`scripts/extract-options.ts`), every chart option with the right
control, search, "modified only", section and global resets, zundo undo/redo, and the
"incremental edits ≡ fresh mount" property test.

## Known issues

- The native color input can't show or pick alpha; a typed `rgba()` keeps its alpha, but using the
  swatch replaces it. M2 brings the real color picker.
- At 1440 px the code panel shows about 68 columns of the 80-column output; it scrolls
  sideways. Resizable panels come in M7.
- No mobile layout yet (M7).
