# Implementation Plan: Graditone Demo Feature Catalog

**Branch**: `103-demos-feature-catalog` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/103-demos-feature-catalog/spec.md`
**Worktree**: `.local/share/opencode/worktree/4ac31acf5bda8875ad5326810cb8ee3ca0339340/demos-production`

## Summary

Build the **demo catalog**: a committed taxonomy (`demos/taxonomy.yaml`), the demo
flow files that produce the videos, laid out one directory per category and one
file per language (`demos/flows/<category>/<id>.<lang>.yaml`), and the small
harness support that keeps the catalog honest — recursive flow discovery, a
bilingual authoring step, a per-flow invariant check, and a coverage report
that gates the milestones. No video is produced by this feature; the existing
capture pipeline is untouched apart from discovering flows in subdirectories.

The technical approach in one line: **the flow files stay exactly the format the
runner already consumes; everything new is data (taxonomy, flows, plans) plus
pure, tested TypeScript helpers that read them.**

## Technical Context

**Language/Version**: TypeScript, run directly by Node ≥ 22.18 (type stripping, no build step) — the harness's existing setup. YAML 1.2 for the data artifacts.
**Primary Dependencies**: `yaml` (already a `demos/` dependency) for reading/writing flow and taxonomy files; Node's built-in test runner (`node --test`). No new runtime dependencies. Playwright/ffmpeg/DemoClip are used only by the *capture* pipeline, which this feature does not change.
**Storage**: Files on disk. Committed: `demos/taxonomy.yaml`, `demos/flows/**/*.yaml`, `demos/plans/*.json`. Generated, git-ignored: `demos/catalog/elements.json`, `demos/out/`.
**Testing**: `cd demos && npm test` (`node --test "src/**/*.test.ts"`) and `npm run typecheck`. New tests are unit-level over pure helpers and the on-disk catalog.
**Target Platform**: Developer machines and CI (Node CLI); the catalog is data, consumed by the existing runner.
**Project Type**: Single — tooling and data inside `demos/`.
**Performance Goals**: whole-catalog checks (discovery, parity, branding, budget, coverage) complete in a few seconds; the sub-minute constraint is a property of each flow, verified by the runner, not by this tooling.
**Constraints**: The flow file schema is **unchanged**; no captured media; the shared logo/annotation colour are non-overridable; a step is never given a guessed selector; the catalog is reviewable without producing a video.
**Scale/Scope**: 6 categories, 54 capabilities (53 non-deferred, F-5 deferred), 18 demos at M1 (36 files) → ~53 demos (~106 files) at M2.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Applies? | Assessment |
|-----------|----------|------------|
| I. Domain-Driven Design | No | No music-domain model touched; the catalog's own language (category, capability, demo, language variant) is defined once in `data-model.md`. |
| II. Hexagonal Architecture | No | No backend/domain code. |
| III. Progressive Web Application Architecture | No | The app is unchanged; demos only *drive* it. |
| IV. Precision & Fidelity | No | No timing/layout code. |
| V. Test-First Development (NON-NEGOTIABLE) | **Yes** | Every new helper (flow discovery, parity, branding/budget check, coverage matrix) MUST be written test-first. The catalog is also itself data that tests assert on (a test per invariant). |
| VI. Layout Engine Authority | No | No spatial geometry. |
| VII. Regression Prevention | **Yes** | Discovery/parity/coverage get permanent tests so the layout decision and the bilingual rule cannot silently regress. |
| VIII. User Profile Awareness | No | The catalog stores no user state; it is static data. |
| Development Workflow › Worktree | **Yes** | Work happens in the feature worktree. |
| Documentation Currency | **Yes** | `demos/README.md` MUST be updated (new layout, commands, bilingual authoring); `FEATURES.md` gains the catalog entry. |

**Result: PASS — no violations, no Complexity Tracking needed.** The only
production-code change is a small flow-discovery update; the rest is data and pure
helpers with tests.

## Project Structure

### Documentation (this feature)

```text
specs/103-demos-feature-catalog/
├── plan.md              # This file (/speckit.plan command output)
├── spec.md              # Feature specification
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── flow-catalog-layout.md
│   ├── taxonomy.schema.md
│   └── cli.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit.tasks - NOT created here)
```

### Source Code (repository root)

```text
demos/
├── README.md                          # MODIFIED: new layout, commands, bilingual authoring
├── package.json                       # MODIFIED: add `catalog:check`, `coverage:report` scripts
├── taxonomy.yaml                      # NEW (committed): categories, capabilities, deferred, capability→demo map
├── flows/                             # NEW layout (one directory per category)
│   ├── getting-started/<id>.en.yaml | .es.yaml
│   ├── play/<id>.en.yaml | .es.yaml
│   ├── train/<id>.en.yaml | .es.yaml
│   ├── practice/<id>.en.yaml | .es.yaml
│   ├── library/<id>.en.yaml | .es.yaml
│   └── more-views/<id>.en.yaml | .es.yaml
├── plans/<id>.json                    # authoring plan (per-language text) — one per demo
└── src/
    ├── flows.ts                       # NEW: recursive discovery, category/lang parsing, id index, brand defaults
    ├── taxonomy.ts                    # NEW: load taxonomy, build coverage matrix, evaluate milestone gates
    ├── check.ts                       # NEW: pure invariant checks (parity, branding, budget, ids, families)
    ├── flows.test.ts                  # NEW (test-first)
    ├── taxonomy.test.ts               # NEW (test-first)
    ├── check.test.ts                  # NEW (test-first)
    ├── catalog/
    │   └── build.ts                   # MODIFIED: walk flows/ recursively (was flat)
    ├── generate/
    │   ├── author.ts                  # MODIFIED: plan → both language variants in the category directory
    │   └── flow.ts                    # MODIFIED: assembleFlow gains category + per-language text
    ├── tools/
    │   ├── author-flow.ts             # MODIFIED: write <category>/<id>.<lang>.yaml (both)
    │   ├── list-flows.ts              # NEW: `flows:list` grouped by category
    │   ├── check-flows.ts             # NEW: `catalog:check`
    │   ├── coverage.ts                # NEW: `coverage:report` (matrix + milestone gates)
    │   └── build-index.ts             # unchanged
    └── run.ts                         # MODIFIED: loadFlows() via src/flows.ts; `--list` grouped by category
```

**Structure Decision**: Single project. Everything lives under `demos/` — data
(`taxonomy.yaml`, `flows/`, `plans/`) plus the harness helpers that validate it.
No changes to `frontend/` or `backend/`. The new pure helpers (`src/flows.ts`,
`src/taxonomy.ts`, `src/check.ts`) are separated from the CLI wrappers in
`src/tools/` so they can be unit-tested without touching disk layout, matching the
existing split between `src/catalog/*` (pure) and `src/tools/*` (CLI).

## Complexity Tracking

> No constitution violations. Section intentionally empty.

## Phase 0 & 1 Outputs

| Artifact | Purpose |
|----------|---------|
| [research.md](./research.md) | D1–D9: discovery, category/language encoding, bilingual authoring, taxonomy as data, branding/budget checks, migration, listing, plan location. |
| [data-model.md](./data-model.md) | TaxonomyCategory, Capability, Demo, LanguageVariant, Plan, BrandingStandard, Milestone, CoverageRow + derived invariants. |
| [contracts/flow-catalog-layout.md](./contracts/flow-catalog-layout.md) | The on-disk layout, the parity/branding/budget rules, the discovery contract, and the migration table for the eight existing flows. |
| [contracts/taxonomy.schema.md](./contracts/taxonomy.schema.md) | The `demos/taxonomy.yaml` shape and how `coverage:report` reconciles it. |
| [contracts/cli.md](./contracts/cli.md) | The new commands and the runner's language-selection rule. |
| [quickstart.md](./quickstart.md) | Six runnable validation scenarios mapped to the success criteria. |

## Post-Design Constitution Re-check

*Re-evaluated after Phase 1 design.*

| Principle | Assessment after design |
|-----------|-------------------------|
| V. Test-First (NON-NEGOTIABLE) | **Holds.** Every new module (`src/flows.ts`, `src/taxonomy.ts`, `src/check.ts`) has a named test file written first; the commands are thin wrappers over tested pure functions. |
| VII. Regression Prevention | **Holds.** Discovery, parity, branding and coverage each get a permanent test; the layout and bilingual rules are asserted, not documented-only. |
| Documentation Currency | **Holds — required by the plan.** `demos/README.md` (layout, commands, bilingual authoring, `--lang`, output key) and `FEATURES.md` (the catalog entry) are completion criteria in the quickstart. |
| Worktree | **Holds.** Work is in the feature worktree. |
| I, II, III, IV, VI, VIII | **Not applicable.** No domain model, backend, PWA, timing, layout or user-state changes. |

**Result: PASS.** No violations introduced by the design; no Complexity Tracking
entries. The only production-code change beyond pure helpers is the small flow
discovery/output-key update described in [contracts/cli.md](./contracts/cli.md).
