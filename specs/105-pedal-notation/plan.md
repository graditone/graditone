# Implementation Plan: Piano Pedal Notation in Score Display

**Branch**: `pedal-notation` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/105-pedal-notation/spec.md`

## Summary

MusicXML sustain-pedal directions (`<direction-type><pedal>`) are currently dropped at import: there is no pedal domain entity, no `MeasureElement` variant, and no layout/render support. This feature imports pedal directions faithfully into the domain (`PedalMarking` events plus resolved `PedalSpan` ranges), passes them through the `ScoreDto` pipeline, and renders them as a consistent modern pedal line (a horizontal line beneath the staff with a down-notch at each press and an up-notch at each release). Geometry is identical in spirit to the existing dynamics/hairpin feature (072): the Rust/WASM layout engine computes all coordinates and the TypeScript SVG renderer only draws them. The pedal row is placed two staff spaces below the dynamics/hairpin row, so it never overlaps dynamics or hairpins. Rendering is geometry-based (SVG strokes), not font-glyph based, so no Bravura metadata changes are required. This is a display-only feature; pedal data is preserved on the score so it can drive playback later.

## Technical Context

**Language/Version**: Rust (stable), TypeScript (strict)
**Primary Dependencies**: wasm-bindgen, serde_json (Rust layout + DTO); quick-xml (MusicXML parsing); React 18, SVG DOM (TypeScript renderer)
**Storage**: N/A — layout is computed on demand from in-memory score data; no persistence changes
**Testing**: `cargo test` (Rust unit + integration: `backend/tests/pedal_parsing_test.rs`, `backend/tests/pedal_layout_test.rs`); Vitest (TypeScript: `RenderingPipeline.test.ts`); Playwright (e2e, existing suite)
**Target Platform**: Tablet PWA (iPad, Surface, Android tablets); Chrome 57+, Safari 11+
**Project Type**: Web (backend/ Rust→WASM layout engine + frontend/ React PWA)
**Performance Goals**: Layout computation ≤100ms for typical scores (constitution §III); render at 60fps
**Constraints**: Layout engine is the sole authority for all (x, y) coordinates (Principle VI); frontend renderer MUST NOT compute or adjust pedal geometry. 1 staff space = 20 logical units; font size 80 (4 staff spaces = 1em). Pedal line y = dynamics/hairpin baseline y + 3 × units_per_space (yields a 2-staff-space gap below the lowest hairpin/dynamic element). One worktree per branch (constitution › Git Worktree Workflow).
**Scale/Scope**: Affects every score that contains pedal directions (a subset of the piano repertoire). New `ScoreDto` field + two new optional `Staff` fields — backward compatible via `#[serde(default)]`. Schema version 12 → 13.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Design Gate Assessment

| Principle | Status | Notes |
|-----------|--------|-------|
| **I. Domain-Driven Design** | ✅ PASS | New `PedalMarking` / `PedalSpan` are first-class music-domain entities in `backend/src/domain/events/`, mirroring the existing `DynamicMarking` / `GradualDynamic`. Ubiquitous language preserved (press/release/retake, pedal span). |
| **II. Hexagonal Architecture** | ✅ PASS | Import + collection live in the domain importer; the layout module is core domain; the renderer is the adapter. No framework coupling; pedal data flows inward. |
| **III. PWA Architecture** | ✅ PASS | All pedal parsing, span resolution and layout happen client-side in WASM. No network calls; offline by construction. |
| **IV. Precision & Fidelity** | ✅ PASS | Pedal positions are 960-PPQ tick positions; all geometry uses integer-derived ticks and pre-computed x from note positions. No floating-point timing introduced. |
| **V. Test-First Development** | ⚠️ REQUIRED | Tests MUST precede implementation: `backend/tests/pedal_parsing_test.rs`, `backend/tests/pedal_layout_test.rs`, and renderer tests in `RenderingPipeline.test.ts`. |
| **VI. Layout Engine Authority** | ✅ PASS | All pedal x/y values (line endpoints, notch strokes, per-system split) are computed in the Rust layout engine (`layout/pedal.rs`). The renderer only draws the received geometry. |
| **VII. Regression Prevention** | ✅ PASS | Scores without pedal MUST render identically (new fields are optional/empty-skipped). Regression test added: a no-pedal score produces no `pedal_segments` and no spacing change. |
| **VIII. User Profile Awareness** | ✅ N/A | Feature stores no new user state (score content only), so no profile scoping or profile-icon obligations arise. |

**Verdict**: GATE PASSES. Proceed to Phase 0.

### Post-Design Re-Check (after Phase 1)

| Principle | Status | Notes |
|-----------|--------|-------|
| **I. Domain-Driven Design** | ✅ PASS | Entities and their invariants documented in `data-model.md`; unresolved matches (unclosed press / stray release) have explicit domain rules. |
| **II. Hexagonal Architecture** | ✅ PASS | `contracts/layout-output.md` documents the WASM output port; the renderer is a pure adapter. |
| **III. PWA Architecture** | ✅ PASS | No storage or network dependency introduced. |
| **IV. Precision & Fidelity** | ✅ PASS | Spans resolved from tick positions only; geometry derived by floor-scan on note positions. |
| **V. Test-First Development** | ⚠️ REQUIRED | Quickstart test-first checklist enumerates the failing tests to write before code. |
| **VI. Layout Engine Authority** | ✅ PASS | Contract states the renderer MUST NOT derive geometry; all notch/line coordinates are producer-guaranteed. |
| **VII. Regression Prevention** | ✅ PASS | Backward-compatible optional fields + explicit "no pedal → no change" contract test. |
| **VIII. User Profile Awareness** | ✅ N/A | As above. |

**Verdict**: GATE PASSES. No complexity justification required.

## Project Structure

### Documentation (this feature)

```text
specs/105-pedal-notation/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   └── layout-output.md
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
backend/
├── src/
│   ├── domain/
│   │   ├── events/
│   │   │   ├── dynamics.rs          # Reference pattern for the new module
│   │   │   ├── pedal.rs             # NEW — PedalKind, PedalType, PedalMarking, PedalSpan
│   │   │   └── mod.rs               # Register the new pedal module
│   │   ├── score.rs                 # ADD pedal_markings + pedal_spans fields
│   │   └── importers/musicxml/
│   │       ├── types.rs             # ADD PedalData + MeasureElement::Pedal(..)
│   │       ├── parser/structure.rs  # PARSE <pedal type line sign number> in <direction>
│   │       └── converter/structure.rs # COLLECT pedal events + resolve spans
│   ├── adapters/dtos.rs             # ADD pedal_markings + pedal_spans; bump schema to v13
│   └── layout/
│       ├── pedal.rs                 # NEW — render_pedal() per-staff segment computation
│       ├── types.rs                 # ADD PedalSegment; extend Staff
│       └── mod.rs                   # CALL render_pedal() in the per-staff loop
├── assets/bravura_metadata.json     # UNCHANGED — geometry-based rendering uses no glyphs
└── tests/
    ├── pedal_parsing_test.rs        # NEW — MusicXML → PedalMarking/PedalSpan
    └── pedal_layout_test.rs         # NEW — score JSON → PedalSegment geometry

frontend/
├── src/
│   ├── types/score.ts               # ADD PedalMarking/PedalSpan (score/DTO contract)
│   ├── wasm/layout.ts               # ADD PedalSegment; extend Staff interface
│   └── components/renderer/
│       ├── RenderingPipeline.ts     # ADD renderPedal() (lines + notches)
│       └── RenderingPipeline.test.ts# NEW test cases for pedal rendering

tests/
└── fixtures/musicxml/
    └── pedal_sustain.musicxml       # NEW fixture (no existing fixture contains <pedal>)
```

**Structure Decision**: The repository is a web application (constitution › Technology Stack: `backend/` Rust + WASM, `frontend/` React PWA). This feature follows the established 072 dynamics/hairpin shape exactly: domain entity + importer + `ScoreDto` field (backend), a new `layout/pedal.rs` module invoked from the existing per-staff loop, and a matching renderer path in `RenderingPipeline.ts` (frontend). No new projects or packages are introduced.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations — no complexity justification required.
