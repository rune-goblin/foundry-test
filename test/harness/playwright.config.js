import { fileURLToPath } from 'node:url';
import { defineFoundryConfig } from '../../index.js';

const FAKE = fileURLToPath(new URL('./fake-foundry.js', import.meta.url));
process.env.TEST_FOUNDRY_PORT ??= '30987';
process.chdir(fileURLToPath(new URL('./module/', import.meta.url)));

export default defineFoundryConfig({
  testDir: '..',
  testMatch: ['harness.spec.js', 'redraw.spec.js', 'layout.spec.js', 'look.spec.js'],
  reporter: 'list',
  outputDir: fileURLToPath(new URL('../../node_modules/.harness-results', import.meta.url)),
  webServer: {
    command: `"${process.execPath}" "${FAKE}"`,
    url: `http://127.0.0.1:${process.env.TEST_FOUNDRY_PORT}/join`,
    reuseExistingServer: false,
  },
});
