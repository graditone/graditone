/**
 * The estimate the runner prints, pinned to the measurements it was calibrated on: the
 * first real clip of `play-a-score` — 21.5 s of holds, four clicks — came out at 26.3 s
 * of footage and a 31.3 s run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTION_SECONDS, batchSeconds, clipSeconds, formatDuration, runSeconds } from './estimate.ts';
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
