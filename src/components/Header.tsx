import { useRef } from 'react';
import {
  Activity,
  FileSpreadsheet,
  LayoutDashboard,
  Lightbulb,
  Moon,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Table2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { ActiveTab, WorkbookData } from '../types/data';

interface HeaderProps {
  workbook: WorkbookData | null;
  activeSheetName: string;
  onSelectSheet: (name: string) => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenMapper: () => void;
  onUploadFile: (file: File) => void;
  onResetToUpload: () => void;
  anomalyCount: number;
  filteredRowCount: number;
}

const TABS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'insights', label: 'Insights', icon: Lightbulb },
  { id: 'forecast', label: 'Forecast', icon: TrendingUp },
  { id: 'table', label: 'Data Table', icon: Table2 },
];

export function Header({
  workbook,
  activeSheetName,
  onSelectSheet,
  activeTab,
  onSelectTab,
  isDark,
  onToggleTheme,
  onOpenMapper,
  onUploadFile,
  onResetToUpload,
  anomalyCount,
  filteredRowCount,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="no-print sticky top-0 z-30 border-b bg-[var(--surface)]/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          {/* Brand + Dataset info */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onResetToUpload}
              className="flex shrink-0 items-center gap-2 rounded-lg text-left transition hover:opacity-85"
              title="Back to upload screen"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
                <Activity className="h-4 w-4" />
              </span>
              <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">
                PulseBI
              </span>
            </button>

            {workbook && (
              <>
                <span className="hidden h-5 w-px bg-[var(--border)] sm:inline-block" />
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex min-w-0 items-center gap-1.5 rounded-lg border bg-[var(--surface-subtle)] px-2.5 py-1 text-xs">
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[var(--positive)]" />
                    <span className="truncate font-medium max-w-[160px] md:max-w-[240px]" title={workbook.fileName}>
                      {workbook.fileName}
                    </span>
                    {workbook.isSample && (
                      <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                        Sample
                      </span>
                    )}
                  </div>

                  {workbook.sheets.length > 1 && (
                    <select
                      value={activeSheetName}
                      onChange={(e) => onSelectSheet(e.target.value)}
                      aria-label="Select worksheet"
                      className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    >
                      {workbook.sheets.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} ({s.rows.length.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  )}

                  <span className="hidden items-center gap-1 text-[11px] font-medium text-[var(--text-subtle)] lg:inline-flex tabular-nums">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--positive)]" />
                    Offline • {filteredRowCount.toLocaleString()} rows
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            {workbook && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
                  title="Upload another Excel or CSV file"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Upload</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenMapper}
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
                  title="Configure column types and roles"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Columns</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
                  title="Print or save PDF report"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Report</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark mode"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        {workbook && (
          <nav className="flex items-center gap-1 overflow-x-auto pb-2 pt-0.5" aria-label="Dashboard sections">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {id === 'insights' && anomalyCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-[var(--warning-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--warning)] tabular-nums">
                      {anomalyCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
