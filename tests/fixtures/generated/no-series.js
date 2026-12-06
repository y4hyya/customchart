import { createChart } from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
createChart(document.getElementById('chart'), {
  autoSize: true,
  layout: {
    textColor: '#334155',
  },
});
