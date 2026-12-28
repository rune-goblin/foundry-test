---
name: foundry-testing
description: >-
  Testing Foundry VTT modules: the unit, render and e2e tiers, the shared foundry-test
  Playwright harness (defineFoundryConfig, gmPage, playerPage, joinAs), the test world it
  needs, and the conventions for writing specs. Use whenever adding, moving, running or
  debugging tests in a Foundry module repo, wiring CI for one, writing a smoke spec, or
  deciding how to prove a change works, even if the user only says "test this" or "does
  it still work".
---

# Testing Foundry modules

Prove a change before calling it done: run the tier that covers it and read the result.

## Tiers

- **unit**: plain logic in Node under vitest: geometry, parsers, schemas, settings handling, code
  run against stubbed `game` / `canvas` globals. Zero setup; CI runs it.
- **render**: browser pages driven by Playwright without Foundry, such as Penumbra's PIXI shader
  pages. They need Chromium (`npx playwright install chromium`) and nothing else; CI runs them.
- **e2e**: Playwright against a real headless Foundry v14 through the `foundry-test` harness.
  It needs a licensed local Foundry and a test world, so it runs only on a developer's machine.

Reach for unit first. Move logic that can run without Foundry into a pure function and test it
there. Keep e2e for what needs the live app: hooks firing, documents persisting, a window
rendering, two clients seeing the same state.

## Layout and commands

Plain JavaScript modules keep tests in `test/unit`, `test/render` and `test/e2e`, with shared
fixtures beside them in `test/`. `npm test` runs unit and render; `npm run test:e2e` runs e2e.
Template-built modules keep `src/tests/` until the templates move to this package.

New tests are vitest (`*.test.js`). Older hand-rolled suites run through one vitest wrapper that
runs each file in Node and fails on a non-zero exit; move a file over to vitest when you next
change it, and drop it from the wrapper's list.

Release zips never carry `test/`, `package.json` or any `node_modules` entry other than the
panel kit; each module's release script checks this.

## The harness

Install the package, with no tag, and point Playwright at it:

```json
"scripts": { "pretest:e2e": "foundry-test upgrade --for-tests" },
"devDependencies": { "foundry-test": "github:rune-goblin/foundry-test", "@playwright/test": "^1.61.0" }
```

```js
// playwright.config.js
import { defineFoundryConfig } from 'foundry-test';
export default defineFoundryConfig();
```

The module id comes from `module.json`. `TEST_FOUNDRY_PORT` (30005), `TEST_WORLD`
(`foundry-test`) and `TEST_SYSTEM` (any) choose the server, world and system. Playwright boots
Foundry with `foundry-test start`; `npx foundry-test setup` builds the test data path on its own.
Read `references/harness.md` for how the data path is built, the full command list, and what to
do when a run fails before any spec starts.

Specs import `test` and `expect` from `foundry-test`:

- `gmPage`: logged in as the world's first Gamemaster, module active. One login per worker.
- `playerPage`: logged in as the first Player or Trusted Player, module active.
- `joinAs(user, password?)`: a fresh context logged in as a user by name or id, closed after the test.
- `moduleId`, `manifest`: the module under test.

Every spec fails on an uncaught page error, and on a `console.error` that comes from the module's
files or names the module. A test that expects one lists it:
`test.use({ ignoreErrors: [/pattern/] })`.

## Sharing a world with the user

When the user wants to look at something in Foundry with you, or a check needs real rendering,
run `npx foundry-test open` and join beside them as the Assistant GM. Read `references/pairing.md`
first: it covers the roles, the browser to use, and what to leave as you found it.

When the checks are a list for the user to work through, make a guided test instead: a check scene
whose panel sets each check up and records the answers. The `guided-test` skill covers it.

## The test world

`create-world` builds one shared world per system, each with a Gamemaster, a Player and an Assistant GM
with no passwords. Build the one your module needs once per machine, from any repo that installs
`foundry-test`:

- `foundry-test`, the default `TEST_WORLD`: Simple Worldbuilding, with libWrapper, Wall Profile,
  Penumbra, Slow Doors and Wall Murals.
- `pf2e-test`: PF2e, with libWrapper. A PF2e module sets `TEST_WORLD=pf2e-test` and
  `TEST_SYSTEM=pf2e` in `playwright.config.ts`.

```bash
npx foundry-test create-world                         # build foundry-test
npx foundry-test create-world --system pf2e           # build pf2e-test
npx foundry-test create-world --system pf2e --replace # rebuild it: after installing a missing module, or to reset it
```

The command boots a scratch Foundry, installs the system if your Data folder lacks it, creates the
world, adds the Player, enables each preset module that is installed and names the ones that
aren't, then copies the world (and the system) into your Data folder. Install the preset modules
first; link a module you develop into `Data/modules` (`ln -s <repo> <Data>/modules/<id>`). Your
desktop Foundry can stay open, as long as it hasn't launched the world being built.

Each module's runs work on their own clone of the world in `test/foundry-data/`, cloned once and
kept until `npx foundry-test stop` deletes it (`--keep` leaves it). After a rebuild, refresh the clone with `npx foundry-test setup --reset-world`.

Another world works too: set `TEST_WORLD` to one whose Gamemaster has no password and that is
migrated to the running Foundry build (`--world` won't launch a world that needs migration).
`playerPage` also needs a Player without a password. The first run enables the module in the
cloned world and reloads; later runs find it on.

## Writing an e2e spec

- One operation per file (`test/e2e/<operation>.spec.js`), so a failure names what broke.
- Reach Foundry through `page.evaluate(() => game.…)`; drive the UI by stable selectors (the
  ApplicationV2 element id, `data-*` hooks), never by text or position.
- Name created documents with the `__e2e_` prefix and delete them in `afterEach`. The world
  persists across runs; leave it as you found it.
- Put feature setup in the spec; keep the fixtures generic.
- Every module has a smoke spec: the module loads, its panel opens, no errors appear.

## Trusting a run

Global setup checks that the server runs `TEST_WORLD` (and `TEST_SYSTEM` when set) and logs the
Foundry build, world, system and module version it tested. Read that line. A Foundry left on the
port is reused when it is this repo's, so a result that surprises you points at the harness first:
`npx foundry-test stop --keep` stops this repo's Foundry and keeps its data. Never kill whatever holds the port: it can be another session's. Report e2e as passing only after running it.
