import * as echarts from 'echarts/core';
import {
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  TreemapChart,
} from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  TreemapChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkPointComponent,
  MarkLineComponent,
  MarkAreaComponent,
  TitleComponent,
  CanvasRenderer,
]);

export { echarts };

export interface ChartPalette {
  isDark: boolean;
  text: string;
  textMuted: string;
  gridLine: string;
  axisLine: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  surface: string;
  accent: string;
  accentAlt: string;
  positive: string;
  negative: string;
  warning: string;
  series: string[];
}

export function getChartPalette(isDark: boolean): ChartPalette {
  if (isDark) {
    return {
      isDark: true,
      text: '#e2e8f0',
      textMuted: '#94a3b8',
      gridLine: 'rgba(148, 163, 184, 0.14)',
      axisLine: 'rgba(148, 163, 184, 0.28)',
      tooltipBg: '#0f172a',
      tooltipBorder: '#334155',
      tooltipText: '#f1f5f9',
      surface: '#111827',
      accent: '#3b82f6',
      accentAlt: '#8b5cf6',
      positive: '#10b981',
      negative: '#f87171',
      warning: '#fbbf24',
      series: ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#64748b'],
    };
  }
  return {
    isDark: false,
    text: '#0f172a',
    textMuted: '#64748b',
    gridLine: 'rgba(148, 163, 184, 0.22)',
    axisLine: '#cbd5e1',
    tooltipBg: '#ffffff',
    tooltipBorder: '#e2e8f0',
    tooltipText: '#0f172a',
    surface: '#ffffff',
    accent: '#2563eb',
    accentAlt: '#7c3aed',
    positive: '#059669',
    negative: '#dc2626',
    warning: '#d97706',
    series: ['#2563eb', '#059669', '#7c3aed', '#d97706', '#db2777', '#0891b2', '#ea580c', '#65a30d', '#64748b'],
  };
}

export function formatAxisCompact(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
  return val.toFixed(Math.abs(val) < 10 && val % 1 !== 0 ? 1 : 0);
}
