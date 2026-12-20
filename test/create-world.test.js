import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createWorld, SYSTEM_PRESETS } from '../src/create-world.js';

const APP = fileURLToPath(new URL('./fake-app', import.meta.url));
let base;
let env;
const log = () => {};

const scratchDirs = () => readdirSync(tmpdir()).filter((n) => n.startsWith('foundry-test-world-'));

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'ft-cw-'));
  const data = join(base, 'Data');
  mkdirSync(join(base, 'Config'), { recursive: true });
  writeFileSync(join(base, 'Config', 'license.json'), '{}');
  mkdirSync(join(data, 'systems'), { recursive: true });
  for (const id of ['lib-wrapper', 'penumbra']) {
    mkdirSync(join(data, 'modules', id), { recursive: true });
    writeFileSync(join(data, 'modules', id, 'module.json'), JSON.stringify({ id }));
  }
  mkdirSync(join(data, 'worlds'));
  env = { FOUNDRY_DATA: data, FOUNDRY_APP: APP, TEST_FOUNDRY_PORT: String(31000 + Math.floor(Math.random() * 1000)) };
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

test('builds the world in a scratch Foundry and copies it, with the system it installed, into the Data folder', async () => {
  const before = scratchDirs();
  const result = await createWorld({ root: base, env, home: base, log });

  expect(result.modules).toEqual(['lib-wrapper', 'penumbra']);
  expect(result.system).toBe('worldbuilding 1.0.0');
  expect(result.missing).toEqual(SYSTEM_PRESETS.worldbuilding.modules.filter((id) => !['lib-wrapper', 'penumbra'].includes(id)));
  expect(result.build).toBe(371);
  expect(result.users).toEqual(['Gamemaster (role 4)', 'Player (role 1)', 'Assistant (role 3)']);
  const world = join(env.FOUNDRY_DATA, 'worlds', 'foundry-test');
  expect(JSON.parse(readFileSync(join(world, 'world.json'), 'utf8')).system).toBe('worldbuilding');
  const settings = JSON.parse(readFileSync(join(world, 'data', 'settings.json'), 'utf8'));
  expect(settings['core.moduleConfiguration']).toEqual({ 'lib-wrapper': true, penumbra: true });
  expect(existsSync(join(env.FOUNDRY_DATA, 'systems', 'worldbuilding', 'system.json'))).toBe(true);
  expect(scratchDirs()).toEqual(before);
}, 60_000);

test('refuses to overwrite an existing world without --replace, and rebuilds it with it', async () => {
  await createWorld({ root: base, env, home: base, log });
  await expect(createWorld({ root: base, env, home: base, log })).rejects.toThrow(/already exists.*--replace/);
  const again = await createWorld({ root: base, env, home: base, replace: true, log });
  expect(again.modules).toEqual(['lib-wrapper', 'penumbra']);
}, 90_000);

test('--system pf2e builds pf2e-test with the pf2e preset modules, using the installed system', async () => {
  const systems = join(env.FOUNDRY_DATA, 'systems');
  mkdirSync(join(systems, 'pf2e'));
  writeFileSync(join(systems, 'pf2e', 'system.json'), JSON.stringify({ id: 'pf2e' }));
  const result = await createWorld({ root: base, env, home: base, system: 'pf2e', log });

  expect(result.world).toBe('pf2e-test');
  expect(result.system).toBe('pf2e 1.0.0');
  expect(result.modules).toEqual(['lib-wrapper']);
  expect(result.missing).toEqual([]);
  expect(result.users).toEqual(['Gamemaster (role 4)', 'Player (role 1)', 'Assistant (role 3)']);
  const world = join(env.FOUNDRY_DATA, 'worlds', 'pf2e-test');
  expect(JSON.parse(readFileSync(join(world, 'world.json'), 'utf8'))).toMatchObject({ system: 'pf2e', title: 'PF2e Test' });
  expect(JSON.parse(readFileSync(join(world, 'data', 'settings.json'), 'utf8'))['core.moduleConfiguration']).toEqual({ 'lib-wrapper': true });
  expect(existsSync(join(env.FOUNDRY_DATA, 'worlds', 'foundry-test'))).toBe(false);
  expect(readdirSync(systems)).toEqual(['pf2e']);
}, 60_000);

test('refuses a system with no preset before starting Foundry', async () => {
  await expect(createWorld({ root: base, env, home: base, system: 'dnd5e', log })).rejects.toThrow(/No world preset for system "dnd5e".*worldbuilding, pf2e/);
});
