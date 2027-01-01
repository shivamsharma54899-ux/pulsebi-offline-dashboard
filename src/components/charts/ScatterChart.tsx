import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type { ColumnMeta, DataRow } from '../../types/data';
import { formatAxisCompact, getChartPalette } from '../../utils/echartsSetup';
import { formatMetricValue } from '../../utils/parser';
import { computePairedValues } from '../../utils/stats';
import { EChartWrapper, type EChartHandle } from '../EChartWrapper';

interface ScatterChartProps {
  rows: DataRow[];
  numericColumns: ColumnMeta[];
  defaultX?: string | null;
  defaultY?: string | null;
  isDark: boolean;
}

export function ScatterChart({
  rows,
  numericColumns,
  defaultX,
  defaultY,
  isDark,
}: ScatterChartProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const [xCol, setXCol] = useState<string>(defaultX ?? numericColumns[0]?.name ?? '');
  const [yCol, setYCol] = useState<string>(
    defaultY ?? numericColumns.find((c) => c.name !== defaultX)?.name ?? numericColumns[0]?.name ?? ''
  );
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  useEffect(() => {
    if (!numericColumns.some((c) => c.name === xCol)) {
      setXCol(defaultX ?? numericColumns[0]?.name ?? '');
    }
    if (!numericColumns.some((c) => c.name === yCol)) {
      setYCol(
        defaultY ??
          numericColumns.find((c) => c.name !== (defaultX ?? numericColumns[0]?.name))?.name ??
          numericColumns[0]?.name ??
          ''
      );
    }
  }, [numericColumns, defaultX, defaultY, xCol, yCol]);

  const xMeta = numericColumns.find((c) => c.name === xCol) ?? null;
  const yMeta = numericColumns.find((c) => c.name === yCol) ?? null;

  const paired = useMemo(() => {
    if (!xCol || !yCol) return { xs: [], ys: [], r: 0, slope: 0, intercept: 0 };
    return computePairedValues(rows, xCol, yCol);
  }, [rows, xCol, yCol]);

  const option: EChartsCoreOption = useMemo(() => {
    const pts = paired.xs.map((x, i) => [x, paired.ys[i]]);
    // Cap rendered dots cleanly at 1500 to keep canvas silky smooth on huge CSVs
    const step = pts.length > 1500 ? Math.ceil(pts.length / 1500) : 1;
    const sampled = step === 1 ? pts : pts.filter((_, i) => i % step === 0);

    let linePts: number[][] = [];
    if (paired.xs.length >= 2) {
      const minX = Math.min(...paired.xs);
      const maxX = Math.max(...paired.xs);
      linePts = [
        [minX, paired.intercept + paired.slope * minX],
        [maxX, paired.intercept + paired.slope * maxX],
      ];
    }

    return {
      animationDuration: 280,
      grid: { left: 54, right: 20, top: 24, bottom: 42 },
      tooltip: {
        trigger: 'item',
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as { value?: number[] };
          if (!p.value) return '';
          return `<div style="font-variant-numeric:tabular-nums">${xCol}: <b>${formatMetricValue(p.value[0], xMeta)}</b><br/>${yCol}: <b>${formatMetricValue(p.value[1], yMeta)}</b></div>`;
        },
      },
      xAxis: {
        type: 'value',
        name: xCol,
        nameLocation: 'middle',
        nameGap: 24,
        nameTextStyle: { color: palette.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: palette.gridLine, type: 'dashed' } },
        axisLabel: { color: palette.textMuted, fontSize: 10, formatter: (v: number) => formatAxisCompact(v) },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine, type: 'dashed' } },
        axisLabel: { color: palette.textMuted, fontSize: 10, formatter: (v: number) => formatAxisCompact(v) },
      },
      series: [
        {
          type: 'scatter',
          data: sampled,
          symbolSize: sampled.length > 400 ? 5 : 7,
          itemStyle: {
            color: palette.accent,
            opacity: 0.62,
          },
        },
        ...(linePts.length === 2
          ? [
              {
                name: 'OLS Trend',
                type: 'line',
                data: linePts,
                showSymbol: false,
                silent: true,
                lineStyle: { color: palette.warning, width: 2, type: 'dashed' },
              },
            ]
          : []),
      ],
    };
  }, [paired, palette, xCol, yCol, xMeta, yMeta]);

  const absR = Math.abs(paired.r);
  const badgeClass =
    absR >= 0.7
      ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
      : absR >= 0.4
        ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
        : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]';

  return (
    <div className="card-surface flex flex-col p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div>
            <h3 className="text-sm font-semibold">Metric Correlation Scatter</h3>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
              <span className={`rounded px-1.5 py-0.5 font-semibold tabular-nums ${badgeClass}`}>
                r = {paired.r >= 0 ? '+' : ''}
                {paired.r.toFixed(3)}
              </span>
              <span className="text-[var(--text-subtle)] tabular-nums">
                R² = {(paired.r * paired.r).toFixed(2)} • n = {paired.xs.length.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <select
            value={xCol}
            aria-label="Scatter X axis metric"
            onChange={(e) => setXCol(e.target.value)}
            className="h-7 max-w-[130px] rounded-lg border bg-[var(--surface-subtle)] px-1.5 text-[11px] outline-none"
          >
            {numericColumns.map((c) => (
              <option key={c.name} value={c.name}>X: {c.name}</option>
            ))}
          </select>
          <select
            value={yCol}
            aria-label="Scatter Y axis metric"
            onChange={(e) => setYCol(e.target.value)}
            className="h-7 max-w-[130px] rounded-lg border bg-[var(--surface-subtle)] px-1.5 text-[11px] outline-none"
          >
            {numericColumns.map((c) => (
              <option key={c.name} value={c.name}>Y: {c.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => chartRef.current?.exportPng(`scatter-${xCol}-vs-${yCol}.png`, palette.surface)}
            title="Export chart as PNG"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {paired.xs.length >= 2 ? (
        <EChartWrapper ref={chartRef} option={option} height={290} />
      ) : (
        <div className="flex h-[290px] items-center justify-center text-xs text-[var(--text-subtle)]">
          Upload a dataset with at least two numeric columns to compare correlations.
        </div>
      )}
    </div>
  );
}
