import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CATEGORY_BLURBS,
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  SOURCES,
  TIPS,
  tipById,
  tipsByCategory,
  type TipCategory,
  type TipEffort,
  type TipPriority,
} from '../src/content/tips.ts';
import { TAX_FACTS, TAX_FAQ, TAX_DISCLAIMER } from '../src/content/tax-facts.ts';

const CATEGORIES: readonly TipCategory[] = [
  'foundation',
  'buying',
  'custody',
  'tax',
  'risk',
  'behaviour',
  'scams',
  'advanced',
];
const PRIORITIES: readonly TipPriority[] = ['must', 'strong', 'worthwhile'];
const EFFORTS: readonly TipEffort[] = ['low', 'medium', 'high'];

test('tip ids are unique', () => {
  const ids = TIPS.map((tip) => tip.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate tip id found');
});

test('every tip is complete and well-formed', () => {
  for (const tip of TIPS) {
    assert.ok(tip.title.length > 10, `${tip.id}: title too short`);
    assert.ok(tip.why.length > 40, `${tip.id}: needs a real reason`);
    assert.ok(tip.how.length >= 1, `${tip.id}: needs at least one action`);
    assert.ok(
      tip.how.every((step) => step.length > 8),
      `${tip.id}: an action is too short to be useful`,
    );
    assert.ok(CATEGORIES.includes(tip.category), `${tip.id}: unknown category ${tip.category}`);
    assert.ok(PRIORITIES.includes(tip.priority), `${tip.id}: unknown priority ${tip.priority}`);
    assert.ok(EFFORTS.includes(tip.effort), `${tip.id}: unknown effort ${tip.effort}`);
  }
});

test('every category is populated and documented', () => {
  for (const category of CATEGORIES) {
    const tips = tipsByCategory(category);
    assert.ok(tips.length >= 4, `${category} has only ${tips.length} tips`);
    assert.ok(CATEGORY_LABELS[category].length > 0, `${category} is missing a label`);
    assert.ok(CATEGORY_BLURBS[category].length > 20, `${category} is missing a blurb`);
  }
});

test('every priority level is used and labelled', () => {
  for (const priority of PRIORITIES) {
    assert.ok(
      TIPS.some((tip) => tip.priority === priority),
      `no tip uses priority ${priority}`,
    );
    assert.ok(PRIORITY_LABELS[priority].length > 0);
  }
});

test('every cited source id resolves, and every content source is cited', () => {
  const sourceIds = new Set(SOURCES.map((source) => source.id));
  const cited = new Set<string>();

  for (const tip of TIPS) {
    if (tip.sourceId === undefined) continue;
    assert.ok(sourceIds.has(tip.sourceId), `${tip.id} cites unknown source ${tip.sourceId}`);
    cited.add(tip.sourceId);
  }
  for (const fact of TAX_FACTS) {
    assert.ok(sourceIds.has(fact.sourceId), `tax fact ${fact.id} cites unknown source ${fact.sourceId}`);
    cited.add(fact.sourceId);
  }
  for (const item of TAX_FAQ) {
    if (item.sourceId === undefined) continue;
    assert.ok(sourceIds.has(item.sourceId), `FAQ cites unknown source ${item.sourceId}`);
    cited.add(item.sourceId);
  }

  // The dataset source is provenance for the charts, not a claim, so it is
  // exempt from the citation requirement — but it must still be declared.
  const contentSources = SOURCES.filter((source) => source.scope === 'content');
  const uncited = contentSources.filter((source) => !cited.has(source.id)).map((source) => source.id);
  assert.deepEqual(uncited, [], `content sources listed but never cited: ${uncited.join(', ')}`);
  assert.ok(
    SOURCES.some((source) => source.scope === 'dataset'),
    'the price dataset must be declared as a source',
  );
});

test('every source has an https URL and a publisher', () => {
  for (const source of SOURCES) {
    assert.ok(source.url.startsWith('https://'), `${source.id}: source must be https`);
    assert.ok(source.publisher.length > 3, `${source.id}: needs a publisher`);
    assert.ok(source.label.length > 5, `${source.id}: needs a label`);
    assert.ok(['primary', 'secondary'].includes(source.kind));
  }
});

test('the tax dataset has at least one primary government source', () => {
  const primary = SOURCES.filter((source) => source.kind === 'primary');
  assert.ok(primary.length >= 2, 'expected primary sources for the tax claims');
  assert.ok(
    primary.some((source) => source.publisher.includes('Income Tax Department')),
    'the tax facts must cite the Income Tax Department directly',
  );
});

test('the must-do tips cover the irreversibility and leverage risks', () => {
  const mustIds = TIPS.filter((tip) => tip.priority === 'must').map((tip) => tip.id);
  for (const required of ['no-borrowed-money', 'no-seed-sharing', 'written-allocation', 'tax-30-flat']) {
    assert.ok(mustIds.includes(required), `${required} should be a non-negotiable tip`);
  }
});

test('tipById finds tips and returns undefined for unknown ids', () => {
  assert.ok(tipById('written-allocation'));
  assert.equal(tipById('does-not-exist'), undefined);
});

test('tax facts and FAQ are substantive and carry a disclaimer', () => {
  assert.ok(TAX_FACTS.length >= 6);
  assert.ok(TAX_FAQ.length >= 5);
  for (const fact of TAX_FACTS) {
    assert.ok(fact.headline.length > 10, `${fact.id}: headline too short`);
    assert.ok(fact.detail.length > 80, `${fact.id}: detail too short to be useful`);
  }
  for (const item of TAX_FAQ) {
    assert.ok(item.question.endsWith('?'), 'FAQ entries must be questions');
    assert.ok(item.answer.length > 60, 'FAQ answers must be substantive');
  }
  assert.ok(TAX_DISCLAIMER.length > 50);
  assert.ok(TAX_DISCLAIMER.includes('not tax advice'));
});

test('the tax facts state the three rules that define the regime', () => {
  const text = TAX_FACTS.map((fact) => `${fact.headline} ${fact.detail}`).join(' ').toLowerCase();
  assert.ok(text.includes('30%'), 'must state the flat 30% rate');
  assert.ok(text.includes('cost of acquisition'), 'must state the deduction limit');
  assert.ok(text.includes('set off') || text.includes('set-off'), 'must state the loss set-off ban');
  assert.ok(text.includes('tds'), 'must cover TDS');
});
