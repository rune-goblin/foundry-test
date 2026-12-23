import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RENAMED = { did: 'conditions', look: 'expect' };

const GONE = [
  [/\.gt-picked\b/, 'the header: .gt-where reads "1a. <scene title>" and .gt-heading h2 the check\'s title'],
  [/\.gt-turn\b/, 'the menu\'s "Test library" row: open .gt-picker, then press it'],
  [/\.gt-again\b/, '.gt-part .gt-small, the "Run test" button'],
  [/\.gt-(?:presses|command)\b/, '.gt-buttons'],
  [/\.gt-(?:bar|nav|list|caret|code|state|report)\b/, 'nothing: the 0.11.0 panel has no such part'],
  [/\.gt-count\b/, '.gt-counts on the results page; .gt-count is now only in the library'],
  [/\.gt-item\b/, '.gt-results .gt-item; the menu has .gt-item rows too'],
  [/\.gt-show\b/, '.gt-menu .gt-show or .gt-results .gt-show; the row no longer holds the label "1a"'],
  [/\.gt-go\b/, 'no Start on a test without answers: it opens on its first check'],
  [/(['"`])(?:Test scenes|Open test scenes|All tests)\1/, '"Test library" or "Open test library"'],
];

// Strings and comments match first, so a name inside one is left alone.
const TOKEN = /\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|[([{]|[)\]}]|(?<![\w$.?])(?:did|look)(?![\w$])/g;

const lineAt = (source, index) => source.slice(0, index).split('\n').length;

/** Rename a macro's fields where they are keys of an object; `reword` holds each one's new name, line and words. */
export function migrateMacro(source) {
  const open = [];
  const reword = [];
  const text = source.replace(TOKEN, (token, at) => {
    if ('([{'.includes(token)) open.push(token);
    else if (')]}'.includes(token)) open.pop();
    const name = RENAMED[token];
    if (!name || open.at(-1) !== '{') return token;
    const before = source.slice(0, at).trimEnd().at(-1);
    const [, after] = /^\s*(\S?)/.exec(source.slice(at + token.length));
    if (!'{,'.includes(before) || !':,}'.includes(after)) return token;
    const value = after === ':' ? source.slice(at + token.length).replace(/^\s*:\s*/, '') : token;
    const [words] = /^(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|[^,}\n]+)/.exec(value) ?? [''];
    reword.push({ name, line: lineAt(source, at), words });
    return after === ':' ? name : `${name}: ${token}`;
  });
  return { text, reword };
}

/** Lines of a browser test that name a part of the panel 0.11.0 removed or moved. */
export const retiredIn = (source) => source.split('\n').flatMap((line, i) => GONE.filter(([pattern]) => pattern.test(line)).map(([pattern, now]) => ({ line: i + 1, was: pattern.exec(line)[0], now })));

const filesIn = (path) => (statSync(path).isDirectory()
  ? readdirSync(path, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.parentPath.includes('node_modules')).map((f) => join(f.parentPath, f.name))
  : [path]).filter((f) => /\.m?js$/.test(f)).sort();

/** Migrate every guided-test macro under `paths` in place; answers the report of what is left for a person. */
export function migrate(paths) {
  const words = [];
  const tests = [];
  for (const file of new Set(paths.flatMap(filesIn))) {
    const source = readFileSync(file, 'utf8');
    if (/\.(?:spec|test)\.m?js$/.test(file)) {
      tests.push(...retiredIn(source).map(({ line, was, now }) => `${file}:${line}\n    ${was} → ${now}`));
    } else if (source.includes('guided-test')) {
      const { text, reword } = migrateMacro(source);
      if (text !== source) writeFileSync(file, text);
      words.push(...reword.map((w) => `${file}:${w.line}\n    ${w.name}: ${w.words}`));
    }
  }
  return [
    `Renamed ${words.length} fields: did → conditions, look → expect.`,
    ...(words.length ? ['\nReword each one. `conditions` states what is true before the check ("The door is shut."), and `expect` states what the person should see ("The floor south of the wall is black."):\n', ...words] : []),
    ...(tests.length ? ['\nBrowser tests that name parts of the older panel:\n', ...tests] : []),
  ].join('\n');
}
