import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNoInstance } from './instance.js';

const REPO = 'rune-goblin/foundry-test';
const REMOTES = [`ssh://git@github.com/${REPO}.git`, `https://github.com/${REPO}.git`];
const DAY = 24 * 60 * 60 * 1000;
const cachePath = () => join(homedir(), '.cache', 'foundry-test', 'latest.json');

const parse = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number) ?? null;

/** Below 0 when `a` is the older version, above 0 when it is the newer. */
export function compareVersions(a, b) {
  const [left, right] = [parse(a), parse(b)];
  if (!left || !right) throw new Error(`Not a release version: ${left ? b : a}`);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
}

export function newestTag(lsRemote) {
  const tags = [...lsRemote.matchAll(/refs\/tags\/(\S+)$/gm)].map((m) => m[1]).filter(parse);
  return tags.sort(compareVersions).at(-1) ?? null;
}

const lsRemote = (remote, timeout) =>
  new Promise((resolve, reject) => {
    // Without these, git or ssh can stop to ask for a password.
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes' };
    execFile('git', ['ls-remote', '--tags', '--refs', remote], { env, timeout }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });

/** The newest release tag on GitHub, over ssh or https, whichever this machine can read. */
export async function fetchLatest({ timeout = 15_000 } = {}) {
  const found = newestTag(await Promise.any(REMOTES.map((remote) => lsRemote(remote, timeout))));
  if (!found) throw new Error('it has no release tags');
  return found;
}

const packageVersion = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
export const installedVersion = () => packageVersion(fileURLToPath(new URL('..', import.meta.url)));

function readCache(path) {
  try {
    const { checkedAt, latest } = JSON.parse(readFileSync(path, 'utf8'));
    return { checkedAt: Number(checkedAt) || 0, latest: typeof latest === 'string' && parse(latest) ? latest : null };
  } catch {
    return { checkedAt: 0, latest: null };
  }
}

function writeCache(path, entry) {
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(entry));
  } catch {
    // A home that cannot be written to costs a check per start.
  }
}

/** The line to print when a newer release is out, or null. Asks GitHub once a day, never in CI, and never throws. */
export async function upgradeNotice({ installed = installedVersion(), cache = cachePath(), now = Date.now(), env = process.env, fetch = () => fetchLatest({ timeout: 3000 }) } = {}) {
  if (env.CI) return null;
  let { checkedAt, latest } = readCache(cache);
  if (now - checkedAt >= DAY) {
    latest = await fetch().catch(() => latest);
    // A failure counts as the day's check, so working offline waits once.
    writeCache(cache, { checkedAt: now, latest });
  }
  if (!latest || compareVersions(installed, latest) >= 0) return null;
  return `⬆️  foundry-test ${installed} is installed and ${latest} is out. Run: npx foundry-test upgrade`;
}

/** The changelog's entries after `from`, up to and including `to`. */
export function changesBetween(changelog, from, to) {
  return changelog
    .split(/^(?=## )/m)
    .filter((entry) => {
      const version = /^## (\S+)/.exec(entry)?.[1];
      return version && parse(version) && compareVersions(version, from) > 0 && compareVersions(version, to) <= 0;
    })
    .join('')
    .trim();
}

// package.json and the lockfile stay as they are, so a new release needs no commit in the modules.
const npmInstall = (root, spec) => {
  const { status, error } = spawnSync('npm', ['install', '--no-save', '--no-audit', '--no-fund', spec], { cwd: root, stdio: 'inherit' });
  if (error || status !== 0) throw new Error(`npm could not install ${spec}${error ? `: ${error.message}` : ''}`);
};

/** Install the newest release in the repo, and return the versions and the changelog between them. */
export async function upgrade({ root = process.cwd(), fetch = fetchLatest, install = npmInstall, cache = cachePath(), now = Date.now() } = {}) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const spec = manifest.devDependencies?.['foundry-test'] ?? manifest.dependencies?.['foundry-test'];
  if (!spec) throw new Error(`${join(root, 'package.json')} does not depend on foundry-test`);
  if (spec.split('#')[0] !== `github:${REPO}`) throw new Error(`foundry-test is set to "${spec}". Set it to github:${REPO} to use upgrade`);

  const latest = await fetch().catch((error) => {
    throw new Error(`Could not read foundry-test's releases from GitHub: ${(error.errors?.[0] ?? error).message}`);
  });
  writeCache(cache, { checkedAt: now, latest });

  const dir = join(root, 'node_modules', 'foundry-test');
  const from = packageVersion(dir);
  if (compareVersions(from, latest) >= 0) return { from, to: from, changes: '' };

  assertNoInstance(root);
  install(root, `github:${REPO}#${latest}`);
  const to = packageVersion(dir);
  if (to !== latest) throw new Error(`npm finished, but foundry-test ${to} is installed instead of ${latest}`);
  return { from, to, changes: changesBetween(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8'), from, to) };
}

/** upgrade() ahead of a test run: when it cannot, the tests run on the installed release, and the line says why. */
export async function upgradeForTests(options) {
  try {
    const { from, to } = await upgrade(options);
    return from === to ? `foundry-test ${to} is the newest release.` : `foundry-test ${from} → ${to}`;
  } catch (error) {
    return `⚠️  The tests run on the installed foundry-test. ${error.message}`;
  }
}
