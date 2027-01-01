import { useEffect, useMemo, useState } from 'react';
import { buildSampleWorkbook } from './data/sampleDataset';
import type {
  ActiveTab,
  AggregationType,
  AnomalyMethod,
  ColumnType,
  FilterState,
  TimeGrain,
  WorkbookData,
} from './types/data';
import {
  aggregateByCategory,
  aggregateTimeSeries,
  createEmptyFilters,
  filterRows,
  resolveTimeGrain,
} from './utils/filters';
import { generateInsights } from './utils/insights';
import { buildDatasetSchema, parseUploadedFile } from './utils/parser';
import { computeCorrelationMatrix, computeKpis, detectAnomalies } from './utils/stats';
import { ColumnMapperModal } from './components/ColumnMapperModal';
import { DataTableTab } from './components/DataTableTab';
import { FilterBar } from './components/FilterBar';
import { ForecastTab } from './components/ForecastTab';
import { Header } from './components/Header';
import { InsightsTab } from './components/InsightsTab';
import { OverviewTab } from './components/OverviewTab';
import { UploadView } from './components/UploadView';

function readStoredTheme(): boolean {
  try {
    const saved = window.localStorage.getItem('pulsebi_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage errors under strict file:// policies
  }
  return false;
}

export function App() {
  const [isDark, setIsDark] = useState<boolean>(readStoredTheme);
  const [workbook, setWorkbook] = useState<WorkbookData | null>(null);
  const [activeSheetName, setActiveSheetName] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [typeOverrides, setTypeOverrides] = useState<Record<string, ColumnType>>({});
  const [mappingOverride, setMappingOverride] = useState<{
    primaryDateCol?: string | null;
    primaryMetricCol?: string | null;
    secondaryMetricCol?: string | null;
    primarySegmentCol?: string | null;
    aggregation?: AggregationType;
  }>({});

  const [mapperOpen, setMapperOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(createEmptyFilters);
  const [grain, setGrain] = useState<TimeGrain>('auto');
  const [topN, setTopN] = useState(8);
  const [anomalyMethod, setAnomalyMethod] = useState<AnomalyMethod>('zscore');
  const [highlightedAnomalyKey, setHighlightedAnomalyKey] = useState<string | null>(null);

  // Sync dark mode class + persist safely
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('pulsebi_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors under strict file:// policies
    }
  }, [isDark]);

  const activeSheet = useMemo(() => {
    if (!workbook) return null;
    return workbook.sheets.find((s) => s.name === activeSheetName) ?? workbook.sheets[0] ?? null;
  }, [workbook, activeSheetName]);

  const schema = useMemo(() => {
    if (!activeSheet) return null;
    return buildDatasetSchema(activeSheet, typeOverrides, mappingOverride);
  }, [activeSheet, typeOverrides, mappingOverride]);

  const filteredRows = useMemo(() => {
    if (!schema) return [];
    return filterRows(schema.rows, schema, filters);
  }, [schema, filters]);

  const resolvedGrain = useMemo(() => {
    if (!schema) return 'month' as const;
    return resolveTimeGrain(filteredRows, schema.primaryDateCol, grain);
  }, [filteredRows, schema, grain]);

  const timeSeries = useMemo(() => {
    if (!schema) return [];
    return aggregateTimeSeries(
      filteredRows,
      schema.primaryDateCol,
      schema.primaryMetricCol,
      schema.aggregation,
      resolvedGrain
    );
  }, [filteredRows, schema, resolvedGrain]);

  const categories = useMemo(() => {
    if (!schema) return [];
    return aggregateByCategory(
      filteredRows,
      schema.primarySegmentCol,
      schema.primaryMetricCol,
      schema.aggregation,
      topN,
      true
    );
  }, [filteredRows, schema, topN]);

  const kpis = useMemo(() => {
    if (!schema) return null;
    return computeKpis(filteredRows, schema, timeSeries);
  }, [filteredRows, schema, timeSeries]);

  const anomalies = useMemo(
    () => detectAnomalies(timeSeries, anomalyMethod),
    [timeSeries, anomalyMethod]
  );

  const correlations = useMemo(() => {
    if (!schema) return [];
    return computeCorrelationMatrix(filteredRows, schema);
  }, [filteredRows, schema]);

  const metricCol = useMemo(
    () => schema?.columns.find((c) => c.name === schema.primaryMetricCol) ?? null,
    [schema]
  );

  const segmentCol = useMemo(
    () => schema?.columns.find((c) => c.name === schema.primarySegmentCol) ?? null,
    [schema]
  );

  const insights = useMemo(() => {
    if (!schema) return [];
    return generateInsights({
      timeSeries,
      categories,
      anomalies,
      correlations,
      metricCol,
      segmentCol,
      grain: resolvedGrain,
      aggregation: schema.aggregation,
    });
  }, [schema, timeSeries, categories, anomalies, correlations, metricCol, segmentCol, resolvedGrain]);

  const applyWorkbook = (wb: WorkbookData) => {
    setWorkbook(wb);
    setActiveSheetName(wb.sheets[0]?.name ?? '');
    setTypeOverrides({});
    setMappingOverride({});
    setFilters(createEmptyFilters());
    setGrain('auto');
    setHighlightedAnomalyKey(null);
    setActiveTab('overview');
    setError(null);
  };

  const handleUploadFile = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const wb = await parseUploadedFile(file);
      applyWorkbook(wb);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file. Please upload a valid .xlsx, .xls, or .csv file.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = () => {
    const sample = buildSampleWorkbook();
    applyWorkbook(sample);
  };

  const handleSelectSheet = (name: string) => {
    setActiveSheetName(name);
    setTypeOverrides({});
    setMappingOverride({});
    setFilters(createEmptyFilters());
    setHighlightedAnomalyKey(null);
  };

  const handleToggleSegmentValue = (val: string) => {
    const seg = schema?.primarySegmentCol;
    if (!seg) return;
    setFilters((prev) => {
      const current = prev.categories[seg] ?? [];
      const exists = current.includes(val);
      const nextVals = exists ? current.filter((v) => v !== val) : [...current, val];
      return {
        ...prev,
        categories: {
          ...prev.categories,
          [seg]: nextVals,
        },
      };
    });
  };

  const handleInspectAnomaly = (anomalyKey: string) => {
    setHighlightedAnomalyKey(anomalyKey);
    setActiveTab('overview');
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <Header
        workbook={workbook}
        activeSheetName={activeSheetName}
        onSelectSheet={handleSelectSheet}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
        onOpenMapper={() => setMapperOpen(true)}
        onUploadFile={handleUploadFile}
        onResetToUpload={() => {
          setWorkbook(null);
          setActiveSheetName('');
          setError(null);
        }}
        anomalyCount={anomalies.length}
        filteredRowCount={filteredRows.length}
      />

      {!workbook || !schema || !kpis ? (
        <UploadView
          onFileSelected={handleUploadFile}
          onLoadSample={handleLoadSample}
          error={error}
          loading={loading}
        />
      ) : (
        <>
          <FilterBar
            schema={schema}
            filters={filters}
            onChange={setFilters}
            onReset={() => {
              setFilters(createEmptyFilters());
              setHighlightedAnomalyKey(null);
            }}
            filteredCount={filteredRows.length}
            totalCount={schema.rows.length}
          />

          {/* Print-only executive header */}
          <div className="print-only px-6 pt-4 pb-2 border-b">
            <h1 className="text-xl font-bold">PulseBI Analytics Report — {workbook.fileName}</h1>
            <p className="text-xs text-slate-600">
              Sheet: {activeSheetName} • Section: {activeTab.toUpperCase()} • {filteredRows.length.toLocaleString()} filtered rows • Generated {new Date().toLocaleString()}
            </p>
          </div>

          <main className="print-full-width mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
            {activeTab === 'overview' && (
              <OverviewTab
                schema={schema}
                filteredRows={filteredRows}
                kpis={kpis}
                timeSeries={timeSeries}
                anomalies={anomalies}
                categories={categories}
                metricCol={metricCol}
                grain={grain}
                resolvedGrain={resolvedGrain}
                onGrainChange={setGrain}
                selectedSegmentValues={
                  schema.primarySegmentCol ? filters.categories[schema.primarySegmentCol] ?? [] : []
                }
                onToggleSegmentValue={handleToggleSegmentValue}
                topN={topN}
                onTopNChange={setTopN}
                highlightedAnomalyKey={highlightedAnomalyKey}
                isDark={isDark}
              />
            )}

            {activeTab === 'insights' && (
              <InsightsTab
                insights={insights}
                anomalies={anomalies}
                anomalyMethod={anomalyMethod}
                onAnomalyMethodChange={setAnomalyMethod}
                categories={categories}
                correlations={correlations}
                metricCol={metricCol}
                segmentColName={schema.primarySegmentCol}
                onInspectAnomaly={handleInspectAnomaly}
              />
            )}

            {activeTab === 'forecast' && (
              <ForecastTab
                series={timeSeries}
                metricCol={metricCol}
                aggregation={schema.aggregation}
                grain={grain}
                resolvedGrain={resolvedGrain}
                onGrainChange={setGrain}
                isDark={isDark}
              />
            )}

            {activeTab === 'table' && (
              <DataTableTab
                schema={schema}
                rows={filteredRows}
                fileName={workbook.fileName}
              />
            )}
          </main>

          <footer className="no-print mx-auto max-w-[1440px] px-4 pb-8 pt-2 text-center text-[11px] text-[var(--text-subtle)] sm:px-6">
            PulseBI runs 100% offline in your browser — no telemetry, no remote requests, zero data leaves this device.
          </footer>

          <ColumnMapperModal
            open={mapperOpen}
            onClose={() => setMapperOpen(false)}
            schema={schema}
            typeOverrides={typeOverrides}
            onOverrideType={(colName, newType) =>
              setTypeOverrides((prev) => ({ ...prev, [colName]: newType }))
            }
            onUpdateMapping={(patch) =>
              setMappingOverride((prev) => ({ ...prev, ...patch }))
            }
            onResetOverrides={() => setTypeOverrides({})}
          />
        </>
      )}
    </div>
  );
}
