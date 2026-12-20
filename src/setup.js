// systems/modules/worlds are CLONED, not symlinked. A running Foundry takes an exclusive LevelDB
// lock on every world db and every compendium pack it can see, so two instances sharing those
// directories cannot both boot. On APFS (and btrfs/xfs) the clones are copy-on-write.
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { foundryPort, moduleId, testWorld } from './env.js';
import { GUIDED_TEST_DIR, GUIDED_TEST_ID } from './guided.js';

export function testDataPath(root = process.cwd()) {
  return join(root, 'test', 'foundry-data');
}

function readDevPaths(root) {
  const path = join(root, '.dev-paths.json');
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${error.message}`);
  }
}

export function resolveFoundryData({ root = process.cwd(), env = process.env, home = homedir() } = {}) {
  const candidates = [
    env.FOUNDRY_DATA,
    readDevPaths(root).foundryData,
    join(home, 'Library', 'Application Support', 'FoundryVTT-v14', 'Data'),
    join(home, 'Library', 'Application Support', 'FoundryVTT', 'Data'),
    join(home, '.local', 'share', 'FoundryVTT', 'Data'),
    join(home, 'FoundryVTT', 'Data'),
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(
      `Could not find a Foundry Data folder to mirror. Set FOUNDRY_DATA. Looked in:\n${candidates.map((p) => `  - ${p}`).join('\n')}`,
    );
  }
  return found;
}

function cloneArgs() {
  if (process.platform === 'darwin') return ['-c', '-R', '-p'];
  if (process.platform === 'linux') return ['--reflink=auto', '-R', '-p'];
  return ['-R', '-p'];
}

// A recursive delete must never follow a link out of the isolated tree.
export function removePath(path) {
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st) return;
  if (st.isSymbolicLink()) unlinkSync(path);
  else rmSync(path, { recursive: true, force: true });
}

// Stage into a sibling, then swap, so an interrupted clone can't leave a half-filled tree that
// later boots treat as complete.
export function cloneTree(src, dest, log = console.log) {
  const staging = `${dest}.staging`;
  removePath(staging);
  try {
    execFileSync('cp', [...cloneArgs(), src, staging], { stdio: 'pipe' });
  } catch (error) {
    log(`   copy-on-write clone of ${src} failed (${String(error.stderr || error.message).trim()}); copying instead`);
    removePath(staging);
    execFileSync('cp', ['-R', '-p', src, staging], { stdio: 'pipe' });
  }
  removePath(dest);
  renameSync(staging, dest);
}

function humanSize(dir) {
  try {
    return execFileSync('du', ['-sh', dir], { encoding: 'utf8' }).split('\t')[0].trim();
  } catch (error) {
    return `size unknown (du: ${String(error.stderr || error.message).trim()})`;
  }
}

const NEVER_LINKED = new Set(['.git', 'test', 'packs']);

/**
 * Rebuild `dest` as a folder of links to each top-level entry of `source`, with `packs` cloned:
 * code edits in the repo stay live in the harness, and the test Foundry never locks the repo's
 * LevelDB packs (which would block a pack build and the developer's own Foundry). Entries that
 * are links themselves stay out: they lead outside the repo (a template's `_foundry-data` leads
 * to the real Data folder).
 */
export function linkModule(source, dest, log = console.log) {
  removePath(dest);
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const name = entry.name;
    if (NEVER_LINKED.has(name) || entry.isSymbolicLink()) continue;
    symlinkSync(join(source, name), join(dest, name));
  }
  const packs = join(source, 'packs');
  if (existsSync(packs)) {
    cloneTree(packs, join(dest, 'packs'), log);
    log(`   📦 ${dest.split('/').pop()}/packs cloned from ${packs}`);
  }
}

// Dev checkouts show up in the real modules folder as a symlink to a repo, or (template
// scaffolds) as a folder whose `packs` links into a repo. Both would share LevelDB packs.
function isolateDevModules(modulesDir, log) {
  for (const entry of readdirSync(modulesDir, { withFileTypes: true })) {
    const path = join(modulesDir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = resolve(modulesDir, readlinkSync(path));
      if (!existsSync(target) || !statSync(target).isDirectory()) {
        unlinkSync(path);
        log(`   ✂️  ${entry.name} — dangling link dropped (→ ${target})`);
        continue;
      }
      linkModule(target, path, log);
      log(`   🔗 ${entry.name} linked from ${target}`);
      continue;
    }
    if (!entry.isDirectory()) continue;
    const packs = join(path, 'packs');
    if (!lstatSync(packs, { throwIfNoEntry: false })?.isSymbolicLink()) continue;
    const target = resolve(path, readlinkSync(packs));
    unlinkSync(packs);
    if (!existsSync(target)) {
      log(`   ✂️  ${entry.name}/packs — dangling link dropped (repo not built?)`);
      continue;
    }
    cloneTree(target, packs, log);
    log(`   📦 ${entry.name}/packs cloned (was → ${target})`);
  }
}

function writeConfig(configDir, testData, port, configSource, log) {
  const licenseSrc = join(configSource, 'license.json');
  if (!existsSync(licenseSrc)) {
    throw new Error(`license.json not found at ${licenseSrc}. The test Foundry cannot boot without a licence.`);
  }
  copyFileSync(licenseSrc, join(configDir, 'license.json'));
  log('📋 copied license.json');

  // A lingering admin.txt would reinstate an admin password we can't recover.
  removePath(join(configDir, 'admin.txt'));

  const options = {
    dataPath: `${testData}/`,
    port,
    upnp: false,
    hostname: null,
    routePrefix: null,
    sslCert: null,
    sslKey: null,
    proxyPort: null,
    proxySSL: false,
    updateChannel: 'stable',
    language: 'en.core',
    world: null,
    telemetry: false,
  };
  writeFileSync(join(configDir, 'options.json'), `${JSON.stringify(options, null, 2)}\n`);
  log(`✅ wrote Config/options.json (port ${port}, upnp off)`);
}

function cloneWorld(foundryData, worldsDir, world, resetWorld, log) {
  const dest = join(worldsDir, world);
  if (resetWorld) removePath(dest);
  if (existsSync(dest)) {
    log(`🌍 world "${world}" already cloned; left as is (--reset-world to refresh)`);
    return;
  }
  const src = join(foundryData, 'worlds', world);
  if (!existsSync(src)) {
    const worlds = join(foundryData, 'worlds');
    const available = existsSync(worlds)
      ? readdirSync(worlds).filter((n) => existsSync(join(worlds, n, 'world.json')))
      : [];
    throw new Error(`World "${world}" not found at ${src}. Set TEST_WORLD to one of: ${available.join(', ') || '(none installed)'}`);
  }
  cloneTree(src, dest, log);
  log(`🌍 cloned world "${world}" (${humanSize(dest)})`);
}

/**
 * Build a Foundry data path at `testData` from the real one: Config with the licence and no admin
 * password, systems and modules cloned, dev modules isolated. Worlds are left to the caller.
 */
export function prepareDataPath({ foundryData, testData, port, log = console.log }) {
  const configSource = join(dirname(foundryData), 'Config');
  log(`📁 Data source:   ${foundryData}`);
  log(`📁 Config source: ${configSource}\n`);

  const configDir = join(testData, 'Config');
  const dataDir = join(testData, 'Data');
  mkdirSync(configDir, { recursive: true });
  mkdirSync(join(dataDir, 'assets'), { recursive: true });
  mkdirSync(join(testData, 'Logs'), { recursive: true });

  writeConfig(configDir, testData, port, configSource, log);

  // Refreshed every run: a stale clone would test against an old system or sibling module.
  for (const name of ['systems', 'modules']) {
    const src = join(foundryData, name);
    const dest = join(dataDir, name);
    if (!existsSync(src)) {
      mkdirSync(dest, { recursive: true });
      log(`🧬 ${name}: none in ${foundryData}`);
      continue;
    }
    const started = process.hrtime.bigint();
    cloneTree(src, dest, log);
    const secs = Number(process.hrtime.bigint() - started) / 1e9;
    log(`🧬 cloned ${name} (${humanSize(dest)}) in ${secs.toFixed(1)}s`);
  }
  isolateDevModules(join(dataDir, 'modules'), log);
  return { dataDir };
}

export function setupTestData({
  root = process.cwd(), env = process.env, home = homedir(), resetWorld = false, log = console.log,
} = {}) {
  const id = moduleId(root);
  const testData = testDataPath(root);
  const port = foundryPort(env);
  const world = testWorld(env);
  const foundryData = resolveFoundryData({ root, env, home });
  const { dataDir } = prepareDataPath({ foundryData, testData, port, log });

  const modulesDir = join(dataDir, 'modules');
  linkModule(root, join(modulesDir, id), log);
  log(`🔗 ${id} (module under test) linked from ${root}`);
  if (id !== GUIDED_TEST_ID) {
    linkModule(GUIDED_TEST_DIR, join(modulesDir, GUIDED_TEST_ID), log);
    log(`🔗 ${GUIDED_TEST_ID} (the checks panel for guided tests) linked from ${GUIDED_TEST_DIR}`);
  }

  // Not refreshed: the world keeps the module-enabled setting global setup writes.
  const worldsDir = join(dataDir, 'worlds');
  // Older template harnesses symlinked worlds/ at the real one; cloning into that would test the real world.
  if (lstatSync(worldsDir, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(worldsDir);
  mkdirSync(worldsDir, { recursive: true });
  cloneWorld(foundryData, worldsDir, world, resetWorld, log);

  log(`\n✨ Test data ready at ${testData}`);
  return { testData, port, world, moduleId: id };
}
