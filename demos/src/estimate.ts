/**
 * How long a demo will take, before it is run — the estimate the runner prints.
 *
 * Two numbers are modelled separately, because they answer different questions:
 *
 * - the **footage**: every step's `hold`, plus a cost per action. This is what the
 *   clip will run to, more or less.
 * - the **run**: the footage plus the pipeline around it — the browser, ffmpeg's mux,
 *   the DemoClip export and the constant-frame-rate pass.
 *
 * Calibrated against the first real runs of `play-a-score`: 21.5 s of holds with four
 * clicks gave a 26.3 s clip and a 31.3 s run, which is what the constants below
 * reproduce. They are estimates, not promises — a score that parses slowly, or a cold
 * DemoClip profile, moves them by a few seconds.
 */
import type { Flow } from './types.ts';

/** A click costs more than its hold: the pointer glides, settles, then presses. */
export const ACTION_SECONDS = 1.2;

/** Browser start, the mux, the DemoClip export and the CFR pass, in one. */
export const PIPELINE_SECONDS = 5;

/** What the clip's footage costs: the holds, plus a cost per action. */
export function clipSeconds(flow: Flow): number {
  const holds = flow.steps.reduce((total, step) => total + (step.hold ?? 0), 0) / 1000;
  const actions = flow.steps.filter((step) => step.action === 'click' || step.action === 'press')
    .length;
  return holds + actions * ACTION_SECONDS;
}

/** What the whole run costs: the footage and the pipeline. */
export function runSeconds(flow: Flow): number {
  return clipSeconds(flow) + PIPELINE_SECONDS;
}

/** The same, for a selection of demos. */
export function batchSeconds(flows: Flow[]): number {
  return flows.reduce((total, flow) => total + runSeconds(flow), 0);
}

/** "31 s", "3 min 20 s", "1 h 2 min" — short, and never bare seconds past a minute. */
export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  if (whole < 60) return `${whole} s`;

  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes < 60) return rest ? `${minutes} min ${rest} s` : `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const leftover = minutes % 60;
  return leftover ? `${hours} h ${leftover} min` : `${hours} h`;
}
