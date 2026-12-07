/**
 * The preflight: prove a run can work **before** it spends the flow's own holds.
 *
 * Every check here is one a run discovers late and expensively — or not at all:
 * ffmpeg muxes the audio; a Chromium build records; a DemoClip build finishes;
 * the flows directory holds something; the app answers **and is the app**; the
 * machine's Web Audio clock runs (or the clip is silent). A run that fails one of
 * these fails after a full capture, so `flowclip --check` runs them first and says
 * which, with a level: `fail` blocks a run, `warn` lets it run but tells you what
 * will be wrong.
 *
 * The probes are injected, so the decisions are unit-tested in node with no browser
 * and no machine; `defaultDeps` is the real thing.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { describeExpect, matchesExpect, type SeenPage } from './app-expect.ts';
import { DevServer, fetchPage } from './app-server.ts';
import { findAppRoot } from './democlip.ts';
import { discoverFlows } from './flows.ts';
import type { ResolvedDemoConfig } from './config.ts';

export type CheckStatus = 'ok' | 'warn' | 'fail';

/** One line of the preflight report. */
export interface Check {
  name: string;
  status: CheckStatus;
  detail: string;
}

/** The environment a preflight asks about; the real probes in `defaultDeps`, fakes in a test. */
export interface PreflightDeps {
  /** `ffmpeg -version`'s first line, or null when ffmpeg is not on PATH. */
  ffmpegVersion(): Promise<string | null>;
  /** The Playwright Chromium executable, or null when it is not installed. */
  chromiumPath(): string | null;
  /** The DemoClip build a finish would use, or null when none is found. */
  demoClipBuild(): string | null;
  /**
   * Make the app answer — starting it when nothing does — and answer null on success,
   * or the reason it could not. This is what catches a `command` that starts a server at
   * a URL the run cannot reach (the wrong scheme, the wrong port).
   */
  ensureApp(): Promise<string | null>;
  /** The page the app serves, or null when nothing answers. */
  fetchPage(url: string): Promise<SeenPage | null>;
  /** Whether the loaded page has this selector. */
  hasSelector(url: string, selector: string): Promise<boolean>;
  /** Whether the machine's Web Audio clock runs (an output device is present). */
  audioClock(): Promise<boolean>;
  /** How many flow files a run would find in this directory. */
  flowCount(dir: string): Promise<number>;
}

/** Whether the app is reachable **and is the app** — the check that catches the port trap. */
async function appCheck(
  config: ResolvedDemoConfig,
  base: string,
  deps: PreflightDeps,
): Promise<Check> {
  // Prove a run can reach the app at all: start it when nothing answers. This is where a
  // `command` whose server never comes up at `url` (the wrong scheme, the wrong port) is
  // caught, rather than after the flow's own holds.
  const notUp = await deps.ensureApp();
  if (notUp) return { name: 'app', status: 'fail', detail: notUp };

  const page = await deps.fetchPage(base);
  if (!page) return { name: 'app', status: 'fail', detail: `nothing is answering at ${base}` };

  const expect = config.app.expect;
  if (!expect) {
    return {
      name: 'app',
      status: 'warn',
      detail:
        `something is answering at ${base} (<title>${page.title || '(none)'}</title>) ` +
        `but the config declares no app.expect, so it is not checked — ` +
        `declare one to be told when another server owns the port`,
    };
  }

  if (!matchesExpect(expect, page)) {
    return {
      name: 'app',
      status: 'fail',
      detail:
        `something else is answering at ${base}: expected ${describeExpect(expect)}, ` +
        `got <title>${page.title || '(none)'}</title>`,
    };
  }

  if (expect.selector && !(await deps.hasSelector(base, expect.selector))) {
    return {
      name: 'app',
      status: 'fail',
      detail: `the app answers at ${base} but has no "${expect.selector}" element`,
    };
  }

  return { name: 'app', status: 'ok', detail: `the app answers at ${base} (${describeExpect(expect)})` };
}

/** Run every check, in a stable order, and answer the report. */
export async function runPreflight(
  config: ResolvedDemoConfig,
  base: string = process.env.DEMO_BASE_URL || config.app.url,
  deps: PreflightDeps = makeDefaultDeps(config, base),
): Promise<Check[]> {
  const checks: Check[] = [];

  const ffmpeg = await deps.ffmpegVersion();
  checks.push(
    ffmpeg
      ? { name: 'ffmpeg', status: 'ok', detail: ffmpeg }
      : { name: 'ffmpeg', status: 'fail', detail: 'not on PATH — the audio mux needs it' },
  );

  const chromiumPath = deps.chromiumPath();
  checks.push(
    chromiumPath
      ? { name: 'browser', status: 'ok', detail: chromiumPath }
      : {
          name: 'browser',
          status: 'fail',
          detail: 'Playwright Chromium is not installed — run `npx playwright install chromium`',
        },
  );

  if (config.postprocess === 'democlip') {
    const build = deps.demoClipBuild();
    checks.push(
      build
        ? { name: 'DemoClip', status: 'ok', detail: build }
        : {
            name: 'DemoClip',
            status: 'fail',
            detail: 'no build found — set DEMOCLIP_APP=/path/to/dist, or postprocess: none',
          },
    );
  } else {
    checks.push({ name: 'DemoClip', status: 'ok', detail: 'postprocess: none — the run stops at the webm' });
  }

  const flows = await deps.flowCount(config.flowsDir);
  checks.push(
    flows > 0
      ? { name: 'flows', status: 'ok', detail: `${flows} flow file(s) under ${config.flowsDir}` }
      : { name: 'flows', status: 'warn', detail: `no flows under ${config.flowsDir}` },
  );

  checks.push(await appCheck(config, base, deps));

  const audio = await deps.audioClock();
  checks.push(
    audio
      ? { name: 'audio', status: 'ok', detail: 'the Web Audio clock runs' }
      : {
          name: 'audio',
          status: 'warn',
          detail: 'the Web Audio clock is frozen — the clip will be silent (no output device?)',
        },
  );

  return checks;
}

const SYMBOL: Record<CheckStatus, string> = { ok: '✓', warn: '!', fail: '✗' };

/** The report, one aligned line per check. */
export function formatChecks(checks: Check[]): string {
  const width = Math.max(0, ...checks.map((c) => c.name.length));
  return checks.map((c) => `${SYMBOL[c.status]} ${c.name.padEnd(width)}  ${c.detail}`).join('\n');
}

/** The worst level in the report: `fail` if any check failed, else `warn` if any warned. */
export function worstStatus(checks: Check[]): CheckStatus {
  if (checks.some((c) => c.status === 'fail')) return 'fail';
  if (checks.some((c) => c.status === 'warn')) return 'warn';
  return 'ok';
}

/** `ffmpeg -version`'s first line, or null when it cannot be run. */
function ffmpegVersion(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('ffmpeg', ['-version'], (error, stdout) => {
      resolve(error ? null : (stdout.split('\n')[0] ?? 'ffmpeg').trim());
    });
  });
}

/** Whether the loaded page has a selector — the one identity check a fetch cannot make. */
async function hasSelector(url: string, selector: string): Promise<boolean> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    return (await page.locator(selector).count()) > 0;
  } catch {
    return false;
  } finally {
    await browser.close();
  }
}

/**
 * Does the machine's Web Audio clock run? Chromium drives it from the audio device;
 * with none it freezes at ~0 s, which is exactly why a capture comes out silent.
 * Probed in the browser that would record, not with a platform command.
 */
async function probeAudioClock(): Promise<boolean> {
  const browser = await chromium.launch({
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    return await page.evaluate(async () => {
      const win = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = win.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return false;
      const context = new Ctor();
      await context.resume().catch(() => {});
      const before = context.currentTime;
      await new Promise((resolve) => setTimeout(resolve, 400));
      const advanced = context.currentTime - before > 0.05;
      await context.close();
      return advanced;
    });
  } catch {
    return false;
  } finally {
    await browser.close();
  }
}

/** An error's first line — one sentence, not a stack. */
function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0] ?? message;
}

/** The real probes: the environment, and the app server a run would drive. */
function makeDefaultDeps(config: ResolvedDemoConfig, base: string): PreflightDeps {
  return {
    ffmpegVersion,
    chromiumPath() {
      try {
        const path = chromium.executablePath();
        return path && existsSync(path) ? path : null;
      } catch {
        return null;
      }
    },
    demoClipBuild: findAppRoot,
    async ensureApp() {
      const server = new DevServer({ ...config.app, url: base });
      try {
        await server.ensure();
        return null;
      } catch (error) {
        return firstLine(error);
      } finally {
        server.stop();
      }
    },
    fetchPage,
    hasSelector,
    audioClock: probeAudioClock,
    async flowCount(dir) {
      return (await discoverFlows(dir)).length;
    },
  };
}
