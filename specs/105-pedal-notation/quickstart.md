# Quickstart: Piano Pedal Notation in Score Display (105)

**Feature**: 105-pedal-notation  
**Worktree**: `/Users/alvaro.delcastillo/.local/share/opencode/worktree/4ac31acf5bda8875ad5326810cb8ee3ca0339340/pedal-notation`

## What This Feature Does

Adds visual rendering of piano sustain-pedal notation (a modern pedal line with a down-notch at each press and an up-notch at each release) to the score layout and SVG renderer. Pedal directions were previously dropped at MusicXML import; this feature imports them, resolves press→release spans, and draws them below the staff, beneath dynamics and hairpins.

## Architecture Overview

```
MusicXML file
      ↓
  Importer (Rust) ── PARSE <pedal> into MeasureElement::Pedal, then ── NEW
      ↓              COLLECT PedalMarking events + resolve PedalSpan ranges
  Score / ScoreDto ── NEW pedal_markings[] + pedal_spans[] (schema v12 → v13)
      ↓
  compute_layout() [WASM / Rust]
      ↓ NEW: render_pedal() reads pedal_spans from the score JSON
  GlobalLayout ── Staff now has pedal_segments[]
      ↓
  RenderingPipeline.ts [TypeScript]
      ↓ NEW: renderPedal() draws the line + notches as SVG <line> elements
  SVG output
```

## Key Files to Change

| File | Change |
|------|--------|
| `backend/src/domain/events/pedal.rs` | **NEW** — `PedalKind`, `PedalType`, `PedalMarking`, `PedalSpan` |
| `backend/src/domain/events/mod.rs` | Add `pub mod pedal;` |
| `backend/src/domain/score.rs` | ADD `pedal_markings`, `pedal_spans` fields |
| `backend/src/domain/importers/musicxml/types.rs` | ADD `PedalData` + `MeasureElement::Pedal` |
| `backend/src/domain/importers/musicxml/parser/structure.rs` | PARSE `<pedal type line sign number>` |
| `backend/src/domain/importers/musicxml/converter/structure.rs` | COLLECT pedal events + resolve spans |
| `backend/src/domain/importers/musicxml/converter/mod.rs` | Wire collection into the score build |
| `backend/src/adapters/dtos.rs` | ADD `pedal_markings` + `pedal_spans`; bump schema to v13 |
| `backend/src/layout/pedal.rs` | **NEW** — `render_pedal()` per-staff segment builder |
| `backend/src/layout/types.rs` | ADD `PedalSegment`; extend `Staff` |
| `backend/src/layout/mod.rs` | CALL `render_pedal()` in the per-staff loop |
| `frontend/src/wasm/layout.ts` | ADD `PedalSegment` interface; extend `Staff` |
| `frontend/src/types/score.ts` | ADD optional `PedalMarking`/`PedalSpan` (score contract) |
| `frontend/src/components/renderer/RenderingPipeline.ts` | ADD `renderPedal()` in `renderStaff()` |
| `tests/fixtures/musicxml/pedal_sustain.musicxml` | **NEW** fixture (no existing fixture contains `<pedal>`) |

## Key Conventions to Follow

- **Layout engine authority (Principle VI)**: All x/y coordinates are computed in Rust. The TypeScript renderer only draws what it receives — it MUST NOT compute, clip, or adjust positions.
- **1 staff space = 20 logical units** at the default `units_per_space = 20.0`.
- **Pedal line y** = at least `2 × units_per_space` below the lowest below-staff content on that staff (a low note's ledger lines, a below-staff fingering, dynamics, hairpins), or `2 × units_per_space` below the bottom staff line when nothing sits below — so the line never collides with notes.
- **"Ped." sign** = none. The modern line style is used: a press mark (descending stroke) at the start and a release mark (ascending stroke) at the end.
- **Notch height** = `1.5 × units_per_space`; start (press) notch rises from the line, end (release) notch descends from the line.
- **Line stroke-width** = `1.5` (same as `STAFF_LINE_STROKE_WIDTH` / hairpins).
- **No Bravura metadata change** — rendering is geometry-based, not glyph-based.
- **Backward compatibility**: every new field uses `#[serde(default, skip_serializing_if = "Vec::is_empty")]` — existing tests and serialised scores are unaffected.

## Test-First Checklist (Principle V)

Before writing any implementation:

1. [ ] `backend/tests/pedal_parsing_test.rs` — failing tests for:
   - `<pedal type="start"/>` + `<pedal type="stop"/>` → one `PedalSpan` with `stop_tick = Some(..)`
   - `change` → two adjacent spans sharing the same tick
   - `continue` → keeps the span open (no new span)
   - Unclosed press → a span with `stop_tick = None`
   - Stray `stop` (no press) → ignored
   - Non-sustain pedal types are imported but flagged (not drawn)
2. [ ] `backend/tests/pedal_layout_test.rs` — failing tests for:
   - Press/release span → one `PedalSegment` with `start_notch`/`end_notch` true, `y = baseline + 3 × units_per_space`
   - Span crossing a system line break → two segments with correct `continues_right` / `continues_left` and suppressed notches
   - Retake → two adjacent segments (end notch then start notch)
   - Unclosed press → one segment to system end with `end_notch = false`
   - Score with no pedal → absent/empty `pedal_segments`
   - Segments sorted by ascending `x_start`
3. [ ] `frontend/src/components/renderer/RenderingPipeline.test.ts` — failing tests for:
   - A `PedalSegment` renders a `<line>` plus start/end notch `<line>`s
   - A staff with no `pedal_segments` renders no pedal elements

## Build & Run

```bash
# Fixture + backend tests (from worktree root)
cd backend
cargo test pedal

# Frontend tests
cd ../frontend
npm test -- RenderingPipeline

# Full build
cd ../backend && cargo build --target wasm32-unknown-unknown
cd ../frontend && npm run build
```

## Manual Validation

1. Import `tests/fixtures/musicxml/pedal_sustain.musicxml` and open it in the score view.
2. Confirm a continuous pedal line appears below the piano staff from each press to its release.
3. Confirm a down-notch at the press and an up-notch at the release.
4. Confirm a held span that runs off the right edge resumes at the start of the next system with no notch at the break.
5. Confirm a retake shows an adjacent release/re-press notch pair.
6. Confirm pedal sits below any dynamics/hairpins in the same measure with no overlap.
7. Confirm a score with no pedal renders unchanged.

## Related Docs

- [spec.md](spec.md) — requirements and acceptance criteria
- [research.md](research.md) — rendering approach, MusicXML mapping, placement decisions
- [data-model.md](data-model.md) — full entity and type definitions
- [contracts/layout-output.md](contracts/layout-output.md) — WASM output contract + producer invariants
