# Layout Output Contract: Pedal Notation

**Feature**: 105-pedal-notation  
**Date**: 2026-12-13  
**Contract Type**: WASM output contract (Rust layout engine → TypeScript renderer)

This document defines the contract between the Rust layout engine (producer) and the TypeScript SVG renderer (consumer) for piano pedal notation. The renderer MUST treat this contract as read-only — it MUST NOT derive, modify, or recalculate any spatial value from these structures (Principle VI).

---

## Context

The WASM layout output contract is defined by:
- **Rust producer**: `backend/src/layout/types.rs` (`Staff`, `PedalSegment`), `backend/src/layout/pedal.rs` (`render_pedal`)
- **TypeScript consumer**: `frontend/src/wasm/layout.ts` (mirror interfaces), `frontend/src/components/renderer/RenderingPipeline.ts` (`renderPedal`)
- **Serialisation**: JSON via `serde_json` / `JSON.parse`
- **Entry point**: `compute_layout(score_json) -> GlobalLayout` (WASM export)

---

## GlobalLayout (extended)

The existing `GlobalLayout → System → StaffGroup → Staff` hierarchy is extended. Only the field added by this feature is documented here; all pre-existing fields are unchanged and stable.

```
GlobalLayout
└── systems: System[]
    └── staff_groups: StaffGroup[]
        └── staves: Staff[]
            └── pedal_segments?: PedalSegment[]   ← NEW
```

The field is **optional** (`skip_serializing_if = "Vec::is_empty"`) and defaults to `[]` when absent. Consumers MUST handle both the absent field and an empty array gracefully.

---

## PedalSegment Contract

A single positioned pedal-line segment. One `PedalSpan` produces one segment per system it occupies (a span crossing a system line break produces two segments); a retake produces two adjacent segments.

```
PedalSegment {
  x_start:         number   // Left endpoint x in logical units. Invariant: x_start < x_end.
  x_end:           number   // Right endpoint x in logical units. Invariant: x_end <= system_end_x.
  y:               number   // Pedal-line y in logical units. Same for every segment of a staff/system.
                            // Below the lowest below-staff content, or below the bottom staff line.
  start_notch:     boolean  // True → a real press occurs at x_start; draw a press mark (stroke descending).
  end_notch:       boolean  // True → a real release occurs at x_end; draw a release mark (stroke ascending).
  continues_left:  boolean  // True → continuation segment; x_start is at the left margin.
  continues_right: boolean  // True → span continues onto the next system (right end at system end);
                            // it has no release mark.
}
```

### Consumer rendering contract

For each `PedalSegment`, the renderer draws:

1. **The pedal line** — an SVG `<line>` from `(x_start, y)` to `(x_end, y)`, `stroke = config.staffLineColor`, `stroke-width = 1.5`, `fill = none`.
2. **A press mark** (only when `start_notch === true`) — an SVG `<line>` from `(x_start, y)` to `(x_start, y + notch_height)`, a stroke **descending** from the line (pedal down). `notch_height = 1.5 × unitsPerSpace`.
3. **A release mark** (only when `end_notch === true`) — an SVG `<line>` from `(x_end, y)` to `(x_end, y - notch_height)`, a stroke **ascending** from the line (pedal up).

There is no "Ped."/"*" sign in this style.

`continues_left` / `continues_right` are informational for the renderer: because the producer already suppresses the notches at a break (`start_notch = false` when `continues_left`, `end_notch = false` when `continues_right`), the renderer simply draws the line and the notches it is told about. No special-casing is needed; the flags exist so the renderer/tests can assert intent and so a future style may vary the continuation stroke.

**Retake rendering**: a `change` produces two adjacent segments — `segmentA.end_notch = true` (release, descending stroke) immediately followed by `segmentB.start_notch = true` (press, rising stroke) at the same x → the characteristic pedal-change notch pair (FR-005).

### Producer invariants (layout engine guarantees)

- `x_start < x_end`
- `x_start >= left_margin` and `x_end <= system_end_x`
- `y` is at least `2 × units_per_space` below the lowest below-staff content on the staff (a low note's ledger lines, a below-staff fingering, dynamics, hairpins), or `2 × units_per_space` below the bottom staff line when nothing sits below
- `start_notch ⟹ !continues_left` and `end_notch ⟹ !continues_right`
- `x_end` is exactly the releasing note's x, so the release mark never falls after the following press
- A single-segment span that is neither a continuation has `start_notch = true` and `end_notch = true`
- Segments within a `Staff` are sorted by ascending `x_start`
- `pedal_segments` contains exactly one entry per (span, system) intersection whose tick range overlaps the system, for this staff
- Scores with no pedal data produce an absent/empty `pedal_segments` and no change to any other geometry

---

## Versioning

This contract is versioned by the `ScoreDto` DTO version. Pedal input fields first appear in DTO **v13** (`pedal_markings` + `pedal_spans` in `ScoreDto`; the file previously ended at v12). The layout output is forward-only; existing `GlobalLayout` consumers that do not reference `pedal_segments` are unaffected. Both DTO arrays and the layout field are optional, so v12 scores remain fully loadable.

---

## Test Coverage Requirements (Principle V)

Contract tests MUST verify:

1. A score with a press/release produces a `PedalSegment` in the correct `Staff`, at least 2 staff spaces below the lowest below-staff content, with `start_notch = true` (press) and `end_notch = true` (release).
2. A pedal span crossing a system line break produces exactly two segments: the first with `continues_right = true`, `end_notch = false`; the second with `continues_left = true`, `start_notch = false`.
3. A retake produces two adjacent segments with `end_notch = true` on the first and `start_notch = true` on the second, with the release mark at or before the re-press.
4. An unclosed press produces one segment ending at the system end with `end_notch = false` and `start_notch = true`.
5. A stray release (no preceding press) produces no segment.
6. A score with no pedal produces absent/empty `pedal_segments` and byte-identical layout otherwise.
7. All segments in a staff are sorted by ascending `x_start`.
8. The renderer draws a `<line>` plus press/release marks for a `PedalSegment`, and nothing for a staff without `pedal_segments`.
