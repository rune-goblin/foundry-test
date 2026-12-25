import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { idleMinutes } from '../src/env.js';
import { assertNoInstance, currentSession, deleteTestData, describeInstance, quitWhenIdle, readInstance, recordInstance, stopInstance } from '../src/instance.js';
import { spawnFoundry } from '../src/start.js';

const SLEEPER = 'setInterval(() => {}, 1000);';
const children = [];
const sleeper = () => {
  const child = spawn(process.execPath, ['-e', SLEEPER], { stdio: 'ignore' });
  children.push(child);
  return child;
};
const gone = (child) => new Promise((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve)));
const repo = () => {
  const root = mkdtempSync(join(tmpdir(), 'ft-instance-'));
  mkdirSync(join(root, 'test', 'foundry-data', 'Config'), { recursive: true });
  writeFileSync(join(root, 'test', 'foundry-data', 'Config', 'options.json'), '{}');
  return root;
};
const record = (root) => join(root, 'test', 'foundry-data', 'foundry-test-instance.json');

afterEach(async () => {
  vi.useRealTimers();
  for (const child of children.splice(0)) { child.kill('SIGKILL'); await gone(child); }
});

describe('the running test Foundry of a data path', () => {
  it('is none until one is recorded, and is read back with its start time', () => {
    const root = repo(), child = sleeper();
    expect(readInstance(root)).toBeNull();
    recordInstance(root, { pid: child.pid, port: 30007, world: 'w', command: 'open' });
    expect(readInstance(root)).toMatchObject({ pid: child.pid, port: 30007, world: 'w', command: 'open', startedAt: expect.any(String) });
  });

  it('forgets a record whose process is gone', async () => {
    const root = repo(), child = sleeper();
    recordInstance(root, { pid: child.pid, port: 30007, world: 'w', command: 'start' });
    child.kill('SIGKILL');
    await gone(child);
    expect(readInstance(root)).toBeNull();
    expect(existsSync(record(root))).toBe(false);
  });

  it('refuses a second boot, naming the process, its port and how to stop it', () => {
    const root = repo(), child = sleeper();
    recordInstance(root, { pid: child.pid, port: 30007, world: 'w', command: 'start' });
    expect(() => assertNoInstance(root)).toThrow(new RegExp(`pid ${child.pid}, port 30007.*npx foundry-test stop.*TEST_FOUNDRY_PORT=30007`));
    expect(() => spawnFoundry({ root, env: { TEST_FOUNDRY_SKIP_SETUP: '1' }, log: () => {} })).toThrow(/already runs/);
  });

  it('stops the recorded process and drops the record', async () => {
    const root = repo(), child = sleeper();
    recordInstance(root, { pid: child.pid, port: 30007, world: 'w', command: 'start' });
    expect(await stopInstance(root)).toMatchObject({ pid: child.pid });
    await gone(child);
    expect(existsSync(record(root))).toBe(false);
    expect(await stopInstance(root)).toBeNull();
  });

  it('is recorded by a boot and dropped when that Foundry exits', async () => {
    const root = repo(), app = mkdtempSync(join(tmpdir(), 'ft-app-'));
    writeFileSync(join(app, 'main.js'), SLEEPER);
    const { child, exited } = spawnFoundry({ root, env: { TEST_FOUNDRY_SKIP_SETUP: '1', FOUNDRY_APP: app, TEST_FOUNDRY_PORT: '30990', TEST_FOUNDRY_IDLE_MINUTES: '0' }, log: () => {}, command: 'open' });
    children.push(child);
    expect(readInstance(root)).toMatchObject({ pid: child.pid, port: 30990, command: 'open' });
    child.kill('SIGINT');
    await exited;
    expect(existsSync(record(root))).toBe(false);
  });
});

describe('the session behind a test Foundry', () => {
  const home = (session) => {
    const dir = mkdtempSync(join(tmpdir(), 'ft-home-'));
    mkdirSync(join(dir, '.claude', 'sessions'), { recursive: true });
    writeFileSync(join(dir, '.claude', 'sessions', '1.json'), session);
    return dir;
  };

  it('is null outside Claude, named when Claude lists it, and an id alone otherwise', () => {
    const env = { CLAUDE_CODE_SESSION_ID: '0123456789' };
    expect(currentSession({})).toBeNull();
    expect(currentSession(env, home('{"sessionId":"0123456789","name":"Maps"}'))).toEqual({ id: '0123456789', name: 'Maps' });
    expect(currentSession(env, home('not json'))).toEqual({ id: '0123456789', name: null });
  });

  it('shows in the description', () => {
    const base = { pid: 1, port: 2, startedAt: 'now', command: 'open' };
    expect(describeInstance({ ...base, session: { id: '0123456789', name: 'Maps' } })).toMatch(/by "foundry-test open" in Claude session "Maps" \(01234567\)$/);
    expect(describeInstance(base)).toMatch(/by "foundry-test open"$/);
  });
});

describe('deleting the test data', () => {
  it('leaves what its links point at', () => {
    const root = repo(), outside = mkdtempSync(join(tmpdir(), 'ft-outside-'));
    writeFileSync(join(outside, 'kept'), '');
    symlinkSync(outside, join(root, 'test', 'foundry-data', 'link'));
    expect(deleteTestData(root)).toBe(join(root, 'test', 'foundry-data'));
    expect(existsSync(join(root, 'test', 'foundry-data'))).toBe(false);
    expect(existsSync(join(outside, 'kept'))).toBe(true);
    expect(deleteTestData(root)).toBeNull();
  });

  it('refuses while a Foundry runs on it', () => {
    const root = repo(), child = sleeper();
    recordInstance(root, { pid: child.pid, port: 30007, world: 'w', command: 'start' });
    expect(() => deleteTestData(root)).toThrow(/already runs/);
  });
});

describe('quitting an empty Foundry', () => {
  const watch = (minutes, users) => {
    const quit = vi.fn();
    const stop = quitWhenIdle({ base: 'http://127.0.0.1:1', minutes, quit, log: () => {}, users });
    return { quit, stop };
  };

  it('quits once nobody has been in the world for the minutes given', async () => {
    vi.useFakeTimers();
    const { quit } = watch(30, async () => 0);
    await vi.advanceTimersByTimeAsync(29 * 60_000);
    expect(quit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  it('starts counting again when somebody joins, and never counts a Foundry that gives no status', async () => {
    vi.useFakeTimers();
    const seen = [0, 0, 1, null];
    let at = 0;
    const { quit, stop } = watch(2, async () => seen[at++ % seen.length]);
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(quit).not.toHaveBeenCalled();
    stop();
  });

  it('never quits at 0 minutes', async () => {
    vi.useFakeTimers();
    const { quit } = watch(0, async () => 0);
    await vi.advanceTimersByTimeAsync(600 * 60_000);
    expect(quit).not.toHaveBeenCalled();
  });

  it('reads the minutes from TEST_FOUNDRY_IDLE_MINUTES: 30 unset, and a refusal for anything but a number', () => {
    expect([idleMinutes({}), idleMinutes({ TEST_FOUNDRY_IDLE_MINUTES: '0' }), idleMinutes({ TEST_FOUNDRY_IDLE_MINUTES: '5' })]).toEqual([30, 0, 5]);
    expect(() => idleMinutes({ TEST_FOUNDRY_IDLE_MINUTES: 'soon' })).toThrow(/TEST_FOUNDRY_IDLE_MINUTES/);
  });
});
