/**
 * The per-flow invariants: a demo's two variants are in parity, both wear the
 * shared brand, and each stays inside the sub-minute budget (contracts/
 * flow-catalog-layout.md L3, L6, L7, L8).
 *
 * Pure: it takes discovered flows and the taxonomy's branding/budget and returns
 * violation records, so the check and its tests share one implementation.
 */
import type { DiscoveredFlow, Lang } from './flows.ts';
import { LANGS } from './flows.ts';
import type { Budget, Branding } from './taxonomy.ts';
import type { Flow, FlowStep } from './types.ts';

export type { Budget, Branding } from './taxonomy.ts';

export type Rule = 'pair' | 'parity' | 'branding' | 'budget' | 'layout';

export interface Violation {
  rule: Rule;
  /** The demo id (or the file, for a layout problem). */
  flow: string;
  detail: string;
}

/** The step fields that must be identical across a demo's two variants (L6). */
const SHARED_STEP_KEYS: (keyof FlowStep)[] = [
  'action',
  'selector',
  'url',
  'script',
  'key',
  'state',
  'timeout',
  'hold',
  'steps',
  'settle',
  'pressMs',
  'cue',
  'sound',
];

/** Steps that act on the page — what the runner glides to and presses. */
function isAction(step: FlowStep): boolean {
  return step.action === 'click' || step.action === 'press';
}

export function actionCount(flow: Flow): number {
  return flow.steps.filter(isAction).length;
}

/**
 * The static upper bound of the clip: the title card, every step's hold, and an
 * allowance per action for the pointer glide, the settle and the press (FR-011).
 * Deliberately conservative — the runner's own duration probe is the real measure.
 */
export function clipBudgetMs(flow: Flow, budget: Budget): number {
  const holds = flow.steps.reduce((n, s) => n + (s.hold ?? 0), 0);
  return budget.titleCardAllowanceMs + holds + actionCount(flow) * budget.actionOverheadMs;
}

export function budgetViolations(v: DiscoveredFlow, budget: Budget): Violation[] {
  const ms = clipBudgetMs(v.flow, budget);
  if (ms <= budget.maxClipMs) return [];
  return [
    {
      rule: 'budget',
      flow: v.id,
      detail: `${v.id}.${v.lang}: budgeted ${ms} ms exceeds the ${budget.maxClipMs} ms clip limit`,
    },
  ];
}

export function brandingViolations(v: DiscoveredFlow, branding: Branding): Violation[] {
  const clip = v.flow.democlip ?? {};
  const out: Violation[] = [];
  if (clip.logo !== undefined && clip.logo !== branding.logo) {
    out.push({
      rule: 'branding',
      flow: v.id,
      detail: `${v.id}.${v.lang}: democlip.logo "${clip.logo}" overrides the shared "${branding.logo}"`,
    });
  }
  if (clip.annotationColour !== undefined && clip.annotationColour !== branding.annotationColour) {
    out.push({
      rule: 'branding',
      flow: v.id,
      detail: `${v.id}.${v.lang}: democlip.annotationColour "${clip.annotationColour}" overrides the shared "${branding.annotationColour}"`,
    });
  }
  return out;
}

/** A step as the parity comparison sees it — user-visible text excluded. */
function sharedStep(step: FlowStep): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of SHARED_STEP_KEYS) {
    if (step[key] !== undefined) out[key] = step[key];
  }
  return out;
}

/**
 * Parity between a demo's two variants (FR-023): the same steps, selectors, holds,
 * viewport and branding; only `title`, `description` and each `caption` differ.
 */
export function parityViolations(a: DiscoveredFlow, b: DiscoveredFlow): Violation[] {
  const out: Violation[] = [];
  const add = (detail: string): void => {
    out.push({ rule: 'parity', flow: a.id, detail: `${a.id}: ${detail}` });
  };

  if (a.flow.steps.length !== b.flow.steps.length) {
    add(`step count differs (${a.flow.steps.length} vs ${b.flow.steps.length})`);
  } else {
    const n = Math.min(a.flow.steps.length, b.flow.steps.length);
    for (let i = 0; i < n; i += 1) {
      const left = JSON.stringify(sharedStep(a.flow.steps[i]));
      const right = JSON.stringify(sharedStep(b.flow.steps[i]));
      if (left !== right) add(`step ${i + 1} differs (${left} vs ${right})`);
    }
  }

  if (JSON.stringify(a.flow.viewport) !== JSON.stringify(b.flow.viewport)) {
    add('viewport differs');
  }
  if (JSON.stringify(a.flow.democlip ?? {}) !== JSON.stringify(b.flow.democlip ?? {})) {
    add('democlip settings differ');
  }
  if ((a.flow.audience ?? '') !== (b.flow.audience ?? '')) add('audience differs');

  return out;
}

/** Every demo must ship both language variants (FR-022). */
export function pairViolations(flows: DiscoveredFlow[]): Violation[] {
  const byId = new Map<string, DiscoveredFlow[]>();
  for (const f of flows) byId.set(f.id, [...(byId.get(f.id) ?? []), f]);

  const out: Violation[] = [];
  for (const [id, group] of byId) {
    const langs = group.map((g) => g.lang);
    const missing = LANGS.filter((l) => !langs.includes(l as Lang));
    if (missing.length) {
      out.push({
        rule: 'pair',
        flow: id,
        detail: `demo "${id}" is missing its ${missing.map((l) => `${l} variant`).join(' and ')}`,
      });
    }
  }
  return out;
}

/** A demo id must be unique across the catalog (L3). */
export function layoutViolations(flows: DiscoveredFlow[]): Violation[] {
  const seen = new Map<string, string>();
  const out: Violation[] = [];
  for (const f of flows) {
    const known = seen.get(f.id);
    if (known && known !== f.category) {
      out.push({
        rule: 'layout',
        flow: f.id,
        detail: `demo "${f.id}" appears in both "${known}" and "${f.category}"`,
      });
    }
    seen.set(f.id, f.category);
  }
  return out;
}

/** Every invariant, over the whole catalog. */
export function checkCatalog(
  flows: DiscoveredFlow[],
  ctx: { branding: Branding; budget: Budget },
): Violation[] {
  const out: Violation[] = [
    ...pairViolations(flows),
    ...layoutViolations(flows),
  ];

  const byId = new Map<string, DiscoveredFlow[]>();
  for (const f of flows) byId.set(f.id, [...(byId.get(f.id) ?? []), f]);

  for (const group of byId.values()) {
    for (const v of group) {
      out.push(...brandingViolations(v, ctx.branding));
      out.push(...budgetViolations(v, ctx.budget));
    }
    const en = group.find((g) => g.lang === 'en');
    const es = group.find((g) => g.lang === 'es');
    if (en && es) out.push(...parityViolations(en, es));
  }

  return out;
}
