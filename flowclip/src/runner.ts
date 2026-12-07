/**
 * The generic runner: take a flow (data) and drive Graditone with Playwright,
 * recording video and audio. It knows nothing about any particular flow.
 */

import { chromium, type Page } from 'playwright';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { installDemoChrome } from './pageChrome.ts';
import { installAudioCapture } from './audioCapture.ts';
import type { CaptureResult, CaptureTimeline, Flow, FlowStep, StepMark } from './types.ts';

export const DEFAULT_VIEWPORT = { width: 1440, height: 900 };

interface GlideOptions {
  steps?: number;
  settle?: number;
  pressMs?: number;
}

/** Glide the (hidden) mouse to an element's centre, then click it; returns that centre. */
async function glideClick(
  page: Page,
  selector: string,
  { steps = 22, settle = 140, pressMs = 70 }: GlideOptions = {},
): Promise<{ x: number; y: number }> {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 30_000 });
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y, { steps });
  await page.waitForTimeout(settle);
  await page.mouse.down();
  await page.waitForTimeout(pressMs);
  await page.mouse.up();
  return { x, y };
}

/** The selector a step needs, or a clear error naming the step that lacks one. */
function requireSelector(step: FlowStep): string {
  if (!step.selector) throw new Error(`step "${step.action ?? 'click'}" needs a selector`);
  return step.selector;
}

/**
 * The absolute URL a `goto` step names. Flows write deep links the way the app does — `/#saffron` —
 * so the path is resolved against the app the runner is driving, not a port baked into the flow.
 * An absolute URL is taken as it is.
 */
export function resolveStepUrl(base: string, url: string | undefined): string {
  return new URL(url ?? '.', base).toString();
}

/** A point inside an element, from fractions of its own box. */
async function pointIn(
  page: Page,
  selector: string,
  at: { x: number; y: number } | undefined,
): Promise<{ x: number; y: number }> {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 30_000 });
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  const point = at ?? { x: 0.5, y: 0.5 };
  return { x: box.x + point.x * box.width, y: box.y + point.y * box.height };
}

/** Glide to a point inside an element and click it; returns the point. */
async function clickPoint(
  page: Page,
  selector: string,
  at: { x: number; y: number } | undefined,
  steps = 12,
): Promise<{ x: number; y: number }> {
  const point = await pointIn(page, selector, at);
  await page.mouse.move(point.x, point.y, { steps });
  await page.mouse.click(point.x, point.y);
  return point;
}

/** Press inside an element and drag to another point inside it; returns where it ended. */
async function dragBetween(
  page: Page,
  selector: string,
  from: { x: number; y: number } | undefined,
  to: { x: number; y: number } | undefined,
  steps = 18,
): Promise<{ x: number; y: number }> {
  if (!from || !to) throw new Error(`a drag needs from and to (${selector})`);
  const start = await pointIn(page, selector, from);
  const end = await pointIn(page, selector, to);
  await page.mouse.move(start.x, start.y, { steps: 8 });
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps });
  await page.mouse.up();
  return end;
}

/** Run one step's action; answers where a click landed, so its cue can point at it. */
export async function runStep(
  page: Page,
  step: FlowStep,
  base: string,
  root: string,
): Promise<{ x: number; y: number } | undefined> {
  switch (step.action) {
    case undefined:
    case 'hold':
      break;
    case 'goto':
      await page.goto(resolveStepUrl(base, step.url), { waitUntil: 'domcontentloaded' });
      break;
    case 'click':
      return glideClick(page, requireSelector(step), step);
    case 'clickAt':
      return clickPoint(page, requireSelector(step), step.to, step.steps);
    case 'drag':
      return dragBetween(page, requireSelector(step), step.from, step.to, step.steps);
    case 'fill':
      await page.locator(requireSelector(step)).first().fill(step.text ?? '');
      break;
    case 'select':
      await page.locator(requireSelector(step)).first().selectOption(step.value ?? '');
      break;
    case 'setInputFiles': {
      if (!step.file) throw new Error('a setInputFiles step needs a file');
      const file = path.isAbsolute(step.file) ? step.file : path.resolve(root, step.file);
      await page.locator(requireSelector(step)).first().setInputFiles(file);
      break;
    }
    case 'waitFor':
      await page
        .locator(requireSelector(step))
        .first()
        .waitFor({ state: step.state ?? 'visible', timeout: step.timeout ?? 30_000 });
      break;
    case 'waitForFunction':
      await page.waitForFunction(step.script ?? 'true', undefined, { timeout: step.timeout ?? 30_000 });
      break;
    case 'press':
      await page.keyboard.press(step.key ?? '');
      break;
    case 'evaluate':
      await page.evaluate(step.script ?? '');
      break;
    default:
      throw new Error(`unknown action: ${String(step.action)}`);
  }
  return undefined;
}

/** Keep a fraction inside [0, 1]. */
function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export interface RunOptions {
  base: string;
  out: string;
  headless?: boolean;
  /**
   * The artifact key naming this take (`<id>` for English, `<id>.es` for Spanish),
   * so a demo's two variants never share a raw directory. Defaults to the flow id.
   */
  key?: string;
  /**
   * The browser locale to record in — `es-ES` for the Spanish variant, `en-GB` for the
   * English one. The app picks its UI language from `navigator.language`, so without
   * this the interface would follow the machine and a Spanish demo could be recorded
   * over an English (or any other) UI.
   */
  locale?: string;
  /**
   * The project config's directory: what a step's `file` is relative to. Defaults to the
   * working directory, which is where an absolute path in a flow does not need it.
   */
  root?: string;
  /** Called after each step, so a caller can show progress while the demo runs. */
  onStep?: (done: number, total: number, elapsedMs: number) => void;
}

/**
 * Run one flow. Returns the raw video path, the parallel audio path (if any),
 * and the wall-clock marks the post-processing needs to line them up.
 */
export async function runFlow(
  flow: Flow,
  { base, out, headless = true, key, locale, root = '.', onStep }: RunOptions,
): Promise<CaptureResult> {
  const viewport = flow.viewport ?? DEFAULT_VIEWPORT;
  // The artifact name the raw takes are saved under: the key for a variant (`<id>.es`),
  // which also names its raw directory, so the paths `defaultPaths` hands the muxer find
  // the files. Falling back to the flow id keeps a direct `runFlow` call working.
  const name = key ?? flow.id;
  const rawDir = path.join(out, 'raw', name);
  await rm(rawDir, { recursive: true, force: true });
  await mkdir(rawDir, { recursive: true });

  const browser = await chromium.launch({
    headless,
    args: [
      '--autoplay-policy=no-user-gesture-required',
      // The recorded frame comes from the window, not the emulated viewport, so
      // the window has to match or the page lands in a corner of the video.
      `--window-size=${viewport.width},${viewport.height}`,
    ],
  });
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    recordVideo: { dir: rawDir, size: viewport },
    // The app's UI language comes from `navigator.language`; pin it to the variant so
    // an English demo on a Spanish machine (or the reverse) still records the right UI.
    ...(locale ? { locale } : {}),
  });
  await context.addInitScript(installDemoChrome);
  await context.addInitScript(installAudioCapture);

  // The video's own t=0 is when the page is created, so mark it right after
  // `newPage()` returns rather than before it — the few hundred ms of page
  // creation otherwise land in the audio delay.
  const page = await context.newPage();
  const videoStartMs = Date.now();
  const video = page.video();

  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  try {
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });

    const marks: StepMark[] = [];
    for (const [index, step] of flow.steps.entries()) {
      const mark: StepMark = {
        label: step.caption ?? step.action ?? 'hold',
        at: Date.now() - videoStartMs,
        caption: step.caption,
      };
      marks.push(mark);
      const target = await runStep(page, step, base, root);
      if (target) {
        mark.target = { x: clamp01(target.x / viewport.width), y: clamp01(target.y / viewport.height) };
      }
      // The moment an action lands — the marker a cue's sound plays on. Taken before the
      // step's own `hold`, so the sound is heard at the press and not after the pause.
      if (step.action === 'click' || step.action === 'press') mark.doneAt = Date.now() - videoStartMs;
      if (step.hold) await page.waitForTimeout(step.hold);
      onStep?.(index + 1, flow.steps.length, Date.now() - videoStartMs);
    }

    // Stop the in-page recorder and collect the audio the app produced.
    let audio: string | null = null;
    let timeline: CaptureTimeline | null = null;
    try {
      const result = await page.evaluate(async () => {
        const tap = window.__demoAudio;
        if (!tap) return null;
        return tap.stop();
      });
      const dataUrl = result?.dataUrl ?? null;
      if (process.env.DEMO_DEBUG) {
        console.log(
          '  · audio result:',
          JSON.stringify(result && { bytes: result.bytes, timeline: result.timeline }),
        );
      }
      if (dataUrl && result && result.bytes > 0) {
        timeline = result.timeline;
        audio = path.join(rawDir, `${name}.audio.webm`);
        await writeFile(audio, Buffer.from(dataUrl.split(',')[1] ?? '', 'base64'));
      } else {
        console.warn(
          '  ! no audio was captured — the AudioContext clock was silent/frozen.\n' +
            '    Usually the machine has no working audio output (a USB interface that is\n' +
            '    unplugged or asleep freezes it); check the system output device.',
        );
      }
    } catch (error) {
      console.warn(`  ! audio capture failed: ${(error as Error).message}`);
    }

    return { video, videoStartMs, audio, timeline, marks, pageErrors };
  } finally {
    await context.close();
    const videoPath = path.join(rawDir, `${name}.video.webm`);
    if (video) await video.saveAs(videoPath);
    await browser.close();
  }
}
