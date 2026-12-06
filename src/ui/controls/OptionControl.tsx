import { ColorType } from 'lightweight-charts';
import { BookOpen, RotateCcw } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { memo, useId, type ReactNode } from 'react';

import { getPath, isPlainObject, leafPaths, type PlainObject } from '../../config/paths.ts';
import { enumMemberName, enumMembers } from '../../registry/enums.ts';
import type { OptionMeta } from '../../registry/types.ts';
import { useServices, useStudio } from '../../state/context.tsx';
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

/** Colors already used in the chart, then a small palette. */
function chartSwatches(chart: unknown): string[] {
  const used = leafPaths(chart)
    .filter((path) => /color$/i.test(path))
    .map((path) => getPath(chart, path))
    .filter((value): value is string => typeof value === 'string' && isValidColor(value));
  return [...new Set([...used, ...PALETTE])].slice(0, 16);
}

/** One chart option: modified dot, label with description tooltip, docs link, control, reset. */
export const OptionControl = memo(function OptionControl({ meta }: { meta: OptionMeta }) {
  if (meta.control.kind === 'background') return <BackgroundOption meta={meta} />;
  return <SimpleOption meta={meta} />;
});

function SimpleOption({ meta }: { meta: OptionMeta }) {
  const { defaults, studio } = useServices();
  const value = useStudio((state) => getPath(state.config.chart, meta.path));
  const defaultValue = getPath(defaults.chart, meta.path);
  const id = useId();
  const describedBy = `${id}-description`;
  const current = value ?? defaultValue;
  const set = (next: unknown) => {
    const { setChartOption, resetChartOption } = studio.getState();
    if (next === undefined) resetChartOption(meta.path);
    else setChartOption(meta.path, next);
  };

  let control: ReactNode;
  const spec = meta.control;
  switch (spec.kind) {
    case 'color':
      control = (
        <ColorControl
          id={id}
          label={meta.label}
          value={typeof current === 'string' ? current : undefined}
          placeholder={defaultValue === undefined ? 'auto' : undefined}
          swatches={() => chartSwatches(studio.getState().config.chart)}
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
      return null;
  }

  return (
    <OptionRow
      meta={meta}
      labelFor={id}
      describedBy={describedBy}
      modified={value !== undefined}
      defaultText={formatDefault(meta, defaultValue)}
      onReset={() => {
        studio.getState().resetChartOption(meta.path);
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
  label: string;
  value: string;
  modified: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { studio } = useServices();
  const id = useId();
  return (
    <div className="flex h-9 items-center gap-1.5 pl-3">
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${props.modified ? 'bg-app-accent' : ''}`}
      />
      <label htmlFor={id} className="min-w-0 flex-1 truncate text-[12.5px] text-app-muted">
        {props.label}
      </label>
      <div className="w-[148px] shrink-0">
        <ColorControl
          id={id}
          label={`Background ${props.label.toLowerCase()}`}
          value={props.value}
          swatches={() => chartSwatches(studio.getState().config.chart)}
          onChange={props.onChange}
        />
      </div>
      <span className="w-[22px] shrink-0" />
    </div>
  );
}

interface OptionRowProps {
  meta: OptionMeta;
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
    <div className="group/row" data-option-path={meta.path}>
      <div className="flex h-9 items-center gap-1.5">
        <span
          aria-hidden
          title={modified ? 'Modified' : undefined}
          className={`size-1.5 shrink-0 rounded-full ${modified ? 'bg-app-accent' : ''}`}
        />
        <div className="flex min-w-0 flex-1 items-center gap-1">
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
            className="shrink-0 rounded p-0.5 text-app-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-app-text focus-visible:opacity-100"
          >
            <BookOpen className="size-3" aria-hidden />
          </a>
        </div>
        <div className="flex w-[148px] shrink-0 justify-end">{control}</div>
        <button
          type="button"
          onClick={onReset}
          disabled={!modified}
          aria-label={`Reset ${meta.group ? `${meta.group} ` : ''}${meta.label}`}
          title="Reset to default"
          className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:invisible"
        >
          <RotateCcw className="size-3.5" aria-hidden />
        </button>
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
