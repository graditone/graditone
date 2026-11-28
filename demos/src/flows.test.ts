/**
 * Discovery of the demo catalog (specs/103-demos-feature-catalog/contracts/
 * flow-catalog-layout.md § Discovery contract): the category is the directory, the
 * language is the filename suffix, and the order is deterministic.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifactKey, discoverFlows, parseFlowFileName } from './flows.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMOS = path.resolve(HERE, '..');

/** A minimal, valid flow document. */
function flowYaml(id: string, title = id): string {
  return `id: ${id}\ntitle: ${title}\nsteps:\n  - action: hold\n    hold: 1000\n`;
}

async function fixture(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'catalog-flows-'));
  await mkdir(path.join(root, 'play'), { recursive: true });
  await mkdir(path.join(root, 'train'), { recursive: true });
  await writeFile(path.join(root, 'play', 'z-demo.en.yaml'), flowYaml('z-demo'));
  await writeFile(path.join(root, 'play', 'z-demo.es.yaml'), flowYaml('z-demo'));
  await writeFile(path.join(root, 'play', 'a-demo.en.yaml'), flowYaml('a-demo'));
  await writeFile(path.join(root, 'play', 'a-demo.es.yml'), flowYaml('a-demo'));
  await writeFile(path.join(root, 'train', 'm-demo.en.yaml'), flowYaml('m-demo'));
  await writeFile(path.join(root, 'play', 'README.md'), 'not a flow');
  return root;
}

test('a filename yields its id and language, or nothing when it is not a variant', () => {
  assert.deepEqual(parseFlowFileName('play-a-score.en.yaml'), { id: 'play-a-score', lang: 'en' });
  assert.deepEqual(parseFlowFileName('a-demo.es.yml'), { id: 'a-demo', lang: 'es' });
  assert.equal(parseFlowFileName('a-demo.yaml'), null, 'no language suffix');
  assert.equal(parseFlowFileName('notes.md'), null, 'not a flow');
  assert.equal(parseFlowFileName('a-demo.fr.yaml'), null, 'a language the catalog does not ship');
});

test('the category is the directory and the language the suffix', async () => {
  const root = await fixture();
  try {
    const flows = await discoverFlows(root);
    const a = flows.find((f) => f.path.endsWith('a-demo.en.yaml'));
    assert.ok(a, 'a-demo.en.yaml is discovered');
    assert.equal(a.category, 'play', 'category ← directory name');
    assert.equal(a.lang, 'en', 'lang ← filename suffix');
    assert.equal(a.id, 'a-demo', 'id ← filename stem');
    assert.equal(a.flow.id, 'a-demo', 'the parsed document is carried as-is');
    assert.equal(a.flow.steps.length, 1, 'steps parsed');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('discovery is ordered by category, then id, then language', async () => {
  const root = await fixture();
  try {
    const keys = (await discoverFlows(root)).map((f) => `${f.category}/${f.id}.${f.lang}`);
    assert.deepEqual(keys, [
      'play/a-demo.en',
      'play/a-demo.es',
      'play/z-demo.en',
      'play/z-demo.es',
      'train/m-demo.en',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('non-flow files are ignored', async () => {
  const root = await fixture();
  try {
    const paths = (await discoverFlows(root)).map((f) => f.path);
    assert.ok(!paths.some((p) => p.endsWith('.md')), 'no README.md');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a missing directory yields no flows rather than an error', async () => {
  assert.deepEqual(await discoverFlows(path.join(os.tmpdir(), 'catalog-flows-does-not-exist')), []);
});

test('the artifact key is the id for English and <id>.es for Spanish', () => {
  assert.equal(artifactKey({ id: 'play-a-score', lang: 'en' }), 'play-a-score');
  assert.equal(artifactKey({ id: 'play-a-score', lang: 'es' }), 'play-a-score.es');
});

test('the real catalog is discoverable', async () => {
  const flows = await discoverFlows(path.join(DEMOS, 'flows'));
  assert.ok(Array.isArray(flows));
  for (const f of flows) {
    assert.match(f.lang, /^(en|es)$/);
    assert.ok(f.id.length > 0);
  }
});
