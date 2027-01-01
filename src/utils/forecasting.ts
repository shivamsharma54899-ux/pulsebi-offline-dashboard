import type {
  ForecastModelId,
  ForecastModelResult,
  ForecastPoint,
  ResolvedTimeGrain,
  TimeSeriesPoint,
} from '../types/data';
import { advanceBucketDate } from './filters';

export const Z_BY_CONFIDENCE = {
  80: 1.2816,
  95: 1.96,
} as const;

function computeMetrics(actuals: number[], fitted: Array<number | null>): {
  mae: number;
  mape: number | null;
  r2: number;
  residualStd: number;
} {
  const pairs: Array<{ a: number; f: number }> = [];
  for (let i = 0; i < actuals.length; i++) {
    const f = fitted[i];
    if (f !== null && Number.isFinite(f) && Number.isFinite(actuals[i])) {
      pairs.push({ a: actuals[i], f });
    }
  }
  if (pairs.length === 0) {
    return { mae: 0, mape: null, r2: 0, residualStd: 0 };
  }

  let absErrSum = 0;
  let apeSum = 0;
  let apeCount = 0;
  let ssRes = 0;
  const meanA = pairs.reduce((s, p) => s + p.a, 0) / pairs.length;
  let ssTot = 0;

  for (const p of pairs) {
    const err = p.a - p.f;
    absErrSum += Math.abs(err);
    ssRes += err * err;
    ssTot += (p.a - meanA) * (p.a - meanA);
    if (Math.abs(p.a) > 1e-6) {
      apeSum += Math.abs(err / p.a) * 100;
      apeCount++;
    }
  }

  const dof = Math.max(1, pairs.length - 2);
  return {
    mae: absErrSum / pairs.length,
    mape: apeCount > 0 ? apeSum / apeCount : null,
    r2: ssTot > 1e-12 ? Math.max(-1, Math.min(1, 1 - ssRes / ssTot)) : 0,
    residualStd: Math.sqrt(ssRes / dof),
  };
}

function detectSeasonLength(grain: ResolvedTimeGrain, n: number): number {
  if (grain === 'month') return 12;
  if (grain === 'quarter') return 4;
  if (grain === 'day') return 7;
  if (grain === 'week') return n >= 104 ? 52 : 4;
  return 12;
}

function buildForecastPoints(
  series: TimeSeriesPoint[],
  fitted: Array<number | null>,
  futureValues: number[],
  residualStd: number,
  grain: ResolvedTimeGrain,
  confidenceZ: number
): ForecastPoint[] {
  const n = series.length;
  const points: ForecastPoint[] = series.map((pt, i) => ({
    key: pt.key,
    label: pt.label,
    timestamp: pt.timestamp,
    actual: pt.value,
    fitted: fitted[i] ?? null,
    forecast: null,
    lower: null,
    upper: null,
    isForecast: false,
  }));

  if (n === 0) return points;
  const lastTs = series[n - 1].timestamp;

  for (let h = 1; h <= futureValues.length; h++) {
    const b = advanceBucketDate(lastTs, grain, h);
    const pred = futureValues[h - 1];
    // Prediction interval widens modestly with forecast horizon
    const margin = confidenceZ * residualStd * Math.sqrt(1 + (h / Math.max(6, n)) * 1.15);
    points.push({
      key: b.key,
      label: b.label,
      timestamp: b.timestamp,
      actual: null,
      fitted: null,
      forecast: pred,
      lower: pred - margin,
      upper: pred + margin,
      isForecast: true,
    });
  }

  return points;
}

function runLinearRegression(
  series: TimeSeriesPoint[],
  horizon: number,
  grain: ResolvedTimeGrain,
  confidenceZ: number
): ForecastModelResult {
  const actuals = series.map((s) => s.value);
  const n = actuals.length;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += actuals[i];
    sumXY += i * actuals[i];
    sumX2 += i * i;
  }
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / Math.max(1, n);

  const fitted = actuals.map((_, i) => intercept + slope * i);
  const future = Array.from({ length: horizon }, (_, h) => intercept + slope * (n + h));
  const metrics = computeMetrics(actuals, fitted);

  return {
    id: 'linear',
    name: 'Linear Trend Regression',
    shortName: 'Linear OLS',
    available: n >= 3,
    unavailableReason: n < 3 ? 'Requires at least 3 periods.' : undefined,
    description: 'Ordinary least-squares straight-line fit capturing overall upward or downward trajectory.',
    paramsLabel: `slope = ${slope.toFixed(1)}/period`,
    points: buildForecastPoints(series, fitted, future, metrics.residualStd, grain, confidenceZ),
    ...metrics,
  };
}

function runMovingAverage(
  series: TimeSeriesPoint[],
  horizon: number,
  grain: ResolvedTimeGrain,
  confidenceZ: number,
  maWindow: number
): ForecastModelResult {
  const actuals = series.map((s) => s.value);
  const n = actuals.length;
  const w = Math.max(2, Math.min(maWindow, Math.max(2, n - 1)));

  if (n < 3) {
    return {
      id: 'moving_average',
      name: 'Moving Average',
      shortName: `MA(${w})`,
      available: false,
      unavailableReason: 'Requires at least 3 periods.',
      description: 'Projects the rolling mean of the most recent periods.',
      paramsLabel: `window = ${w}`,
      points: [],
      mae: 0,
      mape: null,
      r2: 0,
      residualStd: 0,
    };
  }

  // One-step-ahead fitted value for index i is mean of [i - w, i - 1]
  const fitted: Array<number | null> = actuals.map((_, i) => {
    if (i < w) return null;
    let sum = 0;
    for (let j = i - w; j < i; j++) sum += actuals[j];
    return sum / w;
  });

  // Iterative forecast using rolling window
  const tail = actuals.slice(n - w);
  const future: number[] = [];
  for (let h = 0; h < horizon; h++) {
    const avg = tail.reduce((a, b) => a + b, 0) / tail.length;
    future.push(avg);
    tail.shift();
    tail.push(avg);
  }

  const metrics = computeMetrics(actuals, fitted);
  return {
    id: 'moving_average',
    name: `Moving Average (${w}-period)`,
    shortName: `MA(${w})`,
    available: true,
    description: 'Smooths short-term noise and projects the rolling average forward.',
    paramsLabel: `window = ${w}`,
    points: buildForecastPoints(series, fitted, future, metrics.residualStd, grain, confidenceZ),
    ...metrics,
  };
}

function runSES(
  series: TimeSeriesPoint[],
  horizon: number,
  grain: ResolvedTimeGrain,
  confidenceZ: number
): ForecastModelResult {
  const actuals = series.map((s) => s.value);
  const n = actuals.length;
  if (n < 4) {
    return {
      id: 'ses',
      name: 'Simple Exponential Smoothing',
      shortName: 'SES',
      available: false,
      unavailableReason: 'Requires at least 4 periods.',
      description: 'Weights recent observations exponentially more than older ones.',
      paramsLabel: 'α = auto',
      points: [],
      mae: 0,
      mape: null,
      r2: 0,
      residualStd: 0,
    };
  }

  // Grid-search optimal alpha minimizing SSE
  let bestAlpha = 0.35;
  let bestSse = Infinity;
  let bestFitted: number[] = [];
  let bestLevel = actuals[0];

  for (let step = 1; step <= 19; step++) {
    const alpha = step * 0.05;
    let level = actuals[0];
    const fitted: number[] = [level];
    let sse = 0;
    for (let i = 1; i < n; i++) {
      fitted.push(level);
      const err = actuals[i] - level;
      sse += err * err;
      level = alpha * actuals[i] + (1 - alpha) * level;
    }
    if (sse < bestSse) {
      bestSse = sse;
      bestAlpha = alpha;
      bestFitted = fitted;
      bestLevel = level;
    }
  }

  const future = Array.from({ length: horizon }, () => bestLevel);
  const metrics = computeMetrics(actuals, bestFitted);

  return {
    id: 'ses',
    name: 'Simple Exponential Smoothing',
    shortName: 'SES',
    available: true,
    description: 'Adaptive exponential weighting with auto-tuned smoothing factor α (best for level series without strong trend).',
    paramsLabel: `α = ${bestAlpha.toFixed(2)}`,
    points: buildForecastPoints(series, bestFitted, future, metrics.residualStd, grain, confidenceZ),
    ...metrics,
  };
}

function runHoltWintersAdditive(
  series: TimeSeriesPoint[],
  horizon: number,
  grain: ResolvedTimeGrain,
  confidenceZ: number
): ForecastModelResult {
  const actuals = series.map((s) => s.value);
  const n = actuals.length;
  const m = detectSeasonLength(grain, n);

  if (n < m * 2) {
    return {
      id: 'holt_winters',
      name: 'Holt-Winters Seasonal',
      shortName: 'Holt-Winters',
      available: false,
      unavailableReason: `Needs at least ${m * 2} ${grain} periods (2 full cycles of m=${m}); currently ${n}.`,
      description: 'Additive triple exponential smoothing capturing level, trend, and repeating seasonal cycles.',
      paramsLabel: `m = ${m}`,
      seasonLength: m,
      points: [],
      mae: 0,
      mape: null,
      r2: 0,
      residualStd: 0,
    };
  }

  // Initial level, trend, and seasonal indices from first 2 seasons
  const initLevel = actuals.slice(0, m).reduce((a, b) => a + b, 0) / m;
  const initTrend =
    actuals
      .slice(0, m)
      .reduce((sum, v, i) => sum + (actuals[i + m] - v) / m, 0) / m;
  const initSeasonals = actuals.slice(0, m).map((v) => v - initLevel);

  const alphas = [0.2, 0.35, 0.5, 0.65];
  const betas = [0.05, 0.15, 0.3];
  const gammas = [0.1, 0.25, 0.45];

  let bestParams = { alpha: 0.35, beta: 0.1, gamma: 0.25 };
  let bestSse = Infinity;
  let bestFitted: Array<number | null> = [];
  let bestState = { level: initLevel, trend: initTrend, seasonals: [...initSeasonals] };

  for (const alpha of alphas) {
    for (const beta of betas) {
      for (const gamma of gammas) {
        let level = initLevel;
        let trend = initTrend;
        const seasonals = [...initSeasonals];
        const fitted: Array<number | null> = [];
        let sse = 0;

        for (let i = 0; i < n; i++) {
          const sIdx = i % m;
          const prevSeasonal = seasonals[sIdx];
          const f = level + trend + prevSeasonal;
          fitted.push(f);
          const err = actuals[i] - f;
          sse += err * err;

          const newLevel = alpha * (actuals[i] - prevSeasonal) + (1 - alpha) * (level + trend);
          const newTrend = beta * (newLevel - level) + (1 - beta) * trend;
          seasonals[sIdx] = gamma * (actuals[i] - newLevel) + (1 - gamma) * prevSeasonal;
          level = newLevel;
          trend = newTrend;
        }

        if (sse < bestSse) {
          bestSse = sse;
          bestParams = { alpha, beta, gamma };
          bestFitted = fitted;
          bestState = { level, trend, seasonals: [...seasonals] };
        }
      }
    }
  }

  const future: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    const sIdx = (n + h - 1) % m;
    future.push(bestState.level + h * bestState.trend + bestState.seasonals[sIdx]);
  }

  const metrics = computeMetrics(actuals, bestFitted);
  return {
    id: 'holt_winters',
    name: `Holt-Winters Seasonal (m=${m})`,
    shortName: `HW(${m})`,
    available: true,
    seasonLength: m,
    description: 'Additive triple exponential smoothing capturing level, linear trend, and recurring seasonal cycles.',
    paramsLabel: `α=${bestParams.alpha.toFixed(2)}, β=${bestParams.beta.toFixed(2)}, γ=${bestParams.gamma.toFixed(2)}, m=${m}`,
    points: buildForecastPoints(series, bestFitted, future, metrics.residualStd, grain, confidenceZ),
    ...metrics,
  };
}

export function runAllForecastModels(params: {
  series: TimeSeriesPoint[];
  horizon: number;
  grain: ResolvedTimeGrain;
  confidenceLevel: 80 | 95;
  maWindow: number;
}): Record<ForecastModelId, ForecastModelResult> {
  const { series, horizon, grain, confidenceLevel, maWindow } = params;
  const z = Z_BY_CONFIDENCE[confidenceLevel];
  return {
    linear: runLinearRegression(series, horizon, grain, z),
    moving_average: runMovingAverage(series, horizon, grain, z, maWindow),
    ses: runSES(series, horizon, grain, z),
    holt_winters: runHoltWintersAdditive(series, horizon, grain, z),
  };
}
