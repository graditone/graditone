# Graditone Glossary

The **ubiquitous language** of the Graditone / Musicore domain: the single set of
words we use in code, specs, documentation and conversation. When a term below has
a canonical type or field name, **use that name** — in identifiers, in prose, and
in review comments alike.

> **Status**: v0.2.0. This is a living document. It is maintained as
> the product evolves — see [How to maintain this glossary](#how-to-maintain-this-glossary).

## Canonical domain categories

These 14 categories are the **canonical domain categories** of Graditone. Other
documents map their own categories to them, so the categories stay consistent
across the project:

- [FEATURES.md](FEATURES.md) groups user-facing features by these categories.
- [demos/taxonomy.yaml](demos/taxonomy.yaml) maps each demo category to one or
  more of these.

This file is the **source of truth**: to rename a category or add a new one, change
it here first, then update the documents that reference it. Each category carries a
stable `id` (below) and a machine-readable marker in its section.

| id | Category | Section |
|----|----------|---------|
| `product-platform` | Product & platform | §1 |
| `score-model` | Score domain model | §2 |
| `time-value-objects` | Time & value objects | §3 |
| `events` | Events | §4 |
| `notation` | Notation & engraving | §5 |
| `analysis` | Phrase & difficulty analysis | §6 |
| `layout` | Layout & rendering | §7 |
| `import` | MusicXML import & compilation | §8 |
| `playback` | Playback | §9 |
| `practice` | Practice & training | §10 |
| `sessions-goals` | Sessions, goals & planning | §11 |
| `plugins` | Plugins & extension | §12 |
| `profiles-storage` | Users, profiles & storage | §13 |
| `architecture` | Architecture & process | §14 |

## How to read an entry

Terms are grouped by **bounded context** (the area of the system that owns them).
Each entry gives the meaning we agree on, plus where it lives in code and specs.

- **Code** column: the canonical Rust/TypeScript type, field, or module.
- **Source** column: the authoritative spec or doc for that concept.

---

## 1. Product & platform

<!-- category: product-platform -->

| Term | Meaning | Code / source |
|------|---------|---------------|
| **Graditone** | The product: a tablet-first practice app for interactive music scores. This is the name users see and the name in this glossary. | `frontend/index.html` (`<title>Graditone</title>`) |
| **Musicore** | The original project name, kept in the constitution and in the backend crate (`musicore-backend`). Refers to the same system as Graditone. Prefer **Graditone** in user-facing prose; **Musicore** survives only where it is already baked into code. | [Constitution](.specify/memory/constitution.md) |
| **Score** | A single piece of music as loaded into the app — the **aggregate root** of the music domain (see §2). A score is imported from MusicXML, never composed in-app. Not "song" in domain contexts. | `Score` |
| **PWA** | Progressive Web Application. Graditone is delivered as an installable, offline-first web app (service worker + IndexedDB) that also ships as an Android TWA. | [Frontend PWA](docs/frontend-pwa.md) |
| **Practice app** | The product's purpose statement: read and play along with scores, loop passages, train, and practice with feedback. Score *editing*, engraving and publishing are explicit **non-goals**. | [Constitution](.specify/memory/constitution.md) |
| **Tablet-first** | Interaction is designed for touch on tablets (iPad, Surface, Android), then adapted to desktop and phone. | [Constitution](.specify/memory/constitution.md) |

---

## 2. Score domain model

<!-- category: score-model -->

The hierarchy is fixed and mirrored one-to-one in Rust (backend) and TypeScript
(frontend). `Score` is the aggregate root: **all mutation flows through it.**

| Term | Meaning | Code |
|------|---------|------|
| **Aggregate root** | The single entry point that guards a cluster of entities and enforces their invariants. In the music domain this is `Score`. (The constitution's older name for it, **Timeline**, is the same concept.) | `Score` |
| **Score** | The whole piece: global events + instruments + structural annotations (repeats, voltas, octave shifts, dynamics) + derived analysis (phrases, difficulty). | `Score` — `backend/src/domain/score.rs` |
| **Instrument** | One musical part (e.g. "Piano", "Violin I"). Has an identity (`InstrumentId`), a display name, an `instrument_type` used for playback timbre, and one or more staves. | `Instrument` |
| **Staff** | One set of five lines. Owns voices and staff-scoped structural events (clef, key signature). A multi-staff instrument (e.g. piano) has several. | `Staff` |
| **Voice** | An independent melodic line within a staff. Owns interval events (notes) and rest events. Notes of the **same pitch** may not overlap within a voice (the overlap invariant). | `Voice` |
| **Note** | A pitched **interval event**: a start tick, a duration, and a MIDI pitch, plus notation attributes (spelling, beams, ties, slurs, articulations, fingering, velocity). | `Note` |
| **Rest / RestEvent** | A period of silence in a voice, with a duration and a glyph-selection hint. Interval event of silence. | `RestEvent` |
| **Entity** | An object with identity that persists over time (`Instrument`, `Staff`, `Voice`, `Note`). | — |
| **Value object** | An immutable, identity-less value defined only by its contents (`Tick`, `Pitch`, `BPM`, `Clef`, `KeySignature`, `NoteSpelling`). | — |
| **Domain error** | A business-rule violation surfaced by the aggregate: validation, not-found, duplicate, constraint violation. | `DomainError` |

> **Naming note — "session":** the word is used in two bounded contexts and must be
> qualified. A **practice session** is one run through an exercise in the practice
> engine (§10). A **Session** (capitalised, code `Session`) is a planned practice
> *block* in the Sessions plugin (§11).

---

## 3. Time & value objects

<!-- category: time-value-objects -->

| Term | Meaning | Code |
|------|---------|------|
| **PPQ** | Pulses Per Quarter note. Graditone fixes this at **960 PPQ**, the MIDI standard. Immutable: no runtime resolution changes. | — |
| **Tick** | A discrete time position on the 960-PPQ timeline. All timing is integer ticks; **no floating-point timing**. | `Tick` |
| **Measure** / **bar** | A metered unit bounded by barlines. "Measure" is the preferred term; "bar" is an accepted synonym. Measures are 0-based in data, 1-based in the UI. | `measure_end_ticks` |
| **Pitch** | A MIDI note number, 0–127. Middle C = 60. | `Pitch` |
| **BPM** | Beats per minute, valid range 20–400. | `BPM` |
| **NoteSpelling** | The enharmonic spelling of a pitch (`{step, alter}`): D♯ vs E♭ are the same MIDI pitch with different spellings. Preserved from MusicXML so notation stays faithful. | `NoteSpelling` |
| **Clef** | The symbol fixing which lines map to which pitches: `Treble`, `Bass`, `Alto`, `Tenor`. | `Clef` |
| **Key signature** | Sharps/flats count, `-7` (7 flats) to `+7` (7 sharps). Staff-scoped. | `KeySignature` |
| **Pickup** / **anacrusis** | An incomplete opening measure before the first downbeat. `pickup_ticks` records its length; 0 means none. The metronome phase-locks using it. | `pickup_ticks` |

---

## 4. Events

<!-- category: events -->

An **event** is something anchored at a tick. The domain splits events by
**duration** and by **scope**. This is a core constitutional distinction.

| Term | Meaning | Code |
|------|---------|------|
| **Structural event** | An event **without duration**, anchored at an exact tick (tempo, time signature, clef, key signature). | — |
| **Interval event** | An event **with duration**, spanning a tick range (notes, rests). | — |
| **Global structural event** | A structural event affecting the whole score: **Tempo** and **TimeSignature**. | `GlobalStructuralEvent` |
| **Staff structural event** | A structural event scoped to one staff: **Clef** and **KeySignature**. | `StaffStructuralEvent` |
| **TempoEvent** | A BPM value effective from a tick. | `TempoEvent` |
| **TimeSignatureEvent** | A meter (`numerator`/`denominator`) effective from a tick. | `TimeSignatureEvent` |
| **ClefEvent** | A clef effective from a tick, on a staff. | `ClefEvent` |
| **KeySignatureEvent** | A key signature effective from a tick, on a staff. | `KeySignatureEvent` |
| **DynamicMarking** | A sustained dynamic instruction (pp…fff) at a tick, on a staff, carrying a MIDI **velocity**. | `DynamicMarking` |
| **DynamicLevel** | The dynamic symbol from softest to loudest: PPP, PP, P, MP, MF, F, FF, FFF; each maps to a default velocity. | `DynamicLevel` |
| **GradualDynamic** | A crescendo or diminuendo **wedge** spanning a tick range. | `GradualDynamic` |
| **Velocity** | MIDI loudness 1–127 derived from dynamics; default 80 (mf) when unspecified. Drives playback gain. | `Note.velocity` |

---

## 5. Notation & engraving

<!-- category: notation -->

These are *notation features* the importer and layout engine understand. Most are
display-only; the ones with playback effect are noted.

| Term | Meaning | Effect |
|------|---------|--------|
| **Notehead** | The oval glyph of a note. Distinct from the **Note** (the musical event) that owns it. | display |
| **Stem** | The vertical line attached to a notehead; direction from MusicXML or computed. | display |
| **Beam** | A thick line joining consecutive short notes (8th and shorter); grouped into beam groups. | display |
| **Tie** | An arc connecting two notes of the **same pitch** into one sustained sound. Tied continuations re-attack nothing. | playback |
| **Slur** | A curved arc over notes indicating phrasing (legato). Does **not** affect playback; used for phrase detection. | display + analysis |
| **Staccato** | A dot articulation meaning the note is played short (duration roughly halved). | playback |
| **Augmentation dot** | A dot that lengthens a note (dotted = 1.5×, double-dotted = 1.75×); `dot_count`. | display |
| **Grace note** | An ornamental note with no rhythmic duration; smaller glyph. | display |
| **Accidental** | A sharp/flat/natural glyph. **Explicit/courtesy accidental** (`has_explicit_accidental`) is always shown, even if the key signature already implies it. | display |
| **Enharmonic** | Two spellings of one pitch (D♯ / E♭). Preserved via `NoteSpelling`. | display |
| **Ledger line** | A short line extending the staff for notes above/below its range. | display |
| **Chord** | Two or more notes sounding together (same onset tick). | display + practice |
| **Chord symbol** | A lead-sheet label (e.g. "Cmaj7") shown above the staff. | display |
| **Fingering** | A digit (1–5, or passed through) from MusicXML `<technical><fingering>`, placed above/below the notehead. | display |
| **Ottava / octave shift** | An 8va/8vb/15ma bracket that shifts **display** pitch by an octave (or two). Display-only — no playback transposition. | display |
| **Repeat barline** | A barline marker with type `Start` (forward repeat), `End` (backward repeat), or `Both`. Expanded for playback. | playback |
| **Volta bracket** | A first/second-ending bracket. First-ending notes are skipped on the repeat pass; second-ending notes play only on it. | playback |
| **Measure numbering** | The displayed number of a measure, derived from content and structure. | display |

---

## 6. Phrase & difficulty analysis

<!-- category: analysis -->

Derived, per-score analysis the backend computes after import.

| Term | Meaning | Code |
|------|---------|------|
| **Phrase** / **PhraseRegion** | A detected musical phrase: a measure range within one instrument, aligned to measure boundaries. Phrases drive goals and practice-task slicing. | `PhraseRegion` |
| **Hard boundary** | A structural boundary that always splits phrases: repeat barlines, volta brackets, and time/key signature changes at tick > 0. | `collect_hard_boundaries` |
| **Slur phrase** | A phrase detected by walking slur chains (the primary signal). | `detect_slur_phrases` |
| **Rest boundary** | A secondary phrase signal: all voices of the primary staff end in rests. | `detect_rest_boundaries` |
| **Fallback grouping** | When no slur defines a phrase, measures are grouped in regular 4-measure blocks. | `apply_fallback_grouping` |
| **Difficulty rating** | A computed score difficulty from **note density** and **polyphony**. | `DifficultyRating` |
| **Difficulty level** | The discrete classification: **Easy** (< 2.5), **Medium** (2.5–3.5), **Hard** (> 3.5). | `DifficultyLevel` |
| **Density rate** | The combined difficulty number (0.6 × note density + 0.4 × polyphony) used to pick the level. | `density_rate` |
| **Polyphony** | The number of notes sounding simultaneously at a sample point. | `compute_bar_polyphony` |

---

## 7. Layout & rendering

<!-- category: layout -->

The **layout engine** (Rust/WASM) is the **sole authority** over spatial geometry
(Constitution Principle VI). The renderer only *draws* what the engine computed.

| Term | Meaning | Code |
|------|---------|------|
| **Layout engine** | The Rust/WASM `compute_layout` pipeline that computes *all* positions, spacing, and bounding boxes. There is exactly one. | `backend/src/layout/` |
| **CompiledScore** | The serialized `Score` (as `ScoreDto` JSON) handed to the layout engine as input. | `ScoreDto` |
| **GlobalLayout** | The layout engine's output: systems, glyph runs, barlines, arcs and bounding boxes. | `GlobalLayout` |
| **System** | One horizontal line of music (a run of measures). A score is broken into systems to fit the width. | `System` |
| **Staff group** | The set of staves that belong to one instrument and are drawn together (e.g. piano treble + bass). | `staff_groups.rs` |
| **Glyph** | A single engraved symbol at a logical `(x, y)`, identified by an **SMuFL** codepoint. | `Glyph` |
| **SMuFL** | Standard Music Font Layout — the Unicode codepoint scheme for music symbols. Graditone uses the **Bravura** font. | — |
| **GlyphRun** | Consecutive glyphs sharing font, size, colour and opacity, packed into one SVG element for performance (the batching stage). | `GlyphRun` |
| **Logical unit** | The layout engine's coordinate unit; `units_per_space` (default 10) units per staff space. Origin top-left, Y increasing downward. | `units_per_space` |
| **Bounding box** | The rectangle an element or system occupies, used for layout and viewport math. | `bounding_box` |
| **Hit testing** | Mapping a tap/click to the note it landed on, using layout-engine geometry (never renderer math). | `layoutUtils.ts` |
| **Viewport virtualization** | Rendering only the systems currently visible; off-screen systems produce no DOM. | `getVisibleSystems()` |
| **Renderer** | The React/SVG layer that turns `GlobalLayout` into SVG. It may scale/translate visually but must not derive logical coordinates. | `LayoutRenderer.tsx` |
| **Incremental highlight** | Updating highlight colours on existing SVG nodes via `rAF`, without rebuilding the DOM. | `HighlightController.ts` |

---

## 8. MusicXML import & compilation

<!-- category: import -->

| Term | Meaning | Code |
|------|---------|------|
| **MusicXML** | The industry-standard score-exchange format Graditone imports (`.xml`), optionally ZIP-compressed as `.mxl`. | — |
| **Three-layer pipeline** | The importer chain: **Compression → Parser → Converter**. | `backend/src/domain/importers/musicxml/` |
| **MusicXMLDocument** | The intermediate representation produced by the parser, preserving MusicXML's own hierarchy. | `MusicXMLDocument` |
| **Divisions** | MusicXML's per-quarter-note resolution. Converted to 960 PPQ losslessly via fraction arithmetic. | `timing.rs` |
| **VoiceDistributor** | The converter component that distributes rhythmically overlapping notes into separate voices. | `VoiceDistributor` |
| **Import warning** | A non-fatal diagnostic, categorised as **OverlapResolution**, **MissingElements**, **StructuralIssues**, or **PartialImport**. | `ImportWarning` |
| **Partial import** | The result state when Error-level warnings occurred: the score loaded, but not everything parsed. | `partial_import` |
| **Schema version** | The version of the `ScoreDto` structure. Cached scores older than the current version are re-imported from the original file. | `SCORE_SCHEMA_VERSION` |
| **WASM bridge** | The `wasm-bindgen` adapter exposing `parse_musicxml()` and `compute_layout_wasm()` to JavaScript. | `backend/src/adapters/wasm/` |

---

## 9. Playback

<!-- category: playback -->

| Term | Meaning | Code |
|------|---------|------|
| **Playback** | Rendering a score to audio. State is `idle` / `loading` / `ready` / `playing` / `paused` / `stopped` / `error`. | `PlaybackStatus` |
| **Note extraction** | Turning the domain `Score` into a flat playable note list, expanding repeats and resolving ties. | `expandNotesWithRepeats`, `TieResolver` |
| **Repeat expansion** | Duplicating repeated sections and applying volta rules to produce a continuous playback sequence. | `RepeatNoteExpander.ts` |
| **Tie resolution** | Merging a tie chain into one event with the combined duration (no re-attack at the tie boundary). | `TieResolver.ts` |
| **Windowed scheduling** | Scheduling notes in a rolling window (10 s lookahead, 4 s refill) to avoid timeline bloat on mobile. | `PlaybackScheduler.ts` |
| **Transport** | The Tone.js timeline clock that schedules audio events. | `Tone.Transport` |
| **Sampler** | The primary audio source: Salamander piano samples; `PolySynth` is the fallback. | `ToneAdapter.ts` |
| **Tempo multiplier** | The user's playback speed factor (0.10×–2.0×), applied on top of the score's tempo. | `tempoMultiplier` |
| **Effective tempo** | `originalBpm × tempoMultiplier` — the tempo actually heard. | `ScorePlayerState.bpm` |
| **Score-defined tempo** | The tempo marked *in the score*, used as the starting tempo (not a fixed 120 BPM). | `TempoEvent` |
| **BPM floor** | A guard so playback never drops below 10 BPM regardless of the multiplier. | — |
| **Seek** | Jumping playback to a tick (e.g. by tapping a note). | `seekToTick` |
| **Loop region** | A practice range defined by **pinning** a start note and a second note; playback repeats within it. Tapping inside clears it. | `PluginScorePlayerContext` |
| **Pin** | Long-pressing a note to mark a loop start (green highlight). | — |
| **Auto-scroll** | Following the playback position horizontally, with manual scroll taking over until the next note. | `ScrollState` |
| **Playback highlight** | The visual cursor marking the notes currently sounding. | `highlightedNoteIds` |
| **Hand mode** | Which staves sound during playback: `both`, `right`, or `left`. | `HandMode` |
| **Instrument part / mixer** | A per-instrument audio channel with mute and volume, for multi-instrument scores. | `InstrumentMixerState` |
| **Accompaniment** | A non-piano part (e.g. violin) played alongside the player's piano part. | `useAccompaniment.ts` |
| **Metronome** | The audible beat click. Reads BPM and time signature from the score; distinguishes **downbeats**. State includes `active` and `armed`. | `MetronomeState` |
| **Armed metronome** | A deferred-start state: the metronome waits and starts in sync with the player's **first note**, rather than immediately. | `MetronomeState.armed` |
| **Subdivision** | The metronome's beat division: 1 = quarter, 2 = eighth, 4 = sixteenth. | `MetronomeSubdivision` |

---

## 10. Practice & training

<!-- category: practice -->

The **Practice View** and **Train** plugins. A **practice session** here is one run
through an exercise — distinct from a planned Session (§11).

### Practice View

| Term | Meaning | Code |
|------|---------|------|
| **Practice View** | The built-in plugin for structured practice with real-time feedback. | `practice-view-plugin` |
| **Score Practice** | Practice against the notes of a loaded score; the engine knows the **expected** notes and judges accuracy and timing. | `PracticeState` |
| **Free Practice** | Practice with no expected notes: the app detects and records what you play (no scoring against a target, never strict). | `useFreePractice.ts` |
| **Exercise** | The ordered list of note/chord entries to play through. | `PracticeNoteEntry[]` |
| **Target note** | The current entry the player must match, pointed at by `currentIndex`. | `PracticeState.currentIndex` |
| **PracticeMode** | The session state machine: `inactive` → `waiting` → `active` / `holding` → `complete`, plus `tempo-stopped`. | `PracticeMode` |
| **Hold** | When a written duration must be sustained (≥90% of the note's duration) before advancing; a progress bar shows it. | `holding` |
| **Early release** | Releasing a required hold before the threshold. Scored at half credit and never a "released too early" false positive above the threshold. | `early-release` |
| **Note outcome** | The per-note result: `correct`, `correct-late`, `wrong`, `pending`, `early-release`, or `auto-advanced`. | `NoteOutcome` |
| **Timing deviation** | How far a note was off: `relativeDeltaMs` (interval drift) or, in strict mode, signed `beatDeltaMs`. | `PracticeNoteResult` |
| **Strict tempo mode** | With the metronome on, Score Practice judges every note against an absolute tempo grid; **three consecutive timing failures stop the session**. Off in Free Practice. | `strictMode`, `strictTempo.ts` |
| **Grace note (strict)** | The first accepted note after a start, loop, tempo change, or re-arm is not judged; it anchors the tempo grid. | `strictAnchor` |
| **Tempo stop** | The terminal `tempo-stopped` state caused by three strict failures; the results window explains why. | `tempo-stopped` |
| **Practice score** | The 0–100 accuracy figure for a completed or partial practice. | `computePracticeScore` |
| **Grade** | A qualitative tier shown with the score (Perfect / Excellent / Good / Keep going / Keep practicing). | — |
| **Repractice** | Re-running an exercise immediately after a result. | `handlePracticeToggle` |
| **Replay** | Reviewing a completed practice from a frozen **PerformanceRecord** (or a **PartialPerformanceRecord** when stopped mid-way). | `PerformanceRecord` |
| **Saved practice** | A persisted practice with a `completionStatus` of `complete` or `partial`. | `SavedPractice` |
| **MIDI input** | Playing via a hardware MIDI keyboard. | `useMidiConnectivity.ts` |
| **Pitch detection** | Microphone-based pitch recognition (a shared AudioWorklet stream); events carry pitch metadata only — never raw audio. | `PluginPitchEvent` |
| **Virtual keyboard** | A shared on-screen piano, defined once and reused by plugin views; can light keys in step with playback. | `context.components.VirtualKeyboard` |

### Train

| Term | Meaning | Code |
|------|---------|------|
| **Train** | The built-in piano-training plugin: a generated exercise with scoring (distinct from Score Practice). | `train-view` |
| **Exercise preset** | The source of exercise notes: **Random**, **C Major scale**, or **Score preset** (from a loaded score). | `TrainPlugin.tsx` |
| **Complexity level** | A one-click preset — **Low / Mid / High** — configuring notes, clef, and tempo. | `train-complexity-level-v1` |
| **Train phase** | The Train state machine: **Countdown → Playing → Results**. | — |

---

## 11. Sessions, goals & planning

<!-- category: sessions-goals -->

The Sessions plugin (external). A **Session** here is a *planned practice block*,
not a practice-engine session.

| Term | Meaning | Code |
|------|---------|------|
| **Session (practice block)** | A named, ordered block of practice work. | `Session` |
| **Session status** | `scheduled` (planned for a date) → `active` (at most one at a time) → `closed` (terminal). | `SessionStatus` |
| **Session task** | A planned activity within a session: a score region, staff, loop count, tempo and a pass mark. | `SessionTask` |
| **Task status** | `todo` → `in-progress` → `done` (terminal), or → `failed` → retry (new round). | `TaskStatus` |
| **Region** | The part of a score a task targets: the **whole score** or a **measure range**. | `regionType` |
| **Staff index** | Which staff a task targets: `0` = right hand, `1` = left hand, `-1` = both. | `staffIndex` |
| **Minimum result** | The practice score (0–100) a task needs to be marked *done*. | `minResult` |
| **Loop count** | How many attempts per round before an unmet task is *failed*. | `loopCount` |
| **Linked practice** | A saved practice attached to a task, with its score, round and completion status. | `TaskLinkedPractice` |
| **Session activity** | A logged practice event in a session (the earlier activity model). | `SessionActivity` |
| **Goal** | A target to learn a score phrase; owns its tasks and the sessions that schedule them. | `Goal` |
| **Goal type** | The kind of goal; initially only `learn-score-phrase`. | `GoalType` |
| **Goal status** | `active` → `completed` (automatically, when all its tasks are `done`). | `GoalStatus` |
| **Phrase group** | A goal's phrase split into per-region work items used for distribution. | `GoalPhraseGroup` |
| **Task distribution** | Packing a goal's phrase groups into sessions under a time budget. | `distributeTasks` |
| **Available time** | A session's practice-time budget in seconds; `0`/unset means unlimited. | `availableTime` |
| **Estimated duration** | Computed practice time (seconds) a task needs to reach its minimum result. | `estimatedDurationSecs` |
| **Per-goal cap** | With several active goals, each may contribute at most 40% of a session's available time. | 40% cap (Feature 087) |

---

## 12. Plugins & extension

<!-- category: plugins -->

| Term | Meaning | Code |
|------|---------|------|
| **Plugin** | A self-contained view that registers with the host through the **Plugin API** and renders alongside the score. | `plugin.json` |
| **Plugin API** | The versioned contract between host and plugins (`pluginApiVersion`). The current version is high and backwards-compatible. | `frontend/src/plugin-api/types.ts` |
| **PluginManifest** | A plugin's descriptor: id, name, version, API version, entry point, `type`, `view`, icon, order. | `PluginManifest` |
| **Plugin type** | `core` (featured on the landing screen) or `common` (utility, in the nav bar only). | `PluginManifest.type` |
| **Plugin view** | Display mode: `full-screen` (owns the viewport) or `window` (host back-bar). | `PluginManifest.view` |
| **Host** | The app that loads plugins, manages their lifecycle, and supplies context. | `PluginStaffViewer.tsx` |
| **ScorePlayerContext** | The host-provided context giving a plugin score data, playback position, and selection events. | `context.scorePlayer` |
| **MetronomeContext** | The host-provided context giving a plugin metronome lifecycle and beat/tempo state. | `context.metronome` |
| **Recording context** | The host-provided context for microphone pitch events. | `context.recording` |
| **Host components** | Shared UI a plugin composes: `StaffViewer`, `ScoreRenderer`, `VirtualKeyboard`, `ScoreSelector`. | `context.components` |
| **Built-in plugins** | The in-repo plugins: Play Score, Train, Practice View, Virtual Keyboard, Guide. | `frontend/plugins/` |
| **Importable plugin** | A third-party plugin distributed as a **ZIP** and installed via the Plugin Manager. | `PluginManagerDialog.tsx` |

---

## 13. Users, profiles & storage

<!-- category: profiles-storage -->

| Term | Meaning | Code |
|------|---------|------|
| **Profile** | An isolated user identity on the device. All user state (scores, practices, sessions, goals, volume, plugin settings) is scoped to the active profile. | `Profile` |
| **Active profile** | The currently selected profile; shown at the rightmost toolbar position on every page and synced across tabs. | `graditone-active-profile` |
| **Profile scoping** | Prefixing localStorage keys with `profile:{id}:` and tagging IndexedDB records with `profileId`. | — |
| **IndexedDB** | The offline database (`graditone-db`) holding scores, practices, sessions, goals and trains. | — |
| **localStorage** | The browser key-value store for lightweight indexes and preferences. | — |
| **Service worker** | The PWA component caching assets for offline use and auto-updating on reload. | — |
| **My Scores** | The user's imported scores, persisted in IndexedDB and listed in the score picker. | — |
| **Preloaded scores** | Scores bundled with the app (e.g. the demo score, the scales library). | `PluginPreloadedScore` |
| **Scales library** | 48 preloaded scale scores (24 major + 24 natural minor, octaves 4 & 5) in circle-of-fifths order. | — |

---

## 14. Architecture & process

<!-- category: architecture -->

| Term | Meaning | Source |
|------|---------|--------|
| **Ubiquitous language** | This glossary: one consistent vocabulary across code, docs and discussion. A constitutional requirement. | [Constitution I](.specify/memory/constitution.md) |
| **Bounded context** | A boundary within which a term has one precise meaning (e.g. the music domain vs. the sessions domain). | [Constitution I](.specify/memory/constitution.md) |
| **Hexagonal architecture** | Ports & adapters: the domain is independent of frameworks, storage and UI; adapters (WASM, REST, CLI) connect at the edges. | [Constitution II](.specify/memory/constitution.md) |
| **Port** | An interface the domain needs (persistence) or offers (commands, queries). | `backend/src/ports/` |
| **Adapter** | An implementation of a port for an external system (WASM bindings, REST API, CLI, in-memory store). | `backend/src/adapters/` |
| **Layout engine authority** | The Rust/WASM engine is the *only* place spatial geometry is computed; frontends never calculate coordinates. | [Constitution VI](.specify/memory/constitution.md) |
| **Test-first** | Write a failing test before the code; no implementation without tests. | [Constitution V](.specify/memory/constitution.md) |
| **Regression prevention** | Every bug fix starts with a failing test that stays in the suite. | [Constitution VII](.specify/memory/constitution.md) |
| **Spec** | A feature specification under `specs/###-name/` (spec, plan, tasks, data-model, contracts, quickstart). | [specs/ONBOARDING.md](specs/ONBOARDING.md) |

---

## Preferred vocabulary & disambiguations

Use the left column; the right column lists terms to avoid or qualify.

| Prefer | Over / qualify |
|--------|----------------|
| **Score** | "song", "piece" (in domain/code contexts) |
| **Measure** | "bar" (accepted, but pick one per document) |
| **Note** (the event) | "note" meaning the glyph — say **notehead** for the glyph |
| **Voice** | "track", "layer", "line" |
| **System** | "row", "line" (for a line of music) |
| **Instrument part** | "channel" (a channel is the audio routing, a part is the music) |
| **Practice session** | bare "session" when it might mean a planned **Session** |
| **Session** (practice block) | "plan", "block" |
| **Practice View / Train** | "train mode" (Train is its own plugin) |
| **Free Practice / Score Practice** | bare "practice" where the mode matters |
| **Tick / 960 PPQ** | "time", "position", "beats" for timing in the domain |
| **Velocity** | "volume" (volume is the audio level; velocity is the note's MIDI loudness) |
| **Graditone** | **Musicore** (use the original name only where code already does) |

---

## How to maintain this glossary

This document is part of the delivery, not an afterthought.

1. **Add a term when you introduce a concept.** If a spec introduces a new domain
   noun or renames one, add or update its entry here **before** the spec is closed.
2. **Keep names canonical.** If the code's type/field name changes, update the entry
   so the glossary never drifts from the source of truth.
3. **Qualify collisions.** When a word is reused across contexts (e.g. *session*),
   record the disambiguation rather than letting the two meanings blur.
4. **Bump the version.** Update `Status` (vX.Y.Z) and the changelog below on each
   substantive change — a new context is a minor bump, a rename is a patch.
5. **Run the checklist.** The [Documentation Update
   Checklist](docs/doc-update-checklist.md) and [Constitution
   §Documentation Currency](.specify/memory/constitution.md) both require the
   glossary to be updated when terminology changes.

### Sources of truth

When this glossary and another document disagree, the **code** wins, then the
**spec**, then this glossary. The main sources feeding this document:

- Music domain: [`backend/src/domain/`](backend/src/domain/) ·
  [docs/musicxml-processing.md](docs/musicxml-processing.md) ·
  [docs/wasm-engine.md](docs/wasm-engine.md)
- Layout & render: [docs/layout-engine.md](docs/layout-engine.md) ·
  [docs/svg-renderer.md](docs/svg-renderer.md)
- Playback & practice: [FEATURES.md](FEATURES.md) ·
  [docs/plugin-system.md](docs/plugin-system.md)
- Plugins: [PLUGINS.md](PLUGINS.md) · [`frontend/src/plugin-api/types.ts`](frontend/src/plugin-api/types.ts)
- Principles: [.specify/memory/constitution.md](.specify/memory/constitution.md)

### Changelog

| Version | Date | Change |
|---------|------|--------|
| 0.1.0 | 2026-12-09 | First version: music domain, analysis, layout, playback, practice, sessions/goals, plugins, profiles. |
| 0.2.0 | 2026-12-09 | Add canonical domain-category ids as the source of truth; FEATURES.md and demos/taxonomy.yaml map to them. |
