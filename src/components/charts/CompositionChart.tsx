import { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import type { CategoryAggregate, ColumnMeta } from '../../types/data';
import { getChartPalette } from '../../utils/echartsSetup';
import { formatMetricValue } from '../../utils/parser';
import { EChartWrapper, type EChartHandle } from '../EChartWrapper';

interface CompositionChartProps {
  categories: CategoryAggregate[];
  segmentColName: string | null;
  metricCol?: ColumnMeta | null;
  aggregation: string;
  isDark: boolean;
}

export function CompositionChart({
  categories,
  segmentColName,
  metricCol,
  aggregation,
  isDark,
}: CompositionChartProps) {
  const chartRef = useRef<EChartHandle | null>(null);
  const [mode, setMode] = useState<'donut' | 'treemap'>('donut');
  const palette = useMemo(() => getChartPalette(isDark), [isDark]);

  const option: EChartsCoreOption = useMemo(() => {
    const positiveItems = categories.filter((c) => c.value > 0);

    if (mode === 'treemap') {
      return {
        animationDuration: 300,
        tooltip: {
          backgroundColor: palette.tooltipBg,
          borderColor: palette.tooltipBorder,
          borderWidth: 1,
          textStyle: { color: palette.tooltipText, fontSize: 12 },
          formatter: (info: unknown) => {
            const p = info as { name?: string; value?: number };
            const found = positiveItems.find((c) => c.name === p.name);
            return `<div style="font-variant-numeric:tabular-nums"><b>${p.name ?? ''}</b><br/>${formatMetricValue(p.value, aggregation === 'count' ? null : metricCol)}<br/>Share: ${found ? (found.share * 100).toFixed(1) : '0'}%</div>`;
          },
        },
        series: [
          {
            type: 'treemap',
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            left: 4,
            right: 4,
            top: 4,
            bottom: 4,
            label: {
              show: true,
              formatter: (p: unknown) => {
                const info = p as { name?: string };
                const found = positiveItems.find((c) => c.name === info.name);
                return `${info.name ?? ''}\n${found ? `${(found.share * 100).toFixed(1)}%` : ''}`;
              },
              fontSize: 11,
              color: '#ffffff',
              fontWeight: 600,
            },
            itemStyle: {
              borderColor: palette.surface,
              borderWidth: 2,
              gapWidth: 2,
              borderRadius: 4,
            },
            data: positiveItems.map((c, idx) => ({
              name: c.name,
              value: c.value,
              itemStyle: {
                color: c.isOther ? '#64748b' : palette.series[idx % palette.series.length],
              },
            })),
          },
        ],
      };
    }

    return {
      animationDuration: 300,
      tooltip: {
        trigger: 'item',
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as { name?: string; value?: number; percent?: number };
          return `<div style="font-variant-numeric:tabular-nums"><b>${p.name ?? ''}</b><br/>${formatMetricValue(p.value, aggregation === 'count' ? null : metricCol)} (${(p.percent ?? 0).toFixed(1)}%)</div>`;
        },
      },
      legend: {
        type: 'scroll',
        orient: 'horizontal',
        bottom: 0,
        textStyle: { color: palette.textMuted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      series: [
        {
          type: 'pie',
          radius: ['50%', '76%'],
          center: ['50%', '45%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderColor: palette.surface,
            borderWidth: 2,
          },
          label: {
            show: true,
            color: palette.text,
            fontSize: 11,
            formatter: '{d}%',
          },
          data: positiveItems.map((c, idx) => ({
            name: c.name,
            value: c.value,
            itemStyle: {
              color: c.isOther ? '#94a3b8' : palette.series[idx % palette.series.length],
            },
          })),
        },
      ],
    };
  }, [categories, mode, palette, metricCol, aggregation]);

  return (
    <div className="card-surface flex flex-col p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {segmentColName ?? 'Category'} Composition
          </h3>
          <p className="text-[11px] text-[var(--text-subtle)]">
            Share of total across active filters
          </p>
        </div>

        <div className="no-print flex items-center gap-1.5">
          <div className="inline-flex overflow-hidden rounded-lg border bg-[var(--surface-subtle)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMode('donut')}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                mode === 'donut' ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-subtle)]'
              }`}
            >
              Donut
            </button>
            <button
              type="button"
              onClick={() => setMode('treemap')}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                mode === 'treemap' ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-subtle)]'
              }`}
            >
              Treemap
            </button>
          </div>
          <button
            type="button"
            onClick={() => chartRef.current?.exportPng(`composition-${mode}.png`, palette.surface)}
            title="Export chart as PNG"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {categories.some((c) => c.value > 0) ? (
        <EChartWrapper ref={chartRef} option={option} height={290} />
      ) : (
        <div className="flex h-[290px] items-center justify-center text-xs text-[var(--text-subtle)]">
          No positive categorical values to display.
        </div>
      )}
    </div>
  );
}
