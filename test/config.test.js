import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { defineFoundryConfig } from '../src/config.js';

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

  it('replaces top-level keys and merges use', () => {
    const config = defineFoundryConfig({ testDir: './e2e', use: { trace: 'on' } });
    expect(config.testDir).toBe('./e2e');
    expect(config.use.trace).toBe('on');
    expect(config.use.viewport).toEqual({ width: 1440, height: 900 });
  });
});
