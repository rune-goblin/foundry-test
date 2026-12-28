#!/usr/bin/env node
import { createWorld } from '../src/create-world.js';
import { exportTests, guide, guideReport, record } from '../src/guide.js';
import { assertNoInstance, deleteTestData, describeInstance, readInstance, stopInstance, usersOnline } from '../src/instance.js';
import { migrate } from '../src/migrate.js';
import { openFoundry } from '../src/open.js';
import { copyPanel, panelEntries } from '../src/panel.js';
import { setupTestData } from '../src/setup.js';
import { startFoundry } from '../src/start.js';
import { upgrade, upgradeForTests, upgradeNotice } from '../src/upgrade.js';

const USAGE = `Usage: foundry-test <command>

  setup [--reset-world]   Build test/foundry-data: a Foundry data path cloned from yours
  start                   Run setup, then boot Foundry headless on it with TEST_WORLD
  status                  Say whether a test Foundry runs on this repo's data path, which Claude session
                          started it, and who is in it
  stop [--keep]           Stop the test Foundry on this repo's data path and delete that path, worlds
                          and guided-test answers included. --keep leaves it for the next start
  open [--no-browser]     Boot Foundry on a free port for you and an agent to share: you join as
                          Gamemaster, the agent as the Assistant GM
  guide <macro> [--only <scene>] [--port <n>] [--no-browser]
                          Build a guided test's scenes from its macro and make the first one active:
                          the checks panel walks you through them. Uses this repo's running test
                          Foundry and reloads the tab in it, or boots one as open does. --only builds
                          one scene again, by its key, and keeps the answers on the others
  guide --report [--port <n>]
                          Print every guided test's answers, notes and state as JSON
  export <macro...> --out <dir>
                          Write guided tests' scenes as compendium source for foundryvtt-cli
  panel --out <dir>       Copy the checks panel into a module that ships its guided tests
  migrate <file|dir...>   Move guided tests written before 0.11.0 to its field names, and list the
                          wording and the browser tests that need a person
  record <macro> [--out <file>] [--hold <s>] [--port <n>]
                          Film a guided test from start to finish as an MP4 with a chapter per check
  upgrade [--for-tests]   Install the newest foundry-test release and print what changed. package.json and
                          the lockfile stay as they are. --for-tests goes on with the installed release
                          when GitHub cannot be read or a test Foundry runs: "pretest:e2e" runs it
  create-world [--system <id>] [--replace]
                          Build a shared test world in a scratch Foundry and copy it into your
                          Data folder: worldbuilding (default) builds foundry-test, pf2e builds
                          pf2e-test

Environment: TEST_FOUNDRY_PORT (30005), TEST_WORLD (foundry-test), TEST_SYSTEM (any),
FOUNDRY_DATA, FOUNDRY_APP, FOUNDRY_VERSION (14), TEST_FOUNDRY_SKIP_SETUP=1 (start only),
TEST_FOUNDRY_IDLE_MINUTES (30; a Foundry nobody is in for that long quits; 0 keeps it up).`;

const [command, ...args] = process.argv.slice(2);

const number = (name) => {
  const raw = option(name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`--${name} needs a positive number, got "${raw}"`);
  return value;
};

const macroArg = () => {
  const macro = args[0];
  if (!macro || macro.startsWith('--')) throw new Error(`${command} needs the path of a check macro, such as test/scenes/my-check-macro.js`);
  return macro;
};

function option(name) {
  const at = args.indexOf(`--${name}`);
  if (at !== -1) {
    const value = args[at + 1];
    if (!value || value.startsWith('--')) throw new Error(`--${name} needs a value`);
    return value;
  }
  return args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
}

const BOOTS = ['start', 'open', 'guide', 'record'];

try {
  if (BOOTS.includes(command) && !args.includes('--report')) {
    const notice = await upgradeNotice();
    if (notice) console.log(notice);
  }
  if (command === 'setup') {
    assertNoInstance();
    setupTestData({ resetWorld: args.includes('--reset-world') });
  } else if (command === 'create-world') {
    await createWorld({ system: option('system'), replace: args.includes('--replace') });
  } else if (command === 'open') {
    process.exitCode = await openFoundry({ browser: !args.includes('--no-browser') });
  } else if (command === 'guide' && args.includes('--report')) {
    console.log(JSON.stringify(await guideReport({ port: number('port') }), null, 2));
  } else if (command === 'guide') {
    process.exitCode = await guide({ macro: macroArg(), only: option('only'), port: number('port'), browser: !args.includes('--no-browser') });
  } else if (command === 'panel') {
    if (!option('out')) throw new Error('panel needs --out <dir>');
    copyPanel(option('out'));
    const entries = panelEntries();
    if (entries.length) console.log(`⚠️  The panel loads its own styles and text. Delete these from module.json's styles and languages: ${entries.join(', ')}`);
  } else if (command === 'migrate') {
    if (!args.length) throw new Error('migrate needs the check macros and the browser tests, or their folders, such as test/scenes test/e2e');
    console.log(migrate(args));
  } else if (command === 'export') {
    const macros = args.slice(0, args.findIndex((a) => a.startsWith('--')));
    if (!macros.length || !option('out')) throw new Error('export needs the check macros, then --out <dir>');
    await exportTests({ macros, out: option('out') });
  } else if (command === 'record') {
    const macro = macroArg();
    const out = option('out') ?? `${macro.replace(/\.[^./]+$/, '').replace(/-macro$/, '')}.mp4`;
    const { video, errors } = await record({ macro, out, port: number('port'), hold: number('hold') });
    console.log(`\n🎞️  ${video}`);
    if (errors.length) console.log(`⚠️  ${errors.length} browser error(s) while filming:\n${errors.map((e) => `   ${e}`).join('\n')}`);
  } else if (command === 'status') {
    const running = readInstance();
    if (!running) console.log('No test Foundry runs on this data path.');
    else console.log(`A test Foundry runs: ${describeInstance(running)}, users in the world: ${(await usersOnline(`http://127.0.0.1:${running.port}`)) ?? 'no answer'}.`);
  } else if (command === 'stop') {
    const stopped = await stopInstance();
    console.log(stopped ? `Stopped the test Foundry: ${describeInstance(stopped)}.` : 'No test Foundry runs on this data path.');
    const deleted = args.includes('--keep') ? null : deleteTestData();
    if (deleted) console.log(`Deleted ${deleted}.`);
  } else if (command === 'upgrade' && args.includes('--for-tests')) {
    console.log(await upgradeForTests());
  } else if (command === 'upgrade') {
    const { from, to, changes } = await upgrade();
    if (from === to) console.log(`foundry-test ${to} is the newest release.`);
    else console.log(`\nfoundry-test ${from} → ${to}\n\n${changes}`);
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
