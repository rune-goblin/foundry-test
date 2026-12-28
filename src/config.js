import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { foundryPort, testWorld } from './env.js';
import { readInstance } from './instance.js';

const GLOBAL_SETUP = fileURLToPath(new URL('./global-setup.js', import.meta.url));
const BIN = fileURLToPath(new URL('../cli/foundry-test.js', import.meta.url));

/**
 * A Playwright config for one Foundry module: a headless Foundry on TEST_FOUNDRY_PORT serving
 * the repo's files, one worker (the world is shared), and global setup that enables the module.
 * Anything in `overrides` replaces the default at its top-level key; `use` is merged.
 */
export function defineFoundryConfig(overrides = {}) {
  const port = foundryPort();
  const baseURL = `http://127.0.0.1:${port}`;
  const { use, ...rest } = overrides;
  return defineConfig({
    testDir: './test/e2e',
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: process.env.CI ? 'github' : [['list'], ['html', { open: 'never', outputFolder: 'test/e2e-report' }]],
    outputDir: 'test/e2e-results',
    globalSetup: GLOBAL_SETUP,
    webServer: {
      command: `"${process.execPath}" "${BIN}" start`,
      url: baseURL,
      // Every repo's world has the same name, so another repo's Foundry on this port would pass for ours.
      reuseExistingServer: !process.env.CI && readInstance()?.port === port,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: { TEST_WORLD: testWorld(), TEST_FOUNDRY_PORT: String(port) },
    },
    ...rest,
    use: {
      baseURL,
      // Foundry refuses to start below 1366×768.
      viewport: { width: 1440, height: 900 },
      trace: 'retain-on-failure',
      screenshot: 'only-on-failure',
      ...use,
    },
  });
}
