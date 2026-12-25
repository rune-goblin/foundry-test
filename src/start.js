import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { foundryPort, idleMinutes, testWorld } from './env.js';
import { assertNoInstance, clearInstance, quitWhenIdle, recordInstance } from './instance.js';
import { setupTestData, testDataPath } from './setup.js';

export function findFoundryApp(env = process.env) {
  const version = env.FOUNDRY_VERSION || '14';
  const candidates = env.FOUNDRY_APP
    ? [env.FOUNDRY_APP]
    : [
        '/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app',
        `/Applications/Foundry Virtual Tabletop v${version}.app/Contents/Resources/app`,
      ];
  const found = candidates.find((dir) => existsSync(join(dir, 'main.js')));
  if (!found) {
    throw new Error(
      `Foundry app not found (looked for main.js in: ${candidates.join(', ')}). ` +
        `Set FOUNDRY_APP to the folder holding main.js, e.g. '/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app'.`,
    );
  }
  return found;
}

export function foundryArgs({ testData, port, world, adminPassword, hotReload }) {
  return [`--dataPath=${testData}`, `--port=${port}`, '--noupnp', `--world=${world}`, ...(adminPassword ? [`--adminPassword=${adminPassword}`] : []), ...(hotReload ? ['--hotReload'] : [])];
}

/**
 * Boot a headless Foundry on the test data path, auto-launching TEST_WORLD: its process, port, world and exit code.
 * It is recorded in the data path while it runs (`foundry-test status`, `stop`), and quits once nobody has been
 * in the world for TEST_FOUNDRY_IDLE_MINUTES.
 */
export function spawnFoundry({ root = process.cwd(), env = process.env, log = console.log, command = 'start', adminPassword } = {}) {
  const testData = testDataPath(root);
  assertNoInstance(root);
  const idle = idleMinutes(env);
  if (env.TEST_FOUNDRY_SKIP_SETUP === '1') {
    if (!existsSync(join(testData, 'Config', 'options.json'))) {
      throw new Error(`Test data not set up at ${testData}. Run: npx foundry-test setup`);
    }
  } else {
    setupTestData({ root, env, log });
  }

  const app = findFoundryApp(env);
  const port = foundryPort(env);
  const world = testWorld(env);
  log(`Starting Foundry from ${app} on port ${port}, world "${world}"`);

  const child = spawn(process.execPath, ['main.js', ...foundryArgs({ testData, port, world, adminPassword, hotReload: env.TEST_FOUNDRY_HOT_RELOAD === '1' })], {
    cwd: app,
    stdio: 'inherit',
  });
  const forward = (signal) => child.kill(signal);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, forward);
  recordInstance(root, { pid: child.pid, port, world, command }, env);
  const stopWatching = quitWhenIdle({ base: `http://127.0.0.1:${port}`, minutes: idle, quit: () => child.kill('SIGINT'), log });

  const exited = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      stopWatching();
      clearInstance(root, child.pid);
      resolve(code ?? (signal ? 1 : 0));
    });
  });
  return { child, port, world, exited };
}

/** Boot a headless Foundry on the test data path, auto-launching TEST_WORLD. Resolves with its exit code. */
export function startFoundry(options) {
  return spawnFoundry(options).exited;
}
