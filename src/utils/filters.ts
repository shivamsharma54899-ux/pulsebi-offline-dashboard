import type {
  AggregationType,
  CategoryAggregate,
  DataRow,
  DatasetSchema,
  FilterState,
  ResolvedTimeGrain,
  TimeGrain,
  TimeSeriesPoint,
} from '../types/data';
import { formatDateShort } from './parser';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function createEmptyFilters(): FilterState {
  return {
    dateStart: '',
    dateEnd: '',
    categories: {},
    search: '',
  };
}

export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.dateStart || filters.dateEnd) count++;
  if (filters.search.trim()) count++;
  for (const vals of Object.values(filters.categories)) {
    if (vals.length > 0) count++;
  }
  return count;
}

export function filterRows(
  rows: DataRow[],
  schema: DatasetSchema,
  filters: FilterState
): DataRow[] {
  const dateCol = schema.primaryDateCol;
  const startMs = filters.dateStart ? new Date(`${filters.dateStart}T00:00:00`).getTime() : null;
  const endMs = filters.dateEnd ? new Date(`${filters.dateEnd}T23:59:59.999`).getTime() : null;

  const activeCatEntries = Object.entries(filters.categories).filter(([, vals]) => vals.length > 0);
  const catSets = activeCatEntries.map(([col, vals]) => [col, new Set(vals)] as const);

  const searchLower = filters.search.trim().toLowerCase();

  return rows.filter((row) => {
    if (dateCol && (startMs !== null || endMs !== null)) {
      const dv = row[dateCol];
      if (!(dv instanceof Date)) return false;
      const ms = dv.getTime();
      if (startMs !== null && ms < startMs) return false;
      if (endMs !== null && ms > endMs) return false;
    }

    for (const [col, set] of catSets) {
      const raw = row[col];
      const str = raw === null || raw === undefined || raw === '' ? '(Blank)' : String(raw);
      if (!set.has(str)) return false;
    }

    if (searchLower) {
      let matched = false;
      for (const col of schema.columns) {
        const v = row[col.name];
        if (v === null || v === undefined) continue;
        const text = v instanceof Date ? formatDateShort(v) : String(v);
        if (text.toLowerCase().includes(searchLower)) {
          matched = true;
          break;
        }
      }
      if (!matched) return false;
    }

    return true;
  });
}

export function resolveTimeGrain(
  rows: DataRow[],
  dateCol: string | null,
  grain: TimeGrain
): ResolvedTimeGrain {
  if (grain !== 'auto') return grain;
  if (!dateCol) return 'month';

  let minMs = Infinity;
  let maxMs = -Infinity;
  const distinctDays = new Set<string>();

  for (const row of rows) {
    const v = row[dateCol];
    if (v instanceof Date) {
      const ms = v.getTime();
      if (ms < minMs) minMs = ms;
      if (ms > maxMs) maxMs = ms;
      distinctDays.add(formatDateShort(v));
    }
  }

  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) return 'month';
  const spanDays = (maxMs - minMs) / 86400000;
  if (spanDays <= 45 || distinctDays.size <= 35) return 'day';
  if (spanDays <= 240) return 'week';
  if (spanDays <= 1100) return 'month';
  return 'quarter';
}

function getBucketInfo(date: Date, grain: ResolvedTimeGrain): { key: string; label: string; timestamp: number } {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();

  if (grain === 'day') {
    const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return {
      key,
      label: `${MONTH_NAMES[m]} ${d}, ${y}`,
      timestamp: new Date(y, m, d).getTime(),
    };
  }

  if (grain === 'week') {
    // Monday-anchored week start
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(y, m, d + diff);
    const key = formatDateShort(monday);
    return {
      key,
      label: `Wk ${MONTH_NAMES[monday.getMonth()]} ${monday.getDate()}, ${monday.getFullYear()}`,
      timestamp: monday.getTime(),
    };
  }

  if (grain === 'quarter') {
    const q = Math.floor(m / 3) + 1;
    return {
      key: `${y}-Q${q}`,
      label: `Q${q} ${y}`,
      timestamp: new Date(y, (q - 1) * 3, 1).getTime(),
    };
  }

  // Month
  return {
    key: `${y}-${String(m + 1).padStart(2, '0')}`,
    label: `${MONTH_NAMES[m]} ${y}`,
    timestamp: new Date(y, m, 1).getTime(),
  };
}

export function aggregateTimeSeries(
  rows: DataRow[],
  dateCol: string | null,
  metricCol: string | null,
  aggregation: AggregationType,
  grain: ResolvedTimeGrain
): TimeSeriesPoint[] {
  if (!dateCol) return [];
  const buckets = new Map<string, { label: string; timestamp: number; sum: number; count: number }>();

  for (const row of rows) {
    const dv = row[dateCol];
    if (!(dv instanceof Date)) continue;
    const bucket = getBucketInfo(dv, grain);
    const entry = buckets.get(bucket.key) ?? {
      label: bucket.label,
      timestamp: bucket.timestamp,
      sum: 0,
      count: 0,
    };

    if (aggregation === 'count') {
      entry.sum += 1;
      entry.count += 1;
    } else if (metricCol) {
      const mv = row[metricCol];
      if (typeof mv === 'number' && Number.isFinite(mv)) {
        entry.sum += mv;
        entry.count += 1;
      }
    }
    buckets.set(bucket.key, entry);
  }

  return Array.from(buckets.entries())
    .map(([key, e]) => ({
      key,
      label: e.label,
      timestamp: e.timestamp,
      count: e.count,
      value:
        aggregation === 'avg'
          ? e.count > 0
            ? e.sum / e.count
            : 0
          : e.sum,
    }))
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function aggregateByCategory(
  rows: DataRow[],
  segmentCol: string | null,
  metricCol: string | null,
  aggregation: AggregationType,
  topN = 8,
  groupOther = true
): CategoryAggregate[] {
  if (!segmentCol) return [];
  const buckets = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    const rawCat = row[segmentCol];
    const name = rawCat === null || rawCat === undefined || rawCat === '' ? '(Blank)' : String(rawCat);
    const entry = buckets.get(name) ?? { sum: 0, count: 0 };

    if (aggregation === 'count') {
      entry.sum += 1;
      entry.count += 1;
    } else if (metricCol) {
      const mv = row[metricCol];
      if (typeof mv === 'number' && Number.isFinite(mv)) {
        entry.sum += mv;
        entry.count += 1;
      }
    }
    buckets.set(name, entry);
  }

  const allItems = Array.from(buckets.entries())
    .map(([name, e]) => ({
      name,
      count: e.count,
      value: aggregation === 'avg' ? (e.count > 0 ? e.sum / e.count : 0) : e.sum,
    }))
    .sort((a, b) => b.value - a.value);

  const totalAbs = allItems.reduce((acc, x) => acc + Math.max(0, x.value), 0) || 1;

  let finalList = allItems.map((x) => ({ ...x, isOther: false }));
  if (groupOther && allItems.length > topN) {
    const head = allItems.slice(0, topN).map((x) => ({ ...x, isOther: false }));
    const tail = allItems.slice(topN);
    const otherSum = tail.reduce((a, b) => a + b.value, 0);
    const otherCount = tail.reduce((a, b) => a + b.count, 0);
    head.push({
      name: `Other (${tail.length})`,
      value: aggregation === 'avg' ? otherSum / Math.max(1, tail.length) : otherSum,
      count: otherCount,
      isOther: true,
    });
    finalList = head;
  }

  let running = 0;
  return finalList.map((item) => {
    const share = Math.max(0, item.value) / totalAbs;
    running += share;
    return {
      ...item,
      share,
      cumulativeShare: Math.min(1, running),
    };
  });
}

export function advanceBucketDate(timestamp: number, grain: ResolvedTimeGrain, steps: number): {
  key: string;
  label: string;
  timestamp: number;
} {
  const dt = new Date(timestamp);
  let next: Date;
  if (grain === 'day') {
    next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + steps);
  } else if (grain === 'week') {
    next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + steps * 7);
  } else if (grain === 'quarter') {
    next = new Date(dt.getFullYear(), dt.getMonth() + steps * 3, 1);
  } else {
    next = new Date(dt.getFullYear(), dt.getMonth() + steps, 1);
  }
  return getBucketInfo(next, grain);
}
