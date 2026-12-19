#!/usr/bin/env node
import { createWorld } from '../src/create-world.js';
import { setupTestData } from '../src/setup.js';
import { startFoundry } from '../src/start.js';

const USAGE = `Usage: foundry-test <command>

  setup [--reset-world]   Build test/foundry-data: a Foundry data path cloned from yours
  start                   Run setup, then boot Foundry headless on it with TEST_WORLD
  create-world [--replace]
                          Build the shared test world (Simple Worldbuilding, shared modules on)
                          in a scratch Foundry and copy it into your Data folder

Environment: TEST_FOUNDRY_PORT (30005), TEST_WORLD (foundry-test), TEST_SYSTEM (any),
FOUNDRY_DATA, FOUNDRY_APP, FOUNDRY_VERSION (14), TEST_FOUNDRY_SKIP_SETUP=1 (start only).`;

const [command, ...args] = process.argv.slice(2);

try {
  if (command === 'setup') {
    setupTestData({ resetWorld: args.includes('--reset-world') });
  } else if (command === 'create-world') {
    await createWorld({ replace: args.includes('--replace') });
  } else if (command === 'start') {
    process.exitCode = await startFoundry();
  } else {
    console.error(USAGE);
    process.exitCode = command ? 1 : 0;
  }
} catch (error) {
  console.error(`❌ ${error.message}`);
  process.exitCode = 1;
}
