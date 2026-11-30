# Graditone demos

Turn a **described user flow** into a demo video, automatically, with Playwright.

A flow is data (`flows/*.yaml`): the steps, the selectors, the captions and a
title/description. A generic runner drives Graditone through the flow, records
video and (real) audio, and hands the result to **DemoClip** for its title card,
logo and export. The same flow file that produces the video also *is* the
description of the flow — a catalogue can be generated from the same source.

```
flow (YAML) ─▶ Playwright runner ─▶ video.webm + audio.webm
                                     │
                                     ├─ ffmpeg: mux + align + normalise ─▶ <flow>.webm
                                     └─ DemoClip (headless)  ────────────▶ <flow>.mp4
```

## Run it

```bash
cd demos
npm ci
(cd ../frontend && npm ci)        # the runner serves this app

# Let the runner start the app, or start it yourself:
#   (cd ../frontend && PLAYWRIGHT_TEST=1 npm run dev -- --port 5174)

node src/run.ts play-a-score              # one demo, English (the default)
node src/run.ts play-a-score --lang es    # the Spanish variant
node src/run.ts play-a-score --lang all   # both variants of the demo
node src/run.ts --all                     # every demo, English
node src/run.ts --list                    # the catalog, grouped by category
node src/run.ts --handoff play-a-score    # capture + a plan for the DemoClip MCP
DEMO_HEADFUL=1 node src/run.ts            # watch it happen in a real window
DEMO_SKIP_DEMOCLIP=1 node src/run.ts play-a-score   # capture only
DEMO_NO_OPEN=1 node src/run.ts play-a-score         # don't leave the DemoClip window open
DEMO_DEBUG=1 node src/run.ts play-a-score           # step + audio timings
node src/run.ts --config ../other/demo.config.ts <id>  # another project's demos

# The catalog itself — no video is produced by any of these:
npm run flows:list                        # every demo, grouped by category
npm run catalog:check                     # parity, branding, budget, ids, layout
npm run coverage:report [--expect M1]     # the capability matrix and the milestones
```

The catalog is **data**: `demos/taxonomy.yaml` (the features taxonomy and the
traceability matrix) plus the flows under `demos/flows/<category>/<id>.<lang>.yaml`.
Every demo ships **English and Spanish** and wears the **same** Graditone logo and
annotation colour, so the whole set reads as one series. `npm run catalog:check`
fails if either of those drifts. Each variant records with the browser locale
pinned to its language (`en-GB` for English, `es-ES` for Spanish): the app takes
its UI language from `navigator.language`, so a Spanish demo is recorded over the
Spanish interface — not whatever the machine happens to be set to — and an English
one stays English on a Spanish machine.

Outputs land in `demos/out/` (git-ignored): the muxed `<id>.webm`, the finished
`<id>.mp4` from DemoClip, the **editable pair** in `out/edit/` (the same clip,
caption-free, with a `.democlip.json` sidecar holding its annotations), and the
raw takes in `out/raw/<id>/`. The flow YAML is the artifact to commit — `out/`
never is.

### Another project

The harness is one set of code; a **project** is a config file. Graditone's is
`demos/demo.config.ts`: the app URL and how to start it, `flowsDir`, `outDir`,
`postprocess` (`democlip` or `none`) and `branding`. Every path is relative to the
config file, so another project can keep its config, flows and outputs beside its
own app:

```ts
// ~/devel/democlip/demos/demo.config.ts
export default {
  app: {
    url: 'http://127.0.0.1:5173',
    command: ['npm', 'run', 'dev'],
    cwd: '../../democlip',
  },
  flowsDir: 'flows',
  outDir: 'out',
  postprocess: 'none',
};
```

```bash
cd demos
DEMO_CONFIG=~/devel/democlip/demos/demo.config.ts node src/run.ts smoke
# same, named on the command line:
node src/run.ts --config ~/devel/democlip/demos/demo.config.ts smoke
```

Flows keep the layout `<flowsDir>/<category>/<id>.<lang>.yaml` (the category is
just the folder the overview groups them under). With `postprocess: 'none'` the run
stops at the muxed `<id>.webm`; `democlip` (the default) also brands and exports the
MP4, using `branding.logo` and `branding.annotationColour` when a flow names none.
The catalog commands (`catalog:build`, `catalog:check`, `coverage:report`) are
Graditone-specific and are not needed for another project.

### Prerequisites

- **Node 22.18+** (or 23.6+). The harness is TypeScript run directly by Node
  (type stripping — no build step).
- `npm ci` in **`demos/`**, and in the app's own folder (for Graditone,
  **`frontend/`**). `npm run typecheck` checks the harness types.
- **ffmpeg** on `PATH` (audio mux, loudness normalisation).
- A **working audio output device** — Chromium's Web Audio clock drives the
  recording; without one the clip is silent (see *The audio*).
- A **DemoClip** build, when `postprocess` is `democlip`, for the title card and
  MP4 export. The harness takes the
  **newest** one it can find — a local `~/devel/democlip/dist`, a
  project-installed `democlip-mcp`, or the build in the **npx cache** the
  DemoClip MCP runs from — so an updated MCP is not shadowed by a stale local
  build; `DEMOCLIP_APP` names one outright. Without it the capture still runs;
  the export step is skipped with a note.

Agent sessions: load the **`graditone-demo-videos`** skill for the runbook and
traps (selectors, the port collision, verification).

## Writing a flow

A flow lives at `demos/flows/<category>/<id>.<lang>.yaml`: `<category>` is one of
the taxonomy dirs (`getting-started`, `play`, `train`, `practice`, `library`,
`more-views`), `<id>` is the demo's id, and `<lang>` is `en` or `es`. A demo's two
variants share the id and differ **only** in their text (`title`, `description`,
each step's `caption`).

```yaml
id: play-a-score
title: Play a Score              # → the clip's title card
description: >                   # → the clip's description
  Open the Play Score plugin, pick a piece and listen.
viewport: { width: 1440, height: 900 }

steps:
  - caption: "Graditone opens on a shelf of plugins."   # → a DemoClip annotation (editable there)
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
keeps the pointer down before release, for controls that repeat while held — the
tempo ± buttons step by 5 BPM after a second.

`clickAt` presses a point in an element and `drag` runs from one point to another;
both take `to`/`from` as `{ x, y }` fractions of the element's own box. `fill`
takes `text`, `select` takes `value`, and `setInputFiles` takes `file` — a path
relative to the project config, for importing a recording into an app.

Captions are **not** drawn into the recording: each `caption` becomes a DemoClip
**text annotation** over its step's stretch (bottom-centre, white), so the author
can move, reword or restyle it in DemoClip. The capture itself stays annotation-
free; only the exported clip carries them.

## Authoring a flow from a goal

A flow can be drafted from a plain-language goal instead of by hand. The app's
demo-relevant controls are annotated (a correct role + accessible name +
`data-testid`); a **derived index** of them is generated and queried, so a step
resolves to a real control or is flagged — never a guessed selector. Authoring
is fast and records no video.

```bash
cd demos
npm run catalog:build                       # scan the app's annotations → catalog/elements.json
npm run catalog:find -- "raise the tempo"   # resolve one phrase (exit 0) or flag it (exit 1)
npm run flow:author -- plans/play-a-score-tempo.json
```

`flow:author` writes **both** language variants of the demo into its category
directory and prints a generation report (`Unresolved: 0` is the goal — an
unresolved step is a gap to close, never a guessed selector). The plan is the
single source: it carries the category, the languages, the per-language title and
description, and each step's captions.

```json
{
  "goal": {
    "text": "Open Play Score, choose Für Elise and change the tempo",
    "id": "play-a-score-tempo",
    "category": "play",
    "audience": "first-time user",
    "locales": ["en", "es"],
    "texts": {
      "en": { "title": "Change the tempo", "description": "…" },
      "es": { "title": "Cambia el tempo", "description": "…" }
    }
  },
  "steps": [
    { "phrase": "open play score", "action": "click", "hold": 1200,
      "captions": { "en": "…", "es": "…" } }
  ]
}
```

Regenerate a flow rather than hand-editing it: re-running `flow:author` for the
same plan replaces the demo's two files and leaves the rest of the catalog alone.
Then `npm run catalog:check` and `npm run coverage:report` say whether the catalog
still holds. `catalog/elements.json` is generated and git-ignored; rebuild it after
the app's annotations change. See the **`graditone-demo-authoring`** skill for the
full workflow — the `--screen` filter and how unresolved steps become gaps.

### The catalog's own rules

- **One demo, two files.** A demo counts toward a milestone only when both
  `<id>.en.yaml` and `<id>.es.yaml` exist and are in parity.
- **One brand.** `democlip.logo` and `democlip.annotationColour` are inherited
  (Graditone, `#ff6c23`); a flow that overrides them fails `catalog:check`.
- **Under a minute.** `hold`s plus the title card and a per-action allowance must
  stay under `budget.maxClipMs` in `taxonomy.yaml`; `catalog:check` enforces it.
- **Coverage is declared.** A capability in `taxonomy.yaml` lists the demos that
  cover it; `coverage:report` reconciles that against the files and evaluates the
  milestones.

## Pieces

| File | What it is |
|------|------------|
| `src/types.ts` | the flow / capture / path types, and the page globals |
| `src/flows.ts` | catalog discovery: the `<category>/<id>.<lang>.yaml` layout and the artifact key |
| `src/taxonomy.ts` | the taxonomy, the capability coverage matrix and the milestone gates |
| `src/check.ts` | the per-flow invariants: parity, branding, the clip budget, ids |
| `src/run.ts` | CLI: pick the variant to capture (`--lang`), serve the app, orchestrate |
| `src/runner.ts` | the generic Playwright driver (no flow-specific code) |
| `src/pageChrome.ts` | injected pointer + click ripple (captions are DemoClip annotations, not drawn here) |
| `src/audioCapture.ts` | injects an AudioContext tap recorded with `MediaRecorder` |
| `src/postprocess.ts` | ffmpeg: align the audio, mux, normalise loudness |
| `src/democlip.ts` | drives DemoClip headlessly over its `window.democlip` surface |
| `src/handoff.ts` | the capture-only plan (`<id>.democlip-plan.json`) the DemoClip MCP applies |

## The audio

`recordVideo` records **no audio**, so the runner also records the page's own
audio. Graditone plays through the Web Audio API, so we tap the graph: whenever
a node connects to its `AudioContext`'s destination we tee it into a
`MediaStreamAudioDestinationNode` and record that with `MediaRecorder`. The
result is a normal Opus track, muxed back in and aligned to the video using wall
clock marks taken in the page (the video's start, and the first moment the tap
carried sound — see `audioDelayMs`).

**The capture needs a working audio output device.** Chromium drives the Web
Audio clock from the audio device; if none is available the clock freezes at
~0 s, nothing is processed, and the tap records nothing. On macOS a USB audio
interface that is unplugged or asleep is enough to cause this — `afplay`/`say`
fail the same way. The runner says so and still produces a silent video. If the
audio is silent, check the system output device first.

## Troubleshooting

| Symptom | Likely cause and fix |
|---------|----------------------|
| The run dies at the **first** step, `waiting for locator('[data-testid="plugin-launch-play-score"]')` | The runner found *something* on port 5174 — any HTTP status below 500 counts as "the app is up" — usually another worktree's Vite server answering 404, so it never started Graditone. Free the port, or start the app yourself on a free port and set `DEMO_BASE_URL` (see the `graditone-demo-videos` skill for the exact commands). |
| The clip is **silent** | No working audio output device; Chromium freezes the Web Audio clock. Check the system output device (an asleep USB interface is the usual cause) — see *The audio*. |
| `DemoClip: no build found … skipping` | No DemoClip `dist/`. Set `DEMOCLIP_APP=/path/to/dist`, or capture only with `DEMO_SKIP_DEMOCLIP=1`. |
| A selector is not found | Confirm the hook in `frontend/` — `[data-testid=…]`, `[role="toolbar"] [aria-label=…]` (labels in `frontend/src/i18n/locales/en.json`), or an existing `frontend/e2e/*.spec.ts`. |

## DemoClip

[DemoClip](https://github.com/acs/democlip) is a browser studio whose own MCP
server drives it through `window.democlip` (enabled with `?agent=1`). This runner
uses the same surface: it imports the recording through the app's own file input,
sets the **Graditone** logo, the title card and the flow's title/description, then
exports an MP4. The build used is the newest found (`DEMOCLIP_APP` if set, else
the latest of `~/devel/democlip/dist`, a project-installed `democlip-mcp`, and
the npx cache the MCP runs from), and the step logs which one.
Importing needs no screen picker, so the whole step is scriptable in CI.

The runner serves DemoClip on a **fixed port** (`DEMOCLIP_PORT`, default `57364`)
and **reuses** a DemoClip already answering there — the DemoClip MCP's own server,
most often — so the harness and the MCP share one origin. It then drives a
**persistent** browser profile, kept in one place per user and keyed by **host
name** (`~/.democlip/browser/127.0.0.1`; override with `DEMOCLIP_PROFILE`).
DemoClip keeps its projects, profiles and recordings in the browser, and browser
storage is keyed by the whole origin — scheme, host *and port* — so the fixed port
is what keeps that storage from moving between runs: all the demo work on a host is
**one tenant**, and past demos stay openable. That profile is **persistent** — it
is kept when the browser closes, so a clip is there to evolve later; only
Playwright's *download* artifacts (the GUID temp files behind the download
dialog) are temporary. The browser is **headful by default** so the edits can be
watched; `DEMOCLIP_HEADLESS=1` hides it.

**The window is left open when the run ends.** After the export, DemoClip is
reopened on that profile — a normal window, no automation surface — so the clip is
there to review, improve and publish; the clip is finished and waiting in its
project. The app has to keep being served, so the window is opened with a server
beside it in one detached process that stops when the window is closed. A
`--all` batch opens it once, after the last demo. Set `DEMO_NO_OPEN=1` to skip it,
and a `DEMOCLIP_HEADLESS=1` run opens nothing. If another Chromium already holds
the profile (the MCP's window, usually), the export still runs from a throwaway
profile and says the clip is not in that window.

This is the **automated** path — right for CI and `--all`, where the clip is only
ever a build artifact. To drive the clip in the window the DemoClip **MCP** already
owns, and keep it open for a person to evolve by hand, hand the demo to the MCP —
see *Finishing a clip in the MCP window* below.

The export runs twice. The first is the finished `<id>.mp4`, with the captions and
watermark **drawn** into the picture — the clip to send out. The second writes the
**editable pair** into `out/edit/`: the same clip with its annotations **carried**
in a `<id>.democlip.json` sidecar beside a caption-free `<id>.mp4`. Bring the video
back into DemoClip (its `import_take` reads the sidecar) and the captions are put
back over the stretches they belong to, so you can move, reword or restyle them.
Set `DEMO_NO_EDITABLE=1` to write only the finished clip.

A flow may also say how the clip is branded, and carry DemoClip annotations. The
mark is Graditone's and the **captions are made in Graditone's orange** unless a flow
names another; `democlip.annotationColour` is the one that overrides it:

```yaml
democlip:
  logo: graditone                  # the mark the clip wears (Graditone by default)
  titleCard: true                  # the card at the head of the file (on by default)
  annotationColour: '#ff6c23'      # the captions' colour (this orange by default)
  actionCues: true                 # an arrow at each action, and a sound as it lands
  annotations:
    - kind: arrow
      span: { s: 0.1, e: 0.3 }
      from: { x: 0.3, y: 0.5 }
      to: { x: 0.6, y: 0.5 }
```

`actionCues` marks every action the flow takes (a `click`, or a `press`): an **arrow**
pointing at the control it lands on — above the control, or below when the control sits near
the top so the arrow stays on the picture — and a **`thud`** the moment it lands, so a press
reads on the video. The runner takes both from the recorded step marks (the control's
position and the press's instant), so nothing is written per step; set it and every action is
cued. The arrows and sounds are ordinary DemoClip annotations, applied with the captions —
move, restyle or drop them in the window.

A step may decide for itself, too: `cue: false` skips its cue, `cue: true` cues it even when
the demo asks for none, and `sound: whoosh` names its own sound (a `thud` when it names none).
So a demo can cue most taps and stay quiet on one, or mark a single tap in a demo that
otherwise carries no cues.

### Finishing a clip in the MCP window

The export above runs DemoClip in a browser the runner owns and **closes when it
is done** — a clip becomes a file and nothing more. To keep the demo somewhere a
person can go on editing it, hand off to the [DemoClip **MCP**](https://github.com/acs/democlip)
instead: its server opens a window the person can see, on the same fixed origin,
and **leaves it open** — so the clip is there to move, reword or restyle by hand
afterwards.

Capture only, with a plan for the MCP to apply:

```bash
cd demos
node src/run.ts --handoff play-a-score
```

That stops at `out/play-a-score.webm` (the muxed recording) and writes
`out/play-a-score.democlip-plan.json` — the flow's `title`, `description`, `logo`,
title-card flag and caption colour, plus every caption with the stretch it belongs
over, already worked out by `src/handoff.ts`. No video is recorded into DemoClip.

An agent then drives the MCP, and the person watches it happen:

1. `import_take` the muxed `.webm` (an absolute path).
2. `set_clip_property` `title`, `description`, `logo` and `addToExport` from the
   plan — and `annotationColour` **before** `annotate`, so the captions inherit it
   (changing it recolours nothing already placed).
3. `annotate("text", { span, text, y: 0.82, height: 0.05 })` for each
   `plan.captions` entry, then any `plan.annotations`.
4. `export_clip("mp4")` — the file lands in `demos/out/` (this repo's
   `.opencode/opencode.jsonc` points the MCP's `DEMOCLIP_DOWNLOAD_DIR` there), and
   is renamed to `<id>.mp4`. Open it from there: the DemoClip browser's *download
   history* lists Playwright's no-extension GUID temp files, which do not open
   (`demo-mcp-download-artifacts` in `DEBT.md`).

`DEMO_HANDOFF=1` is the same as `--handoff`. `DEMO_SKIP_DEMOCLIP=1` also stops at
the recording but writes no plan — use it when there is no MCP to hand off to.

The MCP keeps **one clip per session** and `import_take` **appends**, so start
from a clean one: check `describe_clip` first, and restart the project's MCP
server if a previous demo is still in front (tracked as `demo-mcp-clip-session`
in `DEBT.md`).

The MCP drives a **persistent** profile keyed by host, so a host is one tenant it
shares with the harness and past clips stay openable; its window lives as long as
the agent session, and the profile outlives it. This is the demo workflow the
**`graditone-demo-videos`** skill walks through.
