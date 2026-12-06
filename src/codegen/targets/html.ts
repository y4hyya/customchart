import type { ChartPlan } from '../../config/plan.ts';
import { buildChartScript } from '../emit/script.ts';
import { CodeWriter, PRINT_WIDTH, type CodeLine } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';

/** Indentation of the code inside `<html><body><script>`. */
const SCRIPT_INDENT = 6;

export function standaloneUrl(libVersion: string): string {
  return `https://unpkg.com/lightweight-charts@${libVersion}/dist/lightweight-charts.standalone.production.js`;
}

/** One self-contained file using the standalone build and the `LightweightCharts` global. */
export function generateHtml(
  plan: ChartPlan,
  settings: CodegenSettings,
  libVersion: string,
): CodeLine[] {
  const script = buildChartScript(plan, settings, SCRIPT_INDENT);
  const semi = settings.semicolons ? ';' : '';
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
        writer.line('body {');
        writer.indented(() => {
          writer.line('margin: 0;');
        });
        writer.line('}');
        if (settings.sizing.mode === 'autoSize') {
          writer.line('#chart {');
          writer.indented(() => {
            writer.line('height: 100vh;');
          });
          writer.line('}');
        }
      });
      writer.line('</style>');
    });
    writer.line('</head>');
    writer.line('<body>');
    writer.indented(() => {
      writer.line('<div id="chart"></div>');
      writer.line('<script>');
      writer.indented(() => {
        writer.append(destructureGlobal(script.imports, semi));
        writer.line();
        writer.append(script.body);
      });
      writer.line('</script>');
    });
    writer.line('</body>');
  });
  writer.line('</html>');
  return writer.toLines();
}

/** `const { createChart, ... } = LightweightCharts;`, wrapped the way Prettier would wrap it. */
function destructureGlobal(names: readonly string[], semi: string): CodeLine[] {
  const fits = (text: string) => SCRIPT_INDENT + text.length <= PRINT_WIDTH;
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
