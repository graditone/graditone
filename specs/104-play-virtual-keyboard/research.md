# Phase 0 — Research: Reusable Virtual Keyboard in the Play Plugin

**Feature**: `104-play-virtual-keyboard`
**Date**: 2026-11-29

This document resolves every unknown in the plan's Technical Context. There are no remaining `NEEDS CLARIFICATION` items.

---

## R-001 — Where the reusable keyboard module lives and how plugins reach it

**Decision**: Create the single reusable component at `frontend/src/components/VirtualKeyboard/`, and expose it to plugins via a **new `context.components.VirtualKeyboard`** entry, wired in `frontend/src/App.tsx` exactly like the existing `StaffViewer` and `ProfileIcon`.

**Rationale**:
- Plugins may import **only** `frontend/src/plugin-api` (ESLint `no-restricted-imports`). A component under `src/components/` reached through `context.components` honours that boundary; a direct import from a plugin path would not.
- `ProfileIcon` and `TempoMetronomeControl` already live in `frontend/src/components/` and are surfaced this way, so the pattern is established.
- `context.components.StaffViewer` / `ScoreRenderer` / `ScoreSelector` / `ProfileIcon` are the host-provided-component precedent; adding `VirtualKeyboard` is consistent and additive.

**Alternatives considered**:
- *Put the module in `frontend/plugins/virtual-keyboard/` and have other plugins import it.* Rejected — violates the cross-plugin import boundary (the exact reason `TrainVirtualKeyboard.tsx` was duplicated).
- *Put it in `frontend/src/plugin-api/` next to `PluginStaffViewer.tsx`.* Viable; rejected only for consistency with `ProfileIcon`/`TempoMetronomeControl`, which live under `src/components/`. `PluginStaffViewer` remains in `plugin-api/` because it is tightly bound to the layout bridge.

---

## R-002 — How the keyboard learns the score's currently-sounding pitches

**Decision**: Add one additive field to `ScorePlayerState`: `activeNotePitches: ReadonlySet<number>` (MIDI pitches currently sounding), computed by the host in `scorePlayerContext.ts` alongside the existing `highlightedNoteIds`. The Play plugin passes it to the keyboard as `activeMidiNotes`.

**Rationale**:
- The host already computes `highlightedNoteIds = useNoteHighlight(filteredNotes, currentTick, status)` from the live note array and current tick. The same pass can map those IDs to their `Note.pitch` values via a memoised id→pitch index. This is cheap, exact, and reuses the existing highlight engine (`HighlightIndex`).
- A `ReadonlySet<number>` of pitches is precisely what a piano keyboard needs to decide which keys are down; chords work naturally (multiple distinct pitches), and duplicated pitches across octaves are distinct numbers.
- The host owns the score data (Principle II — hexagonal: expose through the port, don't reach inside), and the plugin stays free of score internals (Principle VI).

**Alternatives considered**:
- *Reconstruct pitches in the plugin from `extractPracticeNotes(staffIndex)`.* Rejected — that API is practice-oriented: source is `instruments[0].staves[staffIndex].voices[0]` only, rests skipped, results capped, and cross-voice sustained pitches are merged into onset entries. It cannot reliably map **every** `highlightedNoteId` to a pitch during playback, so it would miss highlights (breaking SC-002's 95% target) and would require the plugin to duplicate score-interpretation logic.
- *Expose `ReadonlyArray<{ id: string; midiPitch: number }>` instead of a pitch Set.* Rejected — the keyboard needs only pitches; IDs carry no extra value here and a Set is cheaper to compare for stable references.
- *Push a "note on/off" event stream to the plugin.* Rejected — more machinery, timing-sensitive, and unnecessary; the existing state-snapshot subscription already ticks with playback.

---

## R-003 — Shared keyboard component contract, range, and scrolling

**Decision**: The shared `VirtualKeyboard` renders **only the piano keys** (no title, no staff, no clear button) and exposes this prop contract:

```ts
interface PluginVirtualKeyboardProps {
  /** MIDI pitches to show as pressed from an external source (e.g. score playback). */
  activeMidiNotes?: ReadonlySet<number>;
  /** Host audio routing — when provided, attacks/releases are played through it. */
  playNote?: (event: PluginNoteEvent) => void;
  /** Optional callbacks for consumers that need to observe key events (scoring, staff). */
  onKeyDown?: (midiNote: number, timestamp: number) => void;
  onKeyUp?: (midiNote: number, attackedAt: number) => void;
  /** Starting horizontal position, in octaves relative to C4 (default 0). */
  initialOctaveShift?: number;
  /** Optional class hook for host layout. */
  className?: string;
}
```

Behaviour:
- Fixed 88-key layout (A0–C8) with white/black keys, matching the richer existing practice-view keyboard; a horizontal scroll region with ◀/▶ octave controls keeps any range reachable.
- When `activeMidiNotes` changes, those keys render pressed (score-driven highlight) **in addition to** the keys the user is physically holding.
- When `activeMidiNotes` is non-empty and `autoScroll` (default) applies, the scroll region follows the sounding range so highlights do not leave the viewport (FR-008).
- Unmount releases any keys still held (prevents stuck audio), and clears score-driven highlights.

**Rationale**: The train-view keyboard (`TrainVirtualKeyboard.tsx`) already implements 88-key scroll + octave shift + touch/mouse guard + pressed highlight — it is the closest to what a *score-following* keyboard needs (wide range). The standalone keyboard plugin (`VirtualKeyboard.tsx`) contributes the audio/emit routing and the "pressed key" look. The reusable module is a merge of the two, with the staff/title/clear kept **outside** the module so each consumer composes its own chrome.

**Alternatives considered**:
- *Reuse the 2-octave fixed range from the standalone plugin.* Rejected — scores routinely span more than two octaves; follow-along would frequently push highlighted keys off-screen.
- *Keep the staff inside the shared module.* Rejected — the Play plugin already shows the full score, so an embedded staff would be redundant; the standalone plugin adds its own staff around the shared module.

---

## R-004 — Toggle placement and behaviour in the Play toolbar

**Decision**: Add a keyboard toggle button to `playbackToolbar.tsx`, placed **immediately before** the `<ProfileIcon>` (i.e. to its left), with a clear pressed/active state (`aria-pressed`) and an accessible label. The Play plugin owns `keyboardOpen` state and renders the shared keyboard in a panel below the toolbar when open.

**Rationale**: The Play toolbar already ends with the profile icon (Feature 080), which Constitution Principle VIII requires to stay rightmost. Inserting the keyboard button directly before it satisfies the user's request ("icon in the top bar next to the left of the profile button") and the constitution.

**Alternatives considered**: A floating/edge button — rejected; the user explicitly asked for a top-bar icon next to the profile button, and the toolbar already hosts the analogous metronome/tempo controls.

---

## R-005 — Plugin API version bump and backward compatibility

**Decision**: Bump `PLUGIN_API_VERSION` from `'9'` to `'10'` in `frontend/src/plugin-api/types.ts`, export the new type/component from `frontend/src/plugin-api/index.ts`, and set the Play plugin manifest `pluginApiVersion` to `"10"`. Update `frontend/src/plugin-api/plugin-api.test.ts` (currently asserts `'9'`) and `PLUGINS.md`.

**Rationale**: The version rule in the codebase states that **any** public-surface change (new type, context member, or component — including a shared value like `SCALE_OPTIONS`) requires a bump, because the importer rejects a plugin whose declared version exceeds the host's. Both additions (`ScorePlayerState.activeNotePitches` and `context.components.VirtualKeyboard`) are additive, so existing plugins declaring `≤ '9'` continue to load unchanged.

**Alternatives considered**: Ship without a bump — rejected; it would let a plugin declare a version the host cannot honour.

---

## R-006 — Highlight lifetime and clearing semantics

**Decision**: Score-driven highlights are derived purely from state: they are non-empty only while `status === 'playing'` (and reflect the paused position while `status === 'paused'` per the existing highlight engine); they clear on `stop`, on load, and on error. The keyboard never mutates playback.

**Rationale**: `useNoteHighlight` already returns an empty set when `status === 'stopped'` and the notes at the current tick otherwise. Reusing it means pause/stop/seek behaviour is inherited and consistent with the score renderer's own highlighting — no new timing logic, satisfying FR-007, FR-012 and Principle IV.

**Alternatives considered**: Drive highlights from a timer in the keyboard — rejected; duplicating the tick→notes computation would risk drift and violate the single-source-of-truth spirit of Principles IV/VI.

---

## R-007 — Migrating existing consumers without regressions

**Decision**: Migrate the **standalone Virtual Keyboard plugin** (`frontend/plugins/virtual-keyboard/`) to compose the shared module (keeping its title, staff, and clear button), and **align** the practice/train keyboard (`frontend/plugins/train-view/TrainVirtualKeyboard.tsx`) to compose the same module while retaining its `onKeyDown`/`onKeyUp` scoring callbacks. Guard both with their existing tests, updated to assert behaviour is unchanged.

**Rationale**: The feature's first sentence asks for *one* reusable module used "in the rest of the plugin". Migrating the standalone plugin is low-risk (it is a thin keyboard + staff) and proves reuse (US4). The train keyboard is the largest duplication; aligning it removes the biggest source of divergence, and its scoring contract is expressible through the shared module's `onKeyDown`/`onKeyUp` props. Constitution Principle VII requires that extraction is proven not to regress the existing behaviour, so both migrations keep their current tests green.

**Alternatives considered**:
- *Migrate only the standalone plugin, leave train as a duplicate.* Would satisfy US4's "another view" but leaves a large duplicate. Kept as a fallback if the train migration proves risky; recorded here so the decision is explicit.
- *Migrate everything at once including practice-view scoring internals.* Rejected as needless risk; the shared module's callback contract already covers it, but deep scoring changes are out of scope.

---

## Summary of decisions

| ID | Decision |
|----|----------|
| R-001 | New shared component at `frontend/src/components/VirtualKeyboard/`, exposed via `context.components.VirtualKeyboard` |
| R-002 | Add additive `ScorePlayerState.activeNotePitches: ReadonlySet<number>` (host-computed) |
| R-003 | Shared component = keys only; props `activeMidiNotes`, `playNote`, `onKeyDown`, `onKeyUp`, `initialOctaveShift`, `className`; 88-key scroll + octave controls, auto-follow |
| R-004 | Toggle button inserted immediately left of `ProfileIcon` in the Play toolbar |
| R-005 | Bump `PLUGIN_API_VERSION` `'9' → '10'`; update tests and `PLUGINS.md` |
| R-006 | Highlights derived from playback state only; clear on pause/stop/load/error |
| R-007 | Migrate the standalone keyboard plugin; align the train keyboard; guard with existing tests |
