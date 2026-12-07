/**
 * The project config: the harness is one set of code, and a project is this object. Paths
 * in it are relative to the config file, so a config can live beside its app and flows, and
 * every default a project may leave out is filled in one place.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { loadConfig, resolveConfig } from './config.ts';

const DIR = path.resolve('/work/my-app/demos');

test('the defaults: flows and out beside the config, DemoClip, no branding of its own', () => {
  const config = resolveConfig({ app: { url: 'http://localhost:3000' } }, DIR);
  assert.equal(config.app.url, 'http://localhost:3000');
  assert.equal(config.app.cwd, DIR);
  assert.deepEqual(config.app.env, {});
  assert.equal(config.flowsDir, path.join(DIR, 'flows'));
  assert.equal(config.outDir, path.join(DIR, 'out'));
  assert.equal(config.postprocess, 'democlip');
  assert.deepEqual(config.branding, {});
  assert.equal(config.dir, DIR);
});

test('paths are relative to the config file, and the app command keeps its environment', () => {
  const config = resolveConfig(
    {
      app: {
        url: 'http://127.0.0.1:5173/',
        command: ['npm', 'run', 'dev'],
        cwd: '../../app',
        env: { PLAYWRIGHT_TEST: '1' },
      },
      flowsDir: '../shared/flows',
      outDir: '../videos',
      postprocess: 'none',
      branding: { logo: '', annotationColour: '#123456', titleCard: false },
    },
    DIR,
  );
  assert.equal(config.app.url, 'http://127.0.0.1:5173');
  assert.deepEqual(config.app.command, ['npm', 'run', 'dev']);
  assert.equal(config.app.cwd, path.resolve(DIR, '../../app'));
  assert.deepEqual(config.app.env, { PLAYWRIGHT_TEST: '1' });
  assert.equal(config.flowsDir, path.resolve(DIR, '../shared/flows'));
  assert.equal(config.outDir, path.resolve(DIR, '../videos'));
  assert.equal(config.postprocess, 'none');
  assert.deepEqual(config.branding, { logo: '', annotationColour: '#123456', titleCard: false });
});

test('the app must be a full http(s) URL', () => {
  assert.throws(() => resolveConfig({ app: { url: '/relative' } }, DIR), /app.url must be a full URL/);
  assert.throws(() => resolveConfig({ app: { url: 'file:///app' } }, DIR), /app.url must be http or https/);
  assert.throws(() => resolveConfig({} as never, DIR), /needs an `app`/);
});

test('the post-process is one this harness knows', () => {
  assert.throws(
    () => resolveConfig({ app: { url: 'http://localhost:3000' }, postprocess: 'magic' as never }, DIR),
    /postprocess must be "democlip" or "none"/,
  );
});

test('a config file is read from its own directory', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'flowclip-config-'));
  const file = path.join(dir, 'demo.config.ts');
  await writeFile(
    file,
    "export default { app: { url: 'http://localhost:1234' }, branding: { logo: 'x' } };\n",
  );
  const config = await loadConfig(file);
  assert.equal(config.app.url, 'http://localhost:1234');
  assert.equal(config.flowsDir, path.join(dir, 'flows'));
  assert.deepEqual(config.branding, { logo: 'x' });
});

test('a config that is not there is a sentence, not a browser timeout', async () => {
  await assert.rejects(() => loadConfig('/nope/missing.config.ts'), /no demo config at/);
});

test('app.expect is trimmed, and an empty one is refused', () => {
  const withExpect = resolveConfig(
    { app: { url: 'http://localhost:3000', expect: { title: '  Demo  ', selector: ' #root ' } } },
    DIR,
  );
  assert.deepEqual(withExpect.app.expect, { title: 'Demo', selector: '#root' });

  assert.throws(
    () => resolveConfig({ app: { url: 'http://localhost:3000', expect: {} } }, DIR),
    /app.expect needs at least one/,
  );
  // A junk value is dropped rather than carried.
  assert.throws(
    () => resolveConfig({ app: { url: 'http://localhost:3000', expect: { title: 42 as never } } }, DIR),
    /app.expect needs at least one/,
  );
});

test('no app.expect resolves to none', () => {
  assert.equal(resolveConfig({ app: { url: 'http://localhost:3000' } }, DIR).app.expect, undefined);
});