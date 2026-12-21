import { execFile } from 'node:child_process';
import { chromium } from '@playwright/test';
import { foundryPort } from './env.js';
import { ASSISTANT_NAME, addMissingUsers, findAssistant, joinAsFirstGm, readJoinScreen, waitForActiveWorld } from './foundry.js';
import { freePort } from './ports.js';
import { spawnFoundry } from './start.js';

// With no administrator password Foundry lets only a Gamemaster in the world return to setup: the join page refuses.
export const ADMIN_PASSWORD = 'password';

const OPENERS = { darwin: ['open'], win32: ['cmd', '/c', 'start', ''], linux: ['xdg-open'] };

export function openBrowser(url, log) {
  const [command, ...args] = OPENERS[process.platform] ?? OPENERS.linux;
  execFile(command, [...args, url], (error) => {
    if (error) log(`⚠️  Could not open a browser (${error.message}). Open ${url} yourself.`);
  });
}

export async function waitForServer(base, alive, timeout = 120_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (!alive()) throw new Error('Foundry exited before it answered. Its output is above.');
    try {
      await fetch(new URL('/api/status', base));
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`Foundry did not answer at ${base} within ${timeout / 1000}s`);
}

/** The world's users, after adding the Assistant GM a world built before 0.4.0 lacks. */
export async function ensureAssistant(base, log = console.log) {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ baseURL: base })).newPage();
    const { users } = await readJoinScreen(page);
    if (findAssistant(users)) return users;
    await joinAsFirstGm(page);
    await addMissingUsers(page);
    log(`👤 added the Assistant GM "${ASSISTANT_NAME}" (no password) to this copy of the world`);
    return (await readJoinScreen(page)).users;
  } finally {
    await browser.close();
  }
}

/**
 * Boot the test Foundry on a free port for a person and an agent to share: the person joins as
 * Gamemaster, the agent as the Assistant GM. `prepare(base)` runs once the world is up, before the
 * join page opens. Resolves with Foundry's exit code.
 */
export async function openFoundry({ root = process.cwd(), env = process.env, browser = true, prepare, log = console.log, command = 'open' } = {}) {
  const port = await freePort(foundryPort(env));
  const { child, world, exited } = spawnFoundry({ root, env: { ...env, TEST_FOUNDRY_PORT: String(port) }, log, command, adminPassword: ADMIN_PASSWORD });
  const base = `http://localhost:${port}`;
  try {
    await waitForServer(base, () => child.exitCode === null && child.signalCode === null);
    await waitForActiveWorld(base);
    const users = await ensureAssistant(base, log);
    if (prepare) await prepare(base);
    log(`\n✨ World "${world}" is open at ${base}/join`);
    log(`   Users (no passwords): ${users.map((u) => u.name).join(', ')}`);
    log(`   Return to Setup asks for the administrator password: ${ADMIN_PASSWORD}`);
    log(`   You join as Gamemaster; an agent joins as ${ASSISTANT_NAME}. Ctrl-C or \`npx foundry-test stop\` stops Foundry.`);
  } catch (error) {
    child.kill('SIGINT');
    throw error;
  }
  if (browser) openBrowser(`${base}/join`, log);
  return exited;
}
