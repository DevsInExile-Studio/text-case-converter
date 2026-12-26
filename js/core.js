// Pure text-transformation core. No DOM access — safe to import in Node for tests.

export const VERSION = '1.0.0';

export const EOL_LF = '\n';
export const EOL_CRLF = '\r\n';

// Private-use sentinels shield abbreviations and initials from lowercasing.
const SENTINEL_OPEN = '';
const SENTINEL_CLOSE = '';

// Combining-mark ranges; Cyrillic й/ё/ї are kept by stripDiacritics.
const COMBINING_RANGES = [
  [0x0300, 0x036f],
  [0x1ab0, 0x1aff],
  [0x1dc0, 0x1dff],
  [0x20d0, 0x20ff],
  [0xfe20, 0xfe2f],
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isCodePointInRanges(cp, ranges) {
  for (const [lo, hi] of ranges) {
    if (cp >= lo && cp <= hi) return true;
  }
  return false;
}

function isCyrillic(cp) {
  return cp >= 0x0400 && cp <= 0x04ff;
}

function restoreSentinels(text, store) {
  if (store.length === 0) return text;
  return text.replace(/(\d+)/g, (match, index) => store[Number(index)]);
}

function capitalizeFirst(value) {
  if (!value) return value;
  const chars = [...value];
  return chars[0].toUpperCase() + chars.slice(1).join('');
}

function lowerFirst(value) {
  if (!value) return value;
  const chars = [...value];
  return chars[0].toLowerCase() + chars.slice(1).join('');
}

/* ------------------------------------------------------------------ case */

export function toUpper(text) {
  return text.toUpperCase();
}

export function toLower(text) {
  return text.toLowerCase();
}

export const DEFAULT_ABBREVIATIONS = [
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc',
  'e.g', 'i.e', 'a.m', 'p.m', 'ph.d', 'm.d', 'b.a', 'm.a', 'u.s', 'u.k', 'u.n', 'e.u',
  'fig', 'no', 'inc', 'ltd', 'co', 'dept', 'approx', 'jan', 'feb', 'mar', 'apr',
  'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'mon', 'tue', 'tues',
  'wed', 'thu', 'thur', 'thurs', 'fri', 'sat', 'sun',
];

export function toSentenceCase(text, options = {}) {
  const {
    abbreviations = DEFAULT_ABBREVIATIONS,
    protectInitials = true,
    keepAcronyms = false,
    lowercaseRest = true,
  } = options;
  if (!text) return text;

  const store = [];
  const stash = (value) => {
    store.push(value);
    return `${SENTINEL_OPEN}${store.length - 1}${SENTINEL_CLOSE}`;
  };

  let result = text;
  if (keepAcronyms) result = result.replace(/\b\p{Lu}{2,}\b/gu, stash);

  const sorted = [...abbreviations].sort((a, b) => b.length - a.length);
  if (sorted.length) {
    const pattern = new RegExp(`\\b(?:${sorted.map(escapeRegExp).join('|')})(?=\\.)`, 'gi');
    result = result.replace(pattern, stash);
  }

  if (protectInitials) result = result.replace(/(?<![\p{L}])\p{Lu}(?=\.)/gu, stash);

  if (lowercaseRest) result = result.toLowerCase();
  result = restoreSentinels(result, store);

  result = result.replace(
    /(^|[.!?]+)(["'”’)\]]*)(\s*)(\p{L})/gu,
    (match, lead, close, space, letter) => lead + close + space + letter.toUpperCase(),
  );
  result = result.replace(
    /(\n)(\s*)(\p{L})/gu,
    (match, lead, space, letter) => lead + space + letter.toUpperCase(),
  );
  return result;
}

export const DEFAULT_STOP_WORDS = {
  en: new Set([
    'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'if', 'in', 'into',
    'nor', 'of', 'on', 'onto', 'or', 'over', 'per', 'so', 'than', 'that', 'the',
    'these', 'this', 'those', 'to', 'up', 'via', 'vs', 'with', 'yet',
  ]),
  ru: new Set([
    'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то',
    'все', 'она', 'так', 'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за', 'бы',
    'по', 'только', 'ее', 'мне', 'было', 'вот', 'от', 'меня', 'еще', 'нет', 'о',
    'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'вдруг', 'ли', 'если', 'уже',
    'или', 'ни', 'быть', 'был', 'него', 'до', 'вас', 'нибудь', 'опять', 'уж',
    'вам', 'ведь', 'там', 'потом', 'себя', 'ничего', 'ей', 'может', 'они', 'тут',
    'где', 'есть', 'надо', 'ней', 'для', 'мы', 'тебя', 'их', 'чем', 'чтоб', 'без',
    'будто', 'чего', 'раз', 'тоже', 'себе', 'под', 'будет', 'кто', 'этот', 'того',
    'этого', 'какой', 'совсем', 'ним', 'здесь', 'этом', 'один', 'почти', 'мой',
    'тем', 'чтобы', 'нее', 'сейчас', 'были', 'куда', 'зачем', 'всех', 'никогда',
    'можно', 'при', 'наконец', 'два', 'об', 'другой', 'хоть', 'после', 'над',
    'больше', 'тот', 'через', 'эти', 'нас', 'про', 'всего', 'них', 'какая',
    'много', 'разве', 'три', 'эту', 'моя', 'впрочем', 'хорошо', 'свою', 'этой',
    'перед', 'иногда', 'лучше', 'чуть', 'том', 'нельзя', 'такой', 'им', 'более',
    'всегда', 'конечно', 'всю', 'между',
  ]),
  uk: new Set([
    'і', 'в', 'у', 'не', 'що', 'на', 'з', 'як', 'а', 'то', 'все', 'він', 'так',
    'його', 'але', 'ти', 'до', 'же', 'ви', 'за', 'би', 'по', 'тільки', 'мені',
    'було', 'від', 'ще', 'ні', 'про', 'нам', 'коли', 'навіть', 'або', 'бути',
    'був', 'вас', 'там', 'після', 'себе', 'нічого', 'їй', 'може', 'вони', 'тут',
    'де', 'є', 'для', 'нас', 'їх', 'чим', 'щоб', 'без', 'раз,', 'теж', 'під',
    'буде', 'хто', 'цей', 'того', 'цього', 'який', 'зовсім', 'один', 'майже',
    'зараз', 'були', 'куди', 'навіщо', 'всіх', 'ніколи', 'можна', 'при',
    'нарешті', 'два', 'інший', 'хоч', 'над', 'більше', 'той', 'через', 'ці',
    'всього', 'них', 'яка', 'багато', 'три', 'цю', 'свою', 'цій', 'перед',
    'іноді', 'краще', 'такий', 'їм', 'більш', 'завжди', 'всю', 'між',
  ]),
};

export const DEFAULT_ACRONYMS = [
  'API', 'CSS', 'HTML', 'HTTP', 'HTTPS', 'JSON', 'XML', 'URL', 'URI', 'UTF-8',
  'SQL', 'CLI', 'GUI', 'CPU', 'GPU', 'RAM', 'ROM', 'SDK', 'UUID', 'PDF', 'CSV',
  'DNS', 'SSH', 'TLS', 'SSL', 'IoT', 'AI', 'ML', 'UI', 'UX', 'NASA', 'FBI',
  'USA', 'UK', 'EU', 'UN', 'ID', 'OK', 'PHP', 'JS', 'TS', 'VPN', 'WiFi',
];

const WORD_PATTERN = /[\p{L}\p{N}]+(?:[’'\-–—][\p{L}\p{N}]+)*/gu;

function titleSegment(segment, lowercase) {
  const chars = [...segment];
  if (!chars.length) return segment;
  const head = lowercase ? chars[0].toLowerCase() : chars[0].toUpperCase();
  return head + chars.slice(1).join('').toLowerCase();
}

export function toTitleCase(text, options = {}) {
  const {
    language = 'en',
    stopWords = DEFAULT_STOP_WORDS[language] ?? DEFAULT_STOP_WORDS.en,
    acronyms = DEFAULT_ACRONYMS,
  } = options;
  if (!text) return text;

  const tokens = [];
  const words = [];
  let cursor = 0;
  for (const match of text.matchAll(WORD_PATTERN)) {
    if (match.index > cursor) tokens.push({ type: 'gap', value: text.slice(cursor, match.index) });
    tokens.push({ type: 'word', value: match[0] });
    words.push(match[0]);
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) tokens.push({ type: 'gap', value: text.slice(cursor) });

  const acronymByLower = new Map(acronyms.map((item) => [item.toLowerCase(), item]));
  const total = words.length;
  let wordIndex = 0;

  for (const token of tokens) {
    if (token.type !== 'word') continue;
    const raw = token.value;
    const lower = raw.toLowerCase();
    const isFirst = wordIndex === 0;
    const isLast = wordIndex === total - 1;
    wordIndex += 1;

    const acronym = acronymByLower.get(lower);
    if (acronym) {
      token.value = acronym;
      continue;
    }
    if (!isFirst && !isLast && stopWords.has(lower)) {
      token.value = lower;
      continue;
    }
    const pieces = raw.split(/([\-–—])/u);
    token.value = pieces
      .map((piece, index) => {
        if (index % 2 === 1) return piece;
        return titleSegment(piece, !isFirst && stopWords.has(piece.toLowerCase()));
      })
      .join('');
  }

  return tokens.map((token) => token.value).join('');
}

export function toCapitalizeWords(text) {
  if (!text) return text;
  return text.replace(/[\p{L}]+(?:[’'][\p{L}]+)*/gu, (word) => capitalizeFirst(word));
}

export function toAlternatingCase(text, options = {}) {
  const { startWith = 'upper', perWord = true } = options;
  let upper = startWith === 'upper';
  let out = '';
  for (const char of text) {
    if (/\p{L}/u.test(char)) {
      out += upper ? char.toUpperCase() : char.toLowerCase();
      upper = !upper;
    } else {
      out += char;
      if (perWord && /\s/u.test(char)) upper = startWith === 'upper';
    }
  }
  return out;
}

export function toInvertCase(text) {
  let out = '';
  for (const char of text) {
    if (char.toUpperCase() === char) out += char.toLowerCase();
    else out += char.toUpperCase();
  }
  return out;
}

/* -------------------------------------------------------------- formats */

function splitWords(text) {
  const prepared = text
    .replace(/([a-z\xdf-\xff])([A-Z\xc0-\xde])/g, '$1 $2')
    .replace(/([A-Z\xc0-\xde]{2,})([A-Z\xc0-\xde][a-z\xdf-\xff])/g, '$1 $2');
  return prepared.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function toCamelCase(text) {
  const words = splitWords(text).map((word) => word.toLowerCase());
  if (!words.length) return '';
  return words[0] + words.slice(1).map(capitalizeFirst).join('');
}

export function toPascalCase(text) {
  return capitalizeFirst(toCamelCase(text));
}

export function toSnakeCase(text) {
  return splitWords(text).map((word) => word.toLowerCase()).join('_');
}

export function toScreamingSnakeCase(text) {
  return toSnakeCase(text).toUpperCase();
}

export function toKebabCase(text) {
  return splitWords(text).map((word) => word.toLowerCase()).join('-');
}

export function toTrainCase(text) {
  return splitWords(text).map((word) => capitalizeFirst(word.toLowerCase())).join('-');
}

export function toDotCase(text) {
  return splitWords(text).map((word) => word.toLowerCase()).join('.');
}

export function toPathCase(text) {
  return splitWords(text).map((word) => word.toLowerCase()).join('/');
}

// GOST/ISO-like passport transliteration, shared by RU and UA.
export const TRANSLIT_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  є: 'ie', і: 'i', ї: 'yi', ґ: 'g',
};

export function transliterateCyrillic(text, map = TRANSLIT_MAP) {
  let out = '';
  for (const char of text) {
    if (Object.prototype.hasOwnProperty.call(map, char)) {
      out += map[char];
    } else {
      const lower = char.toLowerCase();
      out += Object.prototype.hasOwnProperty.call(map, lower) ? map[lower] : char;
    }
  }
  return out;
}

export function slugify(text, options = {}) {
  const {
    separator = '-',
    ascii = true,
    lowercase = true,
    translitMap = TRANSLIT_MAP,
  } = options;
  if (!text) return '';
  let result = text.normalize('NFC');
  result = transliterateCyrillic(result, translitMap);
  if (ascii) result = stripDiacritics(result);
  if (lowercase) result = result.toLowerCase();
  result = result
    .replace(/[^\p{L}\p{N}]+/gu, separator)
    .split(separator)
    .filter(Boolean)
    .join(separator);
  return result;
}

/* --------------------------------------------------------------- unicode */

const NORMALIZATION_FORMS = ['NFC', 'NFD', 'NFKC', 'NFKD'];

export function normalizeUnicode(text, form = 'NFC') {
  const target = NORMALIZATION_FORMS.includes(form) ? form : 'NFC';
  return text.normalize(target);
}

export function stripDiacritics(text, options = {}) {
  const { keepCyrillic = true } = options;
  const decomposed = text.normalize('NFD');
  let out = '';
  let previousBase = '';
  for (const char of decomposed) {
    const cp = char.codePointAt(0);
    if (isCodePointInRanges(cp, COMBINING_RANGES)) {
      if (!(keepCyrillic && isCyrillic(previousBase.codePointAt(0)))) continue;
    }
    out += char;
    if (!isCodePointInRanges(cp, COMBINING_RANGES)) previousBase = char;
  }
  return out.normalize('NFC');
}

const INVISIBLE_REPLACEMENTS = new Map([
  [' ', ' '],
  [' ', ' '],
  [' ', ' '],
  ['​', ''],
  ['‌', ''],
  ['‍', ''],
  ['⁠', ''],
  ['﻿', ''],
  ['­', ''],
  ['‎', ''],
  ['‏', ''],
  ['᠎', ''],
]);

export function cleanInvisible(text, options = {}) {
  const { nbspToSpace = true, keep = [] } = options;
  const keepSet = new Set(keep);
  let out = '';
  for (const char of text) {
    if (!INVISIBLE_REPLACEMENTS.has(char) || keepSet.has(char)) {
      out += char;
      continue;
    }
    out += nbspToSpace ? INVISIBLE_REPLACEMENTS.get(char) : '';
  }
  return out;
}

/* ------------------------------------------------------------ whitespace */

export function trimLines(text) {
  return text
    .replace(/^[^\S\r\n]+/gm, '')
    .replace(/[^\S\r\n]+$/gm, '');
}

export function trimText(text) {
  return text.trim();
}

export function trimAll(text) {
  return trimText(trimLines(text));
}

export function collapseSpaces(text) {
  return text.replace(/[^\S\r\n]+/g, ' ');
}

export function normalizeEOL(text, eol = EOL_LF) {
  return text.replace(/\r\n|\r|\n/g, eol === EOL_CRLF ? EOL_CRLF : EOL_LF);
}

export function removeEmptyLines(text) {
  return text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .join(EOL_LF);
}

export function collapseEmptyLines(text, maxBlank = 1) {
  const lines = normalizeEOL(text, EOL_LF).split(EOL_LF);
  const out = [];
  let blanks = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      blanks += 1;
      if (blanks > maxBlank) continue;
    } else {
      blanks = 0;
    }
    out.push(line);
  }
  return out.join(EOL_LF);
}

export function joinLines(text, options = {}) {
  const { separator = ' ', dehyphenate = true } = options;
  if (!text) return '';
  const normalized = normalizeEOL(text, EOL_LF);
  return normalized
    .split(/\n[ \t]*\n/)
    .map((paragraph) =>
      paragraph
        .split(EOL_LF)
        .map((line) => {
          let value = line.trim();
          if (dehyphenate) value = value.replace(/[-‐]$/u, '');
          return value;
        })
        .filter((value) => value !== '')
        .join(separator),
    )
    .filter((paragraph) => paragraph !== '')
    .join('\n\n');
}

function hardBreakLine(line, width) {
  const chars = [...line];
  if (chars.length <= width) return [line];
  const parts = [];
  for (let i = 0; i < chars.length; i += width) parts.push(chars.slice(i, i + width).join(''));
  return parts;
}

export function wrapText(text, width = 80, options = {}) {
  const { breakLongWords = true } = options;
  const limit = Math.floor(width);
  if (!Number.isFinite(limit) || limit < 1) return text;
  if (!text) return '';
  const normalized = normalizeEOL(text, EOL_LF);
  return normalized
    .split(/\n[ \t]*\n/)
    .map((paragraph) => {
      const words = paragraph.split(EOL_LF).join(' ').split(' ').filter(Boolean);
      if (!words.length) return '';
      const lines = [];
      let line = '';
      for (const word of words) {
        if (!line) {
          line = word;
        } else if ([...line].length + 1 + [...word].length <= limit) {
          line += ' ' + word;
        } else {
          lines.push(line);
          line = word;
        }
      }
      if (line) lines.push(line);
      return (breakLongWords ? lines.flatMap((entry) => hardBreakLine(entry, limit)) : lines).join('\n');
    })
    .join('\n\n');
}

function lineLength(line) {
  return [...line].length;
}

export function sortLines(text, options = {}) {
  const { order = 'az', locale } = options;
  const lines = text.split(/\r\n|\r|\n/);
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  let sorted;
  switch (order) {
    case 'za':
      sorted = [...lines].sort((a, b) => collator.compare(b, a));
      break;
    case 'length-asc':
      sorted = [...lines].sort((a, b) => lineLength(a) - lineLength(b) || collator.compare(a, b));
      break;
    case 'length-desc':
      sorted = [...lines].sort((a, b) => lineLength(b) - lineLength(a) || collator.compare(a, b));
      break;
    case 'natural':
      sorted = [...lines].sort((a, b) => collator.compare(a, b));
      break;
    case 'random':
      sorted = shuffleWithSeed(lines, options.seed ?? Math.random() * 2 ** 32);
      break;
    case 'reverse':
      sorted = [...lines].reverse();
      break;
    case 'az':
    default:
      sorted = [...lines].sort((a, b) => collator.compare(a, b));
      break;
  }
  return sorted.join(EOL_LF);
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed(items, seed) {
  const random = mulberry32(Math.floor(seed));
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function shuffleLines(text, options = {}) {
  return sortLines(text, { ...options, order: 'random' });
}

export function dedupeLines(text, options = {}) {
  const { caseSensitive = false, countDuplicates = false } = options;
  const lines = text.split(/\r\n|\r|\n/);
  const counts = new Map();
  const order = [];
  for (const line of lines) {
    const key = caseSensitive ? line : line.toLowerCase();
    if (!counts.has(key)) {
      counts.set(key, { line, count: 0 });
      order.push(key);
    }
    counts.get(key).count += 1;
  }
  return order
    .map((key) => {
      const entry = counts.get(key);
      return countDuplicates && entry.count > 1 ? `${entry.line} (×${entry.count})` : entry.line;
    })
    .join(EOL_LF);
}

export function prefixLines(text, prefix = '') {
  if (!text) return text;
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => prefix + line)
    .join(EOL_LF);
}

export function suffixLines(text, suffix = '') {
  if (!text) return text;
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line + suffix)
    .join(EOL_LF);
}

export function numberLines(text, options = {}) {
  const { start = 1, pad = 0, format = '{n}. ' } = options;
  if (!text) return text;
  let index = start;
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => format.replace(/\{n\}/g, String(index++).padStart(pad, '0')) + line)
    .join(EOL_LF);
}

export function wrapLines(text, options = {}) {
  const { left = '', right = '' } = options;
  if (!text) return text;
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => left + line + right)
    .join(EOL_LF);
}

export function quoteLines(text, options = {}) {
  const { style = 'markdown' } = options;
  if (!text) return text;
  const decorate = (line) => {
    switch (style) {
      case 'double':
        return `"${line}"`;
      case 'single':
        return `'${line}'`;
      case 'markdown':
      default:
        return `> ${line}`;
    }
  };
  return text
    .split(/\r\n|\r|\n/)
    .map(decorate)
    .join(EOL_LF);
}

export function toList(text, options = {}) {
  const { type = 'ul', start = 1 } = options;
  if (!text) return text;
  let index = start;
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => (type === 'ol' ? `${index++}. ${line}` : `- ${line}`))
    .join(EOL_LF);
}

/* ------------------------------------------------------------ typography */

export const QUOTE_STYLES = {
  ru: { open: '«', close: '»', openSingle: '„', closeSingle: '“' },
  uk: { open: '«', close: '»', openSingle: '„', closeSingle: '“' },
  de: { open: '„', close: '“', openSingle: '‚', closeSingle: '‘' },
  en: { open: '“', close: '”', openSingle: '‘', closeSingle: '’' },
  straight: { open: '"', close: '"', openSingle: "'", closeSingle: "'" },
};

const OPENING_CONTEXT = /^($|[\s(\[\{«„“—–-])/u;

function straightToCurly(text, style) {
  const quotes = QUOTE_STYLES[style] ?? QUOTE_STYLES.en;
  let previous = '';
  let out = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1] ?? '';
    if (char === '"') {
      out += OPENING_CONTEXT.test(previous) ? quotes.open : quotes.close;
    } else if (char === "'") {
      const betweenLetters = /[\p{L}]/u.test(previous) && /[\p{L}]/u.test(next);
      out += betweenLetters ? '’' : OPENING_CONTEXT.test(previous) ? quotes.openSingle : quotes.closeSingle;
    } else {
      out += char;
    }
    previous = char;
  }
  return out;
}

function curlyToStraight(text) {
  const map = new Map([
    ['“', '"'], ['”', '"'], ['„', '"'], ['«', '"'], ['»', '"'],
    ['‘', "'"], ['’', "'"], ['‚', "'"], ['›', "'"], ['‹', "'"],
  ]);
  let out = '';
  for (const char of text) out += map.get(char) ?? char;
  return out;
}

export function convertQuotes(text, options = {}) {
  const { style = 'ru', direction = 'toCurly' } = options;
  if (direction === 'toStraight' || style === 'straight') return curlyToStraight(text);
  return straightToCurly(text, style);
}

export function convertDashes(text, options = {}) {
  const { dash = 'em', ellipsis = true } = options;
  let result = text;
  if (ellipsis) result = result.replace(/\.{3,}/g, '…');
  if (dash === 'em' || dash === 'en') {
    const marker = dash === 'em' ? '—' : '–';
    result = result.replace(/[ \t]*-{2,}[ \t]*/g, (match) => {
      const lead = /^[ \t]/.test(match) ? ' ' : '';
      const trail = /[ \t]$/.test(match) ? ' ' : '';
      return lead + marker + trail;
    });
    result = result.replace(/(^|[ \t])-([ \t]|$)/gm, (match, lead, trail) => {
      if (trail) return `${lead}${marker} `;
      return `${lead}${marker}`;
    });
  }
  return result;
}

export function convertEllipsis(text) {
  return text.replace(/\.{3,}/g, '…');
}

/* -------------------------------------------------------------- encoding */

const HTML_ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const HTML_UNESCAPE_MAP = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
};

export function escapeHTML(text) {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

export function unescapeHTML(text) {
  return text.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, body) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const value = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    const named = HTML_UNESCAPE_MAP[body.toLowerCase()];
    return named ?? match;
  });
}

export function escapeJSON(text) {
  return JSON.stringify(text).slice(1, -1);
}

export function unescapeJSON(text) {
  try {
    return JSON.parse(`"${text}"`);
  } catch {
    return text;
  }
}

export function encodeURL(text) {
  return encodeURIComponent(text);
}

export function decodeURL(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function base64Encode(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64Decode(value) {
  const binary = atob(value.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* --------------------------------------------------------------- keyboard */

// Physical key positions, lower and shifted rows, used for layout repair.
const KEYBOARD_LAYOUTS = {
  en: {
    lower: '`qwertyuiop[]\\asdfghjkl;\'zxcvbnm,./',
    upper: '~QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?',
  },
  ru: {
    lower: 'ёйцукенгшщзхъ\\фывапролджэячсмитьбю.',
    upper: 'ЁЙЦУКЕНГШЩЗХЪ\\ФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,',
  },
  ua: {
    lower: '\'йцукенгшщзхї\\фівапролджєячсмитьбю.',
    upper: '\'ЙЦУКЕНГШЩЗХЇ\\ФІВАПРОЛДЖЄЯЧСМИТЬБЮ,',
  },
};

export function switchLayout(text, options = {}) {
  const { from = 'en', to = 'ru' } = options;
  if (from === to) return text;
  const source = KEYBOARD_LAYOUTS[from];
  const target = KEYBOARD_LAYOUTS[to];
  if (!source || !target) return text;
  const map = new Map();
  for (let i = 0; i < source.lower.length; i += 1) {
    map.set(source.lower[i], target.lower[i]);
    map.set(source.upper[i], target.upper[i]);
  }
  let out = '';
  for (const char of text) out += map.get(char) ?? char;
  return out;
}

/* ----------------------------------------------------------------- stats */

export function computeStats(text, selection = null) {
  const chars = [...text].length;
  const charsNoSpaces = [...text.replace(/\s/gu, '')].length;
  const words = (text.match(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu) ?? []).length;
  const lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
  const bytes = new TextEncoder().encode(text).length;
  const readingSeconds = words > 0 ? Math.round((words / 200) * 60) : 0;
  const stats = { chars, charsNoSpaces, words, lines, bytes, readingSeconds, selection: null };
  if (selection && selection.start !== selection.end) {
    const value = text.slice(selection.start, selection.end);
    stats.selection = {
      chars: [...value].length,
      charsNoSpaces: [...value.replace(/\s/gu, '')].length,
      words: (value.match(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu) ?? []).length,
      bytes: new TextEncoder().encode(value).length,
    };
  }
  return stats;
}

/* ------------------------------------------------------------------ diff */

const DIFF_MAX_CELLS = 4000000;

function pushSegment(segments, type, text) {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last && last.type === type) last.text += text;
  else segments.push({ type, text });
}

function lcsSegments(a, b) {
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const dp = new Int32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i * width + j] = a[i] === b[j]
        ? dp[(i + 1) * width + j + 1] + 1
        : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1]);
    }
  }
  const segments = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pushSegment(segments, 'same', a[i]);
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) {
      pushSegment(segments, 'del', a[i]);
      i += 1;
    } else {
      pushSegment(segments, 'add', b[j]);
      j += 1;
    }
  }
  while (i < n) {
    pushSegment(segments, 'del', a[i]);
    i += 1;
  }
  while (j < m) {
    pushSegment(segments, 'add', b[j]);
    j += 1;
  }
  return segments;
}

// Character-level diff used to highlight what an operation changes.
export function diffText(a, b, options = {}) {
  const maxCells = options.maxCells ?? DIFF_MAX_CELLS;
  if (a === b) {
    return { segments: a ? [{ type: 'same', text: a }] : [], added: 0, removed: 0 };
  }

  const source = [...a];
  const target = [...b];

  // Fast path for pure case changes on equal-length text.
  if (source.length === target.length && a.toLowerCase() === b.toLowerCase()) {
    const segments = [];
    for (let i = 0; i < source.length; i += 1) {
      if (source[i] === target[i]) pushSegment(segments, 'same', target[i]);
      else {
        pushSegment(segments, 'del', source[i]);
        pushSegment(segments, 'add', target[i]);
      }
    }
    let added = 0;
    let removed = 0;
    for (const segment of segments) {
      if (segment.type === 'add') added += [...segment.text].length;
      else if (segment.type === 'del') removed += [...segment.text].length;
    }
    return { segments, added, removed };
  }

  let start = 0;
  const maxPrefix = Math.min(source.length, target.length);
  while (start < maxPrefix && source[start] === target[start]) start += 1;
  let endA = source.length;
  let endB = target.length;
  while (endA > start && endB > start && source[endA - 1] === target[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }

  const segments = [];
  pushSegment(segments, 'same', source.slice(0, start).join(''));
  const midA = source.slice(start, endA);
  const midB = target.slice(start, endB);
  let added = 0;
  let removed = 0;

  if (midA.length && midB.length && midA.length * midB.length <= maxCells) {
    for (const segment of lcsSegments(midA, midB)) {
      pushSegment(segments, segment.type, segment.text);
      if (segment.type === 'add') added += [...segment.text].length;
      else if (segment.type === 'del') removed += [...segment.text].length;
    }
  } else {
    if (midA.length) {
      pushSegment(segments, 'del', midA.join(''));
      removed += midA.length;
    }
    if (midB.length) {
      pushSegment(segments, 'add', midB.join(''));
      added += midB.length;
    }
  }
  pushSegment(segments, 'same', source.slice(endA).join(''));
  return { segments, added, removed };
}
