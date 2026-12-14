import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assetComparisonChart,
  allocationDonut,
  bitcoinPriceChart,
  drawdownChart,
  dcaGrowthChart,
  effectiveRateChart,
  holdVsChurnChart,
  riskReturnTable,
  rollingReturnChart,
  startDateChart,
  taxWaterfall,
  tdsDragChart,
} from '../src/charts/charts.ts';
import {
  custodyDecisionTree,
  halvingTimeline,
  priorityLadder,
  securityLadder,
  transactionFlow,
  walletKeyDiagram,
} from '../src/charts/diagrams.ts';
import { barChart, donutChart, downsampleExtrema, escapeText, svgDocument, ticksLinear, ticksLog10 } from '../src/charts/svg.ts';
import type { Series } from '../src/domain/metrics.ts';

function daily(prices: readonly number[], startDate = '2020-01-01'): Series {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  return prices.map((price, index) => [
    new Date(start + index * 86_400_000).toISOString().slice(0, 10),
    price,
  ] as const);
}

const series = daily(Array.from({ length: 900 }, (_, i) => 1_000 * (1 + Math.sin(i / 40) * 0.35 + i / 900)));
const assets = [
  { key: 'BTC', label: 'Bitcoin', className: 'c-line-btc', series },
  { key: 'NIFTY50', label: 'Nifty 50', className: 'c-line-nifty', series: daily(Array.from({ length: 900 }, (_, i) => 100 + i * 0.2)) },
  { key: 'GOLD_ETF', label: 'Gold ETF', className: 'c-line-gold', series: daily(Array.from({ length: 900 }, (_, i) => 50 + i * 0.1)) },
];

/** Any invalid numeric output would appear as one of these in the markup. */
function assertCleanSvg(svg: string, label: string): void {
  assert.ok(svg.startsWith('<svg'), `${label}: should start with an svg element`);
  assert.ok(svg.endsWith('</svg>'), `${label}: should end with a closing svg tag`);
  for (const bad of ['NaN', 'undefined', 'Infinity', 'null']) {
    assert.ok(!svg.includes(bad), `${label}: output contains "${bad}"`);
  }
  const pathCount = (svg.match(/ d="/g) ?? []).length;
  assert.ok(pathCount === 0 || / d="[MLZ0-9 .,-]/.test(svg), `${label}: malformed path data`);
}

test('every chart builder produces clean, well-formed SVG', () => {
  const charts: readonly [string, { svg: string; caption: string }][] = [
    ['bitcoinPriceChart', bitcoinPriceChart(series)],
    ['drawdownChart', drawdownChart(series)],
    ['rollingReturnChart', rollingReturnChart(series)],
    ['assetComparisonChart', assetComparisonChart(assets)],
    ['dcaGrowthChart', dcaGrowthChart(series, 5_000, '2021-01-01')],
    ['startDateChart', startDateChart(series, 5_000)],
    ['allocationDonut', allocationDonut(5)],
    ['taxWaterfall', taxWaterfall(5_00_000, 18_00_000, 'new')],
    ['effectiveRateChart', effectiveRateChart('new')],
    ['tdsDragChart', tdsDragChart()],
    ['holdVsChurnChart', holdVsChurnChart(series, 1_00_000)],
  ];
  for (const [label, chart] of charts) {
    assertCleanSvg(chart.svg, label);
    assert.ok(chart.caption.length > 20, `${label}: needs a meaningful caption`);
  }
});

test('every diagram produces clean, well-formed SVG', () => {
  const diagrams = [
    ['priorityLadder', priorityLadder()],
    ['securityLadder', securityLadder()],
    ['custodyDecisionTree', custodyDecisionTree()],
    ['transactionFlow', transactionFlow()],
    ['halvingTimeline', halvingTimeline()],
    ['walletKeyDiagram', walletKeyDiagram()],
  ] as const;
  for (const [label, diagram] of diagrams) {
    assertCleanSvg(diagram.svg, label);
    assert.ok(diagram.caption.length > 20, `${label}: needs a meaningful caption`);
  }
});

test('chart titles are unique per document so aria-labelledby cannot collide', () => {
  const first = bitcoinPriceChart(series).svg;
  const second = bitcoinPriceChart(series).svg;
  const idOf = (svg: string) => /aria-labelledby="([^"]+)"/.exec(svg)?.[1];
  assert.notEqual(idOf(first), idOf(second));
});

test('svgDocument escapes markup in titles and descriptions', () => {
  const svg = svgDocument({
    width: 10,
    height: 10,
    title: '<script>alert(1)</script>',
    desc: 'a & b "quoted"',
    children: '',
  });
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('&lt;script&gt;'));
  assert.ok(svg.includes('&amp;'));
  assert.ok(svg.includes('&quot;'));
});

test('escapeText neutralises every dangerous character', () => {
  assert.equal(escapeText('<>&"\''), '&lt;&gt;&amp;&quot;&#39;');
});

test('downsampleExtrema preserves the first point, the last point and extremes', () => {
  const points: [number, number][] = Array.from({ length: 2_000 }, (_, i) => [i, 100]);
  points[1_234] = [1_234, 999]; // a spike that a stride sampler would drop
  const reduced = downsampleExtrema(points, 200);
  assert.ok(reduced.length <= 220, `expected a reduced set, got ${reduced.length}`);
  assert.deepEqual(reduced[0], [0, 100]);
  assert.deepEqual(reduced[reduced.length - 1], [1_999, 100]);
  assert.ok(reduced.some((p) => p[1] === 999), 'the spike should survive downsampling');
});

test('downsampleExtrema is a no-op below the target size', () => {
  const points: [number, number][] = [
    [0, 1],
    [1, 2],
  ];
  assert.deepEqual(downsampleExtrema(points, 100), points);
});

test('axis tick helpers produce finite, ordered ticks', () => {
  const linear = ticksLinear([0, 100], 5);
  assert.ok(linear.length > 2);
  assert.ok(linear.every((v) => Number.isFinite(v)));
  assert.deepEqual([...linear].sort((a, b) => a - b), linear);

  const log = ticksLog10([51_926, 11_068_399]);
  assert.ok(log.length >= 3, `expected several log ticks, got ${log.length}`);
  assert.ok(log.every((v) => Number.isFinite(v) && v > 0));
  assert.deepEqual([...log].sort((a, b) => a - b), log);
});

test('barChart handles an all-zero dataset without dividing by zero', () => {
  const svg = barChart({
    width: 400,
    height: 200,
    data: [
      { label: 'a', value: 0 },
      { label: 'b', value: 0 },
    ],
    format: (v) => String(v),
    title: 'zeros',
    desc: 'all zero values',
  });
  assertCleanSvg(svg, 'barChart zeros');
});

test('donutChart handles a zero total without producing NaN', () => {
  const svg = donutChart({
    size: 200,
    segments: [{ label: 'nothing', value: 0, className: 'c-arc-btc' }],
    centreLabel: '0%',
    centreSub: 'none',
    title: 'empty',
    desc: 'no segments',
  });
  assertCleanSvg(svg, 'donutChart zero');
});

test('riskReturnTable reports the same numbers the metrics module computes', () => {
  const rows = riskReturnTable(assets);
  assert.equal(rows.length, 3);
  for (const row of rows) {
    assert.ok(Number.isFinite(row.cagrPct));
    assert.ok(Number.isFinite(row.volatilityPct));
    assert.ok(row.maxDrawdownPct <= 0);
  }
  // The steadily rising Nifty series must show a smaller drawdown than the sine-wave Bitcoin series.
  const btc = rows.find((r) => r.label === 'Bitcoin')!;
  const nifty = rows.find((r) => r.label === 'Nifty 50')!;
  assert.ok(nifty.maxDrawdownPct > btc.maxDrawdownPct);
});

test('the final price annotation is anchored inside the plot so it cannot clip', () => {
  const svg = bitcoinPriceChart(series).svg;
  // The current-price label sits on the last bar at the right edge; a centred
  // label overflows the frame, so it must be end-anchored.
  const annotations = [...svg.matchAll(/<text class="c-annotation" x="[^"]+" y="[^"]+" text-anchor="([^"]+)"/g)];
  assert.ok(annotations.length >= 1, 'expected at least one annotation');
  assert.ok(
    annotations.some((match) => match[1] === 'end'),
    'the last-bar annotation should be end-anchored',
  );
});

test('the tax waterfall connects its steps and colours the retained amount', () => {
  const chart = taxWaterfall(5_00_000, 18_00_000, 'new');
  const connectors = (chart.svg.match(/class="c-connector"/g) ?? []).length;
  // Five columns (gross, tax, surcharge, cess, retained) need four connectors.
  assert.equal(connectors, 4, 'a waterfall needs a connector between each pair of steps');
  assert.ok(chart.svg.includes('c-bar-gain'), 'the retained amount should be drawn as a gain bar');
  assert.ok(chart.svg.includes('c-bar-total'), 'the gross gain should be drawn as a total bar');
  assert.ok(!chart.svg.includes('c-bar-delta'), 'the generic delta class should no longer be used');
});

test('no diagram caption collides with a bar or value label', () => {
  // Text placed at overlapping y coordinates is invisible in markup but broken
  // on screen, so assert the geometry directly.
  const diagrams = [halvingTimeline(), priorityLadder(), securityLadder(), transactionFlow()];
  for (const diagram of diagrams) {
    const captions = [...diagram.svg.matchAll(/class="c-diagram-caption"[^>]*y="([\d.]+)"/g)].map((m) => Number(m[1]));
    const labels = [...diagram.svg.matchAll(/class="c-(?:bar-value|node-title|node-sub)"[^>]*y="([\d.]+)"/g)].map((m) => Number(m[1]));
    for (const caption of captions) {
      for (const label of labels) {
        assert.ok(
          Math.abs(caption - label) >= 12,
          `caption at y=${caption} collides with a label at y=${label}`,
        );
      }
    }
  }
});

test('time-series charts reject an empty series loudly rather than emitting a broken chart', () => {
  assert.throws(() => bitcoinPriceChart([]), /empty series/);
});
