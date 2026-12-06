import { useId, useState } from 'react';

interface TextControlProps {
  id: string;
  value: string;
  suggestions?: readonly string[];
  /** Returns false for text the chart can't take (it's kept in the field but not applied). */
  isValid?: (value: string) => boolean;
  onChange: (value: string | undefined) => void;
  describedBy?: string;
}

export function TextControl(props: TextControlProps) {
  const { id, value, suggestions, isValid = () => true, onChange, describedBy } = props;
  const listId = useId();
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }
  const valid = draft === '' || isValid(draft);

  return (
    <>
      <input
        id={id}
        type="text"
        value={draft}
        title={draft}
        list={suggestions ? listId : undefined}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!valid}
        aria-describedby={describedBy}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (next === '') onChange(undefined);
          else if (isValid(next)) onChange(next);
        }}
        onBlur={() => {
          setDraft(value);
        }}
        className="h-7 w-full min-w-0 rounded border border-app-border bg-app-panel px-1.5 text-[11.5px] text-app-text outline-none focus:border-app-accent aria-invalid:border-app-danger"
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
    </>
  );
}

export function isValidLocale(value: string): boolean {
  try {
    return Intl.getCanonicalLocales(value).length > 0;
  } catch {
    return false;
  }
}
