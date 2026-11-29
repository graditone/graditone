# Feature Specification: Reusable Virtual Keyboard in the Play Plugin

**Feature Branch**: `104-play-virtual-keyboard`
**Created**: 2026-11-29
**Status**: Draft
**Input**: User description: "Create from the existing virtual keyboard a module that can be used in the rest of the pluging to show a keyboard. In Play plugin the goal is that if you activate the virtual keyboard (using an icon in the top bar next to the left of the profile button) it will play the same notes than in the score."

## Assumptions

- **Source of the keyboard**: The shared keyboard is derived from the app's existing on-screen virtual keyboard, preserving its look, feel, and key-press behaviour so users see no inconsistency.
- **"Top bar" placement**: The Play plugin's top toolbar is the bar that already hosts the play/pause, stop, tempo, and profile controls; the keyboard icon sits immediately to the left of the profile control, at the right end of that bar.
- **Score-following default**: The keyboard is a passive follower of playback — it observes the score to show which keys are sounding and does not alter playback or take over the score's audio (confirmed in Clarifications).
- **Range and navigation**: Because a score can span more than the keyboard's initially visible range, the keyboard keeps the sounding notes in view and retains octave navigation so any note in the score can be reached.
- **Hand playing is always available**: The keyboard remains a playable instrument at all times; tapping a key sounds immediately, consistent with the existing keyboard view.
- **No new user state**: The feature introduces no persisted preference beyond the per-session show/hide state, which resets to hidden when the Play plugin is opened.
- **No dependency on microphone or MIDI**: The feature works without any external input device.

## Clarifications

### Session 2026-11-29

- Q: What should "play the same notes as in the score" mean when the keyboard is active in the Play plugin — a follow-along display, the keyboard producing the score's audio, or follow-along plus playing along? → A: Follow-along display — the keys light up in step with the score's audio, the score engine keeps producing the sound, and the keyboard acts as a visual guide. Hand-playing remains available as a separate, non-conflicting action.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Toggle the on-screen keyboard in the Play plugin (Priority: P1)

A user opens the Play plugin and loads a score. In the top toolbar they notice a keyboard icon sitting immediately to the left of their profile avatar. They tap it and an on-screen piano keyboard appears; they tap it again and the keyboard disappears. The icon clearly shows whether the keyboard is currently shown or hidden.

**Why this priority**: This is the entry point for the whole feature. Without a discoverable, single-tap way to reveal the keyboard in the Play plugin, none of the follow-along behaviour can be reached. It is a complete, demonstrable slice on its own.

**Independent Test**: Open the Play plugin → confirm a keyboard icon is present in the top toolbar immediately left of the profile icon → tap it → the keyboard panel appears and the icon shows an active state → tap it again → the panel disappears and the icon returns to its inactive state. Score playback and loading are untouched.

**Acceptance Scenarios**:

1. **Given** the Play plugin is open, **When** the user looks at the top toolbar, **Then** a keyboard toggle icon is displayed immediately to the left of the profile icon.
2. **Given** the keyboard is hidden, **When** the user taps the keyboard icon, **Then** the on-screen keyboard appears and the icon shows an active/selected state.
3. **Given** the keyboard is shown, **When** the user taps the keyboard icon again, **Then** the keyboard disappears and the icon returns to its inactive state.
4. **Given** the Play plugin is opened or the page is refreshed, **When** the view loads, **Then** the keyboard starts hidden regardless of the previous session's state.

---

### User Story 2 - The keyboard follows the score during playback (Priority: P1)

A user has the keyboard shown in the Play plugin and presses play. As the score plays, the piano keys corresponding to the notes currently sounding light up on the keyboard, moving in step with the music, so the user can see exactly which keys produce the notes they are hearing. When the user pauses or stops, the highlighted keys clear.

**Why this priority**: This is the core value the user asked for — "it will play the same notes as in the score". It is the behaviour that turns the keyboard from a generic piano into a score-aware accompaniment view.

**Independent Test**: Load a score → show the keyboard → press play → verify that the keys matching the score's active notes appear pressed, that they advance through the piece, and that they clear on pause/stop. Loading, seeking, and tempo changes keep the keyboard in sync.

**Acceptance Scenarios**:

1. **Given** the keyboard is shown and a score is loaded, **When** playback starts, **Then** the keys corresponding to the notes currently sounding in the score are shown as pressed.
2. **Given** playback is running, **When** the score advances, **Then** the pressed keys update to match the notes currently sounding, with no notes from the score missed within the keyboard's range.
3. **Given** a chord or several simultaneous notes sound, **When** they play, **Then** every note of the chord is shown pressed at the same time.
4. **Given** playback is running, **When** the user pauses or stops, **Then** all score-driven pressed keys clear.
5. **Given** playback is running and the score contains notes outside the currently visible key range, **When** those notes sound, **Then** the keyboard brings the sounding range into view so the played keys remain visible.
6. **Given** the keyboard is shown, **When** the user seeks to a new position, **Then** the keyboard immediately reflects the notes at the new position (or clears when paused/stopped).

---

### User Story 3 - Play the keyboard by hand while the score is shown (Priority: P2)

A user with the keyboard shown taps keys directly. Each tapped key sounds immediately, so the keyboard also works as a free-play instrument while the score is open. The user's manual playing does not disturb score playback.

**Why this priority**: The reusable keyboard must remain a playable instrument, not only a display. This keeps it useful for exploring a passage by hand and matches the behaviour users already expect from the standalone keyboard view.

**Independent Test**: Show the keyboard in the Play plugin → tap several keys → each key sounds and shows a pressed highlight → confirm playback position, tempo, and pins are unchanged by the taps.

**Acceptance Scenarios**:

1. **Given** the keyboard is shown, **When** the user taps a key, **Then** the note sounds immediately.
2. **Given** the user taps a key, **When** they observe it, **Then** the key shows a pressed highlight while held and returns to normal on release.
3. **Given** playback is running, **When** the user taps keys by hand, **Then** playback position, tempo, loop, and pins are not affected.
4. **Given** the keyboard is shown, **When** the user navigates the range with the octave controls, **Then** the visible range shifts by one octave and the keys sound the correct pitches.

---

### User Story 4 - One shared keyboard across plugin views (Priority: P3)

A user who has seen the keyboard in one part of the app (for example the standalone keyboard view or a practice view) sees the same keyboard, with the same look and behaviour, when they open it in the Play plugin. The keyboard is defined once and reused, so improvements and fixes apply everywhere.

**Why this priority**: The request explicitly asks for a reusable module rather than another copy. Reuse keeps behaviour consistent across views and prevents the app from drifting into several divergent keyboards. It delivers value but depends on the keyboard view from US1–US3 being in place.

**Independent Test**: Compare the keyboard shown in the Play plugin with the keyboard shown in the other view(s) that use it → confirm identical key layout, colours, pressed-key behaviour, and range/octave controls. Confirm a single shared definition is used (no duplicated keyboard implementation).

**Acceptance Scenarios**:

1. **Given** the keyboard is shown in the Play plugin and in another view that uses it, **When** the user compares them, **Then** the layout, colours, and pressed-key behaviour are identical.
2. **Given** the shared keyboard is updated, **When** the update is applied, **Then** every view that shows the keyboard reflects the change without a separate fix.
3. **Given** a view needs to show a keyboard, **When** it does so, **Then** it reuses the shared keyboard rather than adding a new keyboard implementation.

---

### Edge Cases

- **No score loaded / loading / error**: The keyboard is still shown and playable when toggled, but no score-driven keys light up; the state clears as soon as the score becomes ready and playback begins.
- **Score notes outside the visible range**: The keyboard follows the sounding notes (auto-advancing the visible range) so playing keys do not disappear off-screen; changes of piece or octave extremes remain reachable through the octave controls.
- **Very fast passages / very short notes**: Highlights may be brief; the keyboard must still show the correct key for each sounding note and must not skip notes or become stuck showing a key after playback stops.
- **Rapid toggling**: Quickly showing and hiding the keyboard must not leave stuck highlights or duplicate audio, and must not interrupt playback.
- **Toggling during playback**: Showing or hiding the keyboard while the score plays must not pause, seek, or otherwise change playback.
- **Multiple simultaneous notes (chords)**: All notes of a chord light up together and clear together.
- **Seeking standalone**: When the score is paused or stopped, seeking does not leave keys highlighted.
- **Narrow screens**: The keyboard remains usable on small/portrait viewports (scrollable), consistent with its behaviour elsewhere.
- **No microphone or MIDI device**: Not required for this feature — the keyboard works independently.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Play plugin MUST display a keyboard toggle control in its top toolbar, positioned immediately to the left of the profile control.
- **FR-002**: Activating the keyboard toggle MUST show an on-screen piano keyboard; deactivating it MUST hide the keyboard.
- **FR-003**: The keyboard toggle control MUST show a clear active (keyboard shown) and inactive (keyboard hidden) state.
- **FR-004**: The keyboard shown in the Play plugin MUST be the same shared, reusable keyboard used by other views in the app — one definition, consistent appearance and behaviour, with no per-view copy of the keyboard.
- **FR-005**: The shared keyboard MUST be reusable by any view that needs to show a keyboard, without reimplementing keyboard layout, interaction, or audio routing.
- **FR-006**: While the keyboard is shown in the Play plugin and a score is loaded, the keyboard MUST act as a passive follow-along display of playback: every note currently sounding within the keyboard's range MUST appear as a pressed key, in step with the score's audio, which continues to be produced by the score engine (the keyboard does not replace or re-route the score's sound).
- **FR-007**: Score-driven key highlights MUST clear when playback is paused or stopped.
- **FR-008**: The keyboard MUST keep the currently sounding notes visible, automatically bringing the sounding range into view when the score moves outside the visible range.
- **FR-009**: The keyboard MUST support reaching notes outside the initially visible range (octave navigation), consistent with its behaviour in other views.
- **FR-010**: Tapping a key on the keyboard MUST produce audible sound immediately, consistent with the keyboard's behaviour in other views.
- **FR-011**: Key visual behaviour (pressed highlight on press, normal on release) MUST match the keyboard's behaviour in other views.
- **FR-012**: Showing, hiding, or playing the keyboard MUST NOT change score playback position, tempo, loop region, or pins.
- **FR-013**: The keyboard toggle state MUST reset to hidden each time the Play plugin is opened or the page is refreshed.
- **FR-014**: Keyboard key presses and score-driven highlights MUST remain responsive during playback (highlights appear promptly as notes sound and do not accumulate stale state).
- **FR-015**: The keyboard and its score-following behaviour MUST function offline, with no network connectivity.

### Key Entities

- **Shared Keyboard Module**: The single reusable on-screen piano keyboard capability — layout, interaction, audio routing, and range/octave navigation — reused by plugin views instead of being reimplemented per view.
- **Keyboard Toggle Button**: The top-toolbar control in the Play plugin, positioned left of the profile control, that shows and hides the keyboard and reports its active/inactive state.
- **Sounding Note Highlight**: The set of keys presented as pressed, derived from the notes currently sounding in the score during playback; empty when playback is not running.
- **Score Playback Binding**: The link between the score's current playback position/active notes and the keyboard's visible range and highlights; it never alters playback, only observes it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can show the keyboard in the Play plugin with a single tap, and the panel appears or disappears within 300 ms.
- **SC-002**: While a score is playing, at least 95% of sounding notes within the keyboard's range produce a corresponding key highlight, and every highlighted key clears within one second of the note ending or of playback pausing/stopping.
- **SC-003**: Users can identify which keys produce the notes they hear without any interaction beyond showing the keyboard and pressing play.
- **SC-004**: Zero regressions to score playback — playback position, tempo, loop, and pins behave exactly as before the keyboard was added, in 100% of interaction combinations.
- **SC-005**: The keyboard is defined once and reused: every view that shows a keyboard uses the shared definition (no duplicated keyboard implementation remains for the views in scope).
- **SC-006**: Keyboard notes sound within 100 ms of a tap, matching the responsiveness users already get from the standalone keyboard view.
- **SC-007**: The keyboard and score-following behaviour work fully offline, with no connectivity required.

## Known Issues & Regression Tests *(if applicable)*

*This section is empty at specification time and will grow during development as issues are discovered.*
