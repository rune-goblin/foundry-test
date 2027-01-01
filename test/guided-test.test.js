import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUIDED_TEST_DIR, GUIDED_TEST_ID, chapterFile } from '../src/guided.js';
import { sourceFiles, stableId } from '../src/export.js';
import { copyPanel, panelEntries } from '../src/panel.js';
import { holdPanel, offer, panelHeld, running } from '../module/scripts/copies.js';
import { FLAG, checksOf, entriesOf, noteOf, plays, shortName, shown, splitKey, startOf, stateRows, tally, testProblems, testScenes, testsAt } from '../module/scripts/steps.js';
import { L } from '../module/scripts/strings.js';
import { clearAnswer, clearAnswers, isTestComplete, restoreAnswers, updateChecks } from '../module/scripts/answers.js';
import { reportText, reports } from '../module/scripts/report.js';
import { VERSION } from '../module/scripts/version.js';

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

  it("shows an answer's own note, and none on a check without an answer", () => {
    const noted = scene('Door', { test: 'Step 6', key: 'door', order: 0, steps: [{}, {}, {}, {}], results: { 0: 'fail', 1: 'pass', 3: 'fail' }, notes: { 0: 'Lit', 1: 'Lit', 2: 'Lit' }, passNotes: { 0: 'Dim', 2: 'Dim' } });
    expect(entriesOf([noted]).map(noteOf)).toEqual(['Lit', null, null, null]);
    checksOf(noted).results = { 0: 'pass', 1: 'fail' };
    expect(entriesOf([noted]).map(noteOf)).toEqual(['Dim', 'Lit', null, null]);
  });

  it('refuses a check that does not say what the person should see, what passes and what fails', () => {
    const whole = { title: 'Shut', conditions: 'The door is shut.', expect: 'The floor south of the door is black.', pass: 'It is black.', fail: 'Any light shows there.' };
    expect(testProblems([{ key: 'door', steps: [whole] }])).toEqual([]);
    const { expect: _, conditions: __, ...older } = whole;
    expect(testProblems([{ key: 'door', steps: [{ ...older, did: 'Shut the door.', look: 'The floor.' }] }])).toEqual([]);
    expect(testProblems([{ key: 'door', steps: [whole, { title: 'Open' }] }, { key: 'door', steps: [] }, { steps: [whole] }]))
      .toEqual(['two scenes share the key "door"', 'a scene has no key', '"door" check 2 (Open) lacks pass, fail, expect, conditions', '"door" has no checks']);
  });

  it('refuses a scene with more checks than the bar fits, a to m', () => {
    const step = { title: 'Shut', conditions: 'The door is shut.', expect: 'The floor is black.', pass: 'It is black.', fail: 'Light shows.' };
    expect(testProblems([{ key: 'door', steps: Array(13).fill(step) }])).toEqual([]);
    expect(testProblems([{ key: 'door', steps: Array(14).fill(step) }])).toEqual(['"door" has 14 checks: sort them into scenes of 13 or fewer, one for each subject']);
  });

  it("refuses a check's button that has no label or no actions, on either side of a toggle", () => {
    const whole = { title: 'Shut', did: 'Shut the door.', look: 'The floor.', pass: 'It is black.', fail: 'Light shows.' };
    const open = { label: 'Open the door', actions: [] };
    expect(testProblems([{ key: 'door', steps: [{ ...whole, press: [{ ...open, back: { label: 'Shut the door', actions: [] } }] }] }])).toEqual([]);
    expect(testProblems([{ key: 'door', steps: [{ ...whole, press: [{ ...open, back: { label: 'Shut the door' } }] }] }]))
      .toEqual(['"door" check 1 (Shut) lacks a label and actions on every press button']);
  });

  it('refuses a run action without code, in the baseline, the setup or a button', () => {
    const whole = { title: 'Shut', conditions: 'The door is shut.', expect: 'The floor is black.', pass: 'It is black.', fail: 'Light shows.' };
    const good = { do: 'run', js: 'return 1;' }, bad = { do: 'run' };
    const lacking = ['"door" check 1 (Shut) lacks js on every run action'];
    expect(testProblems([{ key: 'door', baseline: [good], steps: [{ ...whole, setup: [good] }] }])).toEqual([]);
    expect(testProblems([{ key: 'door', baseline: [bad], steps: [whole] }])).toEqual(lacking);
    expect(testProblems([{ key: 'door', steps: [{ ...whole, setup: [bad] }] }])).toEqual(lacking);
    expect(testProblems([{ key: 'door', steps: [{ ...whole, press: [{ label: 'Open', actions: [bad] }] }] }])).toEqual(lacking);
  });

  it('offers Run test only when the setup swings a door and the check has no buttons of its own', () => {
    const ds = (state, id = 'door') => ({ do: 'update', type: 'Wall', id, changes: { ds: state } });
    const paint = { do: 'update', type: 'Drawing', id: 'box', changes: { fillColor: '#ff0000' } };
    expect(plays([ds(0)], { setup: [ds(1)] })).toBe(true);
    expect(plays([], { setup: [ds(1), ds(0)] })).toBe(true);
    expect(plays([ds(0)], { setup: [ds(1)], press: [{ label: 'Shut the door' }] })).toBe(false);
    expect(plays([ds(0)], { setup: [ds(1)], run: [{ label: 'Walk north' }] })).toBe(false);
    expect(plays([ds(0)], { setup: [ds(0), ds(1, 'gate')] })).toBe(false);
    expect(plays([paint], { setup: [paint] })).toBe(false);
  });

  it('resets a check to each door before its first swing, and keeps the rest of the setup', () => {
    const ds = (state, id = 'door', more = {}) => ({ do: 'update', type: 'Wall', id, changes: { ds: state, ...more } });
    const pan = { do: 'pan', x: 1, y: 2, scale: 1 };
    expect(startOf([ds(0)], { setup: [ds(1), pan] })).toEqual([ds(0), pan]);
    expect(startOf([], { setup: [ds(1), ds(0), ds(1)] })).toEqual([ds(1)]);
    expect(startOf([ds(0)], { setup: [ds(1, 'door', { sight: 0 }), ds(1, 'gate')] }))
      .toEqual([ds(0), { do: 'update', type: 'Wall', id: 'door', changes: { sight: 0 } }, ds(1, 'gate')]);
    expect(startOf([pan], {})).toEqual([pan]);
  });

  it('resets a check that has buttons to its whole setup', () => {
    const ds = state => ({ do: 'update', type: 'Wall', id: 'door', changes: { ds: state } });
    expect(startOf([ds(0)], { setup: [ds(1)], press: [{ label: 'Shut the door' }] })).toEqual([ds(0), ds(1)]);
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

describe('testsAt', () => {
  const of = (id, test, order = 0) => ({ id, flags: { [FLAG]: { checks: { test, order } } } });
  const packs = [
    { pack: 'penumbra.checks', module: 'Penumbra', scenes: [of('p2', 'Penumbra – Mist', 1), of('p1', 'Penumbra – Mist'), of('p3', 'Penumbra – Bounce')] },
    { pack: 'maps.scenes', module: 'Maps', scenes: [{ id: 'm1', flags: {} }] },
    { pack: 'doors.checks', module: 'Doors', scenes: [of('d1', 'Doors – All')] },
  ];

  it("lists every module's tests by module and name, then the world's own", () => {
    const list = testsAt([of('w1', 'Draft'), { id: 'plain', flags: {} }], packs);
    expect(list.map((t) => [t.module, shortName(t), t.pack, t.inWorld, t.scenes.map((s) => s.id)])).toEqual([
      ['Doors', 'All', 'doors.checks', false, ['d1']],
      ['Penumbra', 'Bounce', 'penumbra.checks', false, ['p3']],
      ['Penumbra', 'Mist', 'penumbra.checks', false, ['p1', 'p2']],
      [null, 'Draft', null, true, ['w1']],
    ]);
    expect(testsAt([], [])).toEqual([]);
  });

  it("puts a test's scenes in the world ahead of the compendium's, under the same module", () => {
    const mist = testsAt([of('w1', 'Penumbra – Mist')], packs).find((t) => t.test === 'Penumbra – Mist');
    expect(mist).toMatchObject({ module: 'Penumbra', inWorld: true, scenes: [{ id: 'w1' }] });
  });
});

it("reports each check's wording, answer and note, with the counts", () => {
  const step = { title: 'Shut', conditions: 'The door is shut.', expect: 'The floor is black.', pass: 'It is black.', fail: 'Light shows.' };
  const noted = scene('Door', { test: 'Step 6', key: 'door', order: 0, steps: [step, step, step], results: { 0: 'pass', 1: 'fail' }, notes: { 1: 'Lit' }, passNotes: { 0: 'Dim' } });
  vi.stubGlobal('game', { version: '14.371', system: { id: 'worldbuilding', version: '1' }, scenes: [noted] });
  const { counts, checks } = JSON.parse(reportText('Step 6'));
  vi.unstubAllGlobals();
  expect(counts).toEqual({ passed: 1, failed: 1, unchecked: 1 });
  expect(checks.map((c) => [c.result, c.note])).toEqual([['pass', 'Dim'], ['fail', 'Lit'], ['unchecked', undefined]]);
  expect(checks[0]).toMatchObject({ expect: 'The floor is black.', passIf: 'It is black.', failIf: 'Light shows.' });
});

it('reports the listed checks alone, says how many it leaves out, and counts them all', () => {
  const steps = ['Shut', 'Open'].map((title) => ({ title, conditions: 'c', expect: 'e', pass: 'p', fail: 'f' }));
  const one = scene('Door', { test: 'Step 6', key: 'door', order: 0, steps, results: { 0: 'pass', 1: 'fail' } });
  vi.stubGlobal('game', { version: '14.371', system: { id: 'worldbuilding', version: '1' }, scenes: [one] });
  const part = JSON.parse(reportText('Step 6', entriesOf([one]).slice(1)));
  const whole = reports();
  vi.unstubAllGlobals();
  expect(part).toMatchObject({ counts: { passed: 1, failed: 1, unchecked: 0 }, omittedChecks: 1 });
  expect(part.checks.map((c) => c.label)).toEqual(['1b']);
  expect(whole[0].checks).toHaveLength(2);
  expect(whole[0]).not.toHaveProperty('omittedChecks');
});

describe('saved answers', () => {
  afterEach(() => vi.unstubAllGlobals());

  const merge = (into, from) => {
    for (const [key, value] of Object.entries(from)) {
      if (value !== null && typeof value === 'object') merge(into[key] ??= {}, value);
      else into[key] = value;
    }
  };
  const step = (title) => ({ title, conditions: 'c', expect: 'e', pass: 'p', fail: 'f' });
  const build = (...steps) => {
    const made = { id: `${Math.random()}`, ...scene('Door', { test: 'Step 6', key: 'door', order: 0, steps }) };
    made.update = async (changes) => merge(checksOf(made), changes[`flags.${FLAG}.checks`]);
    game.scenes = [made];
    return made;
  };
  const setup = () => {
    const store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
    vi.stubGlobal('game', { world: { id: 'w' }, scenes: [] });
    vi.stubGlobal('Scene', { updateDocuments: async (updates) => updates.forEach(({ _id, flags }) => merge(game.scenes.find((s) => s.id === _id).flags, flags)) });
  };

  it('come back with their notes when the scene is built again, in another order too', async () => {
    setup();
    await updateChecks(build(step('Shut'), step('Open')), { results: { 0: 'pass', 1: 'fail' }, notes: { 1: 'Lit' } });
    const again = build(step('Open'), step('Shut'));
    await restoreAnswers('Step 6');
    expect(checksOf(again)).toMatchObject({ results: { 0: 'fail', 1: 'pass' }, notes: { 0: 'Lit' } });
  });

  it('stay away from a check whose wording changed', async () => {
    setup();
    await updateChecks(build(step('Shut')), { results: { 0: 'pass' } });
    const again = build({ ...step('Shut'), expect: 'The floor is black.' });
    await restoreAnswers('Step 6');
    expect(checksOf(again).results).toBeUndefined();
  });

  it('complete a test once every check passed, before its rebuilt scenes are opened too', async () => {
    setup();
    const entry = (made) => ({ test: 'Step 6', scenes: [made] });
    const first = build(step('Shut'), step('Open'));
    await updateChecks(first, { results: { 0: 'pass' } });
    expect(isTestComplete(entry(first))).toBe(false);
    await updateChecks(first, { results: { 1: 'fail' } });
    expect(isTestComplete(entry(first))).toBe(false);
    await updateChecks(first, { results: { 1: 'pass' } });
    expect(isTestComplete(entry(first))).toBe(true);
    expect(isTestComplete(entry(build(step('Shut'), step('Open'))))).toBe(true);
    expect(isTestComplete(entry(build(step('Shut'), step('Ajar'))))).toBe(false);
    await clearAnswer(entriesOf([first])[0]);
    expect(isTestComplete(entry(first))).toBe(false);
  });

  it('are gone for good once taken back or cleared', async () => {
    setup();
    const first = build(step('Shut'), step('Open'));
    await updateChecks(first, { results: { 0: 'pass', 1: 'fail' } });
    await updateChecks(first, { results: { 0: null } });
    const second = build(step('Shut'), step('Open'));
    await restoreAnswers('Step 6');
    expect(checksOf(second).results).toEqual({ 1: 'fail' });
    await clearAnswers('Step 6');
    const third = build(step('Shut'), step('Open'));
    await restoreAnswers('Step 6');
    expect(checksOf(third).results).toBeUndefined();
  });

  it("are taken back by a reset of their check alone, which keeps the note for the same answer and stays reset when the scene is built again", async () => {
    setup();
    const first = build(step('Shut'), step('Open'));
    await updateChecks(first, { results: { 0: 'pass', 1: 'pass' }, passNotes: { 0: 'Dim' }, outputs: { 0: { 0: { label: 'Read', output: '30 ft' } } } });
    const [shut] = entriesOf([first]);
    await clearAnswer(shut);
    expect(tally(entriesOf([first]))).toEqual({ total: 2, done: 1, failed: 0 });
    expect(checksOf(first).outputs[0]).toBe(null);
    expect(noteOf(shut)).toBe(null);
    await updateChecks(first, { results: { 0: 'pass' } });
    expect(noteOf(shut)).toBe('Dim');
    await clearAnswer(shut);
    const second = build(step('Shut'), step('Open'));
    await restoreAnswers('Step 6');
    expect(checksOf(second).results).toEqual({ 1: 'pass' });
  });
});

describe('several copies of the panel', () => {
  afterEach(() => { vi.unstubAllGlobals(); delete globalThis[Symbol.for(FLAG)]; });

  const startWith = (...versions) => {
    const setup = [], started = [];
    vi.stubGlobal('Hooks', { once: (name, fn) => setup.push([name, fn]) });
    vi.stubGlobal('foundry', { utils: { isNewerVersion: (a, b) => a.localeCompare(b, 'en', { numeric: true }) > 0 } });
    versions.forEach((version, i) => offer(version, () => { started.push(i); return { from: i }; }));
    expect(setup.map(([name]) => name)).toEqual(['setup']);
    setup[0][1]();
    return { started, running: running() };
  };

  it('starts the newest one only', () => expect(startWith('0.9.0', '0.10.0', '0.9.1')).toEqual({ started: [1], running: { from: 1 } }));
  it('follows the canvas again once the outermost hold ends, after a failure too', async () => {
    startWith('0.11.1');
    const looks = [];
    running().sync = () => { looks.push(panelHeld()); };
    await holdPanel(() => holdPanel(() => expect(panelHeld()).toBe(true)));
    expect(looks).toEqual([true, false]);
    await expect(holdPanel(() => { throw new Error('no scene'); })).rejects.toThrow('no scene');
    expect([looks.length, panelHeld()]).toEqual([3, false]);
  });

  it('starts the first of equals', () => expect(startWith('0.9.0', '0.9.0')).toEqual({ started: [0], running: { from: 0 } }));

  it("knows its own version, the package's", () => {
    for (const path of ['package.json', 'module/module.json']) expect(JSON.parse(readFileSync(path, 'utf8')).version, path).toBe(VERSION);
  });
});

it("copies the panel for a module that ships it, without the Guided Test module's entry", () => {
  const out = mkdtempSync(join(tmpdir(), 'panel-'));
  copyPanel(out);
  expect(['scripts/panel.js', 'styles/guided-test.css', 'scripts/guided-test.js', 'module.json'].map((f) => existsSync(join(out, f)))).toEqual([true, true, false, false]);
  rmSync(out, { recursive: true });
});

it("needs nothing from a manifest, and finds what an older one still names", () => {
  expect(JSON.parse(readFileSync(`${GUIDED_TEST_DIR}/module.json`, 'utf8'))).not.toHaveProperty('styles');
  const root = mkdtempSync(join(tmpdir(), 'manifest-'));
  writeFileSync(join(root, 'module.json'), JSON.stringify({
    styles: ['styles/mine.css', { src: 'checks/panel/styles/guided-test.css', layer: 'modules' }], languages: [{ path: 'lang/en.json' }, { path: 'checks/panel/lang/en.json' }],
  }));
  expect(panelEntries(root)).toEqual(['checks/panel/styles/guided-test.css', 'checks/panel/lang/en.json']);
  rmSync(root, { recursive: true });
});

it("has its own text for every key, with values filled in", () => {
  const panel = readFileSync(`${GUIDED_TEST_DIR}/scripts/panel.js`, 'utf8');
  const keys = [...panel.matchAll(/(?:\bL|\bbutton|\bcriterion|\breload|\barrow)\("(\w+)"/g)].map(([, key]) => key);
  expect(keys.length).toBeGreaterThan(30);
  for (const key of keys) expect(L(key), key).toBeTruthy();
  expect(panel).not.toContain('i18n');
  expect(L('Checks', { count: 3 })).toBe('3 checks');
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
