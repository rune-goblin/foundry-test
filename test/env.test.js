import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT, DEFAULT_WORLD, foundryPort, moduleId, testSystem, testWorld } from '../src/env.js';

describe('environment', () => {
  it('defaults the port, world and system', () => {
    expect(foundryPort({})).toBe(DEFAULT_PORT);
    expect(testWorld({})).toBe(DEFAULT_WORLD);
    expect(testSystem({})).toBeNull();
  });

  it('reads the port, world and system from the environment', () => {
    const env = { TEST_FOUNDRY_PORT: '31000', TEST_WORLD: 'w', TEST_SYSTEM: 'pf2e' };
    expect(foundryPort(env)).toBe(31000);
    expect(testWorld(env)).toBe('w');
    expect(testSystem(env)).toBe('pf2e');
  });

  it('rejects a port that is not a number', () => {
    expect(() => foundryPort({ TEST_FOUNDRY_PORT: 'abc' })).toThrow(/TEST_FOUNDRY_PORT/);
  });

  it('reads the module id from module.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'ft-env-'));
    writeFileSync(join(root, 'module.json'), JSON.stringify({ id: 'my-module' }));
    expect(moduleId(root)).toBe('my-module');
  });

  it('names the missing module.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'ft-env-'));
    expect(() => moduleId(root)).toThrow(join(root, 'module.json'));
  });
});
