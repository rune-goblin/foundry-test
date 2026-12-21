import { resolve } from 'node:path';
import { foundryPort, moduleId } from './env.js';
import { ensureModulesActive, joinAsAssistant, joinAsFirstGm, waitForActiveWorld } from './foundry.js';
import { GUIDED_TEST_ID, buildScene, launchBrowser, readReports, requireGuidedTest } from './guided.js';
import { openFoundry, waitForServer } from './open.js';
import { freePort } from './ports.js';
import { recordGuidedTest } from './record.js';
import { spawnFoundry } from './start.js';

async function withPage(base, fn) {
  const browser = await launchBrowser();
  try {
    return await fn(await (await browser.newContext({ baseURL: base })).newPage());
  } finally {
    await browser.close();
  }
}

/** A Foundry this command booted: no one else is in it, so log in as Gamemaster and turn on what the test needs. */
async function asBootGm(page, root, log) {
  await joinAsFirstGm(page);
  const on = await ensureModulesActive(page, [moduleId(root), GUIDED_TEST_ID]);
  if (on.length) log(`🧩 turned on ${on.join(', ')} in this copy of the world`);
}

/** A Foundry someone may be in: the Assistant GM leaves the Gamemaster free. */
async function asAssistant(page) {
  await joinAsAssistant(page);
  await requireGuidedTest(page);
}

const local = (port) => `http://localhost:${port}`;

/**
 * Set a guided test up for a person: build the macro's scene and make it the active one, so the
 * checks panel opens when they join as Gamemaster. With `port`, in the Foundry already running
 * there; without, in a test Foundry booted on a free port, which stays up until stopped.
 */
export async function guide({ macro, port, browser = true, root = process.cwd(), env = process.env, log = console.log }) {
  const file = resolve(root, macro);
  const build = async (page) => {
    const made = await buildScene(page, file);
    log(`🧭 built the guided test from ${macro} and made its scene the active one`);
    return made;
  };
  if (port) {
    await withPage(local(port), async (page) => { await asAssistant(page); await build(page); });
    log(`✨ The checks panel opens for the Gamemaster at ${local(port)}/join`);
    return 0;
  }
  return openFoundry({ root, env, browser, log, command: 'guide', prepare: (base) => withPage(base, async (page) => { await asBootGm(page, root, log); await build(page); }) });
}

/** Every guided-test scene's answers, notes and state, read from the Foundry at `port`. */
export function guideReport({ port, env = process.env }) {
  return withPage(local(port ?? foundryPort(env)), async (page) => { await asAssistant(page); return readReports(page); });
}

/**
 * Film a guided test to `out`. With `port`, in the Foundry running there, as the Assistant GM;
 * without, in a test Foundry booted for the recording and stopped after it.
 */
export async function record({ macro, out, port, hold, root = process.cwd(), env = process.env, log = console.log }) {
  const options = { macro: resolve(root, macro), out: resolve(root, out), hold, log };
  if (port) return recordGuidedTest({ ...options, base: local(port), logIn: asAssistant });
  const free = await freePort(foundryPort(env));
  const { child, exited } = spawnFoundry({ root, env: { ...env, TEST_FOUNDRY_PORT: String(free) }, log, command: 'record' });
  const base = local(free);
  try {
    await waitForServer(base, () => child.exitCode === null && child.signalCode === null);
    await waitForActiveWorld(base);
    return await recordGuidedTest({ ...options, base, logIn: (page) => asBootGm(page, root, log) });
  } finally {
    child.kill('SIGINT');
    await exited;
  }
}
