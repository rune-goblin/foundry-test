import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const MODULE = fileURLToPath(new URL('../../module/', import.meta.url));
// What Slow Doors 2.0.1 shipped: these two rules squeezed the newer panel's menu.
const OLDER = '.gt-item { display: grid; grid-template-columns: 1.7rem 1fr; } .gt-picker { display: grid; }';
const TYPES = { js: 'text/javascript', css: 'text/css' };

test("the panel wears its own copy's stylesheet, whatever another module's manifest loads", async ({ page }) => {
  await page.route('http://panel.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    const [, owner, file] = pathname.match(/^\/prefix\/modules\/([^/]+)\/(.+)$/) ?? [];
    if (!owner) {
      return route.fulfill({ contentType: 'text/html', body: `<style>@layer modules;</style><style>
        @import "modules/older/checks/panel/styles/guided-test.css" layer(modules);
        @import "modules/other/styles/other.css" layer(modules);
        </style><style>.plain { color: red; }</style>
        <div class="gt-panel"><li class="gt-item"><button class="gt-show">Check</button></li></div><p class="other">Other</p>` });
    }
    const body = owner === 'older' ? OLDER : owner === 'other' ? '.other { color: rgb(1, 2, 3); }' : readFileSync(MODULE + file);
    return route.fulfill({ contentType: TYPES[file.split('.').pop()], body });
  });
  await page.goto('http://panel.test/prefix/game');
  const item = page.locator('.gt-item');
  await expect(item).toHaveCSS('display', 'grid');
  await page.evaluate(async () => (await import('/prefix/modules/newer/scripts/look.js')).useOwnStylesheet());
  await expect(item).toHaveCSS('display', 'list-item');
  await expect(page.locator('.gt-show')).toHaveCSS('display', 'grid');
  await expect(page.locator('.other')).toHaveCSS('color', 'rgb(1, 2, 3)');
  expect(await page.evaluate(() => document.querySelector('head style:last-of-type').textContent)).toMatch(/^@import "modules\/newer\/styles\/guided-test\.css\?/);
});
