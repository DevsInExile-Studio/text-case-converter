// DOM layer: toolbar, workspace modes, history, persistence. All transforms come from core.js.

import * as core from './core.js';
import { DICTS, DEFAULT_LANG, LANGS } from './i18n.js';

const SETTINGS_KEY = 'text-case-tools:settings:v1';
const HISTORY_KEY = 'text-case-tools:history:v1';
const HISTORY_LIMIT = 30;
const UNDO_LIMIT = 200;
const TYPING_DEBOUNCE = 800;

const DEFAULT_PARAMS = {
  wrapWidth: 80,
  prefix: '> ',
  suffix: '',
  numberFormat: '{n}. ',
  quoteStyle: 'markdown',
  listType: 'ul',
  layoutFrom: 'en',
  layoutTo: 'ru',
  slugSeparator: '-',
  slugAscii: 'yes',
  dedupeCase: 'no',
};

const state = {
  lang: DEFAULT_LANG,
  theme: 'auto',
  privacy: true,
  mode: 'edit',
  fontSize: 14,
  lineHeight: 1.55,
  params: { ...DEFAULT_PARAMS },
  history: [],
  undo: { edit: [], split: [] },
  redo: { edit: [], split: [] },
  previousValue: '',
  pendingSnapshot: null,
  typingTimer: null,
};

const OPS = [
  {
    id: 'case',
    items: [
      { id: 'upper', run: (t) => core.toUpper(t), hotkey: 'Ctrl+Shift+1' },
      { id: 'lower', run: (t) => core.toLower(t), hotkey: 'Ctrl+Shift+2' },
      { id: 'sentence', run: (t) => core.toSentenceCase(t, { language: state.lang }), hotkey: 'Ctrl+Shift+3' },
      { id: 'title', run: (t) => core.toTitleCase(t, { language: state.lang }), hotkey: 'Ctrl+Shift+4' },
      { id: 'capitalize', run: (t) => core.toCapitalizeWords(t), hotkey: 'Ctrl+Shift+5' },
      { id: 'alternate', run: (t) => core.toAlternatingCase(t), hotkey: 'Ctrl+Shift+6' },
      { id: 'invert', run: (t) => core.toInvertCase(t), hotkey: 'Ctrl+Shift+7' },
    ],
  },
  {
    id: 'formats',
    items: [
      { id: 'camel', run: (t) => core.toCamelCase(t) },
      { id: 'pascal', run: (t) => core.toPascalCase(t) },
      { id: 'snake', run: (t) => core.toSnakeCase(t) },
      { id: 'screaming', run: (t) => core.toScreamingSnakeCase(t) },
      { id: 'kebab', run: (t) => core.toKebabCase(t) },
      { id: 'train', run: (t) => core.toTrainCase(t) },
      { id: 'dot', run: (t) => core.toDotCase(t) },
      { id: 'path', run: (t) => core.toPathCase(t) },
      {
        id: 'slug',
        run: (t, p) => core.slugify(t, { separator: p.slugSeparator, ascii: p.slugAscii !== 'no' }),
        param: [
          {
            type: 'select',
            key: 'slugSeparator',
            options: [{ value: '-', label: '-' }, { value: '_', label: '_' }, { value: '.', label: '.' }, { value: '/', label: '/' }],
          },
          {
            type: 'select',
            key: 'slugAscii',
            options: [{ value: 'yes', labelKey: 'slug.ascii.yes' }, { value: 'no', labelKey: 'slug.ascii.no' }],
          },
        ],
      },
    ],
  },
  {
    id: 'unicode',
    items: [
      { id: 'nfc', run: (t) => core.normalizeUnicode(t, 'NFC') },
      { id: 'nfd', run: (t) => core.normalizeUnicode(t, 'NFD') },
      { id: 'nfkc', run: (t) => core.normalizeUnicode(t, 'NFKC') },
      { id: 'nfkd', run: (t) => core.normalizeUnicode(t, 'NFKD') },
      { id: 'stripDiacritics', run: (t) => core.stripDiacritics(t) },
      { id: 'cleanInvisible', run: (t) => core.cleanInvisible(t) },
    ],
  },
  {
    id: 'whitespace',
    items: [
      { id: 'trim', run: (t) => core.trimAll(t) },
      { id: 'collapseSpaces', run: (t) => core.collapseSpaces(t) },
      { id: 'eolLF', run: (t) => core.normalizeEOL(t, core.EOL_LF) },
      { id: 'eolCRLF', run: (t) => core.normalizeEOL(t, core.EOL_CRLF) },
      { id: 'removeEmpty', run: (t) => core.removeEmptyLines(t) },
      { id: 'collapseEmpty', run: (t) => core.collapseEmptyLines(t) },
      { id: 'joinLines', run: (t) => core.joinLines(t) },
      { id: 'wrap', run: (t, p) => core.wrapText(t, p.wrapWidth), param: { type: 'number', key: 'wrapWidth', min: 1, max: 500 } },
      { id: 'sortAZ', run: (t) => core.sortLines(t, { order: 'az', locale: state.lang }) },
      { id: 'sortZA', run: (t) => core.sortLines(t, { order: 'za', locale: state.lang }) },
      { id: 'sortLengthAsc', run: (t) => core.sortLines(t, { order: 'length-asc', locale: state.lang }) },
      { id: 'sortLengthDesc', run: (t) => core.sortLines(t, { order: 'length-desc', locale: state.lang }) },
      { id: 'sortNatural', run: (t) => core.sortLines(t, { order: 'natural', locale: state.lang }) },
      { id: 'shuffle', run: (t) => core.shuffleLines(t) },
      { id: 'reverse', run: (t) => core.sortLines(t, { order: 'reverse' }) },
      {
        id: 'dedupe',
        run: (t, p) => core.dedupeLines(t, { caseSensitive: p.dedupeCase === 'yes' }),
        param: {
          type: 'select',
          key: 'dedupeCase',
          options: [{ value: 'no', labelKey: 'dedupe.case.no' }, { value: 'yes', labelKey: 'dedupe.case.yes' }],
        },
      },
      {
        id: 'dedupeCount',
        run: (t, p) => core.dedupeLines(t, { caseSensitive: p.dedupeCase === 'yes', countDuplicates: true }),
        param: {
          type: 'select',
          key: 'dedupeCase',
          options: [{ value: 'no', labelKey: 'dedupe.case.no' }, { value: 'yes', labelKey: 'dedupe.case.yes' }],
        },
      },
      { id: 'prefix', run: (t, p) => core.prefixLines(t, p.prefix), param: { type: 'text', key: 'prefix' } },
      { id: 'suffix', run: (t, p) => core.suffixLines(t, p.suffix), param: { type: 'text', key: 'suffix' } },
      { id: 'number', run: (t, p) => core.numberLines(t, { format: p.numberFormat }), param: { type: 'text', key: 'numberFormat' } },
      {
        id: 'quote',
        run: (t, p) => core.quoteLines(t, { style: p.quoteStyle }),
        param: {
          type: 'select',
          key: 'quoteStyle',
          options: [
            { value: 'markdown', labelKey: 'quote.markdown' },
            { value: 'double', labelKey: 'quote.double' },
            { value: 'single', labelKey: 'quote.single' },
          ],
        },
      },
      {
        id: 'list',
        run: (t, p) => core.toList(t, { type: p.listType }),
        param: {
          type: 'select',
          key: 'listType',
          options: [
            { value: 'ul', labelKey: 'list.ul' },
            { value: 'ol', labelKey: 'list.ol' },
          ],
        },
      },
    ],
  },
  {
    id: 'typography',
    items: [
      { id: 'quotesRu', run: (t) => core.convertQuotes(t, { style: 'ru' }) },
      { id: 'quotesDe', run: (t) => core.convertQuotes(t, { style: 'de' }) },
      { id: 'quotesEn', run: (t) => core.convertQuotes(t, { style: 'en' }) },
      { id: 'quotesStraight', run: (t) => core.convertQuotes(t, { direction: 'toStraight' }) },
      { id: 'dashesEm', run: (t) => core.convertDashes(t, { dash: 'em' }) },
      { id: 'dashesEn', run: (t) => core.convertDashes(t, { dash: 'en' }) },
      { id: 'ellipsis', run: (t) => core.convertEllipsis(t) },
    ],
  },
  {
    id: 'encoding',
    items: [
      { id: 'escapeHTML', run: (t) => core.escapeHTML(t) },
      { id: 'unescapeHTML', run: (t) => core.unescapeHTML(t) },
      { id: 'escapeJSON', run: (t) => core.escapeJSON(t) },
      { id: 'unescapeJSON', run: (t) => core.unescapeJSON(t) },
      { id: 'encodeURL', run: (t) => core.encodeURL(t) },
      { id: 'decodeURL', run: (t) => core.decodeURL(t) },
      { id: 'base64Encode', run: (t) => core.base64Encode(t) },
      { id: 'base64Decode', run: (t) => core.base64Decode(t) },
    ],
  },
  {
    id: 'layout',
    items: [
      {
        id: 'layout',
        run: (t, p) => core.switchLayout(t, { from: p.layoutFrom, to: p.layoutTo }),
        param: {
          type: 'layout',
          options: [
            { value: 'en', labelKey: 'layout.en' },
            { value: 'ru', labelKey: 'layout.ru' },
            { value: 'uk', labelKey: 'layout.uk' },
          ],
        },
      },
    ],
  },
];

const HOTKEYS = new Map();
for (const group of OPS) {
  for (const op of group.items) {
    if (op.hotkey) HOTKEYS.set(op.hotkey, op);
  }
}

const els = {};

function cacheEls() {
  [
    'editor', 'source', 'result', 'toolbar', 'editPane', 'splitPane',
    'modeEdit', 'modeSplit', 'undoBtn', 'redoBtn', 'copyBtn', 'pasteBtn', 'clearBtn',
    'downloadBtn', 'uploadBtn', 'swapBtn', 'copyResultBtn', 'fileInput',
    'langSelect', 'themeSelect', 'privacyToggle', 'settings',
    'fontSize', 'fontSizeOut', 'lineHeight', 'lineHeightOut',
    'historyPanel', 'historyList', 'historyEmpty', 'historyCount', 'historyClear', 'historyPrivacyNote',
    'statChars', 'statCharsNoSpaces', 'statWords', 'statLines', 'statBytes', 'statReading',
    'selectionStat', 'statSelChars', 'statSelWords', 'toast',
  ].forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

const $ = (id) => els[id];

function t(key) {
  return (DICTS[state.lang] && DICTS[state.lang][key]) ?? DICTS[DEFAULT_LANG][key] ?? key;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/* ------------------------------------------------------------ settings */

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) applyConfig(JSON.parse(raw));
  } catch {
    /* ignore corrupted settings */
  }
  applyConfig(readHashConfig() ?? {});
  state.params = { ...DEFAULT_PARAMS, ...state.params };
  state.fontSize = clamp(Number(state.fontSize) || 14, 11, 22);
  state.lineHeight = clamp(Number(state.lineHeight) || 1.55, 1.2, 2.2);
  if (!['edit', 'split'].includes(state.mode)) state.mode = 'edit';
  if (!['auto', 'light', 'dark'].includes(state.theme)) state.theme = 'auto';
  if (!DICTS[state.lang]) state.lang = DEFAULT_LANG;
}

function applyConfig(config) {
  if (!config || typeof config !== 'object') return;
  if (config.lang && DICTS[config.lang]) state.lang = config.lang;
  if (config.theme && ['auto', 'light', 'dark'].includes(config.theme)) state.theme = config.theme;
  if (typeof config.privacy === 'boolean') state.privacy = config.privacy;
  if (config.mode && ['edit', 'split'].includes(config.mode)) state.mode = config.mode;
  if (Number.isFinite(config.fontSize)) state.fontSize = config.fontSize;
  if (Number.isFinite(config.lineHeight)) state.lineHeight = config.lineHeight;
  if (config.params && typeof config.params === 'object') {
    state.params = { ...state.params, ...config.params };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      lang: state.lang,
      theme: state.theme,
      privacy: state.privacy,
      mode: state.mode,
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      params: state.params,
    }));
  } catch {
    /* storage may be unavailable */
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
  } catch {
    /* storage may be unavailable */
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data.filter((entry) => entry && typeof entry.op === 'string') : [];
  } catch {
    return [];
  }
}

/* --------------------------------------------------------------- theme */

function applyTheme() {
  const resolved = state.theme === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : state.theme;
  document.documentElement.dataset.theme = resolved;
}

/* ---------------------------------------------------------------- i18n */

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  buildThemeSelect();
  renderToolbar();
  renderHistory();
  updateStats();
}

/* ------------------------------------------------------------- toolbar */

function makeSelect(key, options) {
  const select = document.createElement('select');
  select.dataset.param = key;
  select.setAttribute('aria-label', t(options[0].labelKey));
  select.innerHTML = options
    .map((option) => `<option value="${option.value}">${option.label ?? t(option.labelKey)}</option>`)
    .join('');
  select.value = state.params[key] ?? options[0].value;
  return select;
}

function buildOpControl(op) {
  if (op.param) {
    const wrap = document.createElement('div');
    wrap.className = 'tool-param';
    const paramDefs = Array.isArray(op.param) ? op.param : [op.param];
    for (const param of paramDefs) {
      if (param.type === 'layout') {
        wrap.appendChild(makeSelect('layoutFrom', param.options));
        wrap.appendChild(makeSelect('layoutTo', param.options));
      } else if (param.type === 'select') {
        wrap.appendChild(makeSelect(param.key, param.options));
      } else {
        const input = document.createElement('input');
        input.type = param.type;
        input.dataset.param = param.key;
        input.value = state.params[param.key] ?? '';
        if (param.type === 'number') {
          input.min = String(param.min ?? 1);
          input.max = String(param.max ?? 999);
          input.inputMode = 'numeric';
        }
        wrap.appendChild(input);
      }
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tool-btn';
    button.textContent = t(`op.${op.id}`);
    button.setAttribute('aria-label', t(`op.${op.id}`));
    button.addEventListener('click', () => {
      syncParamsFromDom();
      applyOp(op);
    });
    wrap.appendChild(button);
    return wrap;
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool-btn';
  button.dataset.op = op.id;
  button.setAttribute('aria-label', t(`op.${op.id}`));
  button.textContent = t(`op.${op.id}`);
  if (op.hotkey) {
    const kbd = document.createElement('kbd');
    kbd.textContent = op.hotkey.replace('Ctrl+Shift+', 'Ctrl+⇧');
    button.appendChild(kbd);
  }
  button.addEventListener('click', () => applyOp(op));
  return button;
}

function renderToolbar() {
  els.toolbar.innerHTML = '';
  for (const group of OPS) {
    const section = document.createElement('div');
    section.className = 'tool-group';
    const label = document.createElement('span');
    label.className = 'tool-group-label';
    label.textContent = t(`group.${group.id}`);
    section.appendChild(label);
    for (const op of group.items) section.appendChild(buildOpControl(op));
    els.toolbar.appendChild(section);
  }
}

function syncParamsFromDom() {
  document.querySelectorAll('[data-param]').forEach((el) => {
    const key = el.dataset.param;
    if (el.tagName === 'SELECT') {
      state.params[key] = el.value;
    } else if (el.type === 'number') {
      const value = Number.parseInt(el.value, 10);
      state.params[key] = Number.isFinite(value) ? value : DEFAULT_PARAMS[key];
    } else {
      state.params[key] = el.value;
    }
  });
}

/* ----------------------------------------------------------- workspace */

function activeTextarea() {
  return state.mode === 'split' ? els.source : els.editor;
}

function outputTextarea() {
  return state.mode === 'split' ? els.result : els.editor;
}

function setMode(mode) {
  if (state.mode === mode) return;
  flushTyping();
  state.mode = mode;
  state.undo = { edit: [], split: [] };
  state.redo = { edit: [], split: [] };
  els.editPane.hidden = mode !== 'edit';
  els.splitPane.hidden = mode !== 'split';
  els.swapBtn.hidden = mode !== 'split';
  els.copyResultBtn.hidden = mode !== 'split';
  els.modeEdit.classList.toggle('is-active', mode === 'edit');
  els.modeSplit.classList.toggle('is-active', mode === 'split');
  state.previousValue = activeTextarea().value;
  updateStats();
  updateHash();
  activeTextarea().focus();
}

/* -------------------------------------------------------------- history */

function pushHistory(value) {
  const stack = state.undo[state.mode];
  stack.push(value);
  if (stack.length > UNDO_LIMIT) stack.shift();
  state.redo[state.mode] = [];
}

function commitTyping() {
  if (state.typingTimer) {
    clearTimeout(state.typingTimer);
    state.typingTimer = null;
  }
  if (state.pendingSnapshot !== null) {
    pushHistory(state.pendingSnapshot);
    state.pendingSnapshot = null;
  }
}

function flushTyping() {
  if (state.typingTimer) {
    clearTimeout(state.typingTimer);
    state.typingTimer = null;
  }
  if (state.pendingSnapshot !== null) {
    pushHistory(state.pendingSnapshot);
    state.pendingSnapshot = null;
  }
}

function undo() {
  const stack = state.undo[state.mode];
  if (!stack.length) return;
  flushTyping();
  const el = activeTextarea();
  state.redo[state.mode].push(el.value);
  const value = stack.pop();
  state.previousValue = value;
  el.value = value;
  if (state.mode === 'split') els.result.value = '';
  updateStats();
}

function redo() {
  const stack = state.redo[state.mode];
  if (!stack.length) return;
  flushTyping();
  const el = activeTextarea();
  state.undo[state.mode].push(el.value);
  const value = stack.pop();
  state.previousValue = value;
  el.value = value;
  if (state.mode === 'split') els.result.value = '';
  updateStats();
}

/* --------------------------------------------------------------- ops */

function applyOp(op) {
  const el = activeTextarea();
  flushTyping();
  const input = el.value;
  let output;
  try {
    output = op.run(input, state.params);
  } catch (error) {
    console.error(error);
    showToast(t('msg.error'));
    return;
  }
  if (output === input) {
    if (state.mode === 'split') els.result.value = output;
    showToast(t('msg.noop'));
    return;
  }
  pushHistory(input);
  state.previousValue = output;
  el.value = output;
  if (state.mode === 'split') els.result.value = output;
  recordHistory(op.id, output);
  updateStats();
  showToast(`${t('live.applied')}: ${t(`op.${op.id}`)}`);
}

function recordHistory(opId, output) {
  state.history.unshift({
    op: opId,
    ts: Date.now(),
    preview: state.privacy ? '' : output.slice(0, 140),
  });
  if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT;
  saveHistory();
  renderHistory();
}

function renderHistory() {
  els.historyCount.textContent = `(${state.history.length})`;
  els.historyList.innerHTML = '';
  els.historyEmpty.hidden = state.history.length > 0;
  els.historyPrivacyNote.hidden = !state.privacy;
  for (const entry of state.history) {
    const item = document.createElement('li');
    const name = document.createElement('div');
    name.className = 'history-op';
    name.textContent = t(`op.${entry.op}`);
    const time = document.createElement('span');
    time.className = 'history-time';
    time.textContent = new Date(entry.ts).toLocaleTimeString(state.lang);
    item.append(name, time);
    if (entry.preview) {
      const preview = document.createElement('div');
      preview.className = 'history-preview';
      preview.textContent = entry.preview;
      item.appendChild(preview);
    }
    els.historyList.appendChild(item);
  }
}

/* --------------------------------------------------------------- stats */

function formatNumber(value) {
  return new Intl.NumberFormat(state.lang).format(value);
}

function formatReading(seconds) {
  if (seconds < 60) return `${seconds} ${t('word.second')}`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes} ${t('word.minute')} ${rest} ${t('word.second')}`;
}

function updateStats() {
  const el = activeTextarea();
  const value = el.value;
  const stats = core.computeStats(value, { start: el.selectionStart, end: el.selectionEnd });
  els.statChars.textContent = formatNumber(stats.chars);
  els.statCharsNoSpaces.textContent = formatNumber(stats.charsNoSpaces);
  els.statWords.textContent = formatNumber(stats.words);
  els.statLines.textContent = formatNumber(stats.lines);
  els.statBytes.textContent = formatNumber(stats.bytes);
  els.statReading.textContent = formatReading(stats.readingSeconds);
  const hasSelection = stats.selection !== null;
  els.selectionStat.hidden = !hasSelection;
  if (hasSelection) {
    els.statSelChars.textContent = formatNumber(stats.selection.chars);
    els.statSelWords.textContent = formatNumber(stats.selection.words);
  }
}

/* ------------------------------------------------------------- actions */

async function copyOutput() {
  const value = outputTextarea().value;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    const el = outputTextarea();
    el.focus();
    el.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    el.setSelectionRange(0, 0);
  }
  showToast(ok ? t('msg.copied') : t('msg.copiedFail'));
}

async function pasteIntoActive() {
  const el = activeTextarea();
  let text = null;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = null;
  }
  if (text === null) {
    showToast(t('msg.pasteFail'));
    return;
  }
  if (!text) return;
  flushTyping();
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const next = el.value.slice(0, start) + text + el.value.slice(end);
  pushHistory(el.value);
  el.value = next;
  state.previousValue = next;
  const caret = start + text.length;
  el.setSelectionRange(caret, caret);
  if (state.mode === 'split') els.result.value = '';
  updateStats();
  showToast(t('msg.pasted'));
}

function clearActive() {
  flushTyping();
  const el = activeTextarea();
  if (!el.value) return;
  pushHistory(el.value);
  el.value = '';
  state.previousValue = '';
  if (state.mode === 'split') els.result.value = '';
  updateStats();
  showToast(t('msg.cleared'));
}

function downloadOutput() {
  const value = outputTextarea().value;
  const blob = new Blob([value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'text-case-tools.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(t('msg.download'));
}

function loadFile(file) {
  if (!file) return;
  file.text().then((text) => {
    flushTyping();
    const el = activeTextarea();
    pushHistory(el.value);
    el.value = text;
    state.previousValue = text;
    if (state.mode === 'split') els.result.value = '';
    updateStats();
    showToast(t('msg.loaded'));
  }).catch(() => showToast(t('msg.error')));
}

function swapResult() {
  if (state.mode !== 'split') return;
  flushTyping();
  const next = els.result.value;
  pushHistory(els.source.value);
  els.source.value = next;
  state.previousValue = next;
  updateStats();
}

/* ------------------------------------------------------------ hash cfg */

function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function readHashConfig() {
  const match = window.location.hash.match(/cfg=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  try {
    return JSON.parse(decodeBase64Url(match[1]));
  } catch {
    return null;
  }
}

function updateHash() {
  const config = {
    lang: state.lang,
    theme: state.theme,
    privacy: state.privacy,
    mode: state.mode,
    fontSize: state.fontSize,
    lineHeight: state.lineHeight,
    params: state.params,
  };
  window.history.replaceState(null, '', `#cfg=${encodeBase64Url(JSON.stringify(config))}`);
}

const updateHashSoon = debounce(updateHash, 250);
const saveSettingsSoon = debounce(saveSettings, 250);

/* --------------------------------------------------------------- toast */

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 1800);
}

/* -------------------------------------------------------------- events */

function buildLangSelect() {
  els.langSelect.innerHTML = LANGS
    .map((lang) => `<option value="${lang.id}">${lang.label}</option>`)
    .join('');
  els.langSelect.value = state.lang;
}

function buildThemeSelect() {
  const options = [
    { value: 'auto', labelKey: 'theme.auto' },
    { value: 'light', labelKey: 'theme.light' },
    { value: 'dark', labelKey: 'theme.dark' },
  ];
  els.themeSelect.innerHTML = options
    .map((option) => `<option value="${option.value}">${t(option.labelKey)}</option>`)
    .join('');
  els.themeSelect.value = state.theme;
}

function keyFromEvent(event) {
  const code = event.code;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'Space';
  if (code.startsWith('Numpad')) return `Numpad${code.slice(6)}`;
  return event.key;
}

function onKeydown(event) {
  const parts = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(keyFromEvent(event));
  const combo = parts.join('+');

  const target = event.target;
  const inSmallInput = target && target.tagName === 'INPUT' && !['checkbox', 'range', 'file'].includes(target.type);
  const inSelect = target && target.tagName === 'SELECT';
  if ((inSmallInput || inSelect) && (combo === 'Ctrl+Z' || combo === 'Ctrl+Shift+Z' || combo === 'Ctrl+Y')) {
    return;
  }

  if (combo === 'Ctrl+Z') {
    event.preventDefault();
    undo();
    return;
  }
  if (combo === 'Ctrl+Shift+Z' || combo === 'Ctrl+Y') {
    event.preventDefault();
    redo();
    return;
  }
  const op = HOTKEYS.get(combo);
  if (op) {
    event.preventDefault();
    syncParamsFromDom();
    applyOp(op);
  }
}

function bindEvents() {
  els.modeEdit.addEventListener('click', () => setMode('edit'));
  els.modeSplit.addEventListener('click', () => setMode('split'));
  els.undoBtn.addEventListener('click', undo);
  els.redoBtn.addEventListener('click', redo);
  els.copyBtn.addEventListener('click', copyOutput);
  els.pasteBtn.addEventListener('click', pasteIntoActive);
  els.clearBtn.addEventListener('click', clearActive);
  els.downloadBtn.addEventListener('click', downloadOutput);
  els.uploadBtn.addEventListener('click', () => els.fileInput.click());
  els.swapBtn.addEventListener('click', swapResult);
  els.copyResultBtn.addEventListener('click', () => {
    const value = els.result.value;
    navigator.clipboard.writeText(value).then(
      () => showToast(t('msg.copied')),
      () => showToast(t('msg.copiedFail')),
    );
  });

  els.fileInput.addEventListener('change', () => {
    loadFile(els.fileInput.files[0]);
    els.fileInput.value = '';
  });

  els.langSelect.addEventListener('change', () => {
    state.lang = els.langSelect.value;
    applyI18n();
    saveSettingsSoon();
    updateHashSoon();
  });

  els.themeSelect.addEventListener('change', () => {
    state.theme = els.themeSelect.value;
    applyTheme();
    saveSettingsSoon();
    updateHashSoon();
  });

  els.privacyToggle.addEventListener('change', () => {
    state.privacy = els.privacyToggle.checked;
    renderHistory();
    saveSettingsSoon();
    updateHashSoon();
  });

  els.fontSize.addEventListener('input', () => {
    state.fontSize = Number.parseInt(els.fontSize.value, 10);
    document.documentElement.style.setProperty('--fs', `${state.fontSize}px`);
    els.fontSizeOut.textContent = String(state.fontSize);
    saveSettingsSoon();
    updateHashSoon();
  });

  els.lineHeight.addEventListener('input', () => {
    state.lineHeight = Number.parseFloat(els.lineHeight.value);
    document.documentElement.style.setProperty('--lh', String(state.lineHeight));
    els.lineHeightOut.textContent = String(state.lineHeight);
    saveSettingsSoon();
    updateHashSoon();
  });

  els.historyClear.addEventListener('click', () => {
    state.history = [];
    saveHistory();
    renderHistory();
  });

  for (const el of [els.editor, els.source]) {
    el.addEventListener('input', () => {
      updateStats();
      if (state.pendingSnapshot === null) {
        state.pendingSnapshot = state.previousValue;
        state.typingTimer = setTimeout(commitTyping, TYPING_DEBOUNCE);
      }
      state.previousValue = el.value;
    });
  }

  document.addEventListener('selectionchange', () => {
    const active = document.activeElement;
    if (active === els.editor || active === els.source) updateStats();
  });

  document.addEventListener('keydown', onKeydown);

  els.toolbar.addEventListener('input', (event) => {
    if (event.target.matches('[data-param]')) {
      syncParamsFromDom();
      saveSettingsSoon();
      updateHashSoon();
    }
  });
  els.toolbar.addEventListener('change', (event) => {
    if (event.target.matches('[data-param]')) {
      syncParamsFromDom();
      saveSettingsSoon();
      updateHashSoon();
    }
  });

  document.addEventListener('dragenter', (event) => {
    event.preventDefault();
    document.body.classList.add('is-dragging');
  });
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) document.body.classList.remove('is-dragging');
  });
  document.addEventListener('drop', (event) => {
    event.preventDefault();
    document.body.classList.remove('is-dragging');
    loadFile(event.dataTransfer?.files?.[0]);
  });

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.theme === 'auto') applyTheme();
  });

  window.addEventListener('hashchange', () => {
    const config = readHashConfig();
    if (config) {
      applyConfig(config);
      applySettingsToDom();
      applyI18n();
      applyTheme();
      updateStats();
    }
  });
}

function applySettingsToDom() {
  els.langSelect.value = state.lang;
  els.themeSelect.value = state.theme;
  els.privacyToggle.checked = state.privacy;
  els.fontSize.value = String(state.fontSize);
  els.fontSizeOut.textContent = String(state.fontSize);
  els.lineHeight.value = String(state.lineHeight);
  els.lineHeightOut.textContent = String(state.lineHeight);
  document.documentElement.style.setProperty('--fs', `${state.fontSize}px`);
  document.documentElement.style.setProperty('--lh', String(state.lineHeight));
  els.editPane.hidden = state.mode !== 'edit';
  els.splitPane.hidden = state.mode !== 'split';
  els.swapBtn.hidden = state.mode !== 'split';
  els.copyResultBtn.hidden = state.mode !== 'split';
  els.modeEdit.classList.toggle('is-active', state.mode === 'edit');
  els.modeSplit.classList.toggle('is-active', state.mode === 'split');
  state.previousValue = activeTextarea().value;
}

function init() {
  cacheEls();
  loadSettings();
  state.history = loadHistory();
  buildLangSelect();
  buildThemeSelect();
  bindEvents();
  applySettingsToDom();
  applyTheme();
  applyI18n();
  updateStats();
  renderHistory();
  updateHash();
  activeTextarea().focus();
}

init();
