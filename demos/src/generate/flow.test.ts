import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assembleFlow, assembleVariants, slug, titleFrom, uniqueId } from './flow.ts';

test('assembleFlow builds a Flow with id, title, description and steps', () => {
  const flow = assembleFlow({ text: 'Open Play Score and raise the tempo.' }, [
    { phrase: 'open play score', action: 'click', selector: '[data-testid="plugin-launch-play-score"]' },
    { phrase: 'raise the tempo', action: 'click', selector: '[data-testid="tempo-plus"]', hold: 1200 },
  ]);
  assert.equal(flow.id, 'open-play-score-and-raise-the-tempo');
  assert.equal(flow.title, 'Open Play Score and raise the tempo.');
  assert.equal(flow.description, 'Open Play Score and raise the tempo.');
  assert.equal(flow.viewport?.width, 1440);
  assert.equal(flow.steps.length, 2);
  assert.equal(flow.steps[1].hold, 1200);
});

test('assembleFlow avoids a colliding id', () => {
  const flow = assembleFlow({ text: 'Play a score' }, [], ['play-a-score']);
  assert.equal(flow.id, 'play-a-score-2');
});

test('assembleFlow rejects a control step without a selector', () => {
  assert.throws(
    () => assembleFlow({ text: 'x' }, [{ phrase: 'press play', action: 'click' }]),
    /needs a resolved selector/,
  );
});

test('assembleFlow inserts a content wait before the step', () => {
  const flow = assembleFlow({ text: 'x' }, [
    {
      phrase: 'wait for the score',
      action: 'click',
      selector: '[data-testid="play"]',
      waitForContent: { script: "document.querySelectorAll('svg line').length > 40" },
    },
  ]);
  assert.equal(flow.steps[0].action, 'waitForFunction');
  assert.equal(flow.steps[1].action, 'click');
});

test('slug, titleFrom and uniqueId', () => {
  assert.equal(slug('Für Elise & Tempo!'), 'f-r-elise-tempo');
  assert.equal(titleFrom('One. Two.'), 'One.');
  assert.equal(uniqueId('a', ['a', 'a-2']), 'a-3');
  assert.equal(uniqueId('a', []), 'a');
});

test('assembleVariants emits one flow per language, sharing the steps (FR-022/FR-023)', () => {
  const result = assembleVariants(
    {
      text: 'Open Play Score and change the tempo',
      id: 'play-a-score-tempo',
      category: 'play',
      locales: ['en', 'es'],
      texts: {
        en: { title: 'Open Play Score, then change the tempo', description: 'Open it, then change the tempo while it plays.' },
        es: { title: 'Abre Reproducir y cambia el tempo', description: 'Ábrelo y cambia el tempo mientras suena.' },
      },
    },
    [
      {
        phrase: 'open play score',
        action: 'click',
        selector: '[data-testid="plugin-launch-play-score"]',
        captions: { en: 'Open Play.', es: 'Abre Reproducir.' },
      },
      {
        phrase: 'press play',
        action: 'click',
        selector: '[data-testid="play-score-play"]',
        hold: 3000,
        captions: { en: 'Press play.', es: 'Pulsa reproducir.' },
      },
    ],
  );

  assert.equal(result.id, 'play-a-score-tempo', 'one demo id');
  assert.equal(result.category, 'play');
  assert.deepEqual(result.locales, ['en', 'es']);
  assert.equal(result.flows.length, 2, 'both language variants');

  const [en, es] = result.flows;
  assert.equal(en.id, es.id, 'the variants share the id');
  assert.equal(en.title, 'Open Play Score, then change the tempo');
  assert.equal(es.title, 'Abre Reproducir y cambia el tempo');
  assert.notEqual(en.description, es.description, 'the description is localised');
  assert.equal(en.steps[1].caption, 'Press play.');
  assert.equal(es.steps[1].caption, 'Pulsa reproducir.');

  // Parity: everything but the text is identical.
  assert.deepEqual(
    en.steps.map((s) => ({ ...s, caption: undefined })),
    es.steps.map((s) => ({ ...s, caption: undefined })),
  );
  assert.deepEqual(en.viewport, es.viewport);
});

test('a plan that names no locales authors English only', () => {
  const result = assembleVariants({ text: 'Play a score' }, []);
  assert.deepEqual(result.locales, ['en']);
  assert.equal(result.flows.length, 1);
  assert.equal(result.category, '', 'a category is written when the plan names one');
});

test('a caption falls back to the single-language `caption` when a locale has none', () => {
  const result = assembleVariants({ text: 'x', locales: ['en', 'es'] }, [
    { phrase: 'a step', action: 'click', selector: '[data-testid="a"]', caption: 'Only English' },
  ]);
  assert.equal(result.flows[1].steps[0].caption, 'Only English');
});
