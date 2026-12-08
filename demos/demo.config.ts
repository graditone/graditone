/**
 * Graditone's demo project.
 *
 * The harness is project-agnostic: this file names the app to drive, where the flows and
 * outputs live, and how a clip is finished. Another project keeps its own copy and points
 * the harness at it with `--config` or `DEMO_CONFIG`; every path here is relative to this
 * file.
 */
import type { DemoConfig } from '@alvarodelcastillo/flowclip';

export default {
  app: {
    url: 'http://localhost:5174',
    command: ['npm', 'run', 'dev', '--', '--port', '5174', '--strictPort'],
    cwd: '../frontend',
    env: { PLAYWRIGHT_TEST: '1' },
    expect: { title: 'Graditone' },
  },
  flowsDir: 'flows',
  outDir: 'out',
  postprocess: 'democlip',
  branding: {
    logo: 'graditone',
    annotationColour: '#ff6c23',
  },
} satisfies DemoConfig;