# Contract: Reusable Virtual Keyboard component

**Feature**: `104-play-virtual-keyboard`
**Date**: 2026-11-29
**Source of truth**: `frontend/src/components/VirtualKeyboard/VirtualKeyboard.tsx` (new)
**Reached by plugins through**: `context.components.VirtualKeyboard`

---

## Purpose

One on-screen piano keyboard, defined once, embedded by every plugin view that needs a keyboard. It renders **keys only** — navigation chrome (title, staff, clear button) stays with each consumer.

---

## Props

```ts
export interface PluginVirtualKeyboardProps {
  /**
   * MIDI pitches to render as pressed from an external source (score playback).
   * Out-of-range values (<0 or >127) are ignored. Combined with user-held keys.
   */
  activeMidiNotes?: ReadonlySet<number>;

  /**
   * Host audio routing. When provided, the component plays an attack on key
   * press and a release on key release through this callback (always audible,
   * consistent with the standalone keyboard). When omitted, no audio is produced
   * by the component itself; consumers may produce audio in onKeyDown/onKeyUp.
   */
  playNote?: (event: PluginNoteEvent) => void;

  /** Called on key press. Observation only — the component does not depend on it. */
  onKeyDown?: (midiNote: number, timestamp: number) => void;

  /** Called on key release, with the attack timestamp (for duration/behaviour). */
  onKeyUp?: (midiNote: number, attackedAt: number) => void;

  /** Starting horizontal position in octaves relative to C4. Default 0. */
  initialOctaveShift?: number;

  /**
   * When set, render only the whole octaves covering this MIDI range, scaled to
   * fit the available width (down to a minimum key width). Most scores then fit
   * without scrolling. When omitted, the full 88-key piano renders at a fixed
   * width and scrolls.
   */
  fitMidiRange?: { readonly min: number; readonly max: number };

  /** Host layout hook. */
  className?: string;
}
```

---

## Behavioural contract

| # | Behaviour | Requirement |
|---|-----------|-------------|
| C-1 | Renders an 88-key piano (A0 MIDI 21 … C8 MIDI 108): 52 white, 36 black keys. | FR-004, FR-009 |
| C-2 | A key shows a pressed state while the user holds it (mouse/touch/MIDI), and returns to normal on release. | FR-011 |
| C-3 | A key shows a pressed state while its pitch is in `activeMidiNotes`, independently of user input. | FR-006 |
| C-4 | When user-held and externally-driven states overlap, the key is simply pressed (no double state). | FR-006 |
| C-5 | On press, calls `playNote({ type: 'attack', midiNote, timestamp })` when `playNote` is provided; on release, calls it with `type: 'release'`. | FR-010 |
| C-6 | Calls `onKeyDown(midiNote, ts)` / `onKeyUp(midiNote, attackedAt)` for consumers. | US3 |
| C-7 | ◀/▶ octave controls shift the visible range by one octave; disabled at the range ends. | FR-009 |
| C-8 | When `activeMidiNotes` is non-empty, the scroll region follows so sounding keys stay visible. | FR-008 |
| C-8b | When `fitMidiRange` is set, only the whole octaves covering the range render, and key width scales to fit the available width (≥ a minimum); in that case no scrolling is needed. | FR-004/fit |
| C-9 | On unmount, releases any held keys and drops highlights (no stuck audio). | FR-010 |
| C-10 | Works offline; no network access. | FR-015 |
| C-11 | Emits/carries **only** MIDI integers — never score coordinates (Principle VI). Key positions are static instrument geometry. | Constitution VI |
| C-12 | Touch targets are ≥ 44 px; supports slide-to-play and a touch/mouse dual-source guard. | Constitution (tablet) |

---

## Consumer wiring

### Play plugin

```tsx
<context.components.VirtualKeyboard
  activeMidiNotes={playerState.activeNotePitches}   // follow-along from the score
  playNote={context.playNote}                       // keys remain playable by hand
  className="play-score__keyboard"
/>
```

### Standalone Virtual Keyboard plugin

```tsx
<context.components.VirtualKeyboard
  playNote={context.playNote}
  onKeyDown={(midi, ts) => { context.emitNote({ midiNote: midi, timestamp: ts }); recordAttack(midi, ts); }}
  onKeyUp={(midi, attackedAt) => { recordRelease(midi, attackedAt); }}
/>
```

### Practice/Train plugin (alignment)

```tsx
<context.components.VirtualKeyboard
  playNote={context.playNote}
  onKeyDown={(midi, ts) => handleMidiAttackRef.current(midi, ts)}
  onKeyUp={(midi, attackedAt) => handleRelease(midi, attackedAt)}
/>
```

---

## Test contract

The component's unit tests MUST cover, at minimum:

1. Renders the full 88-key layout (52 white / 36 black).
2. Mouse press → pressed state + `playNote` attack; release → normal + `playNote` release.
3. Touch press/release works and is not double-fired by synthesised mouse events.
4. `activeMidiNotes` renders those keys pressed with no user interaction; clearing the set un-presses them.
5. `onKeyDown` / `onKeyUp` fire with the correct MIDI note and timestamps.
6. Octave ◀/▶ shift the range and disable at the ends.
7. Auto-follow scrolls toward sounding keys when `activeMidiNotes` is non-empty.
8. Unmount releases held keys (no stuck audio).
