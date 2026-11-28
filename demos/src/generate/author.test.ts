/**
 * The deterministic half of authoring (specs/103-demos-feature-catalog/data-model.md
 * §5): one plan becomes **both** language variants of a demo, in the plan's category
 * directory, with a shared id.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorFromPlan } from './author.ts';
import type { Catalog } from '../catalog/schema.ts';

const CATALOG: Catalog = {
  builtAt: 'test',
  sourceRevision: 'test',
  sources: { annotation: 1, e2e: 0, snapshot: 0 },
  entries: [
    {
      id: 'plugin-launch-play-score',
      role: 'button',
      name: 'Play Score',
      testid: 'plugin-launch-play-score',
      screen: 'landing',
      source: 'annotation',
      selectorHints: ['[data-testid="plugin-launch-play-score"]'],
      aliases: ['open play score', 'play score'],
    },
  ],
};

test('a plan authors one flow per language, in the plan category', () => {
  const result = authorFromPlan(
    CATALOG,
    {
      goal: {
        text: 'Open Play Score',
        id: 'open-play-score',
        category: 'play',
        locales: ['en', 'es'],
        texts: { en: { title: 'Open Play Score' }, es: { title: 'Abre Reproducir' } },
      },
      steps: [
        {
          phrase: 'open play score',
          action: 'click',
          captions: { en: 'Open Play.', es: 'Abre Reproducir.' },
        },
      ],
    },
    [],
  );

  assert.equal(result.id, 'open-play-score', 'the demo id');
  assert.equal(result.category, 'play', 'the category directory');
  assert.deepEqual(result.locales, ['en', 'es']);
  assert.equal(result.flows.length, 2, 'both variants');
  assert.equal(result.report.unresolved.length, 0);
  assert.equal(result.report.flowId, 'open-play-score');

  const [en, es] = result.flows;
  assert.equal(en.steps[0].selector, '[data-testid="plugin-launch-play-score"]');
  assert.equal(es.steps[0].selector, en.steps[0].selector, 'the same resolved control');
  assert.equal(es.steps[0].caption, 'Abre Reproducir.', 'the caption is localised');
});

test('an unresolved step is reported and written into neither variant', () => {
  const result = authorFromPlan(
    CATALOG,
    {
      goal: { text: 'Do something unannotated', locales: ['en', 'es'] },
      steps: [{ phrase: 'press the unannotated thing', action: 'click' }],
    },
    [],
  );

  assert.equal(result.report.unresolved.length, 1, 'the step is flagged');
  assert.ok(result.report.gaps.length > 0, 'and named as a gap');
  assert.equal(result.flows[0].steps.length, 0, 'nothing is written for English');
  assert.equal(result.flows[1].steps.length, 0, 'nor for Spanish');
});

test('a colliding id is made unique, but only against other demos', () => {
  const result = authorFromPlan(
    CATALOG,
    { goal: { text: 'Open Play Score', id: 'open-play-score' }, steps: [] },
    ['open-play-score'],
  );
  assert.equal(result.id, 'open-play-score-2');
  assert.deepEqual(result.locales, ['en'], 'no locales named means English only');
});

test('a goto step keeps its URL, in both variants', () => {
  const result = authorFromPlan(
    CATALOG,
    {
      goal: { text: 'Show the themes', id: 'show-themes', category: 'getting-started', locales: ['en', 'es'] },
      steps: [{ url: '/#saffron', action: 'goto', hold: 2000 }],
    },
    [],
  );
  assert.equal(result.flows[0].steps[0].action, 'goto');
  assert.equal(result.flows[0].steps[0].url, '/#saffron');
  assert.deepEqual(result.flows[1].steps[0], result.flows[0].steps[0], 'the deep link is shared');
});

test('a control with a name but no testid is refused, not given a broken selector (FR-010)', () => {
  // A localized accessible name cannot serve both language variants, so a control
  // without a stable handle must be reported, never turned into a selector.
  const withNamedOnly: Catalog = {
    ...CATALOG,
    entries: [
      ...CATALOG.entries,
      {
        id: 'play-score/pause/button/Pause',
        role: 'button',
        name: 'Pause',
        testid: null,
        screen: 'play-score',
        source: 'e2e',
      },
    ],
  };
  const result = authorFromPlan(
    withNamedOnly,
    {
      goal: { text: 'Pause the music', locales: ['en', 'es'] },
      steps: [{ phrase: 'pause', action: 'click' }],
    },
    [],
  );
  assert.equal(result.report.resolved.length, 0, 'nothing is resolved');
  assert.equal(result.report.unresolved.length, 1, 'the step is flagged');
  assert.equal(result.report.unresolved[0].reason, 'no-stable-selector');
  assert.equal(result.flows[0].steps.length, 0, 'no step is written with a fake selector');
  assert.equal(result.flows[1].steps.length, 0, 'nor for Spanish');
});
