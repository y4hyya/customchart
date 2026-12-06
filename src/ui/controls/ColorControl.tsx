import { useState } from 'react';

import { isValidColor, toHexColor } from './color.ts';

interface ColorControlProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * A swatch (native picker) inside a text field that accepts any CSS color. What the user types is
 * stored exactly as typed, so the exported code shows the same string.
 */
export function ColorControl({ id, label, value, onChange }: ColorControlProps) {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  // The value changed from outside (reset, load, picker): show it instead of the draft.
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }
  const valid = isValidColor(draft);

  return (
    <div
      className={`flex h-7 items-center gap-1.5 rounded border bg-app-panel pl-1 focus-within:border-app-accent ${
        valid ? 'border-app-border' : 'border-app-danger focus-within:border-app-danger'
      }`}
    >
      <input
        type="color"
        aria-label={`${label} picker`}
        value={toHexColor(value)}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="size-5 shrink-0 cursor-pointer rounded-sm border-0 bg-transparent p-0 ring-1 ring-black/15 dark:ring-white/20 [&::-moz-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-sm [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0"
      />
      <input
        id={id}
        type="text"
        value={draft}
        title={draft}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!valid}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (isValidColor(next)) onChange(next.trim());
        }}
        onBlur={() => {
          setDraft(value);
        }}
        className="h-full w-full min-w-0 bg-transparent pr-1.5 font-mono text-[11.5px] text-app-text outline-none"
      />
    </div>
  );
}
