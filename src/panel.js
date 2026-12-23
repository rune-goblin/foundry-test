import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDED_TEST_DIR } from './guided.js';

/** Copy the checks panel into a module that ships it, without the Guided Test module's own manifest and entry. */
export function copyPanel(out) {
  rmSync(out, { recursive: true, force: true });
  for (const part of ['scripts', 'styles']) cpSync(join(GUIDED_TEST_DIR, part), join(out, part), { recursive: true });
  rmSync(join(out, 'scripts', 'guided-test.js'));
}

/** The panel's files that a module's manifest still names, as it had to until 0.12.0. Foundry refuses a manifest that names a missing file. */
export function panelEntries(root = process.cwd()) {
  const file = join(root, 'module.json');
  if (!existsSync(file)) return [];
  const { styles = [], languages = [] } = JSON.parse(readFileSync(file, 'utf8'));
  return [...styles.map((style) => style.src ?? style), ...languages.map(({ path }) => path)].filter((path) => /(^|\/)panel\/(styles\/guided-test\.css|lang\/)/.test(path));
}
