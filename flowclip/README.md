# flowclip

Turn a **described user flow** into a demo video, automatically, with Playwright.

A flow is data (`flows/<category>/<id>.<lang>.yaml`): the steps, the selectors, the
captions and a title/description. A generic runner drives the app through the flow,
records video and (real) audio, and hands the result to **DemoClip** for its title
card, logo and export. The same flow file that produces the video also *is* the
description of the flow — a catalogue can be generated from the same source.

This is the **generic tool**. A **project** is a config file (`demo.config.ts`)
naming the app it drives, where its flows and outputs live, and how a clip is
finished — so one set of code serves many apps. Graditone's project is `demos/`
beside this package; DemoClip's own demos are another.

```
flow (YAML) ─▶ Playwright runner ─▶ video.webm + audio.webm
                                     │
                                     ├─ ffmpeg: mux + align + normalise ─▶ <id>.webm
                                     └─ DemoClip (headless)  ────────────▶ <id>.mp4
```

## Run it

```bash
# From a project that embeds flowclip (Graditone's demos/), or the package itself:
flowclip <id>                       # one demo, English (the default)
flowclip <id> --lang es             # the Spanish variant
flowclip <id> --lang all            # both variants of the demo
flowclip --all                      # every demo, English
flowclip --list                     # the catalog, grouped by category
flowclip --check                    # can a run work? tools, the app, its audio
flowclip --dry <id>                 # walk the steps against the app, record nothing
flowclip --handoff <id>             # capture only; write the DemoClip plan
DEMO_HEADFUL=1 flowclip <id>        # watch it happen in a real window
DEMO_SKIP_DEMOCLIP=1 flowclip <id>  # capture only, no plan
DEMO_NO_OPEN=1 flowclip <id>        # don't leave the DemoClip window open
DEMO_DEBUG=1 flowclip <id>          # step + audio timings
flowclip --config ../other/demo.config.ts <id>   # another project's demos
```

flowclip keeps no flows of its own: a run needs a project config, named by
`--config`, `DEMO_CONFIG`, or the `defaultConfig` a project that embeds flowclip
passes (Graditone's `demos/src/run.ts` does, so `node src/run.ts <id>` there names
no config).

### The preflight

A run only proves itself by spending the flow's own holds — tens of seconds — and
then failing on, say, a moved selector or a missing ffmpeg. So two commands check
first, and neither records:

```bash
flowclip --check                 # tools, the app, its audio — before a run
flowclip --dry <id>              # drive the steps against the app, record nothing
```

`--check` runs, in order: **ffmpeg** on PATH; a **Playwright Chromium** build; the
**DemoClip build** a finish would use (when `postprocess` is `democlip`); the
**flows** directory; the **app** — started when nothing answers, then checked to be
*the app* (see `app.expect`); and the machine's **Web Audio clock** (a frozen one
means a silent clip). Each line is `ok`, `warn` or `fail`, and the exit code is
non-zero on any `fail`:

```
✓ ffmpeg    ffmpeg version 8.1.2 …
✓ browser   …/chromium-1255/chrome-mac-arm64/…
✓ DemoClip  …/democlip-mcp/app
✓ flows     38 flow file(s) under …/demos/flows
✓ app       the app answers at http://127.0.0.1:5174 (<title> containing "Graditone")
✓ audio     the Web Audio clock runs
```

`--dry` opens the app and drives every step through the **same** runner the capture
uses (`runStep`), so a selector that has moved, or a `waitFor` that times out, is
named in seconds rather than after a full capture. It skips the `hold`s (they are
presentation, not a step's effect) and stops at the first failing step:

```
✓ demo-clip-workflow — 34 step(s) walked, nothing recorded
✗ broken — step 2/3: locator.waitFor: Timeout 30000ms exceeded.
```

### `app.expect` — is it *our* app?

The commonest failure is not a bad flow: it is another server — often the same app
on the other scheme, https while the config polls http — owning the port, so the run
drives the wrong page and dies on its first selector. A project declares what its app
looks like, and both a run and `--check` refuse a server that does not match:

```ts
app: {
  url: 'http://localhost:5174',
  expect: { title: 'Graditone' },   // a <title> substring
  // also: contains — a substring of the served HTML
  // also: selector — a CSS selector the loaded page must have (checked by --check)
}
```

Without an `expect`, an app that answers is used as-is (and `--check` says so as a
warning). With one, the port trap becomes a sentence instead of a timeout.

## Building and publishing

The package is published as **`@alvarodelcastillo/flowclip`** (the command it installs stays
`flowclip`). It is written in TypeScript and run **directly** by Node when a project keeps
it beside itself (`file:../flowclip`, as Graditone's `demos/` does) — no build. A
**published** copy is different: Node refuses to strip types for files under
`node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), which is where an
installed package lands. So the package ships **JavaScript**:

```bash
npm run build        # tsc -> dist/ (JS, .d.ts and maps)
npm run test:dist    # build, then run the tests against the artifact a consumer installs
npm publish          # `prepare` builds first
```

`tsconfig.build.json` emits to `dist/`, and `rewriteRelativeImportExtensions` turns the
`./x.ts` specifiers the source uses into `./x.js`, which is what makes the emitted
package loadable. `exports`, `main`, `types` and `bin` point at `dist`; `files` publishes
only `dist`; and `prepare` builds before an install or a publish.

A project linking flowclip locally resolves to that **built** package too (npm runs the
`file:` dependency's `prepare` on install), so a change to flowclip's source needs
`npm run build` before the project sees it — or `npm run build -- --watch` while working
on it.

## A project

Every path in a config is relative to the config file, so a project can keep its
config, flows and outputs beside its own app:

```ts
// ~/devel/democlip/demos/demo.config.ts
export default {
  app: {
    url: 'http://127.0.0.1:5173',
    command: ['npm', 'run', 'dev:http'],   // started when nothing answers at url
    cwd: '..',
    env: { PLAYWRIGHT_TEST: '1' },         // optional
    expect: { title: 'DemoClip' },          // how to tell the app from another server
  },
  flowsDir: 'flows',                        // default 'flows'
  outDir: 'out',                            // default 'out'
  postprocess: 'democlip',                  // or 'none'
  branding: { logo: 'democlip' },           // the mark, unless a flow names another
};
```

```bash
DEMO_CONFIG=~/devel/democlip/demos/demo.config.ts flowclip smoke
# same, named on the command line:
flowclip --config ~/devel/democlip/demos/demo.config.ts smoke
```

Flows keep the layout `<flowsDir>/<category>/<id>.<lang>.yaml` (the category is
just the folder the overview groups them under). With `postprocess: 'none'` the run
stops at the muxed `<id>.webm`; `democlip` (the default) also brands and exports the
MP4, using `branding.logo` and `branding.annotationColour` when a flow names none.

### Prerequisites

- **Node 22.18+** (or 23.6+). flowclip is TypeScript run directly by Node (type
  stripping — no build step).
- `npm install` in **`flowclip/`** and in the project's own folder.
- **ffmpeg** on `PATH` (audio mux, loudness normalisation).
- A **working audio output device** — Chromium's Web Audio clock drives the
  recording; without one the clip is silent (see *The audio*).
- A **DemoClip** build, when `postprocess` is `democlip`, for the title card and
  MP4 export. The runner takes the **newest** one it can find — a local
  `~/devel/democlip/dist`, a project-installed `democlip-mcp`, or the build in the
  **npx cache** the DemoClip MCP runs from — so an updated MCP is not shadowed by a
  stale local build; `DEMOCLIP_APP` names one outright. Without it the capture still
  runs; the export step is skipped with a note.

## Writing a flow

A flow lives at `<flowsDir>/<category>/<id>.<lang>.yaml`. A demo's two variants
share the id and differ **only** in their text (`title`, `description`, each step's
`caption`).

```yaml
id: play-a-score
title: Play a Score              # → the clip's title card
description: >                   # → the clip's description
  Open the Play Score plugin, pick a piece and listen.
viewport: { width: 1440, height: 900 }

steps:
  - caption: "The app opens on a shelf of plugins."   # → a DemoClip annotation (editable there)
    hold: 1200                                            # pause after the step (ms)
  - action: click
    selector: '[data-testid="plugin-launch-play-score"]'
  - action: waitFor
    selector: '.score-selector-item__btn'
  - action: waitForFunction
    script: "document.querySelectorAll('svg line').length > 40"
    timeout: 30000
  - action: click
    selector: '[role="toolbar"] [aria-label="Play"]'
    hold: 14000
```

Steps: `click`, `clickAt`, `drag`, `fill`, `select`, `setInputFiles`, `waitFor`,
`waitForFunction`, `press`, `evaluate`, `goto`, and `caption`/`hold` modifiers.
Clicks glide the (injected) pointer and ripple, so a tap reads on video. `pressMs`
keeps the pointer down before release, for controls that repeat while held.

`clickAt` presses a point in an element and `drag` runs from one point to another;
both take `to`/`from` as `{ x, y }` fractions of the element's own box. `fill`
takes `text`, `select` takes `value`, and `setInputFiles` takes `file` — a path
relative to the project config, for importing a recording into an app.

Captions are **not** drawn into the recording: each `caption` becomes a DemoClip
**text annotation** over its step's stretch (bottom-centre, white), so the author
can move, reword or restyle it in DemoClip. The capture itself stays
annotation-free; only the exported clip carries them.

Timing that reads well: caption + `hold` at the start, let each action land, then
hold the final state long enough to be seen (~1.5–3 s). When changing state, hold
**after** the change so the viewer sees the result.

## Annotating a recording

A flow's `democlip` block may brand the clip and add annotations, and `actionCues`
marks every action the flow takes:

```yaml
democlip:
  logo: graditone                  # the mark the clip wears
  titleCard: true                  # the card at the head of the file (on by default)
  annotationColour: '#ff6c23'      # the captions' colour
  actionCues: true                 # an arrow at each action, and a sound as it lands
  annotations:
    - kind: arrow
      span: { s: 0.1, e: 0.3 }
      from: { x: 0.3, y: 0.5 }
      to: { x: 0.6, y: 0.5 }
```

`actionCues` marks every action (a `click`, or a `press`): an **arrow** pointing at
the control it lands on — above the control, or below when the control sits near
the top — and a **`thud`** the moment it lands. A step may decide for itself too:
`cue: false` skips its cue, `cue: true` cues it even when the demo asks for none,
and `sound: whoosh` names its own sound.

## Pieces

| File | What it is |
|------|------------|
| `src/types.ts` | the flow / capture / path types, and the page globals |
| `src/config.ts` | a project's config: the one place its paths are resolved |
| `src/flows.ts` | catalog discovery: the `<category>/<id>.<lang>.yaml` layout and the artifact key |
| `src/cli.ts` | argument parsing, so it can be tested without a browser |
| `src/estimate.ts` | the run estimate and the progress line |
| `src/runner.ts` | the generic Playwright driver (no flow-specific code) |
| `src/pageChrome.ts` | injected pointer + click ripple (captions are DemoClip annotations) |
| `src/audioCapture.ts` | injects an AudioContext tap recorded with `MediaRecorder` |
| `src/postprocess.ts` | ffmpeg: align the audio, mux, normalise loudness |
| `src/democlip.ts` | drives DemoClip headlessly over its `window.democlip` surface |
| `src/handoff.ts` | the capture-only plan (`<id>.democlip-plan.json`) the DemoClip MCP applies |
| `src/cli-main.ts` | the CLI orchestration: serve, capture, mux, finish |
| `src/bin.ts` | the `flowclip` command |

## The audio

`recordVideo` records **no audio**, so the runner also records the page's own
audio. An app that plays through the Web Audio API is tapped: whenever a node
connects to its `AudioContext`'s destination we tee it into a
`MediaStreamAudioDestinationNode` and record that with `MediaRecorder`. The result
is a normal Opus track, muxed back in and aligned to the video using wall clock
marks taken in the page (the video's start, and the first moment the tap carried
sound — see `audioDelayMs`).

**The capture needs a working audio output device.** Chromium drives the Web Audio
clock from the audio device; if none is available the clock freezes at ~0 s,
nothing is processed, and the tap records nothing. On macOS a USB audio interface
that is unplugged or asleep is enough to cause this. The runner says so and still
produces a silent video.

## Troubleshooting

| Symptom | Likely cause and fix |
|---------|----------------------|
| The run dies at the **first** step, waiting for the first selector | The runner found *something* on the port — any HTTP status below 500 counts as "the app is up" — usually another dev server answering 404 or a server on the other scheme (https vs http), so it never started the app. Free the port, or start the app yourself and set `DEMO_BASE_URL`. |
| The clip is **silent** | No working audio output device; Chromium freezes the Web Audio clock (see *The audio*). |
| `DemoClip: no build found … skipping` | No DemoClip `dist/`. Set `DEMOCLIP_APP=/path/to/dist`, or capture only with `DEMO_SKIP_DEMOCLIP=1`. |
| A selector is not found | Confirm the hook in the app — a `data-testid`, a `role` + accessible name, or an existing end-to-end spec. Do not guess. |

## Env switches

| Var | Effect |
|-----|--------|
| `DEMO_BASE_URL` | App URL the runner drives (default the config's `app.url`). |
| `DEMO_HEADFUL=1` | Watch the capture in a real window. |
| `DEMO_CONFIG` | A project config to use instead of the one flowclip is told about (`--config` does the same). |
| `DEMO_HANDOFF=1` | Capture only and write `<id>.democlip-plan.json` for the DemoClip MCP (`--handoff`). |
| `DEMO_SKIP_DEMOCLIP=1` | Capture only — skip the title card/MP4 export (writes no plan). |
| `DEMO_NO_EDITABLE=1` | Write only the finished MP4, not the `out/edit/` editable pair. |
| `DEMO_NO_OPEN=1` | Don't leave the DemoClip window open when the run ends. |
| `DEMO_DEBUG=1` | Print step timings and the audio timeline. |
| `DEMOCLIP_APP` | Path to a built DemoClip `dist/`; else the newest build found. |
| `DEMOCLIP_PORT` | Port DemoClip is served on (default `57364`), so its origin is stable. |
| `DEMOCLIP_PROFILE` | Where the persistent browser profile lives (default `~/.democlip/browser`). |
| `DEMOCLIP_HEADLESS=1` | Hide the DemoClip window (headful by default). |
| `DEMOCLIP_DOWNLOAD_DIR` | Where the DemoClip MCP saves an export (default `~/Downloads`). |

## DemoClip

Post-processing imports the muxed recording into DemoClip, brands it from the
flow (`title`, `description`, `logo`, `titleCard`) and exports the MP4. It finishes
the clip from the **same plan** `--handoff` writes for the MCP — `buildHandoffPlan`,
applied through `planProperties` and `planCaptions` — so the automated finish and a
hand-off produce the same clip by construction, rather than by two implementations
agreeing. If no build is found the step is skipped with a note (capture still
succeeds). Brand a clip entirely from the flow — do not edit the video by hand.

**One origin, one tenant per host.** DemoClip keeps its projects, profiles and
recordings in the browser, and browser storage is keyed by the whole origin —
scheme, host *and port* — so the step serves the build on a **fixed port**
(`DEMOCLIP_PORT`, default `57364`), **reuses** a DemoClip already answering there
(the DemoClip MCP's server, most often), and drives a **persistent** browser
profile kept per **host name** (`~/.democlip/browser/127.0.0.1`). So all the demo
work on a host is one tenant and past demos stay openable. The browser is
**headful by default**; `DEMOCLIP_HEADLESS=1` hides it.

**The run leaves the window open.** After the export, DemoClip is reopened on that
profile as a normal window (no `?agent=1` surface) so the clip can be reviewed,
improved and published — the finished clip waits in its project. The window comes
with a server in one detached process, which stops when the window is closed. A
`--all` run opens it once, after the last demo; `DEMO_NO_OPEN=1` skips it, and a
headless run opens nothing. If another Chromium already holds the profile (the MCP
window), the export falls back to a throwaway profile and says the clip is not in
that window.

The run also writes an **editable pair** in `out/edit/`: the clip with its
annotations **carried** in a `.democlip.json` sidecar beside a caption-free video.
Bring that video back into DemoClip (its `import_take` reads the sidecar) to reopen
the captions and the watermark over the stretches they belong to. Set
`DEMO_NO_EDITABLE=1` to skip it.

### Finishing in the MCP window

This is the **interactive** path: the DemoClip **MCP** owns the browser (a window
the person can see, on the fixed origin, on the persistent per-host profile), and
it **leaves that window open** — so the clip is there to evolve by hand, and the
harness must not also own it. So do **not** run `<id>` (the automated path) and
the MCP at the same time: two browsers cannot hold the same profile.

Capture only, with the plan:

```bash
flowclip --handoff <id>
```

That writes `out/<id>.webm` (muxed) and `out/<id>.democlip-plan.json` — read the
plan, then drive the MCP (its tools are `democlip_*`):

1. `import_take` the muxed `.webm`, an **absolute** path.
2. `set_clip_property` `title`, `description`, `logo` and `addToExport` from the
   plan — and `annotationColour` **before** `annotate`, so the captions inherit it.
3. `annotate` a `"text"` per `plan.captions` entry — `{ span, text, y: 0.82,
   height: 0.05 }` — then any `plan.annotations`.
4. `export_clip` `"mp4"`. The file lands where `DEMOCLIP_DOWNLOAD_DIR` points;
   **rename it to `<id>.mp4`**.

**Start from a clean clip.** The MCP keeps **one clip per session** and
`import_take` **appends** — there is no fresh-clip tool. Call `describe_clip`
first; if a previous demo is in front, restart this project's MCP server.
