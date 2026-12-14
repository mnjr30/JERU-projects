/**
 * India tax page. The interactive calculator is driven by constants serialised
 * out of `domain/tax.ts`, so the browser and the server can never disagree
 * about the rate.
 */

import type { MarketHistory } from '../data/load.ts';
import { esc, inr, inrCompact, num, pctPlain } from '../lib/format.ts';
import { effectiveRateChart, holdVsChurnChart, taxWaterfall, tdsDragChart } from '../charts/charts.ts';
import { TAX_DISCLAIMER, TAX_FACTS, TAX_FAQ } from '../content/tax-facts.ts';
import { SOURCES } from '../content/tips.ts';
import {
  CESS_RATE,
  SLAB_COMPARISON,
  SURCHARGE_SLABS,
  TDS_RATE,
  TDS_THRESHOLD_OTHER_INR,
  TDS_THRESHOLD_SPECIFIED_INR,
  VDA_TAX_RATE,
  effectiveVdaRatePct,
  surchargeRateFor,
  vdaTaxOn,
} from '../domain/tax.ts';
import { badge, callout, card, chartBlock, hero, page, section, stat, statGrid, table } from './layout.ts';

const EXAMPLE_GAIN = 5_00_000;
const EXAMPLE_INCOME = 18_00_000;

export function taxView(history: MarketHistory): string {
  const example = vdaTaxOn(EXAMPLE_GAIN, EXAMPLE_INCOME, 'new');
  const waterfall = taxWaterfall(EXAMPLE_GAIN, EXAMPLE_INCOME, 'new');
  const effective = effectiveRateChart('new');
  const tdsDrag = tdsDragChart();
  const churn = holdVsChurnChart(history.assets.BTC.series, 1_00_000);

  const sourceFor = (sourceId: string) => SOURCES.find((source) => source.id === sourceId);

  const dataScript = JSON.stringify({
    tax: {
      vdaRate: VDA_TAX_RATE,
      cessRate: CESS_RATE,
      tdsRate: TDS_RATE,
      tdsThresholdSpecifiedInr: TDS_THRESHOLD_SPECIFIED_INR,
      tdsThresholdOtherInr: TDS_THRESHOLD_OTHER_INR,
      surchargeSlabs: SURCHARGE_SLABS,
      equity: SLAB_COMPARISON,
    },
  });

  const body = [
    hero({
      eyebrow: 'Verified against the Income Tax Department',
      title: 'What Indian tax law does to a Bitcoin gain',
      lede:
        'A flat 30%, almost no deductions, no loss set-off, and 1% deducted at source on the sale value. These rules are unusual enough that most people get at least one of them wrong, so each one below is cited rather than paraphrased.',
    }),

    statGrid([
      stat({ label: 'Flat rate on the gain', value: pctPlain(VDA_TAX_RATE * 100, 0), detail: 'Whatever your salary slab', tone: 'accent' }),
      stat({ label: 'Effective rate for most filers', value: pctPlain(VDA_TAX_RATE * (1 + CESS_RATE) * 100, 1), detail: '30% plus 4% cess, no surcharge', tone: 'loss' }),
      stat({ label: 'TDS on the sale value', value: pctPlain(TDS_RATE * 100, 0), detail: `Above ${inrCompact(TDS_THRESHOLD_SPECIFIED_INR)} a year for an individual`, tone: 'accent' }),
      stat({ label: 'Loss set-off allowed', value: 'None', detail: 'Not against other income, not even carried forward', tone: 'loss' }),
    ]),

    callout({
      tone: 'warn',
      title: 'The rule people get wrong most often',
      body:
        '<p>You pay tax on each <em>winning</em> realisation and get nothing for the losing ones. A trader who makes ₹1,00,000 in one month and loses ₹1,00,000 the next owes 30% of the first month, with the loss simply discarded. Holding instead of churning is not just a style choice under this regime — it is a tax decision.</p>',
    }),

    section({
      id: 'facts',
      title: `The ${TAX_FACTS.length} rules that define the regime`,
      body: `<div class="card-grid">${TAX_FACTS.map((fact) => {
        const source = sourceFor(fact.sourceId);
        return card({
          title: fact.headline,
          body: `<p>${esc(fact.detail)}</p>`,
          ...(source === undefined
            ? {}
            : {
                footer: `<a class="source-link" href="${esc(source.url)}" rel="noopener noreferrer" target="_blank">${esc(source.publisher)}</a> ${badge(source.kind, 'neutral')}`,
              }),
        });
      }).join('')}</div>`,
    }),

    section({
      id: 'calculator',
      title: 'Work out your own number',
      subtitle: 'Change the gain and your total income; the rates are the published ones.',
      body: `<div class="calculator" data-tax-calculator>
  <div class="calculator-inputs">
    <label class="field">
      <span>Realised gain on Bitcoin (₹)</span>
      <input type="number" min="0" step="10000" value="${EXAMPLE_GAIN}" data-tax-gain />
      <input type="range" min="0" max="5000000" step="25000" value="${EXAMPLE_GAIN}" data-tax-gain-range aria-label="Realised gain slider" />
    </label>
    <label class="field">
      <span>Your total income for the year (₹)</span>
      <input type="number" min="0" step="50000" value="${EXAMPLE_INCOME}" data-tax-income />
    </label>
    <label class="field">
      <span>Tax regime</span>
      <select data-tax-regime>
        <option value="new" selected>New regime (surcharge capped at 25%)</option>
        <option value="old">Old regime (surcharge up to 37%)</option>
      </select>
    </label>
  </div>
  <div class="calculator-output" data-tax-output aria-live="polite">
    <p class="calculator-placeholder">Adjust the inputs to see the breakdown.</p>
  </div>
</div>`,
    }),

    section({
      id: 'waterfall',
      title: 'Where a realised gain goes',
      subtitle: `A ${inrCompact(EXAMPLE_GAIN)} gain with total income of ${inrCompact(EXAMPLE_INCOME)}.`,
      body: [
        chartBlock({ svg: waterfall.svg, caption: waterfall.caption }),
        table({
          caption: 'The same example, line by line',
          headers: ['Line', 'Amount'],
          rows: [
            ['Full value of consideration (illustrative)', inr(EXAMPLE_GAIN)],
            ['Less: cost of acquisition', 'Only this is deductible'],
            ['Taxable income from the transfer', inr(example.gainInr)],
            ['Tax at 30%', inr(example.baseTaxInr)],
            [`Surcharge at ${pctPlain(example.surchargeRatePct, 0)}`, inr(example.surchargeInr)],
            ['Health and education cess at 4%', inr(example.cessInr)],
            ['Total tax', inr(example.totalTaxInr)],
            ['Effective rate on the gain', pctPlain(example.effectiveRatePct, 2)],
            ['You keep', inr(example.netGainInr)],
          ],
        }),
      ].join(''),
    }),

    section({
      id: 'surcharge',
      title: 'The 30% headline is not always 30%',
      subtitle: 'Surcharge depends on your total income, so a small gain can carry a big rate.',
      body: [
        chartBlock({ svg: effective.svg, caption: effective.caption }),
        table({
          caption: 'Effective rate on a Bitcoin gain, by total income (new regime)',
          headers: ['Total income', 'Surcharge', 'Effective rate on the gain'],
          rows: [20_00_000, 60_00_000, 1_20_00_000, 3_00_00_000, 6_00_00_000].map((income) => {
            const surcharge = surchargeRateFor(income, 'new');
            return [
              inrCompact(income),
              surcharge === 0 ? 'Nil' : pctPlain(surcharge * 100, 0),
              pctPlain(effectiveVdaRatePct(income, 'new'), 2),
            ];
          }),
        }),
      ].join(''),
    }),

    section({
      id: 'tds',
      title: 'TDS is charged on the value you sell, not the profit you make',
      subtitle: 'On a thin gain, the deduction can consume most of the gain at the moment of sale.',
      body: chartBlock({ svg: tdsDrag.svg, caption: tdsDrag.caption }),
    }),

    section({
      id: 'churn',
      title: 'Why churning is expensive under this regime',
      subtitle: "Simulated on Bitcoin's actual monthly returns, because the loss set-off ban is the expensive part.",
      body: [
        chartBlock({ svg: churn.svg, caption: churn.caption }),
        callout({
          tone: 'info',
          title: 'What this simulation does and does not include',
          body:
            '<p>It applies 30% tax plus 4% cess to every positive monthly realisation and ignores losing months, which is exactly what the loss set-off ban does. It excludes brokerage, spread, TDS cash-flow timing, surcharge and marginal relief. It is an illustration of the rule, not a forecast.</p>',
        }),
      ].join(''),
    }),

    section({
      id: 'contrast',
      title: 'The contrast with what you already hold',
      body: table({
        headers: ['Asset', 'Holding period', 'Rate on the gain', 'Exemption', 'Loss set-off'],
        rows: [
          ['Listed equity / equity funds', 'Over 12 months', '12.5%', '₹1.25 lakh a year', 'Allowed against capital gains'],
          ['Listed equity / equity funds', '12 months or less', '20%', 'None', 'Allowed against capital gains'],
          ['Bitcoin and other VDAs', 'Any', '30% + cess', 'None', 'Never allowed'],
          ['Debt mutual funds (post Apr 2023)', 'Any', 'Slab rate', 'None', 'Allowed against capital gains'],
        ],
        caption: 'Equity rates per NISM for FY 2026-27; VDA rates per the Income Tax Department',
      }),
    }),

    section({
      id: 'faq',
      title: 'Questions that come up at filing time',
      body: `<div class="faq">${TAX_FAQ.map(
        (item) => `<details class="faq-item">
  <summary>${esc(item.question)}</summary>
  <div class="faq-answer"><p>${esc(item.answer)}</p>${
    item.sourceId && sourceFor(item.sourceId)
      ? `<p class="tip-source">Source: <a class="source-link" href="${esc(sourceFor(item.sourceId)!.url)}" rel="noopener noreferrer" target="_blank">${esc(sourceFor(item.sourceId)!.publisher)}</a></p>`
      : ''
  }</div>
</details>`,
      ).join('')}</div>`,
    }),

    callout({
      tone: 'danger',
      title: 'What this page does not model',
      body: `<p>${esc(TAX_DISCLAIMER)} Specifically, this model does not handle marginal relief at surcharge thresholds, allocation of surcharge between salary and capital gains, advance-tax interest under sections 234B and 234C, or any taxpayer other than a resident individual.</p><p class="muted">There are ${num(TAX_FACTS.length)} cited facts and ${num(TAX_FAQ.length)} answered questions on this page.</p>`,
    }),
  ].join('');

  return page({
    title: 'Bitcoin tax in India — Bitcoin Playbook',
    description:
      'How Indian tax law treats a Bitcoin gain: 30% flat rate, 1% TDS on the sale value, no loss set-off, Schedule VDA reporting, with an interactive calculator.',
    active: 'tax',
    body,
    dataScript,
  });
}
