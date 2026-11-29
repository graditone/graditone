# Contract: Plugin API v10 additions

**Feature**: `104-play-virtual-keyboard`
**Date**: 2026-11-29

This contract documents the **additive** changes to the Graditone Plugin API. Existing v1–v9 plugins remain source-compatible; the host importer only rejects a plugin whose declared `pluginApiVersion` exceeds the host's `PLUGIN_API_VERSION`.

---

## 1. `PLUGIN_API_VERSION`

```ts
// frontend/src/plugin-api/types.ts
export const PLUGIN_API_VERSION = '10' as const;
```

**Backward compatibility**: a plugin declaring `pluginApiVersion` `"1"`…`"9"` still loads. A plugin that uses the additions below MUST declare `"10"`.

---

## 2. `ScorePlayerState.activeNotePitches`

```ts
export interface ScorePlayerState {
  // ...existing fields unchanged...

  /**
   * MIDI pitches currently sounding at the playback position (v10).
   *
   * - Empty when status is 'idle' | 'loading' | 'error', or 'stopped' (→ 'ready').
   * - Reflects the frozen position when status === 'paused'.
   * - Stable reference when contents are unchanged (safe for React deps).
   *
   * Use case: drive a follow-along display (e.g. light up keyboard keys).
   * Pitches only — no coordinates or layout data cross the boundary (Principle VI).
   */
  readonly activeNotePitches: ReadonlySet<number>;
}
```

**Invariants**
- Every value is an integer in `[0, 127]`.
- `activeNotePitches` is a subset of the pitches of the notes currently highlighted by the host at the same tick.
- The field is always present on every `ScorePlayerState` snapshot (never `undefined`).

---

## 3. `PluginScorePlayerContext.getScorePitchRange`

```ts
export interface PluginScorePlayerContext {
  // ...existing members unchanged...

  /**
   * Feature 104 (v10): lowest and highest MIDI pitch across the loaded score,
   * or null if no score is loaded.
   *
   * Use case: size an on-screen keyboard to the piece's real range so most
   * pieces fit without scrolling (pass to VirtualKeyboard.fitMidiRange).
   */
  getScorePitchRange(): { readonly minMidi: number; readonly maxMidi: number } | null;
}
```

---

## 4. `PluginContext.components.VirtualKeyboard`

```ts
export interface PluginContext {
  readonly components: {
    // ...existing components unchanged...
    /**
     * Host-provided reusable on-screen piano keyboard (v10).
     * Embeds the single shared keyboard implementation; plugins MUST use this
     * instead of copying keyboard code.
     */
    readonly VirtualKeyboard: ComponentType<PluginVirtualKeyboardProps>;
  };
}
```

---

## 5. `PluginVirtualKeyboardProps`

See `virtual-keyboard-component.md` for the full prop contract and behaviour.

**Summary**

```ts
export interface PluginVirtualKeyboardProps {
  readonly activeMidiNotes?: ReadonlySet<number>;
  readonly playNote?: (event: PluginNoteEvent) => void;
  readonly onKeyDown?: (midiNote: number, timestamp: number) => void;
  readonly onKeyUp?: (midiNote: number, attackedAt: number) => void;
  readonly initialOctaveShift?: number;
  readonly fitMidiRange?: { readonly min: number; readonly max: number };
  readonly className?: string;
}
```

---

## 6. Versioning policy applied

| Change | Kind | Version impact |
|--------|------|----------------|
| `ScorePlayerState.activeNotePitches` | Additive field | Requires bump (new public data shape) |
| `PluginContext.components.VirtualKeyboard` | Additive member + component | Requires bump (new host component) |
| `PluginScorePlayerContext.getScorePitchRange` | Additive method | Requires bump (new method) |
| `PluginVirtualKeyboardProps` | New exported type | Requires bump (new type) |

Result: `9 → 10`.

---

## 7. Compatibility test expectations

- `frontend/src/plugin-api/plugin-api.test.ts` asserts `PLUGIN_API_VERSION === '10'`.
- A plugin declaring `"9"` validates successfully against a `"10"` host.
- A plugin declaring `"11"` is rejected by the importer (unchanged rule).
