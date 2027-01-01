import { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type {
  AnomalyPoint,
  ColumnMeta,
  ResolvedTimeGrain,
  TimeGrain,
  TimeSeriesPoint,
} from '../../types/data';
import { formatAxisCompact, getChartPalette } from '../../utils/echartsSetup';
import { formatMetricValue } from '../../utils/parser';
import { computeMovingAverage } from '../../utils/stats';
import { EChartWrapper, type EChartHandle } from '../EChartWrapper';

interface TimeSeriesChartProps {
  series: TimeSeriesPoint[];
  anomalies: AnomalyPoint[];
  metricCol?: ColumnMeta | null;
  aggregation: string;
  grain: TimeGrain;
  resolvedGrain: ResolvedTimeGrain;
  onGrainChange: (g: TimeGrain) => void;
  highlightedAnomalyKey?: string | null;
  isDark: boolean;
}

export function TimeSeriesChart({
  series,
  anomalies,
  metricCol,
  aggregation,
  grain,
  resolvedGrain,
  onGrainChange,
  highlightedAnomalyKey,
  isDark,
}: TimeSeriesChartProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const [chartType, setChartType] = useState<'area' | 'line'>('area');
  const [showMA, setShowMA] = useState(true);
  const [maWindow, setMaWindow] = useState(3);
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  const enriched = useMemo(() => computeMovingAverage(series, maWindow), [series, maWindow]);
  const metricName = aggregation === 'count' ? 'Record Count' : metricCol?.name ?? 'Value';

  const option: EChartsCoreOption = useMemo(() => {
    const labels = enriched.map((p) => p.label);
    const values = enriched.map((p) => p.value);
    const maVals = enriched.map((p) => p.movingAvg ?? null);

    const anomalyMap = new Map(anomalies.map((a) => [a.key, a]));
    const markPoints = enriched
      .map((pt, idx) => {
        const a = anomalyMap.get(pt.key);
        if (!a) return null;
        const isHighlighted = highlightedAnomalyKey === pt.key;
        return {
          name: a.label,
          coord: [idx, pt.value],
          value: a.direction === 'high' ? '▲' : '▼',
          symbol: 'circle',
          symbolSize: isHighlighted ? 16 : 11,
          itemStyle: {
            color: a.direction === 'high' ? palette.warning : palette.negative,
            borderColor: palette.surface,
            borderWidth: isHighlighted ? 3 : 2,
          },
          tooltip: {
            formatter: () =>
              `<div style="font-variant-numeric:tabular-nums"><b>Anomaly: ${a.label}</b><br/>Value: ${formatMetricValue(a.value, metricCol)}<br/>${a.reason}</div>`,
          },
        };
      })
      .filter(Boolean);

    return {
      animationDuration: 350,
      grid: { left: 56, right: 20, top: 40, bottom: 54 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        axisPointer: { type: 'cross', lineStyle: { color: palette.axisLine } },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          if (!items.length) return '';
          const first = items[0] as { dataIndex?: number; axisValueLabel?: string };
          const idx = first.dataIndex ?? 0;
          const pt = enriched[idx];
          const a = pt ? anomalyMap.get(pt.key) : undefined;
          let html = `<div style="font-variant-numeric:tabular-nums;min-width:160px"><div style="font-weight:600;margin-bottom:4px">${first.axisValueLabel ?? ''}</div>`;
          for (const rawItem of items) {
            const it = rawItem as { marker?: string; seriesName?: string; value?: number | null };
            if (it.value === null || it.value === undefined) continue;
            html += `<div style="display:flex;justify-content:space-between;gap:14px"><span>${it.marker ?? ''}${it.seriesName ?? ''}</span><b>${formatMetricValue(it.value, aggregation === 'count' ? null : metricCol)}</b></div>`;
          }
          if (pt) {
            html += `<div style="margin-top:4px;font-size:11px;color:${palette.textMuted}">${pt.count.toLocaleString()} row${pt.count === 1 ? '' : 's'} in bucket</div>`;
          }
          if (a) {
            html += `<div style="margin-top:4px;font-size:11px;font-weight:600;color:${a.direction === 'high' ? palette.warning : palette.negative}">Outlier: ${a.reason}</div>`;
          }
          html += '</div>';
          return html;
        },
      },
      legend: {
        top: 6,
        left: 0,
        textStyle: { color: palette.textMuted, fontSize: 11 },
        itemWidth: 12,
        itemHeight: 8,
      },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: palette.axisLine } },
        axisLabel: { color: palette.textMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine, type: 'dashed' } },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 11,
          formatter: (v: number) =>
            `${metricCol?.isCurrency && aggregation !== 'count' ? metricCol.currencySymbol ?? '$' : ''}${formatAxisCompact(v)}${metricCol?.isPercent && aggregation !== 'count' ? '%' : ''}`,
        },
      },
      dataZoom: [
        { type: 'inside', throttle: 50 },
        {
          type: 'slider',
          height: 18,
          bottom: 8,
          borderColor: palette.gridLine,
          fillerColor: isDark ? 'rgba(59,130,246,0.2)' : 'rgba(37,99,235,0.12)',
          handleStyle: { color: palette.accent },
          textStyle: { color: palette.textMuted, fontSize: 10 },
        },
      ],
      series: [
        {
          name: metricName,
          type: 'line',
          data: values,
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: series.length <= 36 ? 5 : 2,
          showSymbol: series.length <= 36,
          lineStyle: { color: palette.accent, width: 2.2 },
          itemStyle: { color: palette.accent },
          areaStyle:
            chartType === 'area'
              ? {
                  color: {
                    type: 'linear',
                    x: 0,
                    y: 0,
                    x2: 0,
                    y2: 1,
                    colorStops: [
                      { offset: 0, color: isDark ? 'rgba(59,130,246,0.34)' : 'rgba(37,99,235,0.22)' },
                      { offset: 1, color: 'rgba(37,99,235,0.01)' },
                    ],
                  },
                }
              : undefined,
          markPoint: markPoints.length > 0 ? { data: markPoints } : undefined,
        },
        ...(showMA
          ? [
              {
                name: `${maWindow}-Period MA`,
                type: 'line',
                data: maVals,
                smooth: 0.35,
                showSymbol: false,
                lineStyle: { color: palette.accentAlt, width: 1.8, type: 'dashed' },
                itemStyle: { color: palette.accentAlt },
              },
            ]
          : []),
      ],
    };
  }, [enriched, anomalies, palette, isDark, chartType, showMA, maWindow, metricName, metricCol, aggregation, highlightedAnomalyKey, series.length]);

  return (
    <div className="card-surface flex flex-col p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {metricName} Trend Over Time
          </h3>
          <p className="text-[11px] text-[var(--text-subtle)]">
            Grouped by <span className="font-medium text-[var(--text-muted)]">{resolvedGrain}</span>
            {anomalies.length > 0 && ` • ${anomalies.length} outlier${anomalies.length === 1 ? '' : 's'} marked`}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          {/* Grain selector */}
          <select
            value={grain}
            aria-label="Time grain"
            onChange={(e) => onGrainChange(e.target.value as TimeGrain)}
            className="h-7 rounded-lg border bg-[var(--surface-subtle)] px-2 text-[11px] font-medium outline-none focus:border-[var(--accent)]"
          >
            <option value="auto">Auto ({resolvedGrain})</option>
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
            <option value="quarter">Quarterly</option>
          </select>

          {/* Line/Area toggle */}
          <div className="inline-flex overflow-hidden rounded-lg border bg-[var(--surface-subtle)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                chartType === 'area' ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-subtle)]'
              }`}
            >
              Area
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                chartType === 'line' ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-subtle)]'
              }`}
            >
              Line
            </button>
          </div>

          {/* MA overlay toggle */}
          <button
            type="button"
            onClick={() => setShowMA((v) => !v)}
            className={`h-7 rounded-lg border px-2 text-[11px] font-medium transition ${
              showMA
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--surface)] text-[var(--text-muted)]'
            }`}
          >
            MA({maWindow})
          </button>
          {showMA && (
            <select
              value={maWindow}
              aria-label="Moving average window"
              onChange={(e) => setMaWindow(Number(e.target.value))}
              className="h-7 rounded-lg border bg-[var(--surface-subtle)] px-1.5 text-[11px] outline-none"
            >
              {[2, 3, 4, 6, 7, 12].map((w) => (
                <option key={w} value={w}>{w}p</option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => chartRef.current?.exportPng(`timeseries-${resolvedGrain}.png`, palette.surface)}
            title="Export chart as PNG"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {series.length > 0 ? (
        <EChartWrapper ref={chartRef} option={option} height={310} />
      ) : (
        <div className="flex h-[310px] items-center justify-center text-xs text-[var(--text-subtle)]">
          No valid date column mapped or no rows match current filters.
        </div>
      )}
    </div>
  );
}
