# Phase 1 — Data Model: Reusable Virtual Keyboard in the Play Plugin

**Feature**: `104-play-virtual-keyboard`
**Date**: 2026-11-29

This feature adds no persistence. The "entities" below are runtime component props, UI state, and API data shapes. Field types are expressed at the contract level (no framework specifics beyond TypeScript, which is the project's language).

---

## 1. Shared Keyboard (`PluginVirtualKeyboardProps`)

The single reusable on-screen piano keyboard, rendered by any plugin view.

| Field | Type | Required | Default | Notes |
|-------|------|----------|---------|-------|
| `activeMidiNotes` | `ReadonlySet<number>` | No | `undefined` | MIDI pitches (0–127) to render as pressed from an external source (score playback). Combined with user-held keys. |
| `playNote` | `(event: PluginNoteEvent) => void` | No | `undefined` | Host audio routing; when provided, attacks/releases are played through it. |
| `onKeyDown` | `(midiNote: number, timestamp: number) => void` | No | `undefined` | Observation callback for consumers (scoring, staff emission). |
| `onKeyUp` | `(midiNote: number, attackedAt: number) => void` | No | `undefined` | Observation callback on release. |
| `initialOctaveShift` | `number` | No | `0` | Starting horizontal position in octaves relative to C4. |
| `fitMidiRange` | `{ min: number; max: number }` | No | `undefined` | When set, render only the whole octaves covering this MIDI range and scale key width to fit the available width (down to a minimum), so most scores fit without scrolling. |
| `className` | `string` | No | `undefined` | Host styling hook. |

**Derived/internal state**

| Name | Type | Notes |
|------|------|-------|
| `pressedKeys` | `Set<number>` | Keys the user is physically holding (visual highlight). |
| `octaveShift` | `number` | Current scroll position in octaves; drives ◀/▶ button disabled state. |
| `displayedPressed` | `Set<number>` | Union of `pressedKeys` and `activeMidiNotes`, used for rendering pressed state. |

**Validation rules**
- `activeMidiNotes` values outside 0–127 are ignored (not clamped).
- The key layout is fixed/static (A0 = MIDI 21 … C8 = MIDI 108); it does not depend on the score.
- On unmount, all held keys are released through `playNote` and score-driven highlights are dropped.

**Relationships**
- The keyboard is *driven by* `activeMidiNotes` (from a score source) and *by* user input; it never drives playback.

---

## 2. Keyboard Toggle (Play toolbar)

Session-only UI state owned by the Play plugin.

| Field | Type | Values | Notes |
|-------|------|--------|-------|
| `keyboardOpen` | `boolean` | `true` / `false` | Whether the keyboard panel is shown. Resets to `false` whenever the Play plugin mounts (FR-013). |

**Validation rules**
- Toggling must not change `ScorePlayerState` (status, tick, tempo, loop, pins) — FR-012.

**Rendering contract**
- The toggle button is rendered immediately **left of** the profile icon (`ProfileIcon`), which stays rightmost (Principle VIII).
- The button exposes `aria-pressed` reflecting `keyboardOpen`, and an accessible label.

---

## 3. Active Note Pitches (Plugin API addition)

New additive field on the host-published playback snapshot.

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `activeNotePitches` | `ReadonlySet<number>` | Yes (on `ScorePlayerState`) | MIDI pitches currently sounding at the playback position. Empty when `status === 'stopped'`/`'idle'`/`'loading'`/`'error'`; reflects the paused position when `status === 'paused'`. Stable reference when contents are unchanged. |

**Derivation**: computed by the host from the same note set used to compute `highlightedNoteIds`, via a memoised note-id → pitch index.

**Validation rules**
- Values are always valid MIDI integers (0–127).
- The set is empty unless a score is loaded and playback status is `playing` or `paused`.

---

## 4. Score Pitch Range (Plugin API addition)

New additive method on the score-player context (v10).

| Member | Type | Notes |
|--------|------|-------|
| `getScorePitchRange()` | `{ minMidi: number; maxMidi: number } \| null` | Lowest/highest MIDI pitch across the loaded score; `null` when no score is loaded. Feeds `VirtualKeyboard.fitMidiRange` so the keyboard sizes to the piece. |

**Validation rules**
- Values are valid MIDI integers (0–127); `minMidi ≤ maxMidi`.
- Returns `null` when no score is loaded.

---

## 5. Score Playback Binding (behavioural)

The read-only relationship between playback and the keyboard.

| Concern | Source | Rule |
|---------|--------|------|
| Which keys are down | `ScorePlayerState.activeNotePitches` | Keyboard shows exactly these pitches (intersected with its range). |
| When they clear | `ScorePlayerState.status` | Empty on stop/idle/loading/error (FR-007). |
| Which range is visible | active pitches + auto-follow | Keyboard scrolls so sounding keys stay visible (FR-008). |
| Effect on playback | none | The binding is observation-only (FR-012). |

**State transitions** (keyboard highlight lifecycle)

```text
idle/loading/error  ──load──▶  ready (no score playing)   → highlights: ∅
ready               ──play──▶  playing                   → highlights: pitches at currentTick
playing             ──pause─▶  paused                    → highlights: pitches at frozen tick
playing/paused      ──stop──▶  ready                      → highlights: ∅
any                 ──seek───▶  same status, new tick      → highlights: pitches at new tick
```

---

## 6. Affected existing types

| Type | Change |
|------|--------|
| `ScorePlayerState` | Add `activeNotePitches: ReadonlySet<number>`. |
| `PluginScorePlayerContext` | Add `getScorePitchRange()`. |
| `PluginContext.components` | Add `VirtualKeyboard: ComponentType<PluginVirtualKeyboardProps>`. |
| `PluginVirtualKeyboardProps` | Add `fitMidiRange?: { min: number; max: number }`. |
| `PLUGIN_API_VERSION` | `'9'` → `'10'`. |

All other public types are unchanged. Every construction site of `ScorePlayerState` (host bridge, plugin initial states, test mocks) must supply the new field — enumerated in `tasks.md`.
