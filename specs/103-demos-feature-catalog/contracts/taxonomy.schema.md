# Contract: `demos/taxonomy.yaml`

The committed taxonomy **and** the traceability matrix. It is the human-readable
answer to "what are the categories and what covers them", and the machine-readable
input the coverage gate reads. It is hand-maintained; `coverage:report`
reconciles it against the files on disk and reports any drift.

## Shape

```yaml
version: 1
branding:                      # the shared, non-overridable brand (data-model §6)
  logo: graditone
  annotationColour: '#ff6c23'
  titleCard: true

budget:                        # the sub-minute rule (FR-011)
  maxClipMs: 60000
  titleCardAllowanceMs: 2000

categories:
  - code: A
    name: Getting Started
    dir: getting-started
    surface: landing
    glossary: [product-platform, profiles-storage]
    description: Land in the app, choose a mode, make it yours.

capabilities:
  - code: A-1
    category: A
    description: Landing screen and plugin launcher (Play / Train / Practice / Guide)
    deferred: false
    demos: [get-started-tour]
  - code: F-5
    category: F
    description: Sessions & Goals (external plugin)
    deferred: true
    demos: []

milestones:
  - id: M1
    name: Category Baselines
    minDemosPerCategory: 3
    minDemosTotal: 18
    coverage: none
  - id: M2
    name: Feature Coverage
    minDemosPerCategory: 3
    minDemosTotal: 53
    coverage: all-non-deferred
```

## Field rules

| Field | Rule |
|-------|------|
| `version` | `1`. Bumped only if the shape changes incompatibly. |
| `branding.*` | Must equal the project defaults; the check reads these, so code and check cannot disagree. |
| `categories[].code` | Unique; a single letter. |
| `categories[].dir` | Unique; kebab-case; **is** the `demos/flows/<dir>/` directory name (FR-005). |
| `categories[].name`, `.surface`, `.description` | Non-empty strings (SC-001). |
| `categories[].glossary` | One or more canonical domain-category `id`s from the root `GLOSSARY.md` (the source of truth for domain categories). A demo category is a user-journey grouping, so it usually maps to several. |
| `capabilities[].code` | Unique (`<category-code>-<n>`); integer `n` unique within a category (FR-004). |
| `capabilities[].category` | References a `categories[].code`. |
| `capabilities[].deferred` | `true` only for a capability whose surface is absent (FR-024); default `false`. |
| `capabilities[].demos` | Demo `id`s; each MUST exist on disk. A non-deferred capability MUST be non-empty at M2 (FR-017). A deferred capability MAY be empty. |
| `milestones[].coverage` | `none` or `all-non-deferred` (FR-015…FR-018). |

## Reconciliation (`coverage:report`)

Against the discovered catalog, report — and fail — on any of:

1. A capability naming a demo `id` that is not on disk.
2. A demo `id` on disk that no capability lists (an orphan demo).
3. A category `dir` with no directory, or a directory that is not a `dir`.
4. A milestone whose gates are unmet while a later milestone is claimed met
   (FR-018).
5. A non-deferred capability with no demo at M2 (FR-017).

## Example output (indicative)

```text
Category            Demo                                          Capabilities
A Getting Started   3 demos (6 files)                             A-1…A-3 covered; A-4…A-7 gap
…
Milestones
  M0  met
  M1  met  — 18 demos / 36 files, ≥3 per category
  M2  NOT met — 52/52 non-deferred capabilities covered? gap: A-5, B-12, …
Deferred: F-5 (Sessions & Goals) — not counted
```
