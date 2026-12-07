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
 *   flowclip --check                 # can a run work? tools, the app, its audio
 *   flowclip --dry <id>              # walk the steps against the app, record nothing
 *   DEMO_HEADFUL=1 flowclip <id>     # watch it happen in a real window
 *   flowclip --handoff <id>          # capture only; write the DemoClip plan
 *
 * `--check` and `--dry` are the cheap preflights: a run otherwise proves itself only by
 * spending the flow's own holds. `--check` never records and `--dry` records nothing.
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
import path from 'node:path';
import { DevServer, isServerGone } from './app-server.ts';
import { dryWalk } from './dry.ts';
import { formatChecks, runPreflight, worstStatus } from './preflight.ts';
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
 * The dry walk: every selected variant's steps, driven once against the app, with
 * nothing recorded. Stops a variant at its first failing step; the exit code is non-zero
 * if any failed.
 */
async function drySelected(
  selected: DiscoveredFlow[],
  config: ResolvedDemoConfig,
  base: string,
): Promise<void> {
  const server = new DevServer({ ...config.app, url: base });
  let failed = false;
  try {
    for (const discovered of selected) {
      await server.ensure();
      const key = artifactKey(discovered);
      const total = discovered.flow.steps.length;
      const walk = await dryWalk(discovered.flow, {
        base,
        root: config.dir,
        locale: localeFor(discovered.lang),
        headless: !process.env.DEMO_HEADFUL,
        onStep: (done) => {
          if (process.stdout.isTTY) process.stdout.write(`\r  ${key}: ${done}/${total}`);
        },
      });
      if (process.stdout.isTTY) process.stdout.write(`\r${' '.repeat(key.length + 16)}\r`);
      if (walk.failedAt !== null) {
        failed = true;
        console.error(`✗ ${key} — step ${walk.failedAt + 1}/${total}: ${walk.reason}`);
      } else {
        const note = walk.pageErrors.length
          ? ` — ${walk.pageErrors.length} page error(s): ${walk.pageErrors[0]}`
          : '';
        console.log(`✓ ${key} — ${walk.walked} step(s) walked, nothing recorded${note}`);
      }
    }
  } finally {
    server.stop();
  }
  if (failed) process.exitCode = 1;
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

  // The preflight: say whether a run can work, before one is started.
  if (flags.has('--check')) {
    const checks = await runPreflight(config, base);
    console.log(formatChecks(checks));
    if (worstStatus(checks) === 'fail') process.exitCode = 1;
    return;
  }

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

  // The dry walk: drive the steps against the app and record nothing.
  if (flags.has('--dry')) {
    await drySelected(selected, config, base);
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
