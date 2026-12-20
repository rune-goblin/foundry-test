import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const GUIDED_TEST_ID = 'guided-test';
export const GUIDED_TEST_DIR = fileURLToPath(new URL('../module', import.meta.url));

// Headless Chromium draws WebGL in software unless told to use the GPU; on macOS, Metal through ANGLE.
export const GPU_ARGS = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [];

export const launchBrowser = () => chromium.launch({ args: GPU_ARGS });

/** Run a macro's source on the page, with the notifications it raised. */
const runMacro = (page, source) => page.evaluate(async (text) => {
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
  }
}, source);

/**
 * Run a check-scene macro on a GM's page and make its scene the active one, so every client that
 * joins lands on it. The macro is a script whose value is a promise of `{ scene: <id> }`. A macro
 * that had to switch on a setting needing a reload answers `{ reload: true }`: the page reloads and
 * the macro runs once more.
 */
export async function buildScene(page, macroPath) {
  const source = readFileSync(macroPath, 'utf8');
  let { made, said } = await runMacro(page, source);
  if (made?.reload) {
    await page.reload();
    await page.waitForFunction(() => window.game?.ready === true, undefined, { timeout: 60_000 });
    ({ made, said } = await runMacro(page, source));
  }
  if (!made?.scene) {
    const raised = said.length ? ` It said:\n  ${said.join('\n  ')}` : '';
    throw new Error(`${macroPath} did not answer { scene: <id> }: a check macro ends by returning its scene's id.${raised}`);
  }
  await page.evaluate(async ([id, flag]) => {
    const scene = window.game.scenes.get(id);
    if (!scene.getFlag(flag, 'checks')) throw new Error(`scene "${scene.name}" carries no flags.${flag}.checks`);
    await scene.activate();
  }, [made.scene, GUIDED_TEST_ID]);
  return made;
}

/** Every guided-test scene's report: the answers, the notes and the state the scene asked for. */
export const readReports = (page) => page.evaluate((flag) => window.game.modules.get(flag).api.reports(), GUIDED_TEST_ID);

export async function requireGuidedTest(page) {
  const active = await page.evaluate((flag) => !!window.game.modules.get(flag)?.active, GUIDED_TEST_ID);
  if (!active) throw new Error(`${GUIDED_TEST_ID} is off in this world. Restart it with a foundry-test 0.5.0 command (open, guide or a Playwright run), which turns it on.`);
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
