# Research: Piano Pedal Notation in Score Display

**Feature**: 105-pedal-notation  
**Date**: 2026-12-13  
**Status**: Complete — all unknowns resolved

## Research Tasks

### 1. Rendering approach: SMuFL glyphs vs. computed geometry

**Question**: Should pedal notation be drawn with SMuFL font glyphs (like dynamic symbols) or with geometry computed by the layout engine (like hairpins)?  
**Why critical**: It decides whether `bravura_metadata.json` must be extended and whether the rendering path is font-dependent.

**Decision**: **Geometry-based rendering.** The layout engine emits a `PedalSegment` with pre-computed `x_start`, `x_end`, `y`, and per-end notch flags; the TypeScript renderer draws the horizontal pedal line and the notch strokes as SVG `<line>` elements — exactly the pattern already used for hairpins (`HairpinLayout`).

**Rationale**:
- Deterministic and fully unit-testable in Rust with exact coordinate assertions (Principle VI, Principle V).
- Requires **no** `bravura_metadata.json` change and no font-glyph width tiling (a variable-length pedal line would otherwise need glyph repetition, which is fragile).
- Consistent with the established hairpin precedent, keeping the codebase uniform.

**Alternatives considered**:
- **SMuFL glyphs** (`keyboardPedal*` family in the SMuFL Keyboard range, roughly U+E650–U+E67F: `keyboardPedalPed`, `keyboardPedalUp`, notches, and line-segment glyphs). Rejected: variable-length line tiling adds complexity and font coupling, and bbox metadata would need to be added and kept accurate. A shorter "Ped." text label is unnecessary for the line style chosen in the spec (FR-013).

**Follow-up action**: none for `backend/assets/bravura_metadata.json` (unchanged).

---

### 2. MusicXML pedal representation and seed of the domain kinds

**Question**: How does MusicXML encode sustain pedal, and what kinds must the importer recognise?  
**Why critical**: The domain enum and the span-resolution algorithm depend on these values.

**Decision**: Parse a `<pedal>` element inside `<direction-type>` (within `<direction>`). Recognised attributes:

| Attribute | Values | Meaning |
|-----------|--------|---------|
| `type` | `start`, `stop`, `continue`, `change` | press, release, line continues (no re-press), retake (release + immediate press) |
| `line` | `yes`/`no` | whether a line is drawn (ignore — FR-013 normalises to line style) |
| `sign` | `yes`/`no` | whether `Ped.`/`*` signs are drawn (ignore — FR-013) |
| `number` | integer (default `1`) | matches `start`/`stop` pairs, mirrors wedge `number` |

The element also carries no `staff` attribute; the enclosing `<direction><staff>` value (already parsed by `parse_direction`) applies, exactly as for dynamics and wedges.

`<pedal>` is normally self-closing. The parser must handle it in the `Event::Empty` arm (matching the existing `<wedge>` handling), with a defensive start/end handling fallback.

**Rationale**: Mirrors the existing `DynamicsData` and `WedgeData` parsing exactly, keeping the importer uniform.

**Alternatives considered**: Treat `change` as a distinct drawable symbol. Rejected — the spec (FR-005 / US2.4) requires the retake to render as an adjacent release/re-press pair, which the span model produces naturally.

---

### 3. Domain model: instant events vs. resolved spans

**Question**: What entities does the score carry, and who builds the spans?  
**Why critical**: Determines the shape stored on `Score`/`ScoreDto` and the join between import and layout.

**Decision**: Two entities, mirroring the dynamics split of `DynamicMarking` (instant) + `GradualDynamic` (resolved range):

- **`PedalMarking`** — a single imported event: `kind` (Start/Stop/Change/Continue), `pedal_type` (Sustain/Sostenuto/Soft), `tick`, `staff`, `number`.
- **`PedalSpan`** — a resolved press→release range: `pedal_type`, `start_tick`, `stop_tick`, `staff`, `unclosed` (true when no matching release was found).

The importer's `collect_pedal_spans()` resolves `PedalMarking` events into `PedalSpan` ranges (the same place `collect_gradual_dynamics()` resolves wedges). `Score` (and `ScoreDto`) carry **both** arrays: `pedal_markings` (raw, for future playback / FR-012 fidelity) and `pedal_spans` (resolved, consumed by layout).

**Rationale**: Keeps the "faithful raw data" and the "resolved display range" separate, exactly as the codebase already does for dynamics, so playback can later consume the raw events without re-parsing.

**Alternatives considered**: A single `PedalMarking` list only and resolve spans in the layout engine. Rejected — span resolution is importer/domain work (matching `<start>`/`<stop>` by `number`), not spatial work, and doing it once in the domain keeps the layout engine purely geometric.

---

### 4. Span-resolution rules (including unmatched and retake cases)

**Question**: How are start/stop/continue/change events matched, and what happens when a press has no release (or a release has no press)?  
**Why critical**: Directly implements the spec edge cases and FR-005/FR-006.

**Decision**: Walk events per staff ordered by tick, keyed by `number`:

1. `Start` → open a span at the current tick (only if none open for that `number`).
2. `Stop` → close the open span for that `number` (emit only if `stop_tick > start_tick`).
3. `Change` → close the open span for that `number` **and** open a new span at the same tick (produces two adjacent spans → adjacent up/down notches → FR-005 "pedal change").
4. `Continue` → no-op (keeps the current span open; FR-006).
5. At end of score: any still-open span is emitted with `unclosed = true`.
6. A `Stop` with no open span (stray release) is ignored (spec edge case).

**Rationale**: Deterministic, number-keyed matching mirrors `collect_gradual_dynamics()`; produces exactly the renderings the spec requires.

**Alternatives considered**: Clamp/pair by order rather than `number`. Rejected — MusicXML `number` exists precisely to disambiguate multiple concurrent pedals.

---

### 5. Placement depth and clearance (FR-007 / SC-005)

**Question**: Where is the pedal line placed relative to the staff, dynamics, and hairpins?  
**Why critical**: Prevents overlap and gives the acceptance test a concrete invariant.

**Decision**: The dynamics/hairpin baseline is `staff_vertical_offset + 7.5 × units_per_space` (existing `render_dynamics`). The pedal line is placed at:

```
pedal_line_y = dynamics_baseline_y + 3.0 × units_per_space
             = staff_vertical_offset + 10.5 × units_per_space
```

The extra `3 × units_per_space` comprises `1 × units_per_space` to clear the hairpin's half-opening (its lowest arm sits `opening / 2 = 1 × units_per_space` below the baseline) plus the required **2 × units_per_space** of white space — satisfying FR-007 / SC-005 exactly.

**Rationale**: A single, deterministic, testable constant; guarantees the required 2-staff-space gap below the lowest hairpin/dynamic element without per-instance measurement.

**Alternatives considered**: Dynamically measuring each system's lowest annotation. Rejected as unnecessary complexity; the fixed offset already guarantees the minimum for every combination (dynamic glyphs descend less than a hairpin's half-opening).

---

### 6. Per-system splitting and horizontal positions

**Question**: How is a `PedalSpan` turned into one or more `PedalSegment`s, and how are x endpoints found?  
**Why critical**: Implements FR-004 (system break) and FR-003 (continuous line).

**Decision**: For each span, for the current system's tick range `[tick_start, tick_end)`:

- Skip if the span is entirely outside the system.
- `x_start` = left margin if the span starts before this system, else floor-scan of `note_positions` at `start_tick`.
- `x_end` = system end x if the span continues past this system, else floor-scan at `stop_tick` plus `1 × units_per_space` (the notehead-width offset used by hairpins).
- `continues_left` = span start is before this system; `continues_right` = span stop is at/after this system end (or `unclosed`).
- `start_notch` = true unless `continues_left` (i.e. draw a down-notch only where the press actually occurs).
- `end_notch` = true only where a real release occurs (a `Stop`/`Change`), i.e. not `continues_right` and not `unclosed`.
- Order segments per staff by ascending `x_start`.
- For an `unclosed` span, only the system in which the press occurs is drawn (spec edge case), ending at that system's end x with no end notch.

The x lookup reuses the existing `find_x_for_tick` floor-scan helper from `layout/dynamics.rs` (hoisted to a shared helper or re-implemented in `layout/pedal.rs`).

**Rationale**: Directly mirrors `render_hairpins()` (same helpers, same margin/system-end logic), so the two below-staff span types behave identically at breaks.

**Alternatives considered**: Carry a single pedal line across systems as one object with renderer-side clipping. Rejected — violates Principle VI (renderer must not clip/derive geometry) and diverges from the hairpin contract.

---

### 7. Which part's pedal data is used, and backward compatibility

**Question**: Which part supplies pedal data, and how is the DTO kept backward compatible?  
**Why critical**: Determines import scope and schema handling.

**Decision**: Collect pedal from the **first part only**, exactly as dynamics/wedges are collected (`doc.parts.first()`). This is the piano (or piano-first) part in the existing corpus and keeps behaviour uniform with the current dynamics pipeline. Add `pedal_markings: Vec<PedalMarking>` and `pedal_spans: Vec<PedalSpan>` to `Score` and `ScoreDto`, both `#[serde(default, skip_serializing_if = "Vec::is_empty")]`, and bump `SCORE_SCHEMA_VERSION` from `12` to `13` with a `/// v13: pedal_markings + pedal_spans added (105-pedal-notation)` comment.

**Rationale**: Consistency with the established dynamics pipeline; optional fields keep all existing serialised scores and snapshots valid.

**Alternatives considered**: Collect pedal from all parts and index by instrument. Rejected as a larger, out-of-scope change that would also require reconciling the existing dynamics "first part only" behaviour; recorded as an inherited limitation.

---

### 8. Test fixture and strategy

**Question**: What score data is available to test pedal import and layout?  
**Why critical**: No existing fixture contains a `<pedal>` element (verified: only an `<appearance><line-width type="pedal">` entry exists in `CanonD.musicxml`, which is a line-width default, not a pedal direction).

**Decision**: Add a new fixture `tests/fixtures/musicxml/pedal_sustain.musicxml` (a short piano or single-staff score containing: a plain press/release, a multi-measure held span, a retake `change`, an `unclosed` press, and a `continue`). Tests:

- `backend/tests/pedal_parsing_test.rs` — MusicXML → `PedalMarking` events and resolved `PedalSpan`s (including retake → two spans, unclosed, stray release ignored).
- `backend/tests/pedal_layout_test.rs` — score JSON → `PedalSegment` geometry (positions, notch flags, system-break split, y invariant, sort order, no-pedal → empty).
- `frontend/src/components/renderer/RenderingPipeline.test.ts` — `PedalSegment` renders a `<line>` plus notches; a no-pedal staff renders none.

**Rationale**: Directly mirrors `dynamics_parsing_test.rs` / `dynamics_layout_test.rs`.

**Alternatives considered**: Reuse an existing public-domain score if one contained pedal. None does.

---

## Summary of Key Decisions

| # | Decision |
|---|----------|
| 1 | Geometry-based pedal rendering (SVG lines + notches); no Bravura metadata change |
| 2 | Parse `<pedal>` attributes `type`/`line`/`sign`/`number`; ignore `line`/`sign` per FR-013 |
| 3 | Domain: raw `PedalMarking` events + resolved `PedalSpan` ranges, both carried on `Score`/`ScoreDto` |
| 4 | Number-keyed span resolution; `change` = close + open at same tick; stray `stop` ignored; open spans emitted `unclosed` |
| 5 | `pedal_line_y = dynamics_baseline_y + 3 × units_per_space` (2 staff spaces below the lowest element) |
| 6 | Per-system splitting via the hairpin algorithm; reuse floor-scan x lookup; notch flags per end |
| 7 | First part only; optional DTO fields; schema v12 → v13 |
| 8 | New `pedal_sustain.musicxml` fixture + parsing/layout/renderer tests written first |
