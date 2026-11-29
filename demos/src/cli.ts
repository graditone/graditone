/**
 * Command-line parsing for the runner, kept out of `run.ts` so it can be tested
 * without launching a browser (`run.ts` runs `main()` at import time).
 */
import type { Lang } from './flows.ts';

/** Which variants one run captures. */
export type LangChoice = Lang | 'all';

export interface Args {
  flags: Set<string>;
  ids: string[];
  lang: LangChoice;
  /** A project config to use instead of `DEMO_CONFIG`/the Graditone one. */
  config?: string;
}

export function parseArgs(argv: string[]): Args {
  const flags = new Set<string>();
  const ids: string[] = [];
  let lang: LangChoice = 'en';
  let config: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--lang') {
      const value = argv[i + 1];
      if (value !== 'en' && value !== 'es' && value !== 'all') {
        throw new Error(`--lang must be en, es or all (got "${value ?? ''}")`);
      }
      lang = value;
      i += 1; // consume the value, so it is not read as a demo id
      continue;
    }

    if (arg === '--config') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--config needs a path');
      config = value;
      i += 1; // consume the value, so it is not read as a demo id
      continue;
    }

    if (arg.startsWith('--')) flags.add(arg);
    else ids.push(arg);
  }

  return { flags, ids, lang, config };
}
