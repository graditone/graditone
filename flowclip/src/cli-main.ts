/**
 * flowclip — turn a described flow into a demo video.
 *
 * What app it drives, where the flows live and how a clip is finished come from a
 * project config, named by `--config` or `DEMO_CONFIG`, or by the project that invokes
 * flowclip (`cli-main.ts`'s `defaultConfig`; see `src/config.ts`).
 *
 *   flowclip <id>                    # one demo, English (the default)
 *   flowclip <id> --lang es          # the Spanish variant
 *   flowclip <id> --lang all         # both variants of the demo
 *   flowclip --all                   # every demo, English
 *   flowclip --list                  # list the catalog, grouped by category
 *   DEMO_HEADFUL=1 flowclip <id>     # watch it happen in a real window
 *   flowclip --handoff <id>          # capture only; write the DemoClip plan
 *
 * A **demo** is an English + Spanish pair of flows under
 * `flows/<category>/<id>.en.yaml` and `<id>.es.yaml`, so a run has to say which
 * variant to capture — `--lang` defaults to English. The **artifact key** is the demo
 * id for English and `<id>.es` for Spanish, so the two variants of a demo can never
 * collide in `out/`.
 *
 * It makes sure the app is served, records the flow and muxes in the audio. Then,
 * unless --handoff / DEMO_HANDOFF=1 asks it to stop at the recording, it finishes
 * the clip in DemoClip. `--handoff` is the agent path: the recording and a
 * `<key>.democlip-plan.json` are left for the DemoClip **MCP** to apply in the
 * window the person can see, so the clip stays open for them to evolve by hand.
 * (DEMO_SKIP_DEMOCLIP=1 also stops at the recording, but writes no plan.)
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { runFlow } from './runner.ts';
import { muxWithAudio, audioDelayMs, defaultPaths, probeDurationSec } from './postprocess.ts';
import { postProcessWithDemoClip } from './democlip.ts';
import { buildHandoffPlan, handoffInstructions } from './handoff.ts';
import { parseArgs } from './cli.ts';
import { batchSeconds, formatDuration, progressLine, runSeconds } from './estimate.ts';
import { artifactKey, discoverFlows } from './flows.ts';
import { loadConfig, type ResolvedDemoConfig } from './config.ts';
import type { DiscoveredFlow } from './flows.ts';

// Arguments are parsed in `./cli.ts`, so the parsing can be tested without a browser.

async function reachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.status < 500;
  } catch {
    return false;
  }
}

/**
 * The dev server a run drives. It starts one when nothing answers on the base URL — and,
 * because a batch outlives any one demo, checks again before each demo and starts a fresh
 * one if the server it found or started has gone (a stale process, a crash, another run
 * stopping the server it shared). Without that, one dead server fails every demo after it.
 */
class DevServer {
  private child: ChildProcess | null = null;
  private readonly app: ResolvedDemoConfig['app'];

  constructor(app: ResolvedDemoConfig['app']) {
    this.app = app;
  }

  async ensure(): Promise<void> {
    if (await reachable(this.app.url)) return;
    if (!this.app.command?.length) {
      throw new Error(
        `nothing is answering at ${this.app.url}, and the config gives no app.command to start it`,
      );
    }
    const restarting = this.child !== null;
    this.child?.kill();
    this.child = null;
    console.log(
      restarting
        ? `· the app stopped answering; starting it again at ${this.app.url}…`
        : `· starting the app at ${this.app.url}…`,
    );
    const [program, ...args] = this.app.command;
    const child = spawn(program!, args, {
      cwd: this.app.cwd,
      env: { ...process.env, ...this.app.env },
      stdio: 'ignore',
    });
    for (let i = 0; i < 160; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      if (await reachable(this.app.url)) {
        this.child = child;
        return;
      }
      if (child.exitCode !== null) break;
    }
    throw new Error(`the app did not come up at ${this.app.url}`);
  }

  /** Stop the server this run started. One it found already answering is left alone. */
  stop(): void {
    this.child?.kill();
    this.child = null;
  }

  /**
   * Start over after the server has gone: stop the child this run started, wait for the
   * port to stop answering (a dying process may hold it for a moment), then ensure a
   * fresh one. A server the run only found answering is left to come back on its own.
   */
  async restart(): Promise<void> {
    this.child?.kill();
    this.child = null;
    for (let i = 0; i < 40 && (await reachable(this.app.url)); i += 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
    await this.ensure();
  }
}

/** Whether an error is the app's server being gone, rather than a flow that did not match. */
function isServerGone(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /ERR_CONNECTION_REFUSED|ECONNREFUSED/.test(message);
}

/**
 * Run a demo — once more if its browser could not reach the app. A long batch must not
 * lose every demo after it because the shared dev server went away between two of them;
 * a flow that failed to match its selectors is rethrown untouched.
 */
async function withServerRetry<T>(server: DevServer, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isServerGone(error)) throw error;
    console.warn('  ! the app stopped answering; restarting the dev server and retrying this demo');
    await server.restart();
    return run();
  }
}

/** The browser locale a variant records in: the app's UI follows `navigator.language`. */
function localeFor(lang: DiscoveredFlow['lang']): string {
  return lang === 'es' ? 'es-ES' : 'en-GB';
}

/** The catalog listing: grouped by category, each variant with its language. */
function printCatalog(flows: DiscoveredFlow[]): void {
  let category = '';
  for (const f of flows) {
    if (f.category !== category) {
      category = f.category;
      console.log(`\n${category}/`);
    }
    console.log(`  ${f.id.padEnd(32)} ${f.lang}  ${f.flow.title}`);
  }
}

/**
 * Run the CLI: pick the variant(s), make sure the app is served, capture, mux, and
 * finish. `defaultConfig` is the config a project that embeds flowclip names, used when
 * neither `--config` nor `DEMO_CONFIG` does.
 */
export async function runCli(
  argv: string[],
  options: { defaultConfig?: string } = {},
): Promise<void> {
  const { flags, ids, lang, config: namedConfig } = parseArgs(argv);
  const configPath = namedConfig ?? options.defaultConfig ?? process.env.DEMO_CONFIG;
  if (!configPath) {
    throw new Error(
      'no demo config — name one with --config, DEMO_CONFIG, or a project that runs flowclip',
    );
  }
  const config = await loadConfig(configPath);
  const base = process.env.DEMO_BASE_URL || config.app.url;
  // Capture only and leave a plan for the DemoClip MCP: the agent applies it in
  // the visible window, which then stays open for the person to edit by hand.
  const handoff = flags.has('--handoff') || process.env.DEMO_HANDOFF === '1';
  if (handoff && config.postprocess === 'none') {
    throw new Error('--handoff needs the democlip post-process, but this config sets postprocess: none');
  }

  const flows = await discoverFlows(config.flowsDir);

  if (flags.has('--list')) {
    printCatalog(flows);
    return;
  }

  const selected = flows.filter(
    (f) => (flags.has('--all') || ids.includes(f.id)) && (lang === 'all' || f.lang === lang),
  );
  if (selected.length === 0) {
    const known = [...new Set(flows.map((f) => f.id))].join(', ');
    console.error(`no flow matched. Known demos: ${known}`);
    process.exitCode = 1;
    return;
  }

  await mkdir(config.outDir, { recursive: true });
  const server = new DevServer({ ...config.app, url: base });

  // The estimate is the model in `estimate.ts`, calibrated on the first real runs: a
  // demo's own holds, plus a cost per action, plus the pipeline around the capture.
  const several = selected.length > 1;
  if (several) {
    const total = batchSeconds(selected.map((f) => f.flow));
    console.log(`· ${selected.length} demos · about ${formatDuration(total)}`);
  }

  try {
    for (const [index, discovered] of selected.entries()) {
      // A batch can outlive the server it started with; make sure one answers before
      // the browser opens, rather than failing the demo on a dead connection.
      await server.ensure();
      const key = artifactKey(discovered);
      const flow = discovered.flow;
      const expected = runSeconds(flow);
      console.log(`\n▶ ${key} — ${flow.title}  (about ${formatDuration(expected)})`);
      const started = Date.now();
      let lineLength = 0;
      const capture = await withServerRetry(server, () =>
        runFlow(flow, {
          base,
          out: config.outDir,
          headless: !process.env.DEMO_HEADFUL,
          key,
          locale: localeFor(discovered.lang),
          root: config.dir,
          // One line, rewritten in place, and only when a person is watching: a pasted
          // log stays readable.
          onStep: (done, total, elapsedMs) => {
            if (!process.stdout.isTTY) return;
            const line = progressLine({
              done,
              total,
              elapsedSec: elapsedMs / 1000,
              expectedSec: expected,
              // `columns` can be 0 on a pty with no size, which `??` would pass through.
              width: process.stdout.columns || 80,
            });
            // Pad to the previous line's length so nothing of it is left behind.
            process.stdout.write(`\r${line.padEnd(lineLength)}`);
            lineLength = Math.max(lineLength, line.length);
          },
        }),
      );
      if (lineLength) process.stdout.write(`\r${' '.repeat(lineLength)}\r`);
      const paths = defaultPaths(config.outDir, key);

      if (capture.pageErrors.length) {
        console.warn(`  ! ${capture.pageErrors.length} page error(s): ${capture.pageErrors[0]}`);
      }

      const delayMs = audioDelayMs(capture.timeline, capture.videoStartMs);
      if (process.env.DEMO_DEBUG) {
        console.log('  · steps:', capture.marks.map((m) => `${Math.round(m.at)}ms`).join(', '));
        console.log('  · audio timeline:', JSON.stringify(capture.timeline));
      }
      const muxed = await muxWithAudio(
        { video: paths.video, audio: capture.audio ? paths.audio : null, delayMs },
        paths.muxed,
      );
      console.log(
        '  ✓ recorded video · muxed' +
          (muxed.hasAudio ? ` (+${muxed.delayMs} ms audio delay)` : ' (silent)') +
          ` → ${path.relative(process.cwd(), paths.muxed)}`,
      );

      if (handoff) {
        // Stop at the recording. The DemoClip MCP finishes the clip in the window
        // the person can see, from this plan, and leaves it open to evolve by hand.
        const seconds = await probeDurationSec(paths.muxed).catch(() => 0);
        const plan = buildHandoffPlan(flow, capture.marks, seconds, key, config.branding);
        const planPath = path.join(config.outDir, `${key}.democlip-plan.json`);
        await writeFile(planPath, `${JSON.stringify(plan, null, 2)}\n`);
        console.log(handoffInstructions(plan, paths.muxed, planPath));
      } else if (!process.env.DEMO_SKIP_DEMOCLIP && config.postprocess !== 'none') {
        // Leave a DemoClip window open when the run is the one a person is watching: a
        // single demo, or the last of a batch. Headless runs keep no window, and
        // DEMO_NO_OPEN=1 turns it off for a scripted run.
        const leaveOpen =
          process.env.DEMO_NO_OPEN !== '1' &&
          process.env.DEMOCLIP_HEADLESS !== '1' &&
          (several ? index === selected.length - 1 : true);
        await postProcessWithDemoClip(flow, paths, {
          out: config.outDir,
          marks: capture.marks,
          key,
          leaveOpen,
          locale: localeFor(discovered.lang),
          branding: config.branding,
        });
      }

      const took = (Date.now() - started) / 1000;
      console.log(`  · done in ${took.toFixed(1)}s`);
      if (several) {
        const left = selected.slice(index + 1).reduce((total, f) => total + runSeconds(f.flow), 0);
        console.log(`  · ${index + 1}/${selected.length} done · about ${formatDuration(left)} left`);
      }
    }
  } finally {
    server.stop();
  }
}
