/**
 * The taxonomy as data (specs/103-demos-feature-catalog/contracts/taxonomy.schema.md):
 * loading, the coverage matrix, reconciliation against the files on disk, and the
 * milestone gates (data-model.md §2, §7, §8).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  coverageRows,
  inventoryFrom,
  loadTaxonomy,
  milestoneReport,
  reconcile,
} from './taxonomy.ts';
import type { DemoInventory, Taxonomy } from './taxonomy.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMOS = path.resolve(HERE, '..');

/** A small taxonomy with two categories and three capabilities (one deferred). */
function fixture(): Taxonomy {
  return {
    version: 1,
    branding: { logo: 'graditone', annotationColour: '#ff6c23', titleCard: true },
    budget: { maxClipMs: 60000, titleCardAllowanceMs: 2000, actionOverheadMs: 800 },
    categories: [
      { code: 'A', name: 'Getting Started', dir: 'getting-started', surface: 'landing', glossary: ['product-platform'], description: 'a' },
      { code: 'B', name: 'Play', dir: 'play', surface: 'play-score', glossary: ['playback'], description: 'b' },
    ],
    capabilities: [
      { code: 'A-1', category: 'A', description: 'one', deferred: false, demos: ['demo-one'] },
      { code: 'B-1', category: 'B', description: 'two', deferred: false, demos: ['demo-two'] },
      { code: 'B-2', category: 'B', description: 'three', deferred: false, demos: ['demo-three'] },
      { code: 'B-3', category: 'B', description: 'external', deferred: true, demos: [] },
    ],
    milestones: [
      { id: 'M1', name: 'Baselines', minDemosPerCategory: 1, minDemosTotal: 2, coverage: 'none' },
      { id: 'M2', name: 'Coverage', minDemosPerCategory: 1, minDemosTotal: 3, coverage: 'all-non-deferred' },
    ],
  };
}

function inventory(ids: [string, string][]): DemoInventory {
  return inventoryFrom(ids.map(([id, category]) => ({ id, category })));
}

test('the committed taxonomy loads with six categories and a deferred capability', async () => {
  const taxonomy = await loadTaxonomy(DEMOS);
  assert.equal(taxonomy.version, 1);
  assert.equal(taxonomy.categories.length, 6, 'six categories');
  assert.equal(taxonomy.capabilities.length, 55, '55 capabilities');
  assert.equal(taxonomy.capabilities.filter((c) => c.deferred).length, 1, 'one deferred (F-5)');
  assert.equal(taxonomy.branding.logo, 'graditone');
  assert.equal(taxonomy.branding.annotationColour, '#ff6c23');
  assert.equal(taxonomy.branding.titleCard, true);
  assert.ok(taxonomy.budget.maxClipMs === 60000);
});

test('every category is well formed: unique codes and dirs, at least three capabilities', async () => {
  const taxonomy = await loadTaxonomy(DEMOS);
  const codes = taxonomy.categories.map((c) => c.code);
  const dirs = taxonomy.categories.map((c) => c.dir);
  assert.equal(new Set(codes).size, codes.length, 'category codes unique');
  assert.equal(new Set(dirs).size, dirs.length, 'category dirs unique');
  for (const category of taxonomy.categories) {
    const own = taxonomy.capabilities.filter((c) => c.category === category.code);
    assert.ok(own.length >= 3, `${category.code} has ${own.length} capabilities (>= 3) — SC-001`);
    for (const c of own) assert.ok(c.description.length > 0, `${c.code} has a description`);
  }
  const capCodes = taxonomy.capabilities.map((c) => c.code);
  assert.equal(new Set(capCodes).size, capCodes.length, 'capability codes unique');
});

test('the coverage matrix marks a capability covered only when a named demo exists', () => {
  const rows = coverageRows(fixture(), inventory([['demo-one', 'getting-started']]));
  const byCode = new Map(rows.map((r) => [r.code, r]));
  assert.equal(byCode.get('A-1')?.covered, true);
  assert.equal(byCode.get('B-1')?.covered, false, 'its demo is not on disk');
  assert.equal(byCode.get('B-3')?.deferred, true, 'the deferred capability is marked');
});

test('reconciliation reports an orphan demo and a missing demo', () => {
  const drift = reconcile(fixture(), inventory([['demo-one', 'getting-started'], ['demo-nine', 'play']]));
  assert.ok(drift.some((d) => d.includes('demo-nine')), 'an orphan demo is reported');
  assert.ok(drift.some((d) => d.includes('demo-two')), 'a capability naming a demo that is absent is reported');
});

test('a milestone is met only when its counts and coverage hold', () => {
  const taxonomy = fixture();

  const thin = inventory([['demo-one', 'getting-started']]);
  const m1Thin = milestoneReport(taxonomy, thin).find((m) => m.id === 'M1');
  assert.equal(m1Thin?.met, false, 'M1 needs two demos');

  const enough = inventory([['demo-one', 'getting-started'], ['demo-two', 'play']]);
  const m1 = milestoneReport(taxonomy, enough).find((m) => m.id === 'M1');
  assert.equal(m1?.met, true, 'M1 met with two demos');
  const m2 = milestoneReport(taxonomy, enough).find((m) => m.id === 'M2');
  assert.equal(m2?.met, false, 'M2 needs every non-deferred capability covered');
  assert.ok(m2?.reasons.some((r) => r.includes('B-2')), 'the gap names B-2');
});

test('a deferred capability alone does not block a milestone', () => {
  const taxonomy = fixture();
  const complete = inventory([
    ['demo-one', 'getting-started'],
    ['demo-two', 'play'],
    ['demo-three', 'play'],
  ]);
  const m2 = milestoneReport(taxonomy, complete).find((m) => m.id === 'M2');
  assert.equal(m2?.met, true, 'B-3 is deferred, so it is not a gap');
});

test('a later milestone cannot be met while an earlier one is not (FR-018)', () => {
  const taxonomy = fixture();
  const complete = inventory([
    ['demo-one', 'getting-started'],
    ['demo-two', 'play'],
    ['demo-three', 'play'],
  ]);
  const report = milestoneReport(taxonomy, complete);
  const m1 = report.find((m) => m.id === 'M1');
  const m2 = report.find((m) => m.id === 'M2');
  assert.equal(m1?.met, true);
  assert.equal(m2?.met, true);

  // Break M1's floor only (drop to a single category) and M2 must fall with it.
  const oneCategory = inventory([['demo-one', 'getting-started']]);
  const broken = milestoneReport(taxonomy, oneCategory);
  assert.equal(broken.find((m) => m.id === 'M1')?.met, false);
  assert.equal(broken.find((m) => m.id === 'M2')?.met, false, 'M2 cannot pass while M1 fails');
});

test('every committed category maps to canonical glossary categories (GLOSSARY.md)', async () => {
  const taxonomy = await loadTaxonomy(DEMOS);
  const glossary = await readFile(path.resolve(DEMOS, '..', 'GLOSSARY.md'), 'utf8');
  const ids = new Set(
    [...glossary.matchAll(/<!--\s*category:\s*([a-z0-9-]+)\s*-->/g)].map((m) => m[1]),
  );
  assert.ok(ids.size >= 14, `the glossary declares ${ids.size} canonical categories (>= 14)`);
  for (const category of taxonomy.categories) {
    assert.ok(category.glossary.length > 0, `${category.code} declares a glossary mapping`);
    for (const id of category.glossary) {
      assert.ok(ids.has(id), `${category.code} references known glossary category "${id}"`);
    }
  }
});
