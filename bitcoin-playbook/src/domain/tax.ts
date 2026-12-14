/**
 * India's VDA (crypto) tax model, as verified for FY 2026-27 / AY 2027-28.
 *
 * Structure of the regime (all figures verified against incometaxindia.gov.in
 * and the Income-tax Act, 2025 as effective 1 April 2026):
 *
 *   - Income from the transfer of a VDA is taxed at a flat 30%, irrespective of
 *     the taxpayer's slab. Originally s.115BBH of the 1961 Act; from 1 Apr 2026
 *     it sits in s.194 (Table, Sl. No. 4) of the Income-tax Act, 2025.
 *   - The ONLY deduction allowed is the cost of acquisition. Brokerage, exchange
 *     fees, gas fees and interest are not deductible.
 *   - VDA losses can never be set off against other income, against other VDA
 *     gains, or carried forward. A loss is reported as nil in Schedule VDA.
 *   - Surcharge applies on top as for "any other income" (VDA income is not
 *     s.111A/112/112A income, so it does not get the 15% surcharge cap).
 *   - Health and education cess of 4% applies on income tax including surcharge.
 *   - 1% TDS applies to the CONSIDERATION (sale value), not the gain, once the
 *     annual threshold is crossed: ₹50,000 for a "specified person" (an
 *     individual/HUF with no business income) and ₹10,000 for everyone else.
 *     s.194S of the 1961 Act through 31 Mar 2026, then s.393(1), Table Sl. No.
 *     8(vi) of the 2025 Act. The rate and thresholds carried over unchanged.
 *   - Budget 2026-27 left the 30% rate, the 1% TDS and the loss set-off
 *     restriction untouched.
 *
 * What this module deliberately does NOT model, because doing it wrong would be
 * worse than not doing it:
 *   - marginal relief at surcharge thresholds;
 *   - allocation of surcharge between income heads when the taxpayer has salary
 *     and capital gains (the surcharge rate is applied to the VDA tax component,
 *     which is the correct allocation but ignores threshold interactions);
 *   - advance-tax interest under s.234B/234C;
 *   - anything other than an individual resident taxpayer.
 * Every surface that renders these numbers carries that caveat.
 */

export const VDA_TAX_RATE = 0.3;
export const CESS_RATE = 0.04;
export const TDS_RATE = 0.01;

/** No TDS below this annual consideration for an individual/HUF without business income. */
export const TDS_THRESHOLD_SPECIFIED_INR = 50_000;
/** No TDS below this annual consideration for other payers. */
export const TDS_THRESHOLD_OTHER_INR = 10_000;

export type TaxRegime = 'new' | 'old';

export interface SurchargeSlab {
  readonly aboveInr: number;
  readonly rate: number;
}

/**
 * Surcharge on "any other income" for an individual.
 * The new regime (s.115BAC) caps the top rate at 25%; the old regime retains 37%.
 */
export const SURCHARGE_SLABS: Readonly<Record<TaxRegime, readonly SurchargeSlab[]>> = {
  new: [
    { aboveInr: 50_00_000, rate: 0.1 },
    { aboveInr: 1_00_00_000, rate: 0.15 },
    { aboveInr: 2_00_00_000, rate: 0.25 },
    { aboveInr: 5_00_00_000, rate: 0.25 },
  ],
  old: [
    { aboveInr: 50_00_000, rate: 0.1 },
    { aboveInr: 1_00_00_000, rate: 0.15 },
    { aboveInr: 2_00_00_000, rate: 0.25 },
    { aboveInr: 5_00_00_000, rate: 0.37 },
  ],
};

export function surchargeRateFor(totalIncomeInr: number, regime: TaxRegime): number {
  if (!Number.isFinite(totalIncomeInr) || totalIncomeInr <= 50_00_000) return 0;
  let rate = 0;
  for (const slab of SURCHARGE_SLABS[regime]) {
    if (totalIncomeInr > slab.aboveInr) rate = slab.rate;
  }
  return rate;
}

export interface VdaTaxBreakdown {
  readonly gainInr: number;
  readonly baseTaxInr: number;
  readonly surchargeRatePct: number;
  readonly surchargeInr: number;
  readonly cessInr: number;
  readonly totalTaxInr: number;
  readonly netGainInr: number;
  readonly effectiveRatePct: number;
}

/**
 * Tax on a realised VDA gain for an individual resident.
 * A loss produces zero tax — and zero relief, because set-off is denied.
 */
export function vdaTaxOn(
  gainInr: number,
  totalIncomeInr: number,
  regime: TaxRegime = 'new',
): VdaTaxBreakdown {
  const gain = Number.isFinite(gainInr) && gainInr > 0 ? gainInr : 0;
  const baseTax = gain * VDA_TAX_RATE;
  const surchargeRate = surchargeRateFor(totalIncomeInr, regime);
  const surcharge = baseTax * surchargeRate;
  const cess = (baseTax + surcharge) * CESS_RATE;
  const totalTax = baseTax + surcharge + cess;
  return {
    gainInr: gain,
    baseTaxInr: baseTax,
    surchargeRatePct: surchargeRate * 100,
    surchargeInr: surcharge,
    cessInr: cess,
    totalTaxInr: totalTax,
    netGainInr: gain - totalTax,
    effectiveRatePct: gain > 0 ? (totalTax / gain) * 100 : 0,
  };
}

/** Effective rate on the gain at a given total income, ignoring the gain itself. */
export function effectiveVdaRatePct(totalIncomeInr: number, regime: TaxRegime = 'new'): number {
  const rate = surchargeRateFor(totalIncomeInr, regime);
  return VDA_TAX_RATE * (1 + rate) * (1 + CESS_RATE) * 100;
}

export type PayerType = 'specified' | 'other';

/**
 * TDS on the sale consideration — note the base is the full sale value, so a
 * thin gain can be entirely consumed by TDS at the point of sale (it is later
 * credited against the final liability or refunded, but it is real cash out).
 */
export function tdsOnConsideration(considerationInr: number, payer: PayerType = 'specified'): number {
  const threshold = payer === 'specified' ? TDS_THRESHOLD_SPECIFIED_INR : TDS_THRESHOLD_OTHER_INR;
  if (!Number.isFinite(considerationInr) || considerationInr <= threshold) return 0;
  return considerationInr * TDS_RATE;
}

/** TDS expressed as a share of the gain, to show how punishing it is on thin gains. */
export function tdsAsShareOfGainPct(considerationInr: number, gainInr: number, payer: PayerType = 'specified'): number {
  if (!Number.isFinite(gainInr) || gainInr <= 0) return 0;
  return (tdsOnConsideration(considerationInr, payer) / gainInr) * 100;
}

export interface SlabComparison {
  readonly vdaRatePct: number;
  readonly equityLtcgRatePct: number;
  readonly equityStcgRatePct: number;
  readonly debtFundSlabNote: string;
}

/**
 * The audience-relevant contrast: listed equity long-term gains are taxed at
 * 12.5% above the ₹1.25 lakh exemption, while a VDA gain of any size is 30%
 * with no exemption and no indexation.
 */
export const SLAB_COMPARISON: SlabComparison = {
  vdaRatePct: 31.2,
  equityLtcgRatePct: 12.5,
  equityStcgRatePct: 20,
  debtFundSlabNote: 'Gains on debt mutual funds bought after 1 Apr 2023 are taxed at the investor\'s slab rate.',
};
