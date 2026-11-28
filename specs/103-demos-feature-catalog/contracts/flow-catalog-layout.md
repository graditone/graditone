# Contract: Demo flow catalog layout

The on-disk contract for how the demo catalog is laid out. Every tool that reads
the catalog (the runner, the authoring step, the checks, the index build) relies on
exactly this.

## Directory layout

```text
demos/
├── taxonomy.yaml                                  # the taxonomy + traceability matrix
├── plans/<id>.json                                # one authoring plan per demo
└── flows/
    ├── getting-started/<id>.en.yaml
    ├── getting-started/<id>.es.yaml
    ├── play/<id>.en.yaml
    ├── play/<id>.es.yaml
    ├── train/…
    ├── practice/…
    ├── library/…
    └── more-views/…
```

## Rules

| # | Rule | Source |
|---|------|--------|
| L1 | A flow lives at `demos/flows/<category>/<id>.<lang>.yaml`. | FR-007 |
| L2 | `<category>` is exactly one of the taxonomy category `dir` names (`getting-started`, `play`, `train`, `practice`, `library`, `more-views`). | FR-005 |
| L3 | `<id>` is the demo's `id` field: a lowercase kebab-case slug, **identical in both language variants**, and unique across the whole catalog. | FR-008 |
| L4 | `<lang>` is `en` or `es`. Every demo has **both**. | FR-022 |
| L5 | The flow document is the existing flow schema (`id`, `title`, `description`, `audience?`, `viewport`, `steps`, `democlip?`). **No new fields.** | FR-007 |
| L6 | Only `title`, `description` and `steps[].caption` differ between the two variants; everything else — `id`, `viewport`, `steps[].action/selector/hold/pressMs/script/url/key/state/timeout/steps/settle/cue/sound`, `democlip`, `audience` — is byte-identical after parsing. | FR-023 |
| L7 | `democlip.logo` and `democlip.annotationColour` are **absent** (inheriting `graditone` / `#ff6c23`) or set to exactly those values. | FR-012 |
| L8 | The sum of `steps[].hold` plus the title-card allowance (2000 ms) is under 60 000 ms. | FR-011 |
| L9 | Every `click`/`waitFor` `selector` is a real, resolved control (from the derived index) — never guessed. | FR-010 |
| L10 | A discovery walk returns flows ordered by category, then `id`, then `lang`. | FR-020 |

## Discovery contract

`demos/src/flows.ts` exports (names indicative; the shape is what matters):

```ts
interface DiscoveredFlow {
  id: string;            // L3
  category: string;      // L2 — the directory name
  lang: 'en' | 'es';     // L4 — the filename suffix
  path: string;          // absolute path to the file
  flow: Flow;            // the parsed document, unchanged schema
}
function discoverFlows(root?: string): Promise<DiscoveredFlow[]>;
```

- Walks **one** level of category directories under `demos/flows/`; ignores `out/`
  and anything that is not a `.yaml`/`.yml` file.
- Never throws on a missing directory (returns `[]`), matching today's readers.
- Applies the deterministic ordering of L10.

## Migration of existing flows

Existing flat flows move to their category directory, are renamed `<id>.en.yaml`,
and gain an `<id>.es.yaml` sibling. Their `steps` are not otherwise rewritten. The
current files and their destinations:

| Today | Becomes |
|-------|---------|
| `flows/01-play-a-score.yaml` | `flows/play/play-a-score.{en,es}.yaml` |
| `flows/02-play-a-score-tempo.yaml` | `flows/play/play-a-score-tempo.{en,es}.yaml` |
| `flows/03-play-third-score-tenth-measure.yaml` | `flows/play/play-third-score-tenth-measure.{en,es}.yaml` |
| `flows/play-score-slow-down.yaml` | `flows/play/play-score-slow-down.{en,es}.yaml` |
| `flows/play-score-third-phrase.yaml` | `flows/play/play-score-third-phrase.{en,es}.yaml` |
| `flows/play-score-tenth-phrase.yaml` | `flows/play/play-score-tenth-phrase.{en,es}.yaml` |
| `flows/train-a-session.yaml` | `flows/train/train-a-session.{en,es}.yaml` |
| `flows/settings-dark-mode.yaml` | `flows/play/settings-dark-mode.{en,es}.yaml` |
