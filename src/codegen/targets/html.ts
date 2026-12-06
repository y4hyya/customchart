import type { ChartPlan } from '../../config/plan.ts';
import { writeChartScript } from '../emit/flow.ts';
import { ChartEmitter, type CandlesFor } from '../emit/script.ts';
import { CodeWriter, linesToText, PRINT_WIDTH, type CodeLine } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';

/** Indentation of the code inside `<html><body><script>`. */
const SCRIPT_INDENT = 6;

export function standaloneUrl(libVersion: string): string {
  return `https://unpkg.com/lightweight-charts@${libVersion}/dist/lightweight-charts.standalone.production.js`;
}

/**
 * The classic script both the HTML page and CodePen run: the names come from the
 * `LightweightCharts` global of the standalone build.
 */
function globalScript(
  plan: ChartPlan,
  settings: CodegenSettings,
  indent: number,
  candlesFor: CandlesFor | undefined,
): CodeLine[] {
  const emitter = new ChartEmitter(plan, settings, { typescript: false, candlesFor });
  const body = new CodeWriter(indent);
  if (emitter.writeFormatters(body)) body.line();
  writeChartScript(emitter, body, `document.getElementById(${emitter.str('chart')})`);
  return [
    ...destructureGlobal(emitter.imports(), emitter.semi, indent),
    { text: '', paths: [] },
    ...body.toLines(),
  ];
}

/** One self-contained file using the standalone build and the `LightweightCharts` global. */
export function generateHtml(
  plan: ChartPlan,
  settings: CodegenSettings,
  libVersion: string,
  candlesFor?: CandlesFor,
): CodeLine[] {
  const script = globalScript(plan, settings, SCRIPT_INDENT, candlesFor);
  const writer = new CodeWriter();

  writer.line('<!doctype html>');
  writer.line('<html lang="en">');
  writer.indented(() => {
    writer.line('<head>');
    writer.indented(() => {
      writer.line('<meta charset="utf-8" />');
      writer.line('<meta name="viewport" content="width=device-width, initial-scale=1" />');
      writer.line('<title>BTCUSDT chart</title>');
      writer.line(`<script src="${standaloneUrl(libVersion)}"></script>`, ['libVersion']);
      writer.line('<style>');
      writer.indented(() => {
        writer.append(pageCss(settings));
      });
      writer.line('</style>');
    });
    writer.line('</head>');
    writer.line('<body>');
    writer.indented(() => {
      writer.line('<div id="chart"></div>');
      writer.line('<script>');
      writer.indented(() => {
        writer.append(script);
      });
      writer.line('</script>');
    });
    writer.line('</body>');
  });
  writer.line('</html>');
  return writer.toLines();
}

/** The page's CSS: no margins, and a full-height container when the chart sizes itself. */
export function pageCss(settings: CodegenSettings): CodeLine[] {
  const css = new CodeWriter();
  css.line('body {');
  css.indented(() => {
    css.line('margin: 0;');
  });
  css.line('}');
  if (settings.sizing.mode === 'autoSize') {
    css.line('#chart {', ['codegen.autoSize']);
    css.indented(() => {
      css.line('height: 100vh;', ['codegen.autoSize']);
    });
    css.line('}', ['codegen.autoSize']);
  }
  return css.toLines();
}

/** The fields of CodePen's prefill API (https://blog.codepen.io/documentation/prefill/). */
export interface CodePenPayload {
  title: string;
  html: string;
  css: string;
  js: string;
  js_external: string;
}

export function codePenPayload(
  plan: ChartPlan,
  settings: CodegenSettings,
  libVersion: string,
  candlesFor?: CandlesFor,
): CodePenPayload {
  return {
    title: 'BTCUSDT chart (customchart)',
    html: '<div id="chart"></div>\n',
    css: linesToText(pageCss(settings)),
    js: linesToText(globalScript(plan, settings, 0, candlesFor)),
    js_external: standaloneUrl(libVersion),
  };
}

/** `const { createChart, ... } = LightweightCharts;`, wrapped the way Prettier would wrap it. */
function destructureGlobal(names: readonly string[], semi: string, indent: number): CodeLine[] {
  const fits = (text: string) => indent + text.length <= PRINT_WIDTH;
  const pattern = `const { ${names.join(', ')} } =`;
  const single = `${pattern} LightweightCharts${semi}`;
  if (fits(single)) return [{ text: single, paths: [] }];
  if (fits(pattern)) {
    return [
      { text: pattern, paths: [] },
      { text: `  LightweightCharts${semi}`, paths: [] },
    ];
  }
  return [
    { text: 'const {', paths: [] },
    ...names.map((name) => ({ text: `  ${name},`, paths: [] })),
    { text: `} = LightweightCharts${semi}`, paths: [] },
  ];
}
