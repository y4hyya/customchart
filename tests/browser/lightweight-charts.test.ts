import { createChart, LineSeries } from 'lightweight-charts';
import { describe, expect, it } from 'vitest';

describe('lightweight-charts in a real browser', () => {
  it('creates a chart, adds a series and reports its options', () => {
    const container = document.createElement('div');
    container.style.width = '400px';
    container.style.height = '300px';
    document.body.append(container);

    const chart = createChart(container);
    const series = chart.addSeries(LineSeries, { color: '#ff0000' });

    expect(chart.options().layout.textColor).toBeTypeOf('string');
    expect(series.options().color).toBe('#ff0000');

    chart.remove();
    container.remove();
  });
});
