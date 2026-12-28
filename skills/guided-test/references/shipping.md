# Shipping a guided test in a module

A module can ship its guided tests as a Scene compendium, with the checks panel beside it. A GM imports a scene and views
it, and the panel opens. Penumbra and Slow Doors both do this: read their `checks/` folders for a working copy.

Several modules can ship the panel. Every copy offers itself at startup and the newest one runs for all of them, and its
**Test library** holds the tests of every active module. A module never checks for another module's panel. The panel is
self-contained: it loads its own styles and text, and drops every other copy's, so a module uses the panel and never styles it.

## Files

```
checks/index.js          # the entry: install("<module id>")
checks/panel/            # copied from foundry-test; never edit it
checks/scenes/           # compendium source, written by export; commit it
checks/compile.mjs       # compiles checks/scenes into a pack
checks/build.mjs         # npm run checks [-- --scenes]
packs/check-scenes/      # the compiled pack; gitignore it
```

`checks/index.js` in full:

```js
import { install } from "./panel/scripts/panel.js";

install("my-module");
```

Call `install` as the module loads: at `init` or later is too late for the choice of the newest copy. It adds an
**Open test library** button to the module's settings.

## Setup

1. Write the macro and get every check right first (`SKILL.md`). Start the test's name with the module's title and an en
   dash, `My Module – Doors`: the list groups tests by module and drops that prefix.
2. `npm install --save-dev @foundryvtt/foundryvtt-cli`.
3. Copy `build.mjs` and `compile.mjs` from Slow Doors' `checks/` and change `MACROS`. `build.mjs --scenes` runs these two,
   the panel first, because Foundry refuses a module whose manifest names a missing file:

   ```bash
   npx foundry-test panel --out checks/panel
   npx foundry-test export <macro...> --out checks/scenes
   ```

4. In `module.json`, add:

   ```json
   "esmodules": ["checks/index.js"],
   "packs": [{ "name": "check-scenes", "label": "My Module Test Scenes", "path": "packs/check-scenes", "type": "Scene",
     "ownership": { "PLAYER": "NONE", "ASSISTANT": "OWNER" } }]
   ```

5. In `package.json`, add `"checks": "node checks/build.mjs"`, and put `node checks/build.mjs --if-stale &&` before
   `playwright test`.
6. In the release script, ship `checks/index.js`, `checks/panel` and a pack compiled afresh. The pack in the repo is one
   Foundry may have open or have written to.
7. Tell users in the README: unpause the game, press **Open test library** in the module's settings, choose a test.

## Tests

- Unit: `checks/panel` equals `node_modules/foundry-test/module` file for file when `scripts/version.js` is the same in both
  (an older copy is fine, since the newest one runs), and `testProblems` finds nothing in
  `checks/scenes`.
- Unit: the release zip holds every file `module.json` names.
- e2e: import the pack, view a scene, press Start. View it with `viewScene` from `panel/scripts/build.js`, which waits for
  the canvas: Foundry refuses a scene switch while one loads. Test worlds run the Guided Test module, which offers its own
  copy; of two equal versions the first offered runs.

## Opening a test from the module's own interface

```js
import { running } from "./panel/scripts/copies.js";

const { browse, tests, openTest } = running();   // from "setup" on
```

`browse()` opens the test library. `tests()` answers `[{ test, module, pack, inWorld, scenes }]`, and `openTest(entry)` imports
the test when the world has none of its scenes and shows it. Penumbra's performance panel uses these for its Tests list.

## Moving to 0.11.0

Older tests still run in the new panel. To move a module's tests to its fields:

1. Install the new foundry-test: `npm install --save-dev github:rune-goblin/foundry-test`, with no tag.
2. `npx foundry-test migrate test/scenes test/e2e`. It renames `did` to `conditions` and `look` to `expect` in the check
   macros, and lists each renamed field and each browser test that names a part of the older panel. Keep the list: a second
   run finds no field to rename.
3. Reword every field in the list, by the rules in `SKILL.md`. "Shut the door." becomes "The door is shut.", and "The floor
   south of the wall." becomes "The floor south of the wall is black." Shorten `pass` and `fail` where they now repeat `expect`.
4. Correct the browser tests, and the button's name in the README: "Open test scenes" is now "Open test library".
5. Rebuild, as below, then run the unit and browser tests.

## Moving to 0.12.1

The panel loads its own styles and text. In `module.json`, delete `checks/panel/styles/guided-test.css` from `styles` and
`checks/panel/lang/en.json` from `languages`: the second file is gone, and Foundry refuses a manifest that names a missing file.

## Rebuild

After a change to a macro, or a new foundry-test: stop the shared Foundry (`npx foundry-test stop`) once the person is done
with it, then `npm run checks -- --scenes`. A test already imported into a world keeps its old scenes; delete its folder
there to import the new ones.
