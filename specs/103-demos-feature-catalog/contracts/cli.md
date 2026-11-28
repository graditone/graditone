# Contract: catalog commands

The command surface the catalog adds, and the one change to the existing runner.
All commands run from `demos/`.

## New scripts (`demos/package.json`)

| Command | What it does | Source |
|---------|--------------|--------|
| `npm run flows:list` | Print the catalog grouped by category: each demo with its `id`, both file paths and its title. No video. | FR-020, SC-007 |
| `npm run catalog:check` | Verify every flow's invariants (parity, branding, budget, id uniqueness, layout) and exit non-zero on any violation. | FR-008, FR-011, FR-012, FR-023, SC-004, SC-006, SC-010 |
| `npm run coverage:report` | Reconcile `taxonomy.yaml` with the files on disk, print the capability matrix, and evaluate the milestone gates; exit non-zero when a claimed milestone is unmet. | FR-017, FR-024, SC-001, SC-002, SC-005 |
| `npm run flow:author -- plans/<id>.json` | Author **both** language variants of a demo into its category directory, then print the generation report. | FR-019, FR-022, SC-008 |

### `catalog:check` output (indicative)

```text
✓ 36 files · 18 demos · 6 categories
  budget   ok  (slowest: practice-metronome.en 43.2s / 60s)
  branding ok  (no overrides)
  parity   ok  (18 pairs)
✗ play/play-a-score.es.yaml — parity: step 6 hold 12000 ≠ 14000
```

### `coverage:report` output (indicative)

```text
Capability  Category          Deferred  Demos
A-1         Getting Started   no        get-started-tour
…
F-5         More Views        YES       —            (not counted)

M1  met     18 demos / 36 files, ≥3 per category
M2  NOT met 51/52 non-deferred covered · gap: B-12
```

## Changed existing command

| Command | Change |
|---------|--------|
| `node src/run.ts --list` | Group the listing by category (today it prints a flat id/title list). |
| `node src/run.ts <id>` | Runs the **English** variant of `<id>` by default — identical behaviour to today. |
| `node src/run.ts --all` | Runs every demo's **default (`en`)** variant — identical behaviour to today. |

## Language selection in the runner

A demo now has two flows sharing one `id`, so the runner needs to know which
variant to capture.

| Invocation | Variants captured | Output key |
|------------|-------------------|------------|
| `node src/run.ts play-a-score` | `en` (default) | `play-a-score` → `out/play-a-score.webm` (unchanged) |
| `node src/run.ts play-a-score --lang es` | `es` | `play-a-score.es` → `out/play-a-score.es.webm` |
| `node src/run.ts play-a-score --lang all` | `en` + `es` | `play-a-score` + `play-a-score.es` |
| `node src/run.ts --all --lang all` | every demo, both languages | one output per variant |

**Rule**: the artifact key is the flow's `id` for `en`, and `<id>.es` for `es`;
`out/`, `out/edit/`, `out/raw/` and the DemoClip plan file all use that key. This
keeps every current output path unchanged for the default language and makes the
two variants of a demo impossible to collide. `DEMO_HANDOFF`, `DEMO_SKIP_DEMOCLIP`
and the DemoClip MCP path are unaffected apart from the key.

## Out-of-scope commands

Capturing video, muxing audio and driving DemoClip are **not** part of this
feature (FR-013). `run.ts` keeps its `--handoff` and DemoClip paths exactly as they
are, other than resolving the selected variant.
