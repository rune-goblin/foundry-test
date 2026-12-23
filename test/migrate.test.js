import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrate, migrateMacro, retiredIn } from '../src/migrate.js';

const moved = (source) => migrateMacro(source).text;

describe('migrate', () => {
  it('renames the fields of a check', () => {
    expect(moved('{ title: "A", did: "Shut it.",\n  look: `The ${floor}.` }')).toBe('{ title: "A", conditions: "Shut it.",\n  expect: `The ${floor}.` }');
  });

  it('spells out a shorthand field and leaves the variable behind it', () => {
    expect(moved('rows.map(([title, look]) => ({ title, look, pass }))')).toBe('rows.map(([title, look]) => ({ title, expect: look, pass }))');
  });

  it('leaves strings, comments, arguments and other names alone', () => {
    const source = 'f(did, look); // { did: 1 }\nconst a = { js: "{ look: 1 }", looks: 1, b: x.look, c: on ? look : did };';
    expect(moved(source)).toBe(source);
  });

  it('lists the line and the words of each field', () => {
    expect(migrateMacro('{\n  did: "Shut it.",\n  look }').reword).toEqual([{ name: 'conditions', line: 2, words: '"Shut it."' }, { name: 'expect', line: 3, words: 'look' }]);
  });

  it('changes nothing the second time', () => {
    const once = moved('{ did: "Shut it.", look }');
    expect(migrateMacro(once)).toEqual({ text: once, reword: [] });
  });

  it("finds the older panel's parts in a browser test", () => {
    expect(retiredIn("a;\npanel.locator('.gt-picked');\npanel.locator('.gt-press');").map(({ line, was }) => [line, was])).toEqual([[2, '.gt-picked']]);
  });

  it('writes macros and only reports on browser tests', () => {
    const dir = mkdtempSync(join(tmpdir(), 'migrate-'));
    const macro = join(dir, 'a-macro.js');
    const spec = join(dir, 'a.spec.js');
    const other = join(dir, 'b.js');
    writeFileSync(macro, 'game.modules.get("guided-test"); ({ did: "Shut it." });');
    writeFileSync(spec, "'guided-test'; ({ did: 1 }); '.gt-turn';");
    writeFileSync(other, '({ did: 1 });');
    const report = migrate([dir]);
    expect(readFileSync(macro, 'utf8')).toContain('({ conditions: "Shut it." })');
    expect([readFileSync(spec, 'utf8'), readFileSync(other, 'utf8')]).toEqual(["'guided-test'; ({ did: 1 }); '.gt-turn';", '({ did: 1 });']);
    expect(report).toContain(`${macro}:1`);
    expect(report).toContain(`${spec}:1`);
    rmSync(dir, { recursive: true });
  });
});
