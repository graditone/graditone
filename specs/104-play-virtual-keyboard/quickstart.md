# Quickstart — Validating the Reusable Virtual Keyboard in the Play Plugin

**Feature**: `104-play-virtual-keyboard`
**Contracts**: [contracts/plugin-api-v10.md](./contracts/plugin-api-v10.md), [contracts/virtual-keyboard-component.md](./contracts/virtual-keyboard-component.md)
**Data model**: [data-model.md](./data-model.md)

This guide proves the feature end-to-end. It is a validation/run guide only — implementation details live in `tasks.md`.

---

## Prerequisites

- Node.js (see repo `.nvmrc`) and npm installed.
- Dependencies installed in `frontend/`:
  ```bash
  cd frontend && npm install
  ```
- For e2e: Playwright browsers installed:
  ```bash
  cd frontend && npx playwright install
  ```

---

## 1. Automated checks (fastest)

Run from `frontend/`:

```bash
# Type-check + lint + unit tests (the project's standard gate)
npm run validate

# Just the unit tests
npm test -- --run
```

Expected: type-check, ESLint (including the plugin import-boundary rule and theme-colour check), and the Vitest suite all pass.

### Targeted suites

```bash
# Reusable keyboard component (contract C-1…C-12)
npx vitest run src/components/VirtualKeyboard

# Plugin API additions (version bump + activeNotePitches)
npx vitest run src/plugin-api

# Play plugin: toggle + follow-along wiring
npx vitest run plugins/play-score

# Standalone keyboard plugin: behaviour unchanged after extraction (regression)
npx vitest run plugins/virtual-keyboard
npx vitest run plugins/train-view
```

Expected:
- `plugin-api.test.ts` asserts `PLUGIN_API_VERSION === '10'`.
- `scorePlayerContext.test.ts` covers `activeNotePitches` (empty when stopped, populated when playing, reflects paused position).
- Play plugin tests show the toggle changes keyboard visibility and that `activeMidiNotes` is wired from `playerState.activeNotePitches`.
- Standalone keyboard and train-view tests are green **without behaviour changes** — proving the extraction did not regress them (Principle VII).

---

## 2. Manual validation (dev server)

```bash
cd frontend && npm run dev
```

Then, in the browser:

### Scenario A — Toggle (spec US1)

1. Open the **Play** plugin from the landing screen / nav.
2. Confirm a **keyboard icon** sits in the top toolbar **immediately to the left of the profile icon**.
3. Tap it → the keyboard panel appears; the icon shows an active state.
4. Tap it again → the panel disappears; the icon returns to inactive.
5. Reload the page and reopen Play → the keyboard starts hidden (FR-013).

**Expected**: panel appears/disappears within ~300 ms (SC-001); no effect on the score or toolbar.

### Scenario B — Follow-along during playback (spec US2) — the core outcome

1. In Play, open the keyboard and load a score from the catalogue.
2. Press **Play**.
3. Watch the keyboard as the score sounds.

**Expected**:
- The keys for the notes currently sounding light up in step with the music (FR-006).
- Chords light up all their keys together.
- Notes outside the visible range cause the keyboard to scroll so the sounding keys stay visible (FR-008).
- **Pause** / **Stop** → all score-driven keys clear (FR-007).
- **Seek** to a new position while paused → no keys remain lit.

### Scenario C — Play by hand (spec US3)

1. With the keyboard shown, tap several keys.

**Expected**: each key sounds immediately and shows a pressed highlight; playback position, tempo, loop and pins are unchanged (FR-012).

### Scenario D — Reuse (spec US4)

1. Open the **standalone Virtual Keyboard** view (if visible in nav) and compare with the keyboard in Play.

**Expected**: identical key layout, colours, pressed-key behaviour, and octave controls — one shared implementation (FR-004, FR-005).

### Scenario E — Offline (FR-015)

1. Enable offline mode in DevTools (Network → Offline) and repeat Scenario B.

**Expected**: the keyboard still appears, plays, and follows the score.

---

## 3. End-to-end smoke test

```bash
cd frontend && npm run test:e2e -- play-virtual-keyboard
```

Expected: `e2e/play-virtual-keyboard.spec.ts` passes — it opens Play, toggles the keyboard, loads a score, starts playback, and asserts that at least one key shows the score-driven pressed state and that it clears on stop.

> If the dev server port is already taken, stop the other instance before running e2e (the capture/dev tooling depends on a single port).

---

## 4. Success signals (mapped to spec)

| Check | Spec criterion |
|-------|----------------|
| Panel toggles in a single tap within ~300 ms | SC-001 |
| ≥95% of sounding in-range notes light a key; clears within 1 s | SC-002 |
| A viewer can tell which keys produce the notes they hear | SC-003 |
| Playback/tempo/loop/pins unchanged | SC-004 |
| One keyboard definition reused across views | SC-005 |
| Key audio within ~100 ms of tap | SC-006 |
| Works offline | SC-007 |

---

## 5. Regression guard (Principle VII)

If any defect surfaces during validation:
1. Add a failing test that reproduces it (in the nearest suite above).
2. Fix the defect.
3. Confirm the new test and the full suite pass.
4. Record it in `spec.md` → *Known Issues & Regression Tests*.
