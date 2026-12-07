/**
 * The runner's argument parsing. Regression cover for the first command the README
 * gives: with no `--lang`, the `langIdx` of `-1` made `i !== langIdx + 1` drop
 * `argv[0]` — so `node src/run.ts play-a-score` matched no demo, and
 * `--handoff play-a-score` silently lost its flag.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from './cli.ts';

test('a bare demo id is kept (the first command in the README)', () => {
  const { ids, flags, lang } = parseArgs(['play-a-score']);
  assert.deepEqual(ids, ['play-a-score']);
  assert.deepEqual([...flags], []);
  assert.equal(lang, 'en');
});

test('--lang takes its value and default is English', () => {
  assert.deepEqual(parseArgs(['play-a-score', '--lang', 'es']).ids, ['play-a-score']);
  assert.equal(parseArgs(['play-a-score', '--lang', 'es']).lang, 'es');
  assert.equal(parseArgs(['play-a-score', '--lang', 'all']).lang, 'all');
  assert.equal(parseArgs(['--all']).lang, 'en');
});

test('a flag before the id does not swallow the id, nor the flag', () => {
  const { ids, flags } = parseArgs(['--handoff', 'play-a-score']);
  assert.deepEqual(ids, ['play-a-score'], 'the id survives');
  assert.ok(flags.has('--handoff'), 'and so does the flag');
});

test('several ids and flags', () => {
  const { ids, flags } = parseArgs(['a', 'b', '--all', '--handoff']);
  assert.deepEqual(ids, ['a', 'b']);
  assert.ok(flags.has('--all'));
  assert.ok(flags.has('--handoff'));
});

test('--lang is not mistaken for a demo id', () => {
  const { ids } = parseArgs(['--lang', 'es', 'play-a-score']);
  assert.deepEqual(ids, ['play-a-score'], '"es" is the flag value, not an id');
});

test('an unknown language is refused', () => {
  assert.throws(() => parseArgs(['--lang', 'fr']), /--lang must be en, es or all/);
  assert.throws(() => parseArgs(['play-a-score', '--lang']), /--lang must be en, es or all/);
});

test('--config takes its path without swallowing the demo id', () => {
  const { ids, config } = parseArgs(['--config', 'projects/democlip/demo.config.ts', 'play-a-score']);
  assert.equal(config, 'projects/democlip/demo.config.ts');
  assert.deepEqual(ids, ['play-a-score']);
  assert.throws(() => parseArgs(['--config']), /--config needs a path/);
  assert.throws(() => parseArgs(['--config', '--all']), /--config needs a path/);
});
