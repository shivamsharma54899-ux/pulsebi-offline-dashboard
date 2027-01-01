import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from 'lucide-react';
import type { ColumnMeta, DataRow, DatasetSchema } from '../types/data';
import { downloadCsv } from '../utils/csvExport';
import { formatDateShort, formatMetricValue } from '../utils/parser';
import { computeNumericSummary } from '../utils/stats';

interface DataTableTabProps {
  schema: DatasetSchema;
  rows: DataRow[];
  fileName: string;
}

export function DataTableTab({ schema, rows, fileName }: DataTableTabProps) {
  const [tableSearch, setTableSearch] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(schema.primaryDateCol);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const searchedRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      schema.columns.some((col) => {
        const v = row[col.name];
        if (v === null || v === undefined) return false;
        const s = v instanceof Date ? formatDateShort(v) : String(v);
        return s.toLowerCase().includes(q);
      })
    );
  }, [rows, tableSearch, schema.columns]);

  const sortedRows = useMemo(() => {
    if (!sortCol) return searchedRows;
    const copy = [...searchedRows];
    copy.sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      let cmp = 0;
      if (va instanceof Date && vb instanceof Date) {
        cmp = va.getTime() - vb.getTime();
      } else if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [searchedRows, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = sortedRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const columnSummaries = useMemo(() => {
    return schema.columns.map((col) => {
      if (col.type === 'numeric') {
        const vals = searchedRows
          .map((r) => r[col.name])
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        const s = computeNumericSummary(vals, searchedRows.length - vals.length);
        return {
          col,
          statLine: `Avg ${formatMetricValue(s.mean, col, true)} • Min ${formatMetricValue(s.min, col, true)} • Max ${formatMetricValue(s.max, col, true)}`,
          nulls: s.nullCount,
        };
      }
      const unique = new Set<string>();
      let nulls = 0;
      for (const r of searchedRows) {
        const v = r[col.name];
        if (v === null || v === undefined || v === '') {
          nulls++;
        } else {
          unique.add(v instanceof Date ? formatDateShort(v) : String(v));
        }
      }
      return {
        col,
        statLine: `${unique.size.toLocaleString()} unique`,
        nulls,
      };
    });
  }, [schema.columns, searchedRows]);

  const toggleSort = (colName: string) => {
    if (sortCol === colName) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colName);
      setSortDir('asc');
    }
    setPage(0);
  };

  const handleExportCsv = () => {
    const headers = schema.columns.map((c) => c.name);
    const exportRows = sortedRows.map((row) =>
      headers.map((h) => {
        const v = row[h];
        if (v instanceof Date) return formatDateShort(v);
        return v;
      })
    );
    const base = fileName.replace(/\.(xlsx|xls|csv)$/i, '');
    downloadCsv(`${base}-filtered.csv`, headers, exportRows);
  };

  const renderCell = (col: ColumnMeta, val: unknown) => {
    if (val === null || val === undefined || val === '') {
      return <span className="text-[var(--text-subtle)]">—</span>;
    }
    if (val instanceof Date) {
      return <span className="tabular-nums">{formatDateShort(val)}</span>;
    }
    if (typeof val === 'number' && col.type === 'numeric') {
      return <span className="tabular-nums font-medium">{formatMetricValue(val, col, false)}</span>;
    }
    return <span className="block max-w-[220px] truncate" title={String(val)}>{String(val)}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Column summary stats strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {columnSummaries.map(({ col, statLine, nulls }) => (
          <div
            key={col.name}
            className="card-surface min-w-[175px] shrink-0 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold">{col.name}</span>
              <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--text-subtle)]">
                {col.type}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[var(--text-muted)] tabular-nums" title={statLine}>
              {statLine}
            </p>
            <p className="text-[10px] text-[var(--text-subtle)] tabular-nums">
              {nulls > 0 ? `${nulls.toLocaleString()} blank` : 'No blanks'}
            </p>
          </div>
        ))}
      </div>

      {/* Main Table Card */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-subtle)]" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search inside table…"
                className="h-8 w-full rounded-lg border bg-[var(--surface-subtle)] pl-8 pr-3 text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
            <span className="text-xs text-[var(--text-subtle)] tabular-nums">
              <strong className="text-[var(--text)]">{sortedRows.length.toLocaleString()}</strong> row{sortedRows.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="no-print flex items-center gap-2">
            <select
              value={pageSize}
              aria-label="Rows per page"
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="h-8 rounded-lg border bg-[var(--surface-subtle)] px-2 text-xs outline-none"
            >
              {[15, 25, 50, 100].map((s) => (
                <option key={s} value={s}>{s} / page</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Filtered CSV
            </button>
          </div>
        </div>

        <div className="max-h-[540px] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
              <tr>
                {schema.columns.map((col) => {
                  const active = sortCol === col.name;
                  return (
                    <th
                      key={col.name}
                      onClick={() => toggleSort(col.name)}
                      className={`cursor-pointer select-none whitespace-nowrap px-3.5 py-2.5 font-semibold transition hover:text-[var(--text)] ${
                        col.type === 'numeric' ? 'text-right' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.name}
                        {active ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-[var(--accent)]" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-35" />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y">
              {pageRows.map((row, idx) => (
                <tr key={safePage * pageSize + idx} className="hover:bg-[var(--surface-subtle)]/45">
                  {schema.columns.map((col) => (
                    <td
                      key={col.name}
                      className={`whitespace-nowrap px-3.5 py-2 ${col.type === 'numeric' ? 'text-right' : ''}`}
                    >
                      {renderCell(col, row[col.name])}
                    </td>
                  ))}
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr>
                  <td
                    colSpan={schema.columns.length}
                    className="px-4 py-10 text-center text-xs text-[var(--text-subtle)]"
                  >
                    No matching rows found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="no-print flex items-center justify-between border-t px-4 py-2.5 text-xs text-[var(--text-subtle)]">
          <span className="tabular-nums">
            Page <strong className="text-[var(--text)]">{safePage + 1}</strong> of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-7 items-center gap-1 rounded-lg border bg-[var(--surface)] px-2.5 font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex h-7 items-center gap-1 rounded-lg border bg-[var(--surface)] px-2.5 font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
