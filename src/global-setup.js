import { chromium } from '@playwright/test';
import { moduleId as readModuleId, testSystem, testWorld } from './env.js';
import { joinAsFirstGm, waitForGameReady } from './foundry.js';

/**
 * Join the launched world as GM and make sure the module is enabled before any spec runs.
 * Module activation is a per-world setting, so on first run this flips core.moduleConfiguration
 * and reloads, as Manage Modules does. The change persists in the cloned world.
 */
export default async function globalSetup(config) {
  const baseURL = config.projects[0]?.use?.baseURL;
  if (!baseURL) throw new Error('foundry-test global setup needs use.baseURL; build the config with defineFoundryConfig()');
  const id = readModuleId();
  const expectedWorld = testWorld();
  const expectedSystem = testSystem();

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } });
    const isActive = () => page.evaluate((moduleId) => !!window.game?.modules?.get(moduleId)?.active, id);

    await joinAsFirstGm(page);

    // reuseExistingServer means a stray Foundry on the port gets reused: fail rather than test it.
    const found = await page.evaluate(() => ({
      world: window.game?.world?.id ?? null,
      system: window.game?.system?.id ?? null,
      build: window.game?.release?.build ?? null,
    }));
    if (found.world !== expectedWorld) {
      throw new Error(
        `Connected to world "${found.world}" but TEST_WORLD is "${expectedWorld}". A stray Foundry is being reused: ` +
          `stop it (lsof -ti:${new URL(baseURL).port} | xargs kill) and re-run, or set TEST_WORLD to match.`,
      );
    }
    if (expectedSystem && found.system !== expectedSystem) {
      throw new Error(`World "${found.world}" runs system "${found.system}", but TEST_SYSTEM is "${expectedSystem}".`);
    }

    if (!(await isActive())) {
      console.log(`[e2e] ${id} is not enabled in "${found.world}"; enabling it and reloading`);
      await page.evaluate(async (moduleId) => {
        const settings = window.game.settings;
        const current = settings.get('core', 'moduleConfiguration');
        await settings.set('core', 'moduleConfiguration', { ...current, [moduleId]: true });
      }, id);
      await page.reload();
      await waitForGameReady(page);
      if (!(await isActive())) {
        throw new Error(
          `${id} is still inactive after enabling it in core.moduleConfiguration. ` +
            `Open the test world once, enable the module in Manage Modules, and re-run.`,
        );
      }
    }

    const version = await page.evaluate((moduleId) => window.game.modules.get(moduleId).version, id);
    console.log(
      `[e2e] Foundry build ${found.build}, world "${found.world}" (system ${found.system}), ${id} ${version} active.`,
    );
  } finally {
    await browser.close();
  }
}
