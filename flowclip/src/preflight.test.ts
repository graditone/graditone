/**
 * The preflight's decisions: what a run needs, and what is only worth telling. The
 * probes are fakes, so no browser, no machine and no audio device are needed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { formatChecks, runPreflight, worstStatus, type PreflightDeps } from './preflight.ts';
import { resolveConfig, type DemoConfig } from './config.ts';

const DIR = path.resolve('/work/app/demos');
const URL = 'http://localhost:5174';

function config(app: DemoConfig['app'] = { url: URL }) {
  return resolveConfig({ app, postprocess: 'democlip' }, DIR);
}

/** Real-shaped probes, all healthy unless an override says otherwise. */
function deps(overrides: Partial<PreflightDeps> = {}): PreflightDeps {
  return {
    async ffmpegVersion() {
      return 'ffmpeg version 7.0';
    },
    chromiumPath() {
      return '/cache/ms-playwright/chromium';
    },
    demoClipBuild() {
      return '/builds/democlip';
    },
    async ensureApp() {
      return null;
    },
    async fetchPage() {
      return { title: 'DemoClip', html: '<title>DemoClip</title>' };
    },
    async hasSelector() {
      return true;
    },
    async audioClock() {
      return true;
    },
    async flowCount() {
      return 3;
    },
    ...overrides,
  };
}

const statusOf = (checks: Awaited<ReturnType<typeof runPreflight>>, name: string) =>
  checks.find((c) => c.name === name)?.status;

test('a healthy project passes every check', async () => {
  const checks = await runPreflight(config({ url: URL, expect: { title: 'DemoClip' } }), URL, deps());
  assert.deepEqual(checks.map((c) => c.status), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
  assert.equal(worstStatus(checks), 'ok');
});

test('ffmpeg off PATH blocks the run', async () => {
  const checks = await runPreflight(config(), URL, deps({ async ffmpegVersion() { return null; } }));
  assert.equal(statusOf(checks, 'ffmpeg'), 'fail');
  assert.equal(worstStatus(checks), 'fail');
});

test('a missing Playwright browser blocks the run', async () => {
  const checks = await runPreflight(config(), URL, deps({ chromiumPath: () => null }));
  assert.equal(statusOf(checks, 'browser'), 'fail');
});

test('a missing DemoClip build blocks a run that asked to finish', async () => {
  const checks = await runPreflight(config(), URL, deps({ demoClipBuild: () => null }));
  assert.equal(statusOf(checks, 'DemoClip'), 'fail');
});

test('postprocess: none needs no DemoClip build', async () => {
  const checks = await runPreflight(
    resolveConfig({ app: { url: URL }, postprocess: 'none' }, DIR),
    URL,
    deps({ demoClipBuild: () => null }),
  );
  assert.equal(statusOf(checks, 'DemoClip'), 'ok');
  assert.equal(statusOf(checks, 'ffmpeg'), 'ok');
});

test('the app is started when nothing answers, and is then checked', async () => {
  const checks = await runPreflight(
    config({ url: URL, command: ['npm', 'run', 'dev'], expect: { title: 'DemoClip' } }),
    URL,
    deps(),
  );
  assert.equal(statusOf(checks, 'app'), 'ok');
});

test('an app that will not come up blocks the run — the wrong scheme or port', async () => {
  const checks = await runPreflight(
    config({ url: URL, command: ['npm', 'run', 'dev'] }),
    URL,
    deps({ async ensureApp() { return `the app did not come up at ${URL}`; } }),
  );
  assert.equal(statusOf(checks, 'app'), 'fail');
  assert.match(checks.find((c) => c.name === 'app')?.detail ?? '', /did not come up/);
});

test('nothing answering, and no command to start it, blocks the run', async () => {
  const checks = await runPreflight(
    config(),
    URL,
    deps({
      async ensureApp() {
        return `nothing is answering at ${URL}, and the config gives no app.command to start it`;
      },
    }),
  );
  assert.equal(statusOf(checks, 'app'), 'fail');
});

test('something else on the port fails when the app declares what it is', async () => {
  const checks = await runPreflight(
    config({ url: URL, expect: { title: 'DemoClip' } }),
    URL,
    deps({ async fetchPage() { return { title: 'Some Other App', html: '' }; } }),
  );
  assert.equal(statusOf(checks, 'app'), 'fail');
  const detail = checks.find((c) => c.name === 'app')?.detail ?? '';
  assert.match(detail, /something else is answering/);
  assert.match(detail, /DemoClip/);
});

test('an app that answers but has no declared marker is only a warning', async () => {
  const checks = await runPreflight(config(), URL, deps());
  assert.equal(statusOf(checks, 'app'), 'warn');
  assert.equal(worstStatus(checks), 'warn');
});

test('a declared selector that the loaded page lacks fails the check', async () => {
  const checks = await runPreflight(
    config({ url: URL, expect: { selector: '#root' } }),
    URL,
    deps({ async hasSelector() { return false; } }),
  );
  assert.equal(statusOf(checks, 'app'), 'fail');
});

test('a frozen Web Audio clock warns — the clip will be silent — but does not block', async () => {
  const checks = await runPreflight(config(), URL, deps({ async audioClock() { return false; } }));
  assert.equal(statusOf(checks, 'audio'), 'warn');
  assert.equal(worstStatus(checks), 'warn');
});

test('an empty flows directory warns rather than fails', async () => {
  const checks = await runPreflight(config(), URL, deps({ async flowCount() { return 0; } }));
  assert.equal(statusOf(checks, 'flows'), 'warn');
});

test('the report names each check and marks its level', async () => {
  const report = formatChecks([
    { name: 'ffmpeg', status: 'ok', detail: '7.0' },
    { name: 'app', status: 'fail', detail: 'nope' },
    { name: 'audio', status: 'warn', detail: 'silent' },
  ]);
  const lines = report.split('\n');
  assert.match(lines[0], /^✓ ffmpeg\s+7\.0$/);
  assert.match(lines[1], /^✗ app\s+nope$/);
  assert.match(lines[2], /^! audio\s+silent$/);
  assert.equal(worstStatus([{ name: 'a', status: 'ok', detail: '' }]), 'ok');
});
