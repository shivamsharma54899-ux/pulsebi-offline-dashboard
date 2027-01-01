import { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type { CategoryAggregate, ColumnMeta } from '../../types/data';
import { formatAxisCompact, getChartPalette } from '../../utils/echartsSetup';
import { formatMetricValue } from '../../utils/parser';
import { EChartWrapper, type EChartHandle } from '../EChartWrapper';

interface CategoryBreakdownChartProps {
  categories: CategoryAggregate[];
  segmentColName: string | null;
  metricCol?: ColumnMeta | null;
  aggregation: string;
  selectedValues: string[];
  onToggleCategory: (value: string) => void;
  topN: number;
  onTopNChange: (n: number) => void;
  isDark: boolean;
}

export function CategoryBreakdownChart({
  categories,
  segmentColName,
  metricCol,
  aggregation,
  selectedValues,
  onToggleCategory,
  topN,
  onTopNChange,
  isDark,
}: CategoryBreakdownChartProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const [groupOther, setGroupOther] = useState(true);
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  const displayed = useMemo(() => {
    if (groupOther) return categories;
    return categories.filter((c) => !c.isOther);
  }, [categories, groupOther]);

  const option: EChartsCoreOption = useMemo(() => {
    const rev = [...displayed].reverse();
    const names = rev.map((c) => c.name);
    const hasFilter = selectedValues.length > 0;

    return {
      animationDuration: 300,
      grid: { left: 10, right: 54, top: 12, bottom: 26, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const p = arr[0] as { dataIndex?: number } | undefined;
          const item = p?.dataIndex !== undefined ? rev[p.dataIndex] : undefined;
          if (!item) return '';
          return `<div style="font-variant-numeric:tabular-nums"><b>${item.name}</b><br/>Value: <b>${formatMetricValue(item.value, aggregation === 'count' ? null : metricCol)}</b><br/>Share: ${(item.share * 100).toFixed(1)}% • ${item.count.toLocaleString()} rows${item.isOther ? '' : '<br/><span style="font-size:10px;opacity:0.75">Click bar to cross-filter</span>'}</div>`;
        },
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine, type: 'dashed' } },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 10,
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      yAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: palette.axisLine } },
        axisLabel: {
          color: palette.text,
          fontSize: 11,
          width: 115,
          overflow: 'truncate',
        },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 24,
          data: rev.map((c, idx) => {
            const isSelected = selectedValues.includes(c.name);
            const color = c.isOther
              ? '#94a3b8'
              : palette.series[(rev.length - 1 - idx) % palette.series.length];
            return {
              value: c.value,
              itemStyle: {
                color,
                borderRadius: [0, 5, 5, 0],
                opacity: hasFilter && !isSelected && !c.isOther ? 0.35 : 1,
              },
            };
          }),
          label: {
            show: true,
            position: 'right',
            color: palette.textMuted,
            fontSize: 10,
            formatter: (params: unknown) => {
              const p = params as { dataIndex?: number };
              const item = p.dataIndex !== undefined ? rev[p.dataIndex] : undefined;
              return item ? `${(item.share * 100).toFixed(0)}%` : '';
            },
          },
        },
      ],
    };
  }, [displayed, palette, selectedValues, metricCol, aggregation]);

  return (
    <div className="card-surface flex flex-col p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            Breakdown by {segmentColName ?? 'Category'}
          </h3>
          <p className="text-[11px] text-[var(--text-subtle)]">
            Top {topN} segments • Click a bar to cross-filter
          </p>
        </div>

        <div className="no-print flex items-center gap-1.5">
          <select
            value={topN}
            aria-label="Top N categories"
            onChange={(e) => onTopNChange(Number(e.target.value))}
            className="h-7 rounded-lg border bg-[var(--surface-subtle)] px-1.5 text-[11px] outline-none"
          >
            {[4, 5, 8, 12, 20].map((n) => (
              <option key={n} value={n}>Top {n}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setGroupOther((v) => !v)}
            className={`h-7 rounded-lg border px-2 text-[11px] font-medium transition ${
              groupOther
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--surface)] text-[var(--text-muted)]'
            }`}
          >
            Other
          </button>
          <button
            type="button"
            onClick={() => chartRef.current?.exportPng(`breakdown-${segmentColName ?? 'category'}.png`, palette.surface)}
            title="Export chart as PNG"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {displayed.length > 0 ? (
        <EChartWrapper
          ref={chartRef}
          option={option}
          height={290}
          onChartClick={(params) => {
            const name = params.name;
            if (typeof name === 'string' && !name.startsWith('Other (')) {
              onToggleCategory(name);
            }
          }}
        />
      ) : (
        <div className="flex h-[290px] items-center justify-center text-xs text-[var(--text-subtle)]">
          No categorical column available for breakdown.
        </div>
      )}
    </div>
  );
}
