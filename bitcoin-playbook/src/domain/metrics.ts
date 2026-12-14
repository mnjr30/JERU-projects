/**
 * Pure market-metrics domain logic.
 *
 * Everything here is a deterministic function of an input series: no clock, no
 * network, no filesystem. That makes the numbers behind every chart directly
 * testable, and means the same code produces the server-rendered SVG and the
 * client-side calculator in the browser.
 */

/** One close per UTC calendar day, ascending: [ISO date, price]. */
export type Series = ReadonlyArray<readonly [string, number]>;

export interface MaxDrawdown {
  readonly drawdownPct: number;
  readonly peakDate: string;
  readonly troughDate: string;
  readonly days: number;
}

export interface DrawdownPoint {
  readonly date: string;
  readonly value: number;
  readonly peak: number;
  readonly drawdownPct: number;
}

export interface DcaContribution {
  readonly date: string;
  readonly amountInr: number;
  readonly priceInr: number;
  readonly units: number;
}

export interface DcaResult {
  readonly contributions: readonly DcaContribution[];
  readonly investedInr: number;
  readonly units: number;
  readonly valueInr: number;
  readonly multiple: number;
  /** Money-weighted annualised return, or null when it cannot be bracketed. */
  readonly xirrPct: number | null;
  /** Mark-to-market portfolio value and cumulative cost, one point per bar. */
  readonly curve: readonly { readonly date: string; readonly valueInr: number; readonly investedInr: number }[];
}

export interface HistogramBin {
  readonly from: number;
  readonly to: number;
  readonly count: number;
}

const MS_PER_DAY = 86_400_000;
const MS_PER_YEAR = 365.25 * MS_PER_DAY;

export function isEmpty(series: Series): boolean {
  return series.length === 0;
}

export function first(series: Series): readonly [string, number] | undefined {
  return series[0];
}

export function last(series: Series): readonly [string, number] | undefined {
  return series[series.length - 1];
}

/** Calendar span in years, derived from dates (not bar count: 247 vs 365 bars/yr). */
export function spanYears(series: Series): number {
  const a = series[0];
  const b = series[series.length - 1];
  if (!a || !b) return 0;
  return (Date.parse(`${b[0]}T00:00:00Z`) - Date.parse(`${a[0]}T00:00:00Z`)) / MS_PER_YEAR;
}

export function dailyLogReturns(series: Series): number[] {
  const out: number[] = [];
  for (let i = 1; i < series.length; i += 1) {
    const prev = series[i - 1];
    const curr = series[i];
    if (!prev || !curr || prev[1] <= 0 || curr[1] <= 0) continue;
    out.push(Math.log(curr[1] / prev[1]));
  }
  return out;
}

/** Annualised volatility from daily log returns, scaled by the real bar frequency. */
export function annualisedVolatilityPct(series: Series): number {
  const returns = dailyLogReturns(series);
  const years = spanYears(series);
  if (returns.length < 2 || years <= 0) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
  const obsPerYear = returns.length / years;
  return Math.sqrt(variance) * Math.sqrt(obsPerYear) * 100;
}

export function cagrPct(series: Series): number {
  const a = series[0];
  const b = series[series.length - 1];
  const years = spanYears(series);
  if (!a || !b || years <= 0 || a[1] <= 0) return 0;
  return ((b[1] / a[1]) ** (1 / years) - 1) * 100;
}

export function drawdownSeries(series: Series): DrawdownPoint[] {
  const out: DrawdownPoint[] = [];
  let peak = 0;
  for (const [date, value] of series) {
    if (value > peak) peak = value;
    out.push({
      date,
      value,
      peak,
      drawdownPct: peak > 0 ? ((value - peak) / peak) * 100 : 0,
    });
  }
  return out;
}

export function maxDrawdown(series: Series): MaxDrawdown {
  let peak = 0;
  let peakDate = series[0]?.[0] ?? '';
  let worst: MaxDrawdown = { drawdownPct: 0, peakDate, troughDate: peakDate, days: 0 };
  let daysSincePeak = 0;
  for (const [date, value] of series) {
    if (value >= peak) {
      peak = value;
      peakDate = date;
      daysSincePeak = 0;
      continue;
    }
    daysSincePeak += 1;
    const dd = peak > 0 ? ((value - peak) / peak) * 100 : 0;
    if (dd < worst.drawdownPct) {
      worst = { drawdownPct: dd, peakDate, troughDate: date, days: daysSincePeak };
    }
  }
  return worst;
}

/** Share of days spent below a given fraction of the running peak. */
export function shareOfDaysBelowPeak(series: Series, fraction: number): number {
  if (series.length === 0) return 0;
  let peak = 0;
  let count = 0;
  for (const [, value] of series) {
    if (value > peak) peak = value;
    if (peak > 0 && value < peak * fraction) count += 1;
  }
  return (count / series.length) * 100;
}

export interface RollingReturn {
  readonly date: string;
  readonly returnPct: number;
}

/** Trailing return over `windowDays` bars, sampled every bar. */
export function rollingReturns(series: Series, windowDays: number): RollingReturn[] {
  const out: RollingReturn[] = [];
  if (windowDays <= 0) return out;
  for (let i = windowDays; i < series.length; i += 1) {
    const base = series[i - windowDays];
    const curr = series[i];
    if (!base || !curr || base[1] <= 0) continue;
    out.push({ date: curr[0], returnPct: (curr[1] / base[1] - 1) * 100 });
  }
  return out;
}

export function histogram(values: readonly number[], binCount: number): HistogramBin[] {
  if (values.length === 0 || binCount <= 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ from: min, to: max, count: values.length }];
  const width = (max - min) / binCount;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => ({
    from: min + i * width,
    to: min + (i + 1) * width,
    count: 0,
  }));
  for (const value of values) {
    const index = Math.min(binCount - 1, Math.floor((value - min) / width));
    const bin = bins[index];
    if (bin) bins[index] = { ...bin, count: bin.count + 1 };
  }
  return bins;
}

/**
 * Money-weighted return (XIRR) by bisection on NPV.
 * Returns null when cashflows have one sign only, or no root can be bracketed.
 */
export function xirr(cashflows: ReadonlyArray<{ readonly date: string; readonly amountInr: number }>): number | null {
  if (cashflows.length < 2) return null;
  if (!cashflows.some((c) => c.amountInr > 0) || !cashflows.some((c) => c.amountInr < 0)) return null;
  const t0 = Date.parse(`${cashflows[0]!.date}T00:00:00Z`);
  if (!Number.isFinite(t0)) return null;
  const npv = (rate: number): number =>
    cashflows.reduce((sum, cf) => {
      const years = (Date.parse(`${cf.date}T00:00:00Z`) - t0) / MS_PER_YEAR;
      return sum + cf.amountInr / (1 + rate) ** years;
    }, 0);

  let lo = -0.9999;
  let hi = 1;
  let fLo = npv(lo);
  let fHi = npv(hi);
  for (const candidate of [1, 10, 100, 1000]) {
    if (Number.isFinite(fLo) && Number.isFinite(fHi) && fLo * fHi <= 0) break;
    hi = candidate;
    fHi = npv(hi);
  }
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi) || fLo * fHi > 0) return null;

  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (!Number.isFinite(fMid)) return null;
    if (fMid === 0) return mid;
    if (fLo * fMid < 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

export type DcaFrequency = 'monthly' | 'weekly';

function periodKey(isoDate: string, frequency: DcaFrequency): string {
  if (frequency === 'monthly') return isoDate.slice(0, 7);
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  const week = Math.floor(ms / (7 * MS_PER_DAY));
  return String(week);
}

export interface DcaOptions {
  readonly amountInr: number;
  readonly startDate?: string;
  readonly frequency?: DcaFrequency;
  readonly endDate?: string;
}

/**
 * Rupee-cost averaging over real bars.
 *
 * One contribution per period, on the first available bar of that period (so
 * contributions land on trading days for exchange-traded series). The final
 * portfolio is marked to the last bar; XIRR treats the closing value as a
 * terminal inflow, which is the honest way to state SIP performance.
 */
export function simulateDca(series: Series, options: DcaOptions): DcaResult {
  const { amountInr, startDate, frequency = 'monthly', endDate } = options;
  const empty: DcaResult = {
    contributions: [],
    investedInr: 0,
    units: 0,
    valueInr: 0,
    multiple: 0,
    xirrPct: null,
    curve: [],
  };
  if (series.length === 0 || !Number.isFinite(amountInr) || amountInr <= 0) return empty;

  const startIndex = startDate ? series.findIndex((p) => p[0] >= startDate) : 0;
  if (startIndex < 0) return empty;
  const endIndex = endDate ? series.findIndex((p) => p[0] > endDate) : series.length;
  const stop = endIndex < 0 ? series.length : endIndex;

  const contributions: DcaContribution[] = [];
  const curve: { date: string; valueInr: number; investedInr: number }[] = [];
  let units = 0;
  let invested = 0;
  let lastKey = '';

  for (let i = startIndex; i < stop; i += 1) {
    const bar = series[i];
    if (!bar) continue;
    const [date, price] = bar;
    const key = periodKey(date, frequency);
    if (key !== lastKey) {
      lastKey = key;
      const bought = amountInr / price;
      units += bought;
      invested += amountInr;
      contributions.push({ date, amountInr, priceInr: price, units: bought });
    }
    curve.push({ date, valueInr: units * price, investedInr: invested });
  }

  const finalPrice = series[Math.min(stop, series.length) - 1]?.[1] ?? 0;
  const valueInr = units * finalPrice;
  const cashflows = [
    ...contributions.map((c) => ({ date: c.date, amountInr: -c.amountInr })),
    ...(curve.length > 0 ? [{ date: curve[curve.length - 1]!.date, amountInr: valueInr }] : []),
  ];
  const rate = xirr(cashflows);

  return {
    contributions,
    investedInr: invested,
    units,
    valueInr,
    multiple: invested > 0 ? valueInr / invested : 0,
    xirrPct: rate === null ? null : rate * 100,
    curve,
  };
}

export interface LumpSumResult {
  readonly investedInr: number;
  readonly valueInr: number;
  readonly multiple: number;
  readonly cagrPct: number;
}

export function simulateLumpSum(series: Series, amountInr: number, startDate?: string): LumpSumResult {
  const startIndex = startDate ? series.findIndex((p) => p[0] >= startDate) : 0;
  const start = series[startIndex];
  const end = series[series.length - 1];
  if (!start || !end || !Number.isFinite(amountInr) || amountInr <= 0 || start[1] <= 0) {
    return { investedInr: amountInr, valueInr: 0, multiple: 0, cagrPct: 0 };
  }
  const window = series.slice(startIndex);
  return {
    investedInr: amountInr,
    valueInr: amountInr * (end[1] / start[1]),
    multiple: end[1] / start[1],
    cagrPct: cagrPct(window),
  };
}

/** Rebase a series to 100 at its first bar, for cross-asset comparison. */
export function normaliseTo100(series: Series): Series {
  const base = series[0]?.[1];
  if (!base || base <= 0) return [];
  return series.map(([date, value]) => [date, (value / base) * 100] as const);
}

export interface MonthlyReturn {
  readonly month: string;
  readonly returnPct: number;
}

/** Calendar-month returns (last bar of each month vs last bar of previous). */
export function monthlyReturns(series: Series): MonthlyReturn[] {
  const lastOfMonth = new Map<string, number>();
  for (const [date, value] of series) lastOfMonth.set(date.slice(0, 7), value);
  const months = [...lastOfMonth.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const out: MonthlyReturn[] = [];
  for (let i = 1; i < months.length; i += 1) {
    const prev = months[i - 1]!;
    const curr = months[i]!;
    if (prev[1] <= 0) continue;
    out.push({ month: curr[0], returnPct: (curr[1] / prev[1] - 1) * 100 });
  }
  return out;
}

export interface HoldVsChurnResult {
  readonly hold: { readonly valueInr: number; readonly taxInr: number; readonly netInr: number };
  readonly churn: { readonly valueInr: number; readonly taxInr: number; readonly netInr: number };
  readonly months: number;
  readonly taxedMonths: number;
  readonly losingMonths: number;
}

/**
 * Hold vs churn under India's VDA rules, using real monthly returns.
 *
 * Two structural features of the Indian regime drive the result:
 *   1. gains are taxed at 30% when realised, so deferral is valuable; and
 *   2. VDA losses can never be set off against gains, so a churning strategy
 *      pays tax on every winning month while its losing months give no relief.
 *
 * Both arms start with `startingInr`. In the churn arm every month's gain is
 * realised (sell + rebuy), taxed, and paid out of the position, so the tax
 * compounds against you; losing months give nothing back. In the hold arm there
 * is a single realisation at the end, so the whole multi-month gain is taxed
 * once, at the end, and interim losses net off against interim gains.
 *
 * Tax is 30% of the positive realisation plus 4% cess. Brokerage, TDS
 * cash-flow timing, surcharge and marginal relief are excluded (see the tax
 * page notes for what that means).
 */
export function holdVsChurn(
  series: Series,
  startingInr: number,
  options: { readonly vdaRate?: number; readonly cessRate?: number; readonly startDate?: string } = {},
): HoldVsChurnResult {
  const vdaRate = options.vdaRate ?? 0.3;
  const cessRate = options.cessRate ?? 0.04;
  const effective = vdaRate * (1 + cessRate);
  const { startDate } = options;
  const months = monthlyReturns(series).filter(
    (m) => startDate === undefined || m.month >= startDate.slice(0, 7),
  );

  const startIndex = startDate ? series.findIndex((p) => p[0] >= startDate) : 0;
  const startPrice = series[startIndex]?.[1] ?? 0;
  const endPrice = series[series.length - 1]?.[1] ?? 0;

  // Hold: one buy, one sell at the end, so a single realisation.
  const holdValue = startPrice > 0 ? startingInr * (endPrice / startPrice) : 0;
  const holdTax = Math.max(0, holdValue - startingInr) * effective;

  // Churn: realise and pay tax on every winning month, out of the position.
  let churnValue = startingInr;
  let churnTax = 0;
  let taxedMonths = 0;
  let losingMonths = 0;
  for (const { returnPct } of months) {
    const before = churnValue;
    const after = before * (1 + returnPct / 100);
    const gain = after - before;
    if (gain > 0) {
      const tax = gain * effective;
      churnTax += tax;
      churnValue = after - tax;
      taxedMonths += 1;
    } else {
      churnValue = after;
      losingMonths += 1;
    }
  }

  return {
    hold: { valueInr: holdValue, taxInr: holdTax, netInr: holdValue - holdTax },
    churn: { valueInr: churnValue, taxInr: churnTax, netInr: churnValue },
    months: months.length,
    taxedMonths,
    losingMonths,
  };
}
