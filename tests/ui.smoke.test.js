import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML, HTMLSelectElement } from 'linkedom';

let document;
let window;
let replaceStateCalls;

function stubStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
}

test.before(async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = parseHTML(html);
  document = dom.document;
  window = dom.window;

  replaceStateCalls = [];
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.location = { hash: '' };
  window.history = { replaceState: (...args) => replaceStateCalls.push(args) };
  document.activeElement = null;

  global.window = window;
  global.document = document;
  global.localStorage = stubStorage();
  Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    configurable: true,
  });

  for (const textarea of document.querySelectorAll('textarea')) {
    textarea.setSelectionRange = (start, end) => {
      textarea.selectionStart = start;
      textarea.selectionEnd = end;
    };
  }

  // linkedom exposes a read-only `value` on <select>; real browsers have a setter.
  const selectValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(HTMLSelectElement.prototype, 'value', {
    configurable: true,
    get() {
      return selectValue.get.call(this);
    },
    set(value) {
      for (const option of this.querySelectorAll('option')) {
        if (option.value === String(value)) option.setAttribute('selected', '');
        else option.removeAttribute('selected');
      }
    },
  });

  await import('../js/ui.js');
});

function click(el) {
  el.dispatchEvent(new window.Event('click', { bubbles: true }));
}

function change(el) {
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function type(el, value) {
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}

test('ui: toolbar renders all groups and operations', () => {
  const groups = document.querySelectorAll('#toolbar .tool-group');
  assert.equal(groups.length, 7);
  assert.ok(document.querySelector('[data-op="upper"]'));
  assert.ok(document.querySelector('[data-param="slugSeparator"]'));
  assert.ok(document.querySelector('[data-op="base64Encode"]'));
  assert.ok(document.querySelector('[data-param="wrapWidth"]'));
});

test('ui: transform applies to the buffer and records history', () => {
  const editor = document.getElementById('editor');
  type(editor, 'hello world');
  click(document.querySelector('[data-op="upper"]'));
  assert.equal(editor.value, 'HELLO WORLD');
  assert.equal(document.getElementById('historyCount').textContent, '(1)');
  assert.equal(document.getElementById('statChars').textContent, '11');
});

test('ui: parametrised wrap operation', () => {
  const editor = document.getElementById('editor');
  type(editor, 'one two three');
  const width = document.querySelector('[data-param="wrapWidth"]');
  width.value = '10';
  width.dispatchEvent(new window.Event('input', { bubbles: true }));
  const button = width.parentElement.querySelector('button');
  click(button);
  assert.equal(editor.value, 'one two\nthree');
});

test('ui: undo restores the previous buffer', () => {
  const editor = document.getElementById('editor');
  click(document.getElementById('undoBtn'));
  assert.equal(editor.value, 'one two three');
  click(document.getElementById('redoBtn'));
  assert.equal(editor.value, 'one two\nthree');
});

test('ui: split mode toggles panes and swap', () => {
  click(document.getElementById('modeSplit'));
  assert.equal(document.getElementById('editPane').hidden, true);
  assert.equal(document.getElementById('splitPane').hidden, false);
  assert.equal(document.getElementById('swapBtn').hidden, false);
  const source = document.getElementById('source');
  type(source, 'abcdefghij');
  click(document.querySelector('[data-op="lower"]'));
  assert.equal(document.getElementById('result').value, 'abcdefghij');
  click(document.getElementById('swapBtn'));
  assert.equal(source.value, 'abcdefghij');
  click(document.getElementById('modeEdit'));
  assert.equal(document.getElementById('editPane').hidden, false);
});

test('ui: every operation runs without an uncaught error', () => {
  const editor = document.getElementById('editor');
  const sample = 'Привет мир. Hello World!\nsecond-line -- test... "quoted" <tag> %20 123';
  const buttons = [...document.querySelectorAll('#toolbar button.tool-btn')];
  assert.ok(buttons.length >= 50);
  for (const button of buttons) {
    type(editor, sample);
    click(button);
    assert.equal(typeof editor.value, 'string');
  }
});

test('ui: number format template', () => {
  const editor = document.getElementById('editor');
  type(editor, 'a\nb');
  const input = document.querySelector('[data-param="numberFormat"]');
  input.value = '[{n}] ';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  click(input.parentElement.querySelector('button'));
  assert.equal(editor.value, '[1] a\n[2] b');
});

test('ui: slug separator and ascii options', () => {
  const editor = document.getElementById('editor');
  type(editor, 'Привет мир');
  const separator = document.querySelector('[data-param="slugSeparator"]');
  separator.value = '_';
  separator.dispatchEvent(new window.Event('change', { bubbles: true }));
  const ascii = document.querySelector('[data-param="slugAscii"]');
  ascii.value = 'yes';
  ascii.dispatchEvent(new window.Event('change', { bubbles: true }));
  click(ascii.parentElement.querySelector('button'));
  assert.equal(editor.value, 'privet_mir');
});

test('ui: layout operation reads the from/to selects', () => {
  const editor = document.getElementById('editor');
  type(editor, 'ghbdtn');
  const from = document.querySelector('[data-param="layoutFrom"]');
  const to = document.querySelector('[data-param="layoutTo"]');
  from.value = 'en';
  to.value = 'ru';
  from.dispatchEvent(new window.Event('change', { bubbles: true }));
  to.dispatchEvent(new window.Event('change', { bubbles: true }));
  click(to.parentElement.querySelector('button'));
  assert.equal(editor.value, 'привет');
});

test('ui: language switch re-renders labels', () => {
  const lang = document.getElementById('langSelect');
  lang.value = 'ru';
  change(lang);
  assert.equal(document.documentElement.lang, 'ru');
  assert.equal(document.querySelector('#toolbar .tool-group .tool-group-label').textContent, 'Регистр');
  lang.value = 'uk';
  change(lang);
  assert.equal(document.documentElement.lang, 'uk');
  lang.value = 'en';
  change(lang);
});

test('ui: theme switch updates data-theme', () => {
  const theme = document.getElementById('themeSelect');
  theme.value = 'dark';
  change(theme);
  assert.equal(document.documentElement.dataset.theme, 'dark');
  theme.value = 'auto';
  change(theme);
});

test('ui: hash config carries settings but never text', () => {
  const editor = document.getElementById('editor');
  type(editor, 'Секретный текст');
  click(document.querySelector('[data-op="upper"]'));
  const last = replaceStateCalls[replaceStateCalls.length - 1];
  assert.ok(last, 'replaceState should have been called');
  const url = last[2];
  assert.match(url, /#cfg=/);
  assert.doesNotMatch(url, /Секретный/);
  assert.doesNotMatch(decodeURIComponent(url), /Секретний/);
});

test('ui: privacy mode keeps history text-free', () => {
  const editor = document.getElementById('editor');
  type(editor, 'preview me');
  click(document.querySelector('[data-op="lower"]'));
  const items = document.querySelectorAll('#historyList li');
  assert.ok(items.length >= 1);
  for (const item of items) {
    assert.equal(item.querySelector('.history-preview'), null);
  }
  assert.equal(document.getElementById('historyPrivacyNote').hidden, false);
});
