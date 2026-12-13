# Tasks: Piano Pedal Notation in Score Display

**Input**: Design documents from `/specs/105-pedal-notation/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/layout-output.md ✅, quickstart.md ✅

> ⚠️ **Constitution Principle V (Test-First)**: Tests MUST be written before implementation.
> Backend tests use `cargo test`; frontend tests use Vitest.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- File paths are relative to the worktree root

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Define the new domain entities, importer types, layout types and TypeScript contracts — shared prerequisites for all user stories.

- [X] T001 [P] Create `backend/src/domain/events/pedal.rs` with `PedalKind` (Start/Stop/Change/Continue), `PedalType` (Sustain/Sostenuto/Soft, default `Sustain`), `PedalMarking` and `PedalSpan` per `data-model.md` → `PedalMarking` (`kind`, `pedal_type`, `tick: Tick`, `staff: u8`, `number: u8`) and `PedalSpan` (`pedal_type`, `start_tick: Tick`, `stop_tick: Option<u32>`, `staff: u8`, `number: u8`); derive `Debug, Clone, PartialEq, Eq, Serialize, Deserialize`
- [X] T002 [P] Register the new module: add `pub mod pedal;` to `backend/src/domain/events/mod.rs`
- [X] T003 [P] Add `PedalData` struct (`kind: String`, `pedal_type: String`, `number: u8`, `staff: usize`) and a `MeasureElement::Pedal(PedalData)` variant to `backend/src/domain/importers/musicxml/types.rs` per `data-model.md` → `PedalData`
- [X] T004 [P] Add `PedalSegment` struct (`x_start: f32`, `x_end: f32`, `y: f32`, `start_notch: bool`, `end_notch: bool`, `continues_left: bool`, `continues_right: bool`) to `backend/src/layout/types.rs` and add `pedal_segments: Vec<PedalSegment>` to `Staff` with `#[serde(default, skip_serializing_if = "Vec::is_empty")]` per `data-model.md` → `PedalSegment.*` and `Staff.pedal_segments`
- [X] T005 [P] Add `PedalSegment` TypeScript interface and optional `pedal_segments?: PedalSegment[]` to the `Staff` interface in `frontend/src/wasm/layout.ts`; add optional `pedal_markings?: PedalMarking[]` and `pedal_spans?: PedalSpan[]` to `frontend/src/types/score.ts` per `data-model.md` → TypeScript sections

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Carry pedal data through the DTO pipeline and wire the (empty) layout module into the per-staff loop. MUST complete before any user story.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 [P] Add `pedal_markings: Vec<PedalMarking>` and `pedal_spans: Vec<PedalSpan>` fields to `Score` in `backend/src/domain/score.rs` and to `ScoreDto` in `backend/src/adapters/dtos.rs`, both `#[serde(default, skip_serializing_if = "Vec::is_empty")]`, and populate them in `ScoreDto::from(&Score)`; bump `SCORE_SCHEMA_VERSION` to 13 with the comment `/// v13: pedal_markings + pedal_spans added (105-pedal-notation)` per `data-model.md` → `Score`/`ScoreDto` extension
- [X] T007 [P] Parse `<pedal type line sign number>` in `backend/src/domain/importers/musicxml/parser/structure.rs` inside `parse_direction()`: add a `b"pedal"` arm handling the attributes (`type`, `number`; ignore `line`/`sign` per FR-013) and push `MeasureElement::Pedal(PedalData { ... staff })` with the resolved enclosing `<staff>` value, mirroring the existing `<wedge>` handling per `data-model.md` → `PedalData.staff`
- [X] T008 Add `collect_pedal_markings()` and `collect_pedal_spans()` to `backend/src/domain/importers/musicxml/converter/structure.rs` (basic `Start`→open / `Stop`→close pairing by `number`, ordered by tick) and wire them into the score build in `backend/src/domain/importers/musicxml/converter/mod.rs` (collect from the first part, as dynamics/wedges are) so `Score.pedal_markings` and `Score.pedal_spans` are populated (depends on T001, T003, T007) per `data-model.md` → `PedalSpan.start_tick`, `PedalSpan.stop_tick`, `PedalSpan.staff`, `PedalSpan.number`
- [X] T009 [P] Create `backend/src/layout/pedal.rs` with a `render_pedal()` stub returning an empty `Vec<PedalSegment>` and add `pub(crate) mod pedal;` to `backend/src/layout/mod.rs`
- [X] T010 Call `pedal::render_pedal()` in the per-staff loop in `backend/src/layout/mod.rs` after `render_dynamics()`, passing the score JSON, 1-based staff number, the system tick range, `staff_vertical_offset`, `units_per_space`, `note_positions`, `system_end_x` and `left_margin`; attach the result to `Staff.pedal_segments` (depends on T004, T009)
- [X] T011 [P] Create the test fixture `tests/fixtures/musicxml/pedal_sustain.musicxml` with: a plain press/release, a multi-measure held span, a `change` (retake), a `continue`, and an unclosed press, on a single piano staff (used by the parsing, layout and renderer tests)

**Checkpoint**: `cargo test` passes — all existing tests green, no pedal output yet (empty vecs, skipped in JSON).

---

## Phase 3: User Story 1 — Sustain Pedal Markings Visible in the Score (Priority: P1) 🎯 MVP

**Goal**: A press/release pair renders as a pedal line below the staff with a down-notch at the press and an up-notch at the release.

**Independent Test**: Import a MusicXML score with a pedal press and release and confirm one `PedalSegment` appears in the correct `Staff` at `y = dynamics baseline + 3 × units_per_space` with `start_notch = true` and `end_notch = true`, and that the renderer draws the line plus notches.

### Tests for User Story 1

> **Write these tests FIRST and verify they FAIL before implementing.**

- [X] T012 [P] [US1] Write failing Rust test in `backend/tests/pedal_parsing_test.rs`: a score with `<pedal type="start"/>` + `<pedal type="stop"/>` produces exactly one `PedalSpan` with `stop_tick = Some(..)` and `start_tick < stop_tick` per `data-model.md` → `PedalSpan.stop_tick`
- [X] T013 [P] [US1] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: a press/release span yields one `PedalSegment` with `start_notch = true`, `end_notch = true` and `y == staff_vertical_offset + 10.5 × units_per_space` per `data-model.md` → `PedalSegment.y`, `PedalSegment.start_notch`, `PedalSegment.end_notch`
- [X] T014 [P] [US1] Write failing Rust regression test in `backend/tests/pedal_layout_test.rs`: a score with no pedal produces an absent/empty `pedal_segments` and a byte-identical `GlobalLayout` vs. baseline (Principle VII), per `data-model.md` → `Staff.pedal_segments`
- [X] T015 [P] [US1] Write failing Vitest test in `frontend/src/components/renderer/RenderingPipeline.test.ts`: a `PedalSegment` renders one `<line>` (the pedal line) plus start and end notch `<line>`s with `stroke-width = 1.5`, and a staff with no `pedal_segments` renders no pedal elements

### Implementation for User Story 1

- [X] T016 [US1] Implement the single-system case in `render_pedal()` in `backend/src/layout/pedal.rs`: for each `PedalSpan` for the current staff overlapping the system tick range, resolve `x_start` from `note_positions` (floor-scan, reusing `layout/dynamics.rs` `find_x_for_tick`) at `start_tick` and `x_end` = floor-scan at `stop_tick` + `units_per_space`, set `y = staff_vertical_offset + 10.5 × units_per_space`, set `start_notch = true` / `end_notch = true`, keep `continues_left`/`continues_right` false, and sort by ascending `x_start` per `data-model.md` → `PedalSegment.x_start`, `PedalSegment.x_end`
- [X] T017 [US1] Add a `renderPedal()` private method to `frontend/src/components/renderer/RenderingPipeline.ts`: for each `staff.pedal_segments ?? []` draw the pedal `<line>` from `(x_start, y)` to `(x_end, y)` and, when `start_notch`/`end_notch` are true, the notch `<line>`s (press rises `1.5 × unitsPerSpace` above the line; release descends the same) per `contracts/layout-output.md` → Consumer rendering contract
- [X] T018 [US1] Call `renderPedal(staff, staffElement, config)` from `renderStaff()` in `frontend/src/components/renderer/RenderingPipeline.ts` after `renderDynamics()`

**Checkpoint**: T012–T015 pass. A press/release pair shows a pedal line with down/up notches below the staff. Scores without pedal render unchanged.

---

## Phase 4: User Story 2 — Continuous Pedal Line Across Barlines and System Breaks (Priority: P2)

**Goal**: A held pedal draws a continuous line across barlines and system line breaks (splitting at the break), a retake shows adjacent release/re-press notches, and an unclosed press draws to the end of its system with no invented release.

**Independent Test**: Import a score whose pedal span crosses a system line break and confirm two `PedalSegment`s with correct `continues_right`/`continues_left` flags and suppressed notches at the break; confirm a `change` produces two adjacent segments.

### Tests for User Story 2

> **Write these tests FIRST and verify they FAIL before implementing.**

- [X] T019 [P] [US2] Write failing Rust test in `backend/tests/pedal_parsing_test.rs`: a `change` produces exactly two adjacent spans sharing the same tick; a `continue` keeps the span open (no new span); an unclosed press yields `stop_tick = None`; a stray `stop` with no open span is ignored, per `data-model.md` → `PedalSpan.stop_tick` and State Transitions
- [X] T020 [P] [US2] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: a span crossing a system line break produces exactly two `PedalSegment`s — the first with `continues_right = true` and `end_notch = false`, the second with `continues_left = true` and `start_notch = false`, both at the same `y` per `data-model.md` → `PedalSegment.continues_left`, `PedalSegment.continues_right`
- [X] T021 [P] [US2] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: a retake produces two adjacent `PedalSegment`s with `end_notch = true` on the first and `start_notch = true` on the second at the same x per `contracts/layout-output.md` → Retake rendering
- [X] T022 [P] [US2] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: an unclosed press produces one `PedalSegment` ending at the system end with `end_notch = false`
- [X] T023 [P] [US2] Write failing Vitest test in `frontend/src/components/renderer/RenderingPipeline.test.ts`: a continuation segment (`start_notch = false`, `continues_left = true`) draws no start notch, and a retake pair draws a descending stroke immediately followed by a rising stroke

### Implementation for User Story 2

- [X] T024 [US2] Extend span resolution in `backend/src/domain/importers/musicxml/converter/structure.rs` to add the `change` (close + open at the same tick), `continue` (no-op), unclosed-press (`stop_tick = None`) and stray-release (ignore) rules per `data-model.md` → State Transitions
- [X] T025 [US2] Extend `render_pedal()` in `backend/src/layout/pedal.rs` with per-system splitting: set `continues_left` when the span starts before the system, `continues_right` when it ends at/after the system end, clamp `x_end` to `system_end_x` for continued segments, suppress the notches accordingly, draw an unclosed span only in the system containing the press (ending at the system end), and skip spans entirely outside the system
- [X] T026 [US2] Extend `renderPedal()` in `frontend/src/components/renderer/RenderingPipeline.ts` to honour `start_notch`/`end_notch` and the continuation flags so no notch is drawn at a system break

**Checkpoint**: T019–T023 pass. Held pedals span systems correctly, and retakes render as the notch pair.

---

## Phase 5: User Story 3 — Pedal Markings Coexist with Other Below-Staff Annotations (Priority: P3)

**Goal**: Pedal sits a guaranteed 2 staff spaces below the lowest dynamics/hairpin element, each staff's pedal data is independent, and unsupported pedal types do not draw.

**Independent Test**: Render a score with a dynamic marking and a pedal press at the same beat and confirm the pedal line is `≥ dynamics/hairpin baseline + 3 × units_per_space` (no overlap); render a grand staff with pedal on one staff and confirm no pedal segment appears on the other.

### Tests for User Story 3

> **Write these tests FIRST and verify they FAIL before implementing.**

- [X] T027 [P] [US3] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: a measure containing both a dynamic/hairpin and a pedal press yields a `PedalSegment` whose `y == dynamics_baseline + 3 × units_per_space` (2 staff spaces below the lowest hairpin arm), asserting the clearance per `data-model.md` → `PedalSegment.y`
- [X] T028 [P] [US3] Write failing Rust test in `backend/tests/pedal_layout_test.rs`: a grand-staff score with pedal data on the lower staff yields `pedal_segments` on that `Staff` only and none on the upper staff (per-staff independence)
- [X] T029 [P] [US3] Write failing Rust test in `backend/tests/pedal_parsing_test.rs`: `sostenuto` and `soft` pedal instructions are imported (marked with their `PedalType`) but produce no `PedalSegment` per `data-model.md` → `PedalType`

### Implementation for User Story 3

- [X] T030 [US3] In `backend/src/layout/pedal.rs`, centralize the placement constant (`PEDAL_Y_OFFSET = 3.0 × units_per_space` above the dynamics baseline), filter to `PedalType::Sustain` spans only (skip Sostenuto/Soft), and keep per-staff filtering by the 1-based `staff` field so no pedal element crosses into another staff per `data-model.md` → `PedalSegment.y` and `PedalType`

**Checkpoint**: T027–T029 pass. Pedal never overlaps dynamics/hairpins, never crosses staves, and unsupported types are silently not drawn.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Backward-compatibility regression, documentation and end-to-end validation.

- [X] T031 [P] Write Rust regression test in `backend/tests/pedal_layout_test.rs`: a v12-shaped score JSON without `pedal_markings`/`pedal_spans` deserialises and renders unchanged (Principle VII, FR-009)
- [X] T032 [P] Add module-level doc comments to `backend/src/layout/pedal.rs` and `backend/src/domain/events/pedal.rs` describing the span model and the note that pedal is collected from the first part only
- [X] T033 [P] Record the inherited "first part only" limitation in `DEBT.md` so it is tracked (not fixed here)
- [X] T034 [P] Run the quickstart.md validation: `cd backend && cargo test pedal`, then `cd frontend && npm test -- RenderingPipeline`, followed by the manual checks in `quickstart.md` § Manual Validation

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1** (Setup): No prior dependencies — start immediately
- **Phase 2** (Foundational): Depends on Phase 1 (T008 depends on T001, T003, T007; T010 depends on T004, T009) — BLOCKS all user stories
- **Phase 3** (US1 — P1 MVP): Depends on Phase 2 (T016 depends on T010)
- **Phase 4** (US2 — P2): Depends on Phase 2; extends US1 code (`render_pedal`, converter spans) so it follows US1 in practice
- **Phase 5** (US3 — P3): Depends on Phase 3 (needs placed pedal segments to test coexistence)
- **Phase 6** (Polish): Depends on the desired user stories being complete

### Within Each User Story

- **Test tasks** are written and confirmed **failing** before the implementation tasks of that story
- Models/types before services; converter resolution before layout; layout before renderer

### Parallel Opportunities

**Phase 1**: T001–T005 touch different files — run all in parallel.
**Phase 2**: T006, T007, T009, T011 are independent files — run in parallel. T008 depends on T001/T003/T007; T010 depends on T004/T009.
**Phase 3**: T012–T015 (tests) run in parallel; then T016 → T017 → T018.
**Phase 4**: T019–T023 (tests) run in parallel; then T024, T025, T026.
**Phase 5**: T027–T029 (tests) run in parallel; then T030.
**Phase 6**: T031–T034 are independent — run in parallel.

---

## Parallel Example: User Story 1

```bash
# Launch all US1 tests together (they must fail first):
Task: "Write failing Rust test in backend/tests/pedal_parsing_test.rs (press/release -> one PedalSpan)"
Task: "Write failing Rust test in backend/tests/pedal_layout_test.rs (segment geometry + no-pedal regression)"
Task: "Write failing Vitest test in frontend/src/components/renderer/RenderingPipeline.test.ts (line + notches)"

# Then implement in order:
Task: "Implement single-system render_pedal() in backend/src/layout/pedal.rs"
Task: "Add renderPedal() in frontend/src/components/renderer/RenderingPipeline.ts"
Task: "Call renderPedal() from renderStaff()"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: press/release pedal notation renders independently
5. Deploy/demo if ready

**MVP**: Phase 1 + Phase 2 + Phase 3 = **18 tasks**. A piano score with pedal press/release marks visible below the staff.

**Full feature**: MVP + Phase 4 (system spans/retake) + Phase 5 (coexistence) + Phase 6 (regression/docs) = **34 tasks total**.

### Incremental Delivery

1. Setup + Foundational → foundation ready (pedal data flows, no visuals)
2. US1 → press/release marks visible → ship (MVP)
3. US2 → held/retake/system-break lines → ship
4. US3 → guaranteed non-overlap + per-staff isolation → ship
5. Polish → regression + docs

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps a task to its user story for traceability
- Verify tests fail before implementing (Principle V); commit after each task or logical group
- All new fields are optional (`#[serde(default, skip_serializing_if = "Vec::is_empty")]`) so existing scores, fixtures and snapshots stay valid
- Avoid: vague tasks, same-file conflicts across parallel tasks, cross-story dependencies that break independence
