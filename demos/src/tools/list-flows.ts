#!/usr/bin/env node
/**
 * List the demo catalog, grouped by category: `npm run flows:list`.
 *
 * Reads `demos/taxonomy.yaml` for the category order and names, and the flows on
 * disk for what each demo actually is. Produces no video (FR-020, SC-007).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverFlows } from '@alvarodelcastillo/flowclip';
import { loadTaxonomy } from '../taxonomy.ts';

const DEMOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const relative = (p: string): string => path.relative(DEMOS, p);

async function main(): Promise<void> {
  const [taxonomy, flows] = await Promise.all([loadTaxonomy(), discoverFlows(path.join(DEMOS, 'flows'))]);

  const byId = new Map<string, typeof flows>();
  for (const f of flows) byId.set(f.id, [...(byId.get(f.id) ?? []), f]);

  const categoryOf = new Map(taxonomy.categories.map((c) => [c.dir, c]));
  let total = 0;

  for (const category of taxonomy.categories) {
    const ids = [...byId.keys()].filter((id) => byId.get(id)?.[0].category === category.dir).sort();
    console.log(`\n${category.code}. ${category.name}  (${category.dir}/)`);
    if (!ids.length) {
      console.log('  (no demos yet)');
      continue;
    }
    for (const id of ids) {
      const variants = byId.get(id) ?? [];
      const en = variants.find((v) => v.lang === 'en');
      const title = en?.flow.title ?? '(no English variant)';
      const files = variants.map((v) => relative(v.path)).join('  ');
      console.log(`  ${id.padEnd(32)} ${title}`);
      console.log(`  ${''.padEnd(32)} ${files}`);
      total += 1;
    }
  }

  const orphan = [...byId.keys()].filter((id) => !categoryOf.has(byId.get(id)?.[0].category ?? ''));
  if (orphan.length) console.log(`\n(uncategorised: ${orphan.join(', ')})`);
  console.log(`\n${total} demos · ${flows.length} files · ${taxonomy.categories.length} categories`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
