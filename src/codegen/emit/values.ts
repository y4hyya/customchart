import { isPlainObject, type PlainObject } from '../../config/paths.ts';
import { enumMemberName, type EnumRef } from '../../registry/enums.ts';
import type { CodeWriter } from '../lines.ts';

export interface ValueContext {
  quote: "'" | '"';
  /** Which enum, if any, the option at this path (relative to the options object) uses. */
  enumFor: (optionPath: string) => EnumRef | undefined;
  /** Records a name the code needs from lightweight-charts. */
  addImport: (name: string) => void;
}

/** Quotes like Prettier: the preferred quote, unless the string contains more of it than the other. */
export function quoteString(value: string, preferred: "'" | '"'): string {
  const other = preferred === "'" ? '"' : "'";
  const count = (quote: string) => value.split(quote).length - 1;
  const quote = count(preferred) > count(other) ? other : preferred;
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll(quote, `\\${quote}`)
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\t', '\\t');
  return `${quote}${escaped}${quote}`;
}

/** A number the way Prettier prints it: JavaScript's shortest form, with `e+` as `e`. */
export function printNumber(value: number): string {
  return String(value).replace('e+', 'e');
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Prettier never breaks after keys narrower than tabWidth (2) + 3. */
const SHORT_KEY_WIDTH = 5;

export function printKey(key: string, quote: "'" | '"'): string {
  return IDENTIFIER.test(key) ? key : quoteString(key, quote);
}

export function printScalar(value: unknown, optionPath: string, context: ValueContext): string {
  const enumRef = context.enumFor(optionPath);
  if (enumRef) {
    const member = enumMemberName(enumRef, value);
    if (member !== undefined) {
      context.addImport(enumRef);
      return `${enumRef}.${member}`;
    }
  }
  if (typeof value === 'string') return quoteString(value, context.quote);
  if (typeof value === 'number') return printNumber(value);
  if (typeof value === 'boolean') return String(value);
  if (value === null) return 'null';
  throw new Error(`Can't print the value at ${optionPath}`);
}

/**
 * Writes the properties of an options object, one option per line, objects always expanded.
 * `pathPrefix` namespaces the highlight tags (e.g. 'chart'); `optionPath` is the path inside the
 * options object (used for enums).
 */
export function writeProperties(
  writer: CodeWriter,
  value: PlainObject,
  context: ValueContext,
  pathPrefix: string,
  optionPath = '',
): void {
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;
    const childOptionPath = optionPath === '' ? key : `${optionPath}.${key}`;
    const tag = `${pathPrefix}.${childOptionPath}`;
    const printedKey = printKey(key, context.quote);
    if (isPlainObject(item)) {
      writer.line(`${printedKey}: {`, [tag]);
      writer.indented(() => {
        writeProperties(writer, item, context, pathPrefix, childOptionPath);
      });
      writer.line('},', [tag]);
    } else {
      const printed = printScalar(item, childOptionPath, context);
      const line = `${printedKey}: ${printed},`;
      // Like Prettier: a string that doesn't fit moves under its key, unless the key is short.
      if (!writer.fits(line) && typeof item === 'string' && printedKey.length >= SHORT_KEY_WIDTH) {
        writer.line(`${printedKey}:`, [tag]);
        writer.indented(() => {
          writer.line(`${printed},`, [tag]);
        });
      } else {
        writer.line(line, [tag]);
      }
    }
  }
}
