# foundry-test

The Playwright e2e harness for Rune Goblin's Foundry VTT v14 modules, and the `foundry` Claude Code plugin with the Foundry skills. Modules install the harness from GitHub, with no tag, and keep no copies of it.

## Harness

Add it to a module's devDependencies with Playwright:

```json
"devDependencies": {
  "foundry-test": "github:rune-goblin/foundry-test",
  "@playwright/test": "^1.61.0"
}
```

`playwright.config.js` at the repo root:

```js
import { defineFoundryConfig } from 'foundry-test';
export default defineFoundryConfig();
```

A spec in `test/e2e/`:

```js
import { test, expect } from 'foundry-test';

test('the module loads', async ({ gmPage, moduleId }) => {
  expect(await gmPage.evaluate((id) => game.modules.get(id).active, moduleId)).toBe(true);
});
```

Build the shared test world once per machine with `npx foundry-test create-world` (`--system pf2e` for a PF2e module's `pf2e-test`), then run the specs with `npx playwright test`. Playwright boots a headless Foundry on port 30005 against `test/foundry-data/`, a data path cloned from your own, so your desktop Foundry can stay open. Gitignore `test/foundry-data/`, `test/e2e-report/` and `test/e2e-results/`.

- `defineFoundryConfig(overrides)`: the Playwright config. Top-level keys in `overrides` replace the defaults; `use` is merged.
- `test`, `expect`: Playwright's, with the `gmPage`, `playerPage`, `joinAs`, `moduleId`, `manifest` and `ignoreErrors` fixtures. A spec fails on an uncaught page error and on a `console.error` from the module.
- `globalSetup` (also `foundry-test/global-setup`): joins as GM, checks the world and system, enables the module, and logs the Foundry build.
- `foundry-test setup [--reset-world]` and `foundry-test start`: build the test data path, and boot Foundry on it.
- `foundry-test status` and `foundry-test stop`: say whether a test Foundry runs on this repo's data path (port, start time, the Claude session that started it, users in the world), and stop it. `stop` deletes the data path; `stop --keep` leaves it. `start`, `open`, `guide` and `record` record the Foundry they boot in the data path, and refuse to boot a second one there. A test Foundry quits once nobody has been in its world for `TEST_FOUNDRY_IDLE_MINUTES` (30; 0 keeps it up).
- `foundry-test upgrade`: installs the newest release and prints the changelog between the two versions. `package.json` and the lockfile stay as they are, so a release needs no commit in the modules; `npm ci` goes back to the lockfile's version. `--for-tests` goes on with the installed release when GitHub cannot be read or a test Foundry runs. Give each module `"pretest:e2e": "foundry-test upgrade --for-tests"`, and `npm run test:e2e` always has the newest. Every Foundry start prints a line when a newer release is out; it asks GitHub once a day, and never in CI.
- `foundry-test create-world [--system <id>] [--replace]`: build a shared world in a scratch Foundry and copy it into your Data folder, with a Gamemaster, a Player and an Assistant GM with no passwords and the preset's modules on. `worldbuilding` (the default) builds `foundry-test` with Simple Worldbuilding, libWrapper, Wall Profile, Penumbra, Slow Doors and Wall Murals; `pf2e` builds `pf2e-test` with PF2e and libWrapper.
- `foundry-test open [--no-browser]`: boot the test Foundry on a free port and open its join page, for you and an agent to look at the same world. You join as Gamemaster, the agent as Assistant. No user has a password; Return to Setup takes the administrator password `password`.
- `foundry-test guide <macro> [--only <scene>] [--port <n>] [--no-browser]`: a guided test. Runs a check macro that builds a folder of scenes, one for each subject, and makes the first one active; the Guided Test module's checks panel walks you through every check and records your answers. It uses the repo's running test Foundry and reloads the tab open on it, or boots one as `open` does. `--only` builds one scene again and keeps the answers on the others. `guide --report` prints the answers as JSON.
- `foundry-test export <macro...> --out <dir>`: writes guided tests' scenes as compendium source for foundryvtt-cli.
- `foundry-test panel --out <dir>`: copies the checks panel into a module that ships its guided tests. `skills/guided-test/references/shipping.md` has the setup; several modules can ship it, and the newest copy runs.
- `foundry-test migrate <file|dir...>`: moves guided tests written before 0.11.0 to its field names, and lists the wording and the browser tests that need a person.
- `foundry-test record <macro> [--out <file>] [--hold <s>] [--port <n>]`: films a guided test from start to finish in a GPU-backed headless Chromium, as an MP4 with a chapter per check (ffmpeg needed; WebM without).
- The Guided Test module (`module/`, id `guided-test`) is linked into every test data path and turned on by global setup, `guide` and `record`. Its `api.build` makes a test's scenes, and each opens the checks panel for a GM. The `guided-test` skill describes the macro and how to write a check.
- Helpers: `ensureModulesActive`, `buildScene`, `readReports`, `joinWorld`, `joinAsFirstGm`, `joinAsFirstPlayer`, `joinAsAssistant`, `waitForActiveWorld`, `waitForGameReady`, `waitForModuleActive`, `hideNotifications`, `readManifest`, `moduleId`.

The module id comes from `module.json`. `TEST_FOUNDRY_PORT` (30005), `TEST_WORLD` (`foundry-test`) and `TEST_SYSTEM` (any) choose the port, world and system; `TEST_FOUNDRY_IDLE_MINUTES` (30) sets how long an empty Foundry stays up; `TEST_FOUNDRY_HOT_RELOAD=1` starts Foundry with hot reload, for modules whose manifest has `flags.hotReload`; `FOUNDRY_DATA` and `FOUNDRY_APP` find your Foundry when it isn't in the usual place. `skills/foundry-testing/references/harness.md` has the details and the failures to expect.

The package is plain JavaScript with `.d.ts` types, because Node does not strip types from files inside `node_modules`. It needs Node 22.18 or later.

## Panel demo

`npm run demo` boots a test Foundry with a guided test that shows every layout of the checks panel. Join as Gamemaster and the panel opens. A save to `module/styles/guided-test.css` restyles the open panel; refresh the page after a change to the panel's scripts or text. `npm run demo:stop` stops it. The macro is `demo/panel-demo-macro.js`.

## Plugin

The repo is its own marketplace, `foundry-test`, holding one plugin, `foundry`, with four skills:

- `foundry-module`: v14 APIs and the no-v1 rules; its TypeScript, Svelte and Vite rules apply only to template-built modules.
- `foundry-testing`: the test tiers, the harness, the e2e conventions.
- `guided-test`: check scenes for a person to work through, and how to run, film and read them, and how a module ships them.
- `foundry-pf2e`: an add-on for PF2e modules.

A module enables it for everyone who opens the repo in Claude Code through `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "foundry-test": { "source": { "source": "github", "repo": "rune-goblin/foundry-test" } }
  },
  "enabledPlugins": { "foundry@foundry-test": true }
}
```

To install it at user scope instead:

```
claude plugin marketplace add rune-goblin/foundry-test
claude plugin install foundry@foundry-test
```

`plugin.json` carries no version, so each pushed commit counts as a new version: `claude plugin marketplace update foundry-test` brings it in. To try unpushed changes, start Claude Code with `--plugin-dir` pointing at this repo.

The repo is private: anyone installing the harness or the plugin needs read access.

## Open work

- mothership-decagone and mothership-rpg still carry their own copy of the harness. They move to this package once their unfinished work lands.
- `create-world --system` has no Mothership preset. It builds `foundry-test` (Simple Worldbuilding) and `pf2e-test` (PF2e).

e2e runs locally, before a release is pushed. CI runs the unit tests and starts no Foundry.

## Releasing

Run `npm test` and `npm run check`, add the version to `CHANGELOG.md` and `package.json`, commit, and tag it (`git tag 0.1.1 && git push origin main 0.1.1`). Modules take it at their next `npm run test:e2e`. A bad release reaches them all the same way: fix it with a newer one.
