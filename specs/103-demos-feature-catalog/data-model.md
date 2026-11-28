# Phase 1 Data Model: Graditone Demo Feature Catalog

The catalog is **files plus two committed data documents**. This model names them,
their fields, and the rules the requirements put on them. Nothing here is a
database; every entity is a file or a value derived from a file.

Derivations are marked, e.g. `category ← directory name` (see
[contracts/flow-catalog-layout.md](./contracts/flow-catalog-layout.md)).
Field-level schemas for the two data documents are in
[contracts/taxonomy.schema.md](./contracts/taxonomy.schema.md).

---

## 1. TaxonomyCategory

A bucket of the product's features.

| Field | Type | Notes |
|-------|------|-------|
| `code` | string | `A`…`F` (single letter); stable identity. |
| `name` | string | e.g. "Getting Started". |
| `dir` | string | The `demos/flows/<dir>/` directory name; kebab-case, unique. |
| `description` | string | One line. |
| `surface` | string | Where it lives (landing, `play-score`, …). |

**Validation** (FR-001, FR-003, SC-001):
- `code` and `dir` are unique across categories.
- ≥ 6 categories; the three core plugins are present (`play`, `train`, `practice`).
- ≥ 3 capabilities per category.

**Instances** (from the spec): A Getting Started `getting-started`, B Play `play`,
C Train `train`, D Practice `practice`, E Score Library `library`, F More Views
`more-views`.

---

## 2. Capability

The unit of coverage.

| Field | Type | Notes |
|-------|------|-------|
| `code` | string | `A-1`…`F-4`; stable identity used by the matrix. |
| `category` | string | A category `code`. |
| `description` | string | One line, the demoable feature. |
| `deferred` | boolean | True only for F-5 (Sessions & Goals). |
| `demos` | string[] | Demo `id`s that cover it (the traceability matrix column). |

**Validation** (FR-004, FR-017, FR-024):
- `code` unique; `category` references an existing category.
- Every non-deferred capability has `demos.length ≥ 1` at Milestone 2.
- A deferred capability is marked `deferred: true`, may have an empty `demos`, and
  does **not** count as covered or missing.
- Every demo named in `demos` exists on disk (reconciliation, FR-017).

---

## 3. Demo

The logical demo — one capability's story in two languages.

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Globally unique; the file stem. |
| `category` | string | **Derived** ← the containing directory name. |
| `variants` | map `lang → LanguageVariant` | Keys `en`, `es`. |
| `capabilities` | string[] | **Derived** from `Capability.demos` (reverse index). |
| `branding` | BrandingStandard | Shared; see §6. |

**Validation** (FR-005, FR-006, FR-022, FR-023):
- Exactly one category, and it equals the directory.
- Both `en` and `es` variants **present**; a demo with one variant is incomplete
  and does not count toward a milestone.
- `id` unique across the whole catalog (both languages share it).

**Lifecycle**:
```
planned → authored(en) → translated(es) → verified(branding + budget + parity)
                                              └─ counts toward the milestone
```

---

## 4. LanguageVariant

One flow file in one language — the artifact the pipeline consumes.

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Equals the demo `id` (same in both variants). |
| `lang` | `en` \| `es` | **Derived** ← the filename suffix. |
| `path` | string | `demos/flows/<category>/<id>.<lang>.yaml`. |
| `title` | string | Localised. |
| `description` | string | Localised. |
| `viewport` | `{width, height}` | Shared (default 1440×900). |
| `steps` | FlowStep[] | Shared shape; `caption` localised, the rest identical. |
| `democlip` | FlowDemoClip | Shared; branding **not** overridden (§6). |
| `audience` | string? | Shared (default "first-time user"). |

**Validation** (FR-007, FR-009, FR-010, FR-011, FR-012, FR-023):
- The document is exactly the existing flow schema — **no new fields**.
- Every `click`/`waitFor` step resolves (a real selector, from the derived index —
  never guessed).
- Sum of step `hold`s + title-card allowance < 60 s.
- Parity with the sibling variant: identical `id`, `steps` (actions, selectors,
  holds, `pressMs`, waits, `cue`/`sound`), `viewport`, `democlip`; `title`,
  `description` and each `caption` differ by language.

---

## 5. Plan (authoring source)

The single input from which both variants are derived (research D3/D4).

| Field | Type | Notes |
|-------|------|-------|
| `goal.text` | string | The English goal (the demo's story). |
| `goal.id` | string | The demo `id`. |
| `goal.audience` | string? | Shared audience. |
| `goal.category` | string | Category `dir` to write into. |
| `goal.locales` | string[] | `["en","es"]`. |
| `goal.texts` | map `lang → { title, description }` | Per-language headline text. |
| `steps[]` | object[] | Language-independent: `phrase`/`selector`, `action`, `hold`, `pressMs`, `waitForContent`; plus `captions: { en, es }`. |
| `expect` | object? | Asserted by the representative-set test (unchanged). |

**Validation**: `goal.category` matches a taxonomy category `dir`; both locales
supplied for `texts` and every step `caption`.

---

## 6. BrandingStandard

| Field | Value | Notes |
|-------|-------|-------|
| `logo` | `graditone` | The mark every clip wears (project default). |
| `annotationColour` | `#ff6c23` | Graditone orange (project default). |
| `titleCard` | `true` | On by default. |

**Rule** (FR-012, SC-004, SC-010): every variant either **omits** `democlip.logo`
and `democlip.annotationColour` (inheriting the defaults) or sets them to exactly
these values. Any other value is a violation and the flow must record a reviewed
reason — enforced by `catalog:check`.

---

## 7. Milestone

A coverage gate over the demos.

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | `M0`, `M1`, `M2`, `M3`. |
| `name` | string | e.g. "Category Baselines". |
| `minDemosPerCategory` | number | M1 = 3; M0 = 0; M2 = per-category floors. |
| `minDemosTotal` | number | M1 = 18; M2 = 53 (one demo per non-deferred capability). |
| `coverage` | `'none'` \| `'all-non-deferred'` | M2 = `all-non-deferred`. |
| `filesExpected` | number | `minDemosTotal × 2` (language pairs). |

**Gating rule** (FR-015, FR-016, FR-017, FR-018):
```
met(Mn) = count(demos in every category) ≥ minDemosPerCategory(Mn)
        ∧ count(demos) ≥ minDemosTotal(Mn)
        ∧ (coverage = 'none' ∨ every non-deferred capability has ≥ 1 demo)
        ∧ met(Mn-1)                     # later gates cannot pass earlier ones
```

**Gate table** (the `coverage:report` output):

| Milestone | min/category | min total | files | coverage |
|-----------|--------------|-----------|-------|----------|
| M0 | 0 | 0 | 0 | none |
| M1 | 3 | 18 | 36 | none |
| M2 | 3 (floors 7/12/11/12/7/4) | 53 | 106 | all non-deferred |

---

## 8. CoverageRow (derived view)

One row of the printed matrix: `capability.code`, `category.name`, `deferred`,
`demos[]`, `covered` (boolean), and for M2 the gap (a capability with no demo).
The matrix is **derived** from `taxonomy.yaml` reconciled with the files on disk —
it is never stored separately.

---

## Relationships

```
TaxonomyCategory 1 ──< Capability        (code)
Capability       * ──* Demo              (Capability.demos  ⇄  Demo.capabilities)
Demo             1 ──< LanguageVariant   (lang: en, es)
Demo             1 ──1 Plan              (id)
Demo             * ──1 TaxonomyCategory  (directory)
Milestone        * ──* Demo              (counts + coverage, derived)
```

## Derived invariants (checked by `catalog:check` / `coverage:report`)

1. Every directory under `demos/flows/` is a taxonomy `dir`; every flow file's
   stem is a demo `id` and its suffix is a `lang` in `{en, es}`.
2. Every demo has both variants; the pair is in parity (FR-023).
3. Every variant's branding matches §6 (FR-012).
4. Sum of holds + card allowance < 60 s per variant (FR-011).
5. `id` unique across the catalog (FR-008).
6. Every capability's `demos` exist; every non-deferred capability is covered at
   M2; deferred capabilities are neither covered nor missing (FR-017, FR-024).
