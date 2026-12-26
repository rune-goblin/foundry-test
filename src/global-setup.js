import { chromium } from '@playwright/test';
import { moduleId as readModuleId, testSystem, testWorld } from './env.js';
import { ensureModulesActive, joinAsFirstGm, waitForActiveWorld } from './foundry.js';
import { GUIDED_TEST_ID } from './guided.js';
import { upgradeNotice } from './upgrade.js';

/**
 * Join the launched world as GM and make sure the module, and guided-test beside it, are enabled
 * before any spec runs. Module activation is a per-world setting, so on first run this flips
 * core.moduleConfiguration and reloads, as Manage Modules does. The change persists in the cloned world.
 */
export default async function globalSetup(config) {
  const baseURL = config.projects[0]?.use?.baseURL;
  if (!baseURL) throw new Error('foundry-test global setup needs use.baseURL; build the config with defineFoundryConfig()');
  const id = readModuleId();
  const expectedWorld = testWorld();
  const expectedSystem = testSystem();

  // Playwright hides what `foundry-test start` prints.
  const notice = await upgradeNotice();
  if (notice) console.log(notice);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } });

    // reuseExistingServer means a stray Foundry on the port gets reused: fail rather than test it.
    const found = await waitForActiveWorld(baseURL);
    if (found.world !== expectedWorld) {
      throw new Error(
        `Connected to world "${found.world}" but TEST_WORLD is "${expectedWorld}". A stray Foundry is being reused: ` +
          `stop it (lsof -ti:${new URL(baseURL).port} | xargs kill) and re-run, or set TEST_WORLD to match.`,
      );
    }
    if (expectedSystem && found.system !== expectedSystem) {
      throw new Error(`World "${found.world}" runs system "${found.system}", but TEST_SYSTEM is "${expectedSystem}".`);
    }

    await joinAsFirstGm(page);
    const build = await page.evaluate(() => window.game.release.build);

    const turnedOn = await ensureModulesActive(page, [id, GUIDED_TEST_ID]);
    if (turnedOn.length) console.log(`[e2e] turned on ${turnedOn.join(', ')} in "${found.world}"`);

    const version = await page.evaluate((moduleId) => window.game.modules.get(moduleId).version, id);
    console.log(
      `[e2e] Foundry build ${build}, world "${found.world}" (system ${found.system}), ${id} ${version} active.`,
    );
  } finally {
    await browser.close();
  }
}
