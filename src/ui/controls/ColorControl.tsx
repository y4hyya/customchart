import { Pipette } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { RgbaColorPicker } from 'react-colorful';

import { formatLike, isValidColor, toRgba } from './color.ts';

interface ColorControlProps {
  id: string;
  label: string;
  /** Undefined when the option has no default color (it inherits one). */
  value: string | undefined;
  placeholder?: string;
  swatches?: () => readonly string[];
  onChange: (value: string | undefined) => void;
  describedBy?: string;
}

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperApi {
  open: () => Promise<EyeDropperResult>;
}

function eyeDropper(): EyeDropperApi | null {
  const constructor = (window as { EyeDropper?: new () => EyeDropperApi }).EyeDropper;
  return constructor ? new constructor() : null;
}

/**
 * A swatch that opens a picker (with alpha, swatches and an eyedropper where supported) inside a
 * text field that accepts any CSS color. Typed values are stored exactly as typed; picked values
 * keep the format of the current value.
 */
export function ColorControl(props: ColorControlProps) {
  const { id, label, value, placeholder, swatches, onChange, describedBy } = props;
  const [draft, setDraft] = useState(value ?? '');
  const [shown, setShown] = useState(value);
  // The value changed from outside (reset, undo, load, picker): show it instead of the draft.
  if (value !== shown) {
    setShown(value);
    setDraft(value ?? '');
  }
  const valid =
    draft.trim() === '' ? value === undefined || placeholder !== undefined : isValidColor(draft);
  const pick = (next: string) => {
    onChange(next);
  };

  return (
    <div
      className={`flex h-7 items-center gap-1.5 rounded border bg-app-panel pl-1 focus-within:border-app-accent ${
        valid ? 'border-app-border' : 'border-app-danger focus-within:border-app-danger'
      }`}
    >
      <Popover.Root>
        <Popover.Trigger
          aria-label={`${label}: open color picker`}
          className="checkerboard size-5 shrink-0 cursor-pointer overflow-hidden rounded-sm ring-1 ring-black/15 dark:ring-white/20"
        >
          <span className="block size-full" style={{ background: value ?? 'transparent' }} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="start"
            sideOffset={6}
            className="z-50 w-[212px] rounded-lg border border-app-border bg-app-panel p-2.5 shadow-lg"
          >
            <PickerBody value={value} swatches={swatches} onPick={pick} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <input
        id={id}
        type="text"
        value={draft}
        title={draft}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!valid}
        aria-describedby={describedBy}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (next.trim() === '' && placeholder !== undefined) onChange(undefined);
          else if (isValidColor(next)) onChange(next.trim());
        }}
        onBlur={() => {
          setDraft(value ?? '');
        }}
        className="h-full w-full min-w-0 bg-transparent pr-1.5 font-mono text-[11.5px] text-app-text outline-none placeholder:text-app-muted"
      />
    </div>
  );
}

function PickerBody({
  value,
  swatches,
  onPick,
}: {
  value: string | undefined;
  swatches: (() => readonly string[]) | undefined;
  onPick: (value: string) => void;
}) {
  const current = value !== undefined && isValidColor(value) ? value : '#000000';
  const dropper = 'EyeDropper' in window;
  return (
    <div className="flex flex-col gap-2.5">
      <RgbaColorPicker
        color={toRgba(current)}
        onChange={(color) => {
          onPick(formatLike(current, color));
        }}
        style={{ width: '100%', height: 150 }}
      />
      {swatches && (
        <div className="flex flex-wrap gap-1.5" aria-label="Colors used in this chart">
          {swatches().map((swatch) => (
            <button
              key={swatch}
              type="button"
              title={swatch}
              aria-label={`Use ${swatch}`}
              onClick={() => {
                onPick(swatch);
              }}
              className="checkerboard size-5 overflow-hidden rounded-sm ring-1 ring-black/15 dark:ring-white/20"
            >
              <span className="block size-full" style={{ background: swatch }} />
            </button>
          ))}
        </div>
      )}
      {dropper && (
        <button
          type="button"
          onClick={() => {
            void eyeDropper()
              ?.open()
              .then((result) => {
                onPick(result.sRGBHex);
              })
              .catch(() => {
                // The user cancelled.
              });
          }}
          className="flex items-center justify-center gap-1.5 rounded border border-app-border py-1 text-xs text-app-muted hover:text-app-text"
        >
          <Pipette className="size-3.5" aria-hidden />
          Pick from screen
        </button>
      )}
    </div>
  );
}
