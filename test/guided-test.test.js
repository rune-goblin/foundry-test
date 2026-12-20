import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDED_TEST_DIR, GUIDED_TEST_ID, chapterFile } from '../src/guided.js';
import { FLAG, shown, splitKey, stateRows, stepLabel, tally } from '../module/scripts/steps.js';

const steps = [{ group: 'Doors' }, { group: 'Doors' }, { group: 'Lights' }, { group: 'Doors' }, { group: 'Lights' }];

describe('the guided-test module', () => {
  it('has the id the harness turns on, and the flag scope the panel reads', () => {
    const manifest = JSON.parse(readFileSync(`${GUIDED_TEST_DIR}/module.json`, 'utf8'));
    expect(manifest.id).toBe(GUIDED_TEST_ID);
    expect(FLAG).toBe(GUIDED_TEST_ID);
  });

  it('labels a step by its group number and its place in the group', () => {
    expect(steps.map((s, i) => stepLabel(steps, i))).toEqual(['1a', '1b', '2a', '1c', '2b']);
  });

  it('counts answers and failures, with cleared answers left out', () => {
    expect(tally(steps, { 0: 'pass', 2: 'fail', 3: null })).toEqual({ total: 5, done: 2, failed: 1 });
    expect(tally(steps)).toEqual({ total: 5, done: 0, failed: 0 });
  });

  it('reads a setting key as its module, then the setting', () => {
    expect(splitKey('penumbra.spot.enabled')).toEqual(['penumbra', 'spot.enabled']);
    for (const bad of ['enabled', '.enabled', 'penumbra.']) expect(() => splitKey(bad)).toThrow(/names no module/);
  });

  it('shows modules and settings as rows, and keeps API call results for the copied report', () => {
    const rows = stateRows({ foundry: '14.371', modules: { penumbra: '0.55.0' }, settings: { 'penumbra.spot.enabled': true, list: [1] }, calls: { 'penumbra:status': { big: true } } });
    expect(rows).toEqual([['foundry', '14.371'], ['penumbra', '0.55.0'], ['penumbra.spot.enabled', 'true'], ['list', '[1]']]);
  });
});

describe('chapterFile', () => {
  it('runs each chapter to the start of the next, and the last to the end', () => {
    const text = chapterFile('Step 6', [{ at: 0, title: 'Intro' }, { at: 12.3456, title: '1 · Door; open' }], 20);
    expect(text.split('\n')).toEqual([
      ';FFMETADATA1', 'title=Step 6',
      '[CHAPTER]', 'TIMEBASE=1/1000', 'START=0', 'END=12346', 'title=Intro',
      '[CHAPTER]', 'TIMEBASE=1/1000', 'START=12346', 'END=20000', 'title=1 · Door\\; open',
      '',
    ]);
  });
});

describe('shown', () => {
  it('keeps text as it is', () => expect(shown('Counting from now.')).toBe('Counting from now.'));
  it('indents anything else as JSON', () => expect(shown({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}'));
  it('names a value JSON leaves out', () => expect(shown(undefined)).toBe('undefined'));
});
