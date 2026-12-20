import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GUIDED_TEST_DIR } from '../src/guided.js';
import { setupTestData } from '../src/setup.js';

function write(path, text = '') {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

let base, data, repo, sibling, env;
const log = () => {};
const run = (options = {}) => setupTestData({ root: repo, env, home: base, log, ...options });

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'ft-setup-'));
  data = join(base, 'FoundryVTT', 'Data');
  write(join(base, 'FoundryVTT', 'Config', 'license.json'), '{}');
  write(join(data, 'systems', 'worldbuilding', 'system.json'), '{}');
  write(join(data, 'modules', 'lib-wrapper', 'module.json'), '{}');
  write(join(data, 'worlds', 'foundry-test', 'world.json'), '{}');

  sibling = join(base, 'sibling');
  write(join(sibling, 'module.json'), '{"id":"sibling"}');
  write(join(sibling, 'packs', 'macros', 'CURRENT'), 'x');
  symlinkSync(sibling, join(data, 'modules', 'sibling'));

  repo = join(base, 'repo');
  write(join(repo, 'module.json'), '{"id":"my-module"}');
  write(join(repo, 'scripts', 'main.js'), '');
  write(join(repo, 'packs', 'items', 'CURRENT'), 'x');
  write(join(repo, '.git', 'HEAD'), '');
  write(join(repo, 'test', 'a.test.js'), '');
  symlinkSync(data, join(repo, '_foundry-data'));
  symlinkSync(repo, join(data, 'modules', 'my-module'));

  env = { FOUNDRY_DATA: data, TEST_FOUNDRY_PORT: '31005' };
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('setupTestData', () => {
  it('writes options.json with the port and copies the licence', () => {
    const { testData } = run();
    const options = JSON.parse(readFileSync(join(testData, 'Config', 'options.json'), 'utf8'));
    expect(options.port).toBe(31005);
    expect(options.dataPath).toBe(`${testData}/`);
    expect(existsSync(join(testData, 'Config', 'license.json'))).toBe(true);
    expect(existsSync(join(testData, 'Config', 'admin.txt'))).toBe(false);
  });

  it('links the module under test entry by entry and clones its packs', () => {
    const { testData } = run();
    const mod = join(testData, 'Data', 'modules', 'my-module');
    expect(lstatSync(mod).isSymbolicLink()).toBe(false);
    expect(readlinkSync(join(mod, 'scripts'))).toBe(join(repo, 'scripts'));
    expect(readlinkSync(join(mod, 'module.json'))).toBe(join(repo, 'module.json'));
    expect(lstatSync(join(mod, 'packs')).isSymbolicLink()).toBe(false);
    expect(existsSync(join(mod, 'packs', 'items', 'CURRENT'))).toBe(true);
    expect(existsSync(join(mod, '.git'))).toBe(false);
    expect(existsSync(join(mod, 'test'))).toBe(false);
  });

  it('links the guided-test module beside the module under test', () => {
    const { testData } = run();
    const mod = join(testData, 'Data', 'modules', 'guided-test');
    expect(readlinkSync(join(mod, 'module.json'))).toBe(join(GUIDED_TEST_DIR, 'module.json'));
    expect(readlinkSync(join(mod, 'scripts'))).toBe(join(GUIDED_TEST_DIR, 'scripts'));
  });

  it('leaves out links at the top of the repo, which lead outside it', () => {
    const { testData } = run();
    expect(lstatSync(join(testData, 'Data', 'modules', 'my-module', '_foundry-data'), { throwIfNoEntry: false })).toBeUndefined();
  });

  it('gives a symlinked sibling module its own packs', () => {
    const { testData } = run();
    const mod = join(testData, 'Data', 'modules', 'sibling');
    expect(lstatSync(mod).isSymbolicLink()).toBe(false);
    expect(lstatSync(join(mod, 'packs')).isSymbolicLink()).toBe(false);
    expect(readlinkSync(join(mod, 'module.json'))).toBe(join(sibling, 'module.json'));
  });

  it('clones systems, other modules and the world', () => {
    const { testData } = run();
    expect(existsSync(join(testData, 'Data', 'systems', 'worldbuilding', 'system.json'))).toBe(true);
    expect(existsSync(join(testData, 'Data', 'modules', 'lib-wrapper', 'module.json'))).toBe(true);
    expect(lstatSync(join(testData, 'Data', 'worlds', 'foundry-test')).isSymbolicLink()).toBe(false);
  });

  it('keeps the cloned world on later runs unless asked to reset it', () => {
    const { testData } = run();
    const marker = join(testData, 'Data', 'worlds', 'foundry-test', 'marker');
    writeFileSync(marker, '');
    run();
    expect(existsSync(marker)).toBe(true);
    run({ resetWorld: true });
    expect(existsSync(marker)).toBe(false);
  });

  it('lists the worlds when TEST_WORLD is missing', () => {
    expect(() => run({ env: { ...env, TEST_WORLD: 'nope' } })).toThrow(/one of: foundry-test/);
  });

  it('fails without a licence', () => {
    const bare = join(base, 'bare', 'Data');
    mkdirSync(bare, { recursive: true });
    expect(() => run({ env: { ...env, FOUNDRY_DATA: bare } })).toThrow(/license\.json not found/);
  });

  it('fails when no Foundry Data folder exists', () => {
    expect(() => run({ env: { ...env, FOUNDRY_DATA: '' }, home: join(base, 'empty-home') })).toThrow(/Could not find a Foundry Data folder/);
  });
});
