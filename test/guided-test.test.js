import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDED_TEST_DIR, GUIDED_TEST_ID, chapterFile } from '../src/guided.js';
import { sourceFiles, stableId } from '../src/export.js';
import { FLAG, checksOf, entriesOf, shown, splitKey, stateRows, tally, testProblems, testScenes } from '../module/scripts/steps.js';

const scene = (name, checks) => ({ name, flags: checks ? { [FLAG]: { checks } } : {} });
const door = scene('Door', { test: 'Step 6', key: 'door', order: 1, steps: [{ title: 'Shut' }, { title: 'Open' }], results: { 0: 'pass', 1: 'fail' } });
const mist = scene('Mist', { test: 'Step 6', key: 'mist', order: 0, steps: [{ title: 'Haze' }], results: { 0: null } });
const other = scene('Room', { test: 'Bounce', key: 'room', order: 0, steps: [{ title: 'Lit' }] });
const step6 = testScenes([door, scene('Tavern'), other, mist], 'Step 6');

describe('the guided-test module', () => {
  it('has the id the harness turns on, and the flag scope the panel reads', () => {
    const manifest = JSON.parse(readFileSync(`${GUIDED_TEST_DIR}/module.json`, 'utf8'));
    expect(manifest.id).toBe(GUIDED_TEST_ID);
    expect(FLAG).toBe(GUIDED_TEST_ID);
  });

  it("finds a test's scenes in their order, among scenes that carry no checks", () => {
    expect(step6).toEqual([mist, door]);
    expect(checksOf(null)).toBe(null);
  });

  it('labels a check by its scene and its place there', () => {
    expect(entriesOf(step6).map((e) => [e.label, e.key, e.index, e.step.title])).toEqual([['1a', 'mist', 0, 'Haze'], ['2a', 'door', 0, 'Shut'], ['2b', 'door', 1, 'Open']]);
  });

  it('counts answers and failures over every scene, with cleared answers left out', () => {
    expect(tally(entriesOf(step6))).toEqual({ total: 3, done: 2, failed: 1 });
  });

  it('refuses a check that does not say where to look, what passes and what fails', () => {
    const whole = { title: 'Shut', did: 'Shut the door.', look: 'The floor south of the door.', pass: 'It is black.', fail: 'Any light shows there.' };
    expect(testProblems([{ key: 'door', steps: [whole] }])).toEqual([]);
    expect(testProblems([{ key: 'door', steps: [whole, { title: 'Open', did: 'Opened it.', look: 'The floor.' }] }, { key: 'door', steps: [] }, { steps: [whole] }]))
      .toEqual(['two scenes share the key "door"', 'a scene has no key', '"door" check 2 (Open) lacks pass, fail', '"door" has no checks']);
  });

  it("refuses a check's button that has no label or no actions, on either side of a toggle", () => {
    const whole = { title: 'Shut', did: 'Shut the door.', look: 'The floor.', pass: 'It is black.', fail: 'Light shows.' };
    const open = { label: 'Open the door', actions: [] };
    expect(testProblems([{ key: 'door', steps: [{ ...whole, press: [{ ...open, back: { label: 'Shut the door', actions: [] } }] }] }])).toEqual([]);
    expect(testProblems([{ key: 'door', steps: [{ ...whole, press: [{ ...open, back: { label: 'Shut the door' } }] }] }]))
      .toEqual(['"door" check 1 (Shut) lacks a label and actions on every press button']);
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

describe('sourceFiles', () => {
  const made = (folderId, sceneId, wallId, user) => ({
    test: 'Penumbra – Step 6',
    folder: { _id: folderId, name: 'Penumbra – Step 6', _key: `!folders!${folderId}` },
    scenes: [{ key: 'door', doc: {
      _id: sceneId, _key: `!scenes!${sceneId}`, folder: folderId, active: true, thumb: 'worlds/x/thumb.webp', ownership: { default: 0, [user]: 3 },
      _stats: { coreVersion: '14.371', lastModifiedBy: user }, initialLevel: 'defaultLevel0000',
      levels: [{ _id: 'defaultLevel0000', _key: `!scenes.levels!${sceneId}.defaultLevel0000` }],
      walls: [{ _id: wallId, _key: `!scenes.walls!${sceneId}.${wallId}` }], drawings: [{ _id: 'drawingAAAAAAAA1', author: user, _key: `!scenes.drawings!${sceneId}.drawingAAAAAAAA1` }],
      flags: { linked: wallId },
    } }],
  });
  const first = sourceFiles(made('folderAAAAAAAAA1', 'sceneAAAAAAAAAA1', 'wallAAAAAAAAAAA1', 'userAAAAAAAAAAA1'));
  const [folder, { name, doc }] = first;

  it('writes the same files for the same test built twice', () => {
    expect(sourceFiles(made('folderBBBBBBBBB2', 'sceneBBBBBBBBBB2', 'wallBBBBBBBBBBB2', 'userBBBBBBBBBBB2'))).toEqual(first);
  });

  it('orders documents by what they hold, since their ids are random', () => {
    const walls = (...ids) => {
      const made1 = made('folderAAAAAAAAA1', 'sceneAAAAAAAAAA1', 'wallAAAAAAAAAAA1', 'userAAAAAAAAAAA1');
      made1.scenes[0].doc.walls = ids.map(([id, c]) => ({ _id: id, c, _key: `!scenes.walls!sceneAAAAAAAAAA1.${id}` }));
      return sourceFiles(made1)[1].doc.walls;
    };
    const one = walls(['wallAAAAAAAAAAA1', [5]], ['wallAAAAAAAAAAA2', [1]]);
    expect(one.map((w) => w.c)).toEqual([[1], [5]]);
    expect(walls(['wallBBBBBBBBBBB1', [1]], ['wallBBBBBBBBBBB2', [5]])).toEqual(one);
  });

  it('keeps every reference between documents', () => {
    expect([folder.name, name]).toEqual(['penumbra-step-6.json', 'penumbra-step-6-door.json']);
    expect(doc.folder).toBe(folder.doc._id);
    expect(doc.flags.linked).toBe(doc.walls[0]._id);
    expect(doc.walls[0]._key).toBe(`!scenes.walls!${doc._id}.${doc.walls[0]._id}`);
    expect(doc.levels[0]._key).toBe(`!scenes.levels!${doc._id}.defaultLevel0000`);
  });

  it('leaves out what belongs to the world it was built in', () => {
    expect(doc).toMatchObject({ active: false, thumb: null, ownership: { default: 0 }, _stats: { coreVersion: '14.371' } });
    expect(JSON.stringify(doc)).not.toContain('userAAAAAAAAAAA1');
  });

  it('makes ids Foundry accepts', () => expect(stableId('any')).toMatch(/^[A-Za-z0-9]{16}$/));
});
