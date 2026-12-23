import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitForGameReady } from './foundry.js';
import { GUIDED_TEST_ID, buildScene, chapterFile, launchBrowser } from './guided.js';

const SIZE = { width: 1440, height: 900 };
const PANEL = `#${GUIDED_TEST_ID}`;

const unpause = (page) => page.evaluate(() => { if (window.game.paused) window.game.togglePause(false); });

function settle(page, title) {
  return page.waitForFunction(([panel, t]) => {
    const card = document.querySelector(`${panel} .gt-card`);
    return window.game?.ready && card?.dataset.check === t && !document.querySelector(`${panel} .gt-busy`);
  }, [PANEL, title], { timeout: 45_000 });
}

function encode(webm, out, metadata, log) {
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', webm, '-i', metadata, '-map_metadata', '1', '-map_chapters', '1',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'pipe' });
    return out;
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`ffmpeg could not encode ${webm}: ${String(error.stderr || error.message).trim()}`);
    const kept = out.replace(/\.[^.]+$/, '') + '.webm';
    copyFileSync(webm, kept);
    log(`⚠️  ffmpeg is not installed, so the video stays WebM with no chapters: ${kept}`);
    return kept;
  }
}

/**
 * Film a guided test from start to finish: build the scene with its macro, then press Start and
 * Next through every check, holding each for `step.hold` seconds (default `hold`). A check that
 * reloads the page is filmed through the reload. `logIn` logs the page in as a GM. Answers the
 * video's path, its chapters and the browser errors seen.
 */
export async function recordGuidedTest({ base, macro, out, logIn, hold = 6, log = console.log }) {
  const scratch = mkdtempSync(join(tmpdir(), 'ft-record-'));
  const browser = await launchBrowser();
  const errors = [];
  try {
    const context = await browser.newContext({ baseURL: base, viewport: SIZE, recordVideo: { dir: scratch, size: SIZE } });
    const page = await context.newPage();
    const start = Date.now();
    const at = () => (Date.now() - start) / 1000;
    page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

    await logIn(page);
    await unpause(page);
    const made = await buildScene(page, macro);
    const panel = page.locator(PANEL);
    await panel.waitFor();
    const steps = await page.evaluate((flag) => window.game.modules.get(flag).api.outline(), GUIDED_TEST_ID);
    log(`🎬 ${made.test}: ${steps.length} checks`);
    await page.waitForTimeout(3000);
    // The panel opens a new test on its first check.
    await page.waitForFunction((selector) => !document.querySelector(`${selector} .gt-busy`), PANEL);

    const chapters = [{ at: 0, title: 'Scene and introduction' }];
    for (const [i, step] of steps.entries()) {
      const reload = await page.evaluate(([flag, index]) => window.game.modules.get(flag).api.willReload(index), [GUIDED_TEST_ID, i]);
      const button = i === 0 ? panel.locator('.gt-menu section .gt-show').first() : panel.locator('.gt-next');
      if (i === 0) await panel.locator('.gt-picker').click();
      chapters.push({ at: at(), title: `${step.label} · ${step.title}` });
      if (reload) {
        await Promise.all([page.waitForEvent('load', { timeout: 60_000 }), button.click()]);
        await waitForGameReady(page);
        await unpause(page);
      } else {
        await button.click();
      }
      await settle(page, `${step.label} · ${step.title}`);
      log(`   ${i + 1}/${steps.length} ${step.title}${reload ? ' (reloaded)' : ''}`);
      await page.waitForTimeout((step.hold ?? hold) * 1000);
      const presses = panel.locator('.gt-press');
      for (let n = 0; n < await presses.count(); n++) {
        await presses.nth(n).click();
        await settle(page, `${step.label} · ${step.title}`);
        await page.waitForTimeout((step.hold ?? hold) * 1000);
      }
    }

    const end = at();
    await page.evaluate(async ([flag, ids]) => {
      await window.Scene.deleteDocuments(ids);
      await window.game.modules.get(flag).api.restoreSettings();
    }, [GUIDED_TEST_ID, made.scenes]);
    const video = page.video();
    await context.close();
    const webm = await video.path();
    const metadata = join(scratch, 'chapters.txt');
    writeFileSync(metadata, chapterFile(made.test, chapters, end));
    return { video: encode(webm, out, metadata, log), chapters, errors };
  } finally {
    await browser.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}
