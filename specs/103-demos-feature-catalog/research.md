# Phase 0 Research: Graditone Demo Feature Catalog

All `NEEDS CLARIFICATION` items from the plan's Technical Context were resolved
during `/speckit.specify` and `/speckit.clarify`. What follows are the technical
decisions the design rests on, each with the alternatives weighed. Findings are
grounded in the existing harness (`demos/src/*`, `demos/README.md`).

---

## D1 — How flows are discovered once they live in subdirectories

**Decision**: Add one module, `demos/src/flows.ts`, that walks `demos/flows/`
**recursively** and returns an ordered list of discovered flows, each carrying its
`category` (the immediate directory name), its `lang` (the filename suffix), and
the parsed `Flow`. Every consumer (`run.ts` loadFlows, `tools/author-flow.ts`
existing-id scan, `catalog/build.ts` reference scan, the new checks) reads the
catalog through this one module.

**Rationale**: Three places read `demos/flows` today, each with its own flat
`readdir` (`run.ts:62`, `tools/author-flow.ts:25`, `catalog/build.ts:247`). Left
alone, each becomes a stale copy of the layout rule. One discovery module keeps
the rule in one tested place and makes "what is a demo, what is a variant"
defined once. Ordering is by category then id then language, so listings and
coverage output are deterministic (FR-020, SC-007).

**Alternatives considered**:
- *Patch each `readdir` in place* — three copies of the walk; the drift risk is
  exactly what a catalog must not have. Rejected.
- *Keep flows flat and group by a `category:` field* — rejected at clarify Q1;
  the directory is the stronger, self-describing grouping.
- *A generated index file* (like `catalog/elements.json`) — an extra artifact to
  rebuild and keep fresh for no gain; discovery is cheap and always current.

---

## D2 — Where a demo's category and language come from

**Decision**: A flow's **category is its directory** and its **language is its
filename suffix** (`<id>.en.yaml` / `<id>.es.yaml`). The flow *document* keeps its
existing schema unchanged — no new `category:` or `lang:` field is added to the
YAML.

**Rationale**: FR-007 requires the existing flow format; adding fields would change
the format the runner consumes and force a parallel schema. Encoding the two facts
the catalog needs in the path keeps the document exactly what the pipeline expects
("same fields, same step vocabulary" — `generate/flow.ts` header) while making the
category/language visible in any file listing and greppable. FR-005 ("assigned to
exactly one category"), FR-008 (naming) and FR-023 (parity by `id`) all become
directory/suffix properties.

**Alternatives considered**:
- *Add `category:`/`lang:` to the flow document* — schema change, and two sources
  of truth that can disagree with the path. Rejected.
- *Encode the language in a field but the category in the directory* — mixed
  convention; rejected for consistency.

---

## D3 — Authoring both language variants without drift

**Decision**: Keep **one plan per demo** (`demos/plans/<id>.json`) holding the
per-language text, and have `flow:author` emit **both** files,
`flows/<category>/<id>.en.yaml` and `flows/<category>/<id>.es.yaml`, from that one
plan. The plan gains a `category`, a `lang`→text map, and keeps the resolved step
vocabulary it already has.

**Rationale**: FR-023 (parity) is a consistency property; the cheapest way to
guarantee it is to make the two files **derived from one source** rather than
written independently. The steps, selectors and holds are identical by
construction because only the text fields differ; the check (D6 style) then
confirms parity on disk. It also serves FR-019/SC-008: a contributor supplies the
goal once, in two languages, and gets a complete demo.

**Alternatives considered**:
- *Two independent YAML files, authored by hand* — the honest risk is drift: the
  Spanish file's steps silently diverge after an English edit. Rejected as the
  primary path (the check would catch it, but prevention beats detection).
- *A `captions.es` block inside one file* — rejected at clarify Q2; two files is
  what the user chose and keeps each file a valid flow the runner can run as-is.

---

## D4 — What the plan carries per language (and what it does not)

**Decision**: The plan carries only **user-visible text per language** — `title`,
`description`, and each step's `caption` — plus the language-independent step list
(phrases/selectors, actions, holds, `pressMs`, waits). `viewport`, `democlip`
branding and `steps[].action/selector/hold` are shared and written identically into
both files.

**Rationale**: This is precisely FR-023's "differing only in user-visible text".
Keeping the language-independent structure single-sourced is what makes the parity
check meaningful rather than tautological: the check compares the two *files* on
disk, so a hand-edit that breaks parity is still caught even though the generator
could not produce one.

**Alternatives considered**: carrying selectors per language — needless, and would
let a selector differ between languages, which parity forbids.

---

## D5 — The taxonomy as committed data, and how coverage is gated

**Decision**: Add `demos/taxonomy.yaml` (committed, hand-maintained) describing the
categories (code, name, description, surface), the capabilities (code, category,
description, `deferred` flag), and — as the **traceability matrix** — each
capability's `demos: [<id>]` list. A new `coverage:report` command
(`src/tools/coverage.ts` + `src/taxonomy.ts`) loads it, reconciles it against the
files on disk, prints the matrix, and evaluates the milestone gates (FR-016,
FR-017).

**Rationale**: The matrix must be reviewable and versioned, and the catalog's
tooling must be able to *assert* coverage rather than a human eyeballing it. One
committed file does both: it is the human-readable matrix and the machine-readable
source the gate reads. Placing it at `demos/taxonomy.yaml` (not under
`demos/catalog/`, which is git-ignored) keeps it committed. Reconciliation against
disk is what keeps the map honest: a capability naming a demo that does not exist,
or a demo no capability claims, is reported.

**Alternatives considered**:
- *Derive the taxonomy from the spec markdown* — parsing prose tables is brittle.
  Rejected.
- *A generated `coverage.md`* — a generated matrix is not reviewable in the PR and
  would live beside the ignored index; the committed `taxonomy.yaml` is both.

---

## D6 — Enforcing the shared branding and the sub-minute budget

**Decision**: `catalog:check` (`src/check.ts` + `src/tools/check-flows.ts`) asserts,
for every discovered flow: (a) it does **not** override `democlip.logo` or
`democlip.annotationColour` (or, if it does, it matches the shared values exactly —
Graditone logo, `#ff6c23`); (b) its step `hold`s plus a fixed title-card allowance
stay within a 60 s budget; (c) both language variants exist and are in parity; (d)
its `id` is unique across the catalog.

**Rationale**: FR-011, FR-012 and FR-023 are invariants over the whole set and are
cheapest to guarantee as one check over the discovered catalog. The budget is
checked as a **static upper bound** (sum of holds + card) so it needs no capture —
capturing stays out of scope (FR-013), and SC-003 for a produced clip is verified
by the runner's own duration probe when a video is actually made.

**Alternatives considered**:
- *Rely on code review* — the brand rule is exactly the kind of thing that drifts
  one flow at a time; a check is permanent (Principle VII).
- *Probe clip duration in the check* — requires capturing video, which FR-013
  forbids in this feature. Rejected.

---

## D7 — Migrating the existing flows without rewriting them

**Decision**: Existing flows (`01-play-a-score`, `02-play-a-score-tempo`,
`03-play-third-score-tenth-measure`, `play-score-slow-down`,
`play-score-third-phrase`, `play-score-tenth-phrase`, `train-a-session`,
`settings-dark-mode`) are **moved** into their category directory, their `id`
normalised to the slug used by the catalog (the numbered prefixes dropped where
they are not meaningful), renamed to `<id>.en.yaml`, and given a Spanish sibling
translated from the same text. Their steps are otherwise untouched.

**Rationale**: FR-021 and the spec's "existing flows are reusable" assumption: the
ones that already demonstrate an M1 capability count toward it. Rewriting them
would discard the selector work and the tuning (holds, `pressMs`) that already
produces correct clips.

**Alternatives considered**: regenerating them from plans via `flow:author` — the
existing flows were authored by hand and are known-good; re-generating risks
changing selectors for no benefit. Rejected, except where a flow must move
category.

---

## D8 — Listing the catalog in one command

**Decision**: Add `flows:list` (`src/tools/list-flows.ts`) printing demos grouped by
category, each with its id, language-pair status and title; `run.ts --list` keeps
working (grouped by category using the same discovery module).

**Rationale**: SC-007 asks for a single-command, video-free catalog listing; the
existing `--list` prints ids flat. Grouping by category is what makes coverage
reviewable (US2/US3) without reading the filesystem.

**Alternatives considered**: reuse `--list` only — it has no category grouping and
would need the same discovery anyway; a dedicated, tested `flows:list` keeps the
runner's CLI focused on capture.

---

## D9 — Where plans live

**Decision**: `demos/plans/<id>.json`, one per demo, shared by both languages
(today's directory and filename convention, unchanged).

**Rationale**: The existing representative-set test and `flow:author` already read
`plans/*.json`; keeping the location means the authoring path and its tests change
only in the *output* shape (two files, a category directory).

**Alternatives considered**: per-language plan files — doubles the plans and
re-creates the drift D3 removes. Rejected.
