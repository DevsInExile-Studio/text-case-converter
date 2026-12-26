import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toUpper,
  toLower,
  toSentenceCase,
  toTitleCase,
  toCapitalizeWords,
  toAlternatingCase,
  toInvertCase,
  toCamelCase,
  toPascalCase,
  toSnakeCase,
  toScreamingSnakeCase,
  toKebabCase,
  toTrainCase,
  toDotCase,
  toPathCase,
  slugify,
  transliterateCyrillic,
  normalizeUnicode,
  stripDiacritics,
  cleanInvisible,
  trimAll,
  collapseSpaces,
  normalizeEOL,
  removeEmptyLines,
  collapseEmptyLines,
  joinLines,
  wrapText,
  sortLines,
  dedupeLines,
  prefixLines,
  suffixLines,
  numberLines,
  wrapLines,
  quoteLines,
  toList,
  convertQuotes,
  convertDashes,
  convertEllipsis,
  escapeHTML,
  unescapeHTML,
  escapeJSON,
  unescapeJSON,
  encodeURL,
  decodeURL,
  base64Encode,
  base64Decode,
  switchLayout,
  computeStats,
  diffText,
} from '../js/core.js';

test('case: upper/lower handle Cyrillic and Latin', () => {
  assert.equal(toUpper('Привет мир'), 'ПРИВЕТ МИР');
  assert.equal(toLower('ПРИВЕТ МИР'), 'привет мир');
  assert.equal(toUpper('mixed Текст 123'), 'MIXED ТЕКСТ 123');
});

test('sentence case: boundaries, abbreviations, initials', () => {
  assert.equal(toSentenceCase('привет мир. это тест! как дела? всё ок.'), 'Привет мир. Это тест! Как дела? Всё ок.');
  assert.equal(toSentenceCase('mr. smith went home. he slept.'), 'Mr. Smith went home. He slept.');
  assert.equal(toSentenceCase('J. R. R. Tolkien wrote. it was good.'), 'J. R. R. Tolkien wrote. It was good.');
  assert.equal(toSentenceCase('first line\nsecond line'), 'First line\nSecond line');
  assert.equal(
    toSentenceCase('ЗДАНИЕ БОЛЬШОЕ. ОКНА КРАСИВЫЕ.', { lowercaseRest: true }),
    'Здание большое. Окна красивые.',
  );
});

test('title case: stop words, acronyms, hyphenation, Cyrillic', () => {
  assert.equal(toTitleCase('the lord of the rings', { language: 'en' }), 'The Lord of the Rings');
  assert.equal(toTitleCase('through the looking-glass', { language: 'en' }), 'Through the Looking-Glass');
  assert.equal(toTitleCase(' apache and nginx API guide ', { language: 'en' }), ' Apache and Nginx API Guide ');
  assert.equal(toTitleCase('история одного города', { language: 'ru' }), 'История Одного Города');
  assert.equal(toTitleCase('у пошуках сенсу', { language: 'uk' }), 'У Пошуках Сенсу');
});

test('capitalize each word and alternating/invert', () => {
  assert.equal(toCapitalizeWords("don't stop me now"), "Don't Stop Me Now");
  assert.equal(toAlternatingCase('Hello World'), 'HeLlO WoRlD');
  assert.equal(toAlternatingCase('hello world', { startWith: 'lower' }), 'hElLo wOrLd');
  assert.equal(toInvertCase('Hello World 123'), 'hELLO wORLD 123');
});

test('programming formats', () => {
  assert.equal(toCamelCase('Hello World Example'), 'helloWorldExample');
  assert.equal(toCamelCase('XMLParser'), 'xmlParser');
  assert.equal(toPascalCase('hello world'), 'HelloWorld');
  assert.equal(toSnakeCase('Hello World Example'), 'hello_world_example');
  assert.equal(toScreamingSnakeCase('Hello World'), 'HELLO_WORLD');
  assert.equal(toKebabCase('Hello World Example'), 'hello-world-example');
  assert.equal(toTrainCase('hello world'), 'Hello-World');
  assert.equal(toDotCase('hello world'), 'hello.world');
  assert.equal(toPathCase('hello world'), 'hello/world');
  assert.equal(toCamelCase('привет мир'), 'приветМир');
  assert.equal(toSnakeCase('Привет Мир'), 'привет_мир');
});

test('slugify: Cyrillic transliteration, separators, diacritics', () => {
  assert.equal(slugify('Привет мир'), 'privet-mir');
  assert.equal(slugify('Їжачок ґрюк'), 'yizhachok-gryuk');
  assert.equal(slugify('Hello, World! 123'), 'hello-world-123');
  assert.equal(slugify('Ünïcödé Tëxt'), 'unicode-text');
  assert.equal(slugify('Привет мир', { separator: '_' }), 'privet_mir');
  assert.equal(slugify('Ünïcödé', { ascii: false }), 'ünïcödé');
  assert.equal(transliterateCyrillic('Жёлтый Щётка'), 'zhyoltyy shchyotka');
});

test('unicode normalization and diacritics', () => {
  assert.equal(normalizeUnicode('é', 'NFC'), 'é');
  assert.equal(normalizeUnicode('é', 'NFD'), 'é');
  assert.equal(normalizeUnicode('ﬁ', 'NFKC'), 'fi');
  assert.equal(stripDiacritics('Crème Brûlée'), 'Creme Brulee');
  assert.equal(stripDiacritics('ЙЁЇ їжак'), 'ЙЁЇ їжак');
  assert.equal(cleanInvisible('a\u00A0b\u200Bc\u00ADd\uFEFFe'), 'a bcde');
  assert.equal(cleanInvisible('a\u00A0b', { nbspToSpace: false }), 'ab');
});

test('whitespace cleanup', () => {
  assert.equal(trimAll('  hello  \n  world  '), 'hello\nworld');
  assert.equal(collapseSpaces('a   b\t\tc'), 'a b c');
  assert.equal(normalizeEOL('a\r\nb\rc\nd', '\r\n'), 'a\r\nb\r\nc\r\nd');
  assert.equal(normalizeEOL('a\r\nb\rc\nd'), 'a\nb\nc\nd');
  assert.equal(removeEmptyLines('a\n\n  \nb'), 'a\nb');
  assert.equal(collapseEmptyLines('a\n\n\n\n\nb'), 'a\n\nb');
  assert.equal(joinLines('раз-\nдвух\n\nтри\nчетыре'), 'раз двух\n\nтри четыре');
  assert.equal(wrapText('one two three four five', 11), 'one two\nthree four\nfive');
  assert.equal(wrapText('averyverylongword', 5), 'avery\nveryl\nongwo\nrd');
});

test('line ordering and dedupe', () => {
  assert.equal(sortLines('b\na\nc', { order: 'az' }), 'a\nb\nc');
  assert.equal(sortLines('a\nc\nb', { order: 'za' }), 'c\nb\na');
  assert.equal(sortLines('item10\nitem2\nitem1', { order: 'natural' }), 'item1\nitem2\nitem10');
  assert.equal(sortLines('aaa\nb\ncc', { order: 'length-asc' }), 'b\ncc\naaa');
  assert.equal(sortLines('aaa\nb\ncc', { order: 'length-desc' }), 'aaa\ncc\nb');
  assert.equal(sortLines('a\nb\nc', { order: 'reverse' }), 'c\nb\na');
  assert.equal(dedupeLines('a\nb\nA\na'), 'a\nb');
  assert.equal(dedupeLines('a\nb\nA\na', { caseSensitive: true }), 'a\nb\nA');
  assert.equal(dedupeLines('a\na\nb', { countDuplicates: true }), 'a (×2)\nb');
});

test('line decoration', () => {
  assert.equal(prefixLines('a\nb', '> '), '> a\n> b');
  assert.equal(suffixLines('a\nb', ';'), 'a;\nb;');
  assert.equal(numberLines('a\nb', { start: 5 }), '5. a\n6. b');
  assert.equal(numberLines('a\nb', { start: 1, pad: 3 }), '001. a\n002. b');
  assert.equal(numberLines('a\nb', { format: '[{n}] ' }), '[1] a\n[2] b');
  assert.equal(wrapLines('a\nb', { left: '[', right: ']' }), '[a]\n[b]');
  assert.equal(quoteLines('a\nb', { style: 'markdown' }), '> a\n> b');
  assert.equal(toList('a\nb', { type: 'ol' }), '1. a\n2. b');
  assert.equal(toList('a\nb', { type: 'ul' }), '- a\n- b');
});

test('typography: quotes, dashes, ellipsis', () => {
  assert.equal(convertQuotes('"Привет" — сказал он', { style: 'ru' }), '«Привет» — сказал он');
  assert.equal(convertQuotes('"Hallo", sagte sie', { style: 'de' }), '„Hallo“, sagte sie');
  assert.equal(convertQuotes('"Hello," she said.', { style: 'en' }), '“Hello,” she said.');
  assert.equal(convertQuotes('«Привет»', { direction: 'toStraight' }), '"Привет"');
  assert.equal(convertDashes('во-первых -- да', { dash: 'em' }), 'во-первых — да');
  assert.equal(convertDashes('страницы 10 - 20', { dash: 'en' }), 'страницы 10 – 20');
  assert.equal(convertEllipsis('Ждём...'), 'Ждём…');
});

test('encoding round-trips', () => {
  assert.equal(escapeHTML('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(unescapeHTML('&lt;a&gt;&#65;&#x42;&copy;'), '<a>AB©');
  assert.equal(escapeJSON('line "q" \\ /'), 'line \\"q\\" \\\\ /');
  assert.equal(unescapeJSON('line \\"q\\" \\\\ /'), 'line "q" \\ /');
  assert.equal(encodeURL('привет мир?'), '%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82%20%D0%BC%D0%B8%D1%80%3F');
  assert.equal(decodeURL('%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82'), 'привет');
  assert.equal(base64Decode(base64Encode('Привет 🌍')), 'Привет 🌍');
});

test('keyboard layout switch preserves case', () => {
  assert.equal(switchLayout('ghbdtn', { from: 'en', to: 'ru' }), 'привет');
  assert.equal(switchLayout('Привет', { from: 'ru', to: 'en' }), 'Ghbdtn');
  assert.equal(switchLayout('GHBDTN', { from: 'en', to: 'ru' }), 'ПРИВЕТ');
  assert.equal(switchLayout('привіт', { from: 'ua', to: 'en' }), 'ghbdsn');
  assert.equal(switchLayout('ghbdsn', { from: 'en', to: 'ua' }), 'привіт');
  assert.equal(switchLayout('也就是说', { from: 'en', to: 'ru' }), '也就是说');
});

test('diff: case changes, replacements, deletions, large input', () => {
  const upper = diffText('hello', 'HELLO');
  assert.equal(upper.added, 5);
  assert.equal(upper.removed, 5);
  assert.equal(upper.segments.filter((s) => s.type === 'add').map((s) => s.text).join(''), 'HELLO');

  const quotes = diffText('"a"', '«a»');
  assert.ok(quotes.added > 0 && quotes.removed > 0);

  const same = diffText('abc', 'abc');
  assert.deepEqual(same.segments, [{ type: 'same', text: 'abc' }]);

  const deletion = diffText('a\n\nb', 'a\nb');
  assert.equal(deletion.removed, 1);

  const cyrillic = diffText('Привет', 'ПРИВЕТ');
  assert.equal(cyrillic.added, 5);

  const big = diffText('x'.repeat(5000), 'y'.repeat(5000));
  assert.ok(big.added >= 5000);
});

test('stats: chars, words, lines, bytes, selection', () => {
  const stats = computeStats('Привет мир\nsecond line');
  assert.equal(stats.chars, 22);
  assert.equal(stats.words, 4);
  assert.equal(stats.lines, 2);
  assert.equal(stats.bytes, new TextEncoder().encode('Привет мир\nsecond line').length);
  assert.ok(stats.readingSeconds > 0);
  const sel = computeStats('abcdef', { start: 1, end: 4 });
  assert.equal(sel.selection.chars, 3);
  assert.equal(sel.selection.words, 1);
});
