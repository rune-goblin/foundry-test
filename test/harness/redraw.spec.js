import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const SOURCE = readFileSync(new URL('../../module/scripts/redraw.js', import.meta.url), 'utf8').replace('export function redraw', 'window.redraw = function redraw');

async function redrawn(page, from, to) {
  await page.setContent(`<main>${from}</main>`);
  await page.addScriptTag({ content: SOURCE });
  return page.evaluate((html) => {
    const main = document.querySelector('main');
    const before = [...main.querySelectorAll('*')];
    const next = Object.assign(document.createElement('main'), { innerHTML: html }).firstElementChild;
    window.redraw(main.firstElementChild, next);
    return { html: main.innerHTML, kept: before.filter((node) => main.contains(node)).length, of: before.length };
  }, to);
}

test('a redraw changes a label and an attribute, and keeps every element', async ({ page }) => {
  const to = '<div class="b"><button>Shut</button><pre>Open</pre></div>';
  expect(await redrawn(page, '<div class="a"><button>Open</button><pre hidden=""></pre></div>', to)).toEqual({ html: to, kept: 3, of: 3 });
});

test('a redraw replaces what was made for something else', async ({ page }) => {
  const to = '<div><p data-key="2">Same</p><i>Kept</i></div>';
  expect(await redrawn(page, '<div><p data-key="1">Same</p><i>Kept</i></div>', to)).toEqual({ html: to, kept: 2, of: 3 });
});

test('a redraw leaves an open details element open', async ({ page }) => {
  const from = '<div><details open=""><summary>More</summary></details></div>';
  expect(await redrawn(page, from, from.replace(' open=""', ''))).toEqual({ html: from, kept: 3, of: 3 });
});

test('a redraw ticks a kept checkbox as the new one is', async ({ page }) => {
  await redrawn(page, '<label><input type="checkbox"></label>', '<label><input type="checkbox" checked=""></label>');
  await page.locator('input').uncheck();
  await page.evaluate(() => {
    const next = document.querySelector('label').cloneNode(true);
    next.firstElementChild.checked = true;
    window.redraw(document.querySelector('label'), next);
  });
  await expect(page.locator('input')).toBeChecked();
});
