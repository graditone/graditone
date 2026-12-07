/**
 * The runner's URL handling: a flow's `goto` names a deep link the way the app writes it
 * (`/#saffron`), and it has to become an absolute URL on the app the runner is serving —
 * Playwright refuses a relative one, and the port belongs to the run, not the flow.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStepUrl } from './runner.ts';

test('a relative deep link resolves against the served app', () => {
  assert.equal(resolveStepUrl('http://localhost:5174', '/#saffron'), 'http://localhost:5174/#saffron');
  assert.equal(resolveStepUrl('http://localhost:5174/', '/'), 'http://localhost:5174/');
  assert.equal(resolveStepUrl('http://localhost:5175/deep/', '/#rust'), 'http://localhost:5175/#rust');
});

test('a bare deep link goes on the server the run is on', () => {
  assert.equal(resolveStepUrl('http://localhost:5174', '#rust'), 'http://localhost:5174/#rust');
  assert.equal(resolveStepUrl('http://localhost:5174/app/', '#rust'), 'http://localhost:5174/app/#rust');
});

test('an absolute url is taken as it is', () => {
  assert.equal(
    resolveStepUrl('http://localhost:5174', 'https://example.test/#saffron'),
    'https://example.test/#saffron',
  );
});

test('a step with no url opens the app root', () => {
  assert.equal(resolveStepUrl('http://localhost:5174/app/', undefined), 'http://localhost:5174/app/');
  assert.equal(resolveStepUrl('http://localhost:5174', undefined), 'http://localhost:5174/');
});