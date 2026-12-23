import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { foundryPort, moduleId } from './env.js';
import { ensureModulesActive, joinAsAssistant, joinAsFirstGm, waitForActiveWorld } from './foundry.js';
import { readTestScenes, sourceFiles } from './export.js';
import { GUIDED_TEST_ID, buildScene, launchBrowser, readReports, reloadOthers, requireGuidedTest } from './guided.js';
import { readInstance, usersOnline } from './instance.js';
import { ensureAssistant, openBrowser, openFoundry, waitForServer } from './open.js';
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

const describeBuilt = ({ test, scenes }, only) => `🧭 built ${only ? `the scene "${only}" of ` : ''}"${test}": ${scenes.length} scene${scenes.length === 1 ? '' : 's'}, with the first one active`;

/** Build a test in this repo's running Foundry. Whoever is in it moves to the test, with their page reloaded. */
async function guideInRunning({ port, file, only, browser, root, log }) {
  const base = local(port);
  await waitForActiveWorld(base);
  const watched = (await usersOnline(base)) > 0;
  await ensureAssistant(base, log);
  await withPage(base, async (page) => {
    await joinAsAssistant(page);
    await ensureModulesActive(page, [moduleId(root), GUIDED_TEST_ID]);
    log(describeBuilt(await buildScene(page, file, { only }), only));
    await reloadOthers(page);
  });
  log(watched ? `✨ The tab at ${base} moved to the test` : `✨ Join as Gamemaster at ${base}/join: the checks panel opens there`);
  if (browser && !watched) openBrowser(`${base}/join`, log);
  return 0;
}

/**
 * Set a guided test up for a person: build its scenes and make the first one active, so the checks
 * panel opens for the Gamemaster. It goes into this repo's running test Foundry; with none running,
 * one boots and stays up until stopped. `port` names another Foundry. `only` builds one scene again.
 */
export async function guide({ macro, port, only, browser = true, root = process.cwd(), env = process.env, log = console.log }) {
  const file = resolve(root, macro);
  const build = async (page) => log(describeBuilt(await buildScene(page, file, { only }), only));
  if (port) {
    await withPage(local(port), async (page) => { await asAssistant(page); await build(page); });
    log(`✨ The checks panel opens for the Gamemaster at ${local(port)}/join`);
    return 0;
  }
  const running = readInstance(root);
  if (running) return guideInRunning({ port: running.port, file, only, browser, root, log });
  return openFoundry({ root, env, browser, log, command: 'guide', prepare: (base) => withPage(base, async (page) => { await asBootGm(page, root, log); await build(page); }) });
}

/** Every guided test's answers, notes and state, read from the Foundry at `port` or this repo's running one. */
export function guideReport({ port, root = process.cwd(), env = process.env }) {
  const at = port ?? readInstance(root)?.port ?? foundryPort(env);
  return withPage(local(at), async (page) => { await asAssistant(page); return readReports(page); });
}

/** Boot a test Foundry for `work` alone, and stop it afterwards. */
async function inOwnFoundry({ root, env, log, command }, work) {
  const free = await freePort(foundryPort(env));
  const { child, exited } = spawnFoundry({ root, env: { ...env, TEST_FOUNDRY_PORT: String(free) }, log, command });
  const base = local(free);
  try {
    await waitForServer(base, () => child.exitCode === null && child.signalCode === null);
    await waitForActiveWorld(base);
    return await work(base, (page) => asBootGm(page, root, log));
  } finally {
    child.kill('SIGINT');
    await exited;
  }
}

/**
 * Film a guided test to `out`. With `port`, in the Foundry running there, as the Assistant GM;
 * without, in a test Foundry booted for the recording and stopped after it.
 */
export function record({ macro, out, port, hold, root = process.cwd(), env = process.env, log = console.log }) {
  const options = { macro: resolve(root, macro), out: resolve(root, out), hold, log };
  if (port) return recordGuidedTest({ ...options, base: local(port), logIn: asAssistant });
  return inOwnFoundry({ root, env, log, command: 'record' }, (base, logIn) => recordGuidedTest({ ...options, base, logIn }));
}

/**
 * Write guided tests as compendium source: one JSON file for each test's folder and each of its
 * scenes, for foundryvtt-cli to compile. `out` is emptied first. Ids come from the test and the
 * scene's key, so an unchanged scene writes an unchanged file.
 */
export function exportTests({ macros, out, root = process.cwd(), env = process.env, log = console.log }) {
  const dir = resolve(root, out);
  return inOwnFoundry({ root, env, log, command: 'export' }, (base, logIn) => withPage(base, async (page) => {
    await logIn(page);
    const files = [];
    for (const macro of macros) {
      const made = await buildScene(page, resolve(root, macro), { silent: true });
      files.push(...sourceFiles(await readTestScenes(page, made)));
      log(describeBuilt(made));
    }
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const { name, doc } of files) writeFileSync(join(dir, name), `${JSON.stringify(doc, null, 2)}\n`);
    log(`📦 wrote ${files.length} files to ${out}`);
    return files.map((f) => f.name);
  }));
}
