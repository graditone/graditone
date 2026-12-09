# Graditone demos

Graditone's **project** for [flowclip](https://github.com/acs/flowclip) — published as
`@democlip/flowclip`: the flows, the derived element catalog, and the capture config.
flowclip is the generic harness — the flow DSL, the Playwright capture, the ffmpeg mux and
the DemoClip finishing — and this folder is Graditone's own use of it.

A demo is a **flow** (`flows/<category>/<id>.<lang>.yaml`) run by flowclip. The flow
file is the deliverable; the video is a build artifact under `out/` (git-ignored).
Read the [flowclip README](https://github.com/acs/flowclip#readme) for the pipeline and
the full flow DSL.

## Run it

```bash
cd demos
npm install
npm run demo play-a-score              # one demo, English (the default)
npm run demo play-a-score -- --lang es    # the Spanish variant
npm run demo play-a-score -- --lang all   # both variants of the demo
npm run demo:all                       # every demo, English
npm run demo:list                      # the catalog, grouped by category
npm run demo -- --check                # can a run work? tools, the app, its audio
npm run demo -- --dry play-a-score     # walk the steps against the app, record nothing
```

`npm run demo <id>` is `node src/run.ts <id>`, a thin client that names
`demos/demo.config.ts` so no `--config` is needed. Everything else — `--handoff`,
`DEMO_HEADFUL`, `DEMOCLIP_*`, the MCP window — is flowclip's; see its README.

The runner serves Graditone's own `frontend/` on 5174 (`npm run dev -- --port 5174
--strictPort`, `PLAYWRIGHT_TEST=1`), which the config starts when nothing answers
there.

## The catalog

The catalog is **data**: `taxonomy.yaml` (the feature taxonomy and the
traceability matrix) plus the flows under `flows/<category>/`. Every demo ships
**English and Spanish** and wears the **same** Graditone logo and annotation colour,
so the whole set reads as one series. Each variant records with the browser locale
pinned to its language (`en-GB` for English, `es-ES` for Spanish).

The demo categories are user-journey groupings. Each one also maps — via its
`glossary` list — to the canonical domain categories in the root
[`GLOSSARY.md`](../GLOSSARY.md), which is the **source of truth** for the domain
categories. A test (`src/taxonomy.test.ts`) fails if a category references a
glossary category that no longer exists.

`taxonomy.yaml` and a set of tools build and check the catalog. Each tool is a node
script:

| command | does |
|---------|------|
| `npm run flows:list` | every demo, grouped by category |
| `npm run catalog:build` | scan the app's annotations → `catalog/elements.json` |
| `npm run catalog:find -- "raise the tempo"` | resolve one phrase (exit 0) or flag it (exit 1) |
| `npm run catalog:check` | parity, branding, budget, ids, layout |
| `npm run coverage:report [--expect M1]` | the capability matrix and the milestones |
| `npm run flow:author -- plans/<id>.json` | author both language variants of a demo from a plan |

### Authoring a flow from a goal

A flow can be drafted from a plain-language goal instead of by hand. The app's
demo-relevant controls are annotated (a correct role + accessible name +
`data-testid`); a **derived index** of them is generated and queried, so a step
resolves to a real control or is flagged — never a guessed selector. Authoring is
fast and records no video.

```bash
npm run catalog:build                       # scan the app's annotations → catalog/elements.json
npm run catalog:find -- "raise the tempo"   # resolve one phrase (exit 0) or flag it (exit 1)
npm run flow:author -- plans/play-a-score-tempo.json
```

`flow:author` writes **both** language variants into the demo's category directory
and prints a generation report (`Unresolved: 0` is the goal). `catalog/elements.json`
is generated and git-ignored; rebuild it after the app's annotations change. See the
**`graditone-demo-authoring`** skill for the full workflow.

### The catalog's own rules

- **One demo, two files.** A demo counts toward a milestone only when both
  `<id>.en.yaml` and `<id>.es.yaml` exist and are in parity.
- **One brand.** `democlip.logo` and `democlip.annotationColour` are inherited; a
  flow that overrides them fails `catalog:check`.
- **Under a minute.** `hold`s plus the title card and a per-action allowance must
  stay under `budget.maxClipMs`; `catalog:check` enforces it.
- **Coverage is declared.** A capability in `taxonomy.yaml` lists the demos that
  cover it; `coverage:report` reconciles that against the files.

## Gitignored

```
out/            # generated demo artifacts — never committed (large binaries)
catalog/        # the derived element index, rebuilt with `catalog:build`
```

## Skills

- **`graditone-demo-videos`** — the runbook and traps for running and verifying a
  demo capture.
- **`graditone-demo-authoring`** — drafting a flow from a plain-language goal.
