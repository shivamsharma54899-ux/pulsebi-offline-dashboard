import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { echarts } from '../utils/echartsSetup';

export interface EChartHandle {
  exportPng: (fileName: string, backgroundColor?: string) => void;
  getInstance: () => ECharts | null;
}

interface EChartWrapperProps {
  option: EChartsCoreOption;
  className?: string;
  height?: number | string;
  onChartClick?: (params: Record<string, unknown>) => void;
}

export const EChartWrapper = forwardRef<EChartHandle, EChartWrapperProps>(
  function EChartWrapper({ option, className = '', height = 300, onChartClick }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const chartRef = useRef<ECharts | null>(null);
    const clickRef = useRef(onChartClick);
    clickRef.current = onChartClick;

    useImperativeHandle(ref, () => ({
      exportPng(fileName: string, backgroundColor = '#ffffff') {
        const inst = chartRef.current;
        if (!inst) return;
        const url = inst.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor,
        });
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      },
      getInstance() {
        return chartRef.current;
      },
    }));

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const chart = echarts.init(el, undefined, { renderer: 'canvas' });
      chartRef.current = chart;

      const handleClick = (params: unknown) => {
        if (clickRef.current && params && typeof params === 'object') {
          clickRef.current(params as Record<string, unknown>);
        }
      };
      chart.on('click', handleClick);

      const ro = new ResizeObserver(() => {
        if (chartRef.current && !chartRef.current.isDisposed()) {
          chartRef.current.resize();
        }
      });
      ro.observe(el);

      return () => {
        ro.disconnect();
        chart.off('click', handleClick);
        chart.dispose();
        chartRef.current = null;
      };
    }, []);

    useEffect(() => {
      const chart = chartRef.current;
      if (!chart || chart.isDisposed()) return;
      chart.setOption(option, { notMerge: true, lazyUpdate: false });
    }, [option]);

    return (
      <div
        ref={containerRef}
        className={`w-full ${className}`}
        style={{ height: typeof height === 'number' ? `${height}px` : height }}
      />
    );
  }
);
