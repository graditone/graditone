// Runs against the **built** package — the entry point a consumer installs — by importing
// `flowclip` itself (Node resolves a package's own name through its `exports`). So the
// published artifact is checked, not only the source. `npm run test:dist` builds first;
// it is kept out of `npm test` because that runs without a build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHandoffPlan, matchesExpect, runCli, worstStatus } from '@alvarodelcastillo/flowclip';

test('the published entry point exposes the public surface', () => {
  assert.equal(typeof runCli, 'function');
  assert.equal(typeof buildHandoffPlan, 'function');
  assert.equal(typeof matchesExpect, 'function');
  assert.equal(typeof worstStatus, 'function');
});

test('the built code runs: a pure rule behaves as the source does', () => {
  assert.equal(matchesExpect({ title: 'DemoClip' }, { title: 'DemoClip', html: '' }), true);
  assert.equal(matchesExpect({ title: 'DemoClip' }, { title: 'Other', html: '' }), false);
  assert.equal(worstStatus([{ name: 'x', status: 'warn', detail: '' }]), 'warn');
});

test('the built code runs: a plan is built the same way through the package', () => {
  const plan = buildHandoffPlan(
    { id: 'x', title: 'A demo', description: '  hi  ', steps: [] },
    [],
    10,
    undefined,
    { logo: 'graditone' },
  );
  assert.equal(plan.title, 'A demo');
  assert.equal(plan.description, 'hi');
  assert.equal(plan.logo, 'graditone');
  assert.equal(plan.addToExport, true);
});
