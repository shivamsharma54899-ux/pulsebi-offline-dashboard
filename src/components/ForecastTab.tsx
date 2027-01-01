import { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, TrendingUp } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type {
  ColumnMeta,
  ForecastModelId,
  ResolvedTimeGrain,
  TimeGrain,
  TimeSeriesPoint,
} from '../types/data';
import { downloadCsv } from '../utils/csvExport';
import { formatAxisCompact, getChartPalette } from '../utils/echartsSetup';
import { runAllForecastModels } from '../utils/forecasting';
import { formatMetricValue } from '../utils/parser';
import { EChartWrapper, type EChartHandle } from './EChartWrapper';

interface ForecastTabProps {
  series: TimeSeriesPoint[];
  metricCol?: ColumnMeta | null;
  aggregation: string;
  grain: TimeGrain;
  resolvedGrain: ResolvedTimeGrain;
  onGrainChange: (g: TimeGrain) => void;
  isDark: boolean;
}

const MODEL_ORDER: ForecastModelId[] = ['holt_winters', 'linear', 'ses', 'moving_average'];

export function ForecastTab({
  series,
  metricCol,
  aggregation,
  grain,
  resolvedGrain,
  onGrainChange,
  isDark,
}: ForecastTabProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const [selectedModel, setSelectedModel] = useState<ForecastModelId>('holt_winters');
  const [horizon, setHorizon] = useState(12);
  const [confidenceLevel, setConfidenceLevel] = useState<80 | 95>(95);
  const [maWindow, setMaWindow] = useState(4);
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  const metricName = aggregation === 'count' ? 'Record Count' : metricCol?.name ?? 'Value';

  const models = useMemo(
    () =>
      runAllForecastModels({
        series,
        horizon,
        grain: resolvedGrain,
        confidenceLevel,
        maWindow,
      }),
    [series, horizon, resolvedGrain, confidenceLevel, maWindow]
  );

  // Gracefully fall back if user had Holt-Winters selected but filtered down below 2 seasons
  const activeResult = models[selectedModel].available
    ? models[selectedModel]
    : models.linear;
  const fallbackNotice =
    !models[selectedModel].available && series.length >= 3
      ? `${models[selectedModel].name}: ${models[selectedModel].unavailableReason} Showing Linear Trend Regression instead.`
      : null;

  const option: EChartsCoreOption = useMemo(() => {
    const pts = activeResult.points;
    const labels = pts.map((p) => p.label);
    const actuals = pts.map((p) => p.actual);
    const fitted = pts.map((p) => p.fitted);

    // Connect last actual to first forecast for continuous dashed line
    const lastActualIdx = series.length - 1;
    const forecastLine = pts.map((p, i) => {
      if (i === lastActualIdx) return p.actual;
      return p.forecast;
    });

    const bandBase = pts.map((p, i) => {
      if (i === lastActualIdx) return p.actual;
      return p.lower;
    });
    const bandWidth = pts.map((p, i) => {
      if (i === lastActualIdx) return 0;
      if (p.upper === null || p.lower === null) return null;
      return Math.max(0, p.upper - p.lower);
    });

    return {
      animationDuration: 350,
      grid: { left: 58, right: 20, top: 44, bottom: 56 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          if (!items.length) return '';
          const first = items[0] as { dataIndex?: number; axisValueLabel?: string };
          const pt = first.dataIndex !== undefined ? pts[first.dataIndex] : undefined;
          if (!pt) return '';
          let html = `<div style="font-variant-numeric:tabular-nums;min-width:170px"><div style="font-weight:600;margin-bottom:4px">${pt.label} ${pt.isForecast ? '<span style="opacity:0.65">(Forecast)</span>' : ''}</div>`;
          if (pt.actual !== null) {
            html += `<div style="display:flex;justify-content:space-between;gap:12px"><span>Actual</span><b>${formatMetricValue(pt.actual, aggregation === 'count' ? null : metricCol)}</b></div>`;
          }
          if (pt.fitted !== null) {
            html += `<div style="display:flex;justify-content:space-between;gap:12px"><span>In-sample Fit</span><span>${formatMetricValue(pt.fitted, aggregation === 'count' ? null : metricCol)}</span></div>`;
          }
          if (pt.forecast !== null) {
            html += `<div style="display:flex;justify-content:space-between;gap:12px"><span>Projected</span><b style="color:${palette.accentAlt}">${formatMetricValue(pt.forecast, aggregation === 'count' ? null : metricCol)}</b></div>`;
            html += `<div style="display:flex;justify-content:space-between;gap:12px;font-size:11px;opacity:0.8"><span>${confidenceLevel}% Band</span><span>${formatMetricValue(pt.lower, aggregation === 'count' ? null : metricCol, true)} – ${formatMetricValue(pt.upper, aggregation === 'count' ? null : metricCol, true)}</span></div>`;
          }
          html += '</div>';
          return html;
        },
      },
      legend: {
        top: 6,
        left: 0,
        data: ['Actual', 'In-sample Fit', 'Forecast'],
        textStyle: { color: palette.textMuted, fontSize: 11 },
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
          fillerColor: isDark ? 'rgba(139,92,246,0.22)' : 'rgba(124,58,237,0.12)',
          handleStyle: { color: palette.accentAlt },
          textStyle: { color: palette.textMuted, fontSize: 10 },
        },
      ],
      series: [
        // Stacked invisible lower + shaded CI band
        {
          name: 'CI Lower',
          type: 'line',
          data: bandBase,
          stack: 'ci-band',
          symbol: 'none',
          lineStyle: { opacity: 0 },
          silent: true,
        },
        {
          name: `${confidenceLevel}% Confidence`,
          type: 'line',
          data: bandWidth,
          stack: 'ci-band',
          symbol: 'none',
          lineStyle: { opacity: 0 },
          areaStyle: {
            color: isDark ? 'rgba(139, 92, 246, 0.24)' : 'rgba(124, 58, 237, 0.14)',
          },
          silent: true,
        },
        {
          name: 'Actual',
          type: 'line',
          data: actuals,
          smooth: 0.2,
          symbol: 'circle',
          symbolSize: pts.length <= 48 ? 5 : 2,
          showSymbol: pts.length <= 48,
          lineStyle: { color: palette.accent, width: 2.3 },
          itemStyle: { color: palette.accent },
          markLine:
            lastActualIdx >= 0
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: palette.axisLine, type: 'dotted', width: 1.5 },
                  label: {
                    formatter: 'Forecast →',
                    position: 'insideEndTop',
                    color: palette.textMuted,
                    fontSize: 10,
                  },
                  data: [{ xAxis: lastActualIdx }],
                }
              : undefined,
        },
        {
          name: 'In-sample Fit',
          type: 'line',
          data: fitted,
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { color: palette.positive, width: 1.6, type: 'dotted', opacity: 0.85 },
          itemStyle: { color: palette.positive },
        },
        {
          name: 'Forecast',
          type: 'line',
          data: forecastLine,
          smooth: 0.2,
          symbol: 'diamond',
          symbolSize: 5,
          showSymbol: horizon <= 18,
          lineStyle: { color: palette.accentAlt, width: 2.4, type: 'dashed' },
          itemStyle: { color: palette.accentAlt },
        },
      ],
    };
  }, [activeResult, palette, isDark, series.length, confidenceLevel, horizon, metricCol, aggregation]);

  const handleExportForecastCsv = () => {
    const headers = [
      'Period',
      'Type',
      'Actual',
      'Fitted',
      'Forecast',
      `Lower_${confidenceLevel}%`,
      `Upper_${confidenceLevel}%`,
    ];
    const rows = activeResult.points.map((p) => [
      p.label,
      p.isForecast ? 'Forecast' : 'Actual',
      p.actual !== null ? p.actual.toFixed(2) : '',
      p.fitted !== null ? p.fitted.toFixed(2) : '',
      p.forecast !== null ? p.forecast.toFixed(2) : '',
      p.lower !== null ? p.lower.toFixed(2) : '',
      p.upper !== null ? p.upper.toFixed(2) : '',
    ]);
    downloadCsv(`forecast-${activeResult.id}-${resolvedGrain}-${horizon}p.csv`, headers, rows);
  };

  const forecastOnly = activeResult.points.filter((p) => p.isForecast);
  const projectedSum = forecastOnly.reduce((a, p) => a + (p.forecast ?? 0), 0);

  return (
    <div className="space-y-4">
      {/* Studio Controls */}
      <div className="card-surface p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Model selector */}
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Forecast Model
              </span>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value as ForecastModelId)}
                className="h-9 w-full rounded-lg border bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold outline-none focus:border-[var(--accent)]"
              >
                {MODEL_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {models[id].name} {!models[id].available ? '(insufficient data)' : ''}
                  </option>
                ))}
              </select>
            </label>

            {/* Time grain */}
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Period Grain
              </span>
              <select
                value={grain}
                onChange={(e) => onGrainChange(e.target.value as TimeGrain)}
                className="h-9 w-full rounded-lg border bg-[var(--surface-subtle)] px-2.5 text-xs font-medium outline-none focus:border-[var(--accent)]"
              >
                <option value="auto">Auto ({resolvedGrain})</option>
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
                <option value="quarter">Quarterly</option>
              </select>
            </label>

            {/* Horizon slider */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  Forecast Horizon
                </span>
                <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--accent)] tabular-nums">
                  {horizon} {resolvedGrain}{horizon === 1 ? '' : 's'}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={36}
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
                className="mt-2 h-2 w-full cursor-pointer accent-[var(--accent)]"
              />
            </label>

            {/* Confidence level & MA window */}
            <div className="space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Confidence Band {selectedModel === 'moving_average' ? '/ MA Window' : ''}
              </span>
              <div className="flex h-9 items-center gap-2">
                <div className="inline-flex flex-1 overflow-hidden rounded-lg border bg-[var(--surface-subtle)] p-0.5 text-xs">
                  {([80, 95] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setConfidenceLevel(lvl)}
                      className={`flex-1 rounded-md py-1 font-semibold tabular-nums transition ${
                        confidenceLevel === lvl
                          ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                          : 'text-[var(--text-subtle)]'
                      }`}
                    >
                      {lvl}% CI
                    </button>
                  ))}
                </div>
                {selectedModel === 'moving_average' && (
                  <select
                    value={maWindow}
                    aria-label="Moving average window"
                    onChange={(e) => setMaWindow(Number(e.target.value))}
                    className="h-9 rounded-lg border bg-[var(--surface-subtle)] px-2 text-xs font-medium outline-none"
                  >
                    {[2, 3, 4, 6, 8, 12].map((w) => (
                      <option key={w} value={w}>{w}p</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportForecastCsv}
            disabled={!activeResult.available}
            className="no-print inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Export Forecast CSV
          </button>
        </div>

        {fallbackNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--warning)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{fallbackNotice}</span>
          </div>
        )}
      </div>

      {/* Accuracy KPI Readout */}
      {activeResult.available && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              In-Sample R²
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums">
              {activeResult.r2.toFixed(3)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-subtle)]">
              Variance explained ({Math.max(0, activeResult.r2 * 100).toFixed(0)}%)
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              MAPE (Error %)
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums">
              {activeResult.mape !== null ? `${activeResult.mape.toFixed(1)}%` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-subtle)]">
              Mean Absolute Percentage Error
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              MAE
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums">
              {formatMetricValue(activeResult.mae, aggregation === 'count' ? null : metricCol, true)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-subtle)]">
              Avg residual error per {resolvedGrain}
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Projected {horizon}-{resolvedGrain} {aggregation === 'avg' ? 'Avg' : 'Total'}
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--accent)]">
              {formatMetricValue(
                aggregation === 'avg' ? projectedSum / Math.max(1, forecastOnly.length) : projectedSum,
                aggregation === 'count' ? null : metricCol,
                true
              )}
            </p>
            <p className="mt-1 truncate text-[11px] text-[var(--text-subtle)]" title={activeResult.paramsLabel}>
              {activeResult.paramsLabel}
            </p>
          </div>
        </div>
      )}

      {/* Main Forecast Fan Chart */}
      <div className="card-surface p-4">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
              {metricName} Forecast — {activeResult.name}
            </h3>
            <p className="text-[11px] text-[var(--text-subtle)]">
              {activeResult.description} Shaded area represents the {confidenceLevel}% residual prediction interval.
            </p>
          </div>
          <button
            type="button"
            onClick={() => chartRef.current?.exportPng(`forecast-${activeResult.id}.png`, palette.surface)}
            title="Export forecast chart as PNG"
            className="no-print inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>

        {activeResult.available && series.length >= 3 ? (
          <EChartWrapper ref={chartRef} option={option} height={360} />
        ) : (
          <div className="flex h-[320px] items-center justify-center text-xs text-[var(--text-subtle)]">
            Need at least 3 valid date buckets to generate statistical forecasts.
          </div>
        )}
      </div>

      {/* Model Comparison + Projected Values Table */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card-surface overflow-hidden">
          <div className="border-b px-4 py-3">
            <h3 className="text-sm font-semibold">Model Comparison</h3>
            <p className="text-[11px] text-[var(--text-subtle)]">
              Click any eligible model to preview it on the forecast chart
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-[var(--surface-subtle)]/60 text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Model</th>
                  <th className="px-3 py-2 text-right font-semibold">MAE</th>
                  <th className="px-3 py-2 text-right font-semibold">MAPE</th>
                  <th className="px-4 py-2 text-right font-semibold">R²</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {MODEL_ORDER.map((id) => {
                  const m = models[id];
                  const isCurrent = activeResult.id === id;
                  return (
                    <tr
                      key={id}
                      onClick={() => m.available && setSelectedModel(id)}
                      className={`transition ${
                        m.available ? 'cursor-pointer hover:bg-[var(--surface-subtle)]/60' : 'opacity-50'
                      } ${isCurrent ? 'bg-[var(--accent-soft)]/50' : ''}`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 font-semibold">
                          {isCurrent && <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />}
                          <span>{m.shortName}</span>
                        </div>
                        <p className="text-[10px] text-[var(--text-subtle)]">
                          {m.available ? m.paramsLabel : m.unavailableReason}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {m.available ? formatMetricValue(m.mae, aggregation === 'count' ? null : metricCol, true) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {m.available && m.mape !== null ? `${m.mape.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {m.available ? m.r2.toFixed(3) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Forecast Schedule Table */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold">Projected Values ({forecastOnly.length})</h3>
              <p className="text-[11px] text-[var(--text-subtle)]">
                With {confidenceLevel}% lower and upper confidence bounds
              </p>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Period</th>
                  <th className="px-3 py-2 text-right font-semibold">Projected</th>
                  <th className="px-3 py-2 text-right font-semibold">Lower</th>
                  <th className="px-4 py-2 text-right font-semibold">Upper</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {forecastOnly.map((p) => (
                  <tr key={p.key} className="hover:bg-[var(--surface-subtle)]/40">
                    <td className="px-4 py-2 font-medium">{p.label}</td>
                    <td className="px-3 py-2 text-right font-bold text-[var(--accent)]">
                      {formatMetricValue(p.forecast, aggregation === 'count' ? null : metricCol, true)}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-muted)]">
                      {formatMetricValue(p.lower, aggregation === 'count' ? null : metricCol, true)}
                    </td>
                    <td className="px-4 py-2 text-right text-[var(--text-muted)]">
                      {formatMetricValue(p.upper, aggregation === 'count' ? null : metricCol, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
