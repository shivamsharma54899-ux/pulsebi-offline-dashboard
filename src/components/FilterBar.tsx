import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, Filter, RotateCcw, Search, X } from 'lucide-react';
import type { DatasetSchema, FilterState } from '../types/data';
import { countActiveFilters } from '../utils/filters';
import { formatDateShort } from '../utils/parser';

interface FilterBarProps {
  schema: DatasetSchema;
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  filteredCount: number;
  totalCount: number;
}

interface MultiSelectProps {
  columnName: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

function CategoryMultiSelect({ columnName, options, selected, onChange }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const filteredOpts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const toggleVal = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
          selected.length > 0
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
        }`}
      >
        <span className="max-w-[110px] truncate">{columnName}</span>
        {selected.length > 0 && (
          <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
            {selected.length}
          </span>
        )}
        <ChevronDown className="h-3.5 w-3.5 opacity-70" />
      </button>

      {open && (
        <div className="absolute left-0 top-9 z-40 w-56 rounded-xl border bg-[var(--surface)] p-2 shadow-xl">
          {options.length > 6 && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--text-subtle)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${columnName}…`}
                className="w-full rounded-lg border bg-[var(--surface-subtle)] py-1.5 pl-7 pr-2 text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {filteredOpts.map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label
                  key={opt}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-subtle)]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleVal(opt)}
                    className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                  />
                  <span className="truncate">{opt}</span>
                </label>
              );
            })}
            {filteredOpts.length === 0 && (
              <p className="px-2 py-2 text-center text-[11px] text-[var(--text-subtle)]">No matches</p>
            )}
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="mt-2 w-full rounded-lg border py-1 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
            >
              Clear selection
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FilterBar({
  schema,
  filters,
  onChange,
  onReset,
  filteredCount,
  totalCount,
}: FilterBarProps) {
  const dateMeta = useMemo(
    () => schema.columns.find((c) => c.name === schema.primaryDateCol) ?? null,
    [schema]
  );

  // Pick up to 4 useful categorical columns (primary segment first)
  const filterCatCols = useMemo(() => {
    const cats = schema.columns.filter((c) => c.type === 'categorical' && c.uniqueCount >= 2 && c.uniqueCount <= 35);
    const ordered = [...cats].sort((a, b) => {
      if (a.name === schema.primarySegmentCol) return -1;
      if (b.name === schema.primarySegmentCol) return 1;
      return a.uniqueCount - b.uniqueCount;
    });
    return ordered.slice(0, 4);
  }, [schema]);

  const catOptionsMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const col of filterCatCols) {
      const set = new Set<string>();
      for (const row of schema.rows) {
        const v = row[col.name];
        set.add(v === null || v === undefined || v === '' ? '(Blank)' : String(v));
      }
      map[col.name] = Array.from(set).sort((a, b) => a.localeCompare(b));
    }
    return map;
  }, [filterCatCols, schema.rows]);

  const activeCount = countActiveFilters(filters);

  const applyPreset = (days: number | 'all' | 'ytd') => {
    if (!dateMeta?.maxDate || !dateMeta?.minDate) return;
    if (days === 'all') {
      onChange({ ...filters, dateStart: '', dateEnd: '' });
      return;
    }
    const maxDt = new Date(dateMeta.maxDate);
    if (days === 'ytd') {
      const ytdStart = new Date(maxDt.getFullYear(), 0, 1);
      onChange({
        ...filters,
        dateStart: formatDateShort(ytdStart),
        dateEnd: formatDateShort(maxDt),
      });
      return;
    }
    const startDt = new Date(maxDt.getFullYear(), maxDt.getMonth(), maxDt.getDate() - (days - 1));
    const clampedStart = startDt.getTime() < dateMeta.minDate ? new Date(dateMeta.minDate) : startDt;
    onChange({
      ...filters,
      dateStart: formatDateShort(clampedStart),
      dateEnd: formatDateShort(maxDt),
    });
  };

  return (
    <section className="no-print border-b bg-[var(--surface)]/70">
      <div className="mx-auto max-w-[1440px] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] mr-1">
            <Filter className="h-3.5 w-3.5" />
            Filters
          </span>

          {/* Date range */}
          {dateMeta && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2 py-1">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
              <input
                type="date"
                aria-label="Start date"
                value={filters.dateStart}
                min={dateMeta.minDate ? formatDateShort(new Date(dateMeta.minDate)) : undefined}
                max={dateMeta.maxDate ? formatDateShort(new Date(dateMeta.maxDate)) : undefined}
                onChange={(e) => onChange({ ...filters, dateStart: e.target.value })}
                className="bg-transparent text-xs outline-none tabular-nums"
              />
              <span className="text-[11px] text-[var(--text-subtle)]">→</span>
              <input
                type="date"
                aria-label="End date"
                value={filters.dateEnd}
                min={dateMeta.minDate ? formatDateShort(new Date(dateMeta.minDate)) : undefined}
                max={dateMeta.maxDate ? formatDateShort(new Date(dateMeta.maxDate)) : undefined}
                onChange={(e) => onChange({ ...filters, dateEnd: e.target.value })}
                className="bg-transparent text-xs outline-none tabular-nums"
              />
              <div className="hidden items-center gap-0.5 border-l pl-1.5 md:flex">
                {[
                  { label: '90D', val: 90 as const },
                  { label: '180D', val: 180 as const },
                  { label: 'YTD', val: 'ytd' as const },
                  { label: 'All', val: 'all' as const },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p.val)}
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Categorical multi-select filters */}
          {filterCatCols.map((col) => (
            <CategoryMultiSelect
              key={col.name}
              columnName={col.name}
              options={catOptionsMap[col.name] ?? []}
              selected={filters.categories[col.name] ?? []}
              onChange={(vals) =>
                onChange({
                  ...filters,
                  categories: { ...filters.categories, [col.name]: vals },
                })
              }
            />
          ))}

          {/* Global search */}
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-subtle)]" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              placeholder="Quick search rows…"
              className="h-8 w-full rounded-lg border bg-[var(--surface)] pl-8 pr-7 text-xs outline-none focus:border-[var(--accent)]"
            />
            {filters.search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onChange({ ...filters, search: '' })}
                className="absolute right-2 top-2 text-[var(--text-subtle)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Right side summary + reset */}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-subtle)] tabular-nums">
              Showing <strong className="text-[var(--text)]">{filteredCount.toLocaleString()}</strong> /{' '}
              {totalCount.toLocaleString()}
            </span>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent)] transition hover:opacity-85"
              >
                <RotateCcw className="h-3 w-3" />
                Reset ({activeCount})
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
