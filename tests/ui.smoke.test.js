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

const waitFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function input(el, value = el.value) {
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function typeSource(value) {
  const source = document.getElementById('source');
  source.value = value;
  source.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function opButton(id) {
  return document.querySelector(`[data-op="${id}"]`);
}

function paramInput(key) {
  return document.querySelector(`[data-param="${key}"]`);
}

test('ui: sidebar renders groups, operations and parameters', () => {
  assert.equal(document.querySelectorAll('#opsGroups .op-group').length, 7);
  assert.ok(opButton('upper'));
  assert.ok(opButton('base64Encode'));
  assert.ok(paramInput('wrapWidth'));
  assert.ok(paramInput('slugSeparator'));
  assert.equal(document.getElementById('opsSearch').placeholder.length > 0, true);
});

test('ui: live preview follows the source and highlights changes', async () => {
  typeSource('hello world');
  await waitFor(220);
  const resultView = document.getElementById('resultView');
  assert.equal(resultView.classList.contains('is-empty'), true);

  click(opButton('upper'));
  assert.equal(resultView.textContent, 'HELLO WORLD');
  assert.ok(resultView.querySelector('.diff-add'), 'changed characters should be highlighted');
  assert.equal(document.getElementById('activeOpLabel').textContent, 'UPPERCASE');
  assert.equal(document.getElementById('applyBtn').disabled, false);
  assert.equal(document.getElementById('diffStats').hidden, false);

  typeSource('hello world!');
  await waitFor(220);
  assert.equal(resultView.textContent, 'HELLO WORLD!');

  // Leave the buffer the next tests expect.
  typeSource('hello world');
  await waitFor(220);
});

test('ui: apply commits the result to the source and records history', async () => {
  click(document.getElementById('applyBtn'));
  assert.equal(document.getElementById('source').value, 'HELLO WORLD');
  assert.equal(document.getElementById('historyCount').textContent, '(1)');
  const card = document.querySelector('#historyList .history-card');
  assert.ok(card);
  assert.match(card.textContent, /UPPERCASE/);
  assert.match(card.textContent, /hello world/);
});

test('ui: history restores a previous text', async () => {
  typeSource('совершенно другой текст');
  await waitFor(220);
  const card = document.querySelector('#historyList .history-card');
  click(card);
  assert.equal(document.getElementById('source').value, 'hello world');
});

test('ui: disabling the diff removes highlights', () => {
  const toggle = document.getElementById('highlightDiff');
  toggle.checked = false;
  change(toggle);
  click(opButton('lower'));
  assert.ok(document.getElementById('resultView').querySelector('.diff-add') === null, 'no highlights expected');
  assert.equal(document.getElementById('resultView').textContent, 'hello world');
  toggle.checked = true;
  change(toggle);
});

test('ui: search filters operations and hides empty groups', () => {
  const search = document.getElementById('opsSearch');
  input(search, 'camel');
  assert.equal(document.querySelector('#opsGroups .op-group:not([hidden]) .op-btn').dataset.op, 'camel');
  assert.ok(document.querySelector('#opsGroups .op-group[hidden]'));
  input(search, '');
  assert.equal(document.getElementById('opsEmpty').hidden, true);
});

test('ui: parametrised operations use their inputs', async () => {
  typeSource('one two three');
  await waitFor(220);
  const width = paramInput('wrapWidth');
  input(width, '10');
  click(width.closest('.op-item').querySelector('.op-btn'));
  assert.equal(document.getElementById('resultView').textContent, 'one two\nthree');

  typeSource('a\nb');
  await waitFor(220);
  const format = paramInput('numberFormat');
  input(format, '[{n}] ');
  click(format.closest('.op-item').querySelector('.op-btn'));
  assert.equal(document.getElementById('resultView').textContent, '[1] a\n[2] b');
});

test('ui: layout operation reads the from/to selects', async () => {
  typeSource('ghbdtn');
  await waitFor(220);
  const from = paramInput('layoutFrom');
  const to = paramInput('layoutTo');
  from.value = 'en';
  to.value = 'ru';
  change(from);
  change(to);
  click(to.closest('.op-item').querySelector('.op-btn'));
  assert.equal(document.getElementById('resultView').textContent, 'привет');
});

test('ui: language switch re-renders labels', () => {
  const lang = document.getElementById('langSelect');
  lang.value = 'ru';
  change(lang);
  assert.equal(document.documentElement.lang, 'ru');
  assert.equal(document.querySelector('#opsGroups .op-group-title').textContent, 'Регистр');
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

test('ui: privacy mode keeps history text-free', () => {
  const privacy = document.getElementById('privacyToggle');
  privacy.checked = true;
  change(privacy);
  typeSource('секретный текст');
  click(opButton('upper'));
  click(document.getElementById('applyBtn'));
  const cards = document.querySelectorAll('#historyList .history-card');
  assert.ok(cards.length >= 1);
  // Boolean assertions: node's assert inspects actual DOM nodes on failure,
  // which never terminates for linkedom elements.
  for (const card of cards) {
    assert.ok(card.querySelector('.history-preview:not(.is-muted)') === null, 'privacy card must not show text previews');
    assert.ok(!card.textContent.includes('секретный'), 'privacy card must not contain user text');
  }
  assert.equal(document.getElementById('historyPrivacyNote').hidden, false);
  privacy.checked = false;
  change(privacy);
});

test('ui: hash config carries settings but never text', async () => {
  typeSource('Секретный текст');
  click(opButton('upper'));
  await waitFor(320);
  const last = replaceStateCalls[replaceStateCalls.length - 1];
  assert.ok(last, 'replaceState should have been called');
  const url = last[2];
  assert.match(url, /#cfg=/);
  assert.doesNotMatch(url, /Секретный/);
  assert.doesNotMatch(decodeURIComponent(url), /Секретный/);
});
