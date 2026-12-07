/**
 * The dry walk: run a flow's steps against the app and record nothing.
 *
 * A flow is otherwise verified by capturing it — which costs the flow's own holds
 * (tens of seconds) and produces a video nobody wants when a selector has moved. The
 * dry walk drives the same steps through the same runner (`runStep`) with no
 * recorder, so a selector that no longer resolves, or a `waitFor` that times out, is
 * reported in seconds. Holds are **not** waited — they are presentation for the
 * video, not a step's effect — and a `waitFor`/`waitForContent` is where a real wait
 * belongs. The walk stops at the first step that fails, because the rest cascade.
 */
import { chromium } from 'playwright';
import { DEFAULT_VIEWPORT, runStep } from './runner.ts';
import type { Flow } from './types.ts';

export interface DryWalk {
  /** Steps that ran clean before the walk stopped. */
  walked: number;
  /** The index of the failing step, or null when the walk finished. */
  failedAt: number | null;
  /** Why the walk stopped, or null when it finished. */
  reason: string | null;
  /** Page errors the app threw during the walk, even on success. */
  pageErrors: string[];
}

export interface DryOptions {
  base: string;
  /** The project's directory: what a step's `file` is relative to. */
  root: string;
  locale?: string;
  headless?: boolean;
  /** Called after each step, for a live line. */
  onStep?: (done: number, total: number) => void;
}

/** Walk a flow's steps against the app and report where (if anywhere) it breaks. */
export async function dryWalk(flow: Flow, options: DryOptions): Promise<DryWalk> {
  const { base, root, locale, headless = true, onStep } = options;
  const browser = await chromium.launch({
    headless,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const context = await browser.newContext({
    viewport: flow.viewport ?? DEFAULT_VIEWPORT,
    hasTouch: true,
    ...(locale ? { locale } : {}),
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  try {
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    for (const [index, step] of flow.steps.entries()) {
      try {
        await runStep(page, step, base, root);
      } catch (error) {
        return { walked: index, failedAt: index, reason: firstLine(error), pageErrors };
      }
      onStep?.(index + 1, flow.steps.length);
    }
    return { walked: flow.steps.length, failedAt: null, reason: null, pageErrors };
  } finally {
    await context.close();
    await browser.close();
  }
}

/** An error's first line — a Playwright timeout is a page of detail for one sentence. */
function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0] ?? message;
}
