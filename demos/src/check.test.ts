/**
 * The per-flow invariants (specs/103-demos-feature-catalog/contracts/
 * flow-catalog-layout.md L3, L6, L7, L8): parity, branding, budget, pairing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  brandingViolations,
  budgetViolations,
  checkCatalog,
  clipBudgetMs,
  pairViolations,
  parityViolations,
} from './check.ts';
import type { Budget, Branding } from './check.ts';
import { discoverFlows, type DiscoveredFlow, type Flow } from '@alvarodelcastillo/flowclip';
import { loadTaxonomy } from './taxonomy.ts';

const FLOWS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'flows');

const BRANDING: Branding = { logo: 'graditone', annotationColour: '#ff6c23', titleCard: true };
const BUDGET: Budget = { maxClipMs: 60000, titleCardAllowanceMs: 2000, actionOverheadMs: 800 };

function variant(id: string, lang: 'en' | 'es', flow: Partial<Flow> = {}): DiscoveredFlow {
  return {
    id,
    lang,
    category: 'play',
    path: `/tmp/${id}.${lang}.yaml`,
    flow: {
      id,
      title: lang === 'en' ? `${id} (en)` : `${id} (es)`,
      description: lang === 'en' ? 'english' : 'espanol',
      viewport: { width: 1440, height: 900 },
      steps: [
        { action: 'click', selector: '[data-testid="a"]', caption: lang === 'en' ? 'A' : 'A es', hold: 1000 },
        { action: 'click', selector: '[data-testid="b"]', hold: 2000 },
      ],
      democlip: { actionCues: true },
      ...flow,
    },
  };
}

test('steps summed with the title card and the action overhead give the budget', () => {
  // 2000 card + (1000 + 2000) holds + 2 actions × 800
  assert.equal(clipBudgetMs(variant('x', 'en').flow, BUDGET), 2000 + 3000 + 1600);
});

test('a flow inside the budget has no budget violation, one over it does', () => {
  assert.deepEqual(budgetViolations(variant('x', 'en'), BUDGET), []);
  const long = variant('x', 'en', { steps: [{ action: 'hold', hold: 59_000 }, { action: 'click', selector: '[data-testid="a"]' }] });
  const found = budgetViolations(long, BUDGET);
  assert.equal(found.length, 1);
  assert.equal(found[0].rule, 'budget');
  assert.match(found[0].detail, /60 ?000|60000/);
});

test('branding is inherited when the flow names none, and may repeat the shared values', () => {
  assert.deepEqual(brandingViolations(variant('x', 'en'), BRANDING), []);
  const explicit = variant('x', 'en', { democlip: { logo: 'graditone', annotationColour: '#ff6c23' } });
  assert.deepEqual(brandingViolations(explicit, BRANDING), []);
});

test('an override of the shared logo or colour is a violation', () => {
  const wrongColour = variant('x', 'en', { democlip: { annotationColour: '#000000' } });
  const wrongLogo = variant('x', 'en', { democlip: { logo: 'other-brand' } });
  assert.equal(brandingViolations(wrongColour, BRANDING).length, 1);
  assert.equal(brandingViolations(wrongLogo, BRANDING).length, 1);
  assert.equal(brandingViolations(wrongColour, BRANDING)[0].rule, 'branding');
});

test('two variants in parity differ only in their text', () => {
  assert.deepEqual(parityViolations(variant('x', 'en'), variant('x', 'es')), []);
});

test('a parity violation names the step that differs', () => {
  const es = variant('x', 'es');
  es.flow.steps[0].hold = 4000;
  const found = parityViolations(variant('x', 'en'), es);
  assert.equal(found.length, 1);
  assert.equal(found[0].rule, 'parity');
  assert.match(found[0].detail, /step 1/);
});

test('a differing selector, action or democlip is a parity violation', () => {
  const selector = variant('x', 'es');
  selector.flow.steps[1].selector = '[data-testid="other"]';
  assert.equal(parityViolations(variant('x', 'en'), selector).length, 1);

  const action = variant('x', 'es');
  action.flow.steps[1].action = 'hold';
  assert.equal(parityViolations(variant('x', 'en'), action).length, 1);

  const clip = variant('x', 'es');
  clip.flow.viewport = { width: 1280, height: 800 };
  assert.equal(parityViolations(variant('x', 'en'), clip).length, 1);
});

test('a demo with only one language variant is incomplete', () => {
  const found = pairViolations([variant('x', 'en')]);
  assert.equal(found.length, 1);
  assert.equal(found[0].rule, 'pair');
  assert.match(found[0].detail, /x/);
  assert.deepEqual(pairViolations([variant('x', 'en'), variant('x', 'es')]), []);
});

test('the whole-catalog check reports a duplicate id across categories', () => {
  const a = variant('same', 'en');
  const b = variant('same', 'es');
  b.category = 'train';
  b.path = '/tmp/train/same.es.yaml';
  const found = checkCatalog([a, b], { branding: BRANDING, budget: BUDGET });
  assert.ok(found.some((v) => v.rule === 'layout' && /same/.test(v.detail)), 'duplicate id flagged');
});

test('a clean catalog has no violations at all', () => {
  const flows = [variant('x', 'en'), variant('x', 'es'), variant('y', 'en'), variant('y', 'es')];
  assert.deepEqual(checkCatalog(flows, { branding: BRANDING, budget: BUDGET }), []);
});

test('the committed catalog is in parity, branded and inside the budget (FR-011/FR-012, SC-003/SC-004/SC-010)', async () => {
  const [taxonomy, flows] = await Promise.all([loadTaxonomy(), discoverFlows(FLOWS_DIR)]);
  const violations = checkCatalog(flows, { branding: taxonomy.branding, budget: taxonomy.budget });
  assert.deepEqual(
    violations,
    [],
    `the catalog must never drift from the shared brand or the budget:\n${violations
      .map((v) => v.detail)
      .join('\n')}`,
  );
});

test('every committed demo ships both language variants (FR-022)', async () => {
  const flows = await discoverFlows(FLOWS_DIR);
  const byId = new Map<string, string[]>();
  for (const f of flows) byId.set(f.id, [...(byId.get(f.id) ?? []), f.lang]);
  for (const [id, langs] of byId) {
    assert.deepEqual([...langs].sort(), ['en', 'es'], `${id} ships English and Spanish`);
  }
  assert.deepEqual(pairViolations(flows), []);
});
