import test from 'node:test';
import assert from 'node:assert/strict';

import {
  annualisedVolatilityPct,
  cagrPct,
  drawdownSeries,
  histogram,
  holdVsChurn,
  maxDrawdown,
  monthlyReturns,
  normaliseTo100,
  rollingReturns,
  shareOfDaysBelowPeak,
  simulateDca,
  simulateLumpSum,
  spanYears,
  xirr,
  type Series,
} from '../src/domain/metrics.ts';

/** Daily series from a list of prices, dated consecutively from 2020-01-01. */
function daily(prices: readonly number[], startDate = '2020-01-01'): Series {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  return prices.map((price, index) => {
    const date = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
    return [date, price] as const;
  });
}

/** Build a series spanning `days` calendar days with a per-day multiplier. */
function geometric(start: number, days: number, dailyRate: number): Series {
  return daily(Array.from({ length: days }, (_, i) => start * (1 + dailyRate) ** i));
}

test('spanYears uses calendar dates, not bar count', () => {
  const calendarDaily = daily(Array.from({ length: 366 }, () => 100));
  const tradingDaysOnly: Series = calendarDaily.filter((_, i) => i % 2 === 0);
  const years = spanYears(tradingDaysOnly);
  // 182 bars spanning 364 days is ~1 year, not ~0.5 years.
  assert.ok(years > 0.98 && years < 1.01, `expected ~1 year, got ${years}`);
});

test('cagrPct doubles over exactly one year to 100%', () => {
  const series = daily([100, 200], '2020-01-01');
  const oneYearLater = [...series];
  // Replace the second date with exactly one year later.
  const out: Series = [[oneYearLater[0]![0], 100], ['2020-12-31', 200]];
  assert.ok(Math.abs(cagrPct(out) - 100) < 0.5, `got ${cagrPct(out)}`);
});

test('maxDrawdown finds the deepest peak-to-trough decline and its dates', () => {
  const series = daily([100, 120, 60, 80, 40, 90]);
  const worst = maxDrawdown(series);
  assert.equal(worst.drawdownPct.toFixed(2), '-66.67');
  assert.equal(worst.peakDate, '2020-01-02');
  assert.equal(worst.troughDate, '2020-01-05');
  assert.equal(worst.days, 3);
});

test('drawdownSeries never goes positive and tracks the running peak', () => {
  const series = daily([100, 150, 75, 200]);
  const points = drawdownSeries(series);
  assert.equal(points.length, 4);
  assert.ok(points.every((p) => p.drawdownPct <= 0));
  assert.equal(points[2]!.drawdownPct.toFixed(1), '-50.0');
  assert.equal(points[3]!.drawdownPct, 0);
});

test('shareOfDaysBelowPeak counts correctly', () => {
  const series = daily([100, 40, 40, 100]);
  // Days 2 and 3 sit below 50% of the running peak of 100 -> 2 of 4 = 50%.
  assert.equal(shareOfDaysBelowPeak(series, 0.5), 50);
});

test('annualisedVolatilityPct is zero for a flat series and positive for a noisy one', () => {
  const flat = daily(Array.from({ length: 200 }, () => 100));
  assert.equal(annualisedVolatilityPct(flat), 0);
  const noisy = daily(Array.from({ length: 200 }, (_, i) => (i % 2 === 0 ? 100 : 130)));
  assert.ok(annualisedVolatilityPct(noisy) > 100);
});

test('rollingReturns returns one entry per bar beyond the window', () => {
  const series = geometric(100, 500, 0.001);
  const returns = rollingReturns(series, 365);
  assert.equal(returns.length, 500 - 365);
  assert.ok(returns.every((r) => Number.isFinite(r.returnPct)));
});

test('histogram bins every value and preserves the total count', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const bins = histogram(values, 5);
  assert.equal(bins.length, 5);
  assert.equal(
    bins.reduce((sum, bin) => sum + bin.count, 0),
    values.length,
  );
});

test('histogram handles a single repeated value', () => {
  const bins = histogram([5, 5, 5], 4);
  assert.equal(bins.length, 1);
  assert.equal(bins[0]!.count, 3);
});

test('xirr recovers a known simple rate', () => {
  const rate = xirr([
    { date: '2020-01-01', amountInr: -1_000 },
    { date: '2020-12-31', amountInr: 1_100 },
  ]);
  assert.ok(rate !== null);
  assert.ok(Math.abs(rate * 100 - 10.06) < 0.5, `got ${rate * 100}`);
});

test('xirr returns null when cashflows are one-directional', () => {
  assert.equal(xirr([{ date: '2020-01-01', amountInr: -1_000 }]), null);
  assert.equal(xirr([{ date: '2020-01-01', amountInr: 1_000 }, { date: '2021-01-01', amountInr: 1_000 }]), null);
});

test('simulateDca on a flat price returns exactly the money invested', () => {
  const series = daily(Array.from({ length: 400 }, () => 1_000));
  const result = simulateDca(series, { amountInr: 5_000 });
  assert.equal(result.investedInr, 5_000 * result.contributions.length);
  assert.ok(Math.abs(result.valueInr - result.investedInr) < 0.01);
  assert.equal(result.multiple.toFixed(4), '1.0000');
  assert.ok(result.xirrPct !== null && Math.abs(result.xirrPct) < 0.5);
});

test('simulateDca contributes once per month, not once per bar', () => {
  const series = daily(Array.from({ length: 365 }, () => 1_000), '2020-01-01');
  const result = simulateDca(series, { amountInr: 1_000 });
  assert.equal(result.contributions.length, 12);
  assert.equal(result.investedInr, 12_000);
});

test('simulateDca respects the start date', () => {
  const series = daily(Array.from({ length: 365 }, () => 1_000), '2020-01-01');
  const result = simulateDca(series, { amountInr: 1_000, startDate: '2020-07-01' });
  assert.equal(result.contributions.length, 6);
  assert.equal(result.contributions[0]!.date, '2020-07-01');
});

test('simulateDca returns an empty result for degenerate input', () => {
  const series = daily([100, 110]);
  assert.equal(simulateDca(series, { amountInr: 0 }).investedInr, 0);
  assert.equal(simulateDca([], { amountInr: 100 }).valueInr, 0);
  assert.equal(simulateDca(series, { amountInr: 100, startDate: '2099-01-01' }).valueInr, 0);
});

test('simulateLumpSum tracks a simple doubling', () => {
  const series = daily([100, 200], '2020-01-01');
  const result = simulateLumpSum(series, 10_000);
  assert.equal(result.valueInr, 20_000);
  assert.equal(result.multiple, 2);
});

test('normaliseTo100 rebases to 100 at the first bar', () => {
  const series = daily([50, 100, 25]);
  const rebased = normaliseTo100(series);
  assert.deepEqual(rebased.map((p) => p[1]), [100, 200, 50]);
});

test('monthlyReturns compares month ends', () => {
  const series: Series = [
    ['2020-01-15', 100],
    ['2020-01-31', 110],
    ['2020-02-29', 121],
  ];
  const returns = monthlyReturns(series);
  assert.equal(returns.length, 1);
  assert.ok(Math.abs(returns[0]!.returnPct - 10) < 0.001);
});

test('holdVsChurn: churning is never better than holding when every month gains', () => {
  const series = geometric(100, 400, 0.002);
  const result = holdVsChurn(series, 1_00_000);
  assert.ok(result.hold.netInr > result.churn.netInr, 'churn should lose to hold under the loss set-off ban');
  assert.ok(result.churn.taxInr > 0);
  assert.equal(result.taxedMonths + result.losingMonths, result.months);
});

test('holdVsChurn on a flat series produces no tax', () => {
  const series = daily(Array.from({ length: 200 }, () => 100));
  const result = holdVsChurn(series, 1_00_000);
  assert.equal(result.hold.taxInr, 0);
  assert.ok(result.churn.taxInr < 1);
});

test('metrics tolerate empty and single-point series', () => {
  const empty: Series = [];
  const single = daily([100]);
  assert.equal(spanYears(empty), 0);
  assert.equal(cagrPct(empty), 0);
  assert.equal(annualisedVolatilityPct(empty), 0);
  assert.equal(maxDrawdown(empty).drawdownPct, 0);
  assert.equal(rollingReturns(empty, 10).length, 0);
  assert.equal(spanYears(single), 0);
  assert.equal(maxDrawdown(single).drawdownPct, 0);
});
