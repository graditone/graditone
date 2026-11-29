#!/usr/bin/env node
/**
 * The window a person works in after a run: serve DemoClip — or reuse the server already
 * answering — open it on the persistent profile in a normal browser, and stop serving
 * when the window is closed.
 *
 * `postProcessWithDemoClip` spawns this detached once the export is written, so the
 * window outlives the CLI and the clip is there to review, improve and publish. It is a
 * window with a server beside it because the app is a folder of files: the run's own
 * server dies with the run.
 *
 *   node src/democli-studio.ts <appRoot> <port> <profileDir>
 */
import { chromium } from 'playwright';
import { serveDirectory } from './democlip.ts';

const [root, portArg, profile, locale] = process.argv.slice(2);
const port = Number(portArg);
if (!root || !profile || !Number.isInteger(port)) {
  console.error('usage: democli-studio <appRoot> <port> <profileDir> [locale]');
  process.exit(2);
}

const origin = `http://127.0.0.1:${port}`;

async function serving(): Promise<boolean> {
  try {
    const response = await fetch(`${origin}/`);
    return response.ok && /<title>\s*DemoClip\s*<\/title>/i.test(await response.text());
  } catch {
    return false;
  }
}

// A server already answering is the person's (the MCP's, most likely): leave it alone.
const server = (await serving()) ? null : await serveDirectory(root, port);

const context = await chromium.launchPersistentContext(profile, {
  headless: false,
  viewport: null,
  acceptDownloads: true,
  args: ['--no-first-run', '--no-default-browser-check'],
  ...(locale ? { locale } : {}),
});
const page = context.pages()[0] ?? (await context.newPage());
await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });

let stopping = false;
async function stop(): Promise<void> {
  if (stopping) return;
  stopping = true;
  await server?.close();
  process.exit(0);
}
context.on('close', stop);
context.browser()?.on('disconnected', stop);