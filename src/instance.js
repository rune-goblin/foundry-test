import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { removePath, testDataPath } from './setup.js';

const recordPath = (root) => join(testDataPath(root), 'foundry-test-instance.json');

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    if (error.code === 'EPERM') return true;
    throw error;
  }
}

/** The test Foundry running on this repo's data path, `{ pid, port, world, startedAt, command }`, or null. */
export function readInstance(root = process.cwd()) {
  const path = recordPath(root);
  if (!existsSync(path)) return null;
  const record = JSON.parse(readFileSync(path, 'utf8'));
  if (alive(record.pid)) return record;
  rmSync(path);
  return null;
}

/** The Claude session this process runs in, `{ id, name }`, or null in a person's own terminal. */
export function currentSession(env = process.env, home = homedir()) {
  const id = env.CLAUDE_CODE_SESSION_ID;
  if (!id) return null;
  const dir = join(home, '.claude', 'sessions');
  let name = null;
  try {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const session = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      if (session.sessionId === id) name = session.name ?? null;
    }
  } catch {
    // Claude Code's own files, in no promised format: the id alone still names the session.
  }
  return { id, name };
}

export function recordInstance(root, record, env = process.env) {
  writeFileSync(recordPath(root), `${JSON.stringify({ ...record, session: currentSession(env), startedAt: new Date().toISOString() }, null, 2)}\n`);
}

/** Drop the record, if it is still this process's: a later Foundry may have written its own. */
export function clearInstance(root, pid) {
  const path = recordPath(root);
  if (existsSync(path) && JSON.parse(readFileSync(path, 'utf8')).pid === pid) rmSync(path);
}

export function describeInstance({ pid, port, startedAt, command, session }) {
  const by = session ? ` in Claude session ${session.name ? `"${session.name}" (${session.id.slice(0, 8)})` : session.id.slice(0, 8)}` : '';
  return `pid ${pid}, port ${port}, started ${startedAt} by "foundry-test ${command}"${by}`;
}

/** Refuse to boot a second Foundry on a data path one already holds: Foundry locks it, and setup would rebuild its links. */
export function assertNoInstance(root = process.cwd()) {
  const running = readInstance(root);
  if (!running) return;
  throw new Error(
    `A test Foundry already runs on ${testDataPath(root)}: ${describeInstance(running)}. ` +
      `Stop it with: npx foundry-test stop. To use it instead, set TEST_FOUNDRY_PORT=${running.port}.`,
  );
}

/** Stop the test Foundry on this repo's data path. Resolves with its record, or null when none ran. */
export async function stopInstance(root = process.cwd(), { timeout = 15_000 } = {}) {
  const running = readInstance(root);
  if (!running) return null;
  process.kill(running.pid, 'SIGINT');
  const until = Date.now() + timeout;
  while (alive(running.pid) && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 200));
  if (alive(running.pid)) process.kill(running.pid, 'SIGKILL');
  clearInstance(root, running.pid);
  return running;
}

/** Delete this repo's test data path. Answers its path, or null when there was none. */
export function deleteTestData(root = process.cwd()) {
  assertNoInstance(root);
  const path = testDataPath(root);
  if (!existsSync(path)) return null;
  removePath(path);
  return path;
}

/** How many users are in the world at `base`, or null while Foundry gives no status (booting, or on its setup screen). */
export async function usersOnline(base) {
  let response;
  try {
    response = await fetch(new URL('/api/status', base));
  } catch {
    return null;
  }
  const users = (await response.json()).users;
  return Number.isInteger(users) ? users : null;
}

/**
 * Quit a Foundry nobody has been in for `minutes`: a session that ends without stopping its Foundry leaves the
 * data path locked for every later run. Returns a function that stops watching.
 */
export function quitWhenIdle({ base, minutes, quit, log = console.log, every = 60_000, users = usersOnline }) {
  if (!(minutes > 0)) return () => {};
  let emptySince = null;
  const timer = setInterval(async () => {
    if ((await users(base)) !== 0) {
      emptySince = null;
      return;
    }
    emptySince ??= Date.now();
    if (Date.now() - emptySince < minutes * 60_000) return;
    clearInterval(timer);
    log(`💤 Nobody has been in the world for ${minutes} minutes: stopping Foundry. TEST_FOUNDRY_IDLE_MINUTES=0 keeps it up.`);
    quit();
  }, every);
  return () => clearInterval(timer);
}
