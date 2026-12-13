# Feature Specification: Piano Pedal Notation in Score Display

**Feature Branch**: `pedal-notation`  
**Worktree**: `/Users/alvaro.delcastillo/.local/share/opencode/worktree/4ac31acf5bda8875ad5326810cb8ee3ca0339340/pedal-notation`  
**Created**: 2026-12-13  
**Status**: Draft — Clarified  
**Input**: User description: "add pedal notation to the score"

## Clarifications

### Session 2026-12-13

- Q: Which pedal engraving style should the score use, and should it follow the score file's own pedal style attributes? → A: Modern pedal line style only — always draw a horizontal pedal line with press/release notches, ignoring the score file's sign/line attributes.
- Q: Should the pedal affect playback (hold the sound while the pedal is down), or is this feature display-only? → A: Display-only — pedal changes notation only; no change to what is heard during playback.
- Q: How far below the lowest dynamic symbol or hairpin should the pedal line sit? → A: 2 staff spaces below the lowest dynamic symbol or hairpin on the same staff.
- Q: Comparing the same score in MuseScore, should the score draw the "Ped." sign? → A: Yes — draw a "Ped." label at each pedal press (matching MuseScore), regardless of the source file's sign attribute.
- Q: Sometimes the pedal line sat far below the staff (e.g. when there are no dynamics). Should it sit closer? → A: Yes — place the pedal line just below the staff (1.5 staff spaces below the bottom staff line) when the staff has no dynamics/hairpins, and only drop it below them (with the 2-staff-space clearance) when they are present.
- Q: (from a MuseScore comparison) The `Ped.` line collided with low notes/fingerings and the release mark appeared *after* the next press. How should this be fixed? → A: Fix the collision by placing the line at least 2 staff spaces below the lowest below-staff content (low notes' ledger lines, below-staff fingerings, dynamics, hairpins), or 2 spaces below the bottom staff line when nothing sits below; and fix the order so the release mark is never drawn after the following press.
- Q: Should the "Ped." sign be kept? → A: No — always use the modern line style: a horizontal line with a press mark at the start and a release mark at the end, with no "Ped."/"*" sign.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sustain Pedal Markings Visible in the Score (Priority: P1)

A musician opens a piano score that contains sustain pedal instructions. As they read the score, they can clearly see, below the relevant staff, both the point where the pedal is pressed (pedal down) and the point where it is released (pedal up), placed at the notes where those changes occur — exactly as they would expect in a printed piano edition.

**Why this priority**: Pedal notation is intrinsic to piano music and communicates how the music is meant to sound; a piano score shown without it is incomplete and misrepresents the intended performance. Press/release marks alone constitute a meaningful MVP that delivers immediate value.

**Independent Test**: Can be fully tested by rendering any MusicXML score containing sustain pedal directions (a pedal start and a pedal stop) and confirming that a pedal-down indicator and a pedal-up indicator appear below the piano staff at the correct positions.

**Acceptance Scenarios**:

1. **Given** a score with a pedal press at beat 1 of measure 1 and a pedal release at beat 1 of measure 3, **When** the score is rendered, **Then** a pedal-down indicator appears below the piano staff aligned with the press position and a pedal-up indicator below the staff aligned with the release position.
2. **Given** a score that contains no pedal instructions at all, **When** the score is rendered, **Then** it displays normally with no errors, no unexpected symbols, and no change in layout.
3. **Given** a score with a sequence of separate pedal presses and releases (measure 5 press, measure 6 release, measure 7 press, measure 8 release), **When** the score is rendered, **Then** every press and release is shown at its own position and none is silently dropped or merged.

---

### User Story 2 - Continuous Pedal Line Across Barlines and System Breaks (Priority: P2)

A musician reads a passage where the pedal is held down over several beats. They see a continuous horizontal pedal line running beneath the staff from the press point to the release point, carrying on through barlines and, when the passage runs off the right edge of a system, resuming at the start of the next system. Where the pedal is momentarily re-pressed (a retake), they see the characteristic paired release/re-press notches on the line.

**Why this priority**: Pedal is commonly held across many beats, and the continuous line is what distinguishes "held down" from "pressed again". It completes the pedal reading experience once the basic marks from P1 exist.

**Independent Test**: Can be fully tested by rendering a MusicXML score with a pedal span that crosses at least one barline and one system line break, and confirming the span is drawn as a continuous line with correctly placed start/end indicators and a clean split at the system break.

**Acceptance Scenarios**:

1. **Given** a pedal held from beat 1 of measure 1 to beat 3 of measure 4, **When** the score is rendered, **Then** a single continuous horizontal pedal line runs beneath the staff from the press point to the release point.
2. **Given** a pedal span that crosses a barline, **When** the score is rendered, **Then** the pedal line continues across the barline without interruption.
3. **Given** a pedal span that crosses a system line break, **When** the score is rendered, **Then** the first segment runs to the end of the first system and a second segment resumes from the left margin of the next system, both segments lying at the same depth below the staff, with no spurious press or release indicator introduced at the break.
4. **Given** a pedal retake (a release immediately followed by a press at the same position), **When** the score is rendered, **Then** the pedal line shows a release mark immediately followed by a new press mark at that position.
5. **Given** a pedal span covering only two adjacent notes, **When** the score is rendered, **Then** a compact but clearly recognisable pedal line with its start and end indicators is shown.

---

### User Story 3 - Pedal Markings Coexist with Other Below-Staff Annotations (Priority: P3)

A musician opens a score that contains dynamics (such as *mf* and *ff*), crescendo hairpins, and pedal markings together. They see every marking clearly: pedal instructions sit below the dynamics, and no marking overlaps or obscures another.

**Why this priority**: Dynamics and pedal frequently co-occur below the piano staff, so without a defined placement order the score becomes illegible. This is achievable because all below-staff annotations are already placed relative to the staff, and this story validates that they stack correctly.

**Independent Test**: Can be fully tested by rendering a score that has a dynamic marking and a pedal press at the same beat, and a hairpin overlapping a held pedal, then confirming all elements are visible without overlap.

**Acceptance Scenarios**:

1. **Given** measure 3 of a score containing both an *mf* marking and a pedal press at beat 1, **When** the score is rendered, **Then** both are visible, the pedal indicator is placed below the dynamic symbol, and neither obscures the other.
2. **Given** a crescendo hairpin in measures 4–8 with the pedal held across those measures, **When** the score is rendered, **Then** the hairpin and the pedal line are both visible at their own depths below the staff with no overlap.
3. **Given** a piano grand staff where the lower staff carries pedal markings at the same measure as the upper staff, **When** the score is rendered, **Then** the pedal markings appear relative to the lower staff only and do not intrude on the upper staff.

---

### Edge Cases

- What happens when a score contains no pedal instructions? The score renders normally with no errors and no placeholder pedal graphics.
- What happens when a pedal press has no matching release before the end of the score? The pedal line is drawn from the press position to the end of the last system in which the press occurs, and a release indicator is not invented.
- What happens when a pedal release has no preceding press? The release is ignored for visual purposes rather than drawn floating on its own (no error is raised).
- What happens when a press and its release occur at the same tick position (a zero-length span)? A minimal but valid pedal indicator is shown; the score does not error.
- What happens when two pedal spans are adjacent with no gap (release immediately followed by press)? Both spans render, sharing the boundary position, without either notch being dropped.
- What happens when a pedal span crosses a system line break (see User Story 2, acceptance 3)? It is split into two segments at the same depth, with no indicator added at the break.
- What happens when a pedal line runs to the very start or the very end of the system? The pedal indicator is positioned correctly at the boundary without visual clipping.
- What happens when a score contains a pedal type the feature does not draw (e.g. sostenuto, soft/una corda)? The score still renders without error (see Assumptions); no spacing change is introduced.
- What happens when multiple staves each carry pedal directions in the same measure? Each staff's pedal markings are rendered relative to their own staff, without crossing into adjacent staves.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The score rendering MUST display all sustain pedal press and release instructions present in a score below the staff to which they apply, using standard piano pedal notation consistent with the score's other notation symbols.
- **FR-002**: Each pedal press MUST be shown by a press mark (a stroke descending from the pedal line) drawn at the press position, and each pedal release MUST be shown by a release mark (a stroke ascending from the pedal line) drawn at the release position; the release mark MUST NOT be drawn at or after the following press.
- **FR-003**: A pedal held from a press to its matching release MUST be rendered as a continuous horizontal pedal line beneath the staff, running from the press position to the release position.
- **FR-004**: When a pedal span crosses a system line break, the pedal line MUST be split into two segments: the first segment runs to the end of the first system, and the second segment resumes from the left margin of the next system; both segments MUST lie at the same depth below the staff and MUST NOT introduce a press or release indicator at the break.
- **FR-005**: A pedal retake (a release immediately followed by a press) MUST be rendered as a release mark immediately followed by a new press mark at the same position, so the change is visible.
- **FR-006**: A pedal line that continues across a boundary without a new press (a pedal "continue") MUST extend the existing pedal line rather than starting a new one or adding an indicator.
- **FR-007**: The pedal line MUST be placed below the lowest below-staff content on that staff (a low note's ledger lines, a below-staff fingering, dynamics, hairpins) with a minimum clearance of 2 staff spaces, or 2 staff spaces below the bottom staff line when nothing sits below, so that no pedal element overlaps the staff, a ledger line, a fingering, a dynamic symbol, or a hairpin.
- **FR-008**: When a score has multiple staves, each staff's pedal markings MUST be rendered relative to that staff only and MUST NOT visually intrude on adjacent staves.
- **FR-009**: Scores containing no pedal instructions MUST render without errors, visual artifacts, or any change in vertical spacing compared with how they rendered before this feature was introduced.
- **FR-010**: Pedal symbols, notches, and lines MUST scale proportionally with the staff size so that they remain visually consistent with all other notation elements at any zoom level or print size.
- **FR-011**: When a score contains a pedal type that this feature does not render as distinct notation (e.g. sostenuto, soft/una corda), the score MUST still render without errors or visual artifacts and without unexpected spacing changes.
- **FR-012**: The pedal information shown in the score MUST be derived from the score's own pedal directions (imported faithfully, preserving press/release ordering, pedal type, and tick positions), so that the display remains a single, trustworthy representation of the score's pedal instructions.
- **FR-013**: The score MUST render pedal notation in a single, consistent modern line style regardless of the score file's own pedal style attributes (sign vs. line): a horizontal pedal line from the press to the release, with a press mark at the start and a release mark at the end, and no "Ped."/"*" sign. A traditional "Ped./*" or sign-only source is normalized to this line style rather than drawn in its own style.

### Key Entities *(include if feature involves data)*

- **Pedal Instruction**: A single pedal event at a specific tick position on a specific staff, with a kind (press, release, retake/change, or continue) and a pedal type (sustain by default; sostenuto and soft recognised but not drawn as distinct notation). It is the source for both the visual notation and any future pedal-driven playback.
- **Pedal Span**: A range on a staff from a press to its matching release, derived from the pedal instructions. It is the visual unit that becomes the continuous pedal line and its start/end indicators, and that is split at system line breaks.

## Assumptions

- The scope of fully drawn pedal notation is the **sustain pedal** (the right pedal), the overwhelming majority of pedal notation in piano literature. Sostenuto and soft/una corda pedal instructions are recognised from the score but are not drawn as distinct notation in this feature (FR-011); they may be added in a later feature.
- Pedal notation uses a single, consistent modern line style: a continuous horizontal line beneath the staff marking the held range, with a press mark at the start and a release mark at the end; there is no "Ped."/"*" sign. The score file's own pedal style attributes (sign vs. line) are not honoured — both are normalized to this line style (FR-013). The line is placed clear of whatever sits below the staff (FR-007).
- When both a pedal instruction and a dynamic/hairpin occupy the same measure, standard engraving order applies: pedal is placed furthest below the staff, below dynamics and hairpins (FR-007). No user setting selects this order in this feature.
- This feature is display-only: pedal instructions do not change what is heard during playback, so no audible sustain is applied while the pedal is down. The notation must nonetheless be faithfully derived from the score's pedal data so it can drive playback in a later feature (FR-012).
- Pedal notation is placed below the staff, as is conventional for piano scores; above-staff pedal notation for other instruments is not required.
- The existing MusicXML import pipeline is the entry point for pedal data; scores that contain pedal directions are expected to yield the pedal information needed for display, and scores without pedal directions are unaffected.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of sustain pedal press and release instructions present in a loaded score are visually displayed in the rendered score view.
- **SC-002**: 100% of pedal spans present in a loaded score are displayed as a continuous pedal line whose start and end correspond to the press and release positions.
- **SC-003**: Every pedal indicator is horizontally aligned with the note or beat it applies to; no indicator is misplaced by more than one note-width from its correct position.
- **SC-004**: Every pedal line starts and ends at its correct boundary notes; no pedal line is truncated short of its span or extended beyond its intended range.
- **SC-005**: The pedal line never overlaps the staff, a note's ledger lines, a below-staff fingering, a dynamic symbol, or a hairpin: it sits at least 2 staff spaces below the lowest such element (or 2 staff spaces below the bottom staff line when there is nothing below).
- **SC-006**: Scores with no pedal instructions render without errors and exhibit no unexpected vertical-spacing change compared with how they rendered before this feature was introduced.
- **SC-007**: Every pedal element (indicator, notch, and line) scales with the staff size, remaining consistent with all other notation at every zoom level and print size.

## Known Issues & Regression Tests *(if applicable)*

<!--
  CONSTITUTION REQUIREMENT: Principle VII (Regression Prevention)
  Document any issue discovered during implementation, deployment, or production here,
  with a failing test that reproduces it, the fix, and the lesson learned.
  This section is expected to be empty initially and grow during development.
-->

### Issue #1: Pedal notation not drawn in the app despite correct parsing and layout

**Discovered**: 2026-12-13 during implementation, verifying the dev server against a real score (Beethoven — Für Elise).

**Symptom**: Für Elise (which carries 62 `<pedal>` elements) rendered with no pedal lines in the score view, even though the WASM importer produced `pedal_markings`/`pedal_spans` and a direct `compute_layout` call emitted 31 `pedal_segments`.

**Root Cause**: The app's score→layout converter `convertScoreToLayoutFormat` (`frontend/src/components/layout/LayoutView.tsx`) is a manual field whitelist that spreads optional score fields into the layout-engine input. It forwarded `dynamics`/`gradual_dynamics` (Feature 072) but not the new `pedal_markings`/`pedal_spans`, so the WASM layout engine never received the pedal data in the app.

**Affected Components**: Frontend layout input conversion (`frontend/src/components/layout/LayoutView.tsx`).

**Regression Test**: `frontend/src/components/layout/LayoutView.forwarding.test.ts` — "convertScoreToLayoutFormat — pedal forwarding" asserts `pedal_markings`/`pedal_spans` are forwarded and omitted when absent.

**Resolution**: Added `pedal_markings`/`pedal_spans` to the spread list and to the `ConvertedScore` interface.

**Lessons Learned**: There are two score→layout mappings — the Rust `ScoreDto` and a separate frontend whitelist in `LayoutView.tsx`. Any new layout-consumed score field must be added to *both*, or it silently drops in the browser while unit tests of the Rust pipeline still pass.

