/**
 * What a demo project is: the app a flow drives, where its flows and outputs live, and how
 * its clips are finished.
 *
 * flowclip is one package of code; a **project** is a config file. Graditone's sits at
 * `demos/demo.config.ts`, and every path in it is relative to that file — so another project
 * can keep its own config, flows and outputs beside its app and point flowclip at them:
 *
 *     DEMO_CONFIG=~/devel/democlip/demos/demo.config.ts flowclip <id>
 *
 * or `flowclip --config <path> <id>`. The capture engine (`runner.ts`) and the muxing
 * (`postprocess.ts`) do not read this file; only the CLI that arranges them does.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClipBranding } from './types.ts';

/** What finishes a capture into a clip, after the recording is muxed. */
export type Postprocess = 'democlip' | 'none';

/**
 * A marker that proves the app on the port is **this** app, not any server answering
 * there. A run only checks it when a project declares one, but declaring one turns the
 * commonest failure — another dev server (or the app on the other scheme) owning the
 * port — from a confusing selector timeout into a sentence.
 */
export interface AppExpect {
  /** A case-insensitive substring of the served page's `<title>`. */
  title?: string;
  /** A substring anywhere in the served HTML, for a page whose title is generic. */
  contains?: string;
  /** A CSS selector the **loaded** page must have (checked by `--check`, which has a browser). */
  selector?: string;
}

/** A project's demo settings, as its config file writes them. */
export interface DemoConfig {
  /** The app under test: where it answers, and how to start it when it does not. */
  app: {
    /** Base URL, scheme and host included, e.g. `http://localhost:5174`. */
    url: string;
    /**
     * How to start the app when nothing answers at `url` — an argument list, so nothing
     * goes through a shell. Omit it when the app is started some other way.
     */
    command?: readonly string[];
    /** Working directory for `command`; the config's directory by default. */
    cwd?: string;
    /** Extra environment for `command`. */
    env?: Record<string, string>;
    /** How to tell the app from anything else answering on the port. */
    expect?: AppExpect;
  };
  /** Where the flow files live (`<id>.<lang>.yaml`), relative to the config. Default `flows`. */
  flowsDir?: string;
  /** Where recordings and clips are written, relative to the config. Default `out`. */
  outDir?: string;
  /**
   * How a clip is finished. `democlip` (the default) imports the recording into DemoClip,
   * brands it and exports an MP4 — set `none` to keep only the muxed recording.
   */
  postprocess?: Postprocess;
  /**
   * Branding the DemoClip post-processor applies unless a flow overrides it. A project
   * that is not Graditone names its own logo (or `''` for none) and colour here.
   */
  branding?: ClipBranding;
}

/** The same config with every path absolute and every default filled in. */
export interface ResolvedDemoConfig {
  app: {
    url: string;
    command?: readonly string[];
    cwd: string;
    env: Record<string, string>;
    /** How to tell the app from anything else answering on the port, or none. */
    expect?: AppExpect;
  };
  flowsDir: string;
  outDir: string;
  postprocess: Postprocess;
  branding: ClipBranding;
  /** The config file's directory: what its relative paths were resolved from. */
  dir: string;
}

/**
 * A project's config, checked and with its paths resolved from `dir` (the config file's
 * own directory). Throws with the field that is wrong, so a mistyped config is a sentence
 * and not a browser timeout.
 */
export function resolveConfig(raw: DemoConfig, dir: string): ResolvedDemoConfig {
  if (!raw || typeof raw !== 'object') throw new Error('the demo config must export an object');
  if (!raw.app || typeof raw.app !== 'object') throw new Error('the demo config needs an `app`');

  let url: URL;
  try {
    url = new URL(String(raw.app.url));
  } catch {
    throw new Error(`app.url must be a full URL such as http://localhost:5174 (got "${raw.app.url}")`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`app.url must be http or https (got "${url.protocol}")`);
  }

  const command = raw.app.command?.map(String);
  if (command && command.length === 0) throw new Error('app.command is empty');

  const expect = normaliseExpect(raw.app.expect);

  const postprocess = raw.postprocess ?? 'democlip';
  if (postprocess !== 'democlip' && postprocess !== 'none') {
    throw new Error(`postprocess must be "democlip" or "none" (got "${postprocess}")`);
  }

  return {
    app: {
      url: url.origin + url.pathname.replace(/\/$/, ''),
      command,
      cwd: path.resolve(dir, raw.app.cwd ?? '.'),
      env: { ...(raw.app.env ?? {}) },
      ...(expect ? { expect } : {}),
    },
    flowsDir: path.resolve(dir, raw.flowsDir ?? 'flows'),
    outDir: path.resolve(dir, raw.outDir ?? 'out'),
    postprocess,
    branding: { ...(raw.branding ?? {}) },
    dir,
  };
}

/** A trimmed, non-empty string, or undefined for anything else (so a junk value is refused). */
function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Check a declared identity marker, or throw: an empty `app.expect` proves nothing. */
function normaliseExpect(expect: AppExpect | undefined): AppExpect | undefined {
  if (!expect) return undefined;
  const title = str(expect.title);
  const contains = str(expect.contains);
  const selector = str(expect.selector);
  if (!title && !contains && !selector) {
    throw new Error('app.expect needs at least one of title, contains or selector');
  }
  return { ...(title ? { title } : {}), ...(contains ? { contains } : {}), ...(selector ? { selector } : {}) };
}

/**
 * Read a project's config and resolve it. The file may `export default` the object or
 * `export const config`; its path is the caller's — a project names its own config, so
 * flowclip never guesses one.
 */
export async function loadConfig(file: string): Promise<ResolvedDemoConfig> {
  const resolved = path.resolve(file);
  if (!existsSync(resolved)) {
    throw new Error(
      `no demo config at ${resolved} — write one, or name it with --config / DEMO_CONFIG`,
    );
  }
  let loaded: { default?: DemoConfig; config?: DemoConfig };
  try {
    loaded = (await import(pathToFileURL(resolved).href)) as typeof loaded;
  } catch (error) {
    throw new Error(`could not read the demo config ${resolved}: ${(error as Error).message}`);
  }
  return resolveConfig(loaded.default ?? loaded.config ?? (loaded as unknown as DemoConfig), path.dirname(resolved));
}