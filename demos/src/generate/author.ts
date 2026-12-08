/**
 * Author a flow from a plan (research D4): the deterministic half of the
 * generation workflow. Resolves each step's phrase against the derived index,
 * assembles the Flow, and builds the Generation Report. Never touches the app
 * and never starts a capture — the agent supplies the ordering and presentation.
 */
import { describeCandidate, lookup } from '../catalog/lookup.ts';
import { assembleVariants } from './flow.ts';
import { buildReport } from './report.ts';
import type { Goal, Locale, StepInput } from './flow.ts';
import type { Catalog } from '../catalog/schema.ts';
import type { Flow } from '@alvarodelcastillo/flowclip';
import type { GenerationReport, UnresolvedRef } from './report.ts';

export interface PlanStep {
  phrase?: string;
  selector?: string;
  /** A URL, for a `goto` step (a deep link, for example `/#saffron`). */
  url?: string;
  action: StepInput['action'];
  /** A single-language caption; prefer `captions` for a bilingual demo. */
  caption?: string;
  /** The caption per language (FR-023). */
  captions?: StepInput['captions'];
  hold?: number;
  pressMs?: number;
  waitForContent?: { script: string; timeout?: number };
}

export interface Plan {
  goal: Goal;
  steps: PlanStep[];
  /** Optional expected outcome — asserted by the representative-set test. */
  expect?: { resolved?: number; unresolved?: number; steps?: number };
}

export interface AuthorResult {
  /** The demo id, shared by the variants (L3). */
  id: string;
  /** The category `dir` to write into; empty when the plan names none. */
  category: string;
  /** The languages emitted, in order. */
  locales: Locale[];
  /** One flow per language. */
  flows: Flow[];
  report: GenerationReport;
}

/** Resolve and assemble one plan into a flow + report. */
export function authorFromPlan(
  catalog: Catalog,
  plan: Plan,
  existingIds: string[],
  startedAt: number = Date.now(),
): AuthorResult {
  let lookupMs = 0;
  const resolved: { step: string; target: string }[] = [];
  const unresolved: UnresolvedRef[] = [];
  const steps: StepInput[] = [];

  for (const s of plan.steps) {
    let selector = s.selector;

    if (!selector && s.phrase) {
      const t0 = Date.now();
      const result = lookup(catalog, s.phrase);
      lookupMs += Date.now() - t0;
      if (result.resolved && result.entry) {
        const hint = result.entry.selectorHints?.[0];
        if (hint) {
          selector = hint;
        } else if (result.entry.testid) {
          selector = `[data-testid="${result.entry.testid}"]`;
        } else {
          // A role + accessible name is not a usable target: the name is localized,
          // so one selector could not serve both language variants. Refuse it rather
          // than emit a selector that cannot match (FR-010, and the parity rule).
          unresolved.push({
            step: s.phrase,
            reason: 'no-stable-selector',
            candidates: [describeCandidate(result.entry)],
          });
          continue;
        }
      } else {
        unresolved.push({
          step: s.phrase,
          reason: result.reason ?? 'missing',
          candidates: result.candidates.map(describeCandidate),
        });
        continue;
      }
    }

    if (!selector && (s.action === 'click' || s.action === 'waitFor')) {
      unresolved.push({ step: s.phrase ?? s.action, reason: 'missing', candidates: [] });
      continue;
    }

    const step: StepInput = { phrase: s.phrase ?? selector ?? s.action, action: s.action };
    if (selector) step.selector = selector;
    if (s.url !== undefined) step.url = s.url;
    if (s.caption !== undefined) step.caption = s.caption;
    if (s.captions !== undefined) step.captions = s.captions;
    if (s.hold !== undefined) step.hold = s.hold;
    if (s.pressMs !== undefined) step.pressMs = s.pressMs;
    if (s.waitForContent) step.waitForContent = s.waitForContent;
    steps.push(step);
    resolved.push({ step: s.phrase ?? selector ?? s.action, target: selector ?? '(script)' });
  }

  const assembled = assembleVariants(plan.goal, steps, existingIds);
  const report = buildReport({
    flowId: assembled.id,
    elapsedMs: Date.now() - startedAt,
    lookupMs,
    stepsProduced: assembled.flows[0]?.steps.length ?? 0,
    resolved,
    unresolved,
  });
  return { ...assembled, report };
}
