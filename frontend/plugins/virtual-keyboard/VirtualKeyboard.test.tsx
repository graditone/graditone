/**
 * VirtualKeyboard plugin view tests — Feature 030 / Feature 104
 *
 * Feature 104 moved the keyboard itself into the shared host component
 * (`context.components.VirtualKeyboard`). These tests verify that this view
 * *composes* the shared keyboard correctly — passing `playNote`, `onKeyDown`
 * and `onKeyUp` through — and keeps its own chrome (title, staff, Clear).
 *
 * Keyboard layout / pressed-state / touch-guard behaviour is covered by the
 * shared module's own suite: src/components/VirtualKeyboard/VirtualKeyboard.test.tsx.
 *
 * Constitution Principle V: written before the composition change is relied on.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { VirtualKeyboard } from './VirtualKeyboard';
import type {
  PluginContext,
  PluginManifest,
  PluginStaffViewerProps,
  PluginVirtualKeyboardProps,
} from '../../src/plugin-api/index';
import { LocaleProvider } from '../../src/i18n/index';

const makeManifest = (): PluginManifest => ({
  id: 'virtual-keyboard',
  name: 'Virtual Keyboard',
  version: '1.0.0',
  pluginApiVersion: '10',
  entryPoint: 'index.js',
  origin: 'builtin',
});

/** Test double for the shared keyboard — exposes handles that drive its props. */
let lastKeyboardProps: PluginVirtualKeyboardProps | null = null;

function MockVirtualKeyboard(props: PluginVirtualKeyboardProps) {
  lastKeyboardProps = props;
  return (
    <div data-testid="mock-virtual-keyboard">
      <button
        type="button"
        data-testid="vk-c4"
        onMouseDown={() => {
          const ts = Date.now();
          props.playNote?.({ midiNote: 60, timestamp: ts, type: 'attack' });
          props.onKeyDown?.(60, ts);
        }}
        onMouseUp={() => {
          props.playNote?.({ midiNote: 60, timestamp: Date.now(), type: 'release' });
          props.onKeyUp?.(60, Date.now());
        }}
      >
        C4
      </button>
    </div>
  );
}

function makeContext(emitNote = vi.fn(), playNote = vi.fn()): PluginContext {
  return {
    emitNote,
    playNote,
    manifest: makeManifest(),
    midi: { subscribe: () => () => {} },
    components: {
      // Renders data-note-count so tests can inspect when notes are committed.
      StaffViewer: ({ notes }: PluginStaffViewerProps) => (
        <div data-testid="mock-staff-viewer" data-note-count={String(notes.length)} />
      ),
      VirtualKeyboard: MockVirtualKeyboard,
    },
  } as unknown as PluginContext;
}

/** Provide LocaleProvider for tests */
function TestWrapper({ children }: { children: React.ReactNode }) {
  return <LocaleProvider locale="en">{children}</LocaleProvider>;
}

describe('VirtualKeyboard plugin view', () => {
  let emitNote: ReturnType<typeof vi.fn>;
  let playNote: ReturnType<typeof vi.fn>;
  let context: PluginContext;

  beforeEach(() => {
    emitNote = vi.fn();
    playNote = vi.fn();
    context = makeContext(emitNote, playNote);
    lastKeyboardProps = null;
  });

  describe('composition', () => {
    it('renders the shared keyboard via the plugin API', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      expect(screen.getByTestId('mock-virtual-keyboard')).toBeDefined();
      expect(lastKeyboardProps).not.toBeNull();
    });

    it('passes context.playNote, onKeyDown and onKeyUp to the shared keyboard', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      expect(lastKeyboardProps!.playNote).toBe(context.playNote);
      expect(typeof lastKeyboardProps!.onKeyDown).toBe('function');
      expect(typeof lastKeyboardProps!.onKeyUp).toBe('function');
    });

    it('renders the StaffViewer via the plugin API', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      expect(screen.getByTestId('mock-staff-viewer')).toBeDefined();
    });
  });

  describe('key interactions', () => {
    it('emits a note to the host when a key is pressed', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      fireEvent.mouseDown(screen.getByTestId('vk-c4'));
      expect(emitNote).toHaveBeenCalledTimes(1);
      expect(emitNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60 }));
    });

    it('plays audio through the shared keyboard (attack on press, release on release)', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      const key = screen.getByTestId('vk-c4');
      fireEvent.mouseDown(key);
      expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'attack' }));
      fireEvent.mouseUp(key);
      expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'release' }));
    });

    it('emits a PluginNoteEvent with midiNote and timestamp', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      const before = Date.now();
      fireEvent.mouseDown(screen.getByTestId('vk-c4'));
      const after = Date.now();

      const event = emitNote.mock.calls[0][0];
      expect(typeof event.midiNote).toBe('number');
      expect(event.timestamp).toBeGreaterThanOrEqual(before);
      expect(event.timestamp).toBeLessThanOrEqual(after);
    });
  });

  describe('note timing and duration', () => {
    it('does NOT add a note to StaffViewer on press — only on release', async () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      const viewer = screen.getByTestId('mock-staff-viewer');
      const key = screen.getByTestId('vk-c4');

      expect(viewer.getAttribute('data-note-count')).toBe('0');
      await act(async () => { fireEvent.mouseDown(key); });
      expect(viewer.getAttribute('data-note-count')).toBe('0');

      await act(async () => { fireEvent.mouseUp(key); });
      expect(viewer.getAttribute('data-note-count')).toBe('1');
    });

    it('sets durationMs on the committed note', async () => {
      let capturedNotes: import('../../src/plugin-api/index').PluginNoteEvent[] = [];
      const capturingContext = {
        ...context,
        components: {
          StaffViewer: ({ notes }: PluginStaffViewerProps) => {
            capturedNotes = [...notes];
            return <div data-testid="mock-staff-viewer" />;
          },
          VirtualKeyboard: MockVirtualKeyboard,
        },
      } as unknown as PluginContext;

      render(<VirtualKeyboard context={capturingContext} />, { wrapper: TestWrapper });
      const key = screen.getByTestId('vk-c4');

      await act(async () => { fireEvent.mouseDown(key); });
      await act(async () => { fireEvent.mouseUp(key); });

      expect(capturedNotes).toHaveLength(1);
      expect(capturedNotes[0].midiNote).toBe(60);
      expect(typeof capturedNotes[0].durationMs).toBe('number');
      expect(capturedNotes[0].durationMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('clear button', () => {
    it('renders a "Clear" button', () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      expect(screen.getByRole('button', { name: /clear/i })).toBeTruthy();
    });

    it('clicking Clear empties all notes from the StaffViewer', async () => {
      render(<VirtualKeyboard context={context} />, { wrapper: TestWrapper });
      const viewer = screen.getByTestId('mock-staff-viewer');
      const key = screen.getByTestId('vk-c4');

      await act(async () => { fireEvent.mouseDown(key); });
      await act(async () => { fireEvent.mouseUp(key); });
      expect(viewer.getAttribute('data-note-count')).toBe('1');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /clear/i }));
      });
      expect(viewer.getAttribute('data-note-count')).toBe('0');
    });
  });
});
