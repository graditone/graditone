/**
 * Assemble Flow Documents from resolved step inputs (data-model.md §4–6).
 *
 * The output is exactly the `Flow` the existing runner consumes — same fields,
 * same step vocabulary — so the video pipeline is unchanged (FR-007). A step that
 * needs a control but has no resolved selector is rejected.
 *
 * A **demo** is an English + Spanish pair sharing one id and one set of steps; only
 * the user-visible text differs (FR-022, FR-023). `assembleVariants` emits the pair
 * from a single plan, so parity holds by construction.
 */
import type { Flow, FlowStep } from '@alvarodelcastillo/flowclip';

export type StepAction = 'goto' | 'click' | 'waitFor' | 'waitForFunction' | 'press' | 'evaluate' | 'hold';

/** The languages the catalog ships. */
export type Locale = 'en' | 'es';
export const LOCALES: readonly Locale[] = ['en', 'es'];

/** The title and description of one language variant. */
export interface GoalText {
  title?: string;
  description?: string;
}

export interface Goal {
  text: string;
  /** Optional explicit flow id (slugged); defaults to one derived from `text`. */
  id?: string;
  audience?: string | null;
  plugin?: string | null;
  locale?: string;
  /** The taxonomy category `dir` the demo belongs to (FR-005). */
  category?: string;
  /** The languages to emit (`['en']` when absent). */
  locales?: Locale[];
  /** Per-language title/description; the rest of the document is shared. */
  texts?: Partial<Record<Locale, GoalText>>;
}

export interface StepInput {
  /** The goal fragment this step came from. */
  phrase: string;
  action: StepAction;
  selector?: string;
  script?: string;
  url?: string;
  key?: string;
  /** The caption for a single-language flow; overridden by `captions`. */
  caption?: string;
  /** The caption per language; falls back to `caption` (FR-023). */
  captions?: Partial<Record<Locale, string>>;
  hold?: number;
  pressMs?: number;
  /** A wait to insert immediately before this step (async content, FR-010). */
  waitForContent?: { script: string; timeout?: number };
}

/** One demo's variants, ready to write (data-model.md §3–§5). */
export interface AssembleResult {
  /** The demo id, shared by every variant (L3). */
  id: string;
  /** The category `dir` to write the files into; empty when the plan names none. */
  category: string;
  /** The languages emitted, in order. */
  locales: Locale[];
  /** One flow per locale, in the same order. */
  flows: Flow[];
}

const DEFAULT_VIEWPORT = { width: 1440, height: 900 };

/** A URL/id-safe slug for the goal text. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** A short title from the goal: its first sentence, trimmed. */
export function titleFrom(text: string): string {
  const firstSentence = text.split(/(?<=[.!?])\s/)[0]?.trim() || text.trim();
  return firstSentence.length > 64 ? `${firstSentence.slice(0, 61).trimEnd()}…` : firstSentence;
}

/** A flow id that does not collide with any existing flow (FR-012). */
export function uniqueId(base: string, existing: string[]): string {
  const root = base || 'demo-flow';
  if (!existing.includes(root)) return root;
  let n = 2;
  while (existing.includes(`${root}-${n}`)) n += 1;
  return `${root}-${n}`;
}

/**
 * The steps of one variant. `captions[i]` is the caption for step `i`, so the two
 * variants share the resolved structure and differ only in their text.
 */
function buildSteps(steps: StepInput[], captions: (string | undefined)[]): FlowStep[] {
  const flowSteps: FlowStep[] = [];

  steps.forEach((s, i) => {
    if (s.waitForContent) {
      flowSteps.push({
        action: 'waitForFunction',
        script: s.waitForContent.script,
        timeout: s.waitForContent.timeout ?? 30_000,
      });
    }

    if ((s.action === 'click' || s.action === 'waitFor') && !s.selector) {
      throw new Error(`step "${s.phrase}" needs a resolved selector (it targets a control)`);
    }

    const step: FlowStep = { action: s.action };
    if (s.selector !== undefined) step.selector = s.selector;
    if (s.script !== undefined) step.script = s.script;
    if (s.url !== undefined) step.url = s.url;
    if (s.key !== undefined) step.key = s.key;
    const caption = captions[i];
    if (caption !== undefined) step.caption = caption;
    if (s.hold !== undefined) step.hold = s.hold;
    if (s.pressMs !== undefined) step.pressMs = s.pressMs;
    flowSteps.push(step);
  });

  return flowSteps;
}

/** Assemble a single (English) Flow Document from a goal and its resolved steps. */
export function assembleFlow(goal: Goal, steps: StepInput[], existingIds: string[] = []): Flow {
  return assembleVariants({ ...goal, locales: ['en'] }, steps, existingIds).flows[0];
}

/**
 * Assemble one Flow Document per language for a demo (FR-022, FR-023): the variants
 * share the id, the steps, the viewport and the branding, and differ only in the
 * title, the description and each step's caption.
 */
export function assembleVariants(
  goal: Goal,
  steps: StepInput[],
  existingIds: string[] = [],
): AssembleResult {
  const locales: Locale[] = goal.locales?.length ? goal.locales : [LOCALES[0]];
  const id = uniqueId(goal.id ? slug(goal.id) : slug(goal.text), existingIds);

  const flows = locales.map((locale) => {
    const text = goal.texts?.[locale] ?? {};
    const captions = steps.map((s) => s.captions?.[locale] ?? s.caption);
    const flow: Flow = {
      id,
      title: text.title ?? titleFrom(goal.text),
      description: text.description ?? goal.text,
      viewport: DEFAULT_VIEWPORT,
      steps: buildSteps(steps, captions),
    };
    if (goal.audience) flow.audience = goal.audience;
    return flow;
  });

  return { id, category: goal.category ?? '', locales, flows };
}
