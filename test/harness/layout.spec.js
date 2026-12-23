import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const CSS = readFileSync(new URL('../../module/styles/guided-test.css', import.meta.url), 'utf8');

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test('opening a section moves nothing above it, and its scrollbar squeezes nothing', async ({ page }) => {
  // Classic scrollbars take room; macOS hides that behind overlay ones.
  await page.setContent(`<style>* { box-sizing: border-box; } ${CSS} .gt-main { scrollbar-color: auto !important; } .gt-main::-webkit-scrollbar { width: 11px; }</style>
    <div style="width: 520px; height: 400px"><div class="gt-panel"><div class="gt-main"><div class="gt-card"><div class="gt-summary">Counts</div></div>
    <details class="gt-fold"><summary>More</summary><div style="height: 600px">Rows</div></details></div></div></div>`);
  const boxes = () => page.evaluate(() => ['.gt-card', 'summary'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  const bar = () => page.evaluate(() => { const main = document.querySelector('.gt-main'); return [main.offsetWidth - main.clientWidth, main.scrollWidth - main.clientWidth]; });
  const shut = await boxes();
  expect(await bar()).toEqual([0, 0]);
  await page.locator('summary').click();
  expect(await bar()).toEqual([11, 0]);
  expect(await boxes()).toEqual(shut);
});
