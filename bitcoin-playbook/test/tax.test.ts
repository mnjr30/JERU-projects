import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CESS_RATE,
  TDS_RATE,
  TDS_THRESHOLD_OTHER_INR,
  TDS_THRESHOLD_SPECIFIED_INR,
  VDA_TAX_RATE,
  effectiveVdaRatePct,
  surchargeRateFor,
  tdsAsShareOfGainPct,
  tdsOnConsideration,
  vdaTaxOn,
} from '../src/domain/tax.ts';

test('a gain below the surcharge threshold is taxed at 31.2% effective', () => {
  const result = vdaTaxOn(1_00_000, 18_00_000, 'new');
  assert.equal(result.baseTaxInr, 30_000);
  assert.equal(result.surchargeInr, 0);
  assert.equal(result.cessInr, 1_200);
  assert.equal(result.totalTaxInr, 31_200);
  assert.equal(result.effectiveRatePct.toFixed(2), '31.20');
  assert.equal(result.netGainInr, 68_800);
});

test('surcharge bands follow total income, not the size of the gain', () => {
  assert.equal(surchargeRateFor(20_00_000, 'new'), 0);
  assert.equal(surchargeRateFor(50_00_000, 'new'), 0);
  assert.equal(surchargeRateFor(50_00_001, 'new'), 0.1);
  assert.equal(surchargeRateFor(1_20_00_000, 'new'), 0.15);
  assert.equal(surchargeRateFor(3_00_00_000, 'new'), 0.25);
  assert.equal(surchargeRateFor(6_00_00_000, 'new'), 0.25);
});

test('the old regime keeps the 37% top surcharge, the new regime caps at 25%', () => {
  assert.equal(surchargeRateFor(6_00_00_000, 'old'), 0.37);
  assert.equal(surchargeRateFor(6_00_00_000, 'new'), 0.25);
  const oldRegime = vdaTaxOn(1_00_000, 6_00_00_000, 'old');
  const newRegime = vdaTaxOn(1_00_000, 6_00_00_000, 'new');
  assert.ok(oldRegime.totalTaxInr > newRegime.totalTaxInr);
  assert.equal(oldRegime.effectiveRatePct.toFixed(2), (30 * 1.37 * 1.04).toFixed(2));
  assert.equal(newRegime.effectiveRatePct.toFixed(2), (30 * 1.25 * 1.04).toFixed(2));
});

test('surcharge is applied before cess', () => {
  const result = vdaTaxOn(1_00_000, 60_00_000, 'new');
  assert.equal(result.baseTaxInr, 30_000);
  assert.equal(result.surchargeInr, 3_000);
  assert.equal(result.cessInr, (30_000 + 3_000) * CESS_RATE);
  assert.equal(result.totalTaxInr, 34_320);
});

test('a loss produces no tax and no relief', () => {
  const result = vdaTaxOn(-50_000, 18_00_000, 'new');
  assert.equal(result.gainInr, 0);
  assert.equal(result.totalTaxInr, 0);
  assert.equal(result.netGainInr, 0);
});

test('non-finite gains are treated as no gain', () => {
  assert.equal(vdaTaxOn(Number.NaN, 10_00_000, 'new').totalTaxInr, 0);
  assert.equal(vdaTaxOn(Number.POSITIVE_INFINITY, 10_00_000, 'new').totalTaxInr, 0);
});

test('effective rate ladder matches the published multiples', () => {
  assert.equal(effectiveVdaRatePct(20_00_000, 'new').toFixed(2), '31.20');
  assert.equal(effectiveVdaRatePct(60_00_000, 'new').toFixed(2), '34.32');
  assert.equal(effectiveVdaRatePct(1_20_00_000, 'new').toFixed(2), '35.88');
  assert.equal(effectiveVdaRatePct(3_00_00_000, 'new').toFixed(2), '39.00');
});

test('TDS is charged on consideration above the specified-person threshold', () => {
  assert.equal(tdsOnConsideration(50_000, 'specified'), 0);
  assert.equal(tdsOnConsideration(50_001, 'specified'), 500.01);
  assert.equal(tdsOnConsideration(10_000, 'other'), 0);
  assert.equal(tdsOnConsideration(10_001, 'other'), 100.01);
  assert.equal(TDS_RATE, 0.01);
  assert.equal(TDS_THRESHOLD_SPECIFIED_INR, 50_000);
  assert.equal(TDS_THRESHOLD_OTHER_INR, 10_000);
});

test('TDS is on the sale value, so it can consume a thin gain entirely', () => {
  // Sell ₹1,00,000 worth after a 1% gain: TDS is ~1% of the value, ~= the gain.
  const share = tdsAsShareOfGainPct(1_00_000, 1_000, 'specified');
  assert.ok(share > 99 && share < 101, `expected ~100%, got ${share}`);
  // A 50% gain makes the same TDS trivial in comparison.
  const bigShare = tdsAsShareOfGainPct(1_00_000, 50_000, 'specified');
  assert.ok(bigShare > 1.9 && bigShare < 2.1, `expected ~2%, got ${bigShare}`);
});

test('TDS as a share of gain is zero when there is no gain', () => {
  assert.equal(tdsAsShareOfGainPct(1_00_000, 0, 'specified'), 0);
  assert.equal(tdsAsShareOfGainPct(1_00_000, -5_000, 'specified'), 0);
});

test('the headline rate is the documented 30%', () => {
  assert.equal(VDA_TAX_RATE, 0.3);
});
