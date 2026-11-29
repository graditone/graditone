#!/usr/bin/env node
/**
 * check-demo-annotations.ts — guards the demo-relevant control annotations.
 *
 * Feature 102: the application's own accessibility surface (role + accessible
 * name + a stable `data-testid`) is the source of truth for the generated demo
 * element index. If a listed control loses its handle or its accessible-name
 * binding, the derived index silently degrades; this static check fails fast so
 * annotated coverage cannot regress (spec FR-017, SC-009).
 *
 * The runtime proof lives in `e2e/annotation-coverage.spec.ts`; this is the
 * cheap, dependency-free source scan wired into `npm run lint`.
 *
 * Scope: annotation-contract.md §2. Extend CHECKS when a surface is added.
 *
 * Usage:
 *   node scripts/check-demo-annotations.ts
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** One annotation a source file MUST keep: a human label and the pattern. */
interface Requirement {
  label: string;
  pattern: RegExp;
}

/** A source file and the annotations it must keep. */
interface FileCheck {
  file: string;
  requirements: Requirement[];
}

/** Each entry: a source file and the annotations it MUST keep. */
const CHECKS: FileCheck[] = [
  {
    file: 'src/components/LandingScreen.tsx',
    requirements: [
      {
        label: 'plugin launcher card keeps data-testid={`plugin-launch-${p.id}`}',
        pattern: /data-testid=\{`plugin-launch-\$\{p\.id\}`\}/,
      },
      {
        label: "plugin launcher card keeps an i18n accessible name (tDynamic('plugin.name.<id>'))",
        pattern: /aria-label=\{tDynamic\(`plugin\.name\.\$\{p\.id\}`/,
      },
    ],
  },
  {
    file: 'src/components/TempoMetronomeControl.tsx',
    requirements: [
      { label: 'tempo decrease keeps data-testid="tempo-minus"', pattern: /data-testid="tempo-minus"/ },
      { label: 'tempo decrease keeps an i18n name (labels.decreaseAria)', pattern: /aria-label=\{labels\.decreaseAria\}/ },
      { label: 'tempo display keeps data-testid="tempo-display"', pattern: /data-testid="tempo-display"/ },
      {
        label: 'tempo display name exposes the BPM readout (labels.metronomeAria + bpmReadout)',
        pattern: /aria-label=\{`\$\{labels\.metronomeAria\}[^`]*BPM`\}/,
      },
      { label: 'tempo increase keeps data-testid="tempo-plus"', pattern: /data-testid="tempo-plus"/ },
      { label: 'tempo increase keeps an i18n name (labels.increaseAria)', pattern: /aria-label=\{labels\.increaseAria\}/ },
      { label: 'metronome subdivision keeps data-testid="metronome-subdivision"', pattern: /data-testid="metronome-subdivision"/ },
      { label: 'metronome subdivision keeps an i18n name (labels.subdivisionAria)', pattern: /aria-label=\{labels\.subdivisionAria\}/ },
      { label: 'metronome subdivision menu items keep role="menuitem"', pattern: /role="menuitem"/ },
    ],
  },
  {
    file: 'src/components/plugins/ScoreSelectorPlugin.tsx',
    requirements: [
      { label: 'score selector dialog keeps data-testid="score-selector-dialog"', pattern: /data-testid="score-selector-dialog"/ },
      { label: 'score selector dialog keeps role="dialog"', pattern: /role="dialog"/ },
      {
        label: 'score rows keep a per-score data-testid (`score-selector-item-${entry.id}`)',
        pattern: /data-testid=\{`score-selector-item-\$\{entry\.id\}`\}/,
      },
      { label: 'score rows keep an accessible name = score title (entry.displayName)', pattern: /aria-label=\{entry\.displayName\}/ },
      { label: 'the import button keeps data-testid="score-selector-file-btn"', pattern: /data-testid="score-selector-file-btn"/ },
      { label: 'the file input keeps data-testid="score-selector-file-input"', pattern: /data-testid="score-selector-file-input"/ },
      {
        label: 'the free-practice control keeps data-testid="score-selector-free-practice"',
        pattern: /data-testid="score-selector-free-practice"/,
      },
    ],
  },
  {
    file: 'src/components/load-score/ScoreGroupList.tsx',
    requirements: [
      {
        label: 'the group keeps data-testid={`score-group-${group.id}`}',
        pattern: /data-testid=\{`score-group-\$\{group\.id\}`\}/,
      },
      {
        label: 'its summary keeps data-testid={`score-group-summary-${group.id}`}',
        pattern: /data-testid=\{`score-group-summary-\$\{group\.id\}`\}/,
      },
      {
        label: 'its scales keep data-testid={`score-group-item-${score.id}`}',
        pattern: /data-testid=\{`score-group-item-\$\{score\.id\}`\}/,
      },
    ],
  },
  {
    file: 'src/components/load-score/UserScoreList.tsx',
    requirements: [
      { label: 'the section keeps data-testid="user-score-list"', pattern: /data-testid="user-score-list"/ },
      {
        label: 'each row keeps data-testid={`user-score-item-${score.id}`}',
        pattern: /data-testid=\{`user-score-item-\$\{score\.id\}`\}/,
      },
      {
        label: 'each delete keeps data-testid={`user-score-delete-${score.id}`}',
        pattern: /data-testid=\{`user-score-delete-\$\{score\.id\}`\}/,
      },
    ],
  },
  {
    file: 'src/components/load-score/SavedPracticeList.tsx',
    requirements: [
      { label: 'the section keeps data-testid="saved-practice-list"', pattern: /data-testid="saved-practice-list"/ },
      {
        label: 'each row keeps data-testid={`saved-practice-item-${practice.id}`}',
        pattern: /data-testid=\{`saved-practice-item-\$\{practice\.id\}`\}/,
      },
    ],
  },
  {
    file: 'src/components/plugins/ScoreRendererPlugin.tsx',
    requirements: [
      { label: 'phrases toggle keeps data-testid="score-phrases-toggle"', pattern: /data-testid="score-phrases-toggle"/ },
      {
        label: 'phrases toggle keeps an i18n name (score.phrases.show_aria/hide_aria)',
        pattern: /t\('score\.phrases\.(show|hide)_aria'\)/,
      },
      { label: 'previous-phrase keeps data-testid="score-phrases-prev"', pattern: /data-testid="score-phrases-prev"/ },
      { label: "previous-phrase keeps an i18n name (score.phrases.prev_aria)", pattern: /aria-label=\{t\('score\.phrases\.prev_aria'\)\}/ },
      { label: 'next-phrase keeps data-testid="score-phrases-next"', pattern: /data-testid="score-phrases-next"/ },
      { label: "next-phrase keeps an i18n name (score.phrases.next_aria)", pattern: /aria-label=\{t\('score\.phrases\.next_aria'\)\}/ },
    ],
  },
  {
    file: 'src/components/renderer/RenderingPipeline.ts',
    requirements: [
      { label: 'note glyphs carry their measure (dataset.measure)', pattern: /dataset\.measure = String\(measure\)/ },
      {
        label: 'note glyphs carry a "Measure N" aria-label',
        pattern: /setAttribute\('aria-label', `Measure \$\{measure\}`\)/,
      },
      { label: 'per-measure numbering comes from the bar lines', pattern: /firstMeasure \+ barlineXs\.filter/ },
    ],
  },
  {
    file: 'plugins/play-score/playbackToolbar.tsx',
    requirements: [
      { label: 'playback toolbar keeps role="toolbar"', pattern: /role="toolbar"/ },
      { label: 'Play keeps data-testid="play-score-play"', pattern: /data-testid="play-score-play"/ },
      { label: "Play keeps its i18n name (t('play_score.toolbar.play_aria'))", pattern: /aria-label=\{t\('play_score\.toolbar\.play_aria'\)\}/ },
      { label: 'Stop keeps data-testid="play-score-stop"', pattern: /data-testid="play-score-stop"/ },
      { label: "Stop keeps its i18n name (t('play_score.toolbar.stop_aria'))", pattern: /aria-label=\{t\('play_score\.toolbar\.stop_aria'\)\}/ },
    ],
  },
  {
    file: 'src/components/DesignNavbar.tsx',
    requirements: [
      { label: 'the theme strip keeps data-testid="landing-themes"', pattern: /data-testid="landing-themes"/ },
      { label: 'the theme strip keeps role="tablist"', pattern: /role="tablist"/ },
      { label: 'each theme tab keeps data-testid={`landing-theme-${theme.id}`}', pattern: /data-testid=\{`landing-theme-\$\{theme\.id\}`\}/ },
      { label: 'each theme tab keeps role="tab"', pattern: /role="tab"/ },
      { label: 'each theme tab keeps aria-label={theme.name}', pattern: /aria-label=\{theme\.name\}/ },
    ],
  },
  {
    file: 'src/components/plugins/PluginNavEntry.tsx',
    requirements: [
      { label: 'each nav entry keeps data-testid={`plugin-nav-${plugin.id}`}', pattern: /data-testid=\{`plugin-nav-\$\{plugin\.id\}`\}/ },
      {
        label: "each nav entry keeps an i18n accessible name (t('nav.open_plugin_aria'))",
        pattern: /aria-label=\{t\('nav\.open_plugin_aria'/,
      },
    ],
  },
  {
    file: 'plugins/practice-view-plugin/practiceToolbar.tsx',
    requirements: [
      { label: 'the toolbar keeps role="toolbar"', pattern: /role="toolbar"/ },
      { label: 'the toolbar keeps data-testid="practice-toolbar"', pattern: /data-testid="practice-toolbar"/ },
      { label: 'Practice toggle keeps data-testid="practice-toggle"', pattern: /data-testid="practice-toggle"/ },
      {
        label: 'Practice toggle keeps its i18n name (practice_mode_start_aria / practice_mode_stop_aria)',
        pattern: /practice_mode_(start|stop)_aria/,
      },
      { label: 'the transport keeps data-testid="practice-play"', pattern: /data-testid="practice-play"/ },
      { label: 'the transport keeps data-testid="practice-pause"', pattern: /data-testid="practice-pause"/ },
      { label: 'the transport keeps data-testid="practice-stop"', pattern: /data-testid="practice-stop"/ },
      { label: 'elapsed keeps data-testid="practice-elapsed"', pattern: /data-testid="practice-elapsed"/ },
      { label: 'the MIDI badge keeps data-testid="practice-midi-badge"', pattern: /data-testid="practice-midi-badge"/ },
      { label: 'the no-MIDI notice keeps role="alert"', pattern: /role="alert"/ },
    ],
  },
  {
    file: 'plugins/practice-view-plugin/ResultsOverlay.tsx',
    requirements: [
      { label: 'the results region keeps data-testid="practice-results"', pattern: /data-testid="practice-results"/ },
      { label: 'Save keeps data-testid="practice-results-save"', pattern: /data-testid="practice-results-save"/ },
      {
        label: 'Repractice keeps data-testid="practice-results-repractice"',
        pattern: /data-testid="practice-results-repractice"/,
      },
      { label: 'the tempo-stop banner keeps data-testid="tempo-stop-banner"', pattern: /data-testid="tempo-stop-banner"/ },
    ],
  },
  {
    file: 'plugins/practice-view-plugin/PracticeTimingDetails.tsx',
    requirements: [
      {
        label: 'the per-note table keeps data-testid="practice-note-table"',
        pattern: /data-testid="practice-note-table"/,
      },
    ],
  },
  {
    file: 'plugins/practice-view-plugin/TimingFeedbackOverlay.tsx',
    requirements: [
      {
        label: 'the overlay keeps data-testid="timing-feedback" and role="status"',
        pattern: /data-testid="timing-feedback"[\s\S]*role="status"/,
      },
    ],
  },
  {
    file: 'src/components/ProfileIcon.tsx',
    requirements: [
      { label: 'the profile button keeps data-testid="profile-icon-btn"', pattern: /data-testid="profile-icon-btn"/ },
      { label: 'it keeps an accessible name with the profile (Profile: <name>)', pattern: /aria-label=\{`Profile: \$\{activeProfile\.name\}`\}/ },
    ],
  },
  {
    file: 'src/components/ProfilePanel.tsx',
    requirements: [
      { label: 'the panel keeps data-testid="profile-panel"', pattern: /data-testid="profile-panel"/ },
      { label: 'the panel keeps role="dialog"', pattern: /role="dialog"/ },
      { label: 'each row keeps data-testid={`profile-panel-row-${p.id}`}', pattern: /data-testid=\{`profile-panel-row-\$\{p\.id\}`\}/ },
      { label: 'Add keeps data-testid="profile-panel-add"', pattern: /data-testid="profile-panel-add"/ },
      { label: 'the name field keeps data-testid="profile-panel-name-input"', pattern: /data-testid="profile-panel-name-input"/ },
      { label: 'Create keeps data-testid="profile-panel-create"', pattern: /data-testid="profile-panel-create"/ },
    ],
  },
  {
    file: 'src/components/plugins/PluginManagerDialog.tsx',
    requirements: [
      {
        label: 'the file input keeps data-testid="plugin-manager-file-input"',
        pattern: /data-testid="plugin-manager-file-input"/,
      },
      {
        label: 'the import button keeps data-testid="plugin-manager-import-btn"',
        pattern: /data-testid="plugin-manager-import-btn"/,
      },
    ],
  },
  {
    file: 'src/components/plugins/ListDialog.tsx',
    requirements: [
      { label: 'the dialog keeps data-testid="list-dialog"', pattern: /data-testid="list-dialog"/ },
      {
        label: 'each item keeps data-testid={`list-dialog-item-${item.id}`}',
        pattern: /data-testid=\{`list-dialog-item-\$\{item\.id\}`\}/,
      },
      {
        label: 'each item action keeps data-testid={`list-dialog-action-${item.id}`}',
        pattern: /data-testid=\{`list-dialog-action-\$\{item\.id\}`\}/,
      },
    ],
  },
];

/** i18n keys the accessible names bind to; they must exist in both locales. */
const REQUIRED_I18N_KEYS: string[] = [
  'plugin.name.play-score',
  'nav.open_plugin_aria',
  'score_selector.title',
  'play_score.toolbar.play_aria',
  'play_score.toolbar.stop_aria',
  'play_score.toolbar.tempo_decrease',
  'play_score.toolbar.tempo_increase',
  'play_score.toolbar.metronome_toggle_aria',
  'play_score.toolbar.metronome_sub_aria',
  'score.phrases.show_aria',
  'score.phrases.hide_aria',
  'score.phrases.prev_aria',
  'score.phrases.next_aria',
  'practice.toolbar.controls_aria',
  'practice.toolbar.practice_mode_start_aria',
  'practice.toolbar.practice_mode_stop_aria',
  'practice.toolbar.play_aria',
  'practice.toolbar.pause_aria',
  'practice.toolbar.stop_aria',
  'practice.toolbar.elapsed_aria',
  'practice.toolbar.midi_connected_aria',
  'practice.results.overlay_aria',
  'practice.results.close_aria',
  'practice.results.save_aria',
  'practice.results.repractice_aria',
];

const LOCALES: string[] = ['src/i18n/locales/en.json', 'src/i18n/locales/es.json'];

const problems: string[] = [];

// ── Source annotations ───────────────────────────────────────────────────────

for (const { file, requirements } of CHECKS) {
  let source: string;
  try {
    source = readFileSync(join(FRONTEND_ROOT, file), 'utf8');
  } catch {
    problems.push(`${file}: file not found (expected a demo-relevant component).`);
    continue;
  }
  for (const { label, pattern } of requirements) {
    if (!pattern.test(source)) {
      problems.push(`${file}: missing — ${label}`);
    }
  }
}

// ── i18n key parity for the bound accessible names ───────────────────────────

for (const localeFile of LOCALES) {
  let catalog: Record<string, unknown>;
  try {
    catalog = JSON.parse(readFileSync(join(FRONTEND_ROOT, localeFile), 'utf8')) as Record<string, unknown>;
  } catch (err) {
    problems.push(`${localeFile}: could not be read/parsed — ${(err as Error).message}`);
    continue;
  }
  for (const key of REQUIRED_I18N_KEYS) {
    const value = catalog[key];
    if (typeof value !== 'string' || value.trim() === '') {
      problems.push(`${localeFile}: missing or empty i18n key "${key}"`);
    }
  }
}

// ── Every listed control must be more than a data-testid ─────────────────────

/**
 * The annotation contract (annotation-contract.md §2) asks for a correct role, a
 * non-empty accessible name **and** a stable `data-testid`. A testid on its own
 * makes the catalog work and tells a screen reader nothing, so the controls below —
 * including the ones whose name the index cannot read, because it is templated or
 * built at run time — are checked for a real annotation on the element itself.
 */
interface NamedControl {
  file: string;
  /** A distinctive fragment identifying the element's tag. */
  needle: string;
  label: string;
}

/** Tags whose accessible name comes from their content or their native semantics. */
const NAME_BEARING_TAGS = ['button', 'a', 'summary', 'details', 'input', 'select', 'textarea', 'table'];

const NAMED_CONTROLS: NamedControl[] = [
  { file: 'src/components/LandingScreen.tsx', needle: 'plugin-launch-', label: 'the plugin launcher card' },
  { file: 'src/components/plugins/PluginNavEntry.tsx', needle: 'plugin-nav-', label: 'the plugin nav entry' },
  { file: 'src/App.tsx', needle: 'plugin-manage-btn', label: 'the Plugins button' },
  { file: 'plugins/practice-view-plugin/practiceToolbar.tsx', needle: 'practice-toggle', label: 'the Practice toggle' },
  { file: 'plugins/practice-view-plugin/practiceToolbar.tsx', needle: 'practice-progress', label: 'the progress readout' },
  { file: 'plugins/practice-view-plugin/practiceToolbar.tsx', needle: 'practice-elapsed', label: 'the elapsed readout' },
  { file: 'plugins/practice-view-plugin/practiceToolbar.tsx', needle: 'practice-midi-badge', label: 'the MIDI badge' },
  { file: 'src/components/plugins/ScoreSelectorPlugin.tsx', needle: 'score-selector-file-btn', label: 'the import button' },
  { file: 'src/components/load-score/ScoreGroupList.tsx', needle: 'score-group-summary-', label: 'the score-group summary' },
  { file: 'src/components/ProfileIcon.tsx', needle: 'profile-icon-btn', label: 'the profile button' },
  { file: 'src/components/ProfilePanel.tsx', needle: 'profile-panel-add', label: 'the New Profile button' },
  { file: 'src/components/ProfilePanel.tsx', needle: 'profile-panel-name-input', label: 'the profile name field' },
  { file: 'src/components/plugins/PluginManagerDialog.tsx', needle: 'plugin-manager-import-btn', label: 'the Import plugin button' },
  { file: 'src/components/plugins/ListDialog.tsx', needle: 'list-dialog-action-', label: 'the list item action' },
];

/**
 * The tag containing `needle`, tolerating `{…}` blocks — an arrow function's `=>`
 * contains a `>`, which a naive scan would mistake for the end of the tag.
 */
function tagAround(source: string, needle: string): string | null {
  const at = source.indexOf(needle);
  if (at < 0) return null;
  const start = source.lastIndexOf('<', at);
  if (start < 0) return null;

  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    else if (ch === '>' && depth === 0) return source.slice(start, i + 1);
  }
  return null;
}

for (const { file, needle, label } of NAMED_CONTROLS) {
  let source: string;
  try {
    source = readFileSync(join(FRONTEND_ROOT, file), 'utf8');
  } catch {
    problems.push(`${file}: file not found (expected a demo-relevant component).`);
    continue;
  }
  const tag = tagAround(source, needle);
  if (!tag) {
    problems.push(`${file}: no element carries ${label} (looked for "${needle}")`);
    continue;
  }
  const tagName = tag.match(/^<([A-Za-z][\w.]*)/)?.[1].toLowerCase() ?? '';
  const hasRole = /\brole=/.test(tag);
  const hasName = /\baria-label=/.test(tag);
  if (!hasRole && !hasName && !NAME_BEARING_TAGS.includes(tagName)) {
    problems.push(
      `${file}: ${label} carries a data-testid but no role and no accessible name — ` +
        'a testid alone is not an annotation (annotation-contract.md §2).',
    );
  }
}

// ── Report ───────────────────────────────────────────────────────────────────

if (problems.length > 0) {
  console.error('✖ demo-annotation coverage check failed:\n');
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    '\nEvery demo-relevant control must keep a correct role, a non-empty accessible name\n' +
      'and a stable data-testid (spec FR-007/SC-009; specs/102-demo-flow-generation/contracts/annotation-contract.md §2).\n' +
      'Fix the annotation, or extend the check if the surface legitimately changed.'
  );
  process.exit(1);
}

console.log(
  `✔ demo-annotation coverage OK (${CHECKS.length} files, ${REQUIRED_I18N_KEYS.length} i18n keys × ${LOCALES.length} locales).`
);
