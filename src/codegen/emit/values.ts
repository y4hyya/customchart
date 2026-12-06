import { isPlainObject, type PlainObject } from '../../config/paths.ts';
import { enumMemberName, type EnumRef } from '../../registry/enums.ts';
import type { CodeWriter } from '../lines.ts';

/**
 * Code printed as is where a value would go: a function or a variable. When `key: head body`
 * doesn't fit, it breaks after `head` (an arrow's `=>`), the way Prettier breaks it. `tags`
 * replaces the line's tags (a value can show another option than its own path).
 */
export class RawCode {
  readonly head: string;
  readonly body: string | undefined;
  readonly tags: readonly string[] | undefined;

  constructor(head: string, options: { body?: string; tags?: readonly string[] } = {}) {
    this.head = head;
    this.body = options.body;
    this.tags = options.tags;
  }

  get code(): string {
    return this.body === undefined ? this.head : `${this.head} ${this.body}`;
  }
}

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
    .replaceAll('\t', '\\t')
    // Text from a share link could otherwise close the HTML export's <script> element
    // (`</script>`) or confuse its end (`<!--`).
    .replace(/<(?=[/!])/g, '\\x3C');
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
    if (item instanceof RawCode) {
      writeRawCode(writer, printedKey, item, item.tags ?? [tag]);
      continue;
    }
    if (Array.isArray(item)) {
      writeArray(writer, `${printedKey}: `, item, context, pathPrefix, childOptionPath);
      continue;
    }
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

function writeRawCode(
  writer: CodeWriter,
  printedKey: string,
  value: RawCode,
  tags: readonly string[],
): void {
  if (value.code === printedKey) {
    writer.line(`${printedKey},`, tags);
    return;
  }
  const line = `${printedKey}: ${value.code},`;
  if (writer.fits(line) || value.body === undefined) {
    writer.line(line, tags);
    return;
  }
  writer.line(`${printedKey}: ${value.head}`, tags);
  writer.indented(() => {
    writer.line(`${value.body ?? ''},`, tags);
  });
}

/**
 * An array value: objects one per item, always expanded like the options objects; scalars on
 * one line if they fit, else one per line.
 */
function writeArray(
  writer: CodeWriter,
  prefix: string,
  items: readonly unknown[],
  context: ValueContext,
  pathPrefix: string,
  optionPath: string,
): void {
  const tag = [`${pathPrefix}.${optionPath}`];
  if (items.length === 0) {
    writer.line(`${prefix}[],`, tag);
    return;
  }
  if (!items.some(isPlainObject)) {
    const printed = items.map((item) => printScalar(item, optionPath, context));
    const flat = `${prefix}[${printed.join(', ')}],`;
    if (writer.fits(flat)) {
      writer.line(flat, tag);
      return;
    }
    writer.line(`${prefix}[`, tag);
    writer.indented(() => {
      for (const item of printed) writer.line(`${item},`, tag);
    });
    writer.line('],', tag);
    return;
  }
  writer.line(`${prefix}[`, tag);
  writer.indented(() => {
    items.forEach((item, index) => {
      const itemPath = `${optionPath}.${String(index)}`;
      const itemTag = [`${pathPrefix}.${itemPath}`];
      if (!isPlainObject(item)) {
        writer.line(`${printScalar(item, itemPath, context)},`, itemTag);
        return;
      }
      writer.line('{', itemTag);
      writer.indented(() => {
        writeProperties(writer, item, context, pathPrefix, itemPath);
      });
      writer.line('},', itemTag);
    });
  });
  writer.line('],', tag);
}
