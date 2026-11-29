/**
 * A finished clip has to be a movie a person can scrub. DemoClip's export is
 * variable-rate — measured on the first real clip: `r_frame_rate=30/1` against
 * `avg_frame_rate=38592000/1521043`, with 610 frames at 25 fps and 59 at 30 fps in
 * one file — and QuickTime plays such a movie while showing **no time** and refusing
 * to scrub. This is the decision that catches it, tested with those real values.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsConstantFrameRate, targetFrameRate } from './postprocess.ts';

test('the real DemoClip export is recognised as variable-rate', () => {
  assert.equal(needsConstantFrameRate({ nominal: '30/1', average: '38592000/1521043' }), true);
});

test('a movie whose frames share one duration is left alone', () => {
  assert.equal(needsConstantFrameRate({ nominal: '25/1', average: '25/1' }), false);
  assert.equal(needsConstantFrameRate({ nominal: '30/1', average: '30/1' }), false);
});

test('rates that cannot be read are not treated as variable-rate', () => {
  assert.equal(needsConstantFrameRate({ nominal: '0/0', average: '0/0' }), false);
  assert.equal(needsConstantFrameRate({ nominal: 'N/A', average: '25/1' }), false);
  assert.equal(needsConstantFrameRate({ nominal: '30', average: '30/1' }), false);
});

test('an implausible declared rate falls back to the measured one', () => {
  // Train's clip declared 150 fps while its frames average 25; encoding at the
  // declaration would have tripled the file for no gain.
  assert.equal(targetFrameRate({ nominal: '150/1', average: '25/1' }), 25);
  assert.equal(targetFrameRate({ nominal: '30/1', average: '38592000/1521043' }), 30);
  assert.equal(targetFrameRate({ nominal: 'N/A', average: '25/1' }), 25);
  assert.equal(targetFrameRate({ nominal: '0/0', average: '0/0' }), 30);
});
