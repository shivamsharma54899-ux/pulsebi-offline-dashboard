import type { WorkbookData } from '../types/data';

// Deterministic Mulberry32 PRNG so sample data is 100% reproducible
function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function normalNoise(rng: () => number): number {
  const u1 = Math.max(rng(), 1e-7);
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function weightedPickEntry<T extends { weight: number }>(rng: () => number, items: T[]): T {
  const total = items.reduce((acc, x) => acc + x.weight, 0);
  let r = rng() * total;
  for (const entry of items) {
    r -= entry.weight;
    if (r <= 0) return entry;
  }
  return items[items.length - 1];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildSampleWorkbook(): WorkbookData {
  const rng = createRng(20261228);

  const regions = [
    { item: 'North America', weight: 0.44, mult: 1.38 },
    { item: 'Europe', weight: 0.28, mult: 1.12 },
    { item: 'Asia-Pacific', weight: 0.19, mult: 0.92 },
    { item: 'Latin America', weight: 0.09, mult: 0.72 },
  ];

  // Skewed weights for authentic Pareto 80/20 distribution
  const categories = [
    { item: 'Cloud Platform', weight: 0.40, mult: 1.65, marginBase: 0.68 },
    { item: 'Enterprise Suite', weight: 0.26, mult: 1.48, marginBase: 0.62 },
    { item: 'Analytics Add-ons', weight: 0.15, mult: 0.95, marginBase: 0.71 },
    { item: 'Consulting Services', weight: 0.11, mult: 0.78, marginBase: 0.44 },
    { item: 'Training & Support', weight: 0.08, mult: 0.56, marginBase: 0.58 },
  ];

  const channels = [
    { item: 'Direct Sales', weight: 0.46 },
    { item: 'Partner Channel', weight: 0.28 },
    { item: 'Self-Serve Web', weight: 0.26 },
  ];

  const segments = [
    { item: 'Enterprise', weight: 0.36 },
    { item: 'Mid-Market', weight: 0.38 },
    { item: 'SMB', weight: 0.26 },
  ];

  const start = new Date(2025, 0, 1); // Jan 1, 2025
  const totalDays = 730; // 24 full months (2025-2026)

  const salesRows: Record<string, unknown>[] = [];
  const summaryRows: Record<string, unknown>[] = [];
  const monthlyAgg = new Map<
    string,
    { month: string; revenue: number; cost: number; profit: number; marketing: number; units: number; deals: number }
  >();

  // Monthly seasonality multipliers (peak Nov-Dec, softer Jan-Feb, mild Jun bump)
  const seasonByMonth = [0.84, 0.87, 0.95, 0.98, 1.02, 1.09, 0.97, 0.94, 1.05, 1.12, 1.24, 1.32];

  for (let d = 0; d < totalDays; d++) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const monthKey = `${yyyy}-${mm}`;

    const monthIdx = dt.getMonth();
    const trendFactor = 1 + (d / totalDays) * 0.42; // +42% growth over 2 years
    const seasonFactor = seasonByMonth[monthIdx];
    const dayOfWeek = dt.getDay();
    const weekendFactor = dayOfWeek === 0 || dayOfWeek === 6 ? 0.78 : 1.05;

    // Deliberate anomalies so Insights & Time Series highlight them cleanly
    let anomalyFactor = 1;
    let note = 'Standard order batch';
    if (dateStr === '2025-11-28') {
      anomalyFactor = 3.15;
      note = 'Annual cyber promotion surge';
    } else if (dateStr === '2026-04-14') {
      anomalyFactor = 0.24;
      note = 'Billing gateway maintenance window';
    } else if (dateStr === '2026-09-29') {
      anomalyFactor = 2.85;
      note = 'Multi-year enterprise renewal cluster';
    } else if (dateStr === '2026-12-18') {
      anomalyFactor = 2.45;
      note = 'Year-end procurement close';
    }

    const regionObj = weightedPickEntry(rng, regions);
    const catObj = weightedPickEntry(rng, categories);
    const channel = weightedPickEntry(rng, channels).item;
    const segment = weightedPickEntry(rng, segments).item;

    // Base marketing spend drives strong correlation with revenue
    const baseMarketing = 1400 * trendFactor * seasonFactor * (0.85 + rng() * 0.35);
    const marketingSpend = round2(baseMarketing * (catObj.mult * 0.65 + 0.35));

    // Revenue correlated with marketing spend, region, category, seasonality, trend & noise
    const noise = 1 + normalNoise(rng) * 0.11;
    const rawRevenue =
      (5200 + marketingSpend * 4.8) *
      regionObj.mult *
      catObj.mult *
      weekendFactor *
      anomalyFactor *
      Math.max(0.55, noise);
    const revenue = round2(rawRevenue);

    const discountPct = round2(
      Math.min(28, Math.max(0, 6 + (segment === 'Enterprise' ? 6 : segment === 'SMB' ? 2 : 4) + normalNoise(rng) * 3.5))
    );

    const marginRatio = Math.min(
      0.86,
      Math.max(0.22, catObj.marginBase - discountPct * 0.009 + normalNoise(rng) * 0.025)
    );
    const profit = round2(revenue * marginRatio);
    const cost = round2(revenue - profit);
    const avgUnitPrice = catObj.mult * 180 + (segment === 'Enterprise' ? 140 : 0);
    const unitsSold = Math.max(1, Math.round(revenue / avgUnitPrice));
    const customerRating = round2(
      Math.min(5, Math.max(3.1, 4.35 + (anomalyFactor < 0.5 ? -0.8 : 0) + normalNoise(rng) * 0.28))
    );

    salesRows.push({
      Date: dateStr,
      Region: regionObj.item,
      Category: catObj.item,
      Segment: segment,
      Channel: channel,
      Revenue: revenue,
      Cost: cost,
      Profit: profit,
      'Marketing Spend': marketingSpend,
      'Units Sold': unitsSold,
      'Discount %': discountPct,
      'Customer Rating': customerRating,
      Notes: note,
    });

    const cur = monthlyAgg.get(monthKey) ?? {
      month: `${monthKey}-01`,
      revenue: 0,
      cost: 0,
      profit: 0,
      marketing: 0,
      units: 0,
      deals: 0,
    };
    cur.revenue += revenue;
    cur.cost += cost;
    cur.profit += profit;
    cur.marketing += marketingSpend;
    cur.units += unitsSold;
    cur.deals += 1;
    monthlyAgg.set(monthKey, cur);
  }

  for (const entry of Array.from(monthlyAgg.values()).sort((a, b) => a.month.localeCompare(b.month))) {
    summaryRows.push({
      Month: entry.month,
      'Total Revenue': round2(entry.revenue),
      'Total Profit': round2(entry.profit),
      'Total Cost': round2(entry.cost),
      'Marketing Spend': round2(entry.marketing),
      'Units Sold': entry.units,
      'Margin %': round2((entry.profit / Math.max(1, entry.revenue)) * 100),
      ROAS: round2(entry.revenue / Math.max(1, entry.marketing)),
      'Order Days': entry.deals,
    });
  }

  return {
    fileName: 'Sample_SaaS_Business_2025_2026.xlsx',
    loadedAt: new Date().toISOString(),
    isSample: true,
    sheets: [
      {
        name: 'Daily Sales',
        headers: [
          'Date',
          'Region',
          'Category',
          'Segment',
          'Channel',
          'Revenue',
          'Cost',
          'Profit',
          'Marketing Spend',
          'Units Sold',
          'Discount %',
          'Customer Rating',
          'Notes',
        ],
        rows: salesRows,
      },
      {
        name: 'Monthly Summary',
        headers: [
          'Month',
          'Total Revenue',
          'Total Profit',
          'Total Cost',
          'Marketing Spend',
          'Units Sold',
          'Margin %',
          'ROAS',
          'Order Days',
        ],
        rows: summaryRows,
      },
    ],
  };
}
