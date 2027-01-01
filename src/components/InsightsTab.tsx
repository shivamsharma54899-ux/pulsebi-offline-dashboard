import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  Link2,
  PieChart,
  TrendingUp,
} from 'lucide-react';
import type {
  AnomalyMethod,
  AnomalyPoint,
  CategoryAggregate,
  ColumnMeta,
  CorrelationPair,
  InsightItem,
} from '../types/data';
import { formatMetricValue } from '../utils/parser';

interface InsightsTabProps {
  insights: InsightItem[];
  anomalies: AnomalyPoint[];
  anomalyMethod: AnomalyMethod;
  onAnomalyMethodChange: (method: AnomalyMethod) => void;
  categories: CategoryAggregate[];
  correlations: CorrelationPair[];
  metricCol?: ColumnMeta | null;
  segmentColName: string | null;
  onInspectAnomaly: (anomalyKey: string) => void;
}

const SEVERITY_STYLES = {
  positive: {
    border: 'border-l-[var(--positive)]',
    badge: 'bg-[var(--positive-soft)] text-[var(--positive)]',
  },
  warning: {
    border: 'border-l-[var(--warning)]',
    badge: 'bg-[var(--warning-soft)] text-[var(--warning)]',
  },
  critical: {
    border: 'border-l-[var(--negative)]',
    badge: 'bg-[var(--negative-soft)] text-[var(--negative)]',
  },
  info: {
    border: 'border-l-[var(--accent)]',
    badge: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  },
} as const;

function InsightIcon({ category }: { category: InsightItem['category'] }) {
  switch (category) {
    case 'trend':
      return <TrendingUp className="h-4 w-4" />;
    case 'anomaly':
      return <AlertTriangle className="h-4 w-4" />;
    case 'pareto':
      return <PieChart className="h-4 w-4" />;
    case 'correlation':
      return <Link2 className="h-4 w-4" />;
    default:
      return <Activity className="h-4 w-4" />;
  }
}

export function InsightsTab({
  insights,
  anomalies,
  anomalyMethod,
  onAnomalyMethodChange,
  categories,
  correlations,
  metricCol,
  segmentColName,
  onInspectAnomaly,
}: InsightsTabProps) {
  return (
    <div className="space-y-5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Automated Analyst Insights</h2>
          <p className="text-xs text-[var(--text-subtle)]">
            Deterministic statistical narrative computed 100% locally from your filtered dataset — zero LLM or cloud calls.
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <span className="text-[11px] font-medium text-[var(--text-subtle)]">Anomaly method:</span>
          <div className="inline-flex overflow-hidden rounded-lg border bg-[var(--surface-subtle)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onAnomalyMethodChange('zscore')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                anomalyMethod === 'zscore'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--text-subtle)]'
              }`}
            >
              Z-Score (2.5σ)
            </button>
            <button
              type="button"
              onClick={() => onAnomalyMethodChange('iqr')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                anomalyMethod === 'iqr'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--text-subtle)]'
              }`}
            >
              IQR (1.5×)
            </button>
          </div>
        </div>
      </div>

      {/* Insight cards grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {insights.map((ins) => {
          const st = SEVERITY_STYLES[ins.severity];
          return (
            <article
              key={ins.id}
              className={`card-surface flex flex-col justify-between border-l-4 p-4 ${st.border}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}>
                    <InsightIcon category={ins.category} />
                    {ins.badge}
                  </span>
                  {ins.metric && (
                    <span className="text-sm font-bold tabular-nums text-[var(--text)]">
                      {ins.metric}
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 text-sm font-semibold leading-snug">{ins.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {ins.summary}
                </p>
                {ins.detail && (
                  <p className="mt-2 text-[11px] text-[var(--text-subtle)]">{ins.detail}</p>
                )}
              </div>

              {ins.anomalyKey && (
                <button
                  type="button"
                  onClick={() => onInspectAnomaly(ins.anomalyKey!)}
                  className="no-print mt-3 inline-flex w-fit items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Highlight on time-series chart
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </article>
          );
        })}
      </div>

      {/* Anomalies + Pareto detail panels */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Anomaly List */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold">Flagged Anomalies ({anomalies.length})</h3>
              <p className="text-[11px] text-[var(--text-subtle)]">
                Sorted by statistical extremity ({anomalyMethod === 'zscore' ? 'Z-score' : 'IQR fences'})
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
          </div>
          {anomalies.length > 0 ? (
            <div className="max-h-72 overflow-y-auto divide-y">
              {anomalies.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => onInspectAnomaly(a.key)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{a.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          a.direction === 'high'
                            ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                            : 'bg-[var(--negative-soft)] text-[var(--negative)]'
                        }`}
                      >
                        {a.direction === 'high' ? 'Spike' : 'Drop'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">{a.reason}</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-xs font-bold">{formatMetricValue(a.value, metricCol)}</div>
                    <div className="text-[10px] text-[var(--text-subtle)]">
                      base {formatMetricValue(a.expected, metricCol, true)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-subtle)]">
              No outliers detected under current filter selection.
            </div>
          )}
        </div>

        {/* Pareto Contribution Breakdown */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold">
                Pareto 80/20 — {segmentColName ?? 'Category'}
              </h3>
              <p className="text-[11px] text-[var(--text-subtle)]">
                Cumulative share highlighting top revenue/metric drivers
              </p>
            </div>
            <BarChart2 className="h-4 w-4 text-[var(--accent)]" />
          </div>
          {categories.length > 0 ? (
            <div className="max-h-72 overflow-y-auto divide-y">
              {categories.filter((c) => !c.isOther).map((c) => {
                const inTop80 = c.cumulativeShare <= 0.85;
                return (
                  <div key={c.name} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                        <strong className="text-[var(--text)]">{formatMetricValue(c.value, metricCol, true)}</strong> •{' '}
                        {(c.share * 100).toFixed(1)}% (cum {(c.cumulativeShare * 100).toFixed(0)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, c.share * 100)}%`,
                          backgroundColor: inTop80 ? 'var(--accent)' : 'var(--border-strong)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-subtle)]">
              Map a categorical column to inspect Pareto concentration.
            </div>
          )}
        </div>
      </div>

      {/* Correlation Pairs Table */}
      <div className="card-surface overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold">Numeric Correlation Matrix (Pearson r)</h3>
            <p className="text-[11px] text-[var(--text-subtle)]">
              Top paired relationships ranked by absolute correlation strength
            </p>
          </div>
          <Link2 className="h-4 w-4 text-[var(--accent)]" />
        </div>
        {correlations.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-[var(--surface-subtle)]/60 text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Metric Pair</th>
                  <th className="px-4 py-2 font-semibold">Strength</th>
                  <th className="px-4 py-2 text-right font-semibold">r</th>
                  <th className="px-4 py-2 text-right font-semibold">R²</th>
                  <th className="px-4 py-2 text-right font-semibold">Rows</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {correlations.slice(0, 12).map((p) => {
                  const pct = Math.abs(p.r) * 100;
                  const barColor =
                    Math.abs(p.r) >= 0.7
                      ? p.r > 0
                        ? 'var(--positive)'
                        : 'var(--negative)'
                      : Math.abs(p.r) >= 0.4
                        ? 'var(--warning)'
                        : 'var(--border-strong)';
                  return (
                    <tr key={`${p.colA}-${p.colB}`} className="hover:bg-[var(--surface-subtle)]/40">
                      <td className="px-4 py-2.5 font-medium">
                        {p.colA} <span className="text-[var(--text-subtle)]">×</span> {p.colB}
                      </td>
                      <td className="px-4 py-2.5 w-44">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                          <span className="text-[10px] capitalize text-[var(--text-subtle)] w-14">
                            {p.strength}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        {p.r >= 0 ? '+' : ''}
                        {p.r.toFixed(3)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {(p.r * p.r).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-subtle)]">
                        {p.n.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-xs text-[var(--text-subtle)]">
            Need at least two numeric columns to compute correlations.
          </div>
        )}
      </div>
    </div>
  );
}
