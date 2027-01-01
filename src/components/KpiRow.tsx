import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type { ColumnMeta, KpiSummary } from '../types/data';
import { getChartPalette } from '../utils/echartsSetup';
import { formatMetricValue } from '../utils/parser';
import { EChartWrapper } from './EChartWrapper';

interface KpiRowProps {
  kpis: KpiSummary;
  metricCol?: ColumnMeta | null;
  aggregation: string;
  isDark: boolean;
}

export function KpiRow({ kpis, metricCol, aggregation, isDark }: KpiRowProps) {
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);
  const metricLabel = aggregation === 'count' ? 'Records' : metricCol?.name ?? 'Value';

  const isPositive = kpis.growthPct !== null && kpis.growthPct > 0.05;
  const isNegative = kpis.growthPct !== null && kpis.growthPct < -0.05;

  const sparkOption: EChartsCoreOption = useMemo(() => {
    const color = isNegative ? palette.negative : isPositive ? palette.positive : palette.accent;
    return {
      animation: false,
      grid: { left: 2, right: 2, top: 4, bottom: 2 },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: palette.tooltipText, fontSize: 11 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const p = arr[0] as { name?: string; value?: number } | undefined;
          if (!p) return '';
          return `<div style="font-variant-numeric:tabular-nums"><b>${p.name ?? ''}</b><br/>${formatMetricValue(p.value, metricCol, true)}</div>`;
        },
      },
      xAxis: { type: 'category', show: false, boundaryGap: false, data: kpis.sparklineLabels },
      yAxis: { type: 'value', show: false, scale: true },
      series: [
        {
          type: 'line',
          data: kpis.sparklineValues,
          showSymbol: false,
          smooth: 0.3,
          lineStyle: { color, width: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: `${color}40` },
                { offset: 1, color: `${color}03` },
              ],
            },
          },
        },
      ],
    };
  }, [kpis.sparklineLabels, kpis.sparklineValues, isPositive, isNegative, palette, metricCol]);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {/* Total / Aggregate */}
      <div className="card-surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          {aggregation === 'avg' ? `Mean ${metricLabel}` : aggregation === 'count' ? 'Total Records' : `Total ${metricLabel}`}
        </p>
        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
          {aggregation === 'count' ? kpis.count.toLocaleString() : formatMetricValue(kpis.total, metricCol, true)}
        </p>
        <p className="mt-1 text-[11px] text-[var(--text-subtle)] tabular-nums">
          Exact: {aggregation === 'count' ? kpis.count.toLocaleString() : formatMetricValue(kpis.total, metricCol, false)}
        </p>
      </div>

      {/* Average */}
      <div className="card-surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          {aggregation === 'count' ? 'Avg / Period' : `Avg ${metricLabel}`}
        </p>
        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
          {formatMetricValue(kpis.average, aggregation === 'count' ? null : metricCol, true)}
        </p>
        <p className="mt-1 text-[11px] text-[var(--text-subtle)] tabular-nums">
          Across {kpis.validCount.toLocaleString()} valid values
        </p>
      </div>

      {/* Period-over-Period Growth + Sparkline */}
      <div className="card-surface flex flex-col justify-between p-4 sm:col-span-2 lg:col-span-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
            Period Growth
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            {kpis.growthPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ${
                  isPositive
                    ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
                    : isNegative
                      ? 'bg-[var(--negative-soft)] text-[var(--negative)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : isNegative ? (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                ) : (
                  <Minus className="h-3.5 w-3.5" />
                )}
                {kpis.growthPct >= 0 ? '+' : ''}
                {kpis.growthPct.toFixed(1)}%
              </span>
            ) : (
              <span className="text-lg font-bold text-[var(--text-subtle)]">—</span>
            )}
          </div>
          <p className="mt-1 truncate text-[10px] text-[var(--text-subtle)]" title={kpis.growthLabel}>
            {kpis.growthLabel}
          </p>
        </div>
        {kpis.sparklineValues.length >= 2 && (
          <div className="mt-1 h-9">
            <EChartWrapper option={sparkOption} height={36} />
          </div>
        )}
      </div>

      {/* Min / Max Range */}
      <div className="card-surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Min / Max Range
        </p>
        <div className="mt-2 flex items-baseline gap-1.5 text-lg font-bold tracking-tight tabular-nums">
          <span>{formatMetricValue(kpis.min, aggregation === 'count' ? null : metricCol, true)}</span>
          <span className="text-xs font-normal text-[var(--text-subtle)]">→</span>
          <span>{formatMetricValue(kpis.max, aggregation === 'count' ? null : metricCol, true)}</span>
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--text-subtle)] tabular-nums">
          Spread: {formatMetricValue(kpis.max - kpis.min, aggregation === 'count' ? null : metricCol, true)}
        </p>
      </div>

      {/* Row Count */}
      <div className="card-surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Filtered Rows
        </p>
        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
          {kpis.count.toLocaleString()}
        </p>
        <p className="mt-1 text-[11px] text-[var(--text-subtle)] tabular-nums">
          {kpis.sparklineValues.length} time bucket{kpis.sparklineValues.length === 1 ? '' : 's'}
        </p>
      </div>
    </div>
  );
}
