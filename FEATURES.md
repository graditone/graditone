# Graditone Features

**Live App**: [https://graditone.com/](https://graditone.com/)

A tablet-first practice app for interactive music scores — play along, loop passages,
train your sight-reading, and track practice over time. Works on tablets, desktops,
laptops, and phones.

---

## How this document is organised

Features are grouped by **category**, aligned with the domain areas of the
[glossary](GLOSSARY.md) so the two documents speak the same language. Where a
category covers an existing user journey, it also maps to a category of the
[demo feature taxonomy](demos/taxonomy.yaml).

| # | Category | Covers | Glossary | Demo taxonomy |
|---|----------|--------|----------|---------------|
| 1 | **Getting Started** | Landing, launcher, themes, first run | §1 Product & platform | A Getting Started |
| 2 | **Score Library & Import** | Finding and loading scores | §8 Import · §13 Storage | E Score Library |
| 3 | **Score Display & Notation** | Rendering the score | §2 Model · §5 Notation · §7 Layout | B Play · E Library |
| 4 | **Score Analysis** | Phrases and difficulty | §6 Phrase & difficulty | B Play · D Practice |
| 5 | **Playback** | Listening and transport | §9 Playback | B Play |
| 6 | **Practice** | Score and free practice | §10 Practice & training | D Practice |
| 7 | **Train** | Guided note-reading exercises | §10 Practice & training | C Train |
| 8 | **Sessions & Goals** | Planning and tracking | §11 Sessions, goals & planning | F-5 (external plugin) |
| 9 | **Plugins & Extensibility** | Built-in and third-party views | §12 Plugins & extension | F More Views & Extensibility |
| 10 | **Profiles, Settings & Localisation** | Who you are and how it looks | §13 Users & profiles | A Getting Started |
| 11 | **Platform & Offline** | PWA, install, devices | §1 Product · §13 Storage | A Getting Started |
| 12 | **Technology & Architecture** | The engine underneath | §14 Architecture & process | — |
| 13 | **Development & Demo Tooling** | Building and demoing | §14 Architecture & process | — |

> A capability's demo coverage is tracked in [`demos/taxonomy.yaml`](demos/taxonomy.yaml)
> (`npm run coverage:report`), not here. This document is the human-readable feature
> reference.

---

## Quick Start

**Try it now**: [https://graditone.com/](https://graditone.com/)

1. **Launch the app** — opens with a demo score
2. **Import your score** — use "Import Score" to load a MusicXML file
3. **Play and explore** — use playback controls to listen and follow along
4. **Install** — add to your home screen for an app-like experience

---

## 1. Getting Started

- **Landing screen & plugin launcher** — the entry point listing the app's core
  modes (Play, Train, Practice, Guide) plus the score library and settings.
- **Demo score** — opens on first launch for immediate exploration; a fresh profile
  starts here.
- **Ten warm landing themes** (Feature 039) — a persistent navbar switcher cycles
  ten WCAG 2.1 AA-compliant colour-and-typography variants, deep-linkable via URL
  hash (`/#ember`, `/#saffron`, …).

  | # | Name | Heading font | Feel | # | Name | Heading font | Feel |
  |---|------|-------------|------|---|------|-------------|------|
  | 1 | Ember | Space Grotesk Bold | Deep orange, earthy | 6 | Honey | Inter Bold | Bright amber yellow |
  | 2 | Saffron | IBM Plex Sans Bold | Golden amber | 7 | Coral | Space Grotesk Bold | Vivid orange-red |
  | 3 | Sienna | Inter SemiBold | Warm brown, calm | 8 | Marigold | IBM Plex Sans SemiBold | Golden orange |
  | 4 | Terracotta | Space Grotesk SemiBold | Clay red, grounded | 9 | Blush | Inter Bold | Pink-rose |
  | 5 | Paprika | IBM Plex Sans Bold | Crimson rose | 10 | Rust | Space Grotesk Bold | Dark rust brown |

  Self-hosted fonts (Inter, IBM Plex Sans, Space Grotesk — 4 weights each) ship in
  `public/fonts/`, are PWA/offline-ready, and each theme's `noteColor1/2/3` palette
  feeds the landing animation.

- **Help & Guide** — a built-in documentation view (the 📖 Guide) with a single
  scrollable reference covering every feature; see [§9 Plugins](#9-plugins--extensibility).

**Specs**: `specs/039-landing-page-redesign/`, `specs/001-docs-plugin/`

---

## 2. Score Library & Import

- **Preloaded scores** — a bundled catalogue ready to open with one tap, plus the
  demo score.
- **MusicXML import** — load standard `.mxl` / `.xml` / `.musicxml` files with
  resilient error handling:
  - **Overlapping-note resolution** — distributes notes automatically into multiple
    voices.
  - **Structural-issue recovery** — tolerates invalid notes (zero duration,
    malformed data) instead of failing the import.
  - **Import warnings** — detailed diagnostics categorised as `OverlapResolution`,
    `StructuralIssues`, `MissingElements`, `PartialImport`; partial imports load
    what they can.
  - **Validated with real-world files** — Moonlight Sonata, Bach Preludes, Mozart
    Sonatas, Chopin Préludes.
- **Load dialog** — collapsible, grouped sources (demo, preloaded, My Scores,
  Scales) so many scores stay navigable.
- **My Scores** — imported files persist locally (IndexedDB) and appear in a
  "My Scores" section of the score picker; they survive reloads; duplicate file
  names are auto-suffixed; each entry has a × delete with a 5-second undo.
- **Scales library** — 48 preloaded scale scores (24 major + 24 natural minor,
  octaves 4 & 5) in circle-of-fifths order, in a collapsible "Scales" group.
- **Offline persistence** — scores remain available across reloads without a
  network connection.

---

## 3. Score Display & Notation

- **High-fidelity notation** — SMuFL music font (Bravura) with correct glyph
  placement.
- **Multiple clefs** — Treble, Bass, Alto, Tenor.
- **Time signatures** — all standard signatures (2/4, 3/4, 4/4, 6/8, 9/8, 12/8),
  with correct measure boundaries, barlines, and glyphs derived from import.
- **Key signatures** and **accidentals**, preserving the original **enharmonic
  spelling** (D♯ vs E♭) and showing explicit/courtesy accidentals.
- **Stacked staves view** — piano and other multi-staff instruments drawn as a
  staff group.
- **Accurate pitch positioning** with **ledger lines**.
- **Chord symbols** displayed above the staff.
- **Proportional spacing** based on musical timing.
- **Ties, slurs, and beams** — ties connect same-pitch noteheads across measures
  and chains (partial ties show arcs only on tied pitches); slurs curve over
  phrases; beams group short notes.
- **Ottava brackets** (8va/8vb/15ma) for display transposition.
- **Phrase overlay** — optional colour bands marking detected phrases (see §4).
- **View-only** — a read-and-play experience; score editing is deliberately out of
  scope.
- **Dark mode for the score** — customisable colours via the renderer config.
- **Smooth scrolling on long scores** — viewport virtualization renders only
  visible systems; 1000+ notes at 60 fps.

---

## 4. Score Analysis

Derived automatically after import and used by playback, practice, and goals.

- **Phrase detection** (Feature 062) — identifies musical phrases per instrument,
  aligned to measure boundaries, from slur chains (primary), rest boundaries
  (secondary), and 4-measure fallback grouping; split at repeat/volta and
  time/key-signature boundaries.
- **Difficulty rating** (Feature 055) — an Easy / Medium / Hard classification
  computed from **note density** and **polyphony**, per score or per region.
- **Phrase navigation** — show, step through, and reproduce phrases during playback.

---

## 5. Playback

- **Audio playback** — Web Audio via Tone.js (Salamander piano samples, with a
  synth fallback).
- **Transport controls** (Feature 033) — Play, Pause, Stop, and a live elapsed-time
  display (`mm:ss`); all controls are disabled while the audio engine initialises,
  and audio tears down when the view closes.
- **Canvas tap** — tap the score to toggle play/pause without the toolbar.
- **Note highlighting** — a visual cursor tracks the notes currently sounding.
- **Auto-scroll** — follows the playback position; manual scrolling takes over
  until the next note.
- **Seek & navigation** — short-tap a note to seek to its tick; jump to a measure;
  a dedicated return-to-start button seeks to tick 0 (or to the pinned loop start).
- **Pin & loop** — long-press a note to pin a loop start; long-press a second note
  to create a loop region; long-press inside the loop to clear it. Playback repeats
  within the region.
- **Tempo control** (Feature 083) — a slider from **10% to 200% in 1% steps**, with a
  **BPM floor** so playback never drops below 10 BPM (a tooltip explains the
  effective minimum), a **±3% snap zone** at 100% with a tick mark, and a
  **snap-to-score-tempo** action.
- **Score-defined tempo** — playback starts at the tempo marked in the score (e.g.
  60 BPM for the Chopin Nocturne) rather than a fixed 120 BPM.
- **Tied-note playback** (Feature 051) — tied notes sound as one sustained note with
  the combined duration (no re-attack); partial-tie chords sustain only the tied
  pitch.
- **Dynamic volume** (Feature 063) — MusicXML dynamics (pp–ff, crescendo/diminuendo)
  are parsed into per-note velocity with a perceptually even (square-root) gain
  curve; MIDI CC7/CC11 supported for live input; a persisted master volume slider;
  a limiter prevents clipping.
- **Multi-instrument playback** (Feature 088) — each part gets its own audio channel
  with mute and volume; **one-hand playback** (Feature 084) can play only the
  right or left staff; a non-piano **accompaniment** part can play alongside.
- **On-screen keyboard follows playback** (Feature 104) — the shared virtual keyboard
  lights the keys currently sounding while the engine keeps producing the audio; it
  stays playable by hand and auto-sizes to the piece's pitch range.
- **Optimised rendering** — zero audio glitches on mobile: incremental highlight via
  `requestAnimationFrame` (no DOM rebuild), O(log n) note lookup, device-adaptive
  frame rate (30 Hz mobile / 60 Hz desktop), and a ref-based tick source.

**Specs**: `specs/033-play-score-plugin/`, `specs/083-tempo-metronome-practice/`,
`specs/063-midi-volume-control/`, `specs/088-piano-violin-playback/`,
`specs/084-one-hand-playback/`, `specs/104-play-virtual-keyboard/`

---

## 6. Practice

The Practice View plugin: note-by-note practice with real-time pitch and timing
feedback.

- **Score Practice** — play the highlighted notes of a loaded score one at a time;
  the engine knows the expected notes and grades accuracy and timing.
- **Free Practice** (Feature 092) — play without a score; the app detects and
  records what you play. Never strict.
- **Score preset** (Feature 034) — practice from any loaded score; clef and octave
  are derived automatically, with a "Change score" action and cached notes.
- **Note-duration holds** (Feature 042) — score sessions enforce written durations:
  a long note must be held for ≥90% of its duration before advancing; releasing
  early records an `early-release` (scored at 0.5×); a progress bar shows the hold.
- **Measure-boundary chord validation** (Feature 098) — a long chord is validated the
  moment its required hold is reached, including release at the next downbeat, with
  a small release margin (≤20%, capped at 1500 ms) so players can reposition.
- **Tied-note handling** (Feature 051) — a tie group is one practice event; only the
  independently-attacked note needs a key press.
- **Metronome** (Feature 083) — toggling it in the waiting state **arms** it: it
  waits and starts in sync with your **first note** (pulsing amber indicator; auto-
  disarms if you stop). The lifecycle (arm / deferred start / stop / re-arm) lives in
  one shared engine (Feature 097).
- **Strict tempo mode** (Feature 101) — with the metronome on, Score Practice judges
  every note against a tempo grid: a `Strict tempo` badge escalates green→amber→red,
  out-of-time notes flash the exact deviation, and **three consecutive misses stop
  the session**, with a results banner listing the three failing notes.
- **Live timing feedback** (Feature 096) — an out-of-time note flashes a large `±ms`
  overlay (~1s) that updates in place and never blocks input.
- **Results report** (Feature 095) — a per-note table shows signed timing deviation
  (`+120 ms`, `-80 ms`, …) alongside Correct/Wrong, with a timing chart.
- **Saved practice & replay** — save complete or partial practices, repractice
  immediately, or replay a frozen performance record.
- **Loop a section** and adjust **tempo** inside practice.
- **Inputs** — MIDI keyboard and microphone pitch detection (a shared stream;
  events carry pitch metadata only).
- **Accompaniment** (Feature 089) — a non-piano part plays alongside your practice.

**Specs**: `specs/031-practice-view-plugin/`, `specs/037-practice-view-plugin/`,
`specs/042-practice-note-duration/`, `specs/092-free-practice-option/`,
`specs/101-strict-tempo-mode/`, `specs/104-*`

---

## 7. Train

The Train plugin: guided note-reading exercises with scoring.

- **Exercise** — an on-screen keyboard session over a generated note sequence.
- **Exercise presets** (Feature 034) — **Random**, **C-major scale**, or **Score**
  (from any loaded score).
- **Complexity levels** (Feature 001) — one-click **Low / Mid / High** presets; e.g.
  Low = C-major scale, 8 notes, Treble, 40 BPM; High = random, 20 notes, Bass,
  100 BPM. The choice persists, and advanced parameters remain editable (clearing the
  level badge).
- **Step mode vs Flow mode** — advance note by note, or play continuously.
- **Inputs** — on-screen keyboard, microphone pitch detection, or MIDI keyboard.
- **Lifecycle** — a **Countdown → Playing → Results** phase state machine.
- **Scoring** — pitch accuracy and timing, with grade messages (Perfect, Excellent,
  Good, Keep going, Keep practicing).
- **Note durations & holds** (Feature 042) — written durations enforced for score
  presets; **tied notes** (Feature 051) count once.
- **Replay & Retry.**

**Specs**: `specs/034-practice-from-score/`, `specs/001-practice-complexity-levels/`,
`specs/042-practice-note-duration/`

---

## 8. Sessions & Goals

Provided by the **Sessions** plugin (distributed externally from this checkout).

- **Sessions** (Feature 060) — a named, ordered block of practice work; status flows
  `scheduled → active → closed` (at most one active at a time).
- **Scheduled sessions** (Feature 066) — plan a session for a future date from the
  unified date picker; activate it later; scheduled sessions survive eviction.
- **Session tasks** (Feature 061) — define what to practice: a score region, staff,
  loop count, tempo, and a pass mark; tasks move `todo → in-progress → done`, or
  `failed` and retried in a new round.
- **Goals** (Feature 067) — a target to learn a score phrase; a goal owns its tasks
  and the sessions that schedule them, and completes when all its tasks are done.
- **Task distribution** (Feature 070) — the planner packs a goal's phrase groups into
  sessions under a time budget (`availableTime`), estimating duration and difficulty
  per task.
- **Balanced multi-goal planning** (Feature 087) — with several active goals, each
  contributes at most **40%** of a session's time; excess phrases roll forward to the
  next session and are never dropped.

**Specs**: `specs/060-sessions-plugin/`, `specs/066-session-scheduling/`,
`specs/061-session-task-definition/`, `specs/067-practice-goals-tab/`,
`specs/070-session-task-distribution/`, `specs/087-one-goal-40pct-cap/`

---

## 9. Plugins & Extensibility

- **Extensible plugin system** — new interactive views register through the versioned
  **Plugin API** (currently v11) and render alongside the score.
- **Built-in plugins**:
  - **Play Score** (Feature 033) — load, browse, and play back scores (see §5).
  - **Train** (v2) — guided exercises with scoring (see §7).
  - **Practice View** — note-by-note practice (see §6).
  - **Virtual Keyboard** (Feature 104) — a shared on-screen piano defined once
    (`context.components.VirtualKeyboard`) and reused by plugin views.
  - **Guide** — the built-in documentation view (Feature 001-docs-plugin): a fully
    static, theme-aware scrollable reference, always rightmost in the nav bar.
- **Importable plugins** — third-party plugins distributed as **ZIP** packages and
  enabled/disabled from the Plugin Manager.
- **Shared host components** — `StaffViewer`, `ScoreRenderer`,
  `VirtualKeyboard`, and `ScoreSelector` are provided by the host so plugin views
  need no layout maths (Constitution Principle VI).
- **Plugin theming** — a plugin inherits the active theme through `--color-*` design
  tokens, so it matches every landing variant.
- **External-plugin e2e** — a documented approach for adding Playwright smoke tests
  to plugins in `plugins-external/`; see
  [`docs/e2e-external-plugins.md`](docs/e2e-external-plugins.md).

**Specs**: `specs/030-plugin-architecture/`, `specs/048-plugin-manager-dialog/`,
`specs/104-play-virtual-keyboard/`. See [PLUGINS.md](PLUGINS.md) for the API.

---

## 10. Profiles, Settings & Localisation

- **User profiles** (Feature 080) — multiple isolated profiles on one device; the
  active profile is shown at the rightmost toolbar position on every page and stays
  in sync across tabs. All user state (scores, practices, sessions, goals, volume,
  plugin settings) is scoped to the active profile.
- **Interface language** (Features 073, 075) — English and Spanish across the whole
  UI, including all built-in plugins; locale parity between `en.json` and `es.json`
  is enforced by a regression test.
- **Display settings** — dark mode and master volume.
- **Tempo persistence** — the chosen playback tempo is remembered per score.

**Specs**: `specs/080-user-profile-support/`, `specs/073-landing-page-i18n/`,
`specs/075-core-plugins-i18n/`

---

## 11. Platform & Offline

- **Progressive Web App** — offline-first, installable ("add to home screen"), and
  auto-updating on reload.
- **Offline storage** — scores and user data persist locally via IndexedDB; a service
  worker caches assets and the WASM engine.
- **Android app** — distributed on Google Play as a Trusted Web Activity (TWA)
  wrapping the PWA (Android 9.0+).
- **Tablet-first, touch-friendly** — minimum 44×44 touch targets, gesture-friendly
  controls, portrait/landscape support, responsive layout across phone–desktop.
- **Cross-platform** — iOS Safari, Chrome, Edge.

**Browser requirements**: Chrome/Edge 57+, Safari 11+. Target devices: iPad,
Surface, Android tablets.

> **Platform note**: MIDI input is unavailable on iOS Safari (browser limitation);
> all other features work across supported platforms.

---

## 12. Technology & Architecture

- **Rust/WASM music engine** — the domain and layout engine compile to WebAssembly
  and run in-browser; a REST API and CLI adapters exist for server-side use.
- **Precision timing** — 960 PPQ integer arithmetic throughout; no floating-point
  timing.
- **Domain-Driven Design** — an explicit music domain model with
  `Score → Instrument → Staff → Voice → Note/Rest` (see the [glossary](GLOSSARY.md)).
- **Hexagonal architecture** — the domain is independent of frameworks and storage;
  WASM, REST, and CLI are adapters.
- **Layout Engine Authority** — the Rust/WASM layout engine is the *sole* authority
  over spatial geometry; the renderer draws and may scale but never computes logical
  coordinates.
- **Performance** — 120 KB WASM (gzipped), 36 KB layout JSON for a 100-measure score,
  <16 ms frame time; binary-search viewport queries and glyph-run batching.
- **Test-first development** — behaviour is covered by unit, integration, contract,
  and E2E tests (hundreds passing), enforced by `npm test` and pre-commit hooks.

See [docs/architecture.md](docs/architecture.md) and the
[constitution](.specify/memory/constitution.md).

---

## 13. Development & Demo Tooling

Developer-facing tooling that also improves the product (accessibility annotations).

- **Demo flow authoring** (Feature 102) — draft a demo video's flow file from a
  plain-language goal, grounded on the app's own accessibility annotations rather
  than a hand-maintained selector catalogue: a generated element index
  (`npm run catalog:find`), flow generation (`npm run flow:author`), and improved
  ARIA roles/names/test handles on demo-relevant controls (guarded by a coverage
  check).
- **Demo feature catalog** (Feature 103) — a committed, bilingual (< 1 min) demo
  catalogue driven by [`demos/taxonomy.yaml`](demos/taxonomy.yaml): a six-category
  taxonomy, one English/Spanish flow file per demo, a sub-minute budget check
  (`npm run catalog:check`), and milestone gates. See [demos/README.md](demos/README.md).

**Specs**: `specs/102-demo-flow-generation/`, `specs/103-demos-feature-catalog/`

---

## See Also

- [GLOSSARY.md](GLOSSARY.md) — the ubiquitous language behind these features
- [PLUGINS.md](PLUGINS.md) — Plugin API and built-in plugins
- [demos/taxonomy.yaml](demos/taxonomy.yaml) — the demo coverage matrix
- [docs/architecture.md](docs/architecture.md) — system architecture
- [README.md](README.md) — project overview and quick start

---

**Version**: 1.0 (viewer + practice + training + sessions)  
**Updated**: December 2026
