#!/usr/bin/env node
/**
 * The coverage report: `npm run coverage:report [--expect M1,M2]`.
 *
 * Reconciles `demos/taxonomy.yaml` against the flows on disk, prints the capability
 * matrix and the milestone gates, and fails when the taxonomy drifts from the files
 * or a milestone named by `--expect` is not met (contracts/cli.md).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverFlows } from '@alvarodelcastillo/flowclip';
import {
  coverageRows,
  demosPerCategory,
  inventoryFromFlows,
  loadTaxonomy,
  milestoneReport,
  reconcile,
} from '../taxonomy.ts';

const FLOWS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'flows');

function expected(argv: string[]): string[] {
  const i = argv.indexOf('--expect');
  const value = i >= 0 ? argv[i + 1] : undefined;
  if (!value) return [];
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

async function main(): Promise<void> {
  const expect = expected(process.argv.slice(2));
  const [taxonomy, flows] = await Promise.all([loadTaxonomy(), discoverFlows(FLOWS_DIR)]);

  const inventory = inventoryFromFlows(flows);
  const rows = coverageRows(taxonomy, inventory);
  const drift = reconcile(taxonomy, inventory);
  const milestones = milestoneReport(taxonomy, inventory);
  const counts = demosPerCategory(taxonomy, inventory);

  console.log('Capability  Category                  Deferred  Demos');
  for (const row of rows) {
    const demos = row.onDisk.length ? row.onDisk.join(', ') : '—';
    const flag = row.deferred ? 'YES' : row.covered ? 'no' : 'GAP';
    console.log(
      `${row.code.padEnd(11)} ${row.categoryName.padEnd(25)} ${(row.deferred ? 'YES' : 'no').padEnd(9)} ${flag === 'GAP' ? `GAP  ${demos}` : demos}`,
    );
  }

  console.log('\nDemos per category');
  for (const category of taxonomy.categories) {
    console.log(`  ${category.name.padEnd(25)} ${counts[category.dir] ?? 0} demos (${(counts[category.dir] ?? 0) * 2} files)`);
  }
  console.log(`  ${'TOTAL'.padEnd(25)} ${inventory.ids.length} demos (${flows.length} files)`);

  console.log('\nMilestones');
  const failed = new Set<string>();
  for (const m of milestones) {
    console.log(`  ${m.id}  ${m.met ? 'met    ' : 'NOT met'}`);
    for (const reason of m.reasons) console.log(`      · ${reason}`);
    if (!m.met) failed.add(m.id);
  }

  const deferred = rows.filter((r) => r.deferred).map((r) => r.code);
  if (deferred.length) console.log(`\nDeferred: ${deferred.join(', ')} — not counted`);

  let exitCode = 0;
  if (drift.length) {
    console.error('\nThe taxonomy and the files on disk disagree:');
    for (const problem of drift) console.error(`  ✗ ${problem}`);
    exitCode = 1;
  } else {
    console.log('\n✓ taxonomy reconciled with the flows on disk');
  }

  for (const id of expect) {
    if (failed.has(id)) {
      console.error(`\n✗ expected milestone ${id} is not met`);
      exitCode = 1;
    } else if (!milestones.some((m) => m.id === id)) {
      console.error(`\n✗ unknown milestone ${id}`);
      exitCode = 1;
    }
  }

  if (exitCode) process.exitCode = exitCode;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
