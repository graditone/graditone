/**
 * Graditone's demo config: the paths a `demos/` run resolves from this file. The reading
 * and the field checks belong to flowclip; this only pins Graditone's own values, so a
 * change to the app's URL, its dev command or its branding is caught here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '@alvarodelcastillo/flowclip';

const CONFIG = fileURLToPath(new URL('../demo.config.ts', import.meta.url));

test('Graditone’s config loads from the repo', async () => {
  const config = await loadConfig(CONFIG);
  assert.equal(config.app.url, 'http://localhost:5174');
  assert.deepEqual(config.app.command, ['npm', 'run', 'dev', '--', '--port', '5174', '--strictPort']);
  assert.deepEqual(config.app.expect, { title: 'Graditone' });
  assert.equal(config.flowsDir, path.resolve(config.dir, 'flows'));
  assert.equal(config.outDir, path.resolve(config.dir, 'out'));
  assert.equal(config.postprocess, 'democlip');
  assert.deepEqual(config.branding, { logo: 'graditone', annotationColour: '#ff6c23' });
});
