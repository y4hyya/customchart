import { useId } from 'react';

import {
  DATE_STYLES,
  DEFAULT_PRICE_FORMATTER,
  DEFAULT_TIME_FORMATTER,
  isValidCurrency,
  LOCAL_TIME_ZONE,
  normalizePriceFormatter,
  normalizeTimeFormatter,
  PRICE_PRESETS,
  TIME_STYLES,
  type PricePreset,
} from '../../config/formatters.ts';
import { getPath } from '../../config/paths.ts';
import type { OptionMeta } from '../../registry/types.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import { optionTag } from '../../state/codeTags.ts';
import { CHART_SCOPE } from '../../state/scopes.ts';
import { NumberControl } from './NumberControl.tsx';
import { OptionRow, SubRow } from './OptionRow.tsx';
import { SelectControl } from './SelectControl.tsx';
import { TextControl } from './TextControl.tsx';
import { ToggleControl } from './ToggleControl.tsx';

/** The select value for "no preset": the library formats on its own. */
const OFF = '';

const PRESET_LABELS: Record<PricePreset, string> = {
  currency: 'Currency',
  compact: 'Compact',
  decimal: 'Number',
  percent: 'Percent',
};

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'INR', 'TRY'];

const MAX_DECIMALS = 8;

/** The preset stored at a chart option, in canonical form, and a writer that replaces it. */
function usePreset<T>(path: string, normalize: (value: unknown) => T | undefined) {
  const { studio } = useServices();
  const stored = useStudio((state) => getPath(state.config.chart, path));
  const write = (next: T | undefined) => {
    const { setChartOption, resetChartOption } = studio.getState();
    if (next === undefined) resetChartOption(path);
    else setChartOption(path, next);
  };
  return { spec: normalize(stored), write };
}

/** The chart's locale, which the presets format for (undefined: the viewer's). */
function useLocale(): string | undefined {
  return useStudio((state) => state.config.chart.localization?.locale);
}

/** `localization.priceFormatter`: an `Intl.NumberFormat` preset, with currency and decimals. */
export function PriceFormatterOption({ meta }: { meta: OptionMeta }) {
  const { spec, write } = usePreset(meta.path, normalizePriceFormatter);
  const id = useId();
  const currencyId = useId();
  const decimalsId = useId();
  const describedBy = `${id}-description`;
  const codeTag = optionTag(CHART_SCOPE, meta.path);

  const below = spec
    ? [
        spec.preset === 'currency' && (
          <SubRow
            key="currency"
            id={currencyId}
            label="Currency"
            codeTag={codeTag}
            modified={spec.currency !== DEFAULT_PRICE_FORMATTER.currency}
          >
            <TextControl
              id={currencyId}
              value={spec.currency ?? ''}
              suggestions={CURRENCIES}
              isValid={isValidCurrency}
              onChange={(next) => {
                if (next !== undefined) write({ ...spec, currency: next.toUpperCase() });
              }}
            />
          </SubRow>
        ),
        <SubRow
          key="decimals"
          id={decimalsId}
          label="Decimals"
          codeTag={codeTag}
          modified={spec.decimals !== DEFAULT_PRICE_FORMATTER.decimals}
        >
          <NumberControl
            id={decimalsId}
            label="Decimals"
            value={spec.decimals}
            min={0}
            max={MAX_DECIMALS}
            step={1}
            onChange={(next) => {
              if (
                next !== undefined &&
                Number.isInteger(next) &&
                next >= 0 &&
                next <= MAX_DECIMALS
              ) {
                write({ ...spec, decimals: next });
              }
            }}
          />
        </SubRow>,
      ]
    : undefined;

  return (
    <OptionRow
      meta={meta}
      path={meta.path}
      codeTag={codeTag}
      labelFor={id}
      describedBy={describedBy}
      modified={spec !== undefined}
      defaultText="none (each series' price format)"
      onReset={() => {
        write(undefined);
      }}
      below={below}
    >
      <SelectControl
        id={id}
        value={spec?.preset ?? OFF}
        describedBy={describedBy}
        options={[
          { label: 'Default', value: OFF },
          ...PRICE_PRESETS.map((preset) => ({ label: PRESET_LABELS[preset], value: preset })),
        ]}
        onChange={(next) => {
          if (next === OFF) {
            write(undefined);
            return;
          }
          const base = spec ?? DEFAULT_PRICE_FORMATTER;
          write(
            normalizePriceFormatter({
              ...base,
              preset: next,
              currency: base.currency ?? DEFAULT_PRICE_FORMATTER.currency,
            }),
          );
        }}
      />
    </OptionRow>
  );
}

let timeZoneList: readonly string[] | undefined;

/** UTC first, then every IANA time zone the browser knows. */
function timeZones(): readonly string[] {
  timeZoneList ??= [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])];
  return timeZoneList;
}

/** A fixed afternoon, to show what each style prints. */
const SAMPLE = new Date(Date.UTC(2026, 0, 31, 14, 5, 9));

function example(locale: string | undefined, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(SAMPLE);
  } catch {
    return options.dateStyle ?? options.timeStyle ?? '';
  }
}

/**
 * `localization.timeFormatter` with the time axis' `tickMarkFormatter`: times in a time zone
 * instead of UTC, with the crosshair label's date and time styles and the clock.
 */
export function TimeFormatterOption({ meta }: { meta: OptionMeta }) {
  const { spec, write } = usePreset(meta.path, normalizeTimeFormatter);
  const locale = useLocale();
  const id = useId();
  const dateId = useId();
  const timeId = useId();
  const clockId = useId();
  const describedBy = `${id}-description`;
  const codeTag = optionTag(CHART_SCOPE, meta.path);

  const current = spec?.timeZone;
  const zones = timeZones();
  // A zone from a shared link that this browser doesn't list still shows.
  const listed =
    current && current !== LOCAL_TIME_ZONE && !zones.includes(current)
      ? [current, ...zones]
      : zones;
  const zoneOptions = [
    { label: 'Default (UTC)', value: OFF },
    { label: "Viewer's time zone", value: LOCAL_TIME_ZONE },
    ...listed.map((zone) => ({ label: zone.replaceAll('_', ' '), value: zone })),
  ];

  const below = spec
    ? [
        <SubRow
          key="date"
          id={dateId}
          label="Crosshair date"
          codeTag={codeTag}
          modified={spec.dateStyle !== DEFAULT_TIME_FORMATTER.dateStyle}
        >
          <SelectControl
            id={dateId}
            value={spec.dateStyle}
            options={DATE_STYLES.map((style) => ({
              label: example(locale, { dateStyle: style }),
              value: style,
            }))}
            onChange={(next) => {
              write(normalizeTimeFormatter({ ...spec, dateStyle: next }));
            }}
          />
        </SubRow>,
        <SubRow
          key="time"
          id={timeId}
          label="Crosshair time"
          codeTag={codeTag}
          modified={spec.timeStyle !== DEFAULT_TIME_FORMATTER.timeStyle}
        >
          <SelectControl
            id={timeId}
            value={spec.timeStyle}
            options={TIME_STYLES.map((style) => ({
              label:
                style === 'none'
                  ? 'No time'
                  : example(locale, { timeStyle: style, hour12: spec.hour12 }),
              value: style,
            }))}
            onChange={(next) => {
              write(normalizeTimeFormatter({ ...spec, timeStyle: next }));
            }}
          />
        </SubRow>,
        <SubRow
          key="clock"
          id={clockId}
          label="12-hour clock"
          codeTag={codeTag}
          modified={spec.hour12 !== DEFAULT_TIME_FORMATTER.hour12}
        >
          <ToggleControl
            id={clockId}
            value={spec.hour12}
            onChange={(next) => {
              write({ ...spec, hour12: next });
            }}
          />
        </SubRow>,
      ]
    : undefined;

  return (
    <OptionRow
      meta={meta}
      path={meta.path}
      codeTag={codeTag}
      labelFor={id}
      describedBy={describedBy}
      modified={spec !== undefined}
      defaultText="none (UTC, the library's formats)"
      onReset={() => {
        write(undefined);
      }}
      below={below}
    >
      <SelectControl
        id={id}
        value={current ?? OFF}
        describedBy={describedBy}
        options={zoneOptions}
        onChange={(next) => {
          if (next === OFF) write(undefined);
          else write({ ...(spec ?? DEFAULT_TIME_FORMATTER), timeZone: String(next) });
        }}
      />
    </OptionRow>
  );
}
