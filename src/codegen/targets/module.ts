import type { ChartPlan } from '../../config/plan.ts';
import { importLines, writeChartScript } from '../emit/flow.ts';
import { ChartEmitter, type CandlesFor } from '../emit/script.ts';
import { CodeWriter, PRINT_WIDTH, type CodeLine } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';

/** An ES module (`chart.js`) or its typed twin (`chart.ts`) that imports from the npm package. */
export function generateModule(
  plan: ChartPlan,
  settings: CodegenSettings,
  options: { typescript: boolean; candlesFor?: CandlesFor },
): CodeLine[] {
  const emitter = new ChartEmitter(plan, settings, options);
  const body = new CodeWriter();
  if (emitter.writeFormatters(body)) body.line();
  if (settings.sizing.mode === 'autoSize') {
    body.line('// The chart fills the element with id "chart", so give that element a height.', [
      'codegen.autoSize',
    ]);
  }
  const id = emitter.str('chart');
  if (options.typescript) {
    body.line(`const container = document.getElementById(${id})${emitter.semi}`);
    body.line(
      `if (!container) throw new Error(${emitter.str('No element with id "chart"')})${emitter.semi}`,
    );
    body.line();
    writeChartScript(emitter, body, 'container');
  } else {
    writeChartScript(emitter, body, `document.getElementById(${id})`);
  }

  const names = [...emitter.imports(), ...emitter.typeImports().map((name) => `type ${name}`)];
  return [
    ...importLines(names, 'lightweight-charts', {
      quote: settings.quotes === 'single' ? "'" : '"',
      semi: emitter.semi,
      width: PRINT_WIDTH,
    }),
    { text: '', paths: [] },
    ...body.toLines(),
  ];
}
