import { useEffect, useRef } from 'react';
import { createChart } from 'lightweight-charts';

export default function Chart() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        textColor: '#334155',
      },
    });
    return () => {
      chart.remove();
    };
  }, []);

  return <div ref={containerRef} style={{ height: 400 }} />;
}
