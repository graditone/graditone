/**
 * VirtualKeyboard — reusable on-screen piano keyboard (Feature 104)
 *
 * The single keyboard implementation for the whole app. Plugins reach it through
 * `context.components.VirtualKeyboard`; they never copy keyboard code.
 *
 * Responsibilities:
 *   - Render a piano keyboard. By default the full 88 keys (A0 MIDI 21 … C8
 *     MIDI 108) at a fixed key width, scrollable. When `fitMidiRange` is given,
 *     render only the whole octaves covering that range and scale the key width
 *     to fit the available space (down to a minimum), so most scores fit without
 *     scrolling.
 *   - Highlight keys the user holds (pressed state) and keys supplied externally
 *     via `activeMidiNotes` (e.g. the notes currently sounding in a score).
 *   - Route audio through the optional `playNote` callback (host owns the engine).
 *   - Report key events through optional `onKeyDown` / `onKeyUp` callbacks.
 *   - Provide ◀/▶ octave navigation and auto-follow the sounding range.
 *
 * Constitution Principle VI: this component emits ONLY MIDI integers. It performs
 * no score-layout or coordinate calculations — key placement is static instrument
 * geometry (which key is which MIDI note), never music layout.
 */

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import type { PluginVirtualKeyboardProps } from '../../plugin-api/types';
import { useTranslation } from '../../i18n';
import './VirtualKeyboard.css';

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

/** Standard 88-key piano: A0 (MIDI 21) → C8 (MIDI 108). */
const PIANO_FIRST_MIDI = 21;
const PIANO_LAST_MIDI = 108;

/** Fixed white-key width in the default (scrollable) mode — 44 px touch target. */
const DEFAULT_WHITE_KEY_WIDTH = 44;

/** Clamp for the white-key width when fitting a range to the available width. */
const MIN_WHITE_KEY_WIDTH = 16;
const MAX_WHITE_KEY_WIDTH = 44;

/** Semitones that are black keys within any octave. */
const BLACK_SEMITONE_SET = new Set([1, 3, 6, 8, 10]);

/** Milliseconds after a touch during which synthesised mouse events are ignored. */
const TOUCH_GUARD_MS = 500;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiLabel(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/** A single rendered key, with its index resolved within the visible range. */
interface VisibleKey {
  midi: number;
  isBlack: boolean;
  label: string;
  /** White keys: 0-based index within the visible whites. */
  localWhiteIndex?: number;
  /** Black keys: 0-based index of the visible white key immediately to the left. */
  localWhiteBefore?: number;
}

/**
 * Build the keys within [firstMidi, lastMidi], resolving black-key positions to
 * the visible white keys. Ranges are always snapped to whole octaves (C…B) by
 * the caller, so the first key is a white C and every black key has a preceding
 * white key in range.
 */
function buildVisibleKeys(firstMidi: number, lastMidi: number): { white: VisibleKey[]; black: VisibleKey[] } {
  const white: VisibleKey[] = [];
  const black: VisibleKey[] = [];
  for (let midi = firstMidi; midi <= lastMidi; midi++) {
    const semitone = ((midi % 12) + 12) % 12;
    const label = midiLabel(midi);
    if (BLACK_SEMITONE_SET.has(semitone)) {
      black.push({ midi, isBlack: true, label, localWhiteBefore: white.length - 1 });
    } else {
      white.push({ midi, isBlack: false, label, localWhiteIndex: white.length });
    }
  }
  return { white, black };
}

// C4 (MIDI 60) sits at white index 23 of the 88-key piano; one octave is 7 whites.
const C4_LEFT_PX = 23 * DEFAULT_WHITE_KEY_WIDTH;
const OCTAVE_PX = 7 * DEFAULT_WHITE_KEY_WIDTH;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function VirtualKeyboard({
  activeMidiNotes,
  playNote,
  onKeyDown,
  onKeyUp,
  initialOctaveShift = 0,
  fitMidiRange,
  className,
}: PluginVirtualKeyboardProps) {
  const { t } = useTranslation();

  // Octave scroll/shift offset (in octaves) relative to the base range.
  const [octaveShift, setOctaveShift] = useState(initialOctaveShift);
  const [containerWidth, setContainerWidth] = useState(0);

  // Keys currently held by the user (visual highlight).
  const [pressedKeys, setPressedKeys] = useState<Set<number>>(new Set());
  const pressedKeysRef = useRef<Set<number>>(new Set());
  useEffect(() => { pressedKeysRef.current = pressedKeys; }, [pressedKeys]);

  // Attack timestamps: midiNote → Date.now() at press time.
  const attackTimestamps = useRef<Map<number, number>>(new Map());

  // Touch/mouse dual-source guard.
  const lastTouchTimeRef = useRef<number>(0);
  const isMouseHeldRef = useRef(false);

  // Scroll container ref (auto-follow + ResizeObserver).
  const scrollRef = useRef<HTMLDivElement>(null);

  // Latest playNote, for the unmount cleanup (which must not capture a stale value).
  const playNoteRef = useRef(playNote);
  useEffect(() => { playNoteRef.current = playNote; }, [playNote]);

  // ─── Visible range ────────────────────────────────────────────────────────

  const range = useMemo(() => {
    if (!fitMidiRange) {
      return { first: PIANO_FIRST_MIDI, last: PIANO_LAST_MIDI };
    }
    // Snap to whole octaves: start on the C at/below the lowest note and end on
    // the B at/above the highest note (or exactly the C when the top is a C).
    const startC = Math.floor(fitMidiRange.min / 12) * 12;
    const endMidi = fitMidiRange.max % 12 === 0
      ? fitMidiRange.max
      : Math.floor(fitMidiRange.max / 12) * 12 + 11;

    const shift = octaveShift * 12;
    const first = clamp(startC + shift, PIANO_FIRST_MIDI, PIANO_LAST_MIDI - 12);
    const last = clamp(endMidi + shift, first, PIANO_LAST_MIDI);
    return { first, last };
  }, [fitMidiRange, octaveShift]);

  const { white, black } = useMemo(
    () => buildVisibleKeys(range.first, range.last),
    [range.first, range.last],
  );
  const whiteCount = white.length;

  // Key width: fixed in default mode; scaled to fit in fit mode (clamped so keys
  // never get unusably small — below the minimum the keyboard scrolls instead).
  const whiteKeyWidth = useMemo(() => {
    if (!fitMidiRange) return DEFAULT_WHITE_KEY_WIDTH;
    if (containerWidth <= 0 || whiteCount === 0) return DEFAULT_WHITE_KEY_WIDTH;
    return clamp(containerWidth / whiteCount, MIN_WHITE_KEY_WIDTH, MAX_WHITE_KEY_WIDTH);
  }, [fitMidiRange, containerWidth, whiteCount]);

  const totalWidth = whiteCount * whiteKeyWidth;

  // Horizontal centre (px) of each visible key — for scroll/auto-follow.
  const centreByMidi = useMemo(() => {
    const map = new Map<number, number>();
    for (const k of white) map.set(k.midi, (k.localWhiteIndex! + 0.5) * whiteKeyWidth);
    for (const k of black) map.set(k.midi, (k.localWhiteBefore! + 1) * whiteKeyWidth);
    return map;
  }, [white, black, whiteKeyWidth]);

  // Union of user-held keys and externally-driven (score) highlights.
  const displayedPressed = useMemo(() => {
    if (!activeMidiNotes || activeMidiNotes.size === 0) return pressedKeys;
    const next = new Set(pressedKeys);
    for (const midi of activeMidiNotes) {
      if (midi >= 0 && midi <= 127) next.add(midi);
    }
    return next;
  }, [pressedKeys, activeMidiNotes]);

  // ─── Measurement ──────────────────────────────────────────────────────────

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxScroll = Math.max(0, totalWidth - containerWidth);

  // Scroll position that centres the current octave window (default mode) or the
  // fitted range (fit mode).
  const scrollCentrePx = useMemo(() => {
    if (!fitMidiRange) return C4_LEFT_PX + octaveShift * OCTAVE_PX;
    const firstCentre = centreByMidi.get(range.first) ?? 0;
    const lastCentre = centreByMidi.get(range.last) ?? totalWidth;
    return (firstCentre + lastCentre) / 2;
  }, [fitMidiRange, octaveShift, centreByMidi, range.first, range.last, totalWidth]);

  // Scroll to centre when the shift/range/width changes. When the keyboard fits,
  // pin to the left (the flex container centres it).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (maxScroll <= 0) {
      el.scrollTo({ left: 0 });
      return;
    }
    const target = clamp(scrollCentrePx - containerWidth / 2, 0, maxScroll);
    el.scrollTo({ left: target, behavior: octaveShift === 0 ? 'instant' : 'smooth' });
  }, [octaveShift, containerWidth, maxScroll, scrollCentrePx]);

  // Auto-follow: when externally-driven highlights change, bring them into view.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || containerWidth === 0 || maxScroll <= 0) return;
    if (!activeMidiNotes || activeMidiNotes.size === 0) return;
    const centres = [...activeMidiNotes]
      .map(m => centreByMidi.get(m))
      .filter((v): v is number => v !== undefined);
    if (centres.length === 0) return;
    const centre = (Math.min(...centres) + Math.max(...centres)) / 2;
    el.scrollTo({ left: clamp(centre - containerWidth / 2, 0, maxScroll), behavior: 'smooth' });
  }, [activeMidiNotes, centreByMidi, containerWidth, maxScroll]);

  // On unmount: release any keys still held (avoids sustained notes after close).
  useEffect(() => {
    return () => {
      const note = playNoteRef.current;
      if (!note) return;
      for (const midi of pressedKeysRef.current) {
        note({ midiNote: midi, timestamp: Date.now(), type: 'release' });
      }
    };
  }, []);

  // Document-level mouseup: reset isMouseHeldRef when released outside the keyboard.
  useEffect(() => {
    const onDocMouseUp = () => { isMouseHeldRef.current = false; };
    document.addEventListener('mouseup', onDocMouseUp);
    return () => document.removeEventListener('mouseup', onDocMouseUp);
  }, []);

  // ---------------------------------------------------------------------------
  // Key down / up handlers (shared by touch and mouse paths)
  // ---------------------------------------------------------------------------

  const handleKeyDown = useCallback((midi: number) => {
    if (pressedKeysRef.current.has(midi)) return; // re-entry guard (slide-play)

    const ts = Date.now();
    attackTimestamps.current.set(midi, ts);

    playNote?.({ midiNote: midi, timestamp: ts, type: 'attack' });
    onKeyDown?.(midi, ts);

    setPressedKeys(prev => {
      if (prev.has(midi)) return prev;
      const next = new Set(prev);
      next.add(midi);
      return next;
    });
  }, [playNote, onKeyDown]);

  const handleKeyUp = useCallback((midi: number) => {
    const attackedAt = attackTimestamps.current.get(midi) ?? Date.now();
    attackTimestamps.current.delete(midi);

    playNote?.({ midiNote: midi, timestamp: Date.now(), type: 'release' });
    onKeyUp?.(midi, attackedAt);

    setPressedKeys(prev => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, [playNote, onKeyUp]);

  // ---------------------------------------------------------------------------
  // Touch handlers
  // ---------------------------------------------------------------------------

  const handleTouchStart = useCallback((e: React.TouchEvent, midi: number) => {
    e.preventDefault();
    lastTouchTimeRef.current = Date.now();
    handleKeyDown(midi);
  }, [handleKeyDown]);

  const handleTouchEnd = useCallback((e: React.TouchEvent, midi: number) => {
    e.preventDefault();
    handleKeyUp(midi);
  }, [handleKeyUp]);

  // ---------------------------------------------------------------------------
  // Mouse handlers (guarded against synthesised events after touch)
  // ---------------------------------------------------------------------------

  const handleMouseDown = useCallback((midi: number) => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_GUARD_MS) return;
    isMouseHeldRef.current = true;
    handleKeyDown(midi);
  }, [handleKeyDown]);

  const handleMouseUp = useCallback((midi: number) => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_GUARD_MS) return;
    isMouseHeldRef.current = false;
    handleKeyUp(midi);
  }, [handleKeyUp]);

  const handleMouseLeave = useCallback((midi: number) => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_GUARD_MS) return;
    if (!isMouseHeldRef.current) return;
    handleKeyUp(midi);
  }, [handleKeyUp]);

  const handleMouseEnter = useCallback((midi: number) => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_GUARD_MS) return;
    if (!isMouseHeldRef.current) return;
    handleKeyDown(midi);
  }, [handleKeyDown]);

  // ---------------------------------------------------------------------------
  // Octave controls
  // ---------------------------------------------------------------------------

  const shiftDown = useCallback(() => setOctaveShift(s => s - 1), []);
  const shiftUp = useCallback(() => setOctaveShift(s => s + 1), []);

  const targetScrollLeft = clamp(scrollCentrePx - containerWidth / 2, 0, maxScroll);
  const atLeftEdge = fitMidiRange ? range.first <= PIANO_FIRST_MIDI : targetScrollLeft <= 0;
  const atRightEdge = fitMidiRange
    ? range.last >= PIANO_LAST_MIDI
    : containerWidth > 0 && targetScrollLeft >= maxScroll;

  const rangeLabel = fitMidiRange
    ? `${midiLabel(range.first)}–${midiLabel(range.last)}`
    : `C${4 + octaveShift - 1}–C${4 + octaveShift + 1}`;

  const rootClassName = `vkeyboard${className ? ` ${className}` : ''}`;

  return (
    <div className={rootClassName} role="group" aria-label={t('vkeyboard.aria')} data-testid="vkeyboard">
      {/* Visually-hidden range label — screen readers + unit tests */}
      <span
        className="vkeyboard__range-label--sr"
        aria-live="polite"
        data-testid="vkeyboard-range-label"
      >
        {rangeLabel}
      </span>

      {/* Octave down */}
      <button
        type="button"
        className="vkeyboard__octave-btn"
        onClick={shiftDown}
        disabled={atLeftEdge}
        aria-label={t('vkeyboard.scroll_left_aria')}
        data-testid="vkeyboard-octave-down"
      >
        ◀
      </button>

      {/* Scrollable keyboard */}
      <div className="vkeyboard__scroll" ref={scrollRef}>
        <div
          className="vkeyboard__keyboard"
          style={{ width: `${totalWidth}px` }}
          data-testid="vkeyboard-keyboard"
          data-key-width={whiteKeyWidth}
          data-white-count={whiteCount}
        >
          {/* White keys (z-index 1) */}
          {white.map(k => (
            <div
              key={k.midi}
              className={`vkeyboard__key vkeyboard__key--white${displayedPressed.has(k.midi) ? ' vkeyboard__key--pressed' : ''}`}
              data-midi={k.midi}
              data-testid={`vkeyboard-key-${k.midi}`}
              style={{ width: `${whiteKeyWidth}px`, minWidth: `${whiteKeyWidth}px` }}
              onMouseDown={() => handleMouseDown(k.midi)}
              onMouseUp={() => handleMouseUp(k.midi)}
              onMouseLeave={() => handleMouseLeave(k.midi)}
              onMouseEnter={() => handleMouseEnter(k.midi)}
              onTouchStart={e => handleTouchStart(e, k.midi)}
              onTouchEnd={e => handleTouchEnd(e, k.midi)}
              onContextMenu={e => e.preventDefault()}
              role="button"
              aria-label={k.label}
              aria-pressed={displayedPressed.has(k.midi)}
            >
              {whiteKeyWidth >= 20 && k.label.startsWith('C') && !k.label.startsWith('C#') ? k.label : ''}
            </div>
          ))}

          {/* Black keys (z-index 2, absolutely positioned) */}
          {black.map(k => (
            <div
              key={k.midi}
              className={`vkeyboard__key vkeyboard__key--black${displayedPressed.has(k.midi) ? ' vkeyboard__key--pressed' : ''}`}
              data-midi={k.midi}
              data-testid={`vkeyboard-key-${k.midi}`}
              style={{ left: `${(k.localWhiteBefore! + 1) * whiteKeyWidth}px`, width: `${Math.round(whiteKeyWidth * 0.6)}px` }}
              onMouseDown={() => handleMouseDown(k.midi)}
              onMouseUp={() => handleMouseUp(k.midi)}
              onMouseLeave={() => handleMouseLeave(k.midi)}
              onMouseEnter={() => handleMouseEnter(k.midi)}
              onTouchStart={e => handleTouchStart(e, k.midi)}
              onTouchEnd={e => handleTouchEnd(e, k.midi)}
              onContextMenu={e => e.preventDefault()}
              role="button"
              aria-label={k.label}
              aria-pressed={displayedPressed.has(k.midi)}
            />
          ))}
        </div>
      </div>

      {/* Octave up */}
      <button
        type="button"
        className="vkeyboard__octave-btn"
        onClick={shiftUp}
        disabled={atRightEdge}
        aria-label={t('vkeyboard.scroll_right_aria')}
        data-testid="vkeyboard-octave-up"
      >
        ▶
      </button>
    </div>
  );
}

export default VirtualKeyboard;
