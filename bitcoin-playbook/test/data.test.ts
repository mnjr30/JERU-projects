import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { loadHistory, parseHistory, DataError } from '../src/data/load.ts';
import { annualisedVolatilityPct, cagrPct, maxDrawdown, spanYears } from '../src/domain/metrics.ts';

const DATA_FILE = fileURLToPath(new URL('../src/data/btc-history.json', import.meta.url));

test('the bundled history file loads and passes validation', async () => {
  const history = await loadHistory(DATA_FILE);
  assert.ok(history.fetchedAt.length > 0);
  assert.ok(history.labelConvention.includes('UTC'));
  for (const key of ['BTC', 'NIFTY50', 'GOLD_ETF'] as const) {
    const asset = history.assets[key];
    assert.ok(asset.series.length > 1_000, `${key} has only ${asset.series.length} bars`);
    assert.ok(asset.source.endpoint.startsWith('https://'), `${key} source must be https`);
  }
});

test('every series is ascending, unique-dated and strictly positive', async () => {
  const history = await loadHistory(DATA_FILE);
  for (const [key, asset] of Object.entries(history.assets)) {
    let previous = '';
    for (const [date, price] of asset.series) {
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(date), `${key}: bad date ${date}`);
      assert.ok(date > previous, `${key}: ${date} is not after ${previous}`);
      assert.ok(Number.isFinite(price) && price > 0, `${key}: bad price ${price} on ${date}`);
      previous = date;
    }
  }
});

test('the Bitcoin series is contiguous daily (it trades 24/7)', async () => {
  const history = await loadHistory(DATA_FILE);
  const series = history.assets.BTC.series;
  const gaps: string[] = [];
  for (let i = 1; i < series.length; i += 1) {
    const previous = Date.parse(`${series[i - 1]![0]}T00:00:00Z`);
    const current = Date.parse(`${series[i]![0]}T00:00:00Z`);
    const days = Math.round((current - previous) / 86_400_000);
    if (days !== 1) gaps.push(`${series[i - 1]![0]} -> ${series[i]![0]} (${days} days)`);
  }
  assert.deepEqual(gaps.slice(0, 5), [], `unexpected gaps in the daily series: ${gaps.length}`);
});

test('the exchange-traded benchmarks have a plausible number of trading days', async () => {
  const history = await loadHistory(DATA_FILE);
  for (const key of ['NIFTY50', 'GOLD_ETF'] as const) {
    const asset = history.assets[key];
    const perYear = asset.stats.observationsPerYear;
    assert.ok(perYear > 230 && perYear < 260, `${key} has ${perYear} observations per year`);
  }
});

test('stored statistics agree with the metrics module recomputed from the series', async () => {
  const history = await loadHistory(DATA_FILE);
  for (const [key, asset] of Object.entries(history.assets)) {
    const years = spanYears(asset.series);
    assert.ok(
      Math.abs(years - asset.stats.years) < 0.02,
      `${key}: stored years ${asset.stats.years} vs recomputed ${years.toFixed(2)}`,
    );
    assert.ok(
      Math.abs(cagrPct(asset.series) - asset.stats.cagrPct) < 0.15,
      `${key}: stored CAGR ${asset.stats.cagrPct} vs recomputed ${cagrPct(asset.series).toFixed(2)}`,
    );
    assert.ok(
      Math.abs(annualisedVolatilityPct(asset.series) - asset.stats.annualVolPct) < 0.6,
      `${key}: stored volatility ${asset.stats.annualVolPct} vs recomputed ${annualisedVolatilityPct(asset.series).toFixed(2)}`,
    );
    assert.ok(
      Math.abs(maxDrawdown(asset.series).drawdownPct - asset.stats.maxDrawdownPct) < 0.15,
      `${key}: stored max drawdown ${asset.stats.maxDrawdownPct} vs recomputed ${maxDrawdown(asset.series).drawdownPct.toFixed(2)}`,
    );
  }
});

test('Bitcoin is genuinely riskier than both benchmarks over the same window', async () => {
  const history = await loadHistory(DATA_FILE);
  const btcVol = annualisedVolatilityPct(history.assets.BTC.series);
  const niftyVol = annualisedVolatilityPct(history.assets.NIFTY50.series);
  const goldVol = annualisedVolatilityPct(history.assets.GOLD_ETF.series);
  assert.ok(btcVol > niftyVol * 2, `BTC vol ${btcVol.toFixed(1)} should dwarf Nifty ${niftyVol.toFixed(1)}`);
  assert.ok(btcVol > goldVol * 2, `BTC vol ${btcVol.toFixed(1)} should dwarf gold ${goldVol.toFixed(1)}`);
  assert.ok(maxDrawdown(history.assets.BTC.series).drawdownPct < maxDrawdown(history.assets.NIFTY50.series).drawdownPct);
});

test('the cross-provider validation is recorded and credible', async () => {
  const history = await loadHistory(DATA_FILE);
  const check = history.validation.crossCheck;
  assert.ok(check.offsetCorrected.overlappingDays > 300);
  assert.ok(
    check.offsetCorrected.meanAbsDiffPct < 0.5,
    `offset-corrected disagreement should be small, got ${check.offsetCorrected.meanAbsDiffPct}%`,
  );
  assert.ok(check.interpretation.length > 40);
});

test('corrupt prices are rejected at load time', () => {
  const base = {
    fetchedAt: '2026-01-01T00:00:00.000Z',
    labelConvention: 'test',
    validation: { crossCheck: { name: 'x', offsetCorrected: {}, interpretation: 'test' } },
    assets: {},
  };
  const asset = (series: unknown) => ({
    label: 'x',
    unit: 'INR',
    source: { name: 'a', symbol: 'b', endpoint: 'https://x', granularity: 'c' },
    stats: {
      bars: 1,
      years: 1,
      from: '2020-01-01',
      to: '2020-01-01',
      first: 1,
      last: 1,
      ath: 1,
      athDate: '2020-01-01',
      pctBelowAth: 0,
      cagrPct: 0,
      annualVolPct: 0,
      observationsPerYear: 365,
      maxDrawdownPct: 0,
      maxDrawdownFrom: '2020-01-01',
      maxDrawdownTo: '2020-01-01',
      maxDrawdownDays: 0,
    },
    series,
  });

  const make = (series: unknown) => ({
    ...base,
    assets: { BTC: asset(series), NIFTY50: asset([[ '2020-01-01', 1 ]]), GOLD_ETF: asset([['2020-01-01', 1]]) },
  });

  assert.doesNotThrow(() => parseHistory(make([['2020-01-01', 1], ['2020-01-02', 2]])));
  assert.throws(() => parseHistory(make([['not-a-date', 1]])), DataError);
  assert.throws(() => parseHistory(make([['2020-01-01', -5]])), DataError);
  assert.throws(() => parseHistory(make([['2020-01-01', Number.NaN]])), DataError);
  assert.throws(() => parseHistory(make([['2020-01-02', 1], ['2020-01-01', 2]])), DataError);
  assert.throws(() => parseHistory(make([])), DataError);
  assert.throws(() => parseHistory({}), DataError);
});

test('a missing data file produces an actionable error', async () => {
  await assert.rejects(
    () => loadHistory('/nonexistent/path/btc-history.json'),
    (error: unknown) => error instanceof DataError && /refresh-data/.test((error as Error).message),
  );
});
