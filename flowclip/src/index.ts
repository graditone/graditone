/**
 * flowclip — turn a described user flow into a demo video.
 *
 * A **flow** is data (`flows/<category>/<id>.<lang>.yaml`): the steps, the selectors, the
 * captions and a title/description. A generic runner drives the app through the flow with
 * Playwright, records video and real audio, and hands the result to **DemoClip** for its
 * title card, logo and export. A **project** is a config file (`demo.config.ts`) naming the
 * app, where its flows and outputs live, and how a clip is finished — so one set of code
 * serves many apps.
 *
 * This entry point is the whole public surface: a project (Graditone's `demos/`, DemoClip's
 * own demos) imports what it needs from `flowclip`, and the ones that call the CLI whole
 * (rather than only reading flows) invoke `runCli`.
 */

export * from './types.ts';
export * from './config.ts';
export * from './flows.ts';
export * from './cli.ts';
export * from './estimate.ts';
export * from './runner.ts';
export * from './postprocess.ts';
export * from './handoff.ts';
export * from './democlip.ts';
export * from './app-expect.ts';
export * from './app-server.ts';
export * from './preflight.ts';
export * from './dry.ts';
export { runCli } from './cli-main.ts';
