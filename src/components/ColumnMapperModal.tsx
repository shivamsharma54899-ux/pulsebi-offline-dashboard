import { X } from 'lucide-react';
import type { AggregationType, ColumnType, DatasetSchema } from '../types/data';

interface ColumnMapperModalProps {
  open: boolean;
  onClose: () => void;
  schema: DatasetSchema;
  typeOverrides: Record<string, ColumnType>;
  onOverrideType: (columnName: string, newType: ColumnType) => void;
  onUpdateMapping: (patch: {
    primaryDateCol?: string | null;
    primaryMetricCol?: string | null;
    secondaryMetricCol?: string | null;
    primarySegmentCol?: string | null;
    aggregation?: AggregationType;
  }) => void;
  onResetOverrides: () => void;
}

export function ColumnMapperModal({
  open,
  onClose,
  schema,
  typeOverrides,
  onOverrideType,
  onUpdateMapping,
  onResetOverrides,
}: ColumnMapperModalProps) {
  if (!open) return null;

  const dateCols = schema.columns.filter((c) => c.type === 'date');
  const numCols = schema.columns.filter((c) => c.type === 'numeric');
  const catCols = schema.columns.filter((c) => c.type === 'categorical');

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Schema & Column Mapper"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l bg-[var(--surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">Schema &amp; Column Mapper</h2>
            <p className="text-xs text-[var(--text-subtle)]">
              Assign primary dashboard roles or override auto-detected column types.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close column mapper"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Primary role assignments */}
          <section className="rounded-xl border bg-[var(--surface-subtle)]/60 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Primary Analytics Roles
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">Primary Date / Time</span>
                <select
                  value={schema.primaryDateCol ?? ''}
                  onChange={(e) => onUpdateMapping({ primaryDateCol: e.target.value || null })}
                  className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="">(None)</option>
                  {dateCols.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">Primary Metric</span>
                <select
                  value={schema.primaryMetricCol ?? ''}
                  onChange={(e) => onUpdateMapping({ primaryMetricCol: e.target.value || null })}
                  className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="">(Count rows)</option>
                  {numCols.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">Primary Segment / Dimension</span>
                <select
                  value={schema.primarySegmentCol ?? ''}
                  onChange={(e) => onUpdateMapping({ primarySegmentCol: e.target.value || null })}
                  className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="">(None)</option>
                  {catCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.uniqueCount} unique)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">Aggregation Method</span>
                <select
                  value={schema.aggregation}
                  onChange={(e) => onUpdateMapping({ aggregation: e.target.value as AggregationType })}
                  className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="sum">SUM (Total)</option>
                  <option value="avg">AVG (Mean)</option>
                  <option value="count">COUNT (Rows)</option>
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">Secondary Metric (for Scatter comparison)</span>
                <select
                  value={schema.secondaryMetricCol ?? ''}
                  onChange={(e) => onUpdateMapping({ secondaryMetricCol: e.target.value || null })}
                  className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="">(None)</option>
                  {numCols.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Column type override list */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Column Type Inference ({schema.columns.length})
              </h3>
              {Object.keys(typeOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={onResetOverrides}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Reset overrides
                </button>
              )}
            </div>

            <div className="divide-y rounded-xl border bg-[var(--surface)]">
              {schema.columns.map((col) => {
                const isOverridden = Boolean(typeOverrides[col.name]);
                return (
                  <div
                    key={col.name}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{col.name}</span>
                        {isOverridden && (
                          <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            Manual
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-subtle)] tabular-nums">
                        {col.uniqueCount.toLocaleString()} unique • {col.nullCount.toLocaleString()} blank • e.g.{' '}
                        {col.sampleValues.slice(0, 2).join(', ') || '—'}
                      </p>
                    </div>
                    <select
                      value={col.type}
                      aria-label={`Type for ${col.name}`}
                      onChange={(e) => onOverrideType(col.name, e.target.value as ColumnType)}
                      className="shrink-0 rounded-lg border bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[var(--accent)]"
                    >
                      <option value="date">Date / Time</option>
                      <option value="numeric">Numeric</option>
                      <option value="categorical">Categorical</option>
                      <option value="text">Text</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
