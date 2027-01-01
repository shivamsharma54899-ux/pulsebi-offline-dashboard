import type {
  AnomalyMethod,
  AnomalyPoint,
  CorrelationPair,
  DataRow,
  DatasetSchema,
  KpiSummary,
  NumericSummary,
  TimeSeriesPoint,
} from '../types/data';

export function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeNumericSummary(values: number[], nullCount = 0): NumericSummary {
  if (values.length === 0) {
    return {
      count: 0,
      nullCount,
      sum: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  const q1 = computePercentile(sorted, 0.25);
  const q3 = computePercentile(sorted, 0.75);

  return {
    count: values.length,
    nullCount,
    sum,
    mean,
    median: computePercentile(sorted, 0.5),
    stdDev: Math.sqrt(variance),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    q1,
    q3,
    iqr: q3 - q1,
  };
}

export function computeMovingAverage(series: TimeSeriesPoint[], window: number): TimeSeriesPoint[] {
  const w = Math.max(2, Math.min(window, series.length || 2));
  return series.map((pt, i) => {
    if (i < w - 1) {
      return { ...pt, movingAvg: null };
    }
    let sum = 0;
    for (let j = i - w + 1; j <= i; j++) {
      sum += series[j].value;
    }
    return { ...pt, movingAvg: sum / w };
  });
}

export function computeKpis(
  rows: DataRow[],
  schema: DatasetSchema,
  timeSeries: TimeSeriesPoint[]
): KpiSummary {
  const metricCol = schema.primaryMetricCol;
  const agg = schema.aggregation;

  let vals: number[] = [];
  if (agg === 'count') {
    vals = rows.map(() => 1);
  } else if (metricCol) {
    vals = rows
      .map((r) => r[metricCol])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  }

  const summary = computeNumericSummary(vals, rows.length - vals.length);

  // Period-over-Period Growth using second half vs first half of visible time series
  // (or latest period vs prior period when >= 2 periods)
  let growthPct: number | null = null;
  let growthLabel = 'Need 2+ periods';
  let previousTotal: number | null = null;
  let currentPeriodTotal: number | null = null;

  if (timeSeries.length >= 4) {
    const mid = Math.floor(timeSeries.length / 2);
    const prevSlice = timeSeries.slice(0, mid);
    const currSlice = timeSeries.slice(timeSeries.length - mid);
    const prevSum = prevSlice.reduce((a, p) => a + p.value, 0);
    const currSum = currSlice.reduce((a, p) => a + p.value, 0);
    const prevVal = agg === 'avg' ? prevSum / prevSlice.length : prevSum;
    const currVal = agg === 'avg' ? currSum / currSlice.length : currSum;
    previousTotal = prevVal;
    currentPeriodTotal = currVal;
    if (Math.abs(prevVal) > 1e-9) {
      growthPct = ((currVal - prevVal) / Math.abs(prevVal)) * 100;
      growthLabel = `Recent ${mid} vs prior ${mid} periods`;
    } else {
      growthLabel = 'Prior period is zero';
    }
  } else if (timeSeries.length >= 2) {
    const prevVal = timeSeries[timeSeries.length - 2].value;
    const currVal = timeSeries[timeSeries.length - 1].value;
    previousTotal = prevVal;
    currentPeriodTotal = currVal;
    if (Math.abs(prevVal) > 1e-9) {
      growthPct = ((currVal - prevVal) / Math.abs(prevVal)) * 100;
      growthLabel = `${timeSeries[timeSeries.length - 1].label} vs ${timeSeries[timeSeries.length - 2].label}`;
    } else {
      growthLabel = 'Prior period is zero';
    }
  }

  return {
    total: agg === 'avg' ? summary.mean : summary.sum,
    average: agg === 'count' ? (timeSeries.length > 0 ? rows.length / timeSeries.length : rows.length) : summary.mean,
    min: summary.min,
    max: summary.max,
    count: rows.length,
    validCount: vals.length,
    growthPct,
    growthLabel,
    previousTotal,
    currentPeriodTotal,
    sparklineValues: timeSeries.map((p) => p.value),
    sparklineLabels: timeSeries.map((p) => p.label),
  };
}

export function computeHistogram(
  values: number[],
  requestedBins?: number
): Array<{ label: string; start: number; end: number; count: number }> {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  if (min === max) {
    return [{ label: `${min.toFixed(1)}`, start: min, end: max, count: values.length }];
  }

  const sturges = Math.ceil(Math.log2(values.length) + 1);
  const bins = requestedBins ?? Math.max(6, Math.min(24, sturges));
  const width = (max - min) / bins;

  const counts = new Array<number>(bins).fill(0);
  for (const v of values) {
    let idx = Math.floor((v - min) / width);
    if (idx >= bins) idx = bins - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }

  return counts.map((count, i) => {
    const start = min + i * width;
    const end = start + width;
    const fmt = (n: number) =>
      Math.abs(n) >= 1_000_000
        ? `${(n / 1_000_000).toFixed(1)}M`
        : Math.abs(n) >= 1_000
          ? `${(n / 1_000).toFixed(1)}K`
          : n.toFixed(0);
    return {
      label: `${fmt(start)}–${fmt(end)}`,
      start,
      end,
      count,
    };
  });
}

export function computePearsonR(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom < 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / denom));
}

export function computePairedValues(
  rows: DataRow[],
  colA: string,
  colB: string
): { xs: number[]; ys: number[]; r: number; slope: number; intercept: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const row of rows) {
    const a = row[colA];
    const b = row[colB];
    if (typeof a === 'number' && Number.isFinite(a) && typeof b === 'number' && Number.isFinite(b)) {
      xs.push(a);
      ys.push(b);
    }
  }
  const r = computePearsonR(xs, ys);
  const n = xs.length;
  let slope = 0;
  let intercept = 0;
  if (n >= 2) {
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += (xs[i] - meanX) * (xs[i] - meanX);
    }
    if (den > 1e-12) {
      slope = num / den;
      intercept = meanY - slope * meanX;
    }
  }
  return { xs, ys, r, slope, intercept };
}

export function computeCorrelationMatrix(
  rows: DataRow[],
  schema: DatasetSchema
): CorrelationPair[] {
  const numCols = schema.columns.filter((c) => c.type === 'numeric').map((c) => c.name);
  const pairs: CorrelationPair[] = [];
  for (let i = 0; i < numCols.length; i++) {
    for (let j = i + 1; j < numCols.length; j++) {
      const colA = numCols[i];
      const colB = numCols[j];
      const { xs, r } = computePairedValues(rows, colA, colB);
      if (xs.length < 5) continue;
      const absR = Math.abs(r);
      const strength = absR >= 0.7 ? 'strong' : absR >= 0.4 ? 'moderate' : 'weak';
      const direction = r > 0.15 ? 'positive' : r < -0.15 ? 'negative' : 'neutral';
      pairs.push({ colA, colB, r, n: xs.length, strength, direction });
    }
  }
  return pairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
}

export function detectAnomalies(
  series: TimeSeriesPoint[],
  method: AnomalyMethod = 'zscore'
): AnomalyPoint[] {
  if (series.length < 6) return [];
  const values = series.map((p) => p.value);
  const summary = computeNumericSummary(values);

  const anomalies: AnomalyPoint[] = [];

  if (method === 'zscore') {
    if (summary.stdDev < 1e-12) return [];
    const threshold = 2.5;
    for (const pt of series) {
      const z = (pt.value - summary.mean) / summary.stdDev;
      if (Math.abs(z) >= threshold) {
        anomalies.push({
          key: pt.key,
          label: pt.label,
          timestamp: pt.timestamp,
          value: pt.value,
          expected: summary.mean,
          score: z,
          direction: z > 0 ? 'high' : 'low',
          method: 'zscore',
          reason: `Z-score ${z >= 0 ? '+' : ''}${z.toFixed(2)}σ vs mean`,
        });
      }
    }
  } else {
    const iqr = summary.iqr;
    if (iqr < 1e-12) return [];
    const lowerFence = summary.q1 - 1.5 * iqr;
    const upperFence = summary.q3 + 1.5 * iqr;
    for (const pt of series) {
      if (pt.value > upperFence || pt.value < lowerFence) {
        const isHigh = pt.value > upperFence;
        const dist = isHigh ? (pt.value - summary.q3) / iqr : (summary.q1 - pt.value) / iqr;
        anomalies.push({
          key: pt.key,
          label: pt.label,
          timestamp: pt.timestamp,
          value: pt.value,
          expected: summary.median,
          score: isHigh ? dist : -dist,
          direction: isHigh ? 'high' : 'low',
          method: 'iqr',
          reason: `${dist.toFixed(2)}× IQR ${isHigh ? 'above Q3' : 'below Q1'}`,
        });
      }
    }
  }

  return anomalies.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}
