#!/usr/bin/env node
/**
 * Check the per-flow invariants: `npm run catalog:check`.
 *
 * Every variant is in parity with its sibling, wears the shared brand, and stays
 * inside the sub-minute budget; every demo has both languages; ids are unique; and
 * — when the derived index has been built — every control a flow selects exists in
 * it. Pure checks live in `src/check.ts`; this is the report and the exit code.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCatalog } from '../check.ts';
import { discoverFlows, type DiscoveredFlow } from '@alvarodelcastillo/flowclip';
import { loadTaxonomy } from '../taxonomy.ts';

const DEMOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INDEX = path.join(DEMOS, 'catalog', 'elements.json');

/**
 * A flow selects controls by `data-testid`; each one must be in the derived index,
 * or the demo would fail at capture time with no warning. Returns `null` when the
 * index has not been built (it is generated and git-ignored).
 */
async function ungrounded(flows: DiscoveredFlow[]): Promise<string[] | null> {
  let known: Set<string>;
  try {
    const index = JSON.parse(await readFile(INDEX, 'utf8')) as {
      entries: { testid: string | null }[];
    };
    known = new Set(index.entries.map((e) => e.testid).filter((t): t is string => Boolean(t)));
  } catch {
    return null;
  }

  const problems: string[] = [];
  for (const flow of flows) {
    const text = await readFile(flow.path, 'utf8');
    for (const match of text.matchAll(/data-testid="([^"]+)"/g)) {
      if (!known.has(match[1])) {
        problems.push(`${flow.category}/${flow.id}.${flow.lang}.yaml selects ${match[1]}, which is not in the derived index`);
      }
    }
  }
  return problems;
}

async function main(): Promise<void> {
  const [taxonomy, flows] = await Promise.all([loadTaxonomy(), discoverFlows(path.join(DEMOS, 'flows'))]);
  const demos = new Set(flows.map((f) => f.id));
  const categories = new Set(flows.map((f) => f.category));

  const violations = checkCatalog(flows, { branding: taxonomy.branding, budget: taxonomy.budget });
  const orphans = await ungrounded(flows);

  if (violations.length || orphans?.length) {
    for (const v of violations) console.error(`✗ ${v.rule.padEnd(8)} ${v.detail}`);
    for (const o of orphans ?? []) console.error(`✗ grounding ${o}`);
    const total = violations.length + (orphans?.length ?? 0);
    console.error(
      `\n${total} violation(s) across ${flows.length} file(s).` +
        (orphans?.length ? '\nA control renamed in the app, or a selector typed by hand: rebuild with `npm run catalog:build` and fix the flow.' : ''),
    );
    process.exitCode = 1;
    return;
  }

  console.log(`✓ ${flows.length} files · ${demos.size} demos · ${categories.size} categories`);
  console.log(`  budget    ok  (${flows.length} variants inside ${taxonomy.budget.maxClipMs} ms)`);
  console.log(`  branding  ok  (no overrides of ${taxonomy.branding.logo} / ${taxonomy.branding.annotationColour})`);
  console.log(`  parity    ok  (${demos.size} pairs)`);
  console.log(`  layout    ok  (ids unique, one directory per category)`);
  console.log(
    orphans === null
      ? '  grounding skipped — no derived index yet; run `npm run catalog:build`'
      : '  grounding ok  (every data-testid a flow selects is in the derived index)',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
