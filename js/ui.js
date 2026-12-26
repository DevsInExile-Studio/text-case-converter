// DOM layer: operations sidebar, live before/after preview, history, persistence.

import * as core from './core.js';
import { DICTS, DEFAULT_LANG, LANGS } from './i18n.js';

const SETTINGS_KEY = 'text-case-tools:settings:v1';
const HISTORY_KEY = 'text-case-tools:history:v1';
const HISTORY_LIMIT = 30;
const UNDO_LIMIT = 200;
const PREVIEW_DEBOUNCE = 120;
const TYPING_HISTORY_DEBOUNCE = 2000;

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
  privacy: false,
  fontSize: 14,
  lineHeight: 1.55,
  highlightDiff: true,
  activeOpId: null,
  params: { ...DEFAULT_PARAMS },
  resultText: '',
  lastDiff: null,
  history: [],
  undoStack: [],
  redoStack: [],
  previousValue: '',
  pendingSnapshot: null,
  typingTimer: null,
  previewTimer: null,
  historyTimer: null,
  search: '',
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
    if (op.hotkey) HOTKEYS.set(op.hotkey, op.id);
  }
}

const els = {};

function cacheEls() {
  [
    'source', 'resultView', 'opsGroups', 'opsSearch', 'opsEmpty', 'activeOpLabel',
    'applyBtn', 'copyResultBtn', 'clearBtn', 'undoBtn', 'redoBtn', 'downloadBtn', 'uploadBtn', 'fileInput',
    'langSelect', 'themeSelect', 'privacyToggle', 'settings',
    'fontSize', 'fontSizeOut', 'lineHeight', 'lineHeightOut', 'highlightDiff',
    'sourceStats', 'resultStats', 'diffStats', 'selectionStat', 'statSelChars', 'statSelWords',
    'historySection', 'historyList', 'historyEmpty', 'historyCount', 'historyClear', 'historyPrivacyNote',
    'toast',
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

function getOp(id) {
  if (!id) return null;
  for (const group of OPS) {
    const found = group.items.find((op) => op.id === id);
    if (found) return found;
  }
  return null;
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
  if (!['auto', 'light', 'dark'].includes(state.theme)) state.theme = 'auto';
  if (typeof state.highlightDiff !== 'boolean') state.highlightDiff = true;
  if (!DICTS[state.lang]) state.lang = DEFAULT_LANG;
  if (!getOp(state.activeOpId)) state.activeOpId = null;
}

function applyConfig(config) {
  if (!config || typeof config !== 'object') return;
  if (config.lang && DICTS[config.lang]) state.lang = config.lang;
  if (config.theme && ['auto', 'light', 'dark'].includes(config.theme)) state.theme = config.theme;
  if (typeof config.privacy === 'boolean') state.privacy = config.privacy;
  if (typeof config.highlightDiff === 'boolean') state.highlightDiff = config.highlightDiff;
  if (Number.isFinite(config.fontSize)) state.fontSize = config.fontSize;
  if (Number.isFinite(config.lineHeight)) state.lineHeight = config.lineHeight;
  if (config.activeOpId && getOp(config.activeOpId)) state.activeOpId = config.activeOpId;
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
      highlightDiff: state.highlightDiff,
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      activeOpId: state.activeOpId,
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
    return Array.isArray(data) ? data.filter((entry) => entry && typeof entry === 'object') : [];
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
  renderOps();
  renderHistory();
  updateStats();
  updateActiveOpUI();
}

/* ----------------------------------------------------------------- ops */

function makeSelect(key, options) {
  const select = document.createElement('select');
  select.dataset.param = key;
  select.setAttribute('aria-label', t(options[0].labelKey ?? key));
  select.innerHTML = options
    .map((option) => `<option value="${option.value}">${option.label ?? t(option.labelKey)}</option>`)
    .join('');
  select.value = state.params[key] ?? options[0].value;
  return select;
}

function buildOpControl(op) {
  const item = document.createElement('div');
  item.className = 'op-item';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'op-btn';
  button.dataset.op = op.id;
  button.setAttribute('aria-pressed', String(state.activeOpId === op.id));
  button.setAttribute('aria-label', t(`op.${op.id}`));
  button.textContent = t(`op.${op.id}`);
  if (op.hotkey) {
    const kbd = document.createElement('kbd');
    kbd.textContent = op.hotkey.replace('Ctrl+Shift+', 'Ctrl+⇧');
    button.appendChild(kbd);
  }
  item.appendChild(button);

  if (op.param) {
    const paramDefs = Array.isArray(op.param) ? op.param : [op.param];
    const wrap = document.createElement('div');
    wrap.className = 'op-params';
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
    item.appendChild(wrap);
  }

  button.addEventListener('click', () => {
    syncParamsFromDom();
    toggleActiveOp(op.id);
  });
  return item;
}

function renderOps() {
  els.opsGroups.innerHTML = '';
  for (const group of OPS) {
    const section = document.createElement('section');
    section.className = 'op-group';
    section.dataset.group = group.id;
    const heading = document.createElement('h2');
    heading.className = 'op-group-title';
    heading.textContent = t(`group.${group.id}`);
    section.appendChild(heading);
    const list = document.createElement('div');
    list.className = 'op-group-list';
    for (const op of group.items) {
      const item = buildOpControl(op);
      item.dataset.label = t(`op.${op.id}`).toLowerCase();
      list.appendChild(item);
    }
    section.appendChild(list);
    els.opsGroups.appendChild(section);
  }
  filterOps();
}

function filterOps() {
  const query = state.search.trim().toLowerCase();
  let visible = 0;
  document.querySelectorAll('#opsGroups .op-group').forEach((group) => {
    let groupVisible = 0;
    group.querySelectorAll('.op-item').forEach((item) => {
      const match = !query
        || (item.dataset.label ?? '').includes(query)
        || (item.querySelector('.op-btn')?.dataset.op ?? '').includes(query);
      item.hidden = !match;
      if (match) groupVisible += 1;
    });
    group.hidden = groupVisible === 0;
    visible += groupVisible;
  });
  els.opsEmpty.hidden = visible !== 0;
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

function toggleActiveOp(id) {
  state.activeOpId = state.activeOpId === id ? null : id;
  updateActiveOpUI();
  updatePreview();
  saveSettingsSoon();
  updateHashSoon();
}

function updateActiveOpUI() {
  document.querySelectorAll('#opsGroups .op-btn').forEach((button) => {
    const active = button.dataset.op === state.activeOpId;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('is-active', active);
  });
  const op = getOp(state.activeOpId);
  els.activeOpLabel.textContent = op ? t(`op.${op.id}`) : t('transform.noOp');
  els.activeOpLabel.classList.toggle('is-empty', !op);
}

/* -------------------------------------------------------------- preview */

function updatePreview() {
  const source = els.source.value;
  const op = getOp(state.activeOpId);
  let result = source;
  if (op) {
    try {
      result = op.run(source, state.params);
    } catch (error) {
      console.error(error);
      result = source;
    }
  }
  state.resultText = result;
  state.lastDiff = op && state.highlightDiff ? core.diffText(source, result) : null;
  renderResultView();
  updateStats();
  updateActionState();
}

function renderResultView() {
  const op = getOp(state.activeOpId);
  const result = state.resultText;
  els.resultView.innerHTML = '';
  if (!op) {
    els.resultView.classList.add('is-empty');
    els.resultView.textContent = t('result.placeholder');
    return;
  }
  els.resultView.classList.remove('is-empty');
  if (!state.highlightDiff) {
    els.resultView.textContent = result;
    return;
  }
  for (const segment of state.lastDiff ? state.lastDiff.segments : []) {
    if (segment.type === 'add') {
      const span = document.createElement('span');
      span.className = 'diff-add';
      span.textContent = segment.text;
      els.resultView.appendChild(span);
    } else if (segment.type === 'same') {
      els.resultView.appendChild(document.createTextNode(segment.text));
    }
  }
}

function updateActionState() {
  const op = getOp(state.activeOpId);
  const hasChanges = Boolean(op) && state.resultText !== els.source.value;
  els.applyBtn.disabled = !hasChanges;
  els.copyResultBtn.disabled = !op;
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

function statHtml(label, value) {
  return `<span class="stat"><span class="stat-label">${label}</span> <b>${value}</b></span>`;
}

function updateStats() {
  const source = els.source.value;
  const sourceStats = core.computeStats(source, { start: els.source.selectionStart, end: els.source.selectionEnd });
  const resultStats = core.computeStats(state.resultText);

  els.sourceStats.innerHTML =
    statHtml(t('status.chars'), formatNumber(sourceStats.chars)) +
    statHtml(t('status.charsNoSpaces'), formatNumber(sourceStats.charsNoSpaces)) +
    statHtml(t('status.words'), formatNumber(sourceStats.words)) +
    statHtml(t('status.lines'), formatNumber(sourceStats.lines)) +
    statHtml(t('status.bytes'), formatNumber(sourceStats.bytes)) +
    statHtml(t('status.reading'), formatReading(sourceStats.readingSeconds));

  els.resultStats.innerHTML =
    statHtml(t('status.chars'), formatNumber(resultStats.chars)) +
    statHtml(t('status.words'), formatNumber(resultStats.words)) +
    statHtml(t('status.lines'), formatNumber(resultStats.lines));

  const diff = state.lastDiff;
  const showDiff = Boolean(diff) && (diff.added > 0 || diff.removed > 0);
  els.diffStats.hidden = !showDiff;
  if (showDiff) {
    els.diffStats.innerHTML =
      `<span class="stat-label">${t('status.diff')}</span> ` +
      `<b class="diff-add-text">+${formatNumber(diff.added)} ${t('transform.diff.added')}</b> ` +
      `<b class="diff-del-text">−${formatNumber(diff.removed)} ${t('transform.diff.removed')}</b>`;
  }

  const hasSelection = sourceStats.selection !== null;
  els.selectionStat.hidden = !hasSelection;
  if (hasSelection) {
    els.statSelChars.textContent = formatNumber(sourceStats.selection.chars);
    els.statSelWords.textContent = formatNumber(sourceStats.selection.words);
  }
}

/* ------------------------------------------------------------- history */

function recordHistory(source, result, opId) {
  const ts = Date.now();
  if (state.privacy) {
    const last = state.history[0];
    if (last && last.op === opId && !last.source && ts - last.ts < 5000) return;
    state.history.unshift({ source: '', result: '', op: opId, ts });
  } else {
    const last = state.history[0];
    if (last && last.source === source && last.op === opId) return;
    state.history.unshift({ source, result, op: opId, ts });
  }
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
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'history-card';
    card.setAttribute('aria-label', t('history.restore'));

    const top = document.createElement('span');
    top.className = 'history-top';
    const name = document.createElement('span');
    name.className = 'history-op';
    name.textContent = entry.op ? t(`op.${entry.op}`) : t('history.typed');
    const time = document.createElement('span');
    time.className = 'history-time';
    time.textContent = new Date(entry.ts).toLocaleTimeString(state.lang);
    top.append(name, time);
    card.appendChild(top);

    if (state.privacy) {
      const note = document.createElement('span');
      note.className = 'history-preview is-muted';
      note.textContent = t('history.privacy');
      card.appendChild(note);
    } else {
      const sourceLine = document.createElement('span');
      sourceLine.className = 'history-preview';
      sourceLine.textContent = entry.source || '—';
      card.appendChild(sourceLine);
      if (entry.result && entry.result !== entry.source) {
        const resultLine = document.createElement('span');
        resultLine.className = 'history-preview history-preview-result';
        resultLine.textContent = entry.result;
        card.appendChild(resultLine);
      }
    }

    card.addEventListener('click', () => restoreHistory(entry));
    els.historyList.appendChild(card);
  }
}

function restoreHistory(entry) {
  if (state.privacy || !entry.source) return;
  flushTyping();
  pushUndo(els.source.value);
  els.source.value = entry.source;
  state.previousValue = entry.source;
  state.activeOpId = entry.op ?? null;
  updateActiveOpUI();
  updatePreview();
  showToast(t('msg.restored'));
}

/* ------------------------------------------------------------ undo/redo */

function pushUndo(value) {
  state.undoStack.push(value);
  if (state.undoStack.length > UNDO_LIMIT) state.undoStack.shift();
  state.redoStack = [];
}

function commitTyping() {
  if (state.typingTimer) {
    clearTimeout(state.typingTimer);
    state.typingTimer = null;
  }
  if (state.pendingSnapshot !== null) {
    pushUndo(state.pendingSnapshot);
    state.pendingSnapshot = null;
  }
}

function flushTyping() {
  commitTyping();
}

function undo() {
  if (!state.undoStack.length) return;
  flushTyping();
  state.redoStack.push(els.source.value);
  const value = state.undoStack.pop();
  els.source.value = value;
  state.previousValue = value;
  updatePreview();
}

function redo() {
  if (!state.redoStack.length) return;
  flushTyping();
  state.undoStack.push(els.source.value);
  const value = state.redoStack.pop();
  els.source.value = value;
  state.previousValue = value;
  updatePreview();
}

/* ------------------------------------------------------------- actions */

function applyResult() {
  const source = els.source.value;
  const result = state.resultText;
  const opId = state.activeOpId;
  if (!opId || result === source) {
    showToast(t('msg.noop'));
    return;
  }
  flushTyping();
  pushUndo(source);
  recordHistory(source, result, opId);
  els.source.value = result;
  state.previousValue = result;
  state.activeOpId = null;
  updateActiveOpUI();
  updatePreview();
  showToast(t('msg.applied'));
}

function clearAll() {
  flushTyping();
  if (!els.source.value) return;
  pushUndo(els.source.value);
  els.source.value = '';
  state.previousValue = '';
  state.activeOpId = null;
  updateActiveOpUI();
  updatePreview();
  showToast(t('msg.cleared'));
}

async function copyResult() {
  const value = state.resultText;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(els.resultView);
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    selection.removeAllRanges();
  }
  showToast(ok ? t('msg.copied') : t('msg.copiedFail'));
}

function downloadResult() {
  const blob = new Blob([state.resultText], { type: 'text/plain;charset=utf-8' });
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
    pushUndo(els.source.value);
    els.source.value = text;
    state.previousValue = text;
    updatePreview();
    showToast(t('msg.loaded'));
  }).catch(() => showToast(t('msg.error')));
}

function scheduleHistorySnapshot() {
  if (state.privacy) return;
  clearTimeout(state.historyTimer);
  state.historyTimer = setTimeout(() => {
    const source = els.source.value;
    if (!source) return;
    recordHistory(source, state.resultText, state.activeOpId);
  }, TYPING_HISTORY_DEBOUNCE);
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
    highlightDiff: state.highlightDiff,
    fontSize: state.fontSize,
    lineHeight: state.lineHeight,
    activeOpId: state.activeOpId,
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
  const inSmallInput = target && target.tagName === 'INPUT' && !['checkbox', 'range', 'file', 'search'].includes(target.type);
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
  if (combo === 'Ctrl+Enter') {
    event.preventDefault();
    applyResult();
    return;
  }
  const opId = HOTKEYS.get(combo);
  if (opId) {
    event.preventDefault();
    syncParamsFromDom();
    toggleActiveOp(opId);
  }
}

function bindEvents() {
  els.applyBtn.addEventListener('click', applyResult);
  els.copyResultBtn.addEventListener('click', copyResult);
  els.clearBtn.addEventListener('click', clearAll);
  els.undoBtn.addEventListener('click', undo);
  els.redoBtn.addEventListener('click', redo);
  els.downloadBtn.addEventListener('click', downloadResult);
  els.uploadBtn.addEventListener('click', () => els.fileInput.click());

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
    if (state.privacy) {
      state.history = state.history.map((entry) => ({ op: entry.op, ts: entry.ts }));
      saveHistory();
    }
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

  els.highlightDiff.addEventListener('change', () => {
    state.highlightDiff = els.highlightDiff.checked;
    updatePreview();
    saveSettingsSoon();
    updateHashSoon();
  });

  els.opsSearch.addEventListener('input', () => {
    state.search = els.opsSearch.value;
    filterOps();
  });

  els.historyClear.addEventListener('click', () => {
    state.history = [];
    saveHistory();
    renderHistory();
  });

  els.source.addEventListener('input', () => {
    if (state.previewTimer) clearTimeout(state.previewTimer);
    state.previewTimer = setTimeout(updatePreview, PREVIEW_DEBOUNCE);
    if (state.pendingSnapshot === null) {
      state.pendingSnapshot = state.previousValue;
      state.typingTimer = setTimeout(commitTyping, 800);
    }
    state.previousValue = els.source.value;
    updateStats();
    scheduleHistorySnapshot();
  });

  document.addEventListener('selectionchange', () => {
    if (document.activeElement === els.source) updateStats();
  });

  document.addEventListener('keydown', onKeydown);

  els.opsGroups.addEventListener('input', (event) => {
    if (event.target.matches('[data-param]')) {
      syncParamsFromDom();
      updatePreview();
      saveSettingsSoon();
      updateHashSoon();
    }
  });
  els.opsGroups.addEventListener('change', (event) => {
    if (event.target.matches('[data-param]')) {
      syncParamsFromDom();
      updatePreview();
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
      updatePreview();
    }
  });
}

function applySettingsToDom() {
  els.langSelect.value = state.lang;
  els.themeSelect.value = state.theme;
  els.privacyToggle.checked = state.privacy;
  els.highlightDiff.checked = state.highlightDiff;
  els.fontSize.value = String(state.fontSize);
  els.fontSizeOut.textContent = String(state.fontSize);
  els.lineHeight.value = String(state.lineHeight);
  els.lineHeightOut.textContent = String(state.lineHeight);
  document.documentElement.style.setProperty('--fs', `${state.fontSize}px`);
  document.documentElement.style.setProperty('--lh', String(state.lineHeight));
  state.previousValue = els.source.value;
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
  updateActiveOpUI();
  updatePreview();
  renderHistory();
  updateHash();
  els.source.focus();
}

init();
