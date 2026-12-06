import { Settings2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, type ReactNode } from 'react';

import type { CodegenSettings } from '../../codegen/settings.ts';
import { rootSource } from '../../data/seriesData.ts';
import { sourceKey } from '../../data/binance.ts';
import { useCodegen, useData, useServices, useStudio } from '../../state/context.tsx';

/** The spec's warning threshold: past this, embedded data makes the file large. */
const MANY_CANDLES = 1000;
const DEFAULT_FIXED = { width: 800, height: 400 };

/** The gear menu: data mode, sizing, semicolons and quotes for every code target. */
export function CodeSettings({ fileSize }: { fileSize: number }) {
  const { codegen } = useServices();
  const settings = useCodegen((state) => state.settings);
  const set = (patch: Partial<CodegenSettings>) => {
    codegen.getState().setSettings(patch);
  };
  const sizing = settings.sizing;
  const fixed = sizing.mode === 'fixed' ? sizing : { mode: 'fixed' as const, ...DEFAULT_FIXED };

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Code settings"
        title="Code settings"
        className="rounded p-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text data-[state=open]:bg-app-subtle data-[state=open]:text-app-text"
      >
        <Settings2 className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Code settings"
          className="z-50 w-72 rounded-md border border-app-border bg-app-panel p-3 text-[13px] text-app-text shadow-lg"
        >
          <Group title="Data">
            <Choice
              name="data-mode"
              checked={settings.dataMode === 'fetch'}
              onChange={() => {
                set({ dataMode: 'fetch' });
              }}
            >
              Fetch from Binance
            </Choice>
            <Choice
              name="data-mode"
              checked={settings.dataMode === 'inline'}
              onChange={() => {
                set({ dataMode: 'inline' });
              }}
            >
              Embed the loaded candles
            </Choice>
            {settings.dataMode === 'inline' && <EmbeddedNote fileSize={fileSize} />}
          </Group>
          <Group title="Size">
            <Choice
              name="sizing"
              checked={sizing.mode === 'autoSize'}
              onChange={() => {
                set({ sizing: { mode: 'autoSize' } });
              }}
            >
              Fill the container (<code className="font-mono text-[12px]">autoSize</code>)
            </Choice>
            <Choice
              name="sizing"
              checked={sizing.mode === 'fixed'}
              onChange={() => {
                set({ sizing: fixed });
              }}
            >
              Fixed size
            </Choice>
            {sizing.mode === 'fixed' && (
              <div className="flex items-center gap-1.5 pt-1 pl-6 text-app-muted">
                <SizeInput
                  label="Width"
                  value={sizing.width}
                  onChange={(width) => {
                    set({ sizing: { ...sizing, width } });
                  }}
                />
                ×
                <SizeInput
                  label="Height"
                  value={sizing.height}
                  onChange={(height) => {
                    set({ sizing: { ...sizing, height } });
                  }}
                />
                px
              </div>
            )}
          </Group>
          <Group title="Style">
            <label className="flex h-7 items-center gap-2">
              <input
                type="checkbox"
                checked={settings.semicolons}
                onChange={(event) => {
                  set({ semicolons: event.target.checked });
                }}
                className="accent-app-accent"
              />
              Semicolons
            </label>
            <div role="radiogroup" aria-label="Quotes" className="flex h-7 items-center gap-3">
              <span className="text-app-muted">Quotes</span>
              {(['single', 'double'] as const).map((quotes) => (
                <label key={quotes} className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="quotes"
                    checked={settings.quotes === quotes}
                    onChange={() => {
                      set({ quotes });
                    }}
                    className="accent-app-accent"
                  />
                  <span className="font-mono text-[12px]">
                    {quotes === 'single' ? "'a'" : '"a"'}
                  </span>
                </label>
              ))}
            </div>
          </Group>
          <p className="mt-1 text-[11.5px] leading-snug text-app-muted">
            Applies to every tab. JSON has only the options.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mb-2.5 border-0 p-0">
      <legend className="mb-0.5 text-[11px] font-medium tracking-wide text-app-muted uppercase">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Choice(props: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex h-7 items-center gap-2">
      <input
        type="radio"
        name={props.name}
        checked={props.checked}
        onChange={props.onChange}
        className="accent-app-accent"
      />
      <span>{props.children}</span>
    </label>
  );
}

function SizeInput(props: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {props.label}
      </label>
      <input
        id={id}
        type="number"
        min={50}
        max={4000}
        step={10}
        value={props.value}
        onChange={(event) => {
          const value = Math.round(event.target.valueAsNumber);
          if (Number.isFinite(value) && value >= 50 && value <= 4000) props.onChange(value);
        }}
        className="h-7 w-[72px] rounded border border-app-border bg-app-subtle px-1.5 font-mono text-[12px] text-app-text tabular-nums outline-none focus:border-app-accent"
      />
    </>
  );
}

/** How many candles the code embeds (or that it fetches until they've loaded). */
function EmbeddedNote({ fileSize }: { fileSize: number }) {
  const config = useStudio((state) => state.config);
  const source = config.series
    .map((series) => rootSource(config.dataSources, series.dataSourceId))
    .find((item) => item !== undefined);
  const entry = useData((state) => (source ? state.entries[sourceKey(source)] : undefined));
  let text: string;
  let warn = false;
  if (!source) text = 'No series, so there is nothing to embed.';
  else if (entry?.status !== 'ready') text = 'Until the candles load, the code fetches them.';
  else {
    const count = entry.result.candles.length;
    warn = count > MANY_CANDLES;
    const size = Math.max(1, Math.round(fileSize / 1024));
    text = `Embeds ${count.toLocaleString('en-US')} candles: the file is ${String(size)} KB.`;
  }
  return (
    <p
      className={`pl-6 text-[11.5px] leading-snug ${warn ? 'text-amber-700 dark:text-amber-400' : 'text-app-muted'}`}
    >
      {text}
      {warn ? ' That makes a large file.' : ''}
    </p>
  );
}
