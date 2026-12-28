import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { changesBetween, compareVersions, newestTag, upgrade, upgradeForTests, upgradeNotice } from '../src/upgrade.js';

const temp = () => mkdtempSync(join(tmpdir(), 'ft-upgrade-'));
const DAY = 24 * 60 * 60 * 1000;
const CHANGELOG = '# Changelog\n\n## 0.13.1\n- Joins.\n\n## 0.13.0\n- Stops.\n\n## 0.12.3\n- Worlds.\n';

describe('versions', () => {
  it('compares by number', () => {
    expect(compareVersions('0.9.0', '0.13.1')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '0.13.1')).toBeGreaterThan(0);
    expect(compareVersions('0.13.1', '0.13.1')).toBe(0);
  });

  it('finds the newest release among the tags, and skips the others', () => {
    expect(newestTag('a\trefs/tags/0.9.0\nb\trefs/tags/0.13.1\nc\trefs/tags/0.12.3\nd\trefs/tags/1.0.0-beta\n')).toBe('0.13.1');
    expect(newestTag('')).toBeNull();
  });
});

describe('upgradeNotice', () => {
  const ask = (options) => upgradeNotice({ installed: '0.12.3', now: 10 * DAY, env: {}, ...options });

  it('names both versions and the command', async () => {
    const line = await ask({ cache: join(temp(), 'a', 'latest.json'), fetch: async () => '0.13.1' });
    expect(line).toContain('0.12.3 is installed and 0.13.1 is out');
    expect(line).toContain('npx foundry-test upgrade');
  });

  it('says nothing on the newest release', async () => {
    expect(await ask({ installed: '0.13.1', cache: join(temp(), 'latest.json'), fetch: async () => '0.13.1' })).toBeNull();
  });

  it('asks once a day and repeats the answer until then', async () => {
    const cache = join(temp(), 'latest.json');
    const fetch = vi.fn(async () => '0.13.1');
    await ask({ cache, fetch });
    expect(await ask({ cache, fetch, now: 11 * DAY - 1 })).toContain('0.13.1');
    expect(fetch).toHaveBeenCalledTimes(1);
    await ask({ cache, fetch, now: 11 * DAY });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('is quiet offline, and waits for the network once a day', async () => {
    const cache = join(temp(), 'latest.json');
    const fetch = vi.fn(async () => { throw new Error('offline'); });
    expect(await ask({ cache, fetch })).toBeNull();
    expect(await ask({ cache, fetch })).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the last known release when a later check fails', async () => {
    const cache = join(temp(), 'latest.json');
    await ask({ cache, fetch: async () => '0.13.1' });
    expect(await ask({ cache, now: 12 * DAY, fetch: async () => { throw new Error('offline'); } })).toContain('0.13.1');
  });

  it('never asks in CI', async () => {
    const fetch = vi.fn();
    expect(await ask({ env: { CI: '1' }, cache: join(temp(), 'latest.json'), fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('survives a broken cache file', async () => {
    const cache = join(temp(), 'latest.json');
    writeFileSync(cache, '{');
    expect(await ask({ cache, fetch: async () => '0.13.1' })).toContain('0.13.1');
  });
});

describe('upgrade', () => {
  const place = (root, version) => {
    const dir = join(root, 'node_modules', 'foundry-test');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version }));
    writeFileSync(join(dir, 'CHANGELOG.md'), CHANGELOG);
  };
  const repo = (spec, installed) => {
    const root = temp();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { 'foundry-test': spec } }));
    if (installed) place(root, installed);
    return root;
  };
  const run = (root, options) => upgrade({ root, cache: join(root, 'latest.json'), fetch: async () => '0.13.1', install: () => place(root, '0.13.1'), ...options });

  it('installs the newest release by its tag and returns the changes since', async () => {
    const root = repo('github:rune-goblin/foundry-test', '0.12.3');
    const install = vi.fn(() => place(root, '0.13.1'));
    const result = await run(root, { install });
    expect(install).toHaveBeenCalledWith(root, 'github:rune-goblin/foundry-test#0.13.1');
    expect(result).toEqual({ from: '0.12.3', to: '0.13.1', changes: '## 0.13.1\n- Joins.\n\n## 0.13.0\n- Stops.' });
    expect(JSON.parse(readFileSync(join(root, 'latest.json'), 'utf8')).latest).toBe('0.13.1');
  });

  it('leaves a current repo alone', async () => {
    const install = vi.fn();
    expect(await run(repo('github:rune-goblin/foundry-test', '0.13.1'), { install })).toMatchObject({ from: '0.13.1', to: '0.13.1' });
    expect(install).not.toHaveBeenCalled();
  });

  it('takes a dependency with a tag too', async () => {
    expect(await run(repo('github:rune-goblin/foundry-test#0.13.1', '0.12.3'))).toMatchObject({ from: '0.12.3', to: '0.13.1' });
  });

  it('refuses a dependency from elsewhere', async () => {
    await expect(run(repo('file:../foundry-test'))).rejects.toThrow('Set it to github:rune-goblin/foundry-test');
  });

  it('refuses while a test Foundry runs from the installed copy', async () => {
    const root = repo('github:rune-goblin/foundry-test#0.12.3', '0.12.3');
    mkdirSync(join(root, 'test', 'foundry-data'), { recursive: true });
    writeFileSync(join(root, 'test', 'foundry-data', 'foundry-test-instance.json'), JSON.stringify({ pid: process.pid, port: 1, world: 'w', command: 'start', startedAt: new Date().toISOString() }));
    const install = vi.fn();
    await expect(run(root, { install })).rejects.toThrow();
    expect(install).not.toHaveBeenCalled();
  });

  it('says so when GitHub cannot be read', async () => {
    await expect(run(repo('github:rune-goblin/foundry-test#0.12.3', '0.12.3'), { fetch: async () => { throw new Error('offline'); } })).rejects.toThrow('releases from GitHub: offline');
  });
});

describe('upgradeForTests', () => {
  it('goes on with the installed release and says why', async () => {
    const root = temp();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { 'foundry-test': 'github:rune-goblin/foundry-test' } }));
    const line = await upgradeForTests({ root, cache: join(root, 'latest.json'), fetch: async () => { throw new Error('offline'); } });
    expect(line).toContain('run on the installed foundry-test');
    expect(line).toContain('offline');
  });
});

it('changesBetween takes no entry the repo already had', () => {
  expect(changesBetween(CHANGELOG, '0.13.1', '0.13.1')).toBe('');
});
