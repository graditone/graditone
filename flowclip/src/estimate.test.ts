/**
 * The estimate the runner prints, pinned to the measurements it was calibrated on: the
 * first real clip of `play-a-score` — 21.5 s of holds, four clicks — came out at 26.3 s
 * of footage and a 31.3 s run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_SECONDS,
  batchSeconds,
  clipSeconds,
  formatDuration,
  progressLine,
  runSeconds,
} from './estimate.ts';
import type { Flow } from './types.ts';

const flow = (steps: Flow['steps']): Flow => ({ id: 'x', title: 'x', steps });

test('the footage is the holds plus a cost per action, matching the measured clip', () => {
  const f = flow([
    { action: 'hold', hold: 1400 },
    { action: 'click', selector: 'a', hold: 800 },
    { action: 'click', selector: 'b', hold: 400 },
    { action: 'click', selector: 'c', hold: 3400 },
    { action: 'hold', hold: 14000 },
    { action: 'click', selector: 'd', hold: 1500 },
  ]);
  assert.equal(clipSeconds(f), 21.5 + 4 * ACTION_SECONDS);
  assert.equal(runSeconds(f), 21.5 + 4 * ACTION_SECONDS + 5);
  assert.ok(Math.abs(clipSeconds(f) - 26.3) < 0.5, 'within half a second of the real clip');
});

test('a flow with neither holds nor actions costs only the pipeline', () => {
  assert.equal(clipSeconds(flow([])), 0);
  assert.equal(runSeconds(flow([])), 5);
});

test('a wait or a hold is not counted as an action', () => {
  const f = flow([
    { action: 'waitFor', selector: 'a' },
    { action: 'waitForFunction', script: 'true' },
    { action: 'hold', hold: 2000 },
  ]);
  assert.equal(clipSeconds(f), 2, '2 s of holds and no action cost');
});

test('durations read as a person would say them', () => {
  assert.equal(formatDuration(0), '0 s');
  assert.equal(formatDuration(31.3), '31 s');
  assert.equal(formatDuration(59.6), '1 min');
  assert.equal(formatDuration(200), '3 min 20 s');
  assert.equal(formatDuration(600), '10 min');
  assert.equal(formatDuration(3720), '1 h 2 min');
  assert.equal(formatDuration(-4), '0 s');
});

test('a batch adds the demos up', () => {
  const f = flow([{ action: 'hold', hold: 20_000 }]);
  assert.equal(batchSeconds([f, f]), 2 * (20 + 5));
});

const cells = (line: string): { filled: number; empty: number } => ({
  filled: (line.match(/█/g) ?? []).length,
  empty: (line.match(/░/g) ?? []).length,
});

test('the progress line shows a bar, a percentage and the step count', () => {
  const half = progressLine({ done: 5, total: 9, elapsedSec: 16, expectedSec: 32, width: 100 });
  const { filled, empty } = cells(half);
  assert.ok(Math.abs(filled / (filled + empty) - 0.5) < 0.06, `about half filled (${filled}/${filled + empty})`);
  assert.ok(half.includes('50%'), 'and it says so');
  assert.ok(half.includes('step 5/9'), 'with the step count');
  assert.ok(half.includes('about 16 s left'), 'and the time left');
});

test('an overrun is clamped at 100%', () => {
  const over = progressLine({ done: 9, total: 9, elapsedSec: 90, expectedSec: 30, width: 100 });
  assert.ok(over.includes('100%'));
  assert.equal(cells(over).empty, 0, 'nothing left empty');
  assert.ok(over.includes('about 0 s left'));
});

test('a narrow terminal drops the bar rather than wrapping the line', () => {
  const narrow = progressLine({ done: 1, total: 9, elapsedSec: 2, expectedSec: 31, width: 24 });
  assert.equal(cells(narrow).filled + cells(narrow).empty, 0, 'no bar');
  assert.ok(narrow.includes('step 1/9'), 'the text survives');
});

test('an unknown estimate gives 0% rather than a division by zero', () => {
  const none = progressLine({ done: 1, total: 2, elapsedSec: 3, expectedSec: 0, width: 100 });
  assert.ok(none.includes('0%'));
});

test('the line never reaches the last column, at any width', () => {
  // The invariant behind "only one line": a line that wraps cannot be rewritten in
  // place, so every update would leave another line behind. This caught an off-by-one
  // that made the line exactly one character too wide.
  for (let width = 8; width <= 200; width += 1) {
    for (const elapsedSec of [0, 4, 16, 31, 90]) {
      const line = progressLine({ done: 3, total: 9, elapsedSec, expectedSec: 31, width });
      assert.ok(line.length <= width, `width ${width}: "${line}" is ${line.length} characters`);
    }
  }
});

test('the widest bar that fits is used, and it degrades in steps', () => {
  const at = (width: number): string =>
    progressLine({ done: 3, total: 9, elapsedSec: 8, expectedSec: 32, width });
  assert.ok(cells(at(120)).filled + cells(at(120)).empty >= 40, 'capped at 40 cells when there is room');
  assert.ok(at(80).includes('about 24 s left'), 'full text at 80');
  assert.ok(cells(at(40)).filled + cells(at(40)).empty < 8, 'no bar when it will not fit');
  assert.ok(at(40).includes('step 3/9'), 'the counters survive');
  assert.ok(!at(18).includes('step'), 'and give way last');
});
