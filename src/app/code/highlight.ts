import { normalizeTokens, Prism, type Token } from 'prism-react-renderer';

import type { CodeLanguage } from '../../codegen/index.ts';

const GRAMMARS: Record<CodeLanguage, string> = {
  html: 'markup',
  js: 'javascript',
  ts: 'typescript',
  tsx: 'tsx',
  json: 'json',
};

export type { Token };

/** Prism tokens, one array per line. Loaded lazily: the code shows as plain text until then. */
export function tokenize(code: string, language: CodeLanguage): Token[][] {
  const grammar = Prism.languages[GRAMMARS[language]];
  return grammar ? normalizeTokens(Prism.tokenize(code, grammar)) : [];
}
