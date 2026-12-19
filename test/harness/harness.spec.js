import { test, expect } from '../../index.js';

test('gmPage joins as the first Gamemaster with the module active', async ({ gmPage, moduleId }) => {
  expect(moduleId).toBe('demo-module');
  expect(await gmPage.evaluate(() => window.game.userId)).toBe('gm0001');
  expect(await gmPage.evaluate(() => window.game.modules.get('demo-module').active)).toBe(true);
  await expect(gmPage.locator('#notifications')).toBeHidden();
});

test('playerPage joins as the first player', async ({ playerPage }) => {
  expect(await playerPage.evaluate(() => window.game.userId)).toBe('pl0001');
});

test('joinAs joins by name', async ({ joinAs }) => {
  const page = await joinAs('Player 2');
  expect(await page.evaluate(() => window.game.userId)).toBe('pl0002');
});

test('a panel opens', async ({ gmPage }) => {
  await gmPage.evaluate(() => window.openPanel());
  await expect(gmPage.locator('#demo-panel')).toBeVisible();
});

test('a console error from the module fails the test', async ({ gmPage }) => {
  test.fail();
  await gmPage.evaluate(() => window.moduleError());
  await gmPage.waitForTimeout(200);
});

test('an uncaught page error fails the test', async ({ gmPage }) => {
  test.fail();
  await gmPage.evaluate(() => setTimeout(() => { throw new Error('boom'); }));
  await gmPage.waitForTimeout(200);
});

test('a console error from another module passes', async ({ gmPage }) => {
  await gmPage.evaluate(() => window.otherError());
  await gmPage.waitForTimeout(200);
});

test.describe('ignoreErrors', () => {
  test.use({ ignoreErrors: [/something failed/] });

  test('lets a listed error through', async ({ gmPage }) => {
    await gmPage.evaluate(() => window.moduleError());
    await gmPage.waitForTimeout(200);
  });
});
