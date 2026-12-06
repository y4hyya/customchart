interface ToggleControlProps {
  id: string;
  value: boolean;
  onChange: (value: boolean) => void;
  describedBy?: string;
  disabled?: boolean;
}

export function ToggleControl({ id, value, onChange, describedBy, disabled }: ToggleControlProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={value}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => {
        onChange(!value);
      }}
      className={`relative ml-auto flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
        value ? 'bg-app-accent' : 'bg-app-border'
      }`}
    >
      <span
        aria-hidden
        className={`absolute size-3.5 rounded-full bg-white shadow-sm transition-transform ${
          value ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}
