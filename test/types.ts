import { defineFoundryConfig, expect, test } from '../index.js';

export default defineFoundryConfig({ use: { trace: 'on' } });

test.use({ ignoreErrors: [/ResizeObserver/] });

test('fixtures are typed', async ({ gmPage, playerPage, joinAs, moduleId }) => {
  const other = await joinAs('Player 2');
  const active: boolean = await gmPage.evaluate((id: string) => !!(window as any).game.modules.get(id).active, moduleId);
  expect(active).toBe(true);
  await expect(playerPage.locator('body')).toBeVisible();
  await other.close();
});
