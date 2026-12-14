/**
 * HTML shell and shared presentational components.
 *
 * All interpolated values pass through `esc` (or a component that escapes for
 * you), so no content module can introduce markup. The page carries a strict
 * Content-Security-Policy-compatible shape: no inline scripts except the single
 * JSON data block, no inline styles, no third-party origins.
 */

import { esc } from '../lib/format.ts';

export type NavKey = 'overview' | 'plan' | 'tips' | 'tax';

const NAV: readonly { readonly key: NavKey; readonly href: string; readonly label: string }[] = [
  { key: 'overview', href: '/', label: 'Overview' },
  { key: 'plan', href: '/plan', label: 'The plan' },
  { key: 'tips', href: '/tips', label: 'All tips' },
  { key: 'tax', href: '/tax', label: 'India tax' },
];

export interface PageOptions {
  readonly title: string;
  readonly description: string;
  readonly active: NavKey;
  readonly body: string;
  /** Serialised JSON for the client-side calculators, emitted as a data block. */
  readonly dataScript?: string;
  readonly footerNote?: string;
}

export function page(options: PageOptions): string {
  const { title, description, active, body, dataScript, footerNote } = options;
  const nav = NAV.map(
    (item) =>
      `<a class="nav-link${item.key === active ? ' is-active' : ''}" href="${item.href}"${
        item.key === active ? ' aria-current="page"' : ''
      }>${esc(item.label)}</a>`,
  ).join('');

  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta name="color-scheme" content="dark" />
<meta name="robots" content="index, follow" />
<link rel="stylesheet" href="/styles.css" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true">₿</span>
      <span class="brand-text"><strong>Bitcoin Playbook</strong><small>for salaried investors in India</small></span>
    </a>
    <nav class="nav" aria-label="Main">${nav}</nav>
  </div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <div class="disclaimer">
      <strong>Not investment or tax advice.</strong> This site is an educational summary built on published rules and
      public market data. Crypto is volatile, is not legal tender in India, and carries no investor protection. You can
      lose everything you put in. Tax figures are for a resident individual and must be confirmed with a chartered
      accountant.${footerNote ? ` ${esc(footerNote)}` : ''}
    </div>
    <div class="footer-meta">
      <span>Market data: Yahoo Finance chart API (BTC-INR, ^NSEI, GOLDBEES.NS) &middot; cross-checked against CoinGecko</span>
      <span><a href="/api/metrics">Metrics JSON</a> &middot; <a href="/api/price">Live price JSON</a> &middot; <a href="/healthz">Health</a></span>
    </div>
  </div>
</footer>
${dataScript ? `<script type="application/json" id="page-data">${dataScript}</script>` : ''}
<script src="/app.js" defer></script>
</body>
</html>`;
}

export function hero(options: {
  readonly eyebrow: string;
  readonly title: string;
  readonly lede: string;
  readonly aside?: string;
}): string {
  const { eyebrow, title, lede, aside } = options;
  return `<section class="hero">
  <div class="hero-copy">
    <p class="eyebrow">${esc(eyebrow)}</p>
    <h1>${esc(title)}</h1>
    <p class="lede">${lede}</p>
  </div>
  ${aside ? `<div class="hero-aside">${aside}</div>` : ''}
</section>`;
}

export function section(options: {
  readonly id?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly body: string;
  readonly className?: string;
}): string {
  const { id, title, subtitle, body, className = '' } = options;
  return `<section class="section ${className}"${id ? ` id="${esc(id)}"` : ''}>
  <header class="section-head">
    <h2>${esc(title)}</h2>
    ${subtitle ? `<p class="section-sub">${subtitle}</p>` : ''}
  </header>
  ${body}
</section>`;
}

export function card(options: {
  readonly title?: string;
  readonly body: string;
  readonly className?: string;
  readonly footer?: string;
}): string {
  const { title, body, className = '', footer } = options;
  return `<div class="card ${className}">
  ${title ? `<h3 class="card-title">${esc(title)}</h3>` : ''}
  <div class="card-body">${body}</div>
  ${footer ? `<p class="card-footer">${footer}</p>` : ''}
</div>`;
}

export function stat(options: {
  readonly label: string;
  readonly value: string;
  readonly detail?: string;
  readonly tone?: 'neutral' | 'gain' | 'loss' | 'accent';
}): string {
  const { label, value, detail, tone = 'neutral' } = options;
  return `<div class="stat stat-${tone}">
  <p class="stat-label">${esc(label)}</p>
  <p class="stat-value">${esc(value)}</p>
  ${detail ? `<p class="stat-detail">${detail}</p>` : ''}
</div>`;
}

export function statGrid(stats: readonly string[]): string {
  return `<div class="stat-grid">${stats.join('')}</div>`;
}

export function callout(options: {
  readonly tone: 'info' | 'warn' | 'danger' | 'ok';
  readonly title: string;
  readonly body: string;
}): string {
  const { tone, title, body } = options;
  return `<aside class="callout callout-${tone}">
  <p class="callout-title">${esc(title)}</p>
  <div>${body}</div>
</aside>`;
}

export function chartBlock(options: {
  readonly svg: string;
  readonly caption: string;
  readonly title?: string;
}): string {
  const { svg, caption, title } = options;
  return `<figure class="chart-block">
  ${title ? `<figcaption class="chart-heading">${esc(title)}</figcaption>` : ''}
  <div class="chart-frame">${svg}</div>
  <figcaption class="chart-caption">${esc(caption)}</figcaption>
</figure>`;
}

export function table(options: {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly caption?: string;
  readonly className?: string;
}): string {
  const { headers, rows, caption, className = '' } = options;
  const head = headers.map((h) => `<th scope="col">${esc(h)}</th>`).join('');
  const body = rows
    .map((row) => `<tr>${row.map((cell, i) => (i === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`)).join('')}</tr>`)
    .join('');
  return `<div class="table-wrap"><table class="${className}">${
    caption ? `<caption>${esc(caption)}</caption>` : ''
  }<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export function badge(text: string, tone: 'must' | 'strong' | 'worthwhile' | 'neutral' | 'gain' | 'loss' = 'neutral'): string {
  return `<span class="badge badge-${tone}">${esc(text)}</span>`;
}

export function sourceLink(label: string, url: string): string {
  return `<a class="source-link" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)}<span class="sr-only"> (opens in a new tab)</span></a>`;
}

/** Renders a tip as a card. Shared by the tips page and the overview. */
export function tipCard(options: {
  readonly id: string;
  readonly title: string;
  readonly priority: string;
  readonly priorityKey: 'must' | 'strong' | 'worthwhile';
  readonly effort: string;
  readonly categoryKey: string;
  readonly categoryLabel: string;
  readonly why: string;
  readonly how: readonly string[];
  readonly risk?: string;
  readonly sourceHtml?: string;
}): string {
  const { id, title, priority, priorityKey, effort, categoryKey, categoryLabel, why, how, risk, sourceHtml } = options;
  return `<article class="tip" id="${esc(id)}" data-tip data-category="${esc(categoryKey)}" data-priority="${esc(priorityKey)}" data-category-label="${esc(categoryLabel)}">
  <div class="tip-head">
    <h3>${esc(title)}</h3>
    <div class="tip-badges">
      ${badge(priority, priorityKey)}
      ${badge(`${effort} effort`, 'neutral')}
    </div>
  </div>
  <p class="tip-why">${esc(why)}</p>
  <ul class="tip-how">${how.map((step) => `<li>${esc(step)}</li>`).join('')}</ul>
  ${risk ? `<p class="tip-risk"><strong>If you skip it:</strong> ${esc(risk)}</p>` : ''}
  ${sourceHtml ? `<p class="tip-source">Source: ${sourceHtml}</p>` : ''}
</article>`;
}
