/**
 * VirtualKeyboard plugin view — Feature 030 / Feature 104
 *
 * Composes the shared reusable keyboard (`context.components.VirtualKeyboard`)
 * with this view's own chrome: a title, a notation staff, and a Clear button.
 *
 * The keyboard itself is defined once (Feature 104) and reached through the
 * Plugin API — this view does not reimplement keyboard layout or interaction.
 *
 * Constitution Principle VI: this view emits ONLY note data via the Plugin API;
 * it performs no coordinate or layout calculations.
 */

import { useState, useCallback, useMemo, useRef } from 'react';
import type { PluginContext, PluginNoteEvent } from '../../src/plugin-api/index';
import './VirtualKeyboard.css';
import { useTranslation } from '../../src/i18n';

// Default BPM used for Rust layout engine tick conversion on the free-play staff.
const DEFAULT_BPM = 120;

// Maximum displayed notes before oldest are dropped from the on-screen list.
const MAX_DISPLAYED_NOTES = 20;

export interface VirtualKeyboardProps {
  context: PluginContext;
}

export function VirtualKeyboard({ context }: VirtualKeyboardProps) {
  const { t } = useTranslation();
  // Played notes as PluginNoteEvents — fed to the staff viewer.
  // Notes are appended on key-release so durationMs is always known.
  const [playedNotes, setPlayedNotes] = useState<PluginNoteEvent[]>([]);
  // The MIDI note most recently committed to the staff (set on each key release).
  const [lastReleasedMidi, setLastReleasedMidi] = useState<number | null>(null);

  // Shared, reusable keyboard — audio + layout + pressed state live there.
  const Keyboard = context.components.VirtualKeyboard;

  // Attack timestamps: midiNote → timestamp, for duration calculation on release.
  const attackTimestamps = useRef<Map<number, number>>(new Map());

  // Timestamp of the first played note — origin for WASM tick conversion.
  const timestampOffset = useMemo(() => {
    const first = playedNotes.find(e => !e.type || e.type === 'attack');
    return first ? first.timestamp : 0;
  }, [playedNotes]);

  // Index of the most recently released note for WASM-path highlighting.
  const highlightedNoteIndex = useMemo(() => {
    const count = playedNotes.filter(e => !e.type || e.type === 'attack').length;
    return count > 0 ? count - 1 : undefined;
  }, [playedNotes]);

  // --------------------------------------------------------------------------
  // Key event observation (audio is handled by the shared keyboard via playNote)
  // --------------------------------------------------------------------------

  const handleKeyDown = useCallback((midiNote: number, timestamp: number) => {
    attackTimestamps.current.set(midiNote, timestamp);
    // Note data to the WASM layout pipeline (staff rendering).
    context.emitNote({ midiNote, timestamp });
  }, [context]);

  const handleKeyUp = useCallback((midiNote: number, attackedAt: number) => {
    attackTimestamps.current.delete(midiNote);
    const durationMs = Date.now() - attackedAt;

    setLastReleasedMidi(midiNote);
    setPlayedNotes(prev => {
      const event: PluginNoteEvent = { midiNote, timestamp: attackedAt, durationMs };
      const next = [...prev, event];
      return next.length > MAX_DISPLAYED_NOTES ? next.slice(-MAX_DISPLAYED_NOTES) : next;
    });
  }, []);

  return (
    <div className="virtual-keyboard">
      <h2 className="virtual-keyboard__title">{t('vkeyboard.title')}</h2>

      {/* Staff header: title + clear button */}
      <div className="virtual-keyboard__staff-header">
        <span className="virtual-keyboard__staff-label">{t('vkeyboard.staff')}</span>
        <button
          className="virtual-keyboard__clear-btn"
          onClick={() => setPlayedNotes([])}
          aria-label={t('vkeyboard.clear_aria')}
        >
          {t('vkeyboard.clear')}
        </button>
      </div>

      {/* Staff view — shows played notes as notation above the keyboard */}
      {/* onContextMenu suppresses the iOS/Android long-press OS menu on the SVG */}
      <div
        className="virtual-keyboard__staff-area"
        onContextMenu={e => e.preventDefault()}
      >
        <context.components.StaffViewer
          notes={playedNotes}
          highlightedNotes={lastReleasedMidi !== null ? [lastReleasedMidi] : []}
          highlightedNoteIndex={highlightedNoteIndex}
          clef="Treble"
          bpm={DEFAULT_BPM}
          timestampOffset={timestampOffset}
          autoScroll
        />
      </div>

      {/* Shared reusable keyboard (Feature 104) */}
      <Keyboard
        playNote={context.playNote}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
      />
    </div>
  );
}
