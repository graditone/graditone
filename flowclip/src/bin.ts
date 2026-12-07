#!/usr/bin/env node
// The `flowclip` command: the CLI a project runs whole, told its config by `--config`,
// `DEMO_CONFIG`, or the `defaultConfig` a project that embeds flowclip passes.
import { runCli } from './cli-main.ts';

runCli(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
