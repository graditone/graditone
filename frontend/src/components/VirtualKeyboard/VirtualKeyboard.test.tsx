/**
 * VirtualKeyboard (shared module) tests — Feature 104
 *
 * Covers the component contract in
 * specs/104-play-virtual-keyboard/contracts/virtual-keyboard-component.md
 * (steps C-1…C-10).
 *
 * Constitution Principle V: these tests exist before the behaviour is relied on.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act, screen } from '@testing-library/react';
import { VirtualKeyboard } from './VirtualKeyboard';
import type { PluginNoteEvent } from '../../plugin-api/types';
import { LocaleProvider } from '../../i18n/index';

function TestWrapper({ children }: { children: React.ReactNode }) {
  return <LocaleProvider locale="en">{children}</LocaleProvider>;
}

describe('VirtualKeyboard (shared module)', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('C-1: renders the full 88-key layout (52 white, 36 black)', () => {
    render(<VirtualKeyboard />, { wrapper: TestWrapper });
    expect(document.querySelectorAll('.vkeyboard__key--white')).toHaveLength(52);
    expect(document.querySelectorAll('.vkeyboard__key--black')).toHaveLength(36);
    // Range endpoints present.
    expect(document.querySelector('[data-midi="21"]')).not.toBeNull(); // A0
    expect(document.querySelector('[data-midi="108"]')).not.toBeNull(); // C8
  });

  it('C-2/C-5: mouse press shows pressed state and plays an attack; release clears', () => {
    const playNote = vi.fn();
    render(<VirtualKeyboard playNote={playNote} />, { wrapper: TestWrapper });
    const c4 = document.querySelector('[data-midi="60"]') as HTMLElement;
    expect(c4.classList.contains('vkeyboard__key--pressed')).toBe(false);

    fireEvent.mouseDown(c4);
    expect(c4.classList.contains('vkeyboard__key--pressed')).toBe(true);
    expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'attack' }));

    fireEvent.mouseUp(c4);
    expect(c4.classList.contains('vkeyboard__key--pressed')).toBe(false);
    expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'release' }));
  });

  it('C-3/C-4: activeMidiNotes renders those keys pressed with no interaction', () => {
    const { rerender } = render(
      <VirtualKeyboard activeMidiNotes={new Set([60, 64, 67])} />,
      { wrapper: TestWrapper },
    );
    for (const midi of [60, 64, 67]) {
      expect(document.querySelector(`[data-midi="${midi}"]`)!.classList.contains('vkeyboard__key--pressed')).toBe(true);
    }
    expect(document.querySelector('[data-midi="62"]')!.classList.contains('vkeyboard__key--pressed')).toBe(false);

    rerender(<VirtualKeyboard activeMidiNotes={new Set()} />);
    for (const midi of [60, 64, 67]) {
      expect(document.querySelector(`[data-midi="${midi}"]`)!.classList.contains('vkeyboard__key--pressed')).toBe(false);
    }
  });

  it('C-3: ignores out-of-range activeMidiNotes values', () => {
    render(<VirtualKeyboard activeMidiNotes={new Set([-5, 200])} />, { wrapper: TestWrapper });
    expect(document.querySelectorAll('.vkeyboard__key--pressed')).toHaveLength(0);
  });

  it('C-6: calls onKeyDown / onKeyUp with the correct MIDI note and timestamps', () => {
    const onKeyDown = vi.fn();
    const onKeyUp = vi.fn();
    render(<VirtualKeyboard onKeyDown={onKeyDown} onKeyUp={onKeyUp} />, { wrapper: TestWrapper });
    const c4 = document.querySelector('[data-midi="60"]') as HTMLElement;

    const before = Date.now();
    fireEvent.mouseDown(c4);
    const after = Date.now();
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    const [midi, ts] = onKeyDown.mock.calls[0];
    expect(midi).toBe(60);
    expect(ts).toBeGreaterThanOrEqual(before);
    expect(ts).toBeLessThanOrEqual(after);

    fireEvent.mouseUp(c4);
    expect(onKeyUp).toHaveBeenCalledTimes(1);
    expect(onKeyUp.mock.calls[0][0]).toBe(60);
    expect(typeof onKeyUp.mock.calls[0][1]).toBe('number');
  });

  it('C-2: touch press/release works and is not double-fired by synthesised mouse events', () => {
    const playNote = vi.fn();
    render(<VirtualKeyboard playNote={playNote} />, { wrapper: TestWrapper });
    const c4 = document.querySelector('[data-midi="60"]') as HTMLElement;

    fireEvent.touchStart(c4, { touches: [{ identifier: 1 }] });
    fireEvent.mouseDown(c4); // browser-synthesised, within the 500 ms guard
    expect(playNote).toHaveBeenCalledTimes(1);
    expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'attack' }));
  });

  it('C-7: octave controls shift the visible range', () => {
    render(<VirtualKeyboard />, { wrapper: TestWrapper });
    const label = () => document.querySelector('[data-testid="vkeyboard-range-label"]')!.textContent;
    expect(label()).toBe('C3–C5');

    fireEvent.click(document.querySelector('[data-testid="vkeyboard-octave-down"]')!);
    expect(label()).toBe('C2–C4');

    fireEvent.click(document.querySelector('[data-testid="vkeyboard-octave-up"]')!);
    fireEvent.click(document.querySelector('[data-testid="vkeyboard-octave-up"]')!);
    expect(label()).toBe('C4–C6');
  });

  it('C-9: releases held keys on unmount (no stuck audio)', () => {
    const playNote = vi.fn();
    const { unmount } = render(<VirtualKeyboard playNote={playNote} />, { wrapper: TestWrapper });
    const c4 = document.querySelector('[data-midi="60"]') as HTMLElement;
    fireEvent.mouseDown(c4);

    playNote.mockClear();
    act(() => { unmount(); });
    expect(playNote).toHaveBeenCalledWith(expect.objectContaining({ midiNote: 60, type: 'release' }));
  });

  it('C-5: playNote is optional (component renders without it)', () => {
    const onKeyDown = vi.fn<(midi: number, ts: number) => void>();
    render(<VirtualKeyboard onKeyDown={onKeyDown} />, { wrapper: TestWrapper });
    const c4 = document.querySelector('[data-midi="60"]') as HTMLElement;
    expect(() => fireEvent.mouseDown(c4)).not.toThrow();
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('applies a host className to the root', () => {
    render(<VirtualKeyboard className="my-host-class" />, { wrapper: TestWrapper });
    expect(document.querySelector('.vkeyboard.my-host-class')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Fit mode (Feature 104): size the keyboard to a score's pitch range
// ---------------------------------------------------------------------------

describe('VirtualKeyboard — fitMidiRange', () => {
  it('renders only the whole octaves covering the range', () => {
    render(<VirtualKeyboard fitMidiRange={{ min: 48, max: 60 }} />, { wrapper: TestWrapper });
    const kb = screen.getByTestId('vkeyboard-keyboard');
    // C3 (48) … C4 (60) → 8 white keys.
    expect(kb.getAttribute('data-white-count')).toBe('8');
    expect(document.querySelector('[data-midi="48"]')).not.toBeNull();
    expect(document.querySelector('[data-midi="60"]')).not.toBeNull();
    // Notes outside the range are not rendered.
    expect(document.querySelector('[data-midi="47"]')).toBeNull();
    expect(document.querySelector('[data-midi="108"]')).toBeNull();
  });

  it('reports the fitted range in the range label', () => {
    render(<VirtualKeyboard fitMidiRange={{ min: 48, max: 72 }} />, { wrapper: TestWrapper });
    expect(screen.getByTestId('vkeyboard-range-label').textContent).toBe('C3–C5');
  });

  it('scales key width to the available width (down to the minimum)', () => {
    const orig = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() { return 900; },
    });
    try {
      render(<VirtualKeyboard fitMidiRange={{ min: 21, max: 108 }} />, { wrapper: TestWrapper });
      const kb = screen.getByTestId('vkeyboard-keyboard');
      const keyWidth = Number(kb.getAttribute('data-key-width'));
      // 900 / 52 whites ≈ 17.3 px — narrower than the default 44, not below 16.
      expect(keyWidth).toBeLessThan(44);
      expect(keyWidth).toBeGreaterThanOrEqual(16);
    } finally {
      if (orig) Object.defineProperty(HTMLElement.prototype, 'clientWidth', orig);
    }
  });

  it('keeps pressed-highlight behaviour in fit mode', () => {
    const playNote = vi.fn();
    render(
      <VirtualKeyboard fitMidiRange={{ min: 48, max: 60 }} activeMidiNotes={new Set([55])} playNote={playNote} />,
      { wrapper: TestWrapper },
    );
    expect(document.querySelector('[data-midi="55"]')!.classList.contains('vkeyboard__key--pressed')).toBe(true);
  });
});
