import { useRef, useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Lightbulb,
  Lock,
  Sparkles,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';

interface UploadViewProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  error: string | null;
  loading: boolean;
}

export function UploadView({ onFileSelected, onLoadSample, error, loading }: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-4xl flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--positive)]/25 bg-[var(--positive-soft)] px-3 py-1 text-xs font-semibold text-[var(--positive)]">
          <Lock className="h-3.5 w-3.5" />
          100% Offline • Zero Backend • Zero Data Leaves Your Browser
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Executive Analytics &amp; Forecasting
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-[var(--text-muted)] sm:text-base">
          Drop any Excel workbook or CSV file to instantly generate interactive cross-filtered charts,
          deterministic analyst insights, anomaly alerts, and statistical forecasts right inside this single HTML file.
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={`card-surface group cursor-pointer border-2 border-dashed p-10 text-center transition sm:p-14 ${
          isDragging
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFileSelected(f);
            e.target.value = '';
          }}
        />
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] transition group-hover:scale-105">
          <UploadCloud className="h-7 w-7" />
        </div>
        <p className="text-base font-semibold">
          {loading ? 'Parsing file locally…' : 'Drop your spreadsheet here, or click to browse'}
        </p>
        <p className="mt-1.5 text-xs text-[var(--text-subtle)]">
          Supports <span className="font-medium text-[var(--text-muted)]">.xlsx</span>,{' '}
          <span className="font-medium text-[var(--text-muted)]">.xls</span> (including multi-sheet workbooks), and{' '}
          <span className="font-medium text-[var(--text-muted)]">.csv</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition group-hover:bg-[var(--accent-hover)]">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Choose File
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLoadSample();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] shadow-sm transition hover:bg-[var(--surface-subtle)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Load Sample Business Dataset
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[var(--negative)]/30 bg-[var(--negative-soft)] px-4 py-3 text-xs font-medium text-[var(--negative)]">
          {error}
        </div>
      )}

      {/* Feature highlights */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="card-surface p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <BarChart3 className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold">Interactive Cross-Filtering</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Zoomable time series, Pareto category bars, donut/treemap composition, histogram, and scatter correlation plot.
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--warning-soft)] text-[var(--warning)]">
            <Lightbulb className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold">Automated Analyst Insights</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Deterministic trend summaries, Z-score &amp; IQR anomaly detection, 80/20 Pareto checks, and correlation alerts.
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--positive-soft)] text-[var(--positive)]">
            <TrendingUp className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold">4-Model Forecasting Studio</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Linear OLS, Moving Average, Exponential Smoothing, and Holt-Winters with 80%/95% bands, MAE, MAPE, and R².
          </p>
        </div>
      </div>
    </main>
  );
}
