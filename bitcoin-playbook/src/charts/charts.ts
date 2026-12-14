/**
 * Data charts, built from the real ingested series.
 *
 * Each builder returns SVG plus a caption, so the view layer cannot accidentally
 * render a chart without stating what it shows or where the numbers came from.
 */

import { inrCompact, pctPlain, dateShort } from '../lib/format.ts';
import {
  annualisedVolatilityPct,
  cagrPct,
  drawdownSeries,
  holdVsChurn,
  maxDrawdown,
  normaliseTo100,
  rollingReturns,
  shareOfDaysBelowPeak,
  simulateDca,
  type Series,
} from '../domain/metrics.ts';
import { effectiveVdaRatePct, tdsOnConsideration, vdaTaxOn, type TaxRegime } from '../domain/tax.ts';
import {
  areaMark,
  axisTicks,
  barChart,
  donutChart,
  downsampleExtrema,
  frame,
  gridLines,
  lineMark,
  markerLine,
  plot,
  pointMark,
  svgDocument,
  waterfallChart,
  type Point,
  type WaterfallColumn,
} from './svg.ts';

export interface Chart {
  readonly svg: string;
  readonly caption: string;
}

/** Bitcoin supply halvings that fall inside the data window (real, dated). */
export const HALVINGS: readonly { readonly date: string; readonly note: string }[] = [
  { date: '2016-07-09', note: 'Halving 2' },
  { date: '2020-05-11', note: 'Halving 3' },
  { date: '2024-04-20', note: 'Halving 4' },
];

function timeTicks(
  fromIso: string,
  toIso: string,
  maxTicks: number,
): { value: number; label: string }[] {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  const years: number[] = [];
  for (let y = new Date(from).getUTCFullYear() + 1; y <= new Date(to).getUTCFullYear(); y += 1) {
    years.push(y);
  }
  const step = Math.max(1, Math.ceil(years.length / maxTicks));
  return years
    .filter((_, index) => index % step === 0)
    .map((year) => ({ value: Date.parse(`${year}-01-01T00:00:00Z`), label: String(year) }));
}

function timeLayout(
  series: Series,
  options: { width: number; height: number; yDomain: [number, number]; log?: boolean; maxXTicks?: number; yFormat: (v: number) => string },
) {
  const first = series[0];
  const lastBar = series[series.length - 1];
  if (!first || !lastBar) throw new RangeError('cannot lay out an empty series');
  const from = Date.parse(`${first[0]}T00:00:00Z`);
  const to = Date.parse(`${lastBar[0]}T00:00:00Z`);
  const ticks = timeTicks(first[0], lastBar[0], options.maxXTicks ?? 6);
  const layout = plot({
    width: options.width,
    height: options.height,
    margin: { top: 18, right: 18, bottom: 30, left: 62 },
    xDomain: [from, to],
    yDomain: options.yDomain,
    ...(options.log === true ? { yScale: 'log' as const } : {}),
    xTickValues: ticks.map((t) => t.value),
    xFormat: (ms) => {
      const match = ticks.find((t) => t.value === ms);
      return match ? match.label : String(new Date(ms).getUTCFullYear());
    },
    yFormat: options.yFormat,
  });
  return layout;
}

/** Long-run price on a log scale, with halvings and the all-time high marked. */
export function bitcoinPriceChart(series: Series, width = 880, height = 340): Chart {
  const values = series.map((p) => p[1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const layout = timeLayout(series, {
    width,
    height,
    yDomain: [min * 0.75, max * 1.35],
    log: true,
    maxXTicks: 7,
    yFormat: (v) => inrCompact(v),
  });

  const points: Point[] = downsampleExtrema(
    series.map(([date, value]) => [layout.x(Date.parse(`${date}T00:00:00Z`)), layout.y(value)] as const),
    1000,
  );

  const markers = HALVINGS.filter((h) => h.date >= series[0]![0] && h.date <= series[series.length - 1]![0])
    .map((h) => markerLine(layout.x(Date.parse(`${h.date}T00:00:00Z`)), layout.plot.y, layout.plot.y + layout.plot.height, h.note))
    .join('');

  const athIndex = values.indexOf(max);
  const athBar = series[athIndex]!;
  const ath = pointMark(layout.x(Date.parse(`${athBar[0]}T00:00:00Z`)), layout.y(max), `ATH ${inrCompact(max)}`);

  const lastBar = series[series.length - 1]!;
  const current = pointMark(
    layout.x(Date.parse(`${lastBar[0]}T00:00:00Z`)),
    layout.y(lastBar[1]),
    inrCompact(lastBar[1]),
    'c-point-current',
    'end',
  );

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Bitcoin price in rupees, daily close, log scale',
      desc: `Daily closing price of Bitcoin in INR from ${dateShort(series[0]![0])} to ${dateShort(lastBar[0])} on a logarithmic scale, with supply halvings and the all-time high marked.`,
      children: gridLines(layout) + frame(layout) + markers + areaMark(points, layout.plot.y + layout.plot.height) + lineMark(points) + ath + current + axisTicks(layout),
    }),
    caption: `Real daily closes, ${dateShort(series[0]![0])} to ${dateShort(lastBar[0])}. Log scale, so equal vertical distances are equal percentage moves.`,
  };
}

/** Underwater curve: how far below the previous peak the price sits each day. */
export function drawdownChart(series: Series, width = 880, height = 260): Chart {
  const points = drawdownSeries(series);
  const worst = maxDrawdown(series);
  const layout = timeLayout(series, {
    width,
    height,
    yDomain: [Math.min(worst.drawdownPct * 1.15, -5), 0],
    maxXTicks: 7,
    yFormat: (v) => pctPlain(v, 0),
  });

  const path: Point[] = downsampleExtrema(
    points.map((p) => [layout.x(Date.parse(`${p.date}T00:00:00Z`)), layout.y(p.drawdownPct)] as const),
    1000,
  );

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Bitcoin drawdown from previous all-time high',
      desc: `Percentage decline from the highest price reached so far, ${dateShort(series[0]![0])} to ${dateShort(series[series.length - 1]![0])}. The deepest decline was ${worst.drawdownPct.toFixed(1)} percent.`,
      children:
        gridLines(layout) +
        frame(layout) +
        areaMark(path, layout.plot.y, 'c-area-loss') +
        lineMark(path, 'c-line-loss') +
        axisTicks(layout),
    }),
    caption: `Deepest decline: ${worst.drawdownPct.toFixed(1)}% from ${dateShort(worst.peakDate)} to ${dateShort(worst.troughDate)} — ${worst.days} days. Bitcoin spent ${shareOfDaysBelowPeak(series, 0.5).toFixed(0)}% of all days at less than half its previous peak.`,
  };
}

/** Trailing 12-month return, which is how most people actually experience risk. */
export function rollingReturnChart(series: Series, width = 880, height = 280): Chart {
  const window = 365;
  const returns = rollingReturns(series, window);
  const values = returns.map((r) => r.returnPct);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const layout = timeLayout(series, {
    width,
    height,
    yDomain: [min * 1.1, max * 1.1],
    maxXTicks: 7,
    yFormat: (v) => `${v.toFixed(0)}%`,
  });

  const path: Point[] = downsampleExtrema(
    returns.map((r) => [layout.x(Date.parse(`${r.date}T00:00:00Z`)), layout.y(r.returnPct)] as const),
    1000,
  );
  const zeroY = layout.y(0);
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const negativeShare = (values.filter((v) => v < 0).length / Math.max(values.length, 1)) * 100;

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Bitcoin trailing twelve month return',
      desc: `Rolling one-year return of Bitcoin, sampled daily. Worst ${min.toFixed(0)} percent, best ${max.toFixed(0)} percent, median ${median.toFixed(0)} percent.`,
      children:
        gridLines(layout) +
        frame(layout) +
        `<line class="c-zero" x1="${layout.plot.x}" y1="${zeroY}" x2="${layout.plot.x + layout.plot.width}" y2="${zeroY}" />` +
        lineMark(path) +
        axisTicks(layout),
    }),
    caption: `Across ${values.length.toLocaleString('en-IN')} overlapping one-year windows: worst ${pctPlain(min, 0)}, median ${pctPlain(median, 0)}, best ${pctPlain(max, 0)}. ${negativeShare.toFixed(0)}% of those windows were losses.`,
  };
}

export interface AssetInput {
  readonly key: string;
  readonly label: string;
  readonly className: string;
  readonly series: Series;
}

/** Rebased comparison of Bitcoin, Nifty 50 and gold — all in rupees. */
export function assetComparisonChart(assets: readonly AssetInput[], width = 880, height = 340): Chart {
  const prepared = assets
    .map((asset) => ({ ...asset, series: normaliseTo100(asset.series).filter((p) => p[0] >= '2016-12-12') }))
    .filter((asset) => asset.series.length > 1);
  const anchor = prepared[0];
  if (!anchor) throw new RangeError('asset comparison needs at least one series');

  const allValues = prepared.flatMap((a) => a.series.map((p) => p[1]));
  const first = anchor.series[0]!;
  const lastBar = anchor.series[anchor.series.length - 1]!;
  const layout = timeLayout(anchor.series, {
    width,
    height,
    yDomain: [Math.min(...allValues) * 0.8, Math.max(...allValues) * 1.25],
    log: true,
    maxXTicks: 7,
    yFormat: (v) => `${v.toFixed(0)}`,
  });

  const lines = prepared
    .map((asset) => {
      const points: Point[] = downsampleExtrema(
        asset.series.map(([date, value]) => [layout.x(Date.parse(`${date}T00:00:00Z`)), layout.y(value)] as const),
        900,
      );
      return lineMark(points, `c-line ${asset.className}`, 2);
    })
    .join('');

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Bitcoin compared with Nifty 50 and gold, all rebased to 100',
      desc: `Three Indian-rupee investments rebased to 100 on ${dateShort(first[0])}: Bitcoin, the Nifty 50 index, and a listed gold ETF.`,
      children: gridLines(layout) + frame(layout) + lines + axisTicks(layout),
    }),
    caption: `All three rebased to 100 on ${dateShort(first[0])} and measured to ${dateShort(lastBar[0])}. Bitcoin's line is far steeper and far more jagged: that jaggedness is the point.`,
  };
}

export interface RiskReturnRow {
  readonly label: string;
  readonly className: string;
  readonly cagrPct: number;
  readonly volatilityPct: number;
  readonly maxDrawdownPct: number;
}

export function riskReturnTable(assets: readonly AssetInput[]): RiskReturnRow[] {
  return assets.map((asset) => ({
    label: asset.label,
    className: asset.className,
    cagrPct: cagrPct(asset.series),
    volatilityPct: annualisedVolatilityPct(asset.series),
    maxDrawdownPct: maxDrawdown(asset.series).drawdownPct,
  }));
}

/** Growth of a monthly SIP into Bitcoin, against cumulative money invested. */
export function dcaGrowthChart(
  series: Series,
  monthlyInr: number,
  startDate: string,
  width = 880,
  height = 320,
): Chart & { readonly dca: ReturnType<typeof simulateDca> } {
  const dca = simulateDca(series, { amountInr: monthlyInr, startDate });
  const window = series.filter((p) => p[0] >= (dca.curve[0]?.date ?? startDate));
  const layout = timeLayout(window.length > 1 ? window : series, {
    width,
    height,
    yDomain: [0, Math.max(dca.valueInr, dca.investedInr) * 1.12],
    maxXTicks: 7,
    yFormat: (v) => inrCompact(v),
  });

  const valuePoints: Point[] = downsampleExtrema(
    dca.curve.map((p) => [layout.x(Date.parse(`${p.date}T00:00:00Z`)), layout.y(p.valueInr)] as const),
    900,
  );
  const investedPoints: Point[] = downsampleExtrema(
    dca.curve.map((p) => [layout.x(Date.parse(`${p.date}T00:00:00Z`)), layout.y(p.investedInr)] as const),
    900,
  );

  const xirr = dca.xirrPct === null ? 'not computable' : pctPlain(dca.xirrPct, 1);

  return {
    svg: svgDocument({
      width,
      height,
      title: `Growth of a ${inrCompact(monthlyInr)} monthly Bitcoin investment`,
      desc: `Portfolio value against cumulative contributions for a monthly investment of ${monthlyInr} rupees starting ${dateShort(startDate)}.`,
      children:
        gridLines(layout) +
        frame(layout) +
        areaMark(valuePoints, layout.plot.y + layout.plot.height, 'c-area-gain') +
        lineMark(investedPoints, 'c-line-invested', 1.6) +
        lineMark(valuePoints, 'c-line', 2) +
        axisTicks(layout),
    }),
    caption: `Invested ${inrCompact(dca.investedInr)} over ${dca.contributions.length} monthly purchases; worth ${inrCompact(dca.valueInr)} at the last close (${dca.multiple.toFixed(2)}x). Money-weighted return ${xirr}. The flat dashed line is money you put in.`,
    dca,
  };
}

/** Same monthly amount, different start dates: sequence risk, in one picture. */
export function startDateChart(series: Series, monthlyInr: number, width = 720, height = 300): Chart {
  const starts = ['2016-12-01', '2019-01-01', '2021-11-01', '2024-01-01', '2025-10-01'];
  const results = starts.map((start) => {
    const dca = simulateDca(series, { amountInr: monthlyInr, startDate: start });
    return {
      label: start.slice(0, 4) === '2016' ? 'Dec 2016' : `${start.slice(0, 4)}`,
      value: dca.xirrPct ?? 0,
      className: (dca.xirrPct ?? 0) >= 0 ? 'c-bar-gain' : 'c-bar-loss',
      multiple: dca.multiple,
      invested: dca.investedInr,
      worth: dca.valueInr,
    };
  });

  return {
    svg: barChart({
      width,
      height,
      data: results.map((r) => ({ label: r.label, value: r.value, className: r.className })),
      format: (v) => `${v.toFixed(0)}%`,
      title: 'Money-weighted return by start date for the same monthly amount',
      desc: `Annualised money-weighted return of a ${monthlyInr} rupee monthly Bitcoin investment begun on different dates.`,
    }),
    caption: `The same ${inrCompact(monthlyInr)} a month produces wildly different outcomes depending on when you started: ${results
      .map((r) => `${r.label} ${r.multiple.toFixed(2)}x`)
      .join(', ')}. Returns shown are annualised (XIRR).`,
  };
}

/** Allocation of a monthly surplus: the 1-5% rule made concrete. */
export function allocationDonut(btcPct: number, size = 240): Chart {
  const btc = Math.max(0, Math.min(btcPct, 50));
  const equity = (100 - btc) * 0.6;
  const debt = (100 - btc) * 0.25;
  const gold = (100 - btc) * 0.15;

  return {
    svg: donutChart({
      size,
      centreLabel: `${btc.toFixed(0)}%`,
      centreSub: 'Bitcoin',
      segments: [
        { label: 'Bitcoin', value: btc, className: 'c-arc-btc' },
        { label: 'Equity', value: equity, className: 'c-arc-equity' },
        { label: 'Debt', value: debt, className: 'c-arc-debt' },
        { label: 'Gold', value: gold, className: 'c-arc-gold' },
      ],
      title: 'Portfolio allocation with a small Bitcoin sleeve',
      desc: `A portfolio split with ${btc.toFixed(0)} percent Bitcoin and the remainder in equity, debt and gold.`,
    }),
    caption: `Bitcoin at ${btc.toFixed(0)}% of the portfolio. The other ${(100 - btc).toFixed(0)}% is ordinary Indian investing — equity ${equity.toFixed(0)}%, debt ${debt.toFixed(0)}%, gold ${gold.toFixed(0)}%.`,
  };
}

/** Gain to tax to net, including surcharge and cess, as a readable waterfall. */
export function taxWaterfall(gainInr: number, totalIncomeInr: number, regime: TaxRegime, width = 720, height = 300): Chart {
  const breakdown = vdaTaxOn(gainInr, totalIncomeInr, regime);
  const afterBase = gainInr - breakdown.baseTaxInr;
  const afterSurcharge = afterBase - breakdown.surchargeInr;

  const columns: WaterfallColumn[] = [
    { label: 'Gross gain', from: 0, to: gainInr, labelValue: gainInr, className: 'c-bar-total', isTotal: true },
    { label: '30% tax', from: gainInr, to: afterBase, labelValue: breakdown.baseTaxInr, className: 'c-bar-loss', isTotal: false },
    {
      label: `Surcharge ${breakdown.surchargeRatePct.toFixed(0)}%`,
      from: afterBase,
      to: afterSurcharge,
      labelValue: breakdown.surchargeInr,
      className: 'c-bar-loss',
      isTotal: false,
    },
    {
      label: 'Cess 4%',
      from: afterSurcharge,
      to: breakdown.netGainInr,
      labelValue: breakdown.cessInr,
      className: 'c-bar-loss',
      isTotal: false,
    },
    { label: 'You keep', from: 0, to: breakdown.netGainInr, labelValue: breakdown.netGainInr, className: 'c-bar-gain', isTotal: true },
  ];

  return {
    svg: waterfallChart({
      width,
      height,
      columns,
      format: (v) => inrCompact(Math.abs(v)),
      title: 'Where a realised Bitcoin gain goes',
      desc: `A realised gain of ${gainInr} rupees taxed at 30 percent plus surcharge and cess, showing the amount retained.`,
    }),
    caption: `On a ${inrCompact(gainInr)} realised gain with total income of ${inrCompact(totalIncomeInr)}, tax is ${inrCompact(breakdown.totalTaxInr)} (${breakdown.effectiveRatePct.toFixed(2)}% of the gain) and you keep ${inrCompact(breakdown.netGainInr)}.`,
  };
}

/** Effective rate ladder — the same 30% headline costs very different amounts. */
export function effectiveRateChart(regime: TaxRegime = 'new', width = 720, height = 280): Chart {
  const bands = [20_00_000, 60_00_000, 1_20_00_000, 3_00_00_000, 6_00_00_000];
  const data = bands.map((income) => ({
    label: inrCompact(income),
    value: effectiveVdaRatePct(income, regime),
    className: 'c-bar-tax',
  }));
  return {
    svg: barChart({
      width,
      height,
      data,
      format: (v) => `${v.toFixed(2)}%`,
      title: 'Effective tax rate on a Bitcoin gain by total income',
      desc: 'Effective rate on a realised Bitcoin gain once surcharge and cess are included, for a resident individual.',
    }),
    caption: `The headline is 30%, but surcharge and cess make it 31.2% for most salaried investors and up to ${effectiveVdaRatePct(6_00_00_000, regime).toFixed(2)}% at the top. Surcharge depends on your total income, not on the size of the crypto gain.`,
  };
}

/** TDS is charged on the sale value, so thin gains are disproportionately hit. */
export function tdsDragChart(width = 720, height = 280): Chart {
  const gainRates = [1, 2, 5, 10, 25, 50];
  const consideration = 1_00_000;
  const data = gainRates.map((rate) => {
    const gain = (consideration * rate) / 100;
    const tds = tdsOnConsideration(consideration + gain);
    return {
      label: `${rate}% gain`,
      value: gain > 0 ? (tds / gain) * 100 : 0,
      className: 'c-bar-tax',
    };
  });
  return {
    svg: barChart({
      width,
      height,
      data,
      format: (v) => `${v.toFixed(0)}%`,
      title: 'TDS as a share of the gain, by gain size',
      desc: 'One percent TDS is charged on the sale value, so on a thin gain it consumes a large share of the profit.',
    }),
    caption: `On a ₹1,00,000 position, 1% TDS on the sale value eats a fifth of a 5% gain and the whole of a 1% gain. It is credited against your final tax, but the cash leaves your account at the moment of sale.`,
  };
}

/** Hold vs churn, using Bitcoin's real monthly returns. */
export function holdVsChurnChart(series: Series, startingInr: number, width = 720, height = 300): Chart {
  const result = holdVsChurn(series, startingInr);
  const data = [
    { label: 'Hold and sell once', value: result.hold.netInr, className: 'c-bar-gain' },
    { label: 'Sell every month', value: result.churn.netInr, className: 'c-bar-loss' },
  ];
  return {
    svg: barChart({
      width,
      height,
      data,
      format: (v) => inrCompact(v),
      title: 'After-tax outcome of holding versus churning',
      desc: `Net of tax outcome for ${startingInr} rupees held to the end versus realised every month, using Bitcoin's actual monthly returns.`,
    }),
    caption: `Started with ${inrCompact(startingInr)}. Holding and selling once ends at ${inrCompact(result.hold.netInr)} after tax; realising every month ends at ${inrCompact(result.churn.netInr)}. Over ${result.months} months the churner paid tax in ${result.taxedMonths} winning months and got no relief in ${result.losingMonths} losing ones, because VDA losses can never be set off.`,
  };
}

export { effectiveVdaRatePct };
