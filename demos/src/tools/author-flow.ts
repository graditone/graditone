#!/usr/bin/env node
/**
 * Author a demo from a plan: `npm run flow:author -- <plan.json>`.
 *
 * Resolves each step's phrase against the derived index, writes **both** language
 * variants of the demo into its category directory
 * (`demos/flows/<category>/<id>.en.yaml` and `<id>.es.yaml`), and prints the
 * Generation Report. It never starts a capture (FR-013). See
 * `demos/src/generate/author.ts` and specs/103-demos-feature-catalog/contracts/cli.md.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { authorFromPlan } from '../generate/author.ts';
import { slug } from '../generate/flow.ts';
import { formatReport } from '../generate/report.ts';
import { discoverFlows } from '@alvarodelcastillo/flowclip';
import type { Plan } from '../generate/author.ts';
import type { Catalog } from '../catalog/schema.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMOS = path.resolve(HERE, '..', '..');
const REPO = path.resolve(DEMOS, '..');
const FLOWS_DIR = path.join(DEMOS, 'flows');
const INDEX = path.join(DEMOS, 'catalog', 'elements.json');

/** Every demo id already on disk, so a new plan cannot collide with one. */
async function existingFlowIds(): Promise<string[]> {
  const ids = new Set((await discoverFlows(FLOWS_DIR)).map((f) => f.id));
  return [...ids].sort();
}

async function main(): Promise<void> {
  const planPath = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!planPath) {
    console.error('usage: npm run flow:author -- <plan.json>');
    process.exit(2);
  }

  const started = Date.now();
  const catalog = JSON.parse(await readFile(INDEX, 'utf8')) as Catalog;
  const plan = JSON.parse(await readFile(planPath, 'utf8')) as Plan;

  const result = authorFromPlan(
    catalog,
    plan,
    // Re-authoring a plan may replace its own demo, but never another one.
    (await existingFlowIds()).filter((id) => id !== (plan.goal.id ? slug(plan.goal.id) : null)),
    started,
  );

  if (!result.category) {
    console.error(
      'the plan\'s goal needs a `category` (a taxonomy dir such as `play`) before a demo can be written.',
    );
    process.exit(2);
  }

  const dir = path.join(FLOWS_DIR, result.category);
  await mkdir(dir, { recursive: true });

  for (let i = 0; i < result.flows.length; i += 1) {
    const lang = result.locales[i];
    const out = path.join(dir, `${result.id}.${lang}.yaml`);
    const header =
      `# ${result.flows[i].title}\n` +
      `# Demo: ${result.id} · category ${result.category} · language ${lang}\n` +
      '# Authored from a plan (see demos/README.md); regenerate rather than hand-edit.\n';
    await writeFile(out, header + stringify(result.flows[i], { lineWidth: 0 }), 'utf8');
    console.log(`✓ wrote ${path.relative(REPO, out)}`);
  }

  console.log(formatReport(result.report));
  if (result.report.unresolved.length) {
    console.error(`\n${result.report.unresolved.length} unresolved step(s) — the demo has a gap to close.`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
