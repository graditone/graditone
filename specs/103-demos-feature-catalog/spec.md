# Feature Specification: Graditone Demo Feature Catalog

**Feature Branch**: `demos-production`
**Created**: 2026-11-28
**Status**: Draft
**Input**: User description: "Create a Graditone demos plan to show in short videos, <1m, all the main features in Graditone. Define the features taxonomy and for each category in it, create the yaml files describing the demos. Define milestones based on the number of demos generated. In the first milestones, 3 demos yaml files for each category must be created. The categories are probably the plugins (Play, Train, Practice) but let's challenge them during the process. In a second milestone, all the main features for each category must be covered. Do not create videos, just the yaml files to produces them. All the produced videos will be in Graditone project shariing the same logo and annotations color."

## Overview

Graditone's capabilities are broad — a plugin host with three practice modes, a
score library, a documentation view and an extensible plugin system. There is no
single, agreed map of what to show in a demo video, no coverage guarantee, and no
consistent branding across the clips that do exist.

This feature defines a **demo catalog**: a features taxonomy, one short (< 60 s)
demo per catalogued capability — an English and a Spanish variant — and
milestones that gate progress by the number of demos produced. The deliverable is
**data only** — the declarative flow files that the existing capture pipeline
turns into videos. No video is produced by this feature.

## Clarifications

### Session 2026-11-28

- Q: How are the demo flow files organized? → A: Per-category subdirectories — one directory per taxonomy category under `demos/flows/`
- Q: What language is the demo text written in? → A: English + Spanish — every demo ships both language variants
- Q: Is the external Sessions & Goals feature in scope for the coverage milestone? → A: Keep it deferred — catalogued (F-5) but excluded from the Milestone 2 coverage gate

## Features Taxonomy

The taxonomy is the answer to "what are the categories?" The starting guess was
the plugins — **Play**, **Train**, **Practice**. That guess is only partly right:
it names the three *core* plugins and misses everything that is not inside a core
plugin. The taxonomy below challenges it on three points:

1. **The app shell is its own category.** Landing, the plugin launcher, themes,
   install/offline and profiles are experienced before any plugin and belong to
   none of the three. They are the "first 10 seconds" of any demo and must be
   catalogueable.
2. **The score library is shared, not a Play sub-feature.** Import, *My Scores*,
   the Scales library and the load dialog are reached from more than one plugin
   (Play, Train, Practice all load scores). Filing them under Play would hide
   them from the other two.
3. **"Everything else" is not one bucket.** The Guide view, the Virtual Keyboard
   and third-party plugin management are distinct, independently demoable
   surfaces; they get their own category rather than being appended to Play.

The result is **six categories** (a seventh — *Sessions & Goals* — is defined but
deferred, see Assumptions). Each category holds a set of **capabilities**; each
capability is the unit of coverage and the thing a demo shows.

| Code | Category | In one line | Primary surface |
|------|----------|-------------|-----------------|
| **A** | Getting Started | Land in the app, choose a mode, make it yours | Landing screen / shell |
| **B** | Play | Load a score and listen, with full transport control | `play-score` plugin |
| **C** | Train | Guided note-reading exercises with scoring | `train-view` plugin |
| **D** | Practice | Note-by-note score practice with timing feedback | `practice-view-plugin` |
| **E** | Score Library | Get scores in and find them again | Load dialog (shared) |
| **F** | More Views & Extensibility | Docs, on-screen keyboard, third-party plugins | Guide / Virtual Keyboard / Settings |

### Capability inventory (coverage units)

Each capability has a stable code used by the traceability matrix in
Milestones. Capabilities marked *(deferred)* are named for completeness but
excluded from Milestone 2 (see Assumptions).

| Code | Category | Capability |
|------|----------|------------|
| A-1 | Getting Started | Landing screen & plugin launcher (Play / Train / Practice / Guide) |
| A-2 | Getting Started | Ten warm landing themes, live switching, deep links |
| A-3 | Getting Started | Install as an app & use offline |
| A-4 | Getting Started | Interface language (English / Spanish) |
| A-5 | Getting Started | User profiles |
| A-6 | Getting Started | Display settings (dark mode, volume) |
| A-7 | Getting Started | About / project links |
| B-1 | Play | Open a bundled score and play it |
| B-2 | Play | Transport: play / pause / stop and elapsed time |
| B-3 | Play | Current-note highlight and auto-scroll |
| B-4 | Play | Tempo control: slider, ± steps, tap vs hold, snap to score tempo |
| B-5 | Play | Phrases: show, step through, reproduce a phrase |
| B-6 | Play | Seek: tap a note / tap the score to toggle playback |
| B-7 | Play | Pin & loop: long-press to set and clear a loop region |
| B-8 | Play | Return to start |
| B-9 | Play | Jump to a measure / repeat navigation |
| B-10 | Play | Display settings: dark mode for the score |
| B-11 | Play | Multi-instrument playback |
| B-12 | Play | Score-defined tempo and dynamic volume |
| C-1 | Train | Start a session with the on-screen keyboard |
| C-2 | Train | Complexity levels (Low / Mid / High), remembered |
| C-3 | Train | Exercise presets: Random, C-major scale, Score |
| C-4 | Train | Step mode vs Flow mode |
| C-5 | Train | Microphone pitch input |
| C-6 | Train | MIDI keyboard input |
| C-7 | Train | Countdown → Playing → Results lifecycle |
| C-8 | Train | Scoring and grade messages |
| C-9 | Train | Replay and Retry |
| C-10 | Train | Note durations and holds (early release) |
| C-11 | Train | Tied notes in exercises |
| D-1 | Practice | Score step practice: play the highlighted note to advance |
| D-2 | Practice | Free practice without a score |
| D-3 | Practice | Metronome, including armed/deferred start |
| D-4 | Practice | Strict tempo mode (badge, ±ms flash, three-miss stop, tempo banner) |
| D-5 | Practice | Live timing-feedback overlay |
| D-6 | Practice | Hold durations with a progress indicator |
| D-7 | Practice | Results report: per-note table, timing deviation, chart |
| D-8 | Practice | Saved practice: save, repractice, session actions |
| D-9 | Practice | Loop a section |
| D-10 | Practice | Accompaniment |
| D-11 | Practice | MIDI connectivity indicator |
| D-12 | Practice | Tempo control inside practice |
| E-1 | Score Library | Browse the bundled scores |
| E-2 | Score Library | Import a MusicXML file from the device |
| E-3 | Score Library | *My Scores*: persistence, delete with undo |
| E-4 | Score Library | Scales library |
| E-5 | Score Library | Load dialog structure (collapsible groups, sources) |
| E-6 | Score Library | Import warnings and error handling |
| E-7 | Score Library | Offline persistence across reloads |
| F-1 | More Views | Guide: the built-in documentation view |
| F-2 | More Views | Virtual Keyboard: play, staff render, octave shift |
| F-3 | More Views | Import a third-party plugin package |
| F-4 | More Views | Plugin theming (a plugin follows the active theme) |
| F-5 | (deferred) | Sessions & Goals *(deferred — external plugin, not in this checkout)* |

## Artifacts

The feature produces **demo flow files**: **two declarative files per demo** —
one language variant each (English and Spanish) — under `demos/flows/<category>/`,
using the existing flow format (`id`, `title`, `description`, `viewport`, `steps`,
`democlip`). An optional authoring plan file may accompany a demo under
`demos/plans/`. Together the two language variants are the single source of truth
for the video, its title, its description and its annotations; they are the
artifacts that are committed. A **demo** is the logical unit (one bilingual
pair); the two files differ only in their user-visible text.

The **category directory** names the taxonomy category; a demo's files are
`<id>.en.yaml` and `<id>.es.yaml`, where `<id>` is the demo's `id` — its `id`
field, identical in both files, and globally unique across the catalog:

| Category | Directory |
|----------|-----------|
| A Getting Started | `demos/flows/getting-started/` |
| B Play | `demos/flows/play/` |
| C Train | `demos/flows/train/` |
| D Practice | `demos/flows/practice/` |
| E Score Library | `demos/flows/library/` |
| F More Views | `demos/flows/more-views/` |

Two properties are **project-wide and identical for every demo**:

- the **Graditone logo** mark on the clip, and
- the **annotation colour** used for captions and cues (Graditone orange).

Every flow relies on the project defaults for these (Graditone logo; the orange
annotation colour) and MUST NOT override them, so the whole catalog is
visually one series. A flow may only set a different logo or annotation colour
with an explicit, reviewed reason recorded in the flow.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A consistent, branded demo for any capability (Priority: P1)

A product owner wants a short video that shows one Graditone capability and can
be dropped next to any other Graditone demo and look like it belongs. They pick
the capability from the catalog and get a flow file that produces a clip under a
minute, wearing the Graditone logo and the same orange annotations as every
other demo.

**Why this priority**: Consistent branding and the sub-minute length are the two
constraints that make the whole catalog publishable as one series. Without them
individual demos are unusable as a set, so this must hold for the very first
demos.

**Independent Test**: Take any flow file from the catalog, produce its clip, and
verify it is under 60 s, carries the Graditone logo and uses the shared
annotation colour. Repeat for a second flow from a different category and confirm
they are indistinguishable in branding.

**Acceptance Scenarios**:

1. **Given** a finished flow file in the catalog, **When** its clip is produced,
   **Then** the clip's duration is under 60 seconds.
2. **Given** any two flow files in the catalog, **When** their clips are
   produced, **Then** both show the Graditone logo and the same annotation
   colour, and neither flow overrides the shared branding.
3. **Given** the catalog, **When** a reader lists it, **Then** every demo is
   grouped under exactly one taxonomy category.

---

### User Story 2 - Milestone 1: three demos per category (Priority: P2)

A stakeholder wants an early, reviewable slice: the taxonomy agreed and three
demos for each category, so the tone, length and branding of the whole catalog
can be judged after a small amount of work.

**Why this priority**: It is the first gate the user defined and the cheapest
way to validate the taxonomy and the shared format before scaling to full
coverage.

**Independent Test**: Count the demos. There are at least three per category (six
categories) — each an English + Spanish pair producing a sub-minute branded clip —
and every category is represented.

**Acceptance Scenarios**:

1. **Given** the initial catalog, **When** the demos are counted per category,
   **Then** each of the six categories has at least three demos (six flow files).
2. **Given** the Milestone 1 demos, **When** each is produced, **Then** each
   yields a valid sub-minute clip and no run reports an unresolved selector.

---

### User Story 3 - Milestone 2: full feature coverage (Priority: P3)

A stakeholder wants confidence that the catalog demonstrates **all the main
features**, not just three per category: every capability in the taxonomy has at
least one demo, and a traceability matrix proves it.

**Why this priority**: It is the completion gate — the catalog is only "the
features of Graditone" once coverage is complete and auditable.

**Independent Test**: For every capability code in the inventory, look up at least
one demo that demonstrates it; the traceability matrix has no empty cells.

**Acceptance Scenarios**:

1. **Given** the Milestone 2 catalog, **When** the traceability matrix is
   checked, **Then** every non-deferred capability maps to at least one demo.
2. **Given** a capability, **When** its demo is produced, **Then** the demo's
   steps actually exercise that capability (the caption/steps name it and the
   selectors belong to its surface).

---

### User Story 4 - Author a new demo from the goal (Priority: P4)

A contributor who notices an uncovered capability wants to add its demo without
hand-hunting selectors or inventing a format. They describe the goal in plain
language and get a runnable flow file with resolved controls.

**Why this priority**: It keeps coverage current as the product grows and makes
Milestone 2 maintainable; it builds on the existing goal-to-flow authoring path.

**Independent Test**: From a one-line goal for an uncovered capability, produce a
demo — both language variants — whose steps all resolve, then confirm it fits the
naming, length and branding conventions.

**Acceptance Scenarios**:

1. **Given** a plain-language goal for an uncovered capability, **When** the flow
   is authored, **Then** every step resolves to a real control and none is
   guessed.
2. **Given** a new demo, **When** it is added, **Then** it follows the naming
   convention, appears under the correct category, and ships both language
   variants in parity.

---

### Edge Cases

- **A capability spans categories** (e.g. tempo control appears in Play and
  Practice): it is catalogueable in each category that hosts it, and the
  capability inventory lists it once per category, so no demo is duplicated but
  no surface is left uncovered.
- **A capability has no on-screen control** (e.g. score-defined tempo, dynamic
  volume): the demo shows the observable effect (the score starts at its marked
  tempo; loud/soft passages) rather than a control.
- **An existing flow exceeds the budget**: an existing demo whose holds add up to
  more than the sub-minute budget is trimmed, not dropped.
- **A flow needs input the harness cannot produce** (a hardware MIDI keyboard, a
  microphone): the demo shows the on-screen equivalent (Virtual Keyboard /
  Train's on-screen keyboard) and names the hardware input in a caption, so the
  clip is producible without hardware.
- **The shared branding is overridden**: a flow that sets a different logo or
  annotation colour is flagged, and the override must be justified in the flow.
- **A capability is only in a deferred surface** (Sessions & Goals): it is
  catalogued but excluded from Milestone 2, and the matrix marks it deferred
  rather than covered or missing.
- **A language variant is missing or drifts**: a demo with only one file, or whose
  two files disagree on steps, selectors, holds or `id`, is **not** counted as
  done — the bilingual pair is the unit of coverage, so a drifted pair is fixed or
  removed from the count, never left half-translated.

## Requirements *(mandatory)*

### Functional Requirements

**Taxonomy & catalog**

- **FR-001**: The catalog MUST define a features taxonomy with named categories,
  each with a short description and the primary surface it lives on.
- **FR-002**: The taxonomy MUST include, at minimum, the three core plugins as
  categories: Play, Train and Practice.
- **FR-003**: The taxonomy MUST also cover non-plugin surfaces as their own
  categories, at least: the app shell / Getting Started, the shared Score
  Library, and a More Views & Extensibility category.
- **FR-004**: Every category MUST enumerate its **capabilities**, and every
  capability MUST carry a stable code used for coverage tracking.
- **FR-005**: Every demo MUST be assigned to exactly one category and MUST live
  in that category's directory under `demos/flows/`.

**Demos**

- **FR-006**: There MUST be one demo per catalogueable capability, or one demo
  covering several related capabilities of the same surface where a single short
  clip is the natural unit.
- **FR-007**: Each demo MUST be a pair of declarative flow files under
  `demos/flows/<category>/` — an English variant (`<id>.en.yaml`) and a Spanish
  variant (`<id>.es.yaml`) — using the existing flow format, and MAY have a
  companion plan under `demos/plans/`.
- **FR-008**: A demo's two files MUST carry the demo's `id` as their `id` field
  and MUST be named `<id>.en.yaml` / `<id>.es.yaml`; the `id` MUST be globally
  unique across the catalog.
- **FR-009**: Each language variant MUST include a `title`, a `description` and
  one `caption` per meaningful step, written in that variant's language for the
  target audience.
- **FR-010**: Each demo's steps MUST resolve to real controls or verifiable
  conditions (no guessed selectors); a step that cannot be resolved MUST be
  reported, not silently emitted.

**Constraints on the videos the flows produce**

- **FR-011**: Each demo flow MUST be authored to produce a clip shorter than 60
  seconds, including the title card.
- **FR-012**: Every demo MUST use the shared Graditone logo and the shared
  annotation colour; a flow MUST NOT override them without a recorded reason.
- **FR-013**: The catalog MUST NOT itself produce any video; it produces flow
  files only. Producing a video is a separate, later action.
- **FR-014**: Demos that depend on hardware (MIDI, microphone) MUST remain
  producible without that hardware by demonstrating the on-screen equivalent and
  naming the hardware in a caption.

**Milestones**

- **FR-015**: The catalog MUST define milestones gated by the number of demos
  produced (a demo being its English + Spanish pair).
- **FR-016**: Milestone 1 MUST require at least three demos for each category,
  across all categories.
- **FR-017**: Milestone 2 MUST require that every non-deferred capability in the
  taxonomy is covered by at least one demo, and MUST include a traceability matrix
  mapping capability → demo.
- **FR-018**: A later milestone MUST NOT be declared complete while an earlier
  milestone's minimum count is unmet.

**Authoring & maintenance**

- **FR-019**: A new demo MUST be authorable from a plain-language goal so an
  uncovered capability can be added without hand-hunting selectors, and MUST be
  produced in both language variants (FR-022).
- **FR-020**: The catalog MUST be listable, showing each demo grouped by its
  category directory, so coverage can be reviewed without producing videos.
- **FR-021**: Adding a capability to the taxonomy MUST NOT require changing
  existing demos other than to move a demo into another category directory.

**Localization**

- **FR-022**: Every demo MUST ship both an English and a Spanish variant; a demo
  with only one language is incomplete and MUST NOT count toward a milestone.
- **FR-023**: A demo's two variants MUST stay in parity — the same steps,
  selectors, holds and branding — differing only in user-visible text, and MUST
  carry the same `id`.

**Deferral**

- **FR-024**: A capability whose surface is not available in the checkout
  (currently Sessions & Goals, F-5) MUST be catalogued with a deferred mark, MUST
  NOT count as covered or as missing in the traceability matrix, and MUST NOT
  block Milestone 2.

### Key Entities

- **Taxonomy Category**: a named bucket of the product's features (code, name,
  one-line description, primary surface). Owns zero or more capabilities.
- **Capability**: the unit of coverage — a specific, demoable feature (code,
  category, description, surface, whether it is deferred). Covered by one or
  more demos.
- **Demo**: the logical demo — one capability's story in two languages. Owns two
  **Language Variants** and belongs to exactly one category; covers one or more
  capabilities. Identified by a globally unique `id`.
- **Language Variant**: one flow file for a demo in one language (`<id>.en.yaml`
  or `<id>.es.yaml`), holding that language's `title`, `description` and captions
  (`viewport`, `steps`, `democlip` branding are shared). A demo is incomplete
  until both variants exist.
- **Milestone**: a coverage gate defined by a minimum number of demos and, at
  the final gate, complete capability coverage. Has a name, a count target and a
  definition of done.
- **Branding Standard**: the shared logo and annotation colour that every demo
  inherits; not overridable without a recorded reason.
- **Traceability Matrix**: the mapping from every capability to the demo(s) that
  cover it, including the deferred marker.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The catalog defines at least six taxonomy categories, each with a
  description, a primary surface and at least three named capabilities.
- **SC-002**: Milestone 1 is met: at least 18 demos exist, with at least three
  demos in each of the six categories. Since every demo ships two language
  variants, this is at least 36 flow files.
- **SC-003**: 100% of demo flow files produce a clip shorter than 60 seconds.
- **SC-004**: 100% of demo flow files use the shared logo and the shared
  annotation colour, with zero unjustified overrides.
- **SC-005**: Milestone 2 is met: 100% of non-deferred capabilities are covered
  by at least one demo, with no empty cells in the traceability matrix.
- **SC-006**: 100% of demo flow files run with zero unresolved selectors
  reported.
- **SC-007**: The whole catalog can be listed (grouped by category) in a single
  command without producing any video.
- **SC-008**: A contributor can add a covering demo for a previously uncovered
  capability in under 15 minutes from a plain-language goal, producing files
  that pass SC-003, SC-004 and SC-006.
- **SC-009**: No video, image or rendered media file is added by this feature —
  only flow (and optional plan) files.
- **SC-010**: 100% of demos ship both language variants, and every pair is in
  parity — the same `id` and the same steps, with only the text translated.

## Milestones

Milestones are gated by the **number of demos** produced — a demo counts only
once both of its language variants exist, so a demo's **file count is always
double** its demo count. Counts are cumulative; a milestone is done only when its
count target *and* its coverage condition both hold.

### M0 — Foundation & Branding (0 new demos)

Agree the taxonomy, fix the artifact conventions (per-category directories,
`<id>.en.yaml` / `<id>.es.yaml` naming, `title`/`description`/`caption`
expectations, the sub-minute budget) and confirm the shared branding: Graditone
logo, Graditone-orange annotations, no per-flow override.

- **Deliverable**: the taxonomy above, frozen for M1; the conventions recorded.
- **Gate**: a single flow from any category produces a clip under 60 s wearing
  the shared logo and annotation colour.

### M1 — Category Baselines (18 demos · 3 per category)

Three demos — each an English + Spanish pair — for **every** category, so the
tone and format of the whole catalog can be reviewed on a small slice. Existing
flows that fit are reused rather than rewritten.

Planned M1 demos (existing flows in *italics*; every name below is an `id`, so
its two files are `demos/flows/<category>/<id>.en.yaml` and `<id>.es.yaml`):

| Category | Demo 1 | Demo 2 | Demo 3 |
|----------|--------|--------|--------|
| **A** Getting Started | `get-started-tour` — landing & the three modes | `get-started-themes` — switch landing themes | `get-started-install-offline` — install & go offline |
| **B** Play | *`play-a-score`* — open and listen | *`play-a-score-tempo`* — change tempo mid-play | *`play-score-third-phrase`* — show phrases, reproduce one |
| **C** Train | *`train-a-session`* — start a session | `train-complexity-levels` — pick Low/Mid/High | `train-score-preset` — practice from a loaded score |
| **D** Practice | `practice-score-step` — play the highlighted note | `practice-free-play` — free practice | `practice-metronome` — metronome with deferred start |
| **E** Score Library | `library-preloaded-scores` — browse bundled scores | `library-import-musicxml` — import from device | `library-my-scores` — persisted scores, delete/undo |
| **F** More Views | `view-guide` — the Guide docs view | `view-virtual-keyboard` — play & shift octave | `plugins-import-zip` — import a third-party plugin |

- **Deliverables**: 18 demos (36 flow files) — 3 demos per category, each with an
  English and a Spanish variant.
- **Gate**: SC-002, SC-003, SC-004, SC-006 and SC-010 all hold for these demos.

### M2 — Feature Coverage (≈53 demos · all capabilities)

Every non-deferred capability in the inventory has at least one demo. Target
counts per category are **demos** (coverage floors, not ceilings); each demo is
two files, so M2 lands at roughly 106 flow files.

| Category | M1 demos | M2 target | Capabilities to cover |
|----------|----------|-----------|-----------------------|
| A Getting Started | 3 | 7 | A-1…A-7 |
| B Play | 3 | 12 | B-1…B-12 |
| C Train | 3 | 11 | C-1…C-11 |
| D Practice | 3 | 12 | D-1…D-12 |
| E Score Library | 3 | 7 | E-1…E-7 |
| F More Views | 3 | 4 | F-1…F-4 |
| **Total** | **18** | **53** | **53 non-deferred capabilities** |

- **Deliverables**: the full demo set plus the traceability matrix (capability →
  demo) with no empty cells.
- **Gate**: SC-005 and SC-001 hold; SC-003/SC-004/SC-006/SC-010 still hold for
  the whole set.

### M3 (optional) — Series polish

Group the demos into a publishable series: a single catalog listing, a consistent
ordering, and an optional "tour" overview. No new capabilities; no videos
produced by this feature.

## Assumptions

- **Taxonomy is the six categories above.** The user invited challenging the
  plugin-only guess; Point 1–3 of *Features Taxonomy* record the reasoning. The
  taxonomy is revisable in `/speckit.clarify` without redoing the demos, because
  demos map to capabilities and capabilities carry their category.
- **Sub-minute means the finished clip, including the title card.** Flows are
  budgeted so the sum of step holds leaves headroom for the card; the
  conservative reading is chosen so the constraint cannot be violated by a card.
- **The shared logo is Graditone and the shared annotation colour is Graditone
  orange (the project defaults).** Demos inherit them and do not override them;
  the brand is "one project, one series".
- **Sessions & Goals is deferred.** Its plugin is external and not present in this
  checkout; its capabilities (F-5) are catalogued for later but excluded from the
  M2 coverage gate. If the plugin lands, F-5 becomes a normal capability with its
  own demos and the M2 count rises accordingly.
- **Existing flows are reusable.** Flows already in `demos/flows/` that match a
  capability count toward M1/M2 after a budget and branding check; they are moved
  into the matching category directory, renamed to `<id>.en.yaml`, given a Spanish
  variant, and are not otherwise rewritten for the sake of it.
- **Demos live in per-category subdirectories, one file per language.** Decided
  in `/speckit.clarify` (2026-11-28): `demos/flows/<category>/<id>.en.yaml` and
  `<id>.es.yaml`, with `<id>` globally unique. The catalog's own tooling (a flow
  index, the list command) walks those directories; the plan covers that small
  update.
- **Demos ship in English and Spanish.** Decided in `/speckit.clarify`
  (2026-11-28): each demo is an English + Spanish pair; the pair is the unit of
  coverage and counts once, so file counts are double the demo counts. Only
  user-visible text (title, description, captions) is translated; the steps,
  selectors, holds and branding are identical. The two languages are the ones the
  app already ships; no further languages are in scope.
- **"YAML files describing the demos" = the existing flow format.** The
  deliverable is the flow file pair (English + Spanish) plus an optional plan
  file; it is data, not code, and needs no new tooling.
- **No video capture in this feature.** Producing clips is the existing
  pipeline's job and is explicitly out of scope here (FR-013, SC-009).
- **Hardware-dependent capabilities are shown on-screen.** MIDI and microphone
  features are demonstrated through the on-screen equivalents so every flow is
  producible in CI without hardware (FR-014).
- **Audience is the first-time viewer.** Captions assume no prior knowledge,
  matching the existing flows' `audience: first-time user`.

## Dependencies

- The existing demo harness and its flow format (`demos/README.md`): the source of
  truth for what a flow file may contain.
- The goal-to-flow authoring path (Feature 102): how new demos are drafted and
  how selectors are resolved rather than guessed.
- The derived element index built from the app's own annotations: the reason
  FR-010 (no guessed selectors) is enforceable.
- Flow discovery in the demo harness: today it reads `demos/flows/*.yaml` as a
  flat set, so it needs a small update to walk the per-category subdirectories
  (`demos/flows/<category>/<id>.<lang>.yaml`) — a discovery change only, no format
  change.

## Out of Scope

- Producing, editing or publishing any video, image or rendered media (SC-009).
- Changing Graditone's features or its plugin set. (The demo harness gets only a
  flow-discovery update to read the category subdirectories — see Dependencies.)
- Translation of the demos beyond the languages the app already ships.
- The external Sessions & Goals plugin (deferred, see Assumptions).
