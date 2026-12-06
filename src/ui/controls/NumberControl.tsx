import { useState } from 'react';

interface NumberControlProps {
  id: string;
  label: string;
  /** Undefined when the option has no default number ("auto"). */
  value: number | undefined;
  min: number;
  max: number;
  step: number;
  slider?: boolean;
  unit?: string;
  onChange: (value: number | undefined) => void;
  describedBy?: string;
}

/** A number field, optionally with a slider. Typed numbers outside min/max are still allowed. */
export function NumberControl(props: NumberControlProps) {
  const { id, label, value, min, max, step, slider, unit, onChange, describedBy } = props;
  const [draft, setDraft] = useState(value === undefined ? '' : String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value === undefined ? '' : String(value));
  }

  return (
    <div className="flex items-center gap-1.5">
      {slider && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={step}
          value={value ?? min}
          onChange={(event) => {
            onChange(Number(event.target.value));
          }}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-app-accent"
        />
      )}
      <div
        className={`flex h-7 items-center rounded border border-app-border bg-app-panel focus-within:border-app-accent ${
          slider ? 'w-[60px] shrink-0' : 'w-full'
        }`}
      >
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={draft}
          placeholder="auto"
          aria-describedby={describedBy}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            if (text.trim() === '') {
              onChange(undefined);
              return;
            }
            const next = Number(text);
            if (Number.isFinite(next)) onChange(next);
          }}
          onBlur={() => {
            setDraft(value === undefined ? '' : String(value));
          }}
          className="h-full w-full min-w-0 bg-transparent px-1.5 font-mono text-[11.5px] text-app-text outline-none placeholder:text-app-muted [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit && !slider && <span className="pr-1.5 text-[11px] text-app-muted">{unit}</span>}
      </div>
    </div>
  );
}
