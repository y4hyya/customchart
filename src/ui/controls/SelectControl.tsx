export interface SelectOption {
  label: string;
  value: string | number;
}

interface SelectControlProps {
  id: string;
  value: unknown;
  options: readonly SelectOption[];
  onChange: (value: string | number) => void;
  describedBy?: string;
}

/** A native select. Values keep their type (numbers stay numbers). */
export function SelectControl({ id, value, options, onChange, describedBy }: SelectControlProps) {
  return (
    <select
      id={id}
      value={String(value)}
      aria-describedby={describedBy}
      onChange={(event) => {
        const option = options.find((item) => String(item.value) === event.target.value);
        if (option) onChange(option.value);
      }}
      className="h-7 w-full rounded border border-app-border bg-app-panel px-1.5 text-xs text-app-text outline-none focus:border-app-accent"
    >
      {options.map((option) => (
        <option key={String(option.value)} value={String(option.value)}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
