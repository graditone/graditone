#!/usr/bin/env node
/**
 * Graditone's demo CLI — a thin client of the flowclip package.
 *
 *   node src/run.ts play-a-score              # one demo, English (the default)
 *   node src/run.ts play-a-score --lang es    # the Spanish variant
 *   node src/run.ts play-a-score --lang all   # both variants of the demo
 *   node src/run.ts --all                     # every demo, English
 *   node src/run.ts --list                    # list the catalog, grouped by category
 *   DEMO_HEADFUL=1 node src/run.ts            # watch it happen in a real window
 *   node src/run.ts --handoff <id>            # capture only; write the DemoClip plan
 *
 * Everything the commands do belongs to flowclip; this file only names Graditone's
 * project — `demos/demo.config.ts` — so `node src/run.ts` needs no `--config`. Point it
 * at another project with `--config <path>` or `DEMO_CONFIG`, exactly as flowclip does.
 */
import { fileURLToPath } from 'node:url';
import { runCli } from '@alvarodelcastillo/flowclip';

const defaultConfig = fileURLToPath(new URL('../demo.config.ts', import.meta.url));

runCli(process.argv.slice(2), { defaultConfig }).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
