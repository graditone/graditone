# Musicore Plugin Development Guide

Plugins extend Musicore with new UI views and interactive musical tools. They run inside the application as trusted React components and communicate with the host through a versioned Plugin API.

---

## Table of Contents

1. [Concepts](#concepts)
2. [Plugin API reference](#plugin-api-reference)
3. [Creating a builtin plugin](#creating-a-builtin-plugin)
4. [Creating an importable plugin (ZIP package)](#creating-an-importable-plugin-zip-package)
5. [API constraints and ESLint boundary](#api-constraints-and-eslint-boundary)
6. [Theming your plugin](#theming-your-plugin)
7. [Testing your plugin](#testing-your-plugin)
8. [Internationalizing a Plugin (i18n)](#internationalizing-a-plugin-i18n)
9. [Reference: Virtual Keyboard plugin](#reference-virtual-keyboard-plugin)
10. [Reference: Train plugin](#reference-train-plugin)
11. [Reference: Virtual Keyboard Pro (importable plugin)](#reference-virtual-keyboard-pro-importable-plugin)

---

## Concepts

| Term | Meaning |
|---|---|
| **Plugin** | A self-contained feature that adds a new view to the Musicore navigation bar |
| **Builtin plugin** | Bundled with the repository; always available without installation |
| **Imported plugin** | Packaged as a ZIP file by a third-party developer and installed by the user at runtime |
| **Plugin API** | The only public surface a plugin may import — `frontend/src/plugin-api/index.ts` |
| **PluginContext** | Host-provided object injected into `init()`: the only channel from plugin → host |

---

## Plugin API reference

All public types are exported from `frontend/src/plugin-api/index.ts`. This is the **only** file a plugin is permitted to import from the host.

### `MusicorePlugin`

The interface your plugin's default export must satisfy.

```typescript
import type { MusicorePlugin, PluginContext } from '../../src/plugin-api/index';

const plugin: MusicorePlugin = {
  /** Called once on app startup. Store context for use inside Component. */
  init(context: PluginContext): void { ... },

  /** Optional. Called when the plugin is unregistered. Release resources here. */
  dispose?(): void { ... },

  /** Root React component rendered when the plugin's nav entry is active. */
  Component: () => <div>My Plugin</div>,
};

export default plugin;
```

### `PluginContext`

Injected by the host into `init()`. Store it in a module-level variable and pass it to your component.

```typescript
interface PluginContext {
  /**
   * Send a note event to the host WASM layout pipeline.
   * Use this to record notes the user plays on the musical staff.
   */
  emitNote(event: PluginNoteEvent): void;

  /**
   * Play a note through the host audio engine (Salamander Grand Piano samples).
   * This is the only authorised route for audio — do NOT import Tone.js directly.
   *
   *   type: 'attack'   — note-on  (default when omitted)
   *   type: 'release'  — note-off (release a sustained note)
   *   offsetMs         — optional: schedule playback N ms in the future
   */
  playNote(event: PluginNoteEvent): void;

  /**
   * Cancel all notes scheduled via playNote(offsetMs) and silence
   * any currently playing notes for this plugin.
   */
  stopPlayback(): void;

  /**
   * Microphone pitch subscription — shares a single getUserMedia stream
   * across all subscribers (one AudioContext per app lifetime).
   */
  readonly recording: PluginRecordingContext;

  /** MIDI hardware note events forwarded by the host. */
  readonly midi: { subscribe(handler: (e: PluginNoteEvent) => void): () => void };

  /** Host-provided UI components safe for plugins to render. */
  readonly components: { StaffViewer: React.ComponentType<PluginStaffViewerProps> };

  /** Read-only descriptor for this plugin instance. */
  readonly manifest: Readonly<PluginManifest>;
}
```

### `PluginNoteEvent`

The event type used by both `emitNote` and `playNote`.

```typescript
interface PluginNoteEvent {
  readonly midiNote: number;       // MIDI note number 0–127. Middle C = 60.
  readonly timestamp: number;      // Date.now() at the moment of input.
  readonly velocity?: number;      // 1–127. Defaults to 64 (mezzo-forte).
  readonly type?: 'attack' | 'release'; // Defaults to 'attack'.
  readonly offsetMs?: number;      // Schedule playback this many ms in the future.
  readonly durationMs?: number;    // Auto-release after this many ms (optional).
}
```

### `PluginManifest`

Read-only descriptor available via `context.manifest`. Populated from `plugin.json` plus `origin` set by the host.

```typescript
interface PluginManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly pluginApiVersion: string;
  readonly entryPoint: string;
  readonly description?: string;
  readonly type?: 'core' | 'common';
  readonly view?: 'full-screen' | 'window';
  readonly icon?: string;
  /**
   * Controls the position of this plugin in the app navigation.
   * Lower values appear before higher values.
   * Plugins without this field appear after all ordered plugins,
   * sorted alphabetically by `id`.
   * Non-finite or non-number values are treated as absent.
   * Example order values: 1 (Play), 2 (Train), 3 (Practice), 4 (Performance).
   */
  readonly order?: number;
  readonly origin: 'builtin' | 'imported';
}
```

### `PLUGIN_API_VERSION`

```typescript
const PLUGIN_API_VERSION = '10';   // current version
```

---

## Creating a builtin plugin

Builtin plugins live in `frontend/plugins/<plugin-id>/` and are bundled at build time.

### Step 1 — Create the folder structure

```
frontend/plugins/my-plugin/
  plugin.json        # manifest
  index.tsx          # MusicorePlugin default export (entry point)
  MyPlugin.tsx       # React component(s)
  MyPlugin.css       # styles (optional)
  MyPlugin.test.tsx  # Vitest tests
```

### Step 2 — Write `plugin.json`

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "pluginApiVersion": "1",
  "entryPoint": "index.js",
  "description": "What this plugin does."
}
```

`id` must be unique across all plugins. `pluginApiVersion` is the **minimum** host API version the plugin needs and MUST be **≤** `PLUGIN_API_VERSION` (`"10"` today).  
Do **not** include an `origin` field — the host sets it automatically.

### Step 3 — Write `index.tsx`

```tsx
/* eslint-disable react-refresh/only-export-components */
import type { MusicorePlugin, PluginContext } from '../../src/plugin-api/index';
import { MyPlugin } from './MyPlugin';

// Store context at module scope so the Component closure can access it.
let _context: PluginContext | null = null;

function MyPluginWithContext() {
  if (!_context) return null;
  return <MyPlugin context={_context} />;
}

const plugin: MusicorePlugin = {
  init(context) {
    _context = context;
  },
  dispose() {
    _context = null;
  },
  Component: MyPluginWithContext,
};

export default plugin;
```

### Step 4 — Write your component

```tsx
import { useCallback } from 'react';
import type { PluginContext } from '../../src/plugin-api/index';

export function MyPlugin({ context }: { context: PluginContext }) {
  const handlePlay = useCallback(() => {
    // Play middle C via the host audio engine
    context.playNote({ midiNote: 60, timestamp: Date.now(), type: 'attack' });
    // Also record it on the score staff
    context.emitNote({ midiNote: 60, timestamp: Date.now() });
  }, [context]);

  const handleRelease = useCallback(() => {
    context.playNote({ midiNote: 60, timestamp: Date.now(), type: 'release' });
  }, [context]);

  return (
    <button onMouseDown={handlePlay} onMouseUp={handleRelease}>
      Play C4
    </button>
  );
}
```

### Step 5 — Register in `builtinPlugins.ts`

Edit `frontend/src/services/plugins/builtinPlugins.ts`:

```typescript
import myPlugin from '../../../plugins/my-plugin/index';
import myPluginManifest from '../../../plugins/my-plugin/plugin.json';

export const BUILTIN_PLUGINS: BuiltinPluginEntry[] = [
  // ... existing plugins ...
  {
    manifest: {
      ...(myPluginManifest as Omit<PluginManifest, 'origin'>),
      origin: 'builtin' as const,
    },
    plugin: myPlugin,
  },
];
```

That's it — the plugin now appears in the navigation bar on the next `npm run dev`.

---

## Creating an importable plugin (ZIP package)

Imported plugins are distributed as `.zip` files and installed by the user via the **Import Plugin** button in the Musicore UI. They are persisted in IndexedDB and survive reloads.

> **Note**: Because importable plugins are loaded at runtime without a bundler, they must be pre-compiled to a single JavaScript file. This packaging step is the responsibility of the plugin developer.

### ZIP structure

```
my-plugin.zip
├── plugin.json     # required — manifest (same schema as above)
└── index.js        # required — compiled/bundled ES module, default-exports MusicorePlugin
```

Both files must be at the **root** of the ZIP (no subdirectory nesting). The `entryPoint` field in `plugin.json` must match the JS filename exactly.

### Validation rules

The importer rejects ZIPs that fail any of the following checks:

| Rule | Requirement |
|---|---|
| `plugin.json` present | ZIP must contain `plugin.json` at root |
| Valid JSON | `plugin.json` must parse without errors |
| Required fields | `id`, `name`, `version`, `pluginApiVersion`, `entryPoint` must all be present strings |
| API version | `pluginApiVersion` must be ≤ `PLUGIN_API_VERSION` (`"10"`) |
| Entry point present | The file named by `entryPoint` must exist in the ZIP |
| No duplicate ID | If a plugin with the same `id` is already installed, the user is prompted to replace or cancel |

### Building a plugin for distribution

You can use any bundler. Here is a minimal example using `esbuild`:

```bash
# Install dependencies
npm install --save-dev esbuild

# Bundle to a single file (React must be available in the Musicore host — use externals)
npx esbuild index.tsx \
  --bundle \
  --format=esm \
  --external:react \
  --external:react-dom \
  --outfile=dist/index.js

# Package
zip my-plugin.zip plugin.json dist/index.js --junk-paths
```

> React is provided by the Musicore host. Mark it external in your bundler config to avoid shipping a duplicate copy.

---

## API constraints and ESLint boundary

These rules are enforced automatically by ESLint (`frontend/eslint.config.js`).

### Permitted imports

```typescript
// ✅ Allowed — only the public API barrel
import type { MusicorePlugin, PluginContext, PluginNoteEvent } from '../../src/plugin-api/index';
```

### Forbidden imports

```typescript
// ❌ Forbidden — direct access to host internals
import { ToneAdapter } from '../../src/services/playback/ToneAdapter';
import { ScoreViewer }  from '../../src/components/ScoreViewer';
import { someUtil }     from '../../src/utils/someUtil';
```

### Forbidden direct audio access

```typescript
// ❌ Forbidden — plugins must not use Tone.js or Web Audio API directly
import * as Tone from 'tone';
const ctx = new AudioContext();
```

Use `context.playNote()` instead. The host manages the audio engine (Tone.js + Salamander Grand Piano samples) and enforces a single, shared AudioContext.

### Constitution Principle VI

`PluginNoteEvent` carries **musical data only** (`midiNote`, `timestamp`, `velocity`). Never add coordinate or layout fields — the WASM engine is the sole authority over all spatial layout.

---

## Theming your plugin

Graditone ships ten warm-colour landing themes (Ember, Saffron, Sienna, Terracotta, Paprika, Honey, Coral, Marigold, Blush, Rust). Whichever theme the user has selected is active as a `data-landing-theme` attribute on `<body>`, and a set of CSS custom properties (`--ls-*` tokens) cascades to **every descendant** — including plugin components.

Plugins that use hard-coded colours (e.g. `rgba(0,0,0,0.2)`, `color: #333`, `opacity: 0.7`) will look broken on non-default themes: text becomes invisible, borders disappear, and "active" states lose contrast. Using the `--ls-*` tokens instead makes the plugin look correct on every theme automatically.

### Available CSS tokens

All tokens are declared on `body[data-landing-theme="*"]` and therefore cascade into your plugin's component tree with no extra setup.

| Token | Usage | Example fallback |
|---|---|---|
| `--ls-bg` | Page / container background | `#ffffff` |
| `--ls-heading` | Primary heading text | `#1a1a1a` |
| `--ls-body` | Body / label text | `#333333` |
| `--ls-cta-bg` | Primary action button background | `#2563eb` |
| `--ls-cta-text` | Text on a CTA button (guaranteed contrast with `--ls-cta-bg`) | `#ffffff` |
| `--ls-accent` | Hover highlights, active indicators | `#ff7043` |
| `--ls-navbar-bg` | Nav bar strip background | `#f5f5f5` |
| `--ls-font-heading` | Font-family stack for headings | `system-ui, sans-serif` |
| `--ls-font-body` | Font-family stack for body text | `system-ui, sans-serif` |
| `--ls-heading-weight` | Font-weight for headings | `700` |
| `--ls-body-weight` | Font-weight for body text | `400` |

All theme palettes are WCAG 2.1 AA verified: `--ls-body` on `--ls-bg` ≥ 4.5 : 1, `--ls-cta-text` on `--ls-cta-bg` ≥ 4.5 : 1.

### Rules

1. **Always set an explicit background and text color on your root element.**  
   Relying on inherited `color` or `background` from a parent you don't control is fragile. Declare both explicitly on your component's outermost element.

2. **Never use `rgba(0,0,0,N)` for borders or hover states.**  
   Dark semi-transparent values look fine on white but disappear on a cream background. Use `color-mix()` against the theme token instead.

3. **Never use `opacity` to mute text or icons.**  
   Opacity is multiplicative: if the inherited text color is already a medium brown, reducing it by 30% makes it illegible. Compute an explicit muted color with `color-mix()` instead.

4. **Use `--ls-cta-bg` / `--ls-cta-text` for active/selected states.**  
   These two tokens are guaranteed to have sufficient contrast against each other on every theme. Hard-coded blue (`#1d4ed8`) may be invisible on some theme backgrounds.

### CSS patterns

```css
/* Root element — own your colors, don't rely on inheritance */
.my-plugin {
  background: var(--ls-bg, #ffffff);
  color: var(--ls-body, #333333);
  font-family: var(--ls-font-body, inherit);
}

/* Heading */
.my-plugin__title {
  color: var(--ls-heading, #1a1a1a);
  font-family: var(--ls-font-heading, inherit);
  font-weight: var(--ls-heading-weight, 700);
}

/* Muted label — use color-mix, NOT opacity */
.my-plugin__label {
  color: color-mix(in srgb, var(--ls-body, #333) 65%, var(--ls-bg, #fff));
}

/* Button borders — use color-mix against the body token, NOT rgba(0,0,0,...) */
.my-plugin__btn {
  border: 1px solid color-mix(in srgb, var(--ls-body, #333) 30%, transparent);
  color: var(--ls-body, #333);
  background: transparent;
}

.my-plugin__btn:hover {
  background: color-mix(in srgb, var(--ls-body, #333) 8%, transparent);
  border-color: color-mix(in srgb, var(--ls-body, #333) 50%, transparent);
}

/* Active / selected state — guaranteed AA contrast on every theme */
.my-plugin__btn--active {
  background: var(--ls-cta-bg, #2563eb);
  border-color: var(--ls-cta-bg, #2563eb);
  color: var(--ls-cta-text, #ffffff);
}

/* Disabled — explicit muted color, NOT opacity */
.my-plugin__btn:disabled {
  color: color-mix(in srgb, var(--ls-body, #333) 30%, transparent);
  border-color: color-mix(in srgb, var(--ls-body, #333) 15%, transparent);
  cursor: not-allowed;
}
```

### No-theme fallback

When no landing theme is active (the default purple gradient header), the `--ls-*` tokens are **not set**. Your CSS fallback values (the second argument to `var()`) are what renders. Choose neutral, high-contrast fallbacks: light background (`#ffffff`), dark text (`#333333`), and a legible active color (`#2563eb`). This ensures your plugin still looks good in the default UI.

### Importable plugin note

Importable plugins (ZIP packages) run in the same document as the host and therefore receive the same `--ls-*` cascade automatically — no extra setup required. The tokens are read at CSS paint time, not at bundle time, so a plugin built once works correctly regardless of which theme the user has selected at runtime.

---

## Testing your plugin

Write Vitest tests alongside your component. Mock `PluginContext` to keep tests fast and isolated:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { MyPlugin } from './MyPlugin';
import type { PluginContext, PluginManifest } from '../../src/plugin-api/index';

function makeContext(
  emitNote = vi.fn(),
  playNote = vi.fn(),
): PluginContext {
  const manifest: PluginManifest = {
    id: 'my-plugin',
    name: 'My Plugin',
    version: '1.0.0',
    pluginApiVersion: '1',
    entryPoint: 'index.js',
    origin: 'builtin',
  };
  return { emitNote, playNote, manifest };
}

describe('MyPlugin', () => {
  let context: PluginContext;

  beforeEach(() => {
    context = makeContext();
  });

  it('calls playNote with type:attack when button is pressed', () => {
    render(<MyPlugin context={context} />);
    fireEvent.mouseDown(document.querySelector('button')!);
    expect(context.playNote).toHaveBeenCalledWith(
      expect.objectContaining({ midiNote: 60, type: 'attack' }),
    );
  });
});
```

Run the plugin tests:

```bash
cd frontend
npx vitest run plugins/my-plugin/
```

---

## Internationalizing a Plugin (i18n)

Plugins can provide multi-language support using a self-contained i18n module.
The plugin bundles its own locale infrastructure — **no imports from the host
app's `frontend/src/i18n/` are permitted**, consistent with the Plugin API
boundary rule.

The canonical reference implementation is `plugins-external/sessions-plugin/`.

### Architecture

| File | Purpose |
|------|---------|
| `locales/en.json` | English translation catalog (source of truth for TypeScript types) |
| `locales/es.json` | Spanish translation catalog |
| `i18n.tsx` | Locale resolver, `LocaleProvider`, `useTranslation()` hook, `TranslationKey` type |
| `i18n.test.ts` | Tests for locale resolver + catalog completeness |

`TranslationKey = keyof typeof enCatalog` — any call to `t('unknown.key')` is
a compile-time TypeScript error. Catalog completeness is enforced statically.

### Step 1 — Create the i18n module

Create `i18n.tsx` (`.tsx` because it contains JSX for the context provider):

```typescript
import React, { createContext, useContext, useMemo } from 'react';
import enCatalog from './locales/en.json';
import esCatalog from './locales/es.json';

export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'en';

export function resolveLocale(raw: string | undefined): SupportedLocale {
  if (!raw) return DEFAULT_LOCALE;
  const primary = raw.split('-')[0].toLowerCase();
  return (SUPPORTED_LOCALES as readonly string[]).includes(primary)
    ? (primary as SupportedLocale)
    : DEFAULT_LOCALE;
}

export type TranslationKey = keyof typeof enCatalog;

const catalogs: Record<SupportedLocale, Record<string, string>> = { en: enCatalog, es: esCatalog };

const LocaleContext = createContext<{ locale: SupportedLocale; catalog: Record<string, string> } | null>(null);

export function LocaleProvider({ locale: localeProp, children }: {
  locale?: SupportedLocale;
  children: React.ReactNode;
}) {
  const locale = useMemo<SupportedLocale>(
    () => localeProp ?? resolveLocale(typeof navigator !== 'undefined' ? navigator.language : undefined),
    [localeProp],
  );
  const catalog = useMemo(() => catalogs[locale], [locale]);
  const value = useMemo(() => ({ locale, catalog }), [locale, catalog]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useTranslation() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useTranslation() must be used inside <LocaleProvider>');
  const t = useMemo(
    () => (key: TranslationKey, params?: Record<string, string | number>): string => {
      let value: string = ctx.catalog[key] ?? (enCatalog as Record<string, string>)[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) value = value.replace(`{${k}}`, String(v));
      }
      return value;
    },
    [ctx.catalog],
  );
  return { locale: ctx.locale, t };
}
```

> **Requirement**: `"resolveJsonModule": true` must be set in your plugin's `tsconfig.json`.

### Step 2 — Create catalogs

Create `locales/en.json` (flat object, dot-namespaced keys):

```json
{
  "common.cancel": "Cancel",
  "common.task": "{count} task",
  "common.tasks": "{count} tasks",
  "my_plugin.title": "My Plugin",
  "my_plugin.empty": "Nothing here yet."
}
```

Copy to `locales/es.json` and translate values (keep keys identical).

**Key conventions**: `namespace.descriptive_name`, `{param}` for interpolation,
two keys for plurals (`common.task` / `common.tasks`), HTML allowed in values
for guide/prose content.

### Step 3 — Wrap the plugin root

In your entry point (`index.tsx`):

```typescript
import { LocaleProvider } from './i18n';

// Inside your Component wrapper:
<LocaleProvider>
  <MyPlugin context={context} />
</LocaleProvider>
```

### Step 4 — Replace hardcoded strings

```typescript
import { useTranslation } from './i18n';
import type { TranslationKey } from './i18n';

export function MyComponent() {
  const { t } = useTranslation();
  return (
    <div>
      <h2>{t('my_plugin.title')}</h2>
      <button aria-label={t('common.cancel')}>{t('common.cancel')}</button>
      <span>{t(count === 1 ? 'common.task' : 'common.tasks', { count })}</span>
      {/* HTML prose content */}
      <li dangerouslySetInnerHTML={{ __html: t('guide.step1') }} />
    </div>
  );
}
```

**Month/day arrays** — replace hardcoded arrays with catalog-driven lookups:

```typescript
const MONTH_NAMES = (
  ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'] as const
).map(m => t(`calendar.month_${m}` as TranslationKey));
```

### Step 5 — Translate the plugin button name

Add the plugin name to the **host app** catalogs so the navigation button shows
the translated name:

```json
// frontend/src/i18n/locales/en.json
"plugin.name.my-plugin-id": "My Plugin"

// frontend/src/i18n/locales/es.json
"plugin.name.my-plugin-id": "Mi Plugin"
```

The host resolves this via `tDynamic('plugin.name.<id>', plugin.name)`.

### Step 6 — Write tests

Create `test-utils.tsx` for a shared render wrapper:

```typescript
import type { ReactElement } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { LocaleProvider } from './i18n';

function AllProviders({ children }: { children: React.ReactNode }) {
  return <LocaleProvider locale="en">{children}</LocaleProvider>;
}

function customRender(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, { wrapper: AllProviders, ...options });
}

export * from '@testing-library/react';
export { customRender as render };
```

Test coverage requirements:
- **Locale resolver**: `resolveLocale('es') → 'es'`, `resolveLocale('fr') → 'en'`
- **Catalog completeness**: Spanish has every key from English, no extras
- **Fallback**: Missing key returns English value, unknown key returns key string
- **Spanish rendering**: Wrap component in `<LocaleProvider locale="es">`, assert translated text

### Step 7 — Add a third language

Two changes, zero component modifications:

1. Create `locales/fr.json` — copy `en.json`, translate all values
2. In `i18n.tsx`: change `SUPPORTED_LOCALES` to `['en', 'es', 'fr'] as const` and add `import frCatalog from './locales/fr.json'` + register in `catalogs`

All components automatically pick up the new locale via `navigator.language`.

---

## Reference: Virtual Keyboard plugin

The Virtual Keyboard (`frontend/plugins/virtual-keyboard/`) is the canonical reference implementation. It demonstrates:

- Module-level `PluginContext` storage and injection into the React tree
- `context.playNote()` for attack/release audio via the host engine
- `context.emitNote()` to send note data to the WASM layout pipeline
- `useEffect` unmount cleanup to release held notes when navigating away
- A full Vitest test suite covering layout, MIDI mapping, and API calls

Since **Plugin API v10** the view composes the shared, host-provided keyboard
(`context.components.VirtualKeyboard`) instead of shipping its own; it keeps only
its chrome (title, staff, Clear button) around it.

---

## Reference: Reusable Virtual Keyboard component (v10)

The single on-screen piano keyboard for the whole app. Plugins embed it through
`context.components.VirtualKeyboard` — they never copy keyboard code.

```tsx
<context.components.VirtualKeyboard
  activeMidiNotes={playerState.activeNotePitches}   // keys to show pressed from an external source
  playNote={context.playNote}                        // host audio routing (optional)
  onKeyDown={(midi, ts) => { /* observe */ }}        // optional
  onKeyUp={(midi, attackedAt) => { /* observe */ }}  // optional
  initialOctaveShift={0}                             // optional
  fitMidiRange={context.scorePlayer.getScorePitchRange() ?? undefined}  // size to the piece
/>
```

- `activeMidiNotes` — render these MIDI pitches as pressed (e.g. the notes
  currently sounding in a score); combined with the keys the user holds.
- `playNote` — when provided, the component plays attack/release through it.
- `onKeyDown` / `onKeyUp` — observation callbacks for scoring or staff emission.
- `fitMidiRange` — when set, render only the whole octaves covering `{ min, max }`
  and scale the key width to fit the available space (down to a minimum), so most
  scores need **no scrolling**. Get it from `context.scorePlayer.getScorePitchRange()`
  (v10). Without it, the full 88-key piano renders at a fixed width and scrolls.
- The component renders **keys only**; compose your own title/staff/controls.

The Play plugin uses it as a **follow-along display**: `ScorePlayerState.activeNotePitches`
(v10) carries the MIDI pitches currently sounding, so the keyboard lights up in
step with playback while the score engine keeps producing the audio.

---

## Reference: Train plugin

The Train plugin (`frontend/plugins/train-view/`) is the reference implementation for:

- **Scheduled playback** — `context.playNote({ offsetMs })` fires notes at precise future times
- **Stop control** — `context.stopPlayback()` cancels all pending scheduled notes
- **Microphone pitch input** — `context.recording.subscribe(handler)` receives `PluginPitchEvent` objects from the host's shared mic stream
- **MIDI input** — `context.midi.subscribe(handler)` for hardware keyboard events
- **StaffViewer** — `context.components.StaffViewer` renders a read-only notation staff inside the plugin without importing the layout engine
- **Phase state machine** — `ready → countdown → playing → results`
- **Timer-based countdown** — compatible with `vi.useFakeTimers()` (no async/await)
- **Score preset (v2, Feature 034)** — requires **Plugin API v4**:
  - `context.scorePlayer.extractPracticeNotes(maxCount)` → `PluginScorePitches`
  - `context.components.ScoreSelector` — host-owned overlay for catalogue / file loading
  - Clef and octave are derived from the loaded score; controls disabled in Score mode
  - `generateScoreExercise(bpm, pitches, noteCount)` — plugin-internal factory
  - Preset caching: `scorePitches` preserved across preset switches
- **Note-duration checking (Feature 042)** — requires **Plugin API v7**:
  - `PluginPracticeNoteEntry.durationTicks` — written duration in ticks (960 PPQ); `0` = no hold required (backward-compatible)
  - New practice mode `'holding'` — engine stays on current note until `HOLD_COMPLETE` is dispatched
  - `HOLD_COMPLETE` action — advances session; records `correct` / `correct-late` result
  - `EARLY_RELEASE` action — records `early-release` result (0.5× score credit); session stays on same note for retry
  - Visual hold indicator rendered when `holdProgress > 0` and `requiredHoldMs > quarterNoteMs`
  - Quarter notes (`durationTicks <= 960`) and shorter advance immediately — no hold required
- A full Vitest test suite covering all user-visible behaviours (US1–US4)

---

## Reference: Virtual Keyboard Pro (importable plugin)

The Virtual Keyboard Pro (`plugins-external/virtual-keyboard-pro/`) is the canonical example of a **standalone importable plugin** — it lives outside `frontend/`, has its own `package.json` and build tooling, and is distributed as `virtual-keyboard-pro.zip`.

### Why it's a useful reference

- **Standalone project** — own `package.json`, `tsconfig.json`, `vitest.config.ts`; no Vite integration
- **esbuild compilation** — single `build.sh` compiles TSX → `dist/index.js` and merges CSS inline
- **CSS injection** — styles are appended to `<head>` at runtime via a self-invoking function in the bundle (needed because no Vite CSS pipeline is available for imported plugins)
- **Full Plugin API v2** — uses `playNote`, `emitNote`, `midi.subscribe`, `StaffViewer`; does NOT use `stopPlayback` or `recording`
- **24 Vitest tests** covering all four user stories (US1–US4) using a mock `PluginContext`
- **Three-octave layout** — `BASE_NOTES` array (36 notes) + `octaveOffset` useMemo shift pattern

### Source layout

```
plugins-external/virtual-keyboard-pro/
  package.json               # dev deps: esbuild, typescript, vitest, @testing-library/react
  tsconfig.json              # standalone — references ../frontend/src/plugin-api/index.ts
  vite.config.ts             # vitest config (jsdom env, globals, setupFiles)
  vitest.setup.ts            # @testing-library/jest-dom setup
  build.sh                   # esbuild → dist/index.js + CSS injection → ZIP
  scripts/inject-css.mjs     # CSS merger helper used by build.sh
  plugin.json                # manifest (id=virtual-keyboard-pro, pluginApiVersion="2")
  README.md                  # user-facing installation guide (included in ZIP)
  index.tsx                  # MusicorePlugin default export
  VirtualKeyboardPro.tsx     # main React component (~350 lines)
  VirtualKeyboardPro.css     # styles (compiled into index.js at build time)
  VirtualKeyboardPro.test.tsx # 24 Vitest tests (US1–US4)
```

### Build and distribute

```bash
cd plugins-external/virtual-keyboard-pro
npm install           # first time only
npm test              # run 24 Vitest tests
npm run build         # produces virtual-keyboard-pro.zip at repo root
```

The produced `virtual-keyboard-pro.zip` (≈5 KB) can be imported directly via the Musicore host importer:

**Settings → Plugins → Import Plugin → select `virtual-keyboard-pro.zip`**

---

## Built-in Core Plugins

### `play-score` — Play Score

| Field | Value |
|-------|-------|
| **ID** | `play-score` |
| **Name** | Play Score |
| **Version** | 1.0.0 |
| **Plugin API Version** | 3 |
| **Type** | `core` |
| **View** | `full-screen` |
| **Entry point** | `index.tsx` |

#### Description

Load and play scores from the built-in library or from a local file. Supports standard playback, note-tap seeking, pin/loop regions, tempo adjustment, and full audio teardown on exit.

#### Score Sources

- **Catalogue** — 6 pre-loaded `.mxl` scores bundled with the app
- **File** — user-supplied `.mxl` / `.xml` / `.musicxml` files from the device file picker

#### Context Requirements (Plugin API v3)

| Context Key | Usage |
|-------------|-------|
| `scorePlayer.getCatalogue()` | Populate selection screen |
| `scorePlayer.loadScore(source)` | Load catalogue or file score |
| `scorePlayer.subscribe(handler)` | React to state changes (status, tick, BPM) |
| `scorePlayer.play/pause/stop` | Playback control |
| `scorePlayer.seekToTick(tick)` | Note tap + return-to-start |
| `scorePlayer.setPinnedStart(tick\|null)` | Pin loop start |
| `scorePlayer.setLoopEnd(tick\|null)` | Pin loop end |
| `scorePlayer.setTempoMultiplier(m)` | Tempo control |
| `components.ScoreRenderer` | Host-provided score rendering component |
| `context.close()` | Return to landing screen via Back button |
| `context.stopPlayback()` | Used in teardown effect on unmount |

#### Event Flow

```
Landing screen
  → tap [plugin-launch-play-score]
  → ScoreSelectionScreen (selection)
      → tap score entry   → PlayScorePlugin (player)
      → tap Load from file → file picker → PlayScorePlugin (player)
  → PlayScorePlugin (player)
      → tap Back          → context.close()  → Landing screen
```

---

### Key implementation patterns

```tsx
// Octave shift: shift the full 3-octave BASE_NOTES array by ±12 semi-tones
const visibleNotes = useMemo(
  () => BASE_NOTES.map(n => resolveNote(n, octaveOffset)),
  [octaveOffset]
);

// MIDI subscription — re-subscribe when visible range changes
useEffect(() => {
  return context.midi.subscribe((event) => {
    if (event.type === 'release') {
      handleKeyUp(event.midiNote);
    } else {
      const note = visibleNotes.find(n => n.midi === event.midiNote);
      if (note) handleKeyDown(note);
    }
  });
}, [context, visibleNotes]);

// Empty staff on load — notes=[] renders clef + time signature only
<context.components.StaffViewer notes={playedNotes} clef="Treble" bpm={120} ... />
```
```

---

## Reference: Guide plugin (common)

| Field | Value |
|-------|-------|
| **ID** | `guide` |
| **Name** | Guide |
| **Icon** | 📖 |
| **Version** | 1.0.0 |
| **Plugin API Version** | 1 |
| **Type** | `common` |
| **View** | `window` |
| **Order** | 99 (rightmost nav bar entry) |
| **Entry point** | `index.tsx` |

#### Description

Built-in documentation plugin. Single scrollable reference page with five sections: app overview, score playback gestures, practice mode, train mode (ear-training), and MusicXML loading. Fully static — works offline.

#### Manifest placement

`type: "common"` → top nav bar. `order: 99` → rightmost. `view: "window"` + `pluginApiVersion: "1"` → host renders "← Back" button.

#### CSS theming

All colours use `--color-*` CSS custom properties (the App.css bridge tokens), inheriting every landing theme automatically. No hard-coded colour values.
