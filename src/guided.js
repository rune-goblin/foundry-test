import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const GUIDED_TEST_ID = 'guided-test';
export const GUIDED_TEST_DIR = fileURLToPath(new URL('../module', import.meta.url));

// Headless Chromium draws WebGL in software unless told to use the GPU; on macOS, Metal through ANGLE.
export const GPU_ARGS = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [];

export const launchBrowser = () => chromium.launch({ args: GPU_ARGS });

/** Run a macro's source on the page, with the notifications it raised. `only` names the one scene to build; `silent` keeps the panel shut. */
const runMacro = (page, source, { only, silent }) => page.evaluate(async ([text, flag, key, quiet]) => {
  const { api } = window.game.modules.get(flag);
  api.only = key;
  if (quiet) api.silence();
  const notes = window.ui.notifications;
  const said = [];
  const notify = notes.notify;
  notes.notify = function (message, type, options) {
    said.push(`${type}: ${message}`);
    return notify.call(this, message, type, options);
  };
  try {
    return { made: await (0, eval)(text), said };
  } finally {
    notes.notify = notify;
    api.only = null;
  }
}, [source, GUIDED_TEST_ID, only, silent]);

/**
 * Run a guided test's macro on a GM's page and make its first scene the active one, so every client
 * that joins lands on it. The macro's value is what the Guided Test module's `build` answers. A macro
 * that had to switch on a setting needing a reload answers `{ reload: true }`: the page reloads and
 * the macro runs once more. With `only`, one scene is built again, by its key.
 * With `silent`, the checks panel stays shut and sets no check up.
 */
export async function buildScene(page, macroPath, { only = null, silent = false } = {}) {
  const source = readFileSync(macroPath, 'utf8');
  let { made, said } = await runMacro(page, source, { only, silent });
  if (made?.reload) {
    await page.reload();
    await page.waitForFunction(() => window.game?.ready === true, undefined, { timeout: 60_000 });
    ({ made, said } = await runMacro(page, source, { only, silent }));
  }
  if (!made?.scene) {
    const raised = said.length ? ` It said:\n  ${said.join('\n  ')}` : '';
    throw new Error(`${macroPath} built no guided test: a check macro ends by returning game.modules.get("guided-test").api.build({ test, scenes }).${raised}`);
  }
  await page.evaluate((id) => {
    const scene = window.game.scenes.get(id);
    // Activating the active scene changes nothing, so the page would stay on the last scene built.
    return scene.active ? scene.view() : scene.activate();
  }, made.scene);
  await page.waitForFunction((id) => window.canvas.ready && window.canvas.scene?.id === id, made.scene, { timeout: 60_000 });
  return made;
}

/** Reload every other client in the world, as Foundry does when a setting needs it: their pages pick up new code. */
export const reloadOthers = (page) => page.evaluate(() => { window.game.socket.emit('reload'); });

/** Every guided test's report: the answers, the notes and the state the test asked for. */
export const readReports = (page) => page.evaluate((flag) => window.game.modules.get(flag).api.reports(), GUIDED_TEST_ID);

export async function requireGuidedTest(page) {
  const active = await page.evaluate((flag) => !!window.game.modules.get(flag)?.active, GUIDED_TEST_ID);
  if (!active) throw new Error(`${GUIDED_TEST_ID} is off in this world. Restart it with a foundry-test command (open, guide or a Playwright run), which turns it on.`);
}

/** The ffmpeg metadata file that names a chapter for each check. Times are seconds into the video. */
export function chapterFile(title, chapters, end) {
  const escape = (text) => text.replace(/[=;#\\\n]/g, '\\$&');
  const lines = [';FFMETADATA1', `title=${escape(title)}`];
  chapters.forEach(({ at, title: name }, i) => {
    const until = chapters[i + 1]?.at ?? end;
    lines.push('[CHAPTER]', 'TIMEBASE=1/1000', `START=${Math.round(at * 1000)}`, `END=${Math.round(until * 1000)}`, `title=${escape(name)}`);
  });
  return `${lines.join('\n')}\n`;
}
