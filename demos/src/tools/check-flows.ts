#!/usr/bin/env node
/**
 * Check the per-flow invariants: `npm run catalog:check`.
 *
 * Every variant is in parity with its sibling, wears the shared brand, and stays
 * inside the sub-minute budget; every demo has both languages; ids are unique.
 * Pure checks live in `src/check.ts`; this is the report and the exit code.
 */
import { checkCatalog } from '../check.ts';
import { discoverFlows } from '../flows.ts';
import { loadTaxonomy } from '../taxonomy.ts';

async function main(): Promise<void> {
  const [taxonomy, flows] = await Promise.all([loadTaxonomy(), discoverFlows()]);
  const demos = new Set(flows.map((f) => f.id));
  const categories = new Set(flows.map((f) => f.category));

  const violations = checkCatalog(flows, { branding: taxonomy.branding, budget: taxonomy.budget });

  if (violations.length) {
    for (const v of violations) console.error(`✗ ${v.rule.padEnd(8)} ${v.detail}`);
    console.error(`\n${violations.length} violation(s) across ${flows.length} file(s).`);
    process.exitCode = 1;
    return;
  }

  const byRule = {
    pair: demos.size,
    branding: flows.length,
    budget: flows.length,
  };
  console.log(
    `✓ ${flows.length} files · ${demos.size} demos · ${categories.size} categories`,
  );
  console.log(`  budget   ok  (${byRule.budget} variants inside ${taxonomy.budget.maxClipMs} ms)`);
  console.log(`  branding ok  (no overrides of ${taxonomy.branding.logo} / ${taxonomy.branding.annotationColour})`);
  console.log(`  parity   ok  (${byRule.pair} pairs)`);
  console.log(`  layout   ok  (ids unique, one directory per category)`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
