# Progress

Milestones follow `docs/SPEC.md` §10 with the changes in `docs/DECISIONS.md`.

| Milestone                            | Status      |
| ------------------------------------ | ----------- |
| M0: Setup                            | Done        |
| M1: Vertical slice + round-trip test | Next        |
| M2: Registry, controls, undo/redo    | Not started |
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

## Next: M1

Config types, runtime defaults, normalize/diff, ChartPlan, `ChartController`, a candlestick series
with BTCUSDT 1h data from Binance (snapshot fallback), about five controls, Vanilla HTML codegen, and
the round-trip e2e test.

## Known issues

- None yet.
