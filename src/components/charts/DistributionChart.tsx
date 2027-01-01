import { useMemo, useRef } from 'react';
import { Download } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type { ColumnMeta, DataRow } from '../../types/data';
import { getChartPalette } from '../../utils/echartsSetup';
import { formatMetricValue } from '../../utils/parser';
import { computeHistogram, computeNumericSummary } from '../../utils/stats';
import { EChartWrapper, type EChartHandle } from '../EChartWrapper';

interface DistributionChartProps {
  rows: DataRow[];
  metricCol?: ColumnMeta | null;
  isDark: boolean;
}

export function DistributionChart({ rows, metricCol, isDark }: DistributionChartProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  const values = useMemo(() => {
    if (!metricCol) return [];
    return rows
      .map((r) => r[metricCol.name])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  }, [rows, metricCol]);

  const summary = useMemo(() => computeNumericSummary(values), [values]);
  const bins = useMemo(() => computeHistogram(values), [values]);

  const option: EChartsCoreOption = useMemo(() => {
    const meanBinIdx = bins.findIndex((b) => summary.mean >= b.start && summary.mean <= b.end);
    const medianBinIdx = bins.findIndex((b) => summary.median >= b.start && summary.median <= b.end);

    return {
      animationDuration: 300,
      grid: { left: 42, right: 16, top: 38, bottom: 52 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const p = arr[0] as { name?: string; value?: number } | undefined;
          const pct = values.length ? (((p?.value ?? 0) / values.length) * 100).toFixed(1) : '0';
          return `<div style="font-variant-numeric:tabular-nums"><b>Range: ${p?.name ?? ''}</b><br/>Count: <b>${p?.value ?? 0}</b> (${pct}%)</div>`;
        },
      },
      xAxis: {
        type: 'category',
        data: bins.map((b) => b.label),
        axisLine: { lineStyle: { color: palette.axisLine } },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 10,
          rotate: 28,
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine, type: 'dashed' } },
        axisLabel: { color: palette.textMuted, fontSize: 10 },
      },
      series: [
        {
          name: 'Frequency',
          type: 'bar',
          data: bins.map((b) => b.count),
          barCategoryGap: '12%',
          itemStyle: {
            color: palette.accent,
            borderRadius: [4, 4, 0, 0],
            opacity: 0.88,
          },
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              ...(meanBinIdx >= 0
                ? [
                    {
                      xAxis: meanBinIdx,
                      lineStyle: { color: palette.warning, width: 2, type: 'dashed' },
                      label: {
                        show: true,
                        position: 'end',
                        distance: 6,
                        formatter: 'Mean',
                        color: palette.warning,
                        fontSize: 10,
                        fontWeight: 600,
                      },
                    },
                  ]
                : []),
              ...(medianBinIdx >= 0 && medianBinIdx !== meanBinIdx
                ? [
                    {
                      xAxis: medianBinIdx,
                      lineStyle: { color: palette.positive, width: 2, type: 'dotted' },
                      label: {
                        show: true,
                        position: 'end',
                        distance: 18,
                        formatter: 'Med',
                        color: palette.positive,
                        fontSize: 10,
                        fontWeight: 600,
                      },
                    },
                  ]
                : []),
            ],
          },
        },
      ],
    };
  }, [bins, palette, summary.mean, summary.median, values.length]);

  return (
    <div className="card-surface flex flex-col p-4">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {metricCol?.name ?? 'Metric'} Distribution
          </h3>
          <p className="text-[11px] text-[var(--text-subtle)] tabular-nums">
            Mean: <strong className="text-[var(--text-muted)]">{formatMetricValue(summary.mean, metricCol, true)}</strong> •
            Median: <strong className="text-[var(--text-muted)]">{formatMetricValue(summary.median, metricCol, true)}</strong> •
            σ: <strong className="text-[var(--text-muted)]">{formatMetricValue(summary.stdDev, metricCol, true)}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => chartRef.current?.exportPng(`histogram-${metricCol?.name ?? 'metric'}.png`, palette.surface)}
          title="Export chart as PNG"
          className="no-print inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      </div>

      {bins.length > 0 ? (
        <EChartWrapper ref={chartRef} option={option} height={290} />
      ) : (
        <div className="flex h-[290px] items-center justify-center text-xs text-[var(--text-subtle)]">
          No numeric values available for distribution histogram.
        </div>
      )}
    </div>
  );
}
