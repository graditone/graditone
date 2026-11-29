# Implementation Plan: Reusable Virtual Keyboard in the Play Plugin

**Branch**: `104-play-virtual-keyboard` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/104-play-virtual-keyboard/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Extract the app's existing on-screen piano keyboard into a single **host-provided, reusable keyboard module** and expose it through the Plugin API so every plugin view can embed it instead of copying keyboard code. The **Play plugin** becomes the first new consumer: a keyboard toggle button is added to its top toolbar immediately to the left of the profile icon; when shown, the keyboard acts as a **passive follow-along display** of score playback — the keys for the notes currently sounding light up in step with the music, while the score engine keeps producing the audio (clarified 2026-11-29). Hand-playing on the keyboard remains available and never disturbs playback.

The only missing host capability is the pitch of the notes currently sounding: the Plugin API today exposes `ScorePlayerState.highlightedNoteIds` (opaque IDs) but not their MIDI pitches, which the keyboard needs to light keys. The plan therefore adds one additive Plugin API field (`ScorePlayerState.activeNotePitches`) and one additive host component (`context.components.VirtualKeyboard`), bumping `PLUGIN_API_VERSION` from `'9'` to `'10'`.

## Technical Context

**Language/Version**: TypeScript 5.x, React 18 (frontend PWA)
**Primary Dependencies**: React, Vite, the in-repo Plugin API (`frontend/src/plugin-api`), host audio via `ToneAdapter` (already exposed to plugins through `context.playNote`); Vitest + Testing Library (unit), Playwright (e2e)
**Storage**: N/A — the keyboard show/hide state is session-only React state; no persistence (FR-013)
**Testing**: Vitest + `@testing-library/react` (unit/component), Playwright (e2e under `frontend/e2e/`)
**Target Platform**: Tablet-first PWA (iPad/Surface/Android tablets), modern browsers; offline-capable
**Project Type**: Web application (monorepo `backend/` Rust/WASM + `frontend/` React). This feature is **frontend-only**.
**Performance Goals**: 60 fps UI; keyboard show/hide within 300 ms (SC-001); score-driven key highlights appear promptly and clear within 1 s of the note ending / playback stopping (SC-002); manual key audio within 100 ms of tap (SC-006)
**Constraints**: Offline-capable (FR-015); plugins may import **only** from `frontend/src/plugin-api` (enforced by ESLint `no-restricted-imports`); Constitution Principle VI (no score-layout math in renderers/plugins — the keyboard maps MIDI→static instrument key geometry only, never score coordinates); Principle VIII (profile icon stays rightmost in every toolbar, so the keyboard icon sits to its left)
**Scale/Scope**: 1 shared keyboard component + 3 consumer views (standalone Virtual Keyboard plugin, Play plugin, and the practice/train keyboard aligned to it); one additive Plugin API field; one additive host component; API version bump `9 → 10`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|-----------|------|--------|
| I. Domain-Driven Design | Uses ubiquitous music terms (MIDI note, pitch, tick); no new domain concepts leaked | ✅ Pass |
| II. Hexagonal Architecture | New data (active pitches) is exposed by the host through the Plugin API port; the plugin consumes it, never reaches into host internals | ✅ Pass |
| III. PWA / Offline | Keyboard and follow-along are pure client-side; no network (FR-015) | ✅ Pass |
| IV. Precision & Fidelity | No timing math added in the plugin; pitches are integers; the host computes active notes at 960 PPQ | ✅ Pass |
| V. Test-First (non-negotiable) | Every host and plugin change is planned with failing tests first (see `tasks.md`) | ✅ Pass (planned) |
| VI. Layout Engine Authority | The keyboard computes only **static instrument key geometry** (which key is which MIDI note), never score coordinates/spacing/bounding boxes. This mirrors the existing keyboard plugin, which already positions keys; no score layout enters the plugin. | ✅ Pass |
| VII. Regression Prevention | Extraction is guarded by tests proving the existing keyboard's behaviour is unchanged; a regression test accompanies any defect found | ✅ Pass (planned) |
| VIII. User Profile Awareness | No user state is added; the keyboard icon is placed to the **left** of the profile icon so the profile icon stays rightmost (FR-001) | ✅ Pass |

**Result**: No violations. Complexity Tracking is not required. The API-version bump is a normal, documented additive change (no simpler alternative exists that avoids the fragile option of reconstructing pitches from opaque IDs — see `research.md` R-002).

## Project Structure

### Documentation (this feature)

```text
specs/104-play-virtual-keyboard/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   ├── plugin-api-v10.md
│   └── virtual-keyboard-component.md
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── components/
│   │   └── VirtualKeyboard/            # NEW — the single reusable keyboard module
│   │       ├── VirtualKeyboard.tsx
│   │       ├── VirtualKeyboard.css
│   │       ├── VirtualKeyboard.test.tsx
│   │       └── index.ts
│   ├── plugin-api/
│   │   ├── types.ts                    # EDIT — scorePlayer.activeNotePitches; components.VirtualKeyboard; PluginVirtualKeyboardProps; bump version → '10'
│   │   ├── index.ts                    # EDIT — re-export the new type/component
│   │   ├── scorePlayerContext.ts       # EDIT — compute activeNotePitches alongside highlightedNoteIds
│   │   ├── scorePlayerContext.test.ts  # EDIT — cover activeNotePitches
│   │   └── plugin-api.test.ts          # EDIT — assert version '10'
│   └── App.tsx                         # EDIT — wire components.VirtualKeyboard
└── plugins/
    ├── play-score/
    │   ├── PlayScorePlugin.tsx         # EDIT — keyboardOpen state + render the shared keyboard
    │   ├── PlayScorePlugin.css         # EDIT — toggle icon + keyboard panel styles
    │   ├── PlayScorePlugin.test.tsx    # EDIT — toggle + activeMidiNotes wiring
    │   ├── playbackToolbar.tsx         # EDIT — keyboard toggle button left of the profile icon
    │   ├── playbackToolbar.test.tsx    # EDIT — icon present/absent + position
    │   └── plugin.json                 # EDIT — pluginApiVersion → '10'
    └── virtual-keyboard/
        ├── VirtualKeyboard.tsx         # EDIT — compose the shared module (keep staff/title/clear)
        └── VirtualKeyboard.test.tsx    # EDIT — prove behaviour unchanged after extraction
    └── train-view/
        └── TrainVirtualKeyboard.tsx    # EDIT (align) — compose the shared module; keep scoring callbacks

frontend/e2e/
└── play-virtual-keyboard.spec.ts       # NEW — toggle + follow-along smoke test
```

**Structure Decision**: Web application structure (Option 2). The reusable keyboard is a **host component** under `frontend/src/components/` (matching the existing `ProfileIcon` / `TempoMetronomeControl` placement) and is surfaced to plugins through `context.components.VirtualKeyboard`, mirroring how `StaffViewer` and `ProfileIcon` are already provided. Plugins never import the component path directly — they read it off `context.components` — preserving the Plugin API import boundary.

## Complexity Tracking

> No constitution violations; this section is intentionally empty.
