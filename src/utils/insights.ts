import type {
  AnomalyPoint,
  CategoryAggregate,
  ColumnMeta,
  CorrelationPair,
  InsightItem,
  ResolvedTimeGrain,
  TimeSeriesPoint,
} from '../types/data';
import { formatMetricValue } from './parser';
import { computeNumericSummary } from './stats';

export function generateInsights(params: {
  timeSeries: TimeSeriesPoint[];
  categories: CategoryAggregate[];
  anomalies: AnomalyPoint[];
  correlations: CorrelationPair[];
  metricCol?: ColumnMeta | null;
  segmentCol?: ColumnMeta | null;
  grain: ResolvedTimeGrain;
  aggregation: string;
}): InsightItem[] {
  const { timeSeries, categories, anomalies, correlations, metricCol, segmentCol, grain, aggregation } = params;
  const metricName = aggregation === 'count' ? 'Record Count' : metricCol?.name ?? 'Metric';
  const insights: InsightItem[] = [];

  // 1. Trend Summary (OLS slope + first-to-last shift + CAGR when multi-period)
  if (timeSeries.length >= 3) {
    const n = timeSeries.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumX2 = 0;
    for (let i = 0; i < n; i++) {
      const y = timeSeries[i].value;
      sumX += i;
      sumY += y;
      sumXY += i * y;
      sumX2 += i * i;
    }
    const denom = n * sumX2 - sumX * sumX;
    const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;
    const startFit = intercept;
    const endFit = intercept + slope * (n - 1);
    const shiftPct = Math.abs(startFit) > 1e-9 ? ((endFit - startFit) / Math.abs(startFit)) * 100 : 0;

    // Average of first 3 vs last 3 for robustness against noisy endpoints
    const k = Math.min(3, Math.floor(n / 2));
    const headAvg = timeSeries.slice(0, k).reduce((a, p) => a + p.value, 0) / k;
    const tailAvg = timeSeries.slice(n - k).reduce((a, p) => a + p.value, 0) / k;
    const robustPct = Math.abs(headAvg) > 1e-9 ? ((tailAvg - headAvg) / Math.abs(headAvg)) * 100 : 0;

    const direction = shiftPct > 4 ? 'upward' : shiftPct < -4 ? 'downward' : 'relatively flat';
    const severity =
      direction === 'upward' ? 'positive' : direction === 'downward' ? 'warning' : 'info';

    const spanYears =
      (timeSeries[n - 1].timestamp - timeSeries[0].timestamp) / (365.25 * 86400000);
    let cagrNote = '';
    if (spanYears >= 0.75 && headAvg > 0 && tailAvg > 0) {
      const cagr = (Math.pow(tailAvg / headAvg, 1 / spanYears) - 1) * 100;
      if (Number.isFinite(cagr) && Math.abs(cagr) < 500) {
        cagrNote = ` (annualized pace ≈ ${cagr >= 0 ? '+' : ''}${cagr.toFixed(1)}% CAGR)`;
      }
    }

    insights.push({
      id: 'trend-summary',
      category: 'trend',
      severity,
      badge: direction === 'upward' ? 'Growth Trend' : direction === 'downward' ? 'Declining Trend' : 'Stable Trend',
      title: `${metricName} shows ${direction === 'upward' ? 'an upward' : direction === 'downward' ? 'a downward' : 'a relatively flat'} trajectory`,
      metric: `${shiftPct >= 0 ? '+' : ''}${shiftPct.toFixed(1)}%`,
      summary: `Linear trend shifted ${shiftPct >= 0 ? '+' : ''}${shiftPct.toFixed(1)}% across ${n} ${grain} periods (${formatMetricValue(slope, metricCol, true)} per ${grain}). Comparing the opening and closing ${k}-period averages gives ${robustPct >= 0 ? '+' : ''}${robustPct.toFixed(1)}%${cagrNote}.`,
      detail: `Range spanned ${timeSeries[0].label} to ${timeSeries[n - 1].label}.`,
    });
  }

  // 2. Anomaly Alerts
  if (anomalies.length > 0) {
    const top = anomalies[0];
    const highCount = anomalies.filter((a) => a.direction === 'high').length;
    const lowCount = anomalies.length - highCount;

    insights.push({
      id: 'anomaly-overview',
      category: 'anomaly',
      severity: anomalies.some((a) => Math.abs(a.score) >= 3) ? 'critical' : 'warning',
      badge: `${anomalies.length} Outlier${anomalies.length === 1 ? '' : 's'}`,
      title: `Detected ${anomalies.length} statistically unusual period${anomalies.length === 1 ? '' : 's'}`,
      metric: `${highCount}↑ / ${lowCount}↓`,
      summary: `Most extreme event occurred on ${top.label} at ${formatMetricValue(top.value, metricCol, true)} (${top.reason}, vs baseline ${formatMetricValue(top.expected, metricCol, true)}).`,
      detail: 'Click any anomaly in the list below to inspect it directly on the time-series chart.',
      anomalyKey: top.key,
    });
  } else if (timeSeries.length >= 6) {
    insights.push({
      id: 'anomaly-none',
      category: 'anomaly',
      severity: 'positive',
      badge: 'Clean Signal',
      title: `No statistical anomalies flagged in ${metricName}`,
      metric: '0 outliers',
      summary: `All ${timeSeries.length} ${grain} periods fall within normal statistical bounds for the selected detection method.`,
    });
  }

  // 3. Pareto / Top Contributors Check
  if (categories.length >= 2) {
    const nonOther = categories.filter((c) => !c.isOther);
    const topDrivers: CategoryAggregate[] = [];
    for (const c of nonOther) {
      topDrivers.push(c);
      if (c.cumulativeShare >= 0.8) break;
    }
    const sharePct = (topDrivers[topDrivers.length - 1]?.cumulativeShare ?? 0) * 100;
    const segLabel = segmentCol?.name ?? 'Category';
    const topNames = topDrivers.slice(0, 3).map((d) => `${d.name} (${(d.share * 100).toFixed(1)}%)`).join(', ');
    const concentrated = topDrivers.length <= Math.max(2, Math.ceil(nonOther.length * 0.4));

    insights.push({
      id: 'pareto-check',
      category: 'pareto',
      severity: concentrated ? 'info' : 'positive',
      badge: 'Pareto 80/20',
      title: `${topDrivers.length} of ${nonOther.length} ${segLabel} values drive ${sharePct.toFixed(0)}% of ${metricName}`,
      metric: `${((topDrivers[0]?.share ?? 0) * 100).toFixed(1)}% top`,
      summary: `Leading contributors: ${topNames}${topDrivers.length > 3 ? `, plus ${topDrivers.length - 3} more` : ''}.`,
      detail: concentrated
        ? `High concentration means performance heavily depends on a small group of ${segLabel} entries.`
        : `Contribution is relatively balanced across ${segLabel} segments.`,
    });
  }

  // 4. Volatility & Peak/Trough
  if (timeSeries.length >= 4) {
    const vals = timeSeries.map((p) => p.value);
    const s = computeNumericSummary(vals);
    const cv = Math.abs(s.mean) > 1e-9 ? (s.stdDev / Math.abs(s.mean)) * 100 : 0;
    const peak = timeSeries.reduce((best, p) => (p.value > best.value ? p : best), timeSeries[0]);
    const trough = timeSeries.reduce((best, p) => (p.value < best.value ? p : best), timeSeries[0]);

    insights.push({
      id: 'volatility-summary',
      category: 'volatility',
      severity: cv > 45 ? 'warning' : 'info',
      badge: cv > 45 ? 'High Volatility' : cv > 20 ? 'Moderate Swing' : 'Low Volatility',
      title: `Peak ${peak.label} vs trough ${trough.label}`,
      metric: `${cv.toFixed(1)}% CV`,
      summary: `Period-to-period volatility (coefficient of variation) is ${cv.toFixed(1)}%. Peak reached ${formatMetricValue(peak.value, metricCol, true)} while the lowest period was ${formatMetricValue(trough.value, metricCol, true)}.`,
      detail: `Median ${grain} value is ${formatMetricValue(s.median, metricCol, true)} (IQR: ${formatMetricValue(s.iqr, metricCol, true)}).`,
    });
  }

  // 5. Correlation Alerts
  const strongPairs = correlations.filter((c) => Math.abs(c.r) >= 0.7).slice(0, 3);
  if (strongPairs.length > 0) {
    for (const pair of strongPairs) {
      const isPos = pair.r > 0;
      insights.push({
        id: `corr-${pair.colA}-${pair.colB}`,
        category: 'correlation',
        severity: isPos ? 'positive' : 'warning',
        badge: isPos ? 'Strong + Corr' : 'Strong − Corr',
        title: `${pair.colA} & ${pair.colB} move strongly ${isPos ? 'together' : 'in opposite directions'}`,
        metric: `r = ${pair.r >= 0 ? '+' : ''}${pair.r.toFixed(2)}`,
        summary: `Across ${pair.n.toLocaleString()} paired rows, Pearson correlation is ${pair.r.toFixed(3)} (R² ≈ ${(pair.r * pair.r * 100).toFixed(0)}% shared variance).`,
        detail: isPos
          ? 'Increases in one metric tend to track increases in the other.'
          : 'Increases in one metric tend to accompany declines in the other.',
      });
    }
  } else if (correlations.length > 0) {
    const best = correlations[0];
    insights.push({
      id: 'corr-moderate',
      category: 'correlation',
      severity: 'info',
      badge: 'Correlation Check',
      title: `Strongest numeric pair is ${best.colA} & ${best.colB}`,
      metric: `r = ${best.r >= 0 ? '+' : ''}${best.r.toFixed(2)}`,
      summary: `No strong linear correlations (|r| ≥ 0.70) were detected. Highest observed correlation is ${best.strength} (${best.r.toFixed(3)} across ${best.n.toLocaleString()} rows).`,
    });
  }

  return insights;
}
