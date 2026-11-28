# Quickstart: validating the Graditone Demo Feature Catalog

A run guide to prove the catalog works end to end. It contains **no implementation
code** — the design lives in [plan.md](./plan.md), [data-model.md](./data-model.md)
and [contracts/](./contracts/); the work to do lives in `tasks.md`.

## Prerequisites

- Node ≥ 22.18 (the harness runs TypeScript directly).
- `cd demos && npm ci`.
- No capture prerequisites are needed for the catalog checks; only the optional
  clip spot-check (PR-5) needs `frontend/` installed and a working audio device.

## Scenario PR-1 — List the catalog without producing a video (SC-007, FR-020)

```bash
cd demos
npm run flows:list
```

**Expected**: demos grouped under the six categories; each demo shows its `id`,
`<id>.en.yaml` + `<id>.es.yaml`, and its English title. No file is written, no
browser is started.

## Scenario PR-2 — Check the per-flow invariants (SC-004, SC-006, SC-010)

```bash
cd demos
npm run catalog:check
```

**Expected**: `✓ N files · M demos · 6 categories` with `budget`, `branding` and
`parity` all `ok`, exit code 0.

**Now break it once, to prove the check bites** (then revert): edit any
`*.es.yaml` `title` to English, or add `democlip: { annotationColour: '#000000' }`,
and re-run. **Expected**: a non-zero exit naming the offending file and rule. The
same is true for a step whose `hold` differs between the two variants, or a lone
language variant with no sibling.

## Scenario PR-3 — Gate the milestones (SC-001, SC-002, SC-005)

```bash
cd demos
npm run coverage:report
```

**Expected at Milestone 1**: `M0 met`, `M1 met — 18 demos / 36 files, ≥3 per
category`, `M2 NOT met` with the remaining capabilities listed as gaps, and
`Deferred: F-5 (Sessions & Goals) — not counted`.

**Expected at Milestone 2**: `M2 met` with no gaps, and every non-deferred
capability mapped to ≥ 1 demo. Remove a capability's `demos:` entry in
`taxonomy.yaml` and re-run: **Expected**: `M2 NOT met` naming that capability.

## Scenario PR-4 — Author a demo in both languages (SC-008, FR-019/022/023)

Write a plan for an uncovered capability (see
[contracts/taxonomy.schema.md](./contracts/taxonomy.schema.md) for the category
codes and [data-model.md](./data-model.md) §5 for the plan shape), then:

```bash
cd demos
npm run catalog:build                # refresh the derived element index first
npm run flow:author -- plans/<id>.json
```

**Expected**: `✓ wrote demos/flows/<category>/<id>.en.yaml` and the same for
`.es.yaml`, a generation report with `Unresolved: 0`, and both files present.
Re-running `npm run catalog:check` passes; re-running `npm run coverage:report`
shows the capability covered. **Target**: the whole authoring step takes under
15 minutes from a plain-language goal (SC-008).

## Scenario PR-5 — Spot-check a produced clip (optional; SC-003, SC-004)

Only if you want to confirm the *video* rather than the data:

```bash
cd demos
node src/run.ts <id>            # English (default) → out/<id>.mp4
node src/run.ts <id> --lang es  # Spanish → out/<id>.es.mp4
```

**Expected**: each clip is under 60 s, wears the Graditone logo and uses the
orange annotations, and the Spanish clip's captions are in Spanish with the same
on-screen actions. This is a spot-check of one demo, not the feature's deliverable.

## Scenario PR-6 — Prove the migration kept the existing demos working (FR-021)

```bash
cd demos
npm run catalog:check
node src/run.ts --all --list
```

**Expected**: the eight migrated demos are discovered under their new category
directories, still pass the checks, and `run.ts <id>` for any of them behaves as it
did before the move (same steps, same default output path).

## Definition of done

- [ ] `npm run catalog:check` passes for the whole catalog (SC-003, SC-004, SC-006, SC-010).
- [ ] `npm run coverage:report` reports M1 met (SC-001, SC-002).
- [ ] At M2, `coverage:report` reports no non-deferred gap (SC-005).
- [ ] `npm run flows:list` prints the catalog grouped by category, producing no video (SC-007).
- [ ] `npm test` and `npm run typecheck` pass in `demos/`.
- [ ] No video, image or rendered media file is committed (SC-009).
- [ ] `demos/README.md` documents the new layout, commands and bilingual authoring.
