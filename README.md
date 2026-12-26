# Text Case Tools

A dependency-free, fully client-side text workbench: case conversion, programming
formats, Unicode normalization, whitespace cleanup, typography, encoding and
keyboard-layout repair. It runs as a static site on GitHub Pages — no backend,
no database, no network calls. All text stays in the browser.

![license](https://img.shields.io/badge/license-Apache--2.0-blue)

## Features

**Case**

- `UPPERCASE`, `lowercase`, `Sentence case` (protects abbreviations and initials),
  `Title Case` (stop words for EN/RU/UK, acronym exceptions, hyphenation),
  `Capitalize Each Word`, `Alternating`, `tOGGLE cASE`.
- Latin and Cyrillic are handled natively; all functions operate on code points,
  not UTF-16 units.

**Programming and slug formats**

- `camelCase`, `PascalCase`, `snake_case`, `SCREAMING_SNAKE_CASE`, `kebab-case`,
  `Train-Case`, `dot.case`, `path/case`.
- `slugify` with GOST/ISO-like Cyrillic transliteration, diacritic folding,
  configurable separator and an `ascii` mode.

**Unicode**

- `NFC`, `NFD`, `NFKC`, `NFKD` normalization.
- Diacritic removal that preserves Cyrillic `й/ё/ї` (combining marks are stripped
  only after non-Cyrillic base letters).
- Invisible-character cleanup: NBSP, narrow NBSP, ZWSP, ZWNJ, ZWJ, BOM, soft
  hyphen, word joiner, LRM/RLM, Mongolian vowel separator.

**Whitespace and structure**

- Trim, collapse spaces/tabs, normalize EOL (`LF`/`CRLF`), remove or collapse
  empty lines.
- Join broken lines (with optional de-hyphenation, paragraph aware) and wrap to a
  column width.
- Sort A→Z, Z→A, length, natural numeric order, shuffle (seeded), reverse.
- Dedupe with case sensitivity and duplicate counting.
- Prefix, suffix, line numbering (template), quote wrapping, bullet/numbered lists.

**Typography**

- Straight quotes → `«ёлочки»`, `„лапки“`, `“curly”`, plus conversion back to
  straight quotes. Apostrophes are preserved.
- `--` / ` - ` → em/en dash, `...` → `…`.

**Encoding and layout**

- HTML entities, JSON strings, URL encoding, UTF-8-safe Base64.
- Keyboard layout repair EN → RU/UA and back, preserving per-character case.

**Workspace**

- Edit mode (single buffer, transforms in place) and Split mode (source → result,
  with `Result → source`).
- Live status bar: characters (with/without spaces), words, lines, UTF-8 bytes,
  reading time, selection size.
- Copy, paste, undo/redo, clear, download `.txt`, local file load (button or
  drag-and-drop).
- Transformation history in `localStorage` with one-click clearing. Privacy mode
  (on by default) stores only operation names and timestamps — never text.
- Light/dark theme with `prefers-color-scheme` auto detection, adjustable editor
  font size and line height.
- UI in English, Russian and Ukrainian.
- Settings are shared through the URL hash (`#cfg=…`) — the hash contains only
  preferences, never user text.

## Interface

The layout is a flat, Swiss-style work grid: a compact header (brand, language,
theme, privacy, settings), a single horizontally scrolling toolbar with grouped
operations, an action bar (mode switch, undo/redo, clipboard, file, history), the
workspace itself (85–90 % of the viewport), and a monospaced status bar. There are
no gradients, glass panels, marketing banners or emoji icons. The accent colour is
a muted technical teal (`#0F766E`); the light theme uses a warm paper background
(`#F4F2EC`) and the dark theme a deep charcoal (`#111214`).

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Tt  TEXT CASE TOOLS        [EN▾] [Auto▾] [✓ Privacy] [Settings]          │
├──────────────────────────────────────────────────────────────────────────┤
│ Case UPPER lower Sentence … │ Formats camel Pascal … │ Unicode NFC …     │
├──────────────────────────────────────────────────────────────────────────┤
│ [Edit|Split] Undo Redo │ Copy Paste Clear │ Download Load │ History (0)  │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   monospace editor / source → result                                     │
│                                                                          │
├──────────────────────────────────────────────────────────────────────────┤
│ Characters 1 234 │ No spaces 1 042 │ Words 210 │ Lines 12 │ Bytes 1 480  │
└──────────────────────────────────────────────────────────────────────────┘
```

## Local run

The site uses native ES modules, so it must be served over HTTP (opening
`index.html` from `file://` is blocked by browser module rules).

```bash
# any static server works
npm run serve                 # python3 -m http.server 8080
# or: npx serve .
```

Then open <http://localhost:8080>.

## Deploy to GitHub Pages

**Primary path — GitHub Actions (recommended).**

1. Push this repository to GitHub.
2. In the repository settings open **Settings → Pages → Build and deployment** and
   set **Source** to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which uploads the
   repository root with `actions/upload-pages-artifact` and publishes it with
   `actions/deploy-pages`.

The site is served from the repository root, so all asset URLs are relative
(`./styles/main.css`, `./js/ui.js`) and work under
`https://<user>.github.io/<repository>/`.

**Fallback — classic `gh-pages` branch.**

1. Set **Settings → Pages → Source** to **Deploy from a branch**, branch
   `gh-pages`, folder `/ (root)`.
2. `.github/workflows/deploy-gh-pages.yml` mirrors `main` into `gh-pages` on every
   push, so the branch always contains the static site.

## Repository structure

```
index.html            # markup skeleton
styles/main.css       # design system (light/dark, responsive)
js/core.js            # pure transformation functions (no DOM)
js/ui.js              # DOM, toolbar, history, persistence, hotkeys
js/i18n.js            # EN / RU / UK dictionaries
tests/core.test.js    # node:test unit tests for the core
tests/ui.smoke.test.js# DOM smoke tests (linkedom)
.github/workflows/    # Pages deploy + test workflows
```

The core is deliberately separated from the UI: `js/core.js` has no DOM access and
can be imported directly in Node or bundled into another project.

## Core API

```js
import {
  toUpper, toSentenceCase, toTitleCase, toCamelCase, slugify,
  normalizeUnicode, stripDiacritics, cleanInvisible,
  joinLines, wrapText, sortLines, dedupeLines,
  convertQuotes, convertDashes,
  escapeHTML, base64Encode, switchLayout, computeStats,
} from './js/core.js';

toTitleCase('the lord of the rings', { language: 'en' }); // 'The Lord of the Rings'
slugify('Привет мир');                                    // 'privet-mir'
stripDiacritics('Crème Brûlée');                          // 'Creme Brulee'
normalizeUnicode('é', 'NFD');                             // 'e' + U+0301
switchLayout('Ghbdtn', { from: 'en', to: 'ru' });         // 'Привет'
computeStats('Привет мир');                               // { chars, words, lines, bytes, … }
```

Every function takes the source string as its first argument and an optional
options object as its second. See the JSDoc-free source for option names; the unit
tests in `tests/core.test.js` document the expected behaviour.

## Tests

```bash
npm install     # dev dependency: linkedom (DOM smoke tests)
npm test        # node --test
```

The suite covers Cyrillic case handling, `camelCase`/`snake_case`, NFD
decomposition and diacritic stripping, dedupe, quote conversion, encoding
round-trips, keyboard layouts, statistics, and a DOM smoke test that exercises the
toolbar, modes, history, i18n, theme and URL hash.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+1` | UPPERCASE |
| `Ctrl+Shift+2` | lowercase |
| `Ctrl+Shift+3` | Sentence case |
| `Ctrl+Shift+4` | Title Case |
| `Ctrl+Shift+5` | Capitalize Each Word |
| `Ctrl+Shift+6` | Alternating |
| `Ctrl+Shift+7` | tOGGLE cASE |
| `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` | Undo / redo |

## Privacy

All processing is local. Nothing is uploaded. History is stored only in
`localStorage`; enable **Privacy mode** (default) to store operation names and
timestamps instead of text previews, and use **Clear history** to wipe it. The URL
hash never contains the buffer contents.

## Browser support

Modern evergreen browsers (Chrome, Firefox, Safari, Edge). Requires support for ES
modules, `Intl.Collator`, `TextEncoder`/`TextDecoder` and `matchMedia`. Node 18+
is enough to run the core and the tests.

## License

Apache-2.0. See [LICENSE](LICENSE).
