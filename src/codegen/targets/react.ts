import type { ChartPlan } from '../../config/plan.ts';
import { importLines } from '../emit/flow.ts';
import { ChartEmitter, type CandlesFor } from '../emit/script.ts';
import { CodeWriter, PRINT_WIDTH, type CodeLine } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';

/** The height a self-sizing chart gets in the component (the container needs one). */
export const REACT_CHART_HEIGHT = 400;

/**
 * A React function component (`Chart.tsx`): the chart is created in an effect and removed in its
 * cleanup, and new candles from props go into the existing series. `loadCandles()` and an `App`
 * that uses both make the file run on its own.
 */
export function generateReact(
  plan: ChartPlan,
  settings: CodegenSettings,
  candlesFor?: CandlesFor,
): CodeLine[] {
  const emitter = new ChartEmitter(plan, settings, { typescript: true, candlesFor });
  const { semi } = emitter;
  const body = new CodeWriter();
  const hasData = emitter.hasData;
  const style = settings.sizing.mode === 'autoSize';
  const div = `<div ref={containerRef}${style ? ` style={{ height: ${String(REACT_CHART_HEIGHT)} }}` : ''} />`;
  const divTags = style ? ['codegen.autoSize'] : [];

  if (hasData) {
    emitter.writeCandleType(body, true);
    body.line();
  }
  if (emitter.writeFormatters(body)) body.line();
  body.line(
    hasData
      ? 'export function Chart({ candles }: { candles: Candle[] }) {'
      : 'export default function Chart() {',
  );
  body.indented(() => {
    body.line(`const containerRef = useRef<HTMLDivElement>(null)${semi}`);
    if (hasData) {
      body.line('// Set while the chart exists: shows new candles without a new chart.');
      body.line(`const showCandlesRef = useRef<((candles: Candle[]) => void) | null>(null)${semi}`);
    }
    body.line();
    body.line('useEffect(() => {');
    body.indented(() => {
      body.line(`const container = containerRef.current${semi}`);
      body.line(`if (!container) return${semi}`);
      emitter.writeChart(body, 'container', true);
      if (hasData) {
        body.line();
        body.line('showCandlesRef.current = (data) => {');
        body.indented(() => {
          emitter.writeSetData(body, 'data');
        });
        body.line(`}${semi}`);
      }
      body.line('return () => {');
      body.indented(() => {
        if (hasData) body.line(`showCandlesRef.current = null${semi}`);
        body.line(`chart.remove()${semi}`);
      });
      body.line(`}${semi}`);
    });
    body.line(`}, [])${semi}`);
    if (hasData) {
      body.line();
      body.line('useEffect(() => {');
      body.indented(() => {
        body.line(`showCandlesRef.current?.(candles)${semi}`);
      });
      body.line(`}, [candles])${semi}`);
    }
    body.line();
    body.line(`return ${div}${semi}`, divTags);
  });
  body.line('}');

  if (hasData) {
    if (!emitter.embedded) {
      body.line();
      emitter.writeLoadCandles(body, true);
    }
    body.line();
    body.line('/** Loads the candles and shows them in the chart. */');
    body.line('export default function App() {');
    body.indented(() => {
      body.line(`const [candles, setCandles] = useState<Candle[]>([])${semi}`);
      body.line();
      body.line('useEffect(() => {');
      body.indented(() => {
        body.line(`loadCandles().then(setCandles)${semi}`);
      });
      body.line(`}, [])${semi}`);
      body.line();
      body.line(`return <Chart candles={candles} />${semi}`);
    });
    body.line('}');
    emitter.writeMappers(body);
    if (emitter.embedded) {
      body.line();
      emitter.writeLoadCandles(body, true);
    }
  }

  const quote = settings.quotes === 'single' ? "'" : '"';
  const width = PRINT_WIDTH;
  const reactNames = hasData ? ['useEffect', 'useRef', 'useState'] : ['useEffect', 'useRef'];
  const chartNames = [...emitter.imports(), ...emitter.typeImports().map((name) => `type ${name}`)];
  return [
    ...importLines(reactNames, 'react', { quote, semi, width }),
    ...importLines(chartNames, 'lightweight-charts', { quote, semi, width }),
    { text: '', paths: [] },
    ...body.toLines(),
  ];
}
