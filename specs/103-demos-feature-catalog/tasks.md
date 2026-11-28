---

description: "Task list for the Graditone Demo Feature Catalog"
---

# Tasks: Graditone Demo Feature Catalog

**Input**: Design documents from `/specs/103-demos-feature-catalog/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: **Included and mandatory.** Constitution Principle V (Test-First) is
NON-NEGOTIABLE, so every new module is written test-first (red → green → refactor).
The catalog is also *data that tests assert on*: the invariant tests are the
permanent guard (Principle VII).

**Organization**: Tasks are grouped by user story. Every story is independently
implementable and testable — a story's phase touches only its own files.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: `[US1]`…`[US4]`, mapping to the user stories in spec.md
- Exact file paths are given for every task

## Path Conventions

Single project: everything is under `demos/`. Source is `demos/src/**`; data is
`demos/flows/**`, `demos/plans/*.json` and `demos/taxonomy.yaml`. Spec documents are
under `specs/103-demos-feature-catalog/`.

**Rules the tasks cite** (so they need no restating here):
`L1`…`L10` = [contracts/flow-catalog-layout.md](./contracts/flow-catalog-layout.md);
`§n` = sections of [data-model.md](./data-model.md);
`taxonomy.schema.md` = [contracts/taxonomy.schema.md](./contracts/taxonomy.schema.md);
`cli.md` = [contracts/cli.md](./contracts/cli.md).
`FR-nnn` / `SC-nnn` refer to [spec.md](./spec.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The data skeleton and the command surface the whole feature hangs on.

- [X] T001 Add the three catalog scripts (`flows:list`, `catalog:check`, `coverage:report`) to `demos/package.json`, per `cli.md`
- [X] T002 [P] Create the six category directories (`demos/flows/getting-started/`, `play/`, `train/`, `practice/`, `library/`, `more-views/`) per `contracts/flow-catalog-layout.md` L1–L2
- [X] T003 [P] Create `demos/taxonomy.yaml` with `branding` (`BrandingStandard.logo`, `.annotationColour`, `.titleCard` — data-model.md §6), `budget`, the six `categories` (`Category.code`, `Category.dir`, `Category.name`, `Category.surface`, `Category.description` — data-model.md §1) and `milestones` M0–M3 (`Milestone.minDemosPerCategory`, `Milestone.minDemosTotal`, `Milestone.coverage` — data-model.md §7), per `taxonomy.schema.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The discovery module, the taxonomy view, the invariant checks and the
migrated catalog. **No user story can start until this phase is done.**

**⚠️ CRITICAL**: Discovery (T005) and the check module (T009) are read by every
later phase; the migrated flows (T011) are the catalog US1–US3 act on.

- [X] T004 [P] Write failing tests in `demos/src/flows.test.ts` for discovery: `DiscoveredFlow.category` ← directory name (L2), `.lang` ← filename suffix (L4), deterministic order (L10), and `[]` for a missing directory (contracts/flow-catalog-layout.md § Discovery contract)
- [X] T005 Implement `discoverFlows` and the `DiscoveredFlow` type in `demos/src/flows.ts` to satisfy T004, per the Discovery contract, and group variants under `Demo.id` with `Demo.variants` (`en`, `es`) per data-model.md §3
- [X] T006 [P] Write failing tests in `demos/src/taxonomy.test.ts` for loading `demos/taxonomy.yaml`, building the `CoverageRow` matrix, and evaluating the milestone gate formula (data-model.md §7 gating rule, §8)
- [X] T007 Implement the taxonomy loader, the coverage matrix and the gate evaluation in `demos/src/taxonomy.ts` (validating `Capability.code`, `Capability.category`, `Capability.deferred`, `Capability.demos` — data-model.md §2; `Milestone` — §7)
- [X] T008 [P] Write failing tests in `demos/src/check.test.ts` for the invariants: id uniqueness (L3), both variants present (L4), parity (L6), branding (L7, `BrandingStandard.logo`/`annotationColour`/`titleCard` — data-model.md §6), budget (L8, `budget.maxClipMs`/`titleCardAllowanceMs` — taxonomy.schema.md)
- [X] T009 Implement the invariant checks in `demos/src/check.ts` to satisfy T008, returning one violation record per rule
- [X] T010 [P] Update `demos/src/catalog/build.ts` to walk `demos/flows/` recursively through `demos/src/flows.ts` (replacing the flat `readdir` at build.ts:247)
- [X] T011 [P] Migrate the eight existing flows to the layout: move each to its category directory, rename to `<id>.en.yaml`, and add the `<id>.es.yaml` sibling, per the migration table in `contracts/flow-catalog-layout.md`; give each `LanguageVariant` (`lang`, `title`, `description`, `steps[].caption` — data-model.md §4) its Spanish text
- [X] T012 Update `demos/src/run.ts` to discover via `demos/src/flows.ts`, add `--lang en|es|all` (default `en`) and the `<id>` / `<id>.es` artifact key per `cli.md`, threading the key through `demos/src/postprocess.ts`, `demos/src/democlip.ts` and `demos/src/handoff.ts`
- [X] T013 [P] Implement the CLI wrappers over the pure modules: `demos/src/tools/check-flows.ts` (`catalog:check`), `demos/src/tools/coverage.ts` (`coverage:report`), `demos/src/tools/list-flows.ts` (`flows:list`), per `cli.md`

**Checkpoint**: `npm test` and `npm run typecheck` pass in `demos/`; `npm run flows:list` discovers the eight migrated demos; `npm run catalog:check` runs.

---

## Phase 3: User Story 1 - A consistent, branded demo for any capability (Priority: P1) 🎯 MVP

**Goal**: Any flow in the catalog produces a sub-minute clip wearing the Graditone
logo and the shared orange annotations, and the catalog refuses to drift from it.

**Independent Test**: `cd demos && npm run catalog:check` exits 0 over the whole
catalog (every variant branded, in parity, under budget); then capture one demo per
category with `node src/run.ts <id>` and confirm each clip is < 60 s, shows the
Graditone logo and uses the orange captions.

### Tests for User Story 1 ⚠️

> Write these first; they must FAIL before T015 passes.

- [X] T014 [P] [US1] Add the catalog-level branding + budget regression test to `demos/src/check.test.ts`, asserting every discovered variant inherits the defaults (`BrandingStandard.logo`, `BrandingStandard.annotationColour` — data-model.md §6; FR-012, SC-004) and stays inside `budget.maxClipMs` (FR-011, SC-003)

### Implementation for User Story 1

- [X] T015 [US1] Run `npm run catalog:check` over the migrated catalog and fix every violation: trim `steps[].hold` on any variant over budget (L8) and remove any branding override found (L7, FR-012)
- [X] T016 [US1] Document the shared branding and the no-override rule in `demos/README.md` (logo `graditone`, annotations `#ff6c23`, the sub-minute budget)
- [ ] T017 [US1] Clip spot-check: capture one demo per category (`node src/run.ts <id>`) and confirm each clip is under 60 s with the shared logo and annotation colour (SC-003, SC-004; quickstart PR-5)

**Checkpoint**: US1 is done when `catalog:check` passes and one demo per category has been spot-checked. The catalog is already reviewable and publishable as a series.

---

## Phase 4: User Story 2 - Milestone 1: three demos per category (Priority: P2)

**Goal**: Three demos in **every** category (18 demos / 36 files), each bilingual
and passing the checks.

**Independent Test**: `cd demos && npm run coverage:report` reports `M1 met — 18
demos / 36 files, ≥3 per category`; `npm run catalog:check` still exits 0.

### Implementation for User Story 2

> Each demo is a `Plan` (`Plan.goal.category`, `Plan.goal.texts`, `Plan.steps[].captions` — data-model.md §5), written by hand in both languages at this stage. The automating tool arrives in US4.

- [ ] T018 [P] [US2] Author the Getting Started trio — plans in `demos/plans/` and `demos/flows/getting-started/{get-started-tour,get-started-themes,get-started-install-offline}.{en,es}.yaml` (capabilities A-1, A-2, A-3)
- [ ] T019 [P] [US2] Author the two new Train demos — `demos/flows/train/{train-complexity-levels,train-score-preset}.{en,es}.yaml` (C-2, C-3); `train-a-session` is already migrated
- [ ] T020 [P] [US2] Author the Practice trio — `demos/flows/practice/{practice-score-step,practice-free-play,practice-metronome}.{en,es}.yaml` (D-1, D-2, D-3)
- [ ] T021 [P] [US2] Author the Score Library trio — `demos/flows/library/{library-preloaded-scores,library-import-musicxml,library-my-scores}.{en,es}.yaml` (E-1, E-2, E-3)
- [ ] T022 [P] [US2] Author the More Views trio — `demos/flows/more-views/{view-guide,view-virtual-keyboard,plugins-import-zip}.{en,es}.yaml` (F-1, F-2, F-3)
- [X] T023 [US2] Update `demos/taxonomy.yaml` so each M1 capability lists its demo ids (`Capability.demos` — data-model.md §2), including the four migrated demos under B-1/B-4/B-5 and C-1
- [ ] T024 [US2] Run `npm run coverage:report` and confirm `M1 met` (18 demos / 36 files, ≥3 per category) — FR-016, SC-002 — and run `npm run catalog:check` (FR-022, SC-010)
- [X] T025 [US2] Resolve every new step against the derived index: `npm run catalog:build && npm run catalog:find -- "<phrase>"` for each new step, closing any gap (FR-010, SC-006)
- [X] T026 [US2] Update `demos/README.md` with the category layout, `flows:list`, the bilingual pair rule and the M1 state

**Checkpoint**: `coverage:report` reports M1 met; US1 and US2 both hold.

---

## Phase 5: User Story 3 - Milestone 2: full feature coverage (Priority: P3)

**Goal**: Every non-deferred capability is covered by at least one demo, and the
traceability matrix proves it.

**Independent Test**: `cd demos && npm run coverage:report` reports `M2 met` with no
gap line and lists F-5 as deferred/not counted.

### Implementation for User Story 3

> Demos may be hand-authored (as in US2) or, once US4 lands, drafted with
> `npm run flow:author`; the story does not depend on US4.

- [ ] T027 [P] [US3] Author the remaining Getting Started demos (A-4 language, A-5 profiles, A-6 display settings, A-7 about/project links) in `demos/flows/getting-started/`
- [ ] T028 [P] [US3] Author the remaining Play demos (B-2, B-3, B-6…B-12) in `demos/flows/play/`, reusing the migrated tempo/phrase demos where they already cover a capability
- [ ] T029 [P] [US3] Author the remaining Train demos (C-4…C-11) in `demos/flows/train/`
- [ ] T030 [P] [US3] Author the remaining Practice demos (D-4…D-12) in `demos/flows/practice/`
- [ ] T031 [P] [US3] Author the remaining Score Library demos (E-4 scales, E-5 load dialog, E-6 import warnings, E-7 offline persistence) in `demos/flows/library/`
- [ ] T032 [US3] Author the remaining More Views demo (F-4 plugin theming) — `demos/flows/more-views/view-plugin-theming.{en,es}.yaml`
- [ ] T033 [US3] Complete the traceability matrix in `demos/taxonomy.yaml`: every non-deferred `Capability.demos` non-empty; `F-5` `Capability.deferred: true` with no demos (data-model.md §2; FR-017, FR-024)
- [ ] T034 [US3] Run `npm run coverage:report` and confirm `M2 met` with no gaps, then reconcile any orphan demo (a file no capability lists) reported by the check — SC-005

**Checkpoint**: all four capabilities' stories hold; the catalog is complete for every available surface.

---

## Phase 6: User Story 4 - Author a new demo from the goal (Priority: P4)

**Goal**: A contributor turns a plain-language goal into a complete bilingual demo
without hand-hunting selectors or writing two files by hand.

**Independent Test**: Write a plan for an uncovered capability, run `npm run
flow:author -- plans/<id>.json`, and see **both** `demos/flows/<category>/<id>.en.yaml`
and `<id>.es.yaml` written with a report of `Unresolved: 0`; `catalog:check` and
`coverage:report` then pass.

### Tests for User Story 4 ⚠️

- [X] T035 [P] [US4] Write failing tests in `demos/src/generate/flow.test.ts` for one-plan→two-documents assembly and pair parity (L6, FR-023), including the `Plan.goal.category`/`goal.locales`/`goal.texts` fields (data-model.md §5)
- [X] T036 [P] [US4] Write failing tests in `demos/src/generate/author.test.ts` for both-variant emission with a non-colliding id (L3) and a category directory

### Implementation for User Story 4

- [X] T037 [US4] Extend `Goal`/`StepInput` and `assembleFlow` in `demos/src/generate/flow.ts` with `category`, `locales` and per-language `texts`/`captions`, emitting the two `LanguageVariant` documents (data-model.md §4, §5)
- [X] T038 [US4] Extend `authorFromPlan` and the `Plan` type in `demos/src/generate/author.ts` to carry the category and per-language text and return both flows
- [X] T039 [US4] Update `demos/src/tools/author-flow.ts` to write `demos/flows/<category>/<id>.en.yaml` and `<id>.es.yaml`, keeping the generation report
- [X] T040 [US4] Update the representative set (`demos/plans/*.json` and `demos/src/generate/representative.test.ts`) for the new plan shape so the existing goals still author
- [X] T041 [US4] Validate SC-008: author one previously uncovered demo from a goal end to end, timed, then confirm `catalog:check` and `coverage:report` pass
- [X] T042 [US4] Document the bilingual authoring workflow (`catalog:build` → `flow:author`) in `demos/README.md`

**Checkpoint**: a new demo can be added from a goal in both languages, and the checks keep the catalog honest.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T043 [P] Add the demo catalog entry to `FEATURES.md`
- [X] T044 [P] Record the deferred Surface (F-5, Sessions & Goals) in `DEBT.md` so it is not lost
- [ ] T045 Run the full quickstart validation: PR-1…PR-6 in `specs/103-demos-feature-catalog/quickstart.md`
- [X] T046 Run `npm test` and `npm run typecheck` in `demos/` and fix any failure
- [X] T047 Confirm SC-009: `git status` shows no video, image or rendered media file added — only flow, plan and taxonomy files

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: needs Setup; **blocks all stories**. T005 → T010/T012/T013; T007 → T013; T009 → T013.
- **US1 (Phase 3)**: needs Foundational (the check module and the migrated catalog).
- **US2 (Phase 4)**: needs Foundational; independent of US1's clip spot-check.
- **US3 (Phase 5)**: needs Foundational; independent of US1/US2 — but its M2 count builds on US2's 18 demos, so running it after US2 is the natural order.
- **US4 (Phase 6)**: needs Foundational; independent of US1–US3 (it changes the authoring tool, not the flows).
- **Polish (Phase 7)**: needs every story.

### Within a story

Tests (T004/T006/T008, T014, T035/T036) are written first and must FAIL before the
task that satisfies them. Data tasks (flows, taxonomy) precede the check task that
asserts them.

### Parallel Opportunities

- Setup: T002, T003.
- Foundational: T004, T006, T008 (the three test files) then T010, T011, T013.
- US2: T018–T022 are five disjoint directories → all parallel.
- US3: T027–T031 are five disjoint directories → all parallel.
- US4: T035, T036 in parallel.
- Polish: T043, T044 in parallel.

---

## Parallel Example: User Story 2

```bash
# The five category batches touch different directories — run them together:
Task: "Author the Getting Started trio in demos/flows/getting-started/"
Task: "Author the two new Train demos in demos/flows/train/"
Task: "Author the Practice trio in demos/flows/practice/"
Task: "Author the Score Library trio in demos/flows/library/"
Task: "Author the More Views trio in demos/flows/more-views/"
```

---

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 (Setup) → Phase 2 (Foundational).
2. Phase 3 (US1): prove the branding and the sub-minute rule over the migrated
   catalog.
3. **STOP and VALIDATE**: `catalog:check` passes and one clip per category looks
   right. That is a shippable, consistent demo set.

### Incremental delivery

1. Foundations + US1 → a small, branded, correct catalog (MVP).
2. US2 → 18 demos, three per category → review the whole series' tone.
3. US3 → full capability coverage → the catalog is "all the main features".
4. US4 → adding the next demo is a goal, not a chore.
5. Polish → docs, quickstart, the no-media guarantee.

### Notes

- Commit after each task or logical group; the data tasks (flows, taxonomy) are the
  largest diffs and are best committed per category.
- Never commit `demos/catalog/` or `demos/out/` (git-ignored).
- A demo is done only when **both** language files exist and are in parity
  (FR-022, FR-023) — a lone `en` file never counts toward a milestone.

---

## Status (2026-11-28)

**Complete**: Phase 1 (Setup), Phase 2 (Foundational), US1, and US4 (the bilingual
authoring path). **M1 is not met** — `npm run coverage:report` says so, and the rest
of this section says why.

### Implemented

- `demos/taxonomy.yaml` — the six categories, 54 capabilities (F-5 deferred) and
  milestones M0–M2, per `contracts/taxonomy.schema.md`.
- `demos/src/flows.ts`, `taxonomy.ts`, `check.ts` — discovery, the coverage matrix
  and the gate evaluation, the per-flow invariants — each written test-first, with
  `flows.test.ts`, `taxonomy.test.ts`, `check.test.ts`. **71 tests green**,
  `npm run typecheck` clean.
- `demos/src/run.ts` — discovery through `flows.ts`, `--lang en|es|all` (default
  `en`) and the `<id>` / `<id>.es` artifact key, threaded through `runner.ts`,
  `postprocess.ts`, `democlip.ts` and `handoff.ts` so a demo's two variants cannot
  collide (`runner.ts` keyed the raw directory off the flow id and would have
  wiped the English take).
- `demos/src/catalog/build.ts` — the flow scan walks the category directories.
- `flows:list`, `catalog:check`, `coverage:report` — the catalog commands.
- `flow:author` — one plan becomes **both** language variants in the category
  directory (US4); the representative set and its test follow the new shape.
- The eight flat flows are **migrated**: each now lives at
  `flows/<category>/<id>.{en,es}.yaml`, authored from a bilingual plan.
- **11 demos / 22 files**: Play 6, Train 3, Getting Started 1, Score Library 1.
- `catalog:check` green over the catalog — parity (11 pairs), branding (no
  overrides), budget, unique ids. Every `data-testid` used by a flow is present in
  the derived index (FR-010).

### Blocked — `demos-annotation-coverage-gap` (DEBT.md, P1)

M1 needs **three demos in every category**. Getting Started, Practice, Score
Library and More Views cannot reach it: the controls they would show are not
annotated (no `role` + accessible name + `data-testid`), so `catalog:find` cannot
resolve them and FR-010 forbids a guessed selector. Missing in particular: the ten
landing **themes**, install/offline, the **language** switch, **user profiles**,
**display settings**, the **Guide** view, **plugin import**, the **scales**
library, **My Scores**, the **Practice** toolbar / strict-tempo / results surfaces
— and there is no launcher handle for the Practice plugin at all (only
`practice-plugin-root`), so Practice cannot even be opened by a demo.

`settings-dark-mode` is the same problem in miniature: its plan resolves 1 of 3
steps, so no flow is written for it and T011 migrated 7 of the 8 existing flows.

### Not run

- **T017 / T045's clip spot-check** — producing a clip needs a display and a
  working audio output device (see the README's *The audio*); the data-side
  verification (SC-001…SC-004, SC-006, SC-007, SC-010) is done by the checks.
