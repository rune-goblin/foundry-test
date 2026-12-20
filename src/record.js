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
    const picked = document.querySelector(`${panel} .gt-picked`);
    return window.game?.ready && picked?.textContent.endsWith(t) && !document.querySelector(`${panel} .gt-busy`);
  }, [PANEL, title], { timeout: 120_000 });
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
    const { title, steps } = await page.evaluate(([id, flag]) => {
      const checks = window.game.scenes.get(id).getFlag(flag, 'checks');
      return { title: checks.title ?? window.game.scenes.get(id).name, steps: checks.steps.map((s) => ({ group: s.group, title: s.title, hold: s.hold })) };
    }, [made.scene, GUIDED_TEST_ID]);
    log(`🎬 ${title}: ${steps.length} checks`);
    await page.waitForTimeout(3000);

    const chapters = [{ at: 0, title: 'Scene and introduction' }];
    for (const [i, step] of steps.entries()) {
      const reload = await page.evaluate(([flag, index]) => window.game.modules.get(flag).api.willReload(index), [GUIDED_TEST_ID, i]);
      const button = i === 0 ? panel.locator('.gt-go') : panel.getByRole('button', { name: 'Next' });
      chapters.push({ at: at(), title: `${i + 1} · ${step.title}` });
      if (reload) {
        await Promise.all([page.waitForEvent('load', { timeout: 60_000 }), button.click()]);
        await waitForGameReady(page);
        await unpause(page);
      } else {
        await button.click();
      }
      await settle(page, step.title);
      log(`   ${i + 1}/${steps.length} ${step.title}${reload ? ' (reloaded)' : ''}`);
      await page.waitForTimeout((step.hold ?? hold) * 1000);
    }

    await page.evaluate(async (id) => { await window.game.scenes.get(id).delete(); }, made.scene);
    const end = at();
    const video = page.video();
    await context.close();
    const webm = await video.path();
    const metadata = join(scratch, 'chapters.txt');
    writeFileSync(metadata, chapterFile(title, chapters, end));
    return { video: encode(webm, out, metadata, log), chapters, errors };
  } finally {
    await browser.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}
