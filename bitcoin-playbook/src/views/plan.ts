/**
 * The plan: a concrete sequence for one reader — a 30-year-old on a private
 * company salary — plus a SIP calculator that runs entirely on the real daily
 * price series shipped with the site.
 */

import type { MarketHistory } from '../data/load.ts';
import { esc, inr, inrCompact, num, pctPlain, dateShort } from '../lib/format.ts';
import { allocationDonut, dcaGrowthChart, startDateChart } from '../charts/charts.ts';
import {
  custodyDecisionTree,
  halvingTimeline,
  priorityLadder,
  securityLadder,
  transactionFlow,
  walletKeyDiagram,
} from '../charts/diagrams.ts';
import { callout, card, chartBlock, hero, page, section, stat, statGrid, table } from './layout.ts';

const DEFAULT_MONTHLY = 5_000;

/** A concrete monthly surplus split, for a reader with roughly ₹40,000 spare. */
const MONTHLY_SPLIT: readonly { readonly bucket: string; readonly amount: number; readonly share: number; readonly note: string }[] = [
  { bucket: 'Index equity SIP', amount: 24_000, share: 60, note: 'The core. Automate it on salary day.' },
  { bucket: 'EPF / PPF / debt', amount: 8_000, share: 20, note: 'Stability, and the part you never touch.' },
  { bucket: 'Liquid fund top-up', amount: 4_000, share: 10, note: 'Keeps the emergency fund growing with expenses.' },
  { bucket: 'Gold ETF', amount: 2_000, share: 5, note: 'Optional, but a familiar hedge.' },
  { bucket: 'Bitcoin', amount: 2_000, share: 5, note: 'The satellite. Money you could lose entirely.' },
];

const FIRST_30_DAYS: readonly { readonly when: string; readonly what: readonly string[] }[] = [
  {
    when: 'Week 1',
    what: [
      'Write your maximum allocation as a percentage of net worth, and the reason, in one note.',
      'Check you have six months of expenses in cash. If not, this plan pauses here.',
      'Clear any credit-card balance before anything else.',
    ],
  },
  {
    when: 'Week 2',
    what: [
      'Open the equity index SIP and automate it for the day after salary credit.',
      'Pick one FIU-IND registered exchange and complete KYC in your own name with your own bank account.',
      'Turn on authenticator-app 2FA. Not SMS.',
    ],
  },
  {
    when: 'Week 3',
    what: [
      'Make the first small Bitcoin purchase — deliberately small, so the mechanics are boring.',
      'Set up the cost-basis spreadsheet with date, amount, quantity, price, exchange, fees.',
      'Read one guide on seed phrases end to end before you own anything worth protecting.',
    ],
  },
  {
    when: 'Week 4',
    what: [
      'Automate the monthly Bitcoin contribution for a date that is not salary day, so it does not compete with the index SIP.',
      'Write down what you will do during a 50% fall: keep buying the scheduled amount, and nothing else.',
      'Put a calendar reminder for a quarterly review, and one annual tax review before the advance-tax deadline.',
    ],
  },
];

export function planView(history: MarketHistory): string {
  const btc = history.assets.BTC;
  const defaultStart = '2021-01-01';
  const growth = dcaGrowthChart(btc.series, DEFAULT_MONTHLY, defaultStart);
  const starts = startDateChart(btc.series, DEFAULT_MONTHLY);
  const donut = allocationDonut(5);

  const ladder = priorityLadder();
  const custodyTree = custodyDecisionTree();
  const security = securityLadder();
  const flow = transactionFlow();
  const halving = halvingTimeline();
  const walletKeys = walletKeyDiagram();

  const dataScript = JSON.stringify({
    series: btc.series,
    defaultMonthly: DEFAULT_MONTHLY,
    defaultStart,
    lastDate: btc.stats.to,
    tax: { vdaRate: 0.3, cessRate: 0.04 },
  });

  const body = [
    hero({
      eyebrow: 'One reader, one sequence',
      title: 'The plan, in the order you should actually do it',
      lede:
        'This is written for one specific person: 30 years old, salaried at a private company, with a monthly surplus and no finance team. The sequence matters more than the picks — most of the damage in crypto comes from doing rung five before rungs one to four.',
    }),

    section({
      id: 'persona',
      title: 'What the plan assumes',
      body: `<div class="card-grid">
  ${card({
    title: 'The starting point',
    body: `<ul class="plain-list">
      <li>A monthly salary credit, and some surplus after expenses and EMIs.</li>
      <li>No professional advice, no accountant on retainer, files the return yourself.</li>
      <li>Already investing, or willing to, in an equity index SIP.</li>
      <li>An investing horizon of at least five years, ideally ten.</li>
    </ul>`,
  })}
  ${card({
    title: 'What it refuses to assume',
    body: `<ul class="plain-list">
      <li>That you can time the market.</li>
      <li>That bitcoin is going up.</li>
      <li>That you will have the discipline without a written rule.</li>
      <li>That a lender's timeline is survivable.</li>
    </ul>`,
  })}
</div>`,
    }),

    section({
      id: 'order',
      title: 'Step 1 — the ladder',
      subtitle: 'Rungs one to four come before any Bitcoin.',
      body: chartBlock({ svg: ladder.svg, caption: ladder.caption }),
    }),

    section({
      id: 'allocation',
      title: 'Step 2 — size the sleeve',
      subtitle: 'Bitcoin as a small percentage, with the rest in ordinary Indian investing.',
      body: `<div class="split">
  <div class="split-figure">${donut.svg}</div>
  <div class="split-text">
    ${callout({
      tone: 'info',
      title: 'Why 1-5% and not more',
      body: '<p>At 5%, an 80% drawdown costs you 4% of your net worth — painful but survivable. At 40%, the same drawdown costs a third of everything you own, and the probability that you sell at the bottom becomes very high. The percentage is a statement about your tolerance, not about the asset.</p>',
    })}
    <p class="muted">The donut shows a 5% Bitcoin sleeve with the remainder split equity, debt and gold in a conventional proportion.</p>
  </div>
</div>`,
    }),

    section({
      id: 'monthly',
      title: 'Step 3 — a monthly surplus, allocated',
      subtitle: 'An example for someone with roughly ₹40,000 spare each month.',
      body: table({
        caption: 'Monthly allocation example (₹40,000 surplus)',
        headers: ['Bucket', 'Amount', 'Share', 'Note'],
        rows: MONTHLY_SPLIT.map((row) => [row.bucket, inr(row.amount), `${row.share}%`, row.note]),
      }),
    }),

    section({
      id: 'calculator',
      title: 'Step 4 — check the arithmetic on real prices',
      subtitle: `Runs on the actual daily closes from ${dateShort(btc.stats.from)} to ${dateShort(btc.stats.to)}. Change the amount and the start date.`,
      body: `<div class="calculator" data-sip-calculator>
  <div class="calculator-inputs">
    <label class="field">
      <span>Monthly amount (₹)</span>
      <input type="number" min="500" step="500" value="${DEFAULT_MONTHLY}" data-sip-amount />
      <input type="range" min="500" max="50000" step="500" value="${DEFAULT_MONTHLY}" data-sip-range aria-label="Monthly amount slider" />
    </label>
    <label class="field">
      <span>Start date</span>
      <input type="date" min="${esc(btc.stats.from)}" max="${esc(btc.stats.to)}" value="${esc(defaultStart)}" data-sip-start />
    </label>
    <div class="calculator-presets" role="group" aria-label="Start date presets">
      <button type="button" class="chip" data-sip-preset="${esc(btc.stats.from)}">Since ${esc(btc.stats.from.slice(0, 4))}</button>
      <button type="button" class="chip" data-sip-preset="2019-01-01">2019</button>
      <button type="button" class="chip" data-sip-preset="2021-11-01">Nov 2021 peak</button>
      <button type="button" class="chip" data-sip-preset="2024-01-01">2024</button>
    </div>
  </div>
  <div class="calculator-output" data-sip-output aria-live="polite">
    <p class="calculator-placeholder">Adjust the inputs to see the result.</p>
  </div>
</div>`,
    }),

    section({
      id: 'growth',
      title: 'What that looked like from 2021',
      subtitle: 'Portfolio value against the money you put in.',
      body: chartBlock({ svg: growth.svg, caption: growth.caption }),
    }),

    section({
      id: 'sequence',
      title: 'Step 5 — accept that the start date decides a lot',
      subtitle: 'The same monthly amount, five different start dates, real returns.',
      body: [
        chartBlock({ svg: starts.svg, caption: starts.caption }),
        callout({
          tone: 'warn',
          title: 'The honest conclusion',
          body: '<p>Someone who started in January 2024 is currently below what they put in. Someone who started in 2019 is comfortably ahead. Neither of them did anything different — only the start date differed. If that outcome would break your plan, the position is too large.</p>',
        }),
      ].join(''),
    }),

    section({
      id: 'custody',
      title: 'Step 6 — decide where the coins live',
      subtitle: 'Custody is the step people skip, and it is where the irreversible losses happen.',
      body: [
        chartBlock({ svg: custodyTree.svg, caption: custodyTree.caption }),
        chartBlock({ svg: security.svg, caption: security.caption }),
        chartBlock({ svg: walletKeys.svg, caption: walletKeys.caption }),
      ].join(''),
    }),

    section({
      id: 'flow',
      title: 'Step 7 — understand the plumbing',
      subtitle: 'Where the money goes, and where the tax and the paperwork happen.',
      body: chartBlock({ svg: flow.svg, caption: flow.caption }),
    }),

    section({
      id: 'supply',
      title: 'Step 8 — know what you are actually holding',
      subtitle: 'The supply schedule is fixed and published, which is the whole point.',
      body: chartBlock({ svg: halving.svg, caption: halving.caption }),
    }),

    section({
      id: 'checklist',
      title: 'The first 30 days',
      body: `<div class="timeline">${FIRST_30_DAYS.map(
        (phase) => `<div class="timeline-item">
  <p class="timeline-when">${esc(phase.when)}</p>
  <ul class="plain-list">${phase.what.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
</div>`,
      ).join('')}</div>`,
    }),

    section({
      id: 'review',
      title: 'Then, forever: the review rhythm',
      body: statGrid([
        stat({ label: 'Monthly', value: 'Nothing', detail: 'Automation does the work. Do not check prices.', tone: 'neutral' }),
        stat({ label: 'Quarterly', value: 'Drift check', detail: 'Only rebalance if the sleeve left its band.', tone: 'neutral' }),
        stat({ label: 'Annually', value: 'Tax + thesis', detail: 'Advance tax on realised gains, and re-read your written reason.', tone: 'neutral' }),
        stat({ label: 'Never', value: 'Leverage', detail: 'No futures, no margin, no borrowed money.', tone: 'loss' }),
      ]),
    }),

    callout({
      tone: 'ok',
      title: 'The whole plan in one line',
      body: `<p>Fund the boring things first, size Bitcoin so a ${pctPlain(btc.stats.maxDrawdownPct, 0)} drawdown is an inconvenience, buy on a schedule you have automated, keep the keys yourself above ${inrCompact(50_000)}, and report every transfer in Schedule VDA.</p>`,
    }),
  ].join('');

  return page({
    title: 'The plan — Bitcoin Playbook',
    description:
      'A step-by-step Bitcoin plan for a 30-year-old salaried employee in India: order of operations, allocation, a SIP calculator on real prices, custody, and the first 30 days.',
    active: 'plan',
    body,
    dataScript,
    footerNote: `Calculator uses ${num(btc.stats.bars)} real daily closes.`,
  });
}
