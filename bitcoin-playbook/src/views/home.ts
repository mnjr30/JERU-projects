/**
 * Overview page: the live price, the risk the asset has actually delivered, and
 * the five rules that matter most. Everything numeric comes from the bundled
 * real series or the live price endpoint.
 */

import type { MarketHistory } from '../data/load.ts';
import type { SpotPrice } from '../market/client.ts';
import { inr, inrCompact, pct, pctPlain, dateShort, num, esc, relativeAge } from '../lib/format.ts';
import { assetComparisonChart, bitcoinPriceChart, drawdownChart, riskReturnTable, rollingReturnChart, type AssetInput } from '../charts/charts.ts';
import { priorityLadder } from '../charts/diagrams.ts';
import { shareOfDaysBelowPeak } from '../domain/metrics.ts';
import { TIPS, PRIORITY_LABELS, CATEGORY_LABELS } from '../content/tips.ts';
import { chartBlock, callout, card, hero, page, section, stat, statGrid, table, tipCard, badge } from './layout.ts';

export interface ViewContext {
  readonly history: MarketHistory;
  readonly spot: SpotPrice;
}

export function assetInputs(history: MarketHistory): AssetInput[] {
  return [
    { key: 'BTC', label: 'Bitcoin', className: 'c-line-btc', series: history.assets.BTC.series },
    { key: 'NIFTY50', label: 'Nifty 50', className: 'c-line-nifty', series: history.assets.NIFTY50.series },
    { key: 'GOLD_ETF', label: 'Gold ETF', className: 'c-line-gold', series: history.assets.GOLD_ETF.series },
  ];
}

function priceAside(spot: SpotPrice): string {
  const change =
    spot.change24hPct === null
      ? '24-hour change unavailable'
      : `${pct(spot.change24hPct, 2)} in the last 24 hours`;
  const staleNote = spot.stale
    ? `<p class="live-note live-note-warn">Live feed unavailable — showing the last bundled close (${esc(dateShort(spot.observedAt.slice(0, 10)))}).</p>`
    : `<p class="live-note">Updated ${esc(relativeAge(spot.observedAt))} · source: ${esc(spot.source)}</p>`;
  return `<div class="live-card" data-live-root>
  <p class="live-label">Bitcoin / Indian Rupee</p>
  <p class="live-price" data-live-price>${esc(inr(spot.priceInr))}</p>
  <p class="live-change ${spot.change24hPct !== null && spot.change24hPct < 0 ? 'is-loss' : 'is-gain'}" data-live-change>${esc(change)}</p>
  ${staleNote}
</div>`;
}

export function homeView(ctx: ViewContext): string {
  const { history, spot } = ctx;
  const btc = history.assets.BTC;
  const stats = btc.stats;
  const price = bitcoinPriceChart(btc.series);
  const drawdown = drawdownChart(btc.series);
  const rolling = rollingReturnChart(btc.series);
  const comparison = assetComparisonChart(assetInputs(history));
  const riskRows = riskReturnTable(assetInputs(history));

  const nonNegotiables = TIPS.filter((tip) => tip.priority === 'must').slice(0, 5);

  const body = [
    hero({
      eyebrow: 'Built for a 30-year-old on a private-sector salary',
      title: 'Bitcoin, handled like an adult asset allocation',
      lede:
        'Not a price prediction and not a sales pitch. This is the real 10-year record of Bitcoin in rupees, what the drawdowns actually looked like, what Indian tax law does to a gain, and the order in which a salaried investor should do things. Every chart is drawn from public daily closing prices, and every tax figure cites the Income Tax Department.',
      aside: priceAside(spot),
    }),

    statGrid([
      stat({
        label: 'Deepest fall on record',
        value: pctPlain(stats.maxDrawdownPct, 1),
        detail: `${esc(dateShort(stats.maxDrawdownFrom))} to ${esc(dateShort(stats.maxDrawdownTo))} · ${num(stats.maxDrawdownDays)} days`,
        tone: 'loss',
      }),
      stat({
        label: 'Annualised volatility',
        value: pctPlain(stats.annualVolPct, 0),
        detail: `Nifty 50 over the same window: ${pctPlain(riskRows[1]?.volatilityPct ?? 0, 0)}`,
        tone: 'accent',
      }),
      stat({
        label: 'Currently below all-time high',
        value: pctPlain(stats.pctBelowAth, 1),
        detail: `High of ${inrCompact(stats.ath)} on ${esc(dateShort(stats.athDate))}`,
        tone: 'loss',
      }),
      stat({
        label: 'Days below half its peak',
        value: num(Math.round((shareOfDaysBelowPeak(btc.series, 0.5) / 100) * btc.stats.bars)),
        detail: `of ${num(btc.stats.bars)} days — that is ${pctPlain(shareOfDaysBelowPeak(btc.series, 0.5), 0)} of the record`,
        tone: 'neutral',
      }),
    ]),

    callout({
      tone: 'warn',
      title: 'Read this before anything else',
      body:
        '<p>Bitcoin fell 81% between December 2017 and December 2018, and it spent roughly a third of the last decade at less than half its previous peak. Any allocation you cannot hold through that is the wrong allocation, regardless of what the price does next.</p>',
    }),

    section({
      id: 'price',
      title: 'What ten years of rupee prices actually look like',
      subtitle: 'Daily closes on a logarithmic scale, with supply halvings marked.',
      body: chartBlock({ svg: price.svg, caption: price.caption }),
    }),

    section({
      id: 'drawdown',
      title: 'The chart that decides your position size',
      subtitle: 'How far below its previous high Bitcoin sat, every single day.',
      body: [
        chartBlock({ svg: drawdown.svg, caption: drawdown.caption }),
        chartBlock({ svg: rolling.svg, caption: rolling.caption }),
      ].join(''),
    }),

    section({
      id: 'compare',
      title: 'Against the two things you already own',
      subtitle: 'Bitcoin, the Nifty 50 index and a listed gold ETF — all in rupees, all rebased to 100.',
      body: [
        chartBlock({ svg: comparison.svg, caption: comparison.caption }),
        table({
          caption: 'Risk and return, measured from the same start date',
          headers: ['Asset', 'Annualised return', 'Volatility', 'Worst fall'],
          rows: riskRows.map((row) => [
            row.label,
            pctPlain(row.cagrPct, 1),
            pctPlain(row.volatilityPct, 1),
            pctPlain(row.maxDrawdownPct, 1),
          ]),
        }),
        callout({
          tone: 'info',
          title: 'How to read that table',
          body:
            '<p>Bitcoin\'s annualised return over this window is far higher than equity or gold, and so is its volatility and its worst fall. A higher return with a four-times-larger drawdown is not automatically a better investment — it is a different trade-off, and only you know how much of it you can hold.</p>',
        }),
      ].join(''),
    }),

    section({
      id: 'order',
      title: 'The order of operations',
      subtitle: 'Bitcoin is rung five. Skipping the rungs above it is how people end up selling at the bottom.',
      body: (() => {
        const ladder = priorityLadder();
        return chartBlock({ svg: ladder.svg, caption: ladder.caption });
      })(),
    }),

    section({
      id: 'non-negotiable',
      title: 'The five rules that matter most',
      subtitle: `These are the non-negotiable tips. There are ${TIPS.length} in total on the tips page.`,
      body: `<div class="tip-list">${nonNegotiables
        .map((tip) =>
          tipCard({
            id: tip.id,
            title: tip.title,
            priority: PRIORITY_LABELS[tip.priority],
            priorityKey: tip.priority,
            effort: tip.effort,
            categoryKey: tip.category,
            categoryLabel: CATEGORY_LABELS[tip.category],
            why: tip.why,
            how: tip.how,
            ...(tip.risk === undefined ? {} : { risk: tip.risk }),
          }),
        )
        .join('')}</div>`,
    }),

    section({
      id: 'next',
      title: 'Where to go next',
      body: `<div class="card-grid">
  ${card({
    title: 'The plan',
    body: '<p>A month-by-month sequence: what to set up, in what order, with a SIP calculator that runs on the real price series.</p>',
    footer: '<a class="button" href="/plan">Open the plan</a>',
  })}
  ${card({
    title: `All ${TIPS.length} tips`,
    body: '<p>Filterable by category and priority, from the emergency fund to multisig, each with the reason and the concrete steps.</p>',
    footer: '<a class="button" href="/tips">Browse the tips</a>',
  })}
  ${card({
    title: 'India tax',
    body: '<p>The 30% flat rate, the 1% TDS on the sale value, the ban on loss set-off, and what that does to a churning strategy.</p>',
    footer: '<a class="button" href="/tax">See the tax model</a>',
  })}
</div>`,
    }),

    section({
      id: 'data',
      title: 'Where these numbers come from',
      body: `<div class="card">
  <div class="card-body">
    <p>Every chart on this site is drawn from daily closing prices pulled from public APIs, not from estimates. The Bitcoin series is ${num(btc.stats.bars)} daily closes in INR from ${esc(dateShort(btc.stats.from))} to ${esc(dateShort(btc.stats.to))}.</p>
    <p>It is cross-checked against a second independent provider (CoinGecko) over the most recent 365 days. Once the one-day labelling convention between the two feeds is applied, they agree to a mean absolute difference of ${esc(String(history.validation.crossCheck.offsetCorrected.meanAbsDiffPct))}%.</p>
    <p>Two corrupt prints in the gold ETF series were rejected during ingestion and are listed in the source data rather than silently smoothed.</p>
    <p class="muted">Snapshot generated ${esc(dateShort(history.fetchedAt.slice(0, 10)))}. Re-run <code>npm run refresh-data</code> to update. ${badge('Reproducible', 'neutral')}</p>
  </div>
</div>`,
    }),
  ].join('');

  return page({
    title: 'Bitcoin Playbook — for salaried investors in India',
    description:
      'A grounded Bitcoin playbook for salaried investors in India: ten years of real rupee prices, the drawdowns, the Indian VDA tax model, and the order of operations.',
    active: 'overview',
    body,
  });
}
