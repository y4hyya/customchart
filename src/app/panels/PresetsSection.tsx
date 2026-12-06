import { ColorType, LineStyle } from 'lightweight-charts';
import { Check, Download, Save, Trash2, Upload } from 'lucide-react';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';

import type { RuntimeDefaults } from '../../config/defaults.ts';
import { getPath, isPlainObject } from '../../config/paths.ts';
import { importConfig } from '../../config/schema.ts';
import { LOOKS, lookMatches, type Look } from '../../presets/index.ts';
import { useSaved, useServices, useStudio } from '../../state/context.tsx';
import type { SavedChart } from '../../state/savedStore.ts';
import { downloadFile } from '../code/exporters.ts';
import { openImported, reportUnreadable } from '../openConfig.ts';
import { GroupHeading, IconButton, Note } from './rows.tsx';

/** Config files are a few kilobytes; anything far larger isn't one. */
const MAX_FILE_BYTES = 5_000_000;

export const CONFIG_FILE_NAME = 'customchart.json';

export function PresetsSection() {
  return (
    <>
      <GroupHeading>Looks</GroupHeading>
      <Note>Colors, fonts, grid and borders. Your series, data and annotations stay.</Note>
      <Looks />
      <GroupHeading>Saved charts</GroupHeading>
      <SavedCharts />
    </>
  );
}

function Looks() {
  const { studio, defaults } = useServices();
  const config = useStudio((state) => state.config);
  const applied = useMemo(
    () =>
      new Set(LOOKS.filter((look) => lookMatches(config, look, defaults)).map((look) => look.id)),
    [config, defaults],
  );
  return (
    <div className="grid grid-cols-2 gap-2 px-1 pt-1 pb-2">
      {LOOKS.map((look) => {
        const on = applied.has(look.id);
        return (
          <button
            key={look.id}
            type="button"
            aria-pressed={on}
            title={look.description}
            onClick={() => {
              studio.getState().applyLook(look);
            }}
            className={`overflow-hidden rounded-md border text-left transition-colors ${
              on
                ? 'border-app-accent ring-1 ring-app-accent'
                : 'border-app-border hover:border-app-muted'
            }`}
          >
            <LookSwatch look={look} defaults={defaults} />
            <span className="flex h-7 items-center justify-between gap-1 border-t border-app-border px-2 text-[12px] font-medium">
              <span className="truncate">{look.name}</span>
              {on && <Check className="size-3.5 shrink-0 text-app-accent" aria-hidden />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Candles as [open, close, high, low], in swatch pixels (y grows downwards). */
const CANDLES = [
  [32, 24, 20, 35],
  [25, 30, 22, 33],
  [29, 19, 15, 31],
  [20, 14, 11, 23],
  [15, 22, 12, 25],
  [21, 12, 9, 24],
  [13, 8, 5, 16],
] as const;

const DASHES: Record<number, string | undefined> = {
  [LineStyle.Solid]: undefined,
  [LineStyle.Dotted]: '1 2',
  [LineStyle.Dashed]: '3 2',
  [LineStyle.LargeDashed]: '6 3',
  [LineStyle.SparseDotted]: '1 4',
};

/** A tiny chart in the look's colors: background, grid, text and candles. */
function LookSwatch({ look, defaults }: { look: Look; defaults: RuntimeDefaults }) {
  const gradientId = useId();
  const chart = (path: string): unknown =>
    getPath(look.chart, path) ?? getPath(defaults.chart, path);
  const text = (path: string) => String(chart(path));
  const candle = { ...defaults.series.Candlestick, ...look.series.Candlestick };
  const background = { ...defaults.chart.layout.background, ...look.chart.layout?.background };
  const gradient = background.type === ColorType.VerticalGradient;
  const grid = (direction: 'vertLines' | 'horzLines') => ({
    visible: chart(`grid.${direction}.visible`) !== false,
    stroke: text(`grid.${direction}.color`),
    dash: DASHES[Number(chart(`grid.${direction}.style`))],
  });
  const vertical = grid('vertLines');
  const horizontal = grid('horzLines');

  return (
    <svg viewBox="0 0 140 44" className="block h-11 w-full" preserveAspectRatio="none" aria-hidden>
      {gradient && isPlainObject(background) && (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={String(background.topColor)} />
            <stop offset="1" stopColor={String(background.bottomColor)} />
          </linearGradient>
        </defs>
      )}
      <rect
        width="140"
        height="44"
        fill={gradient ? `url(#${gradientId})` : String(background.color)}
      />
      {vertical.visible &&
        [41, 77, 113].map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1="0"
            y2="44"
            stroke={vertical.stroke}
            strokeDasharray={vertical.dash}
            strokeWidth="0.75"
          />
        ))}
      {horizontal.visible &&
        [11, 22, 33].map((y) => (
          <line
            key={y}
            x1="0"
            x2="140"
            y1={y}
            y2={y}
            stroke={horizontal.stroke}
            strokeDasharray={horizontal.dash}
            strokeWidth="0.75"
          />
        ))}
      <text
        x="5"
        y="9"
        fontSize="7"
        fill={text('layout.textColor')}
        fontFamily={text('layout.fontFamily')}
      >
        BTC
      </text>
      {CANDLES.map(([open, close, high, low], index) => {
        const up = close < open;
        const x = 14 + index * 18;
        const body = up ? candle.upColor : candle.downColor;
        const border = up ? candle.borderUpColor : candle.borderDownColor;
        const wick = up ? candle.wickUpColor : candle.wickDownColor;
        return (
          <g key={x}>
            <line x1={x} x2={x} y1={high} y2={low} stroke={wick} strokeWidth="1" />
            <rect
              x={x - 4}
              y={Math.min(open, close)}
              width="8"
              height={Math.max(Math.abs(open - close), 1)}
              fill={body}
              stroke={candle.borderVisible ? border : 'none'}
              strokeWidth="1"
            />
          </g>
        );
      })}
    </svg>
  );
}

const savedDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function SavedCharts() {
  const { saved, studio, ui, defaults } = useServices();
  const charts = useSaved((state) => state.charts);
  const available = useSaved((state) => state.available);
  const [name, setName] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const nameId = useId();

  const save = () => {
    if (name === null) return;
    const chart = saved.getState().save(name, studio.getState().config);
    if (!chart) {
      reportUnreadable(ui, "The chart couldn't be saved", "This browser's storage is full.");
      return;
    }
    setName(null);
    ui.getState().notify({ tone: 'success', title: `Saved “${chart.name}”`, timeout: 4000 });
  };

  const open = (chart: SavedChart) => {
    const result = importConfig(chart.config, defaults);
    if (result.ok) openImported({ studio, ui }, result, `“${chart.name}”`);
    else reportUnreadable(ui, `“${chart.name}” couldn't be opened`, result.error);
  };

  const remove = (chart: SavedChart, index: number) => {
    saved.getState().remove(chart.id);
    ui.getState().notify({
      tone: 'info',
      title: `Deleted “${chart.name}”`,
      action: {
        label: 'Undo',
        run: () => {
          saved.getState().restore(chart, index);
        },
      },
      timeout: 8000,
    });
  };

  const importFile = async (file: File) => {
    const title = `“${file.name}” couldn't be opened`;
    if (file.size > MAX_FILE_BYTES) {
      reportUnreadable(ui, title, "It's too large to be a customchart config.");
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(await file.text());
    } catch {
      reportUnreadable(ui, title, "It isn't a JSON file.");
      return;
    }
    const result = importConfig(value, defaults);
    if (result.ok) openImported({ studio, ui }, result, `“${file.name}”`);
    else reportUnreadable(ui, title, result.error);
  };

  return (
    <div className="pb-1">
      <div className="flex flex-wrap gap-1.5 px-1 pt-1 pb-1.5">
        <TextButton
          disabled={!available || name !== null}
          onClick={() => {
            setName(`Chart ${String(charts.length + 1)}`);
          }}
        >
          <Save className="size-3.5" aria-hidden />
          Save chart
        </TextButton>
        <TextButton
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          <Upload className="size-3.5" aria-hidden />
          Open file
        </TextButton>
        <TextButton
          onClick={() => {
            const config = studio.getState().config;
            downloadFile(CONFIG_FILE_NAME, 'json', `${JSON.stringify(config, null, 2)}\n`);
          }}
        >
          <Download className="size-3.5" aria-hidden />
          Save file
        </TextButton>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Config file to open"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importFile(file);
          }}
        />
      </div>
      {name !== null && (
        <form
          className="flex items-center gap-1.5 px-1 pb-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label htmlFor={nameId} className="sr-only">
            Name of the saved chart
          </label>
          <input
            id={nameId}
            value={name}
            // Opened by the Save button, so the name is what the user types next.
            autoFocus
            onFocus={(event) => {
              event.target.select();
            }}
            onChange={(event) => {
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setName(null);
            }}
            maxLength={80}
            className="h-7 min-w-0 flex-1 rounded border border-app-border bg-app-panel px-2 text-[12.5px] outline-none focus:border-app-accent"
          />
          <TextButton type="submit">Save</TextButton>
          <TextButton
            onClick={() => {
              setName(null);
            }}
          >
            Cancel
          </TextButton>
        </form>
      )}
      {!available && (
        <Note tone="warning">
          This browser doesn't let the page store anything, so charts can't be saved here. Save a
          config file instead.
        </Note>
      )}
      {available && charts.length === 0 && (
        <Note>Saved charts stay in this browser, with their series, data and annotations.</Note>
      )}
      <ul aria-label="Saved charts">
        {charts.map((chart, index) => (
          <li key={chart.id} className="flex h-9 items-center gap-1 pr-1 pl-3">
            <button
              type="button"
              onClick={() => {
                open(chart);
              }}
              aria-label={`Open “${chart.name}”`}
              className="group flex min-w-0 flex-1 items-baseline gap-2 text-left"
            >
              <span className="truncate text-[13px] group-hover:text-app-accent">{chart.name}</span>
              <span className="shrink-0 text-[11px] text-app-muted">
                {savedDate.format(chart.savedAt)}
              </span>
            </button>
            <IconButton
              label={`Delete “${chart.name}”`}
              onClick={() => {
                remove(chart, index);
              }}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TextButton(props: {
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  children: ReactNode;
}) {
  return (
    <button
      type={props.type ?? 'button'}
      disabled={props.disabled}
      onClick={props.onClick}
      className="flex h-7 items-center gap-1.5 rounded border border-app-border px-2 text-[12px] font-medium text-app-text hover:bg-app-subtle disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {props.children}
    </button>
  );
}
