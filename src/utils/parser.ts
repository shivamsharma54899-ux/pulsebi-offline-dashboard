import * as XLSX from 'xlsx';
import type {
  AggregationType,
  ColumnMeta,
  ColumnType,
  DataRow,
  DatasetSchema,
  RawSheetData,
  WorkbookData,
} from '../types/data';

const CURRENCY_REGEX = /([$₹€£¥])/;
const NULL_TOKENS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'none', 'nan', '#n/a', '#div/0!', '#value!']);

export function deduplicateHeaders(rawHeaders: unknown[]): string[] {
  const counts = new Map<string, number>();
  return rawHeaders.map((h, idx) => {
    const cleaned = String(h ?? '').trim();
    const base = cleaned || `Column ${idx + 1}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  });
}

function excelSerialToDate(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 100000) return null;
  // Excel epoch (accounting for 1900 leap year bug)
  const utcDays = Math.floor(serial - 25569);
  const utcMs = utcDays * 86400 * 1000;
  const fractionalDay = serial - Math.floor(serial);
  const d = new Date(utcMs + Math.round(fractionalDay * 86400 * 1000));
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
}

export function parseNumericValue(raw: unknown): {
  value: number | null;
  currencySymbol?: string;
  isPercent?: boolean;
} {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw === 'number') {
    return { value: Number.isFinite(raw) ? raw : null };
  }
  if (typeof raw === 'boolean') return { value: null };
  if (raw instanceof Date) return { value: null };

  const str = String(raw).trim();
  if (!str || NULL_TOKENS.has(str.toLowerCase())) return { value: null };

  let isNegative = false;
  let working = str;
  if (/^\(.*\)$/.test(working)) {
    isNegative = true;
    working = working.slice(1, -1).trim();
  }

  let currencySymbol: string | undefined;
  const currencyMatch = working.match(CURRENCY_REGEX);
  if (currencyMatch) {
    currencySymbol = currencyMatch[1];
    working = working.replace(/[$₹€£¥]/g, '').trim();
  }

  // Strip common currency codes prefix/suffix
  working = working.replace(/\b(USD|EUR|GBP|INR|JPY|CAD|AUD)\b/gi, '').trim();

  let isPercent = false;
  if (working.endsWith('%')) {
    isPercent = true;
    working = working.slice(0, -1).trim();
  }

  // Remove commas and whitespace inside numbers
  working = working.replace(/[,\s]/g, '');
  if (!working || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(working)) {
    return { value: null };
  }

  let num = Number(working);
  if (!Number.isFinite(num)) return { value: null };
  if (isNegative && num > 0) num = -num;
  return { value: num, currencySymbol, isPercent };
}

export function parseDateValue(raw: unknown, allowExcelSerial = false): Date | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'number') {
    if (allowExcelSerial && raw >= 20000 && raw <= 80000) {
      return excelSerialToDate(raw);
    }
    return null;
  }
  const str = String(raw).trim();
  if (!str || NULL_TOKENS.has(str.toLowerCase())) return null;

  // Reject plain numbers so "2024" or "12345" isn't mistakenly read as a date
  if (/^[+-]?\d+([.,]\d+)?$/.test(str)) {
    return null;
  }

  // YYYY-MM-DD or YYYY/MM/DD (optionally with time)
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    const hour = m[4] ? Number(m[4]) : 0;
    const min = m[5] ? Number(m[5]) : 0;
    const sec = m[6] ? Number(m[6]) : 0;
    const dt = new Date(year, month, day, hour, min, sec);
    if (dt.getFullYear() === year && dt.getMonth() === month && dt.getDate() === day) {
      return dt;
    }
    return null;
  }

  // YYYY-MM (month string)
  m = str.match(/^(\d{4})[-/](\d{1,2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    if (month >= 0 && month <= 11 && year >= 1900 && year <= 2200) {
      return new Date(year, month, 1);
    }
  }

  // YYYY-Q1 .. YYYY-Q4
  m = str.match(/^(\d{4})[-\s]?Q([1-4])$/i);
  if (m) {
    return new Date(Number(m[1]), (Number(m[2]) - 1) * 3, 1);
  }

  // DD/MM/YYYY or MM/DD/YYYY
  m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = Number(m[3]);
    let month = a - 1;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b - 1;
    }
    const dt = new Date(year, month, day);
    if (dt.getFullYear() === year && dt.getMonth() === month && dt.getDate() === day) {
      return dt;
    }
    return null;
  }

  // Only fall back to Date.parse for strings containing a month name or ISO marker
  if (/[a-zA-Z]{3,}/.test(str)) {
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) {
      const dt = new Date(parsed);
      if (dt.getFullYear() >= 1900 && dt.getFullYear() <= 2200) return dt;
    }
  }
  return null;
}

export async function parseUploadedFile(file: File): Promise<WorkbookData> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    raw: true,
  });

  const sheets: RawSheetData[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: null,
      blankrows: false,
    });

    if (!matrix.length) continue;

    // Find first non-empty row as header
    let headerIdx = 0;
    while (headerIdx < matrix.length) {
      const row = matrix[headerIdx];
      if (Array.isArray(row) && row.some((cell) => cell !== null && String(cell).trim() !== '')) {
        break;
      }
      headerIdx++;
    }
    if (headerIdx >= matrix.length) continue;

    const rawHeaderRow = matrix[headerIdx] as unknown[];
    const maxCols = Math.max(
      rawHeaderRow.length,
      ...matrix.slice(headerIdx + 1, Math.min(matrix.length, headerIdx + 200)).map((r) => (Array.isArray(r) ? r.length : 0))
    );
    const paddedHeaders = Array.from({ length: maxCols }, (_, i) => rawHeaderRow[i] ?? null);
    const headers = deduplicateHeaders(paddedHeaders);

    const rows: Record<string, unknown>[] = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const arr = matrix[r];
      if (!Array.isArray(arr)) continue;
      let hasAnyValue = false;
      const obj: Record<string, unknown> = {};
      for (let c = 0; c < headers.length; c++) {
        const val = arr[c] ?? null;
        if (val !== null && String(val).trim() !== '') {
          hasAnyValue = true;
        }
        obj[headers[c]] = val;
      }
      if (hasAnyValue) rows.push(obj);
    }

    if (rows.length > 0) {
      sheets.push({ name: sheetName, headers, rows });
    }
  }

  if (sheets.length === 0) {
    throw new Error('No readable data tables were found in the uploaded file.');
  }

  return {
    fileName: file.name,
    sheets,
    loadedAt: new Date().toISOString(),
    isSample: false,
  };
}

function isEmptyCell(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (raw instanceof Date) return Number.isNaN(raw.getTime());
  if (typeof raw === 'number') return !Number.isFinite(raw);
  const str = String(raw).trim();
  return !str || NULL_TOKENS.has(str.toLowerCase());
}

function inferColumnType(header: string, values: unknown[]): {
  type: ColumnType;
  currencySymbol?: string;
  isCurrency?: boolean;
  isPercent?: boolean;
} {
  const nonEmpty = values.filter((v) => !isEmptyCell(v));
  if (nonEmpty.length === 0) return { type: 'text' };

  const headerLower = header.toLowerCase();
  const headerSuggestsDate = /\b(date|time|month|year|day|quarter|week|period|timestamp|created|updated|order_date)\b/.test(headerLower);

  let dateHits = 0;
  let numHits = 0;
  let currencyHits = 0;
  let percentHits = 0;
  let detectedCurrency: string | undefined;
  const distinctStrings = new Set<string>();

  for (const val of nonEmpty) {
    if (val instanceof Date) {
      dateHits++;
      continue;
    }
    const dt = parseDateValue(val, headerSuggestsDate);
    if (dt) dateHits++;

    const numRes = parseNumericValue(val);
    if (numRes.value !== null) {
      numHits++;
      if (numRes.currencySymbol) {
        currencyHits++;
        if (!detectedCurrency) detectedCurrency = numRes.currencySymbol;
      }
      if (numRes.isPercent) percentHits++;
    }

    distinctStrings.add(String(val).trim());
  }

  const n = nonEmpty.length;
  const dateRatio = dateHits / n;
  const numRatio = numHits / n;

  if (dateRatio >= 0.72) {
    return { type: 'date' };
  }

  if (numRatio >= 0.78) {
    const isPercent =
      percentHits / Math.max(1, numHits) >= 0.5 ||
      headerLower.includes('%') ||
      headerLower.includes('pct') ||
      headerLower.includes('rate');
    const isCurrency =
      currencyHits / Math.max(1, numHits) >= 0.3 ||
      (!isPercent && /\b(revenue|sales|profit|cost|price|spend|amount|salary|income|budget|margin_usd|arpu|mrr|arr|total)\b/.test(headerLower));
    return {
      type: 'numeric',
      isCurrency: isCurrency && !isPercent,
      currencySymbol: detectedCurrency ?? (isCurrency && !isPercent ? '$' : undefined),
      isPercent,
    };
  }

  const uniqueCount = distinctStrings.size;
  const uniqueRatio = uniqueCount / n;
  const avgLen =
    nonEmpty.reduce<number>((sum, v) => sum + String(v).trim().length, 0) / n;

  if (uniqueCount <= 40 && (uniqueRatio <= 0.65 || n <= 20) && avgLen <= 48) {
    return { type: 'categorical' };
  }

  return { type: 'text' };
}

function scoreMetricHeader(name: string): number {
  const s = name.toLowerCase();
  if (/revenue|sales|income|gmv|mrr|arr/.test(s)) return 100;
  if (/profit|margin(?!.*%)|ebitda|net/.test(s)) return 90;
  if (/amount|total|value|spend|cost|price/.test(s)) return 80;
  if (/units|qty|quantity|orders|users|clicks|visits|sessions|count|volume/.test(s)) return 70;
  if (/id$|_id$|^id\b|code|zip|postal|phone|index/.test(s)) return -50;
  if (/rating|score|pct|%/.test(s)) return 30;
  return 40;
}

function scoreSegmentHeader(col: ColumnMeta): number {
  const s = col.name.toLowerCase();
  let score = 0;
  if (/category|product|region|segment|department|country|city|channel|source|team|brand|type|group|status/.test(s)) {
    score += 50;
  }
  if (col.uniqueCount >= 2 && col.uniqueCount <= 12) score += 35;
  else if (col.uniqueCount <= 25) score += 15;
  else score -= 10;
  return score;
}

export function buildDatasetSchema(
  sheet: RawSheetData,
  typeOverrides?: Record<string, ColumnType>,
  prevMapping?: {
    primaryDateCol?: string | null;
    primaryMetricCol?: string | null;
    secondaryMetricCol?: string | null;
    primarySegmentCol?: string | null;
    aggregation?: AggregationType;
  }
): DatasetSchema {
  const rawCols = sheet.headers.map((header) => {
    const colValues = sheet.rows.map((r) => r[header]);
    const inferred = inferColumnType(header, colValues);
    const type = typeOverrides?.[header] ?? inferred.type;
    return { header, colValues, inferred, type };
  });

  const rows: DataRow[] = sheet.rows.map((rawRow) => {
    const coerced: DataRow = {};
    for (const col of rawCols) {
      const val = rawRow[col.header];
      if (isEmptyCell(val)) {
        coerced[col.header] = null;
      } else if (col.type === 'date') {
        const dt = parseDateValue(val, true);
        coerced[col.header] = dt;
      } else if (col.type === 'numeric') {
        coerced[col.header] = parseNumericValue(val).value;
      } else {
        coerced[col.header] = String(val).trim();
      }
    }
    return coerced;
  });

  const columns: ColumnMeta[] = rawCols.map(({ header, inferred, type }) => {
    let nullCount = 0;
    const uniqueSet = new Set<string>();
    const samples: string[] = [];
    const nums: number[] = [];
    let minDate: number | undefined;
    let maxDate: number | undefined;

    for (const row of rows) {
      const v = row[header];
      if (v === null || v === undefined || v === '') {
        nullCount++;
        continue;
      }
      if (v instanceof Date) {
        const ms = v.getTime();
        if (minDate === undefined || ms < minDate) minDate = ms;
        if (maxDate === undefined || ms > maxDate) maxDate = ms;
        const formatted = formatDateShort(v);
        uniqueSet.add(formatted);
        if (samples.length < 3 && !samples.includes(formatted)) samples.push(formatted);
      } else if (typeof v === 'number') {
        nums.push(v);
        const s = String(v);
        uniqueSet.add(s);
        if (samples.length < 3 && !samples.includes(s)) samples.push(s);
      } else {
        uniqueSet.add(v);
        if (samples.length < 3 && !samples.includes(v)) samples.push(v);
      }
    }

    let min: number | undefined;
    let max: number | undefined;
    let mean: number | undefined;
    let median: number | undefined;
    if (nums.length > 0) {
      const sorted = [...nums].sort((a, b) => a - b);
      min = sorted[0];
      max = sorted[sorted.length - 1];
      mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const mid = Math.floor(sorted.length / 2);
      median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }

    const headerLower = header.toLowerCase();
    const isPercent =
      type === 'numeric' &&
      (inferred.isPercent || headerLower.includes('%') || headerLower.includes('pct'));
    const isCurrency =
      type === 'numeric' &&
      !isPercent &&
      (inferred.isCurrency ||
        /\b(revenue|sales|profit|cost|price|spend|amount|salary|income|budget|mrr|arr|total)\b/.test(headerLower));

    return {
      name: header,
      detectedType: inferred.type,
      type,
      nullCount,
      uniqueCount: uniqueSet.size,
      totalCount: rows.length,
      sampleValues: samples,
      isCurrency,
      currencySymbol: inferred.currencySymbol ?? (isCurrency ? '$' : undefined),
      isPercent,
      min,
      max,
      mean,
      median,
      minDate,
      maxDate,
    };
  });

  const dateCols = columns.filter((c) => c.type === 'date');
  const numCols = columns
    .filter((c) => c.type === 'numeric')
    .sort((a, b) => scoreMetricHeader(b.name) - scoreMetricHeader(a.name));
  const catCols = columns
    .filter((c) => c.type === 'categorical')
    .sort((a, b) => scoreSegmentHeader(b) - scoreSegmentHeader(a));

  const validCol = (name: string | null | undefined, expected?: ColumnType) => {
    if (!name) return null;
    const found = columns.find((c) => c.name === name);
    if (!found) return null;
    if (expected && found.type !== expected) return null;
    return found.name;
  };

  const primaryDateCol = validCol(prevMapping?.primaryDateCol, 'date') ?? dateCols[0]?.name ?? null;
  const primaryMetricCol = validCol(prevMapping?.primaryMetricCol, 'numeric') ?? numCols[0]?.name ?? null;
  const secondaryMetricCol =
    validCol(prevMapping?.secondaryMetricCol, 'numeric') ??
    numCols.find((c) => c.name !== primaryMetricCol)?.name ??
    null;
  const primarySegmentCol =
    validCol(prevMapping?.primarySegmentCol, 'categorical') ?? catCols[0]?.name ?? null;

  return {
    columns,
    rows,
    primaryDateCol,
    primaryMetricCol,
    secondaryMetricCol,
    primarySegmentCol,
    aggregation: prevMapping?.aggregation ?? 'sum',
  };
}

export function formatDateShort(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMetricValue(
  value: number | null | undefined,
  col?: ColumnMeta | null,
  compact = false
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sym = col?.isCurrency ? col.currencySymbol ?? '$' : '';
  const suffix = col?.isPercent ? '%' : '';

  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1_000_000_000) return `${sign}${sym}${(abs / 1_000_000_000).toFixed(2)}B${suffix}`;
    if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(2)}M${suffix}`;
    if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}K${suffix}`;
  }

  const maxDecimals = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  const formatted = value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: col?.isPercent ? 1 : maxDecimals,
  });
  if (value < 0 && sym) {
    return `-${sym}${formatted.replace('-', '')}${suffix}`;
  }
  return `${sym}${formatted}${suffix}`;
}

export function formatNumberExact(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}
