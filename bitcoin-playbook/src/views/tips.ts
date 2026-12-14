/**
 * All-tips page. The filtering is client-side over markup that is already
 * server-rendered, so the page is fully readable and searchable with JavaScript
 * disabled; app.js only hides and shows what is already there.
 */

import { esc, num } from '../lib/format.ts';
import {
  CATEGORY_BLURBS,
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  SOURCES,
  TIPS,
  type TipCategory,
  type TipPriority,
} from '../content/tips.ts';
import { badge, callout, card, hero, page, section, tipCard } from './layout.ts';

const CATEGORY_ORDER: readonly TipCategory[] = [
  'foundation',
  'buying',
  'custody',
  'tax',
  'risk',
  'behaviour',
  'scams',
  'advanced',
];

const PRIORITY_ORDER: readonly TipPriority[] = ['must', 'strong', 'worthwhile'];

function sourceHtmlFor(sourceId: string | undefined): string | undefined {
  if (sourceId === undefined) return undefined;
  const source = SOURCES.find((s) => s.id === sourceId);
  if (!source) return undefined;
  return `<a class="source-link" href="${esc(source.url)}" rel="noopener noreferrer" target="_blank">${esc(source.label)} — ${esc(source.publisher)}</a>`;
}

export function tipsView(): string {
  const counts = CATEGORY_ORDER.map((category) => ({
    category,
    count: TIPS.filter((tip) => tip.category === category).length,
  }));

  const filterBar = `<div class="filters" data-filters>
  <div class="filter-row">
    <label class="field">
      <span>Search ${num(TIPS.length)} tips</span>
      <input type="search" data-filter-search placeholder="e.g. seed phrase, TDS, drawdown" autocomplete="off" />
    </label>
    <div class="filter-group" role="group" aria-label="Filter by priority">
      <button type="button" class="chip is-active" data-filter-priority="all">All priorities</button>
      ${PRIORITY_ORDER.map(
        (priority) =>
          `<button type="button" class="chip" data-filter-priority="${priority}">${esc(PRIORITY_LABELS[priority])}</button>`,
      ).join('')}
    </div>
  </div>
  <div class="filter-group filter-group-wrap" role="group" aria-label="Filter by category">
    <button type="button" class="chip is-active" data-filter-category="all">All categories</button>
    ${counts
      .map(
        ({ category, count }) =>
          `<button type="button" class="chip" data-filter-category="${category}">${esc(CATEGORY_LABELS[category])} <span class="chip-count">${count}</span></button>`,
      )
      .join('')}
  </div>
  <p class="filter-status" data-filter-status aria-live="polite">Showing all ${num(TIPS.length)} tips.</p>
</div>`;

  const groups = CATEGORY_ORDER.map((category) => {
    const tips = TIPS.filter((tip) => tip.category === category);
    return `<section class="tip-group" data-tip-group data-category="${category}" id="cat-${category}">
  <header class="tip-group-head">
    <h3>${esc(CATEGORY_LABELS[category])}</h3>
    <p>${esc(CATEGORY_BLURBS[category])}</p>
    <p class="tip-group-count">${tips.length} tip${tips.length === 1 ? '' : 's'}</p>
  </header>
  <div class="tip-list">
    ${tips
      .map((tip) => {
        const sourceHtml = sourceHtmlFor(tip.sourceId);
        return tipCard({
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
          ...(sourceHtml === undefined ? {} : { sourceHtml }),
        });
      })
      .join('')}
  </div>
</section>`;
  }).join('');

  const body = [
    hero({
      eyebrow: `${TIPS.length} tips · ${CATEGORY_ORDER.length} categories`,
      title: 'Every tip, with the reason attached',
      lede:
        'Advice without a reason is just noise, so each tip states why it matters, what to actually do, and — where it is real — what breaks if you skip it. The tax tips cite the Income Tax Department directly.',
    }),

    filterBar,

    callout({
      tone: 'danger',
      title: 'If you only remember one thing',
      body:
        '<p>No legitimate person, exchange, wallet vendor or support agent will ever ask for your seed phrase or private key. That request <em>is</em> the fraud. Everything else on this page is secondary to that one rule.</p>',
    }),

    groups,

    section({
      id: 'sources',
      title: 'Sources',
      subtitle: 'Primary sources are the government or the data provider itself.',
      body: card({
        body: `<ul class="source-list">${SOURCES.map(
          (source) =>
            `<li><a class="source-link" href="${esc(source.url)}" rel="noopener noreferrer" target="_blank">${esc(source.label)}</a> <span class="muted">— ${esc(source.publisher)}</span> ${badge(source.kind, 'neutral')}</li>`,
        ).join('')}</ul>`,
      }),
    }),
  ].join('');

  return page({
    title: 'All Bitcoin tips — Bitcoin Playbook',
    description:
      'Every Bitcoin tip in the playbook: foundations, buying cleanly in India, custody, Indian tax and compliance, risk, behaviour, fraud avoidance and advanced practice.',
    active: 'tips',
    body,
  });
}
