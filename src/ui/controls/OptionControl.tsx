import { ColorType } from 'lightweight-charts';
import { BookOpen, RotateCcw } from 'lucide-react';
import { Tooltip } from 'radix-ui';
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
import { NumberControl } from './NumberControl.tsx';
import { SelectControl } from './SelectControl.tsx';
import { isValidLocale, TextControl } from './TextControl.tsx';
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

/** An indented row under an option (background colors, price format details, series fields). */
export function SubRow(props: {
  id: string;
  label: string;
  modified: boolean;
  children: ReactNode;
  /** The tag of the code lines that show this value (see src/state/codeTags.ts). */
  codeTag?: string;
  /** Shown as a reset button when set and the value is modified. */
  onReset?: () => void;
}) {
  return (
    <div className="flex h-9 items-center gap-1.5 pl-3" data-code-tag={props.codeTag}>
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${props.modified ? 'bg-app-accent' : ''}`}
      />
      <label htmlFor={props.id} className="min-w-0 flex-1 truncate text-[12.5px] text-app-muted">
        {props.label}
      </label>
      <div className="flex w-[148px] shrink-0 justify-end">{props.children}</div>
      {props.onReset ? (
        <ResetButton label={props.label} modified={props.modified} onReset={props.onReset} />
      ) : (
        <span className="w-[22px] shrink-0" />
      )}
    </div>
  );
}

function ResetButton(props: { label: string; modified: boolean; onReset: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onReset}
      disabled={!props.modified}
      aria-label={`Reset ${props.label}`}
      title="Reset to default"
      className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:invisible"
    >
      <RotateCcw className="size-3.5" aria-hidden />
    </button>
  );
}

interface OptionRowProps {
  meta: OptionMeta;
  /** The option's full path, for `data-option-path`. */
  path: string;
  /** The tag of the code lines that show the option (see src/state/codeTags.ts). */
  codeTag: string;
  labelFor?: string;
  describedBy?: string;
  modified: boolean;
  defaultText: string;
  onReset: () => void;
  children: ReactNode;
  below?: ReactNode;
}

function OptionRow({
  meta,
  path,
  codeTag,
  labelFor,
  describedBy,
  modified,
  defaultText,
  onReset,
  children,
  below,
}: OptionRowProps) {
  const [control, ...rest] = Array.isArray(children) ? (children as ReactNode[]) : [children];
  return (
    <div className="group/row" data-option-path={path}>
      <div className="flex h-9 items-center gap-1.5" data-code-tag={codeTag}>
        <span
          aria-hidden
          title={modified ? 'Modified' : undefined}
          className={`size-1.5 shrink-0 rounded-full ${modified ? 'bg-app-accent' : ''}`}
        />
        {/* The docs link shows on hover over the end of the label slot, so it takes no width. */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <label htmlFor={labelFor} className="truncate text-[13px]">
                {meta.label}
              </label>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                side="right"
                align="start"
                sideOffset={12}
                collisionPadding={8}
                className="z-50 max-w-72 rounded-md border border-app-border bg-app-panel px-3 py-2 text-xs leading-relaxed text-app-text shadow-lg"
              >
                <p className="whitespace-pre-line">{meta.description}</p>
                <p className="mt-1.5 text-app-muted">
                  Default: <code className="font-mono text-app-text">{defaultText}</code>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-app-muted">{meta.path}</p>
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
          <a
            href={meta.docsUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`${meta.label}: API docs`}
            title="Open the API docs"
            className="absolute right-0 rounded bg-app-panel p-0.5 text-app-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-app-text focus-visible:opacity-100"
          >
            <BookOpen className="size-3" aria-hidden />
          </a>
        </div>
        <div className="flex w-[148px] shrink-0 justify-end">{control}</div>
        <ResetButton
          label={`${meta.group ? `${meta.group} ` : ''}${meta.label}`}
          modified={modified}
          onReset={onReset}
        />
      </div>
      {describedBy && (
        <span id={describedBy} className="sr-only">
          {meta.description}
        </span>
      )}
      {rest}
      {below}
    </div>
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
