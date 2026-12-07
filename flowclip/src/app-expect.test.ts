/**
 * Telling the app on a port from anything else answering there: the marker matching
 * that `--check` and the dev server's identity guard share.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeExpect, matchesExpect, titleOf } from './app-expect.ts';

test('titleOf reads the served page title, whitespace collapsed', () => {
  assert.equal(titleOf('<html><head><title> DemoClip </title></head></html>'), 'DemoClip');
  assert.equal(titleOf('<title>\n  Graditone\n  Learn\n</title>'), 'Graditone Learn');
  assert.equal(titleOf('<html><body>no title</body></html>'), '');
});

test('a title marker matches case-insensitively, and only by substring', () => {
  const seen = { title: 'Graditone — Learn Music', html: '<div id="root"></div>' };
  assert.ok(matchesExpect({ title: 'graditone' }, seen));
  assert.ok(!matchesExpect({ title: 'DemoClip' }, seen));
});

test('a contains marker reads the HTML, not the title', () => {
  const seen = { title: 'Some App', html: '<div id="app"></div>' };
  assert.ok(matchesExpect({ contains: 'id="app"' }, seen));
  assert.ok(!matchesExpect({ contains: 'id="root"' }, seen));
});

test('every declared marker must match', () => {
  const seen = { title: 'DemoClip', html: '<title>DemoClip</title>' };
  assert.ok(matchesExpect({ title: 'DemoClip', contains: 'DemoClip' }, seen));
  assert.ok(!matchesExpect({ title: 'DemoClip', contains: 'nope' }, seen));
});

test('the marker reads as a sentence, for a failure message', () => {
  assert.equal(describeExpect({ title: 'DemoClip' }), '<title> containing "DemoClip"');
  assert.equal(
    describeExpect({ title: 'a', contains: 'b', selector: '#x' }),
    '<title> containing "a" and HTML containing "b" and a "#x" element',
  );
});
