// Page helpers. Every page.evaluate body runs in the browser, so it reaches Foundry through window.

export async function waitForGameReady(page) {
  await page.waitForFunction(() => window.game?.ready === true, undefined, { timeout: 30_000 });
}

export async function waitForModuleActive(page, id) {
  await page.waitForFunction((moduleId) => !!window.game?.modules?.get(moduleId)?.active, id, { timeout: 60_000 });
}

/**
 * Wait until Foundry reports a world active and ready, and return its /api/status. /join answers
 * while a launch is still loading, before the screen lists any users.
 */
export async function waitForActiveWorld(baseURL, { timeout = 180_000 } = {}) {
  const until = Date.now() + timeout;
  let status = null;
  while (Date.now() < until) {
    status = await (await fetch(new URL('/api/status', baseURL))).json();
    if (status.active) return status;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    `No world became active at ${baseURL} within ${timeout / 1000}s (last /api/status: ${JSON.stringify(status)}). ` +
      `The world may need migration: launch it once in your desktop Foundry, then re-run.`,
  );
}

/** The /join screen's state: the active world and its users. */
export async function readJoinScreen(page) {
  await page.goto('/join');
  await page.waitForLoadState('networkidle');
  const state = await page.evaluate(() => {
    const g = window.game;
    return {
      view: g?.view ?? null,
      world: g?.world?.id ?? null,
      users: Array.from(g?.users?.values?.() ?? []).map((u) => ({ id: u.id, name: u.name, role: u.role })),
    };
  });
  // Foundry bounced us to /setup: the usual cause is a world that needs migration, which --world won't launch.
  if (state.view !== 'join' || !state.world) {
    throw new Error(
      `No active world at this port (Foundry view: "${state.view}"). The world likely needs migration: ` +
        `launch it once in your desktop Foundry to migrate it, then re-run. Or set TEST_WORLD to a world already on this build.`,
    );
  }
  return state;
}

/** Log this page in as a user, by id or name, from the /join screen. */
export async function joinWorld(page, user, password = '') {
  const { world, users } = await readJoinScreen(page);
  const match = users.find((u) => u.id === user || u.name === user);
  if (!match) {
    throw new Error(`World "${world}" has no user "${user}". Users: ${users.map((u) => u.name).join(', ')}`);
  }
  return submitJoin(page, match, password);
}

async function submitJoin(page, user, password = '') {
  await page.selectOption('#join-game-form select[name="userId"]', user.id);
  if (password) await page.fill('#join-game-form input[name="password"]', password);
  await Promise.all([page.waitForURL(/\/game\b/, { timeout: 30_000 }), page.click('#join-game-form button[name="join"]')]);
  await waitForGameReady(page);
  return user;
}

const GAMEMASTER = 4;

/** Join as the world's first Gamemaster. The test world's users have no passwords. */
export async function joinAsFirstGm(page) {
  const { world, users } = await readJoinScreen(page);
  const gm = users.find((u) => u.role >= GAMEMASTER);
  if (!gm) throw new Error(`World "${world}" has no Gamemaster user`);
  return submitJoin(page, gm);
}

/** Join as the world's first user below Assistant GM (a player). */
export async function joinAsFirstPlayer(page) {
  const { world, users } = await readJoinScreen(page);
  const player = users.find((u) => u.role >= 1 && u.role <= 2);
  if (!player) throw new Error(`World "${world}" has no Player or Trusted Player user`);
  return submitJoin(page, player);
}

// Foundry's permanent warning toasts cover the top of the screen and intercept clicks.
export async function hideNotifications(page) {
  await page.addStyleTag({ content: '#notifications { display: none !important; }' });
}
