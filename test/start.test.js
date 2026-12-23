import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findFoundryApp, foundryArgs } from '../src/start.js';

describe('start', () => {
  it('passes the data path, port and world to Foundry', () => {
    expect(foundryArgs({ testData: '/t', port: 30005, world: 'w' })).toEqual([
      '--dataPath=/t', '--port=30005', '--noupnp', '--world=w',
    ]);
  });

  it('sets an administrator password only when given one', () => {
    expect(foundryArgs({ testData: '/t', port: 30005, world: 'w', adminPassword: 'password' }).at(-1)).toBe('--adminPassword=password');
  });

  it('turns on hot reload only when asked', () => {
    expect(foundryArgs({ testData: '/t', port: 30005, world: 'w', hotReload: true }).at(-1)).toBe('--hotReload');
  });

  it('uses FOUNDRY_APP when it holds main.js', () => {
    const app = mkdtempSync(join(tmpdir(), 'ft-app-'));
    writeFileSync(join(app, 'main.js'), '');
    expect(findFoundryApp({ FOUNDRY_APP: app })).toBe(app);
  });

  it('says where it looked when Foundry is missing', () => {
    const app = mkdtempSync(join(tmpdir(), 'ft-app-'));
    expect(() => findFoundryApp({ FOUNDRY_APP: app })).toThrow(app);
  });
});

describe('foundry-test command', () => {
  const bin = fileURLToPath(new URL('../cli/foundry-test.js', import.meta.url));

  it('prints usage with no command', () => {
    expect(() => execFileSync(process.execPath, [bin], { stdio: 'pipe' })).not.toThrow();
  });

  it('fails on an unknown command', () => {
    expect(() => execFileSync(process.execPath, [bin, 'nope'], { stdio: 'pipe' })).toThrow(/Usage/);
  });
});
