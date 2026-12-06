import type { CodeLine, CodeWriter } from '../lines.ts';
import type { ChartEmitter } from './script.ts';
import { quoteString } from './values.ts';

/**
 * The code of a script or module: the chart, then the candles going into the series. Fetched
 * candles are loaded first; embedded ones go at the end of the file, where they don't hide the
 * code that matters.
 */
export function writeChartScript(emitter: ChartEmitter, writer: CodeWriter, container: string) {
  emitter.writeChart(writer, container);
  if (!emitter.hasData) return;
  if (emitter.typescript) {
    writer.line();
    emitter.writeCandleType(writer, false);
  }
  if (!emitter.embedded) {
    writer.line();
    emitter.writeLoadCandles(writer, false);
  }
  writer.line();
  writer.line('loadCandles().then((candles) => {');
  writer.indented(() => {
    emitter.writeSetData(writer, 'candles');
  });
  writer.line(`})${emitter.semi}`);
  emitter.writeMappers(writer);
  if (emitter.embedded) {
    writer.line();
    emitter.writeLoadCandles(writer, false);
  }
}

/**
 * `import { a, b, type C } from 'module';`, on one line if it fits in `width` columns, else one
 * name per line, the way Prettier prints it.
 */
export function importLines(
  names: readonly string[],
  from: string,
  options: { quote: "'" | '"'; semi: string; width: number },
): CodeLine[] {
  const source = quoteString(from, options.quote);
  const single = `import { ${names.join(', ')} } from ${source}${options.semi}`;
  if (single.length <= options.width) return [{ text: single, paths: [] }];
  return [
    { text: 'import {', paths: [] },
    ...names.map((name) => ({ text: `  ${name},`, paths: [] })),
    { text: `} from ${source}${options.semi}`, paths: [] },
  ];
}
