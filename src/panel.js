import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDED_TEST_DIR } from './guided.js';

/** Copy the checks panel into a module that ships it, without the Guided Test module's own manifest and entry. */
export function copyPanel(out) {
  rmSync(out, { recursive: true, force: true });
  for (const part of ['scripts', 'styles', 'lang']) cpSync(join(GUIDED_TEST_DIR, part), join(out, part), { recursive: true });
  rmSync(join(out, 'scripts', 'guided-test.js'));
}
