/**
 * Explanatory diagrams. Same SVG primitives, no charting library: these are
 * layout drawings (boxes, arrows, rungs) rather than data plots, and they carry
 * the advice in a form that survives being read on a phone.
 */

import { escapeText, svgDocument } from './svg.ts';

export interface Diagram {
  readonly svg: string;
  readonly caption: string;
}

let arrowSequence = 0;

function arrowDefs(): { readonly id: string; readonly defs: string } {
  const id = `arrow-${(arrowSequence += 1)}`;
  return {
    id,
    defs: `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="c-arrow-head" /></marker></defs>`,
  };
}

function box(options: {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly subtitle?: string;
  readonly className?: string;
  readonly value?: string;
}): string {
  const { x, y, width, height, title, subtitle, className = '', value } = options;
  const centreX = x + width / 2;
  const parts = [
    `<rect class="c-node ${className}" x="${x}" y="${y}" width="${width}" height="${height}" rx="8" />`,
    `<text class="c-node-title" x="${centreX}" y="${y + (subtitle ? 22 : height / 2 + 5)}" text-anchor="middle">${escapeText(title)}</text>`,
  ];
  if (subtitle) {
    parts.push(
      `<text class="c-node-sub" x="${centreX}" y="${y + 40}" text-anchor="middle">${escapeText(subtitle)}</text>`,
    );
  }
  if (value) {
    parts.push(
      `<text class="c-node-value" x="${centreX}" y="${y + height - 12}" text-anchor="middle">${escapeText(value)}</text>`,
    );
  }
  return parts.join('');
}

function arrow(options: {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly label?: string;
  readonly dashed?: boolean;
}): string {
  const { id, x1, y1, x2, y2, label, dashed } = options;
  const parts = [
    `<line class="c-edge" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#${id})"${dashed ? ' stroke-dasharray="4 4"' : ''} />`,
  ];
  if (label) {
    parts.push(
      `<text class="c-edge-label" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 5}" text-anchor="middle">${escapeText(label)}</text>`,
    );
  }
  return parts.join('');
}

/**
 * The order of operations. Bitcoin is step five, not step one — for a salaried
 * investor the earlier rungs protect the ability to hold through a drawdown.
 */
export function priorityLadder(width = 880, height = 420): Diagram {
  const rungs = [
    { title: '1 · Six months of expenses in cash', sub: 'Protects you from being a forced seller', tone: 'c-node-base' },
    { title: '2 · Health cover and term insurance', sub: 'A hospital bill is the real portfolio risk', tone: 'c-node-base' },
    { title: '3 · Clear credit-card and personal-loan debt', sub: 'Nothing you can buy beats 36-42% interest', tone: 'c-node-base' },
    { title: '4 · Index equity SIP, automated', sub: 'The core holding that does the heavy lifting', tone: 'c-node-core' },
    { title: '5 · Bitcoin sleeve, 1-5% of net worth', sub: 'Money you could lose entirely and still be fine', tone: 'c-node-btc' },
    { title: '6 · A written rule for adding more', sub: 'Decide the limit when calm, not after a rally', tone: 'c-node-rule' },
  ];
  const rowHeight = 60;
  const gap = 8;
  const top = 20;

  const rows = rungs
    .map((rung, index) => {
      const y = top + index * (rowHeight + gap);
      return box({
        x: 20,
        y,
        width: width - 40,
        height: rowHeight,
        title: rung.title,
        subtitle: rung.sub,
        className: rung.tone,
      });
    })
    .join('');

  return {
    svg: svgDocument({
      width,
      height,
      title: 'The order of operations before buying Bitcoin',
      desc: 'A six-rung ladder: emergency fund, insurance, debt, index investing, then a small Bitcoin sleeve, then a written rule.',
      children: rows,
    }),
    caption:
      'Work down the ladder, not up it. Rungs 1-3 exist so that a 60% drawdown in rung 5 never forces you to sell at the bottom.',
  };
}

/** Custody options, from most convenient to most self-sovereign. */
export function securityLadder(width = 880, height = 300): Diagram {
  const levels = [
    { title: 'Exchange, SMS 2FA', sub: 'Weakest · SIM-swap exposed', value: 'Avoid', tone: 'c-node-risk' },
    { title: 'Exchange, app 2FA', sub: 'Fine for small, active amounts', value: 'Under ₹50,000', tone: 'c-node-mid' },
    { title: 'Hot wallet on phone', sub: 'Keys are yours, device is online', value: '₹50,000-2,00,000', tone: 'c-node-mid' },
    { title: 'Hardware wallet, seed offline', sub: 'Keys never touch the internet', value: 'Above ₹2,00,000', tone: 'c-node-safe' },
  ];
  const boxWidth = (width - 40 - 3 * 12) / 4;
  const boxes = levels
    .map((level, index) =>
      box({
        x: 20 + index * (boxWidth + 12),
        y: 40,
        width: boxWidth,
        height: 180,
        title: level.title,
        subtitle: level.sub,
        value: level.value,
        className: level.tone,
      }),
    )
    .join('');

  const arrowId = arrowDefs();
  return {
    svg: svgDocument({
      width,
      height,
      title: 'Custody options from convenient to self-sovereign',
      desc: 'Four custody levels: exchange with SMS two-factor, exchange with app two-factor, a hot wallet, and a hardware wallet with an offline seed phrase.',
      children:
        arrowId.defs +
        boxes +
        `<text class="c-diagram-caption" x="20" y="20">Less control</text>` +
        `<text class="c-diagram-caption" x="${width - 20}" y="20" text-anchor="end">More control</text>` +
        `<text class="c-diagram-caption" x="20" y="${height - 12}">"Not your keys, not your coins" — an exchange balance is a claim on a company, not a holding you control.</text>`,
    }),
    caption:
      'Move up a rung as the amount grows. The usual trigger to leave an exchange is ₹25,000-50,000, and the usual trigger for hardware is when losing the balance would actually hurt.',
  };
}

/** When self-custody is the right answer, and when it is not. */
export function custodyDecisionTree(width = 880, height = 380): Diagram {
  const arrowId = arrowDefs();
  const leftX = 20;
  const midX = 330;
  const rightX = 620;

  const nodes = [
    box({ x: leftX, y: 150, width: 240, height: 80, title: 'Do you hold more', subtitle: 'than ₹25,000-50,000?', className: 'c-node-question' }),
    box({ x: midX, y: 40, width: 230, height: 80, title: 'Can you store a seed', subtitle: 'phrase somewhere safe?', className: 'c-node-question' }),
    box({ x: midX, y: 250, width: 230, height: 80, title: 'Exchange custody', subtitle: 'App 2FA, strong password', className: 'c-node-mid' }),
    box({ x: rightX, y: 40, width: 240, height: 80, title: 'Hardware wallet', subtitle: 'Seed offline, test restore', className: 'c-node-safe' }),
    box({ x: rightX, y: 250, width: 240, height: 80, title: 'Hot wallet now,', subtitle: 'hardware before it grows', className: 'c-node-mid' }),
  ].join('');

  const edges = [
    arrow({ id: arrowId.id, x1: 260, y1: 175, x2: midX, y2: 85, label: 'Yes' }),
    arrow({ id: arrowId.id, x1: 260, y1: 205, x2: midX, y2: 285, label: 'No' }),
    arrow({ id: arrowId.id, x1: 560, y1: 70, x2: rightX, y2: 80, label: 'Yes' }),
    arrow({ id: arrowId.id, x1: 560, y1: 100, x2: rightX, y2: 280, label: 'No' }),
  ].join('');

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Should you move Bitcoin off the exchange',
      desc: 'Decision tree: if you hold more than about fifty thousand rupees and can store a seed phrase safely, use a hardware wallet; otherwise keep a small balance on an exchange or use a hot wallet.',
      children: arrowId.defs + edges + nodes,
    }),
    caption:
      'Self-custody moves the risk from the exchange to you. Only take that step if you will genuinely do the boring parts: write the seed down offline, never photograph it, and test a restore before you need it.',
  };
}

/** Where the money, the tax and the paperwork actually happen. */
export function transactionFlow(width = 880, height = 300): Diagram {
  const arrowId = arrowDefs();
  const nodes = [
    box({ x: 20, y: 90, width: 180, height: 100, title: 'Your bank or UPI', subtitle: 'Never a borrowed account', className: 'c-node-base' }),
    box({ x: 250, y: 90, width: 190, height: 100, title: 'FIU-IND registered', subtitle: 'exchange · KYC in your name', className: 'c-node-base' }),
    box({ x: 490, y: 90, width: 170, height: 100, title: 'Your own wallet', subtitle: 'Network fee applies', className: 'c-node-safe' }),
    box({ x: 710, y: 90, width: 150, height: 100, title: 'Sale', subtitle: '1% TDS on value', className: 'c-node-tax' }),
  ].join('');

  const edges = [
    arrow({ id: arrowId.id, x1: 200, y1: 140, x2: 250, y2: 140 }),
    arrow({ id: arrowId.id, x1: 440, y1: 140, x2: 490, y2: 140, label: 'withdraw' }),
    arrow({ id: arrowId.id, x1: 660, y1: 140, x2: 710, y2: 140, label: 'when you decide' }),
  ].join('');

  return {
    svg: svgDocument({
      width,
      height,
      title: 'How money, custody and tax move through a Bitcoin purchase',
      desc: 'Funds move from your bank to a registered exchange, to your own wallet, and back to a sale where one percent TDS applies and a thirty percent tax is computed on the gain.',
      children:
        arrowId.defs +
        edges +
        nodes +
        `<text class="c-diagram-caption" x="20" y="40">Every rupee leaves a bank trail. Keep it clean: same name on the bank account, the exchange account and the PAN.</text>` +
        `<text class="c-diagram-caption" x="20" y="240">Selling is the taxable event, and crypto-to-crypto swaps count as a sale too.</text>` +
        `<text class="c-diagram-caption" x="20" y="262">Report every transfer in Schedule VDA of ITR-2 (or ITR-3 for business income) — including the ones that lost money.</text>`,
    }),
    caption:
      'The paperwork is not optional and it is not hard if you keep records from day one. Exchange statements plus your own wallet addresses are enough for Schedule VDA.',
  };
}

/**
 * Supply schedule. Subsidy figures are the actual protocol values; the next
 * halving is expected in 2028 on the fixed ~210,000-block schedule.
 */
export function halvingTimeline(width = 880, height = 300): Diagram {
  const points = [
    { year: 2009, subsidy: 50, note: 'Genesis' },
    { year: 2012, subsidy: 25, note: 'Halving 1' },
    { year: 2016, subsidy: 12.5, note: 'Halving 2' },
    { year: 2020, subsidy: 6.25, note: 'Halving 3' },
    { year: 2024, subsidy: 3.125, note: 'Halving 4' },
    { year: 2028, subsidy: 1.5625, note: 'Expected' },
  ];
  const left = 60;
  const right = width - 40;
  const baseline = 210;
  const step = (right - left) / (points.length - 1);
  const maxBar = 140;
  // Place the caption above the tallest bar's value label, so the two can never
  // collide no matter how the subsidy figures change.
  const tallestLabelY = baseline - maxBar - 8;
  const captionY = Math.max(20, tallestLabelY - 30);

  const bars = points
    .map((point, index) => {
      const x = left + index * step;
      // Linear scale: the collapse in issuance IS the story, so it must not be
      // flattened. A 3px floor keeps the smallest bars from vanishing entirely.
      const barHeight = Math.max(3, (point.subsidy / 50) * maxBar);
      const isFuture = point.year >= 2028;
      return [
        `<rect class="c-bar ${isFuture ? 'c-bar-future' : 'c-bar-total'}" x="${x - 26}" y="${baseline - barHeight}" width="52" height="${barHeight.toFixed(1)}" rx="3" />`,
        `<text class="c-bar-value" x="${x}" y="${baseline - barHeight - 8}" text-anchor="middle">${point.subsidy} BTC</text>`,
        `<text class="c-tick-label" x="${x}" y="${baseline + 18}" text-anchor="middle">${point.year}</text>`,
        `<text class="c-node-sub" x="${x}" y="${baseline + 36}" text-anchor="middle">${escapeText(point.note)}</text>`,
      ].join('');
    })
    .join('');

  return {
    svg: svgDocument({
      width,
      height,
      title: 'Bitcoin new supply per block after each halving',
      desc: 'The block subsidy fell from 50 BTC in 2009 to 3.125 BTC in 2024 and is expected to fall again in 2028.',
      children:
        `<line class="c-zero" x1="${left - 30}" y1="${baseline}" x2="${right + 30}" y2="${baseline}" />` +
        bars +
        `<text class="c-diagram-caption" x="${left - 30}" y="${captionY}">New bitcoin issued per block, halving roughly every four years until the 21 million cap is reached.</text>`,
    }),
    caption:
      'Supply is on a fixed, published schedule — the opposite of a central bank. That is a genuine property of the asset, and it is also why so much of the price story gets told through halving dates.',
  };
}

/** What a Bitcoin transaction actually is, for someone who has only used UPI. */
export function walletKeyDiagram(width = 880, height = 260): Diagram {
  const arrowId = arrowDefs();
  return {
    svg: svgDocument({
      width,
      height,
      title: 'A wallet holds keys, not coins',
      desc: 'The blockchain holds the balances; your wallet holds the private key that authorises spending them. Lose the key and the coins are unrecoverable.',
      children:
        arrowId.defs +
        box({ x: 20, y: 80, width: 240, height: 100, title: 'Public address', subtitle: 'Share freely · like an account number', className: 'c-node-safe' }) +
        box({ x: 320, y: 80, width: 240, height: 100, title: 'Private key / seed', subtitle: 'Never share · full control', className: 'c-node-risk' }) +
        box({ x: 620, y: 80, width: 240, height: 100, title: 'The blockchain', subtitle: 'Records the balance', className: 'c-node-base' }) +
        arrow({ id: arrowId.id, x1: 260, y1: 130, x2: 320, y2: 130, label: 'unlocks' }) +
        arrow({ id: arrowId.id, x1: 560, y1: 130, x2: 620, y2: 130, label: 'authorises' }) +
        `<text class="c-diagram-caption" x="20" y="40">There is no password reset and no support line. Whoever holds the seed phrase holds the coins.</text>` +
        `<text class="c-diagram-caption" x="20" y="225">No one legitimate will ever ask for your seed phrase. Not an exchange, not support, not a "validation" page.</text>`,
    }),
    caption:
      'This is the one idea that separates people who keep their bitcoin from people who lose it. Write the seed on paper or steel, store it offline, and treat any request for it as theft.',
  };
}
