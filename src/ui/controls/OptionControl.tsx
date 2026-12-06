import { ColorType } from 'lightweight-charts';
import { memo, useId, type ReactNode } from 'react';

import { getPath, isPlainObject, leafPaths, type PlainObject } from '../../config/paths.ts';
import type { StudioConfig } from '../../config/types.ts';
import { enumMemberName, enumMembers } from '../../registry/enums.ts';
import type { OptionMeta } from '../../registry/types.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import { optionTag } from '../../state/codeTags.ts';
import { CHART_SCOPE, scopeDefaults, storedOptions, type OptionScope } from '../../state/scopes.ts';
import { isValidColor } from './color.ts';
import { ColorControl } from './ColorControl.tsx';
import { PriceFormatterOption, TimeFormatterOption } from './FormatterOptions.tsx';
import { NumberControl } from './NumberControl.tsx';
import { OptionRow, SubRow } from './OptionRow.tsx';
import { SelectControl } from './SelectControl.tsx';
import { isValidLocale } from '../../config/validation.ts';
import { TextControl } from './TextControl.tsx';
import { ToggleControl } from './ToggleControl.tsx';

const PALETTE = [
  '#FFFFFF',
  '#131722',
  '#191919',
  '#D6DCDE',
  '#2962FF',
  '#26a69a',
  '#ef5350',
  '#f7a600',
];

function colorsIn(options: unknown): string[] {
  return leafPaths(options)
    .filter((path) => /color\d?$/i.test(path))
    .map((path) => getPath(options, path))
    .filter((value): value is string => typeof value === 'string' && isValidColor(value));
}

/** Colors already used in the chart and its series, then a small palette. */
export function configSwatches(config: StudioConfig): string[] {
  const used = [
    ...colorsIn(config.chart),
    ...config.series.flatMap((series) => colorsIn(series.options)),
    ...Object.values(config.dataSources).flatMap((source) => colorsIn(source)),
  ];
  return [...new Set([...used, ...PALETTE])].slice(0, 16);
}

/** The full path of an option, e.g. `series.candles.upColor`, for `data-option-path`. */
export function scopedPath(scope: OptionScope, path: string): string {
  switch (scope.kind) {
    case 'chart':
      return path;
    case 'series':
      return `series.${scope.seriesId}.${path}`;
    case 'priceScale':
      return `panes.${scope.paneId}.priceScales.${scope.scaleId}.${path}`;
    case 'priceLine':
      return `series.${scope.seriesId}.priceLines.${scope.lineId}.${path}`;
    case 'markers':
      return `series.${scope.seriesId}.markersOptions.${path}`;
    case 'watermark':
      return `panes.${scope.paneId}.watermark.${path}`;
    case 'watermarkLine':
      return `panes.${scope.paneId}.watermark.lines.${String(scope.index)}.${path}`;
  }
}

interface OptionControlProps {
  meta: OptionMeta;
  /** Where the option lives. Pass a stable object; the chart by default. */
  scope?: OptionScope;
}

/** One option: modified dot, label with description tooltip, docs link, control, reset. */
export const OptionControl = memo(function OptionControl({
  meta,
  scope = CHART_SCOPE,
}: OptionControlProps) {
  if (meta.control.kind === 'background') return <BackgroundOption meta={meta} />;
  if (meta.control.kind === 'priceFormat') return <PriceFormatOption meta={meta} scope={scope} />;
  if (meta.control.kind === 'priceFormatter') return <PriceFormatterOption meta={meta} />;
  if (meta.control.kind === 'timeFormatter') return <TimeFormatterOption meta={meta} />;
  return <SimpleOption meta={meta} scope={scope} />;
});

/** The stored value at a path of a scope, and what it falls back to. */
function useScopedValue(scope: OptionScope, path: string) {
  const { defaults } = useServices();
  const value = useStudio((state) => getPath(storedOptions(state.config, scope), path));
  const defaultValue = useStudio((state) =>
    getPath(scopeDefaults(defaults, state.config, scope), path),
  );
  return { value, defaultValue };
}

function SimpleOption({ meta, scope }: { meta: OptionMeta; scope: OptionScope }) {
  const { studio } = useServices();
  const { value, defaultValue } = useScopedValue(scope, meta.path);
  const id = useId();
  const describedBy = `${id}-description`;
  const current = value ?? defaultValue;
  // An empty or missing default means the library picks a color (the series color, mostly).
  const auto = defaultValue === undefined || defaultValue === '';
  const set = (next: unknown) => {
    const { setOption, resetOption } = studio.getState();
    if (next === undefined) resetOption(scope, meta.path);
    else setOption(scope, meta.path, next);
  };

  let control: ReactNode;
  const spec = meta.control;
  switch (spec.kind) {
    case 'color':
      control = (
        <ColorControl
          id={id}
          label={meta.label}
          value={typeof current === 'string' && current !== '' ? current : undefined}
          placeholder={auto ? 'auto' : undefined}
          swatches={() => configSwatches(studio.getState().config)}
          onChange={set}
          describedBy={describedBy}
        />
      );
      break;
    case 'toggle':
      control = (
        <ToggleControl id={id} value={current === true} onChange={set} describedBy={describedBy} />
      );
      break;
    case 'enum':
      control = (
        <SelectControl
          id={id}
          value={current}
          options={enumMembers(spec.enum).map((member) => ({
            label: member.name,
            value: member.value,
          }))}
          onChange={set}
          describedBy={describedBy}
        />
      );
      break;
    case 'select':
      control = (
        <SelectControl
          id={id}
          value={current}
          options={spec.options.map((option) => ({ label: String(option), value: option }))}
          onChange={set}
          describedBy={describedBy}
        />
      );
      break;
    case 'number':
      control = (
        <NumberControl
          id={id}
          label={meta.label}
          value={typeof current === 'number' ? current : undefined}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          slider={spec.slider}
          unit={spec.unit}
          onChange={set}
          describedBy={describedBy}
        />
      );
      break;
    case 'text':
      control = (
        <TextControl
          id={id}
          value={typeof current === 'string' ? current : ''}
          suggestions={spec.suggestions}
          isValid={spec.validate === 'locale' ? isValidLocale : undefined}
          onChange={set}
          describedBy={describedBy}
        />
      );
      break;
    case 'background':
    case 'priceFormat':
    case 'priceFormatter':
    case 'timeFormatter':
      return null;
  }

  return (
    <OptionRow
      meta={meta}
      path={scopedPath(scope, meta.path)}
      codeTag={optionTag(scope, meta.path)}
      labelFor={id}
      describedBy={describedBy}
      modified={value !== undefined}
      defaultText={formatDefault(meta, defaultValue)}
      onReset={() => {
        studio.getState().resetOption(scope, meta.path);
      }}
    >
      {control}
      {meta.notice === 'attribution' && current === false && (
        <p
          role="note"
          className="col-span-full pb-1 pl-3 text-[11.5px] leading-snug text-amber-700 dark:text-amber-400"
        >
          The Lightweight Charts™ license asks you to credit TradingView elsewhere on your page, for
          example with a visible link to tradingview.com.
        </p>
      )}
    </OptionRow>
  );
}

function BackgroundOption({ meta }: { meta: OptionMeta }) {
  const { defaults, studio } = useServices();
  const stored = useStudio((state) => state.config.chart.layout?.background);
  const background: PlainObject = { ...defaults.chart.layout.background, ...stored };
  const gradient = background.type === ColorType.VerticalGradient;
  const { setChartOption, resetChartOption } = studio.getState();
  const colorOf = (key: string): string => {
    const value = background[key] ?? background.color;
    return typeof value === 'string' ? value : '#FFFFFF';
  };

  const switchTo = (next: 'solid' | 'gradient') => {
    if (next === 'gradient') {
      const color = colorOf('color');
      setChartOption('layout.background', {
        type: ColorType.VerticalGradient,
        topColor: color,
        bottomColor: color,
      });
    } else {
      setChartOption('layout.background', { type: ColorType.Solid, color: colorOf('topColor') });
    }
  };

  const colorRow = (key: string, label: string) => (
    <BackgroundColor
      key={key}
      codeTag={optionTag(CHART_SCOPE, `${meta.path}.${key}`)}
      label={label}
      value={colorOf(key)}
      modified={isPlainObject(stored) && stored[key as keyof typeof stored] !== undefined}
      onChange={(value) => {
        if (value === undefined) resetChartOption(`layout.background.${key}`);
        else setChartOption(`layout.background.${key}`, value);
      }}
    />
  );

  return (
    <OptionRow
      meta={meta}
      path={meta.path}
      codeTag={optionTag(CHART_SCOPE, meta.path)}
      modified={stored !== undefined}
      defaultText="solid, '#FFFFFF'"
      onReset={() => {
        resetChartOption('layout.background');
      }}
      below={
        gradient
          ? [colorRow('topColor', 'Top'), colorRow('bottomColor', 'Bottom')]
          : colorRow('color', 'Color')
      }
    >
      <div
        role="radiogroup"
        aria-label="Background type"
        className="flex h-7 w-full rounded border border-app-border p-0.5 text-[11.5px]"
      >
        {(['solid', 'gradient'] as const).map((type) => {
          const checked = (type === 'gradient') === gradient;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => {
                if (!checked) switchTo(type);
              }}
              className={`flex-1 rounded-sm capitalize ${checked ? 'bg-app-subtle font-medium text-app-text shadow-sm' : 'text-app-muted'}`}
            >
              {type}
            </button>
          );
        })}
      </div>
    </OptionRow>
  );
}

function BackgroundColor(props: {
  codeTag: string;
  label: string;
  value: string;
  modified: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { studio } = useServices();
  const id = useId();
  return (
    <SubRow id={id} label={props.label} modified={props.modified} codeTag={props.codeTag}>
      <ColorControl
        id={id}
        label={`Background ${props.label.toLowerCase()}`}
        value={props.value}
        swatches={() => configSwatches(studio.getState().config)}
        onChange={props.onChange}
      />
    </SubRow>
  );
}

const PRICE_FORMAT_TYPES = ['price', 'volume', 'percent'] as const;

/** A series' `priceFormat`: the type, then precision and minimum move below it. */
function PriceFormatOption({ meta, scope }: { meta: OptionMeta; scope: OptionScope }) {
  const { studio } = useServices();
  const { value, defaultValue } = useScopedValue(scope, meta.path);
  const stored = isPlainObject(value) ? value : {};
  const current = { ...(isPlainObject(defaultValue) ? defaultValue : {}), ...stored };
  const id = useId();
  const precisionId = useId();
  const minMoveId = useId();
  const set = (key: string, next: unknown) => {
    const { setOption, resetOption } = studio.getState();
    if (next === undefined) resetOption(scope, `${meta.path}.${key}`);
    else setOption(scope, `${meta.path}.${key}`, next);
  };
  const numberOf = (key: string) => (typeof current[key] === 'number' ? current[key] : undefined);

  return (
    <OptionRow
      meta={meta}
      path={scopedPath(scope, meta.path)}
      codeTag={optionTag(scope, meta.path)}
      labelFor={id}
      modified={value !== undefined}
      defaultText={formatDefault(meta, defaultValue)}
      onReset={() => {
        studio.getState().resetOption(scope, meta.path);
      }}
      below={[
        <SubRow
          key="precision"
          id={precisionId}
          codeTag={optionTag(scope, `${meta.path}.precision`)}
          label="Precision"
          modified={stored.precision !== undefined}
        >
          <NumberControl
            id={precisionId}
            label="Precision"
            value={numberOf('precision')}
            min={0}
            max={10}
            step={1}
            onChange={(next) => {
              set('precision', next);
            }}
          />
        </SubRow>,
        <SubRow
          key="minMove"
          id={minMoveId}
          codeTag={optionTag(scope, `${meta.path}.minMove`)}
          label="Minimum move"
          modified={stored.minMove !== undefined}
        >
          <NumberControl
            id={minMoveId}
            label="Minimum move"
            value={numberOf('minMove')}
            min={0}
            max={1000}
            step={0.01}
            onChange={(next) => {
              set('minMove', next);
            }}
          />
        </SubRow>,
      ]}
    >
      <SelectControl
        id={id}
        value={current.type}
        options={PRICE_FORMAT_TYPES.map((type) => ({ label: type, value: type }))}
        onChange={(next) => {
          set('type', next);
        }}
      />
    </OptionRow>
  );
}

function formatDefault(meta: OptionMeta, value: unknown): string {
  if (value === undefined) return meta.defaultText?.replaceAll('`', '') ?? 'none';
  if (meta.control.kind === 'enum') {
    const name = enumMemberName(meta.control.enum, value);
    if (name) return `${meta.control.enum}.${name}`;
  }
  if (typeof value === 'string') return `'${value}'`;
  return typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : JSON.stringify(value);
}
