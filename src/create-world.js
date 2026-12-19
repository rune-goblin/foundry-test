import { execFileSync, spawn } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { foundryPort } from './env.js';
import { joinAsFirstGm, waitForActiveWorld, waitForGameReady } from './foundry.js';
import { cloneTree, prepareDataPath, removePath, resolveFoundryData } from './setup.js';
import { findFoundryApp } from './start.js';

export const DEFAULT_SYSTEM = 'worldbuilding';

export const SYSTEM_PRESETS = {
  worldbuilding: {
    manifest: 'https://raw.githubusercontent.com/foundryvtt/worldbuilding/master/system.json',
    world: 'foundry-test',
    title: 'Foundry Test',
    modules: ['lib-wrapper', 'wall-profile', 'penumbra', 'slow-doors', 'penumbra-wall-murals'],
  },
  pf2e: {
    manifest: 'https://raw.githubusercontent.com/foundryvtt/pf2e/v14-dev/system.pf2e.json',
    world: 'pf2e-test',
    title: 'PF2e Test',
    modules: ['lib-wrapper'],
  },
};

export function systemPreset(system = DEFAULT_SYSTEM) {
  const preset = SYSTEM_PRESETS[system];
  if (!preset) throw new Error(`No world preset for system "${system}". Known systems: ${Object.keys(SYSTEM_PRESETS).join(', ')}.`);
  return { system, ...preset };
}

const description = (system) => `Shared e2e world for rune-goblin modules, built by npx foundry-test create-world --system ${system}. Rebuild it with --replace rather than editing it.`;

async function waitFor(what, fn, { timeout = 120_000, interval = 500, retry = () => true, alive } = {}) {
  const until = Date.now() + timeout;
  let last;
  while (Date.now() < until) {
    if (alive && !alive()) throw new Error(`Foundry exited while waiting for ${what}`);
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      if (!retry(error)) throw error;
      last = error;
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`Timed out after ${timeout / 1000}s waiting for ${what}${last ? `: ${last.message}` : ''}`);
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

async function post(base, route, body) {
  const res = await fetch(`${base}/${route}`, {
    method: 'POST',
    // Foundry refuses a POST whose Origin isn't its own.
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify(body),
    redirect: 'manual',
  });
  if (res.status >= 300 && res.status < 400) return { redirect: res.headers.get('location') };
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`POST /${route} ${body.action} answered HTTP ${res.status} with: ${text.slice(0, 300)}`);
  }
  if (json.error) throw new Error(`POST /${route} ${body.action}: ${json.error}`);
  return json;
}

function installedModules(modulesDir, wanted) {
  return wanted.filter((id) => existsSync(join(modulesDir, id, 'module.json')));
}

// Replacing a world the developer's own Foundry has open would pull its LevelDB out from under it.
function assertWorldClosed(dir) {
  let pids = '';
  try {
    pids = execFileSync('lsof', ['-t', '+D', dir], { encoding: 'utf8' }).trim();
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('lsof is needed to check that the world is not open in Foundry');
    if (error.status !== 1) throw new Error(`lsof could not check ${dir}: ${String(error.stderr || error.message).trim()}`);
  }
  if (pids) throw new Error(`${dir} is open in another process (pid ${pids.split('\n').join(', ')}). Return that Foundry to setup, then re-run.`);
}

function tail(path, lines = 30) {
  if (!existsSync(path)) return '(no Foundry log)';
  return readFileSync(path, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
}

async function stopFoundry(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGINT');
  const timer = new Promise((resolve) => setTimeout(() => resolve('timeout'), 30_000));
  if ((await Promise.race([exited, timer])) === 'timeout') {
    child.kill('SIGKILL');
    throw new Error('Foundry did not stop within 30s of SIGINT; killed it. The world copy may be incomplete, so nothing was copied.');
  }
}

async function enableModules(base, ids, log) {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ baseURL: base })).newPage();
    const gm = await joinAsFirstGm(page);
    log(`👤 joined as ${gm.name} (no password); adding a Player if there is none`);
    await page.evaluate(async (modules) => {
      const { game, CONST, User } = window;
      if (!game.users.some((u) => u.role === CONST.USER_ROLES.PLAYER)) await User.create({ name: 'Player', role: CONST.USER_ROLES.PLAYER });
      const config = { ...game.settings.get('core', 'moduleConfiguration') };
      for (const id of modules) config[id] = true;
      await game.settings.set('core', 'moduleConfiguration', config);
    }, ids);
    await page.reload();
    await waitForGameReady(page);
    const state = await page.evaluate((modules) => ({
      users: window.game.users.map((u) => `${u.name} (role ${u.role})`),
      build: window.game.release.build,
      system: `${window.game.system.id} ${window.game.system.version}`,
      inactive: modules.filter((id) => !window.game.modules.get(id)?.active),
    }), ids);
    if (state.inactive.length) throw new Error(`Modules still inactive after enabling them: ${state.inactive.join(', ')}`);
    return state;
  } finally {
    await browser.close();
  }
}

/**
 * Build a shared test world in a scratch Foundry and copy it into the real Data folder: the preset's
 * system, the Gamemaster Foundry creates and a Player (neither with a password), and every installed
 * preset module on.
 */
export async function createWorld({
  root = process.cwd(), env = process.env, home = homedir(), system = DEFAULT_SYSTEM, replace = false, log = console.log,
} = {}) {
  const preset = systemPreset(system);
  const { world } = preset;
  const port = foundryPort(env);
  const base = `http://127.0.0.1:${port}`;
  const foundryData = resolveFoundryData({ root, env, home });
  const target = join(foundryData, 'worlds', world);
  if (existsSync(target)) {
    if (!replace) throw new Error(`World "${world}" already exists at ${target}. Pass --replace to rebuild it.`);
    assertWorldClosed(target);
  }
  if (await portInUse(port)) throw new Error(`Port ${port} is in use. Stop whatever runs there, or set TEST_FOUNDRY_PORT.`);
  const app = findFoundryApp(env);

  const scratch = mkdtempSync(join(tmpdir(), 'foundry-test-world-'));
  const { dataDir } = prepareDataPath({ foundryData, testData: scratch, port, log });
  const systemNeeded = !existsSync(join(dataDir, 'systems', system, 'system.json'));
  const modules = installedModules(join(dataDir, 'modules'), preset.modules);
  const missing = preset.modules.filter((id) => !modules.includes(id));

  const logPath = join(scratch, 'foundry.log');
  const out = openSync(logPath, 'a');
  log(`\n🚀 starting a scratch Foundry from ${app} on port ${port}`);
  const child = spawn(process.execPath, ['main.js', `--dataPath=${scratch}`, `--port=${port}`, '--noupnp'], {
    cwd: app, stdio: ['ignore', out, out],
  });
  closeSync(out);
  const alive = () => child.exitCode === null && child.signalCode === null;
  let state;
  try {
    await waitFor('Foundry to answer', async () => (await fetch(`${base}/`, { redirect: 'manual' })).status > 0, { alive });
    if (systemNeeded) {
      log(`📥 installing ${system} from ${preset.manifest}`);
      await post(base, 'setup', { action: 'installPackage', type: 'system', id: system, manifest: preset.manifest });
    }
    // An install finishes after its request returns; createWorld fails until the system is registered.
    await waitFor(`${system} to install`, () => post(base, 'create', {
      action: 'createWorld', id: world, title: preset.title, system, description: description(system),
    }), { alive, retry: (error) => /does not seem to exist/.test(error.message) });
    log(`🌍 created world "${world}" (${system})`);
    await post(base, 'setup', { action: 'launchWorld', world });
    await waitForActiveWorld(base);
    state = await enableModules(base, modules, log);
    log(`🧩 enabled ${modules.join(', ')}`);
    await stopFoundry(child);
  } catch (error) {
    await stopFoundry(child);
    throw new Error(`${error.message}\nScratch data kept at ${scratch}. Foundry's log ends:\n${tail(logPath)}`);
  }

  cloneTree(join(dataDir, 'worlds', world), target, log);
  log(`📦 copied the world to ${target}`);
  if (systemNeeded) {
    cloneTree(join(dataDir, 'systems', system), join(foundryData, 'systems', system), log);
    log(`📦 copied ${system} to ${join(foundryData, 'systems')}`);
  }
  removePath(scratch);
  log(`\n✨ World "${world}" ready: Foundry build ${state.build}, ${state.system}, users ${state.users.join(', ')}.`);
  if (missing.length) log(`⚠️  Not installed, so left off: ${missing.join(', ')}. After installing, run: npx foundry-test create-world --system ${system} --replace`);
  return { world, target, modules, missing, ...state };
}
