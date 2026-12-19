import { test as base, expect } from '@playwright/test';
import { readManifest } from './env.js';
import {
  hideNotifications, joinAsFirstGm, joinAsFirstPlayer, joinWorld, waitForModuleActive,
} from './foundry.js';

/** Record uncaught page errors, and console errors that come from or name the module. */
export function watchErrors(page, { id, title }, sink, label) {
  page.on('pageerror', (error) => sink.push(`[${label}] uncaught: ${error.stack || error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const url = message.location()?.url ?? '';
    const text = message.text();
    if (url.includes(`/modules/${id}/`) || text.includes(id) || (title && text.includes(title))) {
      sink.push(`[${label}] console.error${url ? ` (${url})` : ''}: ${text}`);
    }
  });
}

async function openAs(browser, manifest, errors, label, join) {
  const context = await browser.newContext();
  const page = await context.newPage();
  watchErrors(page, manifest, errors, label);
  await join(page);
  await waitForModuleActive(page, manifest.id);
  await hideNotifications(page);
  return { context, page };
}

export const test = base.extend({
  ignoreErrors: [[], { option: true }],

  manifest: [async ({}, use) => use(readManifest()), { scope: 'worker' }],
  moduleId: [async ({ manifest }, use) => use(manifest.id), { scope: 'worker' }],

  errors: [async ({}, use) => use([]), { scope: 'worker' }],

  // Auto fixtures set up before the others, so errors raised while a page logs in count against the test.
  failOnErrors: [
    async ({ errors, ignoreErrors }, use) => {
      const start = errors.length;
      await use();
      const found = errors.slice(start).filter((line) => !ignoreErrors.some((re) => re.test(line)));
      if (found.length) throw new Error(`Errors in the browser during this test:\n${found.join('\n')}`);
    },
    { auto: true },
  ],

  gmPage: [
    async ({ browser, manifest, errors }, use) => {
      const { context, page } = await openAs(browser, manifest, errors, 'gm', joinAsFirstGm);
      await use(page);
      await context.close();
    },
    { scope: 'worker' },
  ],

  playerPage: [
    async ({ browser, manifest, errors }, use) => {
      const { context, page } = await openAs(browser, manifest, errors, 'player', joinAsFirstPlayer);
      await use(page);
      await context.close();
    },
    { scope: 'worker' },
  ],

  joinAs: async ({ browser, manifest, errors }, use) => {
    const contexts = [];
    await use(async (user, password = '') => {
      const { context, page } = await openAs(browser, manifest, errors, String(user), (p) => joinWorld(p, user, password));
      contexts.push(context);
      return page;
    });
    for (const context of contexts) await context.close();
  },
});

export { expect };
