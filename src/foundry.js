// Page helpers. Every page.evaluate body runs in the browser, so it reaches Foundry through window.

export async function waitForGameReady(page) {
  await page.waitForFunction(() => window.game?.ready === true, undefined, { timeout: 30_000 });
}

export async function waitForModuleActive(page, id) {
  await page.waitForFunction((moduleId) => !!window.game?.modules?.get(moduleId)?.active, id, { timeout: 60_000 });
}

/**
 * Turn on the modules that are off in the world, and every module they require, as Manage Modules
 * does, and reload. Answers the ids it turned on. A GM's page: module activation is the world setting core.moduleConfiguration.
 */
export async function ensureModulesActive(page, ids) {
  const wanted = await page.evaluate((list) => {
    const seen = new Set();
    const add = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const need of window.game.modules.get(id)?.relationships?.requires ?? []) {
        if ((need.type ?? 'module') === 'module') add(need.id);
      }
    };
    list.forEach(add);
    return [...seen];
  }, ids);
  const off = await page.evaluate((list) => list.filter((id) => !window.game.modules.get(id)?.active), wanted);
  if (!off.length) return off;
  const missing = await page.evaluate((list) => list.filter((id) => !window.game.modules.get(id)), off);
  if (missing.length) throw new Error(`Not installed in the test data path: ${missing.join(', ')}. Run: npx foundry-test setup`);
  await page.evaluate(async (list) => {
    const settings = window.game.settings;
    const current = settings.get('core', 'moduleConfiguration');
    await settings.set('core', 'moduleConfiguration', { ...current, ...Object.fromEntries(list.map((id) => [id, true])) });
  }, off);
  await page.reload();
  await waitForGameReady(page);
  const still = await page.evaluate((list) => list.filter((id) => !window.game.modules.get(id)?.active), off);
  if (still.length) {
    throw new Error(`${still.join(', ')} still inactive after enabling in core.moduleConfiguration. Open the test world once, enable it in Manage Modules, and re-run.`);
  }
  return off;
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
  // Foundry can go quiet before it builds game.users. A page that never gets there is reported below.
  await page.waitForFunction(() => window.game?.view && (window.game.view !== 'join' || window.game.users?.size > 0), null, { timeout: 30_000 }).catch(() => {});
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

const ASSISTANT = 3;
const GAMEMASTER = 4;

export const ASSISTANT_NAME = 'Assistant';

/** The world's Assistant GM: the user an agent joins as beside a person who holds the Gamemaster. */
export const findAssistant = (users) => users.find((u) => u.role === ASSISTANT) ?? null;

/**
 * Join as the world's Assistant GM. Foundry routes work for "the active GM" to the highest role
 * online, so the Gamemaster's client keeps it while both are in the world.
 */
export async function joinAsAssistant(page) {
  const { world, users } = await readJoinScreen(page);
  const assistant = findAssistant(users);
  if (!assistant) throw new Error(`World "${world}" has no Assistant GM user. Run: npx foundry-test open, which adds one.`);
  return submitJoin(page, assistant);
}

/** From a Gamemaster's page: add the Player and the Assistant GM the world lacks. */
export async function addMissingUsers(page, assistantName = ASSISTANT_NAME) {
  await page.evaluate(async (name) => {
    const { game, CONST, User } = window;
    const has = (role) => game.users.some((u) => u.role === role);
    if (!has(CONST.USER_ROLES.PLAYER)) await User.create({ name: 'Player', role: CONST.USER_ROLES.PLAYER });
    if (!has(CONST.USER_ROLES.ASSISTANT)) await User.create({ name, role: CONST.USER_ROLES.ASSISTANT });
  }, assistantName);
}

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
