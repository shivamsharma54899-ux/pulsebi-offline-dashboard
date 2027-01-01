import type {
  AnomalyPoint,
  CategoryAggregate,
  ColumnMeta,
  DataRow,
  DatasetSchema,
  KpiSummary,
  ResolvedTimeGrain,
  TimeGrain,
  TimeSeriesPoint,
} from '../types/data';
import { KpiRow } from './KpiRow';
import { TimeSeriesChart } from './charts/TimeSeriesChart';
import { CategoryBreakdownChart } from './charts/CategoryBreakdownChart';
import { CompositionChart } from './charts/CompositionChart';
import { DistributionChart } from './charts/DistributionChart';
import { ScatterChart } from './charts/ScatterChart';

interface OverviewTabProps {
  schema: DatasetSchema;
  filteredRows: DataRow[];
  kpis: KpiSummary;
  timeSeries: TimeSeriesPoint[];
  anomalies: AnomalyPoint[];
  categories: CategoryAggregate[];
  metricCol?: ColumnMeta | null;
  grain: TimeGrain;
  resolvedGrain: ResolvedTimeGrain;
  onGrainChange: (g: TimeGrain) => void;
  selectedSegmentValues: string[];
  onToggleSegmentValue: (val: string) => void;
  topN: number;
  onTopNChange: (n: number) => void;
  highlightedAnomalyKey: string | null;
  isDark: boolean;
}

export function OverviewTab({
  schema,
  filteredRows,
  kpis,
  timeSeries,
  anomalies,
  categories,
  metricCol,
  grain,
  resolvedGrain,
  onGrainChange,
  selectedSegmentValues,
  onToggleSegmentValue,
  topN,
  onTopNChange,
  highlightedAnomalyKey,
  isDark,
}: OverviewTabProps) {
  const numericColumns = schema.columns.filter((c) => c.type === 'numeric');

  return (
    <div className="space-y-4">
      <KpiRow
        kpis={kpis}
        metricCol={metricCol}
        aggregation={schema.aggregation}
        isDark={isDark}
      />

      {/* Primary Time Series (full width) */}
      <TimeSeriesChart
        series={timeSeries}
        anomalies={anomalies}
        metricCol={metricCol}
        aggregation={schema.aggregation}
        grain={grain}
        resolvedGrain={resolvedGrain}
        onGrainChange={onGrainChange}
        highlightedAnomalyKey={highlightedAnomalyKey}
        isDark={isDark}
      />

      {/* Breakdown + Composition row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBreakdownChart
          categories={categories}
          segmentColName={schema.primarySegmentCol}
          metricCol={metricCol}
          aggregation={schema.aggregation}
          selectedValues={selectedSegmentValues}
          onToggleCategory={onToggleSegmentValue}
          topN={topN}
          onTopNChange={onTopNChange}
          isDark={isDark}
        />
        <CompositionChart
          categories={categories}
          segmentColName={schema.primarySegmentCol}
          metricCol={metricCol}
          aggregation={schema.aggregation}
          isDark={isDark}
        />
      </div>

      {/* Distribution + Scatter row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionChart
          rows={filteredRows}
          metricCol={metricCol}
          isDark={isDark}
        />
        <ScatterChart
          rows={filteredRows}
          numericColumns={numericColumns}
          defaultX={schema.secondaryMetricCol}
          defaultY={schema.primaryMetricCol}
          isDark={isDark}
        />
      </div>
    </div>
  );
}
