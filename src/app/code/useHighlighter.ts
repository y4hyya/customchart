import { useEffect, useState } from 'react';

type HighlightModule = typeof import('./highlight.ts');

let loaded: HighlightModule | undefined;
let loading: Promise<HighlightModule> | undefined;

/** The tokenizer, once its chunk has loaded (null until then). */
export function useHighlighter(): HighlightModule['tokenize'] | null {
  const [module, setModule] = useState(loaded);
  useEffect(() => {
    if (module) return;
    let current = true;
    loading ??= import('./highlight.ts');
    loading.then(
      (result) => {
        loaded = result;
        if (current) setModule(result);
      },
      () => {
        // Highlighting is optional: keep plain text if the chunk can't load.
        loading = undefined;
      },
    );
    return () => {
      current = false;
    };
  }, [module]);
  return module?.tokenize ?? null;
}
