import { createChart } from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const container = document.getElementById('chart');
if (!container) throw new Error('No element with id "chart"');

createChart(container, {
  autoSize: true,
  layout: {
    textColor: '#334155',
  },
});
