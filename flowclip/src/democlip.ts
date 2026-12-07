/**
 * Post-processing, stage two: hand the clip to DemoClip.
 *
 * DemoClip is a browser studio, and it publishes its own operations on
 * `window.democlip` when a page is opened with `?agent=1` (the same surface its
 * MCP server drives). Importing a file needs no screen picker — the app's own
 * `#file-input` takes it.
 *
 * DemoClip keeps everything in the browser — projects and profiles in
 * `localStorage`, recordings in IndexedDB — and browser storage is keyed by
 * **origin**: scheme, host *and port*. So the step pins one origin per host: it
 * serves the build on a fixed port (`DEMOCLIP_PORT`, default 57364) instead of a
 * random one, and drives a **persistent** browser profile kept per **host name**.
 * That way all the work on 127.0.0.1 is one tenant — it does not move when a port
 * changes — so past demos stay openable. The browser is headful by default, so the
 * edits can be watched; `DEMOCLIP_HEADLESS=1` hides it.
 *
 * What we do with it here is deliberately small and declarative: import the
 * recording, then brand it from the flow's own metadata (logo, title,
 * description, title card) and any annotations the flow declares. The export is
 * the finished MP4.
 *
 * The app is served from a built DemoClip (a `dist/`), found via DEMOCLIP_APP
 * or the usual places. If none is found the step is skipped with a note, so a
 * capture-only run still works.
 */

import { chromium, type BrowserContext, type Download, type Page } from 'playwright';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeConstantFrameRate, probeDurationSec } from './postprocess.ts';
import {
  CAPTION_HEIGHT,
  CAPTION_Y,
  actionCueAnnotations,
  captionSpans,
} from './handoff.ts';
import type { ClipBranding, Flow, FlowPaths, StepMark } from './types.ts';

declare global {
  interface Window {
    /** DemoClip's own automation surface, published only with `?agent=1`. */
    democlip?: DemoClipSurface;
  }
}

/** As much of DemoClip's surface as we touch; the rest is reached by name. */
interface DemoClipSurface {
  describe(): { takes: unknown[]; annotations: unknown[]; length: number };
  readonly [key: string]: unknown;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
};

/**
 * Where the built DemoClip app lives — the **newest** build found, so an updated DemoClip
 * is not shadowed by a stale one.
 *
 * There can be several: a local checkout's `dist/` (rebuilt while working on DemoClip), a
 * `democlip-mcp` installed in the project, and the build in the **npx cache** the DemoClip
 * MCP runs from. Picking the first that exists meant a stale `~/devel/democlip/dist` won
 * over a newer MCP release even after the MCP was restarted. `DEMOCLIP_APP` still names one
 * outright.
 */
export function findAppRoot(): string | null {
  if (process.env.DEMOCLIP_APP) return process.env.DEMOCLIP_APP;
  const candidates = [path.join(homedir(), 'devel', 'democlip', 'dist')];
  try {
    const require = createRequire(import.meta.url);
    candidates.push(path.join(path.dirname(require.resolve('democlip-mcp/package.json')), 'app'));
  } catch {
    /* democlip-mcp is not installed in this project; fine */
  }
  // The MCP is usually run through npx, so its build lives in the npx cache.
  try {
    const cache = path.join(homedir(), '.npm', '_npx');
    for (const entry of readdirSync(cache)) {
      candidates.push(path.join(cache, entry, 'node_modules', 'democlip-mcp', 'app'));
    }
  } catch {
    /* no npx cache; fine */
  }
  const builds = candidates
    .filter((dir) => existsSync(path.join(dir, 'index.html')))
    .map((dir) => ({ dir, at: statSync(path.join(dir, 'index.html')).mtimeMs }))
    .sort((a, b) => b.at - a.at);
  return builds[0]?.dir ?? null;
}

/** The host all demo work is served from, so the tenant is one per host name. */
const DEMOCLIP_HOST = '127.0.0.1';

/** The fixed port DemoClip is served on when `DEMOCLIP_PORT` is not set. */
const DEFAULT_DEMOCLIP_PORT = 57364;

/** The port to serve DemoClip on, from `DEMOCLIP_PORT` or the fixed default. */
function demoClipPort(): number {
  const raw = process.env.DEMOCLIP_PORT;
  if (!raw) return DEFAULT_DEMOCLIP_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DEMOCLIP_PORT must be a port number, got "${raw}"`);
  }
  return port;
}

/**
 * The browser profile DemoClip keeps its projects, profiles and recordings in.
 *
 * It is persistent (not a throwaway one per run), lives in one place per user (so
 * it does not follow a worktree), and is keyed by **host name, not port** — so all
 * the demo work on a host is the same tenant. Browser storage is still per-origin,
 * so the fixed port is what keeps that origin — and its storage — from moving.
 * Override the location with `DEMOCLIP_PROFILE`.
 */
function demoClipProfileDir(): string {
  const base = process.env.DEMOCLIP_PROFILE ?? path.join(homedir(), '.democlip', 'browser');
  return path.join(base, DEMOCLIP_HOST);
}

/** Whether a launch failed because another Chromium already holds that profile. */
function profileInUse(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Opening in existing browser session|profile is already in use/i.test(message);
}

/** The browser a DemoClip step drives, and a throwaway profile to delete if it had to use one. */
interface LaunchedBrowser {
  context: BrowserContext;
  throwaway: string | null;
}

/**
 * Leave a window for the person to work in: DemoClip on the persistent profile, in a
 * detached process that outlives this run.
 *
 * The app has to keep being served while that window is used, and the server this run
 * owns dies with it. So the window and a server are one detached process
 * (`democli-studio.ts`): it reuses a server already answering (the MCP's) or starts its
 * own, opens the app, and stops serving when the window is closed. Answers whether this
 * run's server was handed over — if it was, the caller must not close it again.
 */
async function leaveDemoClipOpen(
  app: AppServer,
  root: string,
  port: number,
  profile: string,
  locale?: string,
): Promise<boolean> {
  if (app.owned) {
    await app.close();
    for (let i = 0; i < 20 && (await demoClipServingAt(app.origin)); i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  const studio = fileURLToPath(new URL('./democli-studio.ts', import.meta.url));
  const child = spawn(
    process.execPath,
    [studio, root, String(port), profile, ...(locale ? [locale] : [])],
    { detached: true, stdio: 'ignore' },
  );
  child.unref();
  console.log(`  · DemoClip window → ${app.origin} (left open for review and publishing)`);
  return true;
}

/**
 * Open DemoClip's browser on its persistent profile.
 *
 * One Chromium at a time can hold a profile: the DemoClip MCP's window, or a browser
 * left behind by an earlier run, makes the launch answer “Opening in existing browser
 * session”. That is the person's window, so it is not ours to take over or close — but
 * it should not cost the run its finished file either. When that happens the export
 * runs from a throwaway profile instead: the MP4 and its sidecar are made, and the
 * person's window is left exactly as it was. The clip just does not land in their
 * DemoClip tenant, which the warning says.
 */
async function launchDemoClip(profile: string, locale?: string): Promise<LaunchedBrowser> {
  const options = {
    headless: process.env.DEMOCLIP_HEADLESS === '1',
    viewport: null,
    acceptDownloads: true,
    args: ['--no-first-run', '--no-default-browser-check'],
    ...(locale ? { locale } : {}),
  };
  try {
    return { context: await chromium.launchPersistentContext(profile, options), throwaway: null };
  } catch (error) {
    if (!profileInUse(error)) throw error;
  }
  const throwaway = await mkdtemp(path.join(tmpdir(), 'democlip-profile-'));
  console.warn(
    '  ! DemoClip: its browser profile is in use (a DemoClip window or the MCP has it);\n' +
      '    exporting from a throwaway profile — the file is made, the clip stays out of that window',
  );
  try {
    const context = await chromium.launchPersistentContext(throwaway, options);
    return { context, throwaway };
  } catch (error) {
    await rm(throwaway, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

interface AppServer {
  origin: string;
  /** Whether this run started it — and so may stop it — or only found it answering. */
  owned: boolean;
  close: () => Promise<void>;
}

/** How a served DemoClip page is told from a stranger already on the port. */
const DEMOCLIP_TITLE = /<title>\s*DemoClip\s*<\/title>/i;

/** Whether DemoClip is already served at `origin` — the MCP's own server, or a run's. */
async function demoClipServingAt(origin: string): Promise<boolean> {
  try {
    const response = await fetch(`${origin}/`);
    return response.ok && DEMOCLIP_TITLE.test(await response.text());
  } catch {
    return false;
  }
}

/**
 * The DemoClip server for the fixed origin. If DemoClip already answers there — the
 * DemoClip MCP's own server, most often — it is **reused**, so the harness and the
 * person are on the same origin; otherwise this run serves the build itself. Serving
 * on the fixed port is what keeps the origin, and so the app's browser storage, from
 * moving between runs.
 */
async function ensureDemoClipServer(root: string, port: number): Promise<AppServer> {
  const origin = `http://${DEMOCLIP_HOST}:${port}`;
  if (await demoClipServingAt(origin)) {
    console.log(`  · DemoClip already served at ${origin}; reusing that server`);
    return { origin, owned: false, close: async () => {} };
  }
  return serveDirectory(root, port);
}

/**
 * A tiny static server, because the app is a folder of files. It binds the fixed
 * DemoClip port, so the origin is stable across runs and the app's browser storage
 * stays the same tenant. A port already in use by something that is not DemoClip is
 * a plain error — silently falling back to another port would split the tenant.
 */
export async function serveDirectory(root: string, port: number): Promise<AppServer> {
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      let file = path.normalize(path.join(root, pathname));
      if (!file.startsWith(root)) {
        res.writeHead(403).end();
        return;
      }
      if (existsSync(file) && (await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      if (!existsSync(file)) file = path.join(root, 'index.html'); // SPA fallback
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, DEMOCLIP_HOST, () => resolve());
  }).catch((error: unknown) => {
    server.close();
    if ((error as { code?: string }).code === 'EADDRINUSE') {
      throw new Error(
        `DemoClip port ${port} is already in use — set DEMOCLIP_PORT to another ` +
          `port, or free it (another demo run or DemoClip server may hold it)`,
      );
    }
    throw error;
  });
  return {
    origin: `http://${DEMOCLIP_HOST}:${port}`,
    owned: true,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export interface DemoClipOptions {
  out: string;
  /** The recorded step marks — their captions become DemoClip text annotations. */
  marks?: StepMark[];
  /**
   * The artifact key that names the outputs (`<id>` for English, `<id>.es` for
   * Spanish). Defaults to the flow's id, which is the English key.
   */
  key?: string;
  /**
   * Leave a DemoClip window open on the persistent profile when the export is done, so
   * the person can review, improve and publish the clip in the app. Off by default.
   * Skipped when the profile was busy and the run used a throwaway one.
   */
  leaveOpen?: boolean;
  /**
   * The browser locale the DemoClip windows use (`es-ES` for a Spanish demo), so the
   * app's own UI — the export window and the one left open to work in — matches it.
   * The clip itself is unaffected.
   */
  locale?: string;
  /**
   * The project's branding, used when a flow names none: the logo it wears, the colour
   * its captions are made in, and whether the export opens with a title card. Empty
   * values mean "none": a project that is not Graditone is not branded as it.
   */
  branding?: ClipBranding;
}

/** Run the flow's post-processing in DemoClip. Returns the exported file, or null. */
export async function postProcessWithDemoClip(
  flow: Flow,
  paths: FlowPaths,
  { out, marks = [], key, leaveOpen = false, locale, branding = {} }: DemoClipOptions,
): Promise<string | null> {
  if (!existsSync(paths.muxed)) {
    console.warn('  ! DemoClip: no muxed recording to post-process');
    return null;
  }
  const appRoot = findAppRoot();
  if (!appRoot) {
    console.warn('  ! DemoClip: no build found (set DEMOCLIP_APP=/path/to/dist); skipping');
    return null;
  }
  const built = statSync(path.join(appRoot, 'index.html')).mtime;
  console.log(
    `  · DemoClip: app ${appRoot} (build ${built.toLocaleString('en-GB', {
      dateStyle: 'short',
      timeStyle: 'short',
    })})`,
  );

  const app = await ensureDemoClipServer(appRoot, demoClipPort());
  const profile = demoClipProfileDir();
  await mkdir(profile, { recursive: true });
  let context: BrowserContext | undefined;
  let throwaway: string | null = null;
  let serverKept = false;
  try {
    // A persistent profile, so the projects and profiles the app writes in
    // localStorage (and the recordings in IndexedDB) outlive the run — or a
    // throwaway one when another browser already holds it (see launchDemoClip).
    const launched = await launchDemoClip(profile, locale);
    context = launched.context;
    throwaway = launched.throwaway;
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${app.origin}/?agent=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.democlip), undefined, { timeout: 30_000 });

    const call = (surfacePath: string, ...args: unknown[]): Promise<unknown> =>
      page.evaluate(
        ([target, callArgs]) => {
          const parts = target.split('.');
          let owner = (window.democlip ?? {}) as Record<string, unknown>;
          for (const part of parts.slice(0, -1)) owner = owner[part] as Record<string, unknown>;
          const fn = owner[parts[parts.length - 1]];
          return (fn as (...a: unknown[]) => unknown).apply(owner, callArgs);
        },
        [surfacePath, args] as [string, unknown[]],
      );

    // 0. Always start from a **clean clip**, the way the app's own **New** does.
    //    DemoClip's tenant is one per host and persists between runs; importing a take
    //    adds it *to the current clip* and `edit.annotate` appends, so a clip left
    //    behind by an earlier run keeps its take and its captions — the next export
    //    then carries both, every caption doubled, over a length that is the sum of
    //    the two recordings. `#btn-new` is that New control: hidden while there is no
    //    clip, so it is clicked through the DOM rather than through Playwright's
    //    actionability, and its effect is verified rather than assumed.
    const inspect = (): Promise<{ takes: unknown[]; annotations: unknown[] }> =>
      page.evaluate(() => window.democlip!.describe()) as Promise<{
        takes: unknown[];
        annotations: unknown[];
      }>;

    const held = await inspect();
    const hadAClip = held.takes.length > 0 || held.annotations.length > 0;
    const clicked = await page.evaluate(() => {
      const newClip = document.getElementById('btn-new');
      newClip?.click();
      return Boolean(newClip);
    });
    if (!clicked) {
      throw new Error(
        'DemoClip has no New control (#btn-new), so a clean clip cannot be guaranteed.',
      );
    }

    let empty = false;
    for (let attempt = 0; attempt < 20 && !empty; attempt += 1) {
      const now = await inspect();
      empty = now.takes.length === 0 && now.annotations.length === 0;
      if (!empty) await page.waitForTimeout(250);
    }
    console.log(
      `  · DemoClip: started from a clean clip` +
        (hadAClip
          ? ` (it held ${held.takes.length} take(s), ${held.annotations.length} annotation(s))`
          : ''),
    );
    if (!empty) {
      throw new Error(
        'DemoClip would not give a clean clip, so the export would mix recordings and captions — ' +
          'run the demo with a fresh DEMOCLIP_PROFILE (see flowclip/README.md).',
      );
    }

    // 1. Import the recording — the app's own Import input, no picker.
    await page.locator('#file-input').setInputFiles(paths.muxed);
    await page.waitForFunction(() => window.democlip!.describe().takes.length > 0, undefined, {
      timeout: 30_000,
    });

    // 2. Brand it from the flow, the way a person would in the properties panel.
    //
    //    The clip's **watermark** — the logo and the title over the whole picture — is placed
    //    in answer to the **add to video** switch, not to the properties alone: the app gates
    //    the whole watermark on it (`src/ui/clip/watermark.ts`), so setting the logo and the
    //    title while the switch is off places nothing, and waiting for the mark then would
    //    time out. The switch cannot be turned on first, either: it refuses to move until
    //    there is a title, a description, a logo or a URL to put on the card. So the
    //    properties go first, the switch follows, and the watermark is waited for **after**
    //    the switch — the mark and the line are placed together then, and the export must not
    //    start until they have been.
    //
    //    The colour goes first of all: it paints new annotations, and the title line is made
    //    after it, so the line is born in the right colour. The app chains its own watermark
    //    syncs, so a change queued behind another is not lost and the properties may be set
    //    one after another.
    const logo = flow.democlip?.logo ?? branding.logo ?? '';
    const title = flow.title;
    const description = typeof flow.description === 'string' ? flow.description.trim() : '';
    const colour = flow.democlip?.annotationColour ?? branding.annotationColour;
    if (colour) await call('edit.setClipProperty', 'annotationColour', colour);
    if (logo) await call('edit.setClipProperty', 'logo', logo);
    if (title) await call('edit.setClipProperty', 'title', title);
    if (description) await call('edit.setClipProperty', 'description', description);
    if ((flow.democlip?.titleCard ?? branding.titleCard) !== false) {
      await call('edit.setClipProperty', 'addToExport', 'true');
      // The switch is what places the watermark, so this is where the mark and the line
      // arrive; wait for them before the export reads the clip.
      if (logo) await waitForClipAnnotation(page, 'watermark', 'logo');
      if (title) await waitForClipAnnotation(page, 'watermark-title', 'title line');
    }

    // 3. Captions — placed as DemoClip text annotations, never burned into the
    //    recording, so the author can adjust them in DemoClip. The clip's length is read
    //    once, for the captions and for the action cues below.
    const durationSec = await probeDurationSec(paths.muxed).catch(() => 0);
    await addCaptions(call, durationSec, marks);

    // 4. The flow's own annotations, and the action cues it asked for — an arrow at each
    //    control and a sound when it lands (`democlip.actionCues`).
    const annotations = [
      ...(flow.democlip?.annotations ?? []),
      ...actionCueAnnotations(flow, marks, durationSec),
    ];
    for (const annotation of annotations) {
      await call('edit.annotate', annotation.kind, annotation);
    }

    // 5. Export the finished MP4 with its annotations drawn in — that is the
    //    clip to send out.
    const target = path.join(out, `${key ?? flow.id}.mp4`);
    await exportClip(page, call, 'mp4', 'drawn', [target]);
    console.log(`  ✓ DemoClip → ${path.basename(target)}`);

    // 6. Also export the editable pair: the same clip with the annotations *carried*
    //    in a `.democlip.json` sidecar beside a caption-free video. `import_take`
    //    reads the sidecar back, so the author can reopen the demo in DemoClip and
    //    move, reword or restyle the captions the flow declared. Set
    //    DEMO_NO_EDITABLE=1 to skip it.
    if (!process.env.DEMO_NO_EDITABLE) {
      const editDir = path.join(out, 'edit');
      await mkdir(editDir, { recursive: true });
      const editVideo = path.join(editDir, `${key ?? flow.id}.mp4`);
      await exportClip(page, call, 'mp4', 'carried', [editVideo, sidecarPathFor(editVideo)]);
      console.log(`  ✓ DemoClip editable → ${path.relative(process.cwd(), editVideo)}`);
    }

    await context.close();
    context = undefined;

    // 7. Leave the person somewhere to continue: a DemoClip window on the persistent
    //    profile, detached so it outlives this run. A throwaway profile is the one case
    //    where there is no window to leave the clip in — another one already holds the
    //    real profile, and this clip is not there.
    if (leaveOpen) {
      if (throwaway) {
        console.warn(
          '  ! DemoClip: its profile was busy, so this clip has no window to be reviewed in;\n' +
            '    close that window and run again to leave the clip in it',
        );
      } else {
        serverKept = await leaveDemoClipOpen(app, appRoot, demoClipPort(), profile, locale);
      }
    }
    return target;
  } catch (error) {
    console.warn(`  ! DemoClip step failed: ${(error as Error).message}`);
    return null;
  } finally {
    if (context) await context.close().catch(() => {});
    if (throwaway) await rm(throwaway, { recursive: true, force: true }).catch(() => {});
    if (!serverKept) await app.close();
  }
}

/**
 * Wait until the clip wears the watermark annotation `id` — `watermark` for the logo's mark,
 * `watermark-title` for the line under it.
 *
 * The app places the watermark asynchronously, and only once **add to video** is on: it
 * fetches and decodes the logo's picture, then makes the mark and the line over the whole
 * clip. The export must not start until both are on the clip, or the clip would be exported
 * without its branding. A mark that does not arrive is reported rather than thrown — the
 * export is still worth having, and a missing watermark is better said out loud than an
 * export lost.
 */
async function waitForClipAnnotation(
  page: Page,
  id: string,
  what: string,
  timeout = 15_000,
): Promise<void> {
  try {
    await page.waitForFunction(
      (annotationId) =>
        (window.democlip!.describe().annotations as Array<{ id: string }>).some(
          (annotation) => annotation.id === annotationId,
        ),
      id,
      { timeout },
    );
  } catch {
    console.warn(
      `  ! DemoClip: the clip's ${what} watermark did not appear; the export will lack it`,
    );
  }
}

/** The sidecar name for a video: its name with the extension replaced by `.democlip.json`. */
function sidecarPathFor(video: string): string {
  const dot = video.lastIndexOf('.');
  return `${dot > 0 ? video.slice(0, dot) : video}.democlip.json`;
}

/**
 * Ask DemoClip to export the clip and catch the file(s) it downloads.
 *
 * `annotations` is `drawn` — the picture carries them — or `carried`, which writes a
 * caption-free video plus a `.democlip.json` sidecar beside it, the pair `import_take`
 * brings back whole. `destinations` are the paths to save to; the sidecar is told
 * apart by its name, so their order does not matter.
 */
async function exportClip(
  page: Page,
  call: (surfacePath: string, ...args: unknown[]) => Promise<unknown>,
  target: 'mp4' | 'webm',
  annotations: 'drawn' | 'carried',
  destinations: string[],
): Promise<void> {
  const wanted = destinations.length;
  const files: Download[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const collected = new Promise<Download[]>((resolve, reject) => {
    const onDownload = (download: Download): void => {
      files.push(download);
      if (files.length >= wanted) {
        if (timer) clearTimeout(timer);
        page.off('download', onDownload);
        resolve(files);
      }
    };
    timer = setTimeout(() => {
      page.off('download', onDownload);
      reject(new Error(`export produced ${files.length} of ${wanted} file(s)`));
    }, 300_000);
    page.on('download', onDownload);
  });

  const result = (await call('out.export', target, annotations)) as
    | { ok?: boolean; reason?: string }
    | undefined;
  if (result?.ok === false) throw new Error(`export refused: ${result.reason}`);
  await saveDownloads(await collected, destinations);

  // DemoClip writes a **variable-rate** movie: its frames do not share one duration,
  // so QuickTime plays it but shows no time and will not scrub it. Rewrite the media
  // files at a constant rate; the `.democlip.json` sidecar is not media.
  for (const file of destinations.filter((d) => /\.(mp4|webm)$/.test(d))) {
    const rate = await makeConstantFrameRate(file);
    if (rate) console.log(`  · normalised ${path.basename(file)} to a constant ${rate}`);
  }
}

/** Save the downloads, pairing a carried sidecar with the video it belongs to. */
async function saveDownloads(downloads: Download[], destinations: string[]): Promise<void> {
  if (downloads.length === 1) {
    await downloads[0].saveAs(destinations[0]);
    return;
  }
  const isSidecar = (file: Download): boolean => file.suggestedFilename().endsWith('.democlip.json');
  const sidecar = downloads.find(isSidecar);
  const video = downloads.find((file) => !isSidecar(file)) ?? downloads[0];
  const videoDest = destinations.find((dest) => !dest.endsWith('.democlip.json')) ?? destinations[0];
  const sidecarDest = destinations.find((dest) => dest.endsWith('.democlip.json'));
  await video.saveAs(videoDest);
  if (sidecar && sidecarDest) await sidecar.saveAs(sidecarDest);
}

/**
 * Place each caption as a DemoClip text annotation over the stretch its step owns, derived
 * from the recorded marks. The colour is the clip's own — set to the Graditone orange before
 * this runs, so captions are not the app's default red. The position is bottom-ish and
 * horizontally centred (DemoClip centres text by default). The span arithmetic lives in
 * `handoff.ts`, so this path and the MCP hand-off place captions identically.
 */
async function addCaptions(
  call: (surfacePath: string, ...args: unknown[]) => Promise<unknown>,
  durationSec: number,
  marks: StepMark[],
): Promise<void> {
  if (!(durationSec > 0)) {
    console.warn('  ! DemoClip: could not read the clip duration; captions not placed');
    return;
  }

  for (const caption of captionSpans(marks, durationSec)) {
    await call('edit.annotate', 'text', {
      span: caption.span,
      text: caption.text,
      y: CAPTION_Y,
      height: CAPTION_HEIGHT,
    });
  }
}
