/**
 * Discovery of the demo catalog (contracts/flow-catalog-layout.md § Discovery
 * contract): the category is the directory, the language is the filename suffix,
 * and the order is deterministic so listings and reports are stable.
 *
 * Every reader of `demos/flows/` goes through here — the runner, the authoring
 * step, the index build and the checks — so the layout rule lives in one place.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import type { Flow } from './types.ts';

/** The languages the catalog ships (FR-022). */
export type Lang = 'en' | 'es';
export const LANGS: readonly Lang[] = ['en', 'es'];

/** One flow file, with the two facts the path encodes. */
export interface DiscoveredFlow {
  /** The demo's id — the filename stem before the language suffix. */
  id: string;
  /** The taxonomy category `dir` — the containing directory's name. */
  category: string;
  /** The variant's language — the filename suffix. */
  lang: Lang;
  /** Absolute path to the file. */
  path: string;
  /** The parsed document, exactly the runner's `Flow` shape. */
  flow: Flow;
}

/** `<id>.<lang>.yaml` / `.yml`; anything else is not a variant. */
const VARIANT_RE = /^(.+)\.(en|es)\.ya?ml$/;

/** The demo id and language a filename encodes, or `null` when it is not a variant. */
export function parseFlowFileName(file: string): { id: string; lang: Lang } | null {
  const m = file.match(VARIANT_RE);
  if (!m) return null;
  return { id: m[1], lang: m[2] as Lang };
}

/**
 * The artifact key for a variant (contracts/cli.md): the id for English, so every
 * current output path is unchanged, and `<id>.es` for Spanish, so the two variants
 * of a demo can never collide.
 */
export function artifactKey(v: { id: string; lang: Lang }): string {
  return v.lang === 'en' ? v.id : `${v.id}.es`;
}

/** The catalog directory: `demos/flows/`. */
export const DEFAULT_FLOWS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'flows',
);

interface Entry {
  name: string;
  isDirectory(): boolean;
  isFile(): boolean;
}

async function listDir(dir: string): Promise<Entry[]> {
  try {
    return (await readdir(dir, { withFileTypes: true })) as unknown as Entry[];
  } catch {
    return [];
  }
}

/**
 * Walk one level of category directories and return every flow file, ordered by
 * category, then id, then language (L10). A missing directory yields `[]`.
 */
export async function discoverFlows(flowsDir: string = DEFAULT_FLOWS_DIR): Promise<DiscoveredFlow[]> {
  const out: DiscoveredFlow[] = [];
  const categories = (await listDir(flowsDir))
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();

  for (const category of categories) {
    const files = (await listDir(path.join(flowsDir, category)))
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();

    for (const file of files) {
      const parsed = parseFlowFileName(file);
      if (!parsed) continue;
      const full = path.join(flowsDir, category, file);
      const flow = parseYaml(await readFile(full, 'utf8')) as Flow;
      out.push({ id: parsed.id, category, lang: parsed.lang, path: full, flow });
    }
  }

  return out.sort(
    (a, b) =>
      a.category.localeCompare(b.category) ||
      a.id.localeCompare(b.id) ||
      LANGS.indexOf(a.lang) - LANGS.indexOf(b.lang),
  );
}

/** The demos in a discovery result, as `{id, category}` pairs (for the inventory). */
export function demoEntries(flows: DiscoveredFlow[]): { id: string; category: string }[] {
  return flows.map((f) => ({ id: f.id, category: f.category }));
}
