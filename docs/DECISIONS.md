# Decisions

`docs/SPEC.md` is the original product spec, kept verbatim. This file records what changed after it was
written and why. The owner approved everything here on 2026-12-06. Where the two disagree, this file wins.

## Product

- **Name:** `customchart` (replaces the working name "LWC Studio", which collides with Salesforce's
  Lightning Web Components and their `@lwc/*` npm scope). The name lives in one constant,
  `src/app/brand.ts`.
- **Repository:** public, `github.com/y4hyya/customchart`, MIT, copyright "Yahya".
- **Hosting:** GitHub Pages, deployed by GitHub Actions, at the custom domain
  `customchart.yahyayahya.com` (Cloudflare DNS, `CNAME` → `y4hyya.github.io`).
- **Preset names** avoid the TradingView trademark: "Classic Dark" / "Classic Light" instead of
  "TradingView Dark" / "TradingView Light".

## Verified library and tooling facts (lightweight-charts 5.3.0)

These were checked in the installed package, not recalled from memory.

- **TypeScript is pinned to 6.0.3.** `typescript@latest` is 7.x (the Go port). It has no classic
  compiler API, which `scripts/extract-options.ts` needs, and typescript-eslint requires `<6.1`.
  Generated TS/React exports are also typechecked with TS 7 through an alias package, since that's
  the compiler users get (from M4).
- **`applyOptions` can't unset everything.** The library's `merge()` skips `undefined` values. So
  options whose default is `undefined` (e.g. `timeScale.tickMarkFormatter`,
  `timeScale.rightOffsetPixels`, a price scale's `textColor`, a series' `autoscaleInfoProvider`)
  can't be reverted in place once set. Passing `null` to `tickMarkFormatter` crashes the chart: it's
  checked with `!== undefined` and then called. `layout.colorSpace`, `layout.colorParsers` and
  `addDefaultPane` only work at creation. The preview rebuilds the chart (or that one series) in
  those cases.
- **Context-dependent defaults:** `localization.locale` defaults to `navigator.language`. The left
  price scale is hidden by default and the right one visible. A series' default `priceScaleId`
  depends on which scale is visible. The watermark and markers plugins have no `options()` getter,
  so their defaults come from the typings' `@defaultValue` tags (a unit test checks the watermark
  ones against the typings).
- **Price lines:** a price line's runtime default `lineStyle` is `LineStyle.Dashed`, though the
  typings' `@defaultValue` says `LineStyle.Solid`. Runtime defaults win: a dashed line exports no
  `lineStyle`, a solid one exports `lineStyle: LineStyle.Solid`.
- **v5.3 API used instead of remove + re-add:** `series.moveToPane()`, `series.setSeriesOrder()`,
  `chart.addPane(preserveEmptyPane)`, `chart.removePane()`, `series.data()`, `series.priceLines()`.
  Only a change of series _type_ needs remove + re-add.
- **Markers:** six positions (`aboveBar`, `belowBar`, `inBar`, plus `atPriceTop`, `atPriceBottom`,
  `atPriceMiddle`, which need a `price`). `createSeriesMarkers` options: `autoScale`, `zOrder`
  (`'top' | 'aboveSeries' | 'normal'`). A price position without a `price` throws, so the config
  drops such markers; it keeps the rest sorted by time.
- **Tick marks follow UTC.** `timeScale.tickMarkFormatter` only relabels ticks: the library still
  places day, month and year ticks at UTC boundaries. With a time zone west of UTC, the tick at UTC
  midnight shows the previous day's date. The library's documented alternative, shifting every
  timestamp by the zone's offset, would change the data the export maps, so the time zone preset
  doesn't do it.
- **Chromium's ICU** puts a narrow no-break space (U+202F) before AM/PM in `en-US` times, so tests
  match times with `\s`.
- **PNG export** uses `takeScreenshot(true)`. Otherwise top-layer primitives, such as markers with
  `zOrder: 'top'`, are missing.
- **Standalone build:** it assigns a frozen namespace once:
  `window.LightweightCharts = Object.freeze({...})`. A `Proxy` can't wrap it (proxies must return
  frozen properties unchanged), so the round-trip test traps that assignment with a setter and swaps
  in a plain copy whose `createChart` records the chart.
- **Pane stretch factors:** the default pane starts at stretch factor 2 (`DEFAULT_STRETCH_FACTOR * 2`
  in the model's constructor); panes added later start at 1. Both are read at runtime. The
  round-trip test caught the preview resetting the main pane to 1.
- **Price scale quirks** (all found by the property test):
  - `applyOptions` reads both `scaleMargins.top` and `.bottom` with `ensureDefined()`, so a partial
    group throws; creation merges defaults first, so the exported code may stay partial.
  - It throws when `top + bottom > 1`, after it has already merged the values. The store refuses
    such edits (`src/config/constraints.ts`).
  - At creation, the Percentage and IndexedTo100 modes force `autoScale` on; a later `applyOptions`
    can turn it off. The preview rebuilds on mode/autoScale changes so it can't depend on edit
    order.
  - A new series without a `priceScaleId` goes to the only visible default scale, else to
    `defaultVisiblePriceScaleId`. Existing series don't move when those options change, so the
    preview rebuilds.
  - `chart.priceScale('left' | 'right', paneIndex).applyOptions()` writes into the chart-wide
    `leftPriceScale`/`rightPriceScale` options, which every pane shares. So left and right are
    configured chart-wide, and per-pane settings exist only for overlay scales.
  - An overlay scale starts from the chart's `overlayPriceScales` (hidden and auto-scaled by
    default) when its first series is added, and a later chart-level `overlayPriceScales` change
    is pushed into every overlay scale of every pane. The preview applies the pane's overlay
    settings again after both. `priceScale(id)` throws for an overlay id no series uses.
  - When a scale loses its last series, the library turns `autoScale` back on, while a fresh
    chart keeps `autoScale: false`. With auto-scale off, the preview rebuilds instead of moving
    series.
- **Series quirks:**
  - Only at creation: `priceFormat.minMove` without `precision` derives the precision, and a
    Candlestick's `borderColor`/`wickColor` overwrite its up/down border and wick colors.
    `applyOptions` does neither. The preview rebuilds the series for `priceFormat` changes, and
    the UI leaves `borderColor`/`wickColor` out (the up/down colors cover them).
  - `series.applyOptions({ priceScaleId })` moves the series to that scale in place.
  - `series.data()` returns items rebuilt for the series type, so extra fields (a candle's
    `volume`) are dropped. The round-trip snapshot compares what the library keeps.
  - Removing or moving a pane's last series removes the pane (unless it preserves empty panes),
    and `addSeries(…, paneIndex)` past the end creates one new pane. The config never holds empty
    panes, so pane indices stay contiguous.
  - `addSeries(def, options, 2)` on a chart with one pane lands in pane 1: the index is clamped to
    `panes.length`. So the exported code (and the JSON target) adds series pane by pane, keeping
    their order within each pane, which is the only order that affects drawing. The `pane-order`
    round-trip fixture covers it.
  - `series.getPane()` always returns the pane, while `chart.panes()[i]` is possibly undefined
    under `noUncheckedIndexedAccess`. Exported pane heights use
    `series.getPane().setStretchFactor()` after the pane's first series.
- **ES module build:** `dist/lightweight-charts.production.mjs` imports `fancy-canvas`. The ES
  module round trip serves both from `node_modules` through an import map, and a wrapper module
  re-exports the library with a `createChart` that records the chart (module namespaces are
  frozen like the standalone global).
- **Form posts send CRLF line breaks:** the StackBlitz SDK posts each file as a form field, so its
  line breaks arrive as `\r\n`. CodePen's prefill sends JSON, which escapes them.
- **Docs anchors are lowercase:** `…/docs/api/interfaces/LayoutOptions#attributionlogo`.
- **Binance:** both hosts answer with `Access-Control-Allow-Origin: *`, including for `Origin: null`,
  so a double-clicked `file://` export works. `api.binance.com` is geo-blocked in some regions
  (HTTP 451).

- **Scale margins:** `applyOptions` throws unless each margin is between 0 and 1 and their sum
  is at most 1 (`Invalid top margin - expect value between 0 and 1`). customchart also refuses a
  sum of exactly 1, which leaves the series no height.
- **`takeScreenshot()` before the first paint never returns** when `timeScale.rightOffsetPixels`
  is set, whatever its value (0 included). After one frame it works, so the PNG button is safe;
  tests that take screenshots wait two animation frames first.
- **`Intl.NumberFormat` accepts any well-formed currency code** (`'ZZZ'` works), and throws only
  for malformed ones such as `'US'`.
- **zod/mini has no English messages**, so customchart writes its own warnings from the path of
  zod's first issue. **lz-string is CommonJS**: import its default export.

## Changes to the spec

1. **No Prettier at runtime.** The code generator prints already-formatted code from a line model,
   where each line records the option paths that produced it. That keeps the code panel synchronous
   while sliders move and makes changed-line highlighting and hover↔line sync exact. Prettier is a
   devDependency, and a test asserts every fixture's output is a Prettier fixed point.
2. **Config shape:**
   - `PaneConfig { id, stretchFactor?, priceScales?: Record<scaleId, options>, watermark? }`.
   - Series reference panes by `paneId`; the index is derived.
   - `SeriesConfig` is a union discriminated by `type`.
   - Top-level `watermarks` moved into `PaneConfig`.
3. **Pinned data windows:** the Binance source takes an optional `endTime`. Share links pin it by
   default, so recipients see exactly the same candles (and markers stay in range); a toggle switches
   to "always latest". The exported `loadCandles()` follows the same setting and uses
   `data-api.binance.vision` only.
4. **Defaults:** read at runtime for the chart, series, price scales and price lines, and from the
   typings for the rest. Options whose default depends on the browser (e.g. `locale`) are exported
   whenever the user set them explicitly.
5. **Dependencies:**
   - fflate instead of JSZip.
   - An in-house splitter instead of `react-resizable-panels` (v4 is 73 KB gzipped).
   - Native range/select/checkbox inputs; Radix only for Accordion, Tabs, Tooltip, Popover, Dialog
     and DropdownMenu.
   - prism-react-renderer for highlighting.
6. **Milestones:**
   - Undo/redo, the rebuild rules and the "incremental edits ≡ fresh mount" property test move to M2.
   - The fuzzed round-trip sample moves to M4.
   - Hover↔line sync is done in M4. The Cmd+K palette comes after launch.
7. **Formatter presets** use `Intl.NumberFormat` / `Intl.DateTimeFormat` options (including an IANA
   time zone) instead of date pattern strings. No date library.
8. **Panes exist through their series.** A pane is added by moving a series to "New pane" or by
   adding volume in its own pane, and it goes away with its last series, as in the library. There
   is no button that adds an empty pane.
9. **Series data:** the series type decides how candles are mapped: OHLC types get the candles,
   the others the close. So no `closeToLine` source is needed (it stays in the schema). Volume is
   a `volumeHistogram` derived source with optional up/down colors, so the bars follow the candle
   window and the colors are stored once per source.
10. **Reset all** resets every option (chart, formatter presets, series, overlay scales, pane
    heights, volume colors) but keeps the series, panes, price scale choices, the data window,
    markers, price lines and watermarks. Undo brings the rest back. The Markers & price lines and
    Watermark sections hold items rather than options, so their section button is "Remove all".
11. **Code panel:**
    - Codegen settings (data mode, sizing, semicolons, quotes) and the selected tab are app state,
      not part of the config: they stay out of undo and share links.
    - "Inline snapshot" embeds the candles the preview has loaded, as rows of numbers that
      `loadCandles()` maps, and the settings menu shows the file size (with a warning above 1,000
      candles). Until the candles load, the code fetches them.
    - Changed lines flash only for edits: not when the tab or the settings change, and not when
      more than 40 lines change (a loaded config, new data).
    - Hover sync works both ways: a control highlights its code lines and scrolls the code to
      them, a code line highlights its control, and clicking a line opens its section (and series
      card), scrolls to the control and flashes it.
    - Downloads: the single file for every tab; the ES module, TypeScript and React tabs also
      download a Vite project (`btcusdt-chart.zip`, made with fflate, loaded on first use).
    - "Open in": StackBlitz for every tab but JSON (the Vite project on the `node` template; the
      page on the `html` template), CodePen for the HTML tab (HTML, CSS and JS panes).
    - The JSON target lists the chart options, then each series with its type, its pane index
      (when not the first pane), its options and its overlay scale options, then the pane
      heights. Enums are numbers, as JSON has no names for them.
12. **Exported projects** pin `lightweight-charts` to the exact version and use Vite 8 and
    TypeScript 7, with Vite's strict tsconfig plus `noUncheckedIndexedAccess`. A unit test
    type-checks every fixture's TS and React export with TypeScript 6 and 7 (adding
    `exactOptionalPropertyTypes`), and another keeps the project's versions in step with
    `package.json`.
13. **Node runs `src/` directly**, including the registry: JSON is imported with
    `with { type: 'json' }`. The e2e tests use that to build projects and to apply random store
    edits (the fuzzed round trip) with the defaults the app read at runtime.
14. **Data section:** the spec's interval (default `1h`), candles (50–1000, default 500), refresh
    and "loaded at …", plus:
    - "Pin window" sets `endTime` to the close time of the last loaded candle
      (`openTime + interval − 1 ms`), so the window ends with that candle whether Binance compares
      `endTime` with open or close times. Unpinned, the window follows the latest candles.
    - The spec's fallback banner is a warning in the section when the bundled snapshot stands in.
      A pinned window is cut from the snapshot at its end time.
    - The intraday hint is a "Show times" link that sets `timeScale.timeVisible`.
    - The section's reset goes back to `1h` × 500, unpinned. The symbol stays BTCUSDT.
15. **Annotations editors** are lists, not tables (the panel is about 360 px wide). A row shows a
    marker's or price line's summary and opens its editor in place.
    - Markers take all six positions (the `atPrice*` ones start at the candle's close), a time in
      UTC, shape, color, text and size. "Add" marks the last candle; "random markers" adds five
      Buy/Sell arrows on candles that have none, buys under rising candles. A marker outside the
      loaded window is flagged "off chart", and an unpinned window gets a "Pin the window" hint
      (otherwise new candles push markers off the chart). The plugin's `zOrder` and `autoScale`
      sit under the list.
    - Price lines take a price (starting at the last value) and every `PriceLineOptions` option
      except `id` and `hitTestTolerance`.
    - Text watermarks: one per pane that has series, with alignment, visibility and any number of
      lines (text, color, size, style, font, line height). No image watermark in v1.
16. **Formatter presets** (item 7 in detail):
    - Price: currency (any ISO 4217 code), compact (1.2K), number or percent, with 0–8 decimals.
      Percent is `style: 'unit', unit: 'percent'`, so a value of 12.5 shows "12.5%"; Intl's
      `style: 'percent'` would multiply it by 100.
    - Time: a time zone (UTC by default, as the library does; the viewer's own; any IANA zone),
      the crosshair label's date and time styles, and a 12-hour clock. One preset sets both
      `localization.timeFormatter` and `timeScale.tickMarkFormatter`, so the axis and the crosshair
      agree; tick labels keep the library's formats.
    - The presets format for `localization.locale` when it's set, else for the viewer's locale.
      The config keeps an explicitly set locale even when it equals the browser's (item 4).
    - Left out of v1: the custom formatter textarea (and with it the "Run it?" confirmation),
      `tickmarksPriceFormatter`, the percentage formatters and series-level custom `priceFormat`
      functions.
17. **Presets are Looks and Saved charts.**
    - The spec's preset gallery is **Looks**: six built-in styles (Classic Light, which is the
      library's defaults, Classic Dark, Minimal, Terminal, Pastel and High contrast). They set
      colors, fonts, grid, borders and series colors only.
    - Applying a look first resets every option any look sets, so no look leaves a trace of
      another. Series, data, annotations, watermarks and overlay scale overrides stay.
    - A look is one undo step. Looks live in TypeScript (`src/presets/looks.ts`); a test checks
      every value against the registry.
    - The spec's user presets are **saved charts**: whole configs kept in this browser under a
      name, opened, and deleted with an undo. "Save file" and "Open file" move a config as
      `customchart.json`.
18. **Share links** are `#c=` plus the config JSON compressed with lz-string
    (`compressToEncodedURIComponent`). The hash never reaches a server.
    - Pinned by default ("Same candles"): the link ends each window at the last loaded candle's
      close. Unpinned links follow the latest candles.
    - A link is read at startup, then removed from the address bar. A link pasted into an open
      tab opens through `hashchange`, with an undo.
    - Links over 8,000 characters get a warning, since some apps cut them.
    - Opening a link over a session with real work in it keeps that session as the saved chart
      "Before opening a link".
19. **Imports are lenient.** Share links, config files, saved charts and the session all go
    through `importConfig` (`src/config/schema.ts`). It migrates by `version`, checks the
    structure with zod/mini, checks every option value with the rules the controls use
    (`isValidValue`), then normalizes.
    - Anything the app can't use is left out, and a notice names each part.
    - Only three things are refused: input that isn't a customchart config, a newer version, and
      another chart kind.
    - Ids must match `[\w-]{1,64}`, because they end up in code tags. Times must fall in the
      years 0000–9999. Pane heights must be above 0.
    - Another symbol becomes BTCUSDT, with a warning.
    - Scale margins follow the library's rule (each 0 or more, sum below 1). The store refuses
      the same values when they're typed.
20. **Config migrations:** `CONFIG_VERSION` is 1. `MIGRATIONS[n]` upgrades a version-n config to
    n + 1. A config of a newer version is refused with "Reload the page to get it".
21. **Session:** the config (`customchart.session`) and the code tab and settings
    (`customchart.code`) are written to localStorage 300 ms after a change, and on `pagehide`.
    - A failed write shows one notice.
    - Where localStorage is blocked, saved charts are off (with a note) and everything else
      works.
22. **Preview header:** "Fit the data" (`timeScale().fitContent()`) and "Download PNG"
    (`takeScreenshot(true)`: the top layer and primitives such as the markers plugin, no
    crosshair), saved as `btcusdt-chart.png`. "Fit the data" has a horizontal icon
    (`UnfoldHorizontal`), not diagonal arrows, which read as "maximize".
23. **Undo:** plain edits within 400 ms make one undo step. Opening a config, applying a look
    and the reset buttons are steps of their own, never merged with the edits around them.
24. **Notices** sit bottom-right, at most four at a time.
    - Successes close by themselves; warnings and errors stay until dismissed.
    - Details collapse after four lines.
    - Actions such as Undo close the notice.
25. **Side panels hide** (owner's request, before M7). The preview header has a toggle at each
    end: options on the left, code on the right. With both hidden, only the chart is left.
    - Hidden panels stay mounted, so open sections, scroll and the code tab survive.
    - The choice is kept in this browser (`customchart.panels`).
    - Clicking a code line while the options are hidden brings them back, at its control.
