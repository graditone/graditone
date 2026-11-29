---

description: "Task list for feature 104 — Reusable Virtual Keyboard in the Play Plugin"
---

# Tasks: Reusable Virtual Keyboard in the Play Plugin

**Input**: Design documents from `/specs/104-play-virtual-keyboard/`
**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Included. The project constitution makes Test-First Development **non-negotiable** (Principle V) and requires a regression test for every defect (Principle VII). Every implementation task below is preceded by its failing test where a test is meaningful.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Paths are relative to the repository root; all app code is under `frontend/`

## Path Conventions

- Web app: host code under `frontend/src/`, plugins under `frontend/plugins/`, e2e under `frontend/e2e/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish a green baseline and shared strings before any change.

- [X] T001 Establish a green baseline: from `frontend/` run `npm install` then `npm run validate` (typecheck + lint + unit tests) and confirm it passes before touching code.
- [X] T002 [P] Add i18n keys for the keyboard toggle (show/hide labels, tooltip, aria) and the keyboard panel, to `frontend/src/i18n/locales/en.json` and `frontend/src/i18n/locales/es.json` under the `play_score.*` namespace (paired keys, matching existing conventions).

**Checkpoint**: Baseline is green and shared strings exist.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The single reusable keyboard module and its Plugin API surface. **Blocks all user stories.**

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Write failing component tests in `frontend/src/components/VirtualKeyboard/VirtualKeyboard.test.tsx` covering contract steps C-1…C-10 in `contracts/virtual-keyboard-component.md`, including the externally-driven highlight prop `PluginVirtualKeyboardProps.activeMidiNotes` and the `PluginVirtualKeyboardProps.initialOctaveShift` default of `0` (`data-model.md` §1).
- [X] T004 [P] Update `frontend/src/plugin-api/plugin-api.test.ts` to assert `PLUGIN_API_VERSION === '10'` and that `context.components.VirtualKeyboard` is a function (failing until T008/T010).
- [X] T005 [P] Implement the shared keyboard component in `frontend/src/components/VirtualKeyboard/VirtualKeyboard.tsx`: fixed 88-key layout (A0 MIDI 21 … C8 MIDI 108), pressed-key highlight, ◀/▶ octave controls, `playNote` audio routing, `onKeyDown`/`onKeyUp` callbacks, auto-follow scroll, and unmount release; ignore out-of-range `activeMidiNotes` values (0–127) per `data-model.md` §1.
- [X] T006 [P] Add styles in `frontend/src/components/VirtualKeyboard/VirtualKeyboard.css` using landing-theme tokens only (no hardcoded colours), with ≥44 px touch targets.
- [X] T007 [P] Create the barrel `frontend/src/components/VirtualKeyboard/index.ts` exporting the component and its prop type.
- [X] T008 Add `PluginVirtualKeyboardProps` and the `components.VirtualKeyboard` member to `frontend/src/plugin-api/types.ts`, and bump `PLUGIN_API_VERSION` from `'9'` to `'10'` (see `contracts/plugin-api-v10.md`; `data-model.md` §5).
- [X] T009 Re-export the new prop type and component from `frontend/src/plugin-api/index.ts`.
- [X] T010 Wire `VirtualKeyboard` into `context.components` in `frontend/src/App.tsx` (mirroring the existing `StaffViewer`/`ProfileIcon` wiring).

**Checkpoint**: T003/T004 pass; the shared keyboard is reachable as `context.components.VirtualKeyboard`.

---

## Phase 3: User Story 1 — Toggle the on-screen keyboard in the Play plugin (Priority: P1) 🎯 MVP

**Goal**: A keyboard toggle icon in the Play top toolbar, immediately left of the profile icon, shows and hides the shared keyboard panel; the panel starts hidden.

**Independent Test**: Open Play → confirm the keyboard icon sits left of the profile icon → tap it → panel appears with an active icon state → tap again → panel hides; reload → starts hidden.

### Tests for User Story 1

- [X] T011 [P] [US1] Write failing tests in `frontend/plugins/play-score/playbackToolbar.test.tsx`: the keyboard toggle is rendered, sits immediately left of the profile icon in DOM order, and exposes `aria-pressed` reflecting its state.
- [X] T012 [P] [US1] Write failing tests in `frontend/plugins/play-score/PlayScorePlugin.test.tsx`: the keyboard panel is hidden on mount and appears/disappears on toggle (assert `data-testid` visibility of `context.components.VirtualKeyboard`).

### Implementation for User Story 1

- [X] T013 [US1] Add the keyboard toggle button to `frontend/plugins/play-score/playbackToolbar.tsx`, placed immediately before `<ProfileIcon>`, with a new `keyboardOpen`/`onToggleKeyboard` prop pair.
- [X] T014 [US1] Add `keyboardOpen` state to `frontend/plugins/play-score/PlayScorePlugin.tsx` (default `false`, resets on mount per `data-model.md` §2 `KeyboardToggle.keyboardOpen`) and render the shared keyboard panel below the toolbar when open.
- [X] T015 [US1] Add toggle-icon and keyboard-panel styles to `frontend/plugins/play-score/PlayScorePlugin.css` using theme tokens; ensure the profile icon remains rightmost (Principle VIII).

**Checkpoint**: US1 works and is testable on its own (a playable keyboard in Play, without score binding yet).

---

## Phase 4: User Story 2 — The keyboard follows the score during playback (Priority: P1)

**Goal**: While a score plays, the keyboard lights up the keys for the notes currently sounding, in step, and clears on pause/stop; it follows the sounding range.

**Independent Test**: In Play, show the keyboard, load a score, press play → keys light up as the score sounds; chords light all keys; out-of-view notes scroll into view; pause/stop/seek clears or updates correctly.

### Tests for User Story 2

- [X] T016 [P] [US2] Write failing tests in `frontend/src/plugin-api/scorePlayerContext.test.ts` for the new field: `activeNotePitches` is empty when stopped/idle and populated at the playing tick and reflects the paused position (per `data-model.md` §3 `ActiveNotePitches.activeNotePitches`).
- [X] T017 [P] [US2] Extend `frontend/plugins/play-score/PlayScorePlugin.test.tsx` to assert the keyboard receives `activeMidiNotes` derived from `ScorePlayerState.activeNotePitches`, that a chord shows all keys, and that highlights clear when status becomes `ready`.

### Implementation for User Story 2

- [X] T018 [US2] Add `activeNotePitches: ReadonlySet<number>` to `ScorePlayerState` in `frontend/src/plugin-api/types.ts` (canonical definition: `data-model.md` §3; contract: `contracts/plugin-api-v10.md`).
- [X] T019 [US2] Compute `activeNotePitches` in `frontend/src/plugin-api/scorePlayerContext.ts` alongside `highlightedNoteIds`, via a memoised note-id → pitch index over the filtered notes; guarantee a stable Set reference when contents are unchanged.
- [X] T020 [US2] Update every `ScorePlayerState` construction site to supply `activeNotePitches`: `frontend/src/plugin-api/scorePlayerContext.ts`, `frontend/plugins/play-score/PlayScorePlugin.tsx` (initial state), `frontend/plugins/play-score/PlayScorePlugin.test.tsx`, `frontend/plugins/train-view/TrainPlugin.tsx`, `frontend/plugins/train-view/TrainPlugin.test.tsx`, `frontend/plugins/train-view/TrainVirtualKeyboard.test.tsx`, `frontend/plugins/practice-view-plugin/PracticeViewPlugin.tsx`, and its test mocks (`ResultsOverlay.test.tsx`, `usePhantomTempo.test.ts`, `useAccompaniment.test.ts`, `usePracticeHighlights.test.ts`, `usePracticeMidi.test.ts`, `usePracticeLoop.test.ts`, `PracticeViewPlugin.test.tsx`).
- [X] T021 [US2] Pass `activeMidiNotes={playerState.activeNotePitches}` to the shared keyboard in `frontend/plugins/play-score/PlayScorePlugin.tsx` and confirm auto-follow keeps sounding keys visible (`data-model.md` §4).

**Checkpoint**: US1 + US2 both work independently; follow-along is the core outcome.

---

## Phase 5: User Story 3 — Play the keyboard by hand while the score is shown (Priority: P2)

**Goal**: Tapping keys sounds notes immediately and never disturbs playback position, tempo, loop, or pins.

**Independent Test**: Show the keyboard in Play → tap keys → each sounds with a pressed highlight → playback/tempo/loop/pins are unchanged.

### Tests for User Story 3

- [X] T022 [P] [US3] Write failing tests in `frontend/plugins/play-score/PlayScorePlugin.test.tsx`: tapping a key calls `context.playNote` with an attack/release, and score playback state (status/currentTick/tempo/pins) is unchanged before and after (FR-012).

### Implementation for User Story 3

- [X] T023 [US3] Wire `playNote={context.playNote}` to the shared keyboard in `frontend/plugins/play-score/PlayScorePlugin.tsx` so the keyboard stays playable by hand; ensure no callback mutates `context.scorePlayer` state (FR-010, FR-012).

**Checkpoint**: Hand-play works and is provably non-interfering.

---

## Phase 6: User Story 4 — One shared keyboard across plugin views (Priority: P3)

**Goal**: The standalone Virtual Keyboard plugin and the practice/train keyboard compose the same shared module; no duplicated keyboard implementation remains in scope.

**Independent Test**: Compare the keyboard in Play with the standalone keyboard view → identical layout/colours/behaviour; both render `context.components.VirtualKeyboard`.

### Tests for User Story 4

- [X] T024 [P] [US4] Update `frontend/plugins/virtual-keyboard/VirtualKeyboard.test.tsx` to assert the view composes the shared `context.components.VirtualKeyboard`, while keeping all existing behaviour assertions green (regression guard, Principle VII).
- [ ] T025 [P] [US4] Update `frontend/plugins/train-view/TrainVirtualKeyboard.test.tsx` to assert the view composes the shared module (via `context.components`) and keeps its scoring-callback assertions. **(DEFERRED — see DEBT.md `train-virtual-keyboard-duplication`: the plugin import boundary blocks the test importing the real shared component, and the train e2e asserts train-specific selectors.)**

### Implementation for User Story 4

- [X] T026 [US4] Refactor `frontend/plugins/virtual-keyboard/VirtualKeyboard.tsx` to compose `context.components.VirtualKeyboard` (keys only), keeping its title, `StaffViewer`, clear button, and `context.emitNote`/`playNote` wiring outside the shared module.
- [ ] T027 [US4] Align `frontend/plugins/train-view/TrainVirtualKeyboard.tsx` to compose `context.components.VirtualKeyboard`, passing `playNote={context.playNote}` and the existing `onKeyDown`/`onKeyUp` scoring callbacks; remove the duplicated keyboard markup and `TrainVirtualKeyboard.css` keyboard rules that the shared module supersedes. **(DEFERRED — see DEBT.md `train-virtual-keyboard-duplication`.)**

**Checkpoint**: All four stories functional; one keyboard definition in use.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T028 [P] Add the e2e smoke test `frontend/e2e/play-virtual-keyboard.spec.ts`: open Play, toggle the keyboard, load a score, start playback, assert at least one key shows the score-driven pressed state and that it clears on stop.
- [X] T029 [P] Update documentation: `FEATURES.md` (Play plugin keyboard capability + shared module), `PLUGINS.md` (API v10 — `ScorePlayerState.activeNotePitches`, `context.components.VirtualKeyboard`, `PluginVirtualKeyboardProps`), and any affected `README.md`.
- [X] T030 [P] Run `npm run lint:colors` in `frontend/` and update `frontend/scripts/theme-colors-baseline.json` only if the new CSS files are flagged (they must use theme tokens).
- [X] T031 Run the full `quickstart.md` validation (automated suites + manual scenarios A–E) and record results.
- [X] T032 [P] If any work is deliberately deferred (e.g. migrating a further view to the shared module), record it in `DEBT.md` using the tech-debt skill.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Setup — **blocks all user stories** (the shared module must exist first).
- **User Stories (Phases 3–6)**: All depend on Phase 2.
  - US1 → US2 → US3 are sequential in practice (all touch `PlayScorePlugin.tsx`), but US3 is small.
  - US4 depends on the shared module (Phase 2) and is independent of US1–US3; it can run in parallel with them.
- **Polish (Phase 7)**: Depends on all target stories being complete.

### User Story Dependencies

- **US1 (P1)**: After Phase 2. No dependency on other stories.
- **US2 (P1)**: After Phase 2. Touches the same files as US1 (`PlayScorePlugin.tsx`), so run after US1.
- **US3 (P2)**: After Phase 2; same file as US1/US2 — small, run after US2.
- **US4 (P3)**: After Phase 2; different files from US1–US3 → parallelizable.

### Within Each Story

- Tests first (they MUST fail before implementation).
- Types → host logic → plugin wiring → styles.
- Story complete and testable before moving on.

### Parallel Opportunities

- T002 parallel with T001.
- Foundational: T003, T004, T005, T006, T007 are different files → mostly parallel; T008→T009→T010 are ordered.
- US1 tests T011/T012 parallel; US2 tests T016/T017 parallel; US3 test T022; US4 tests T024/T025 parallel.
- Polish T028, T029, T030, T032 parallel.

---

## Parallel Example: Foundational Phase

```bash
# Different files, no interdependencies — launch together:
Task: "T003 Write failing component tests in frontend/src/components/VirtualKeyboard/VirtualKeyboard.test.tsx"
Task: "T004 Update frontend/src/plugin-api/plugin-api.test.ts for version '10'"
Task: "T005 Implement frontend/src/components/VirtualKeyboard/VirtualKeyboard.tsx"
Task: "T006 Add frontend/src/components/VirtualKeyboard/VirtualKeyboard.css"
Task: "T007 Create frontend/src/components/VirtualKeyboard/index.ts"
```

## Parallel Example: User Story 2 tests

```bash
Task: "T016 Write activeNotePitches tests in frontend/src/plugin-api/scorePlayerContext.test.ts"
Task: "T017 Extend frontend/plugins/play-score/PlayScorePlugin.test.tsx for activeMidiNotes wiring"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup → Phase 2 Foundational (the shared module + API).
2. Phase 3 (US1): a toggleable, playable keyboard in Play.
3. **STOP and VALIDATE** US1 independently (toggle, show/hide, starts hidden).
4. Deploy/demo if ready.

### Incremental Delivery

1. Setup + Foundational → shared keyboard ready.
2. US1 → toggle MVP.
3. US2 → follow-along (the headline outcome).
4. US3 → hand-play guarantees.
5. US4 → reuse/migration, removing duplication.
6. Polish → e2e, docs, quickstart validation.

### Parallel Team Strategy

1. Team completes Setup + Foundational together.
2. Then: Developer A → US1→US2→US3 (shared files); Developer B → US4 (plugin migrations); Developer C → Polish e2e/docs.

---

## Notes

- [P] = different files, no dependencies.
- [Story] maps each task to a user story for traceability.
- Verify each test fails before implementing.
- Commit after each task or logical group (Conventional Commits).
- The Play plugin manifest `pluginApiVersion` in `frontend/plugins/play-score/plugin.json` should be raised to `"10"` as part of T014 (it consumes the new API).
- Avoid cross-story edits to the same file at the same time (`PlayScorePlugin.tsx` is shared by US1–US3).
