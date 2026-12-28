import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineFoundryConfig } from '../src/config.js';
import { recordInstance } from '../src/instance.js';
import { testDataPath } from '../src/setup.js';

describe('defineFoundryConfig', () => {
  afterEach(() => {
    delete process.env.TEST_FOUNDRY_PORT;
    delete process.env.TEST_WORLD;
  });

  it('points one worker at a Foundry on the test port', () => {
    process.env.TEST_FOUNDRY_PORT = '31234';
    process.env.TEST_WORLD = 'my-world';
    const config = defineFoundryConfig();
    expect(config.testDir).toBe('./test/e2e');
    expect(config.workers).toBe(1);
    expect(config.use.baseURL).toBe('http://127.0.0.1:31234');
    expect(config.webServer.url).toBe('http://127.0.0.1:31234');
    expect(config.webServer.command).toMatch(/foundry-test\.js" start$/);
    expect(config.webServer.env).toEqual({ TEST_WORLD: 'my-world', TEST_FOUNDRY_PORT: '31234' });
    expect(existsSync(config.globalSetup)).toBe(true);
  });

  it("reuses this repo's own Foundry, and no other on the port", () => {
    const root = mkdtempSync(join(tmpdir(), 'config-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    vi.stubEnv('CI', '');
    process.env.TEST_FOUNDRY_PORT = '31234';
    const reuses = () => defineFoundryConfig().webServer.reuseExistingServer;
    try {
      expect(reuses()).toBe(false);
      mkdirSync(testDataPath(root), { recursive: true });
      recordInstance(root, { pid: process.pid, port: 31235 });
      expect(reuses()).toBe(false);
      recordInstance(root, { pid: process.pid, port: 31234 });
      expect(reuses()).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true });
    }
  });

  it('replaces top-level keys and merges use', () => {
    const config = defineFoundryConfig({ testDir: './e2e', use: { trace: 'on' } });
    expect(config.testDir).toBe('./e2e');
    expect(config.use.trace).toBe('on');
    expect(config.use.viewport).toEqual({ width: 1440, height: 900 });
  });
});
