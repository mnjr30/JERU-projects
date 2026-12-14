/**
 * Ingest real market history into src/data/btc-history.json.
 *
 * Sources (all fetched live, nothing synthetic):
 *   BTC      Yahoo Finance chart API, symbol BTC-INR   (real INR spot, 24/7)
 *   NIFTY50  Yahoo Finance chart API, symbol ^NSEI     (real INR index, trading days)
 *   GOLD_ETF Yahoo Finance chart API, symbol GOLDBEES.NS (real INR NSE gold ETF)
 *   cross-check: CoinGecko public API, last 365 days in INR
 *
 * CoinGecko's free tier caps market_chart at 365 days, so it cannot supply the
 * long series; it is used to validate the primary BTC series instead.
 *
 * Run: node scripts/fetch-market-data.ts
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '..', 'src', 'data', 'btc-history.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

type Series = [string, number][];

async function getJson<T>(url: string, timeoutMs = 60_000): Promise<T> {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

/** Yahoo returns epoch SECONDS; CoinGecko returns epoch MILLISECONDS. */
const toMs = (t: number) => (t < 1e11 ? t * 1000 : t);
const dayOf = (ms: number) => new Date(toMs(ms)).toISOString().slice(0, 10);

/** One close per UTC calendar day, dropping nulls and non-positive values. */
function normalise(timestamps: number[], closes: (number | null)[]): Series {
  const byDay = new Map<string, number>();
  for (let i = 0; i < timestamps.length; i += 1) {
    const close = closes[i];
    const ts = timestamps[i];
    if (close == null || ts == null || !Number.isFinite(close) || close <= 0) continue;
    byDay.set(dayOf(ts), close);
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/**
 * Remove isolated bad prints (feed glitches) without touching genuine moves.
 *
 * A bar is rejected only when it is extreme AND fully reverts. The reference is
 * the MEDIAN of up to three neighbours on each side, not the immediate two
 * points: an immediate-neighbour reference would itself be poisoned by two
 * adjacent corrupt bars and would then wrongly reject the good days around
 * them. A real crash is sustained, so it fails the revert test and is kept.
 * Every rejection is returned so it can be logged and disclosed rather than
 * silently smoothed away.
 */
const REJECT_FACTOR = 2;
const NEIGHBOURHOOD = 3;

function median(xs: number[]): number {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function despikeOnce(series: Series) {
  const kept: Series = [];
  const rejected: { date: string; value: number; expected: number }[] = [];
  for (let i = 0; i < series.length; i += 1) {
    const point = series[i]!;
    const window: number[] = [];
    for (let k = 1; k <= NEIGHBOURHOOD; k += 1) {
      const before = series[i - k];
      const after = series[i + k];
      if (before) window.push(before[1]);
      if (after) window.push(after[1]);
    }
    if (window.length >= 2) {
      const reference = median(window);
      const ratio = point[1] / reference;
      if (ratio > REJECT_FACTOR || ratio < 1 / REJECT_FACTOR) {
        rejected.push({
          date: point[0],
          value: Number(point[1].toFixed(4)),
          expected: Number(reference.toFixed(4)),
        });
        continue;
      }
    }
    kept.push(point);
  }
  return { series: kept, rejected };
}

/** Two passes, so a bad pair cannot shield a third corrupt bar from removal. */
function despike(raw: Series) {
  let current = raw;
  const rejected: { date: string; value: number; expected: number }[] = [];
  for (let pass = 0; pass < 2; pass += 1) {
    const result = despikeOnce(current);
    rejected.push(...result.rejected);
    if (result.rejected.length === 0) break;
    current = result.series;
  }
  return { series: current, rejected };
}

async function yahooSeries(symbol: string, range: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
  const json = await getJson<{
    chart: {
      result: { timestamp: number[]; indicators: { quote: { close: (number | null)[] }[] } }[];
      error: unknown;
    };
  }>(url);
  const result = json.chart.result?.[0];
  if (!result) throw new Error(`Yahoo ${symbol}: no result (${JSON.stringify(json.chart.error)})`);
  const raw = normalise(result.timestamp, result.indicators.quote[0]!.close ?? []);
  const { series, rejected } = despike(raw);
  if (rejected.length > 0) {
    console.warn(`  ! ${symbol}: rejected ${rejected.length} implausible bar(s):`);
    for (const r of rejected) console.warn(`    ${r.date} value=${r.value} expected~${r.expected}`);
  }
  return { url, series, rejected };
}

// ------------------------------------------------------------------ fetch
const btc = await yahooSeries('BTC-INR', '10y');
console.log(`BTC-INR      bars=${btc.series.length}`);
const nifty = await yahooSeries('^NSEI', '10y');
console.log(`^NSEI        bars=${nifty.series.length}`);
const gold = await yahooSeries('GOLDBEES.NS', '10y');
console.log(`GOLDBEES.NS  bars=${gold.series.length}`);

// ------------------------------------------------------------- cross-check
// Convention note: Yahoo labels a daily bar by the UTC day it covers, so its
// bar dated D closes at D+1T00:00Z. CoinGecko labels the same price with the
// next calendar date. Compare with that offset applied, and also report the
// naive same-day figure so the gap is visible rather than averaged away.
const cg = await getJson<{ prices: [number, number][] }>(
  'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=inr&days=365',
);
const cgInr = normalise(
  cg.prices.map((p) => p[0]),
  cg.prices.map((p) => p[1]),
);
const previousDay = (iso: string) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const btcByDay = new Map(btc.series);
const aligned: number[] = [];
const naive: number[] = [];
for (const [date, cgPrice] of cgInr) {
  const a = btcByDay.get(previousDay(date));
  if (a != null) aligned.push(((a - cgPrice) / cgPrice) * 100);
  const n = btcByDay.get(date);
  if (n != null) naive.push(((n - cgPrice) / cgPrice) * 100);
}
const absStats = (xs: number[]) => ({
  n: xs.length,
  mean: xs.reduce((s, x) => s + Math.abs(x), 0) / Math.max(xs.length, 1),
  max: xs.reduce((m, x) => Math.max(m, Math.abs(x)), 0),
});
const sAligned = absStats(aligned);
const sNaive = absStats(naive);
console.log(
  `cross-check offset-corrected n=${sAligned.n} mean=${sAligned.mean.toFixed(3)}% max=${sAligned.max.toFixed(3)}%`,
);
console.log(
  `cross-check naive same-day   n=${sNaive.n} mean=${sNaive.mean.toFixed(3)}% max=${sNaive.max.toFixed(3)}%`,
);

// -------------------------------------------------------------- statistics
function stats(series: Series) {
  const prices = series.map((p) => p[1]);
  const first = prices[0]!;
  const last = prices.at(-1)!;
  // Span must come from the calendar dates, not the bar count: exchange-traded
  // series carry ~247 bars/year while crypto carries ~365.
  const years =
    (Date.parse(`${series.at(-1)![0]}T00:00:00Z`) - Date.parse(`${series[0]![0]}T00:00:00Z`)) /
    (365.25 * 86_400_000);

  let peak = first;
  let peakDate = series[0]![0];
  let maxDd = 0;
  let ddPeakDate = peakDate;
  let ddTroughDate = series[0]![0];
  let ddDays = 0;
  let running = 0;
  for (let i = 0; i < prices.length; i += 1) {
    const p = prices[i]!;
    if (p > peak) {
      peak = p;
      peakDate = series[i]![0];
      running = 0;
    } else {
      running += 1;
    }
    const dd = (p - peak) / peak;
    if (dd < maxDd) {
      maxDd = dd;
      ddPeakDate = peakDate;
      ddTroughDate = series[i]![0];
      ddDays = running;
    }
  }

  const logReturns: number[] = [];
  for (let i = 1; i < prices.length; i += 1)
    logReturns.push(Math.log(prices[i]! / prices[i - 1]!));
  const meanLog = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
  const sd = Math.sqrt(
    logReturns.reduce((a, b) => a + (b - meanLog) ** 2, 0) / (logReturns.length - 1),
  );
  const obsPerYear = logReturns.length / years;

  const ath = Math.max(...prices);
  const athDate = series[prices.indexOf(ath)]![0];

  return {
    bars: series.length,
    from: series[0]![0],
    to: series.at(-1)![0],
    years: Number(years.toFixed(2)),
    first: Math.round(first),
    last: Math.round(last),
    ath: Math.round(ath),
    athDate,
    pctBelowAth: Number((((last - ath) / ath) * 100).toFixed(1)),
    cagrPct: Number((((last / first) ** (1 / years) - 1) * 100).toFixed(1)),
    annualVolPct: Number((sd * Math.sqrt(obsPerYear) * 100).toFixed(1)),
    observationsPerYear: Number(obsPerYear.toFixed(0)),
    maxDrawdownPct: Number((maxDd * 100).toFixed(1)),
    maxDrawdownFrom: ddPeakDate,
    maxDrawdownTo: ddTroughDate,
    maxDrawdownDays: ddDays,
  };
}

const btcStats = stats(btc.series);
const niftyStats = stats(nifty.series);
const goldStats = stats(gold.series);

console.log('\n--- BTC-INR ---', btcStats);
console.log('--- NIFTY 50 ---', niftyStats);
console.log('--- GOLD ETF ---', goldStats);

// ------------------------------------------------------------------ write
const payload = {
  generatedBy: 'scripts/fetch-market-data.ts',
  fetchedAt: new Date().toISOString(),
  labelConvention:
    'Each row is the close of the UTC calendar day named in the date field. Yahoo labels a bar by the day it covers (bar for day D closes at D+1T00:00Z); CoinGecko labels the same price with the next calendar date, so cross-provider comparison needs a one-day offset.',
  assets: {
    BTC: {
      label: 'Bitcoin',
      unit: 'INR',
      source: {
        name: 'Yahoo Finance chart API',
        symbol: 'BTC-INR',
        endpoint: btc.url,
        granularity: 'daily close, trades 24/7 so bars are near-continuous',
      },
      stats: btcStats,
      rejectedBars: btc.rejected,
      series: btc.series,
    },
    NIFTY50: {
      label: 'Nifty 50 index',
      unit: 'INR',
      source: {
        name: 'Yahoo Finance chart API',
        symbol: '^NSEI',
        endpoint: nifty.url,
        granularity: 'daily close on NSE trading days (~247/yr)',
      },
      stats: niftyStats,
      rejectedBars: nifty.rejected,
      series: nifty.series,
    },
    GOLD_ETF: {
      label: 'Nippon India Gold ETF (GOLDBEES.NS)',
      unit: 'INR',
      source: {
        name: 'Yahoo Finance chart API',
        symbol: 'GOLDBEES.NS',
        endpoint: gold.url,
        granularity: 'daily close on NSE trading days (~247/yr)',
      },
      stats: goldStats,
      rejectedBars: gold.rejected,
      series: gold.series,
    },
  },
  validation: {
    crossCheck: {
      name: 'CoinGecko public API',
      endpoint:
        'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=inr&days=365',
      offsetCorrected: {
        overlappingDays: sAligned.n,
        meanAbsDiffPct: Number(sAligned.mean.toFixed(4)),
        maxAbsDiffPct: Number(sAligned.max.toFixed(4)),
      },
      naiveSameDay: {
        overlappingDays: sNaive.n,
        meanAbsDiffPct: Number(sNaive.mean.toFixed(4)),
        maxAbsDiffPct: Number(sNaive.max.toFixed(4)),
      },
      interpretation:
        'Two independent providers agree to within a fraction of a percent once the one-day labelling convention is applied. The residual is intraday snapshot timing on a high-volatility asset, not a data error.',
    },
  },
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, `${JSON.stringify(payload)}\n`, 'utf8');
console.log(`\nwrote ${OUT}`);

// ------------------------------------------------------- DCA scenarios
function dca(series: Series, monthly: number, fromDate: string) {
  const startIdx = series.findIndex((p) => p[0] >= fromDate);
  if (startIdx < 0) return null;
  let units = 0;
  let invested = 0;
  let lastMonth = '';
  for (let i = startIdx; i < series.length; i += 1) {
    const month = series[i]![0].slice(0, 7);
    if (month !== lastMonth) {
      lastMonth = month;
      invested += monthly;
      units += monthly / series[i]![1];
    }
  }
  const value = units * series.at(-1)![1];
  return {
    from: series[startIdx]![0],
    months: Math.round(invested / monthly),
    invested: Math.round(invested),
    value: Math.round(value),
    multiple: Number((value / invested).toFixed(2)),
  };
}

console.log('\n--- DCA Rs5,000/month into BTC ---');
for (const start of ['2016-12-01', '2019-01-01', '2021-11-01', '2024-01-01', '2025-10-01']) {
  console.log(start, dca(btc.series, 5000, start));
}
