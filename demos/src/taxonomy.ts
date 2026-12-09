/**
 * The taxonomy as data (contracts/taxonomy.schema.md): load `demos/taxonomy.yaml`,
 * build the capability coverage matrix, reconcile it against the flows on disk, and
 * evaluate the milestone gates (data-model.md §7, §8).
 *
 * Pure over its inputs apart from `loadTaxonomy`, so a test can drive every gate
 * with a fixture.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import type { DiscoveredFlow } from '@democlip/flowclip';

/** The shared, non-overridable brand (data-model.md §6). */
export interface Branding {
  logo?: string;
  annotationColour?: string;
  titleCard?: boolean;
}

/** The sub-minute rule (FR-011). */
export interface Budget {
  maxClipMs: number;
  titleCardAllowanceMs: number;
  actionOverheadMs: number;
}

export interface TaxonomyCategory {
  code: string;
  name: string;
  dir: string;
  surface: string;
  /** Canonical domain-category `id`s from the root `GLOSSARY.md` (the source of truth). */
  glossary: string[];
  description: string;
}

export interface Capability {
  code: string;
  category: string;
  description: string;
  deferred: boolean;
  demos: string[];
}

export interface Milestone {
  id: string;
  name: string;
  minDemosPerCategory: number;
  minDemosTotal: number;
  coverage: 'none' | 'all-non-deferred';
}

export interface Taxonomy {
  version: number;
  branding: Branding;
  budget: Budget;
  categories: TaxonomyCategory[];
  capabilities: Capability[];
  milestones: Milestone[];
}

/** `demos/` — the catalog root. */
export const DEMOS_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Load and structurally validate the committed taxonomy. */
export async function loadTaxonomy(root: string = DEMOS_ROOT): Promise<Taxonomy> {
  const file = path.join(root, 'taxonomy.yaml');
  let raw: unknown;
  try {
    raw = parseYaml(await readFile(file, 'utf8'));
  } catch (error) {
    throw new Error(`could not read ${file}: ${error instanceof Error ? error.message : error}`);
  }
  const taxonomy = raw as Taxonomy;
  const problems = taxonomyProblems(taxonomy);
  if (problems.length) {
    throw new Error(`${file} is not a valid taxonomy:\n  - ${problems.join('\n  - ')}`);
  }
  return taxonomy;
}

/** Structural problems with a taxonomy, as human-readable lines. */
export function taxonomyProblems(t: Taxonomy): string[] {
  const problems: string[] = [];
  if (!Array.isArray(t?.categories) || t.categories.length === 0) problems.push('no categories');
  if (!Array.isArray(t?.capabilities) || t.capabilities.length === 0) problems.push('no capabilities');
  if (!Array.isArray(t?.milestones) || t.milestones.length === 0) problems.push('no milestones');
  if (!t?.branding?.logo) problems.push('branding.logo is required');
  if (!t?.branding?.annotationColour) problems.push('branding.annotationColour is required');
  if (!t?.budget?.maxClipMs) problems.push('budget.maxClipMs is required');

  const categoryCodes = new Set((t?.categories ?? []).map((c) => c.code));
  for (const c of t?.capabilities ?? []) {
    if (!categoryCodes.has(c.category)) problems.push(`${c.code} references unknown category ${c.category}`);
    if (!Array.isArray(c.demos)) problems.push(`${c.code} has no demos list`);
  }
  return problems;
}

/** The demos present on disk, keyed by id (data-model.md §3). */
export interface DemoInventory {
  /** Demo ids, sorted. */
  ids: string[];
  /** Demo id → its category `dir`. */
  categoryOf: Record<string, string>;
}

export function inventoryFrom(entries: { id: string; category: string }[]): DemoInventory {
  const categoryOf: Record<string, string> = {};
  for (const e of entries) categoryOf[e.id] = e.category;
  return { ids: Object.keys(categoryOf).sort(), categoryOf };
}

export function inventoryFromFlows(flows: DiscoveredFlow[]): DemoInventory {
  return inventoryFrom(flows.map((f) => ({ id: f.id, category: f.category })));
}

/** One row of the coverage matrix (data-model.md §8). */
export interface CoverageRow {
  code: string;
  category: string;
  categoryName: string;
  deferred: boolean;
  demos: string[];
  onDisk: string[];
  covered: boolean;
}

export function coverageRows(t: Taxonomy, inv: DemoInventory): CoverageRow[] {
  const dirOf = new Map(t.categories.map((c) => [c.code, c]));
  const disk = new Set(inv.ids);
  return t.capabilities.map((c) => {
    const onDisk = c.demos.filter((id) => disk.has(id));
    return {
      code: c.code,
      category: c.category,
      categoryName: dirOf.get(c.category)?.name ?? c.category,
      deferred: Boolean(c.deferred),
      demos: c.demos,
      onDisk,
      covered: onDisk.length > 0,
    };
  });
}

/**
 * Drift between the taxonomy and the files on disk: a capability naming a demo
 * that is absent, an orphan demo no capability names, or a demo filed under the
 * wrong category (FR-017, FR-024).
 */
export function reconcile(t: Taxonomy, inv: DemoInventory): string[] {
  const problems: string[] = [];
  const disk = new Set(inv.ids);
  const claimed = new Set<string>();
  const categoryCode = new Map(t.categories.map((c) => [c.dir, c.code]));

  for (const c of t.capabilities) {
    for (const id of c.demos) {
      claimed.add(id);
      if (!disk.has(id)) {
        problems.push(`capability ${c.code} names demo "${id}", which is not on disk`);
        continue;
      }
      const expected = t.categories.find((cat) => cat.code === c.category)?.dir;
      const actual = inv.categoryOf[id];
      if (expected && actual && actual !== expected) {
        problems.push(
          `demo "${id}" is in "${actual}" but capability ${c.code} belongs to "${expected}"`,
        );
      }
    }
  }

  for (const id of inv.ids) {
    if (!claimed.has(id)) problems.push(`demo "${id}" is not listed by any capability (orphan)`);
  }
  if (categoryCode.size !== t.categories.length) problems.push('duplicate category dir');

  return problems;
}

/** One milestone's evaluation. */
export interface MilestoneResult {
  id: string;
  name: string;
  met: boolean;
  reasons: string[];
}

/** Per-category demo counts, as `{category dir → count}`. */
export function demosPerCategory(t: Taxonomy, inv: DemoInventory): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of t.categories) counts[c.dir] = 0;
  for (const id of inv.ids) {
    const category = inv.categoryOf[id];
    if (category in counts) counts[category] += 1;
  }
  return counts;
}

/**
 * Evaluate every milestone in order (FR-015…FR-018): a milestone is met when the
 * per-category floor, the total, and (for the coverage gate) every non-deferred
 * capability are satisfied — and no earlier milestone is unmet.
 */
export function milestoneReport(t: Taxonomy, inv: DemoInventory): MilestoneResult[] {
  const rows = coverageRows(t, inv);
  const counts = demosPerCategory(t, inv);
  const total = inv.ids.length;
  const gaps = rows.filter((r) => !r.deferred && !r.covered).map((r) => r.code);

  const results: MilestoneResult[] = [];
  let earlierMet = true;

  for (const m of t.milestones) {
    const reasons: string[] = [];
    for (const c of t.categories) {
      if ((counts[c.dir] ?? 0) < m.minDemosPerCategory) {
        reasons.push(`category ${c.name} has ${counts[c.dir] ?? 0} demos (needs ≥ ${m.minDemosPerCategory})`);
      }
    }
    if (total < m.minDemosTotal) reasons.push(`${total} demos (needs ≥ ${m.minDemosTotal})`);
    if (m.coverage === 'all-non-deferred' && gaps.length) {
      reasons.push(`uncovered non-deferred capabilities: ${gaps.join(', ')}`);
    }
    if (!earlierMet) reasons.push('an earlier milestone is not met');

    const met = reasons.length === 0;
    results.push({ id: m.id, name: m.name, met, reasons });
    earlierMet = earlierMet && met;
  }

  return results;
}
