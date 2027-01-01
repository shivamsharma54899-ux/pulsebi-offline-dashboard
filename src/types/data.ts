export type ColumnType = 'date' | 'numeric' | 'categorical' | 'text';

export type AggregationType = 'sum' | 'avg' | 'count';

export type TimeGrain = 'auto' | 'day' | 'week' | 'month' | 'quarter';

export type ResolvedTimeGrain = 'day' | 'week' | 'month' | 'quarter';

export type ActiveTab = 'overview' | 'insights' | 'forecast' | 'table';

export type AnomalyMethod = 'zscore' | 'iqr';

export type ForecastModelId = 'linear' | 'moving_average' | 'ses' | 'holt_winters';

export type DataValue = string | number | Date | null;

export type DataRow = Record<string, DataValue>;

export interface RawSheetData {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface WorkbookData {
  fileName: string;
  sheets: RawSheetData[];
  loadedAt: string;
  isSample?: boolean;
}

export interface ColumnMeta {
  name: string;
  detectedType: ColumnType;
  type: ColumnType;
  nullCount: number;
  uniqueCount: number;
  totalCount: number;
  sampleValues: string[];
  isCurrency?: boolean;
  currencySymbol?: string;
  isPercent?: boolean;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  minDate?: number;
  maxDate?: number;
}

export interface DatasetSchema {
  columns: ColumnMeta[];
  rows: DataRow[];
  primaryDateCol: string | null;
  primaryMetricCol: string | null;
  secondaryMetricCol: string | null;
  primarySegmentCol: string | null;
  aggregation: AggregationType;
}

export interface FilterState {
  dateStart: string; // YYYY-MM-DD or ''
  dateEnd: string;   // YYYY-MM-DD or ''
  categories: Record<string, string[]>; // col -> selected string values
  search: string;
}

export interface TimeSeriesPoint {
  key: string;       // sortable bucket key e.g. 2025-01, 2025-Q1, 2025-01-15
  label: string;     // human label
  timestamp: number; // ms epoch of bucket start
  value: number;
  count: number;
  movingAvg?: number | null;
}

export interface AnomalyPoint {
  key: string;
  label: string;
  timestamp: number;
  value: number;
  expected: number;
  score: number; // z-score or IQR distance ratio
  direction: 'high' | 'low';
  method: AnomalyMethod;
  reason: string;
}

export interface CategoryAggregate {
  name: string;
  value: number;
  count: number;
  share: number; // 0-1
  cumulativeShare: number; // 0-1
  isOther?: boolean;
}

export interface KpiSummary {
  total: number;
  average: number;
  min: number;
  max: number;
  count: number;
  validCount: number;
  growthPct: number | null;
  growthLabel: string;
  previousTotal: number | null;
  currentPeriodTotal: number | null;
  sparklineValues: number[];
  sparklineLabels: string[];
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  n: number;
  strength: 'strong' | 'moderate' | 'weak';
  direction: 'positive' | 'negative' | 'neutral';
}

export type InsightCategory = 'trend' | 'anomaly' | 'pareto' | 'correlation' | 'volatility';
export type InsightSeverity = 'info' | 'positive' | 'warning' | 'critical';

export interface InsightItem {
  id: string;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  summary: string;
  detail?: string;
  metric?: string;
  anomalyKey?: string;
  badge: string;
}

export interface ForecastPoint {
  key: string;
  label: string;
  timestamp: number;
  actual: number | null;
  fitted: number | null;
  forecast: number | null;
  lower: number | null;
  upper: number | null;
  isForecast: boolean;
}

export interface ForecastModelResult {
  id: ForecastModelId;
  name: string;
  shortName: string;
  available: boolean;
  unavailableReason?: string;
  description: string;
  paramsLabel: string;
  points: ForecastPoint[];
  mae: number;
  mape: number | null;
  r2: number;
  residualStd: number;
  seasonLength?: number;
}

export interface NumericSummary {
  count: number;
  nullCount: number;
  sum: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
}
