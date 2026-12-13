# Data Model: Piano Pedal Notation in Score Display

**Feature**: 105-pedal-notation  
**Date**: 2026-12-13

This document describes the domain entities and layout types introduced by this feature. It mirrors the structure of the existing dynamics feature (072) deliberately, so the two below-staff annotation pipelines stay uniform.

---

## Domain Entities (NEW — `backend/src/domain/events/pedal.rs`)

### `PedalKind`

The kind of a single MusicXML pedal instruction.

| Variant | MusicXML `type` | Meaning |
|---------|-----------------|---------|
| `Start` | `start` | Pedal press |
| `Stop` | `stop` | Pedal release |
| `Change` | `change` | Retake (release + immediate press at the same tick) |
| `Continue` | `continue` | Line continues without a new press |

### `PedalType`

The physical pedal addressed by the instruction.

| Variant | MusicXML | In scope for drawing? |
|---------|----------|-----------------------|
| `Sustain` | absent, `sustain` | Yes (FR-001) |
| `Sostenuto` | `sostenuto` | No — recognised, not drawn as distinct notation (FR-011) |
| `Soft` | `soft`, `una corda` | No — recognised, not drawn (FR-011) |

`PedalType::Sustain` is the default when the attribute is absent.

### `PedalMarking` (raw imported event)

A single pedal instruction at a tick position on a staff — the faithful, un-resolved record used for future playback (FR-012).

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `PedalKind` | Start / Stop / Change / Continue |
| `pedal_type` | `PedalType` | Sustain (default), Sostenuto, Soft |
| `tick` | `Tick` (u32) | 960-PPQ position of the event |
| `staff` | `u8` | 1-based staff number within the instrument |
| `number` | `u8` | MusicXML pedal `number`, used to match start/stop pairs |

**Validation**: `tick ≥ 0`; `number ≥ 1`; `staff ≥ 1`.

### `PedalSpan` (resolved range)

A press→release range on a staff, resolved from `PedalMarking` events by the importer. The visual unit for the pedal line.

| Field | Type | Description |
|-------|------|-------------|
| `pedal_type` | `PedalType` | Pedal kind for the span (only `Sustain` is drawn) |
| `start_tick` | `Tick` (u32) | Tick where the pedal is pressed |
| `stop_tick` | `Option<u32>` | Tick where the pedal is released; `None` = unclosed (no matching release) |
| `staff` | `u8` | 1-based staff number |
| `number` | `u8` | Matching `number` (carried for diagnostics/playback) |

**Validation**: when `stop_tick = Some(t)`, `t > start_tick` (equal-or-smaller spans are dropped at resolution time).

**Derived**: `unclosed ⟺ stop_tick.is_none()`.

---

## Importer Intermediate Type (NEW — `backend/src/domain/importers/musicxml/types.rs`)

### `PedalData`

Raw `<direction-type><pedal>` data before domain mapping.

| Field | Type | Description |
|-------|------|-------------|
| `kind` | `String` | Raw `type` attribute (`start`/`stop`/`continue`/`change`) |
| `pedal_type` | `String` | Raw pedal kind: `""` (default) / `sustain` / `sostenuto` / `soft` |
| `number` | `u8` | `number` attribute (default 1) |
| `staff` | `usize` | Resolved from the enclosing `<direction><staff>` (1-based) |

Added as a new variant: `MeasureElement::Pedal(PedalData)`.

---

## Layout Types (NEW — `backend/src/layout/pedal.rs`, `backend/src/layout/types.rs`)

### `PedalSegment`

A positioned pedal-line segment ready for rendering. Emitted by the layout engine; consumed by the SVG renderer. A span crossing a system line break produces two segments; a retake produces two adjacent segments sharing a boundary.

| Field | Type | Description |
|-------|------|-------------|
| `x_start` | `f32` | Left endpoint x (logical units) |
| `x_end` | `f32` | Right endpoint x (logical units); `x_start < x_end` |
| `y` | `f32` | Pedal-line y (logical units), the same for all segments of a staff/system |
| `start_notch` | `bool` | True = draw a press mark (a stroke descending from the line) at `x_start` |
| `end_notch` | `bool` | True = draw a release mark (a stroke ascending from the line) at `x_end` |
| `continues_left` | `bool` | True = this segment is a continuation from the previous system (its left end is at the left margin) |
| `continues_right` | `bool` | True = the span continues onto the next system (its right end is at the system end, no release) |

**Producer invariants** (guaranteed by the layout engine):
- `x_start < x_end`
- `y` is at least `2 × units_per_space` below the lowest below-staff content on the staff (a low note's ledger lines, a below-staff fingering, dynamics, hairpins), or `2 × units_per_space` below the bottom staff line when nothing sits below
- `start_notch ⟹ !continues_left`; `end_notch ⟹ !continues_right`
- Segments for a staff are sorted by ascending `x_start`

**Validation** (test assertions): every segment lies within `[left_margin, system_end_x]`; `start_notch` and `end_notch` are both false only for a middle segment of a long span (never for a single-segment span).

---

## Extensions to Existing Types

### `Staff` struct extended (backend/src/layout/types.rs)

```rust
pub struct Staff {
    // ... all existing fields unchanged ...

    /// Positioned pedal-line segments below the staff (Feature 105)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pedal_segments: Vec<PedalSegment>,
}
```

`#[serde(default, skip_serializing_if = "Vec::is_empty")]` keeps every existing serialised snapshot and consumer valid (FR-009).

### `Staff` TypeScript interface extended (frontend/src/wasm/layout.ts)

```typescript
export interface Staff {
  // ... all existing fields unchanged ...

  /** Positioned pedal-line segments below the staff (Feature 105) */
  pedal_segments?: PedalSegment[];
}
```

### `Score` / `ScoreDto` extended (backend/src/domain/score.rs, backend/src/adapters/dtos.rs)

```rust
/// Raw pedal instructions extracted from MusicXML (Feature 105)
#[serde(default, skip_serializing_if = "Vec::is_empty")]
pub pedal_markings: Vec<PedalMarking>,

/// Resolved pedal press→release ranges (Feature 105)
#[serde(default, skip_serializing_if = "Vec::is_empty")]
pub pedal_spans: Vec<PedalSpan>,
```

`SCORE_SCHEMA_VERSION` bumps `12 → 13` with the comment `/// v13: pedal_markings + pedal_spans added (105-pedal-notation)`.

### TypeScript score contract (frontend/src/types/score.ts)

Add optional `pedal_markings?: PedalMarking[]` and `pedal_spans?: PedalSpan[]` interfaces mirroring the DTO, for completeness and to keep the score contract documented (the layout itself consumes the JSON in Rust).

---

## New TypeScript Interfaces (frontend/src/wasm/layout.ts)

```typescript
/**
 * A pre-computed pedal-line segment emitted by the Rust layout engine.
 * The frontend MUST NOT modify these coordinates (Principle VI).
 */
export interface PedalSegment {
  /** Left endpoint x coordinate (logical units) */
  x_start: number;
  /** Right endpoint x coordinate (logical units); always > x_start */
  x_end: number;
  /** Pedal-line y coordinate (logical units) */
  y: number;
  /** True = draw a press mark (a stroke descending from the line) at x_start */
  start_notch: boolean;
  /** True = draw a release mark (a stroke ascending from the line) at x_end */
  end_notch: boolean;
  /** True = continuation segment from the previous system (left end at margin) */
  continues_left: boolean;
  /** True = span continues onto the next system (right end at system end) */
  continues_right: boolean;
}
```

---

## State Transitions

Pedal markings have no mutable state. `PedalMarking` events are immutable inputs; `PedalSpan`s are resolved once at import; `PedalSegment`s are recomputed per system during layout. The only "state" is at resolution time, per `number`:

```
(none) ──Start──▶ open(PedalSpan)
open   ──Stop────▶ resolved(PedalSpan{stop_tick=Some(t)})
open   ──Change──▶ resolved + open(new span at same tick)
open   ──Continue▶ open (unchanged)          # FR-006
open   ──(EOF)───▶ unclosed(PedalSpan{stop_tick=None})
(none) ──Stop────▶ ignored                    # stray release, spec edge case
```

---

## Bravura Metadata

**No change.** Pedal notation is rendered as computed geometry (SVG strokes), not as font glyphs (see research.md §1). `backend/assets/bravura_metadata.json` is untouched.
