# Changelog

## 0.20.1
- **Hide complete is now Hide passed**, in the test library and on the results page. It hides the same tests and checks as before: failed and unanswered ones stay on show.

## 0.20.0
- **Hide complete in the test library** hides the tests whose checks all passed, on the page and in its menu. The browser remembers the choice, apart from the one on the results page.

## 0.19.0
- **A test world turns on the modules its module requires.** `ensureModulesActive` follows `relationships.requires` in each manifest, so `guide`, `open` and the Playwright setup start with a module's dependencies on. Foundry asked the Gamemaster to enable them at every start before.

## 0.18.0
- **Reset Test takes the check's answer back.** A check that was passed or failed counts as not done after a reset, and what its commands printed is gone. It kept both before. The note stays on the scene, and comes back when the check gets the same answer again.

## 0.17.0
- **A new release needs no commit in the modules.** `foundry-test upgrade` installs the newest release and leaves `package.json` and the lockfile alone. It pinned a tag before. Take the tag off the dependency: `"foundry-test": "github:rune-goblin/foundry-test"`.
- **`foundry-test upgrade --for-tests`** goes ahead of a test run. Give each module `"pretest:e2e": "foundry-test upgrade --for-tests"`. When GitHub cannot be read, or a test Foundry runs, the tests go on with the installed release and a line says why.
- **A scene whose module is off no longer throws.** The panel started its first check at once and failed with "is not a registered game setting". Now it waits, and Start says which module to turn on.
- A module's unit test that compares `checks/panel` with the installed panel should do so only when `scripts/version.js` is the same in both.

## 0.16.0
- **Tests save their answers.** The Gamemaster's browser keeps each answer, note and command output, and gives them back when a test is built or imported again, or after `stop`. A check whose wording changed starts without an answer. **Clear answers** in the window's ⋮ menu empties a test.
- **Hide complete** on the results page hides the checks that passed. The browser remembers the choice.
- **Copy results copies the checks on show.** While some are hidden the button reads **Copy visible**, and **Copy all** beside the checkbox copies every check. The report of the visible checks counts the whole test and says how many it leaves out in `omittedChecks`. **Export results** saves every check.
- **A Playwright run reuses only its own repo's Foundry.** Before, it joined whichever test Foundry held the port, another repo's too, and changed the modules there: `guide` in that repo could then fail with "Cannot set properties of undefined (setting 'only')". Now Playwright stops and says the port is in use: set `TEST_FOUNDRY_PORT` to another port, or stop the other Foundry.

## 0.15.0
- **Reset Test puts a check back at its initial conditions.** The button stands on the "Initial conditions" row of every check. It keeps the answer and the note. Where a check's setup swings a door, it stops before the swing, and **Run test** plays it.
- **A `run` action runs code in a check's `baseline`, `setup` or button.** `{ do: "run", js }` clears what the other actions can't reach, such as walls or a Region the person made. A panel from before this release refuses it.

## 0.14.0
- **A start says when a newer release is out.** `start`, `open`, `guide`, `record` and a Playwright run print the installed version and the newest one. They ask GitHub once a day, and stay quiet offline and in CI.
- **`foundry-test upgrade` moves a repo to the newest release.** It changes the pin, installs it, and prints the changelog between the two versions. It refuses while the repo's test Foundry runs.
- **The `guided-test` skill sets rules for initial conditions.** They describe the start the check needs, and the screen matches them before a person sees it. A check opens a window at its own size.

## 0.13.1
- **Joining waits for the join screen's users.** On a slow load Foundry goes quiet before it lists them, and specs failed with "has no Player or Trusted Player user" in a world that has one.

## 0.13.0
- **`status` names the Claude session that started the test Foundry.** So does the refusal to boot a second one, so you can tell whose it is before you stop it.
- **`stop` deletes the test data path.** Its worlds and guided-test answers go with it, and the next start clones afresh. `stop --keep` leaves it. A Foundry that quits because nobody is in it keeps its data.

## 0.12.3
- **`create-world` turns on Wall Murals by its new id, `wall-murals`.** The worldbuilding world listed `penumbra-wall-murals`, which Wall Murals no longer uses.

## 0.12.2
- **`build` refuses a scene with more than 13 checks, a to m.** The panel's bar shares its width between a scene's checks, and with more its buttons are too narrow to press. Sort the checks into scenes, one for each subject; the `guided-test` skill says how. Scenes already built or shipped still open.

## 0.12.1
- **The panel is self-contained.** It loads its own stylesheet and holds its own text, and removes the stylesheet of any other copy in the world. Before, every module's copy loaded its styles and text through its manifest, so with two versions in one world the older one restyled and reworded the newer: check titles ran down a narrow column in Penumbra 2.4.0 beside Slow Doors 2.0.1.
- **A module that ships the panel names none of its files but the entry.** Delete `checks/panel/styles/guided-test.css` from `styles` and `checks/panel/lang/en.json` from `languages` in `module.json`; the language file is gone, and Foundry refuses a manifest that names a missing file. `foundry-test panel` lists the entries to delete.

## 0.12.0
- **A pass can have a note.** **Pass with note** stands under Pass, as **Fail with note** does under Fail. Each answer keeps its own note: a check that changes from Fail to Pass leaves the failure's note behind, and shows it again if it fails again.
- **Export results** on the results page and in the window's ⋮ menu saves the report as a JSON file, the same text **Copy results** copies. Paste either into a Claude session, or attach the file.
- The report states each check's instruction, expected result, "Pass if" and "Fail if", and counts passes, failures and unanswered checks, so it reads without the macro. `guide --report` prints the same.

## 0.11.1
- The panel follows a scene opened while it sets up a check. Before, it stayed on that check for good, over the other scene.
- Building a test with several scenes no longer reports "the scene could not be set up". The panel waits until every scene is built, then opens on the first.
- `export` writes scenes as the macro builds them. In 0.11.0 the panel set up the first check of each scene, and those changes went into the files.

## 0.11.0
- **The checks panel has a new layout.** It has three pages: the test library, a test's results and a check. A menu beside the title goes to any of them, and the arrows and lettered bar move through a scene's checks. A test without answers opens on its first check.
- **A check states its expected result.** `expect` replaces `look`, and `conditions` replaces `did`: facts that are true before the person starts, which open from "Initial conditions" at the top of the footer. A **Conditions are wrong** button there fails the check and says why. Older tests still run.
- **`foundry-test migrate <file|dir...>` moves older tests to the new fields.** It renames them in the check macros, then lists the wording to rewrite and the browser tests that name parts of the older panel. `references/shipping.md` has the steps.
- "Fail if" and "Pass if" stand over their buttons. **Fail with note** opens a note and waits; Pass and Fail go straight to the next check. Only a failed check has a note.
- The results page counts passes, failures and unanswered checks, shows each failure's comment, and has **Copy results**, which copies the report as JSON with system information.
- What a command prints shows under the row of buttons. Buttons, headings and text keep their place when a label changes, a section opens or a scrollbar appears.
- "Run test" shows only when a check's setup swings a door. Press a check's letter to set it up again.
- "Open test scenes" in a module's settings is **Open test library**.
- `npm run demo` opens a guided test that shows every layout of the panel. `TEST_FOUNDRY_HOT_RELOAD=1` starts the test Foundry with hot reload.

## 0.10.0
- **"Run test" shows only on a check with no buttons of its own.** A check with `press` or `run` names each action on its button ("Open the door"). A check whose setup runs a sequence keeps "Run test".
- `record` presses each of a check's `press` buttons once and holds after each, so the film shows what they do.
- **The panel no longer flashes.** A redraw changes only what differs and keeps every other element, and the "Working…" line is gone.
- A `field` button opens its window again when the person has closed or saved it. Before, it failed with "Cannot read properties of null".

## 0.9.0
- **The panel lists every module's tests.** Its list has an **All tests** button: the tests in the world and in the compendiums of all active modules, grouped by module. Choosing one imports it when the world has none of its scenes, and opens it. A test needs no registration; a compendium scene that carries checks is enough.
- **Several modules can ship the panel.** Each copy offers itself at startup and the newest one runs for all of them, so two never open over each other. `install(module)` replaces `install()`: call it as the module loads, with the module's id.
- `foundry-test panel --out <dir>` copies the panel into a module, and the `guided-test` skill has a guide to shipping tests (`references/shipping.md`).
- A module that ships the panel gets an **Open test scenes** button in its settings. `running()` in `copies.js` gives other code `browse()`, `tests()` and `openTest(entry)`.
- Going from a test that changed settings to another test keeps the second one through the reload. Before, the reload landed on the active scene.

## 0.8.1
- A check's buttons are smaller, at 14 px with no fill, so they sit in line with the text.

## 0.8.0
- **A check has buttons for what the person does.** `press: [{ label, actions, back }]` puts a labelled button in the panel for each action; with `back` the button toggles between two states. New actions: `close` shuts the windows the check opened, and `field` sets a field in one of them.
- "Run again" is "Run test" and sits under what the panel just did.

## 0.7.3
- **Return to Setup works from the join page.** `open`, and `guide` when it boots Foundry, set the administrator password `password` and print it. With none set, Foundry refuses everyone on that page, whatever they type. Playwright runs and `start` still set none.

## 0.7.2
- The checks panel sets no text smaller than 14 px.

## 0.7.1
- `buildScene` answers once the page shows the test's first scene. In a world whose active scene was already that one, the page stayed on the last scene built, and Start began there.
- The panel's Start button says what it does: it starts the checks of the scene in view.

## 0.7.0
- **A guided test is a folder of scenes, one for each subject.** A macro ends with `game.modules.get("guided-test").api.build({ test, report, scenes })`. The panel lists every check of the test and moves from scene to scene; answers, notes and button outputs stay on the scene they belong to. Macros that wrote `flags["guided-test"].checks` themselves need converting: a scene without a `test` name opens no panel.
- **Each check says where to look, what passes and what fails** (`look`, `pass`, `fail`, in place of `text`). `build` refuses a check that lacks one.
- **`guide` uses the test Foundry already running for the repo.** It builds the test there, makes it the active scene and reloads the tab that is open on it, so one Foundry and one tab serve every test. With none running it boots one, as before. `guide --report` finds the running one too.
- `guide --only <key>` builds one scene again and keeps the answers on the others.
- The panel puts back the settings a test changed when the GM leaves its scenes or presses Reset.
- A window a check opens stands clear of the panel, and closes unsaved when the next check starts.
- `foundry-test export <macro...> --out <dir>` writes guided tests as compendium source for foundryvtt-cli, with ids that stay the same from one export to the next.
- The panel can run inside another module: `module/scripts/panel.js` exports `install()`.

## 0.6.0
- **A test Foundry is recorded while it runs, and stopped by name.** `start`, `open`, `guide` and `record` write `test/foundry-data/foundry-test-instance.json` (pid, port, world, start time, the command) and drop it when Foundry exits. `foundry-test status` reads it and says how many users are in the world; `foundry-test stop` stops that Foundry.
- **No second boot on a held data path.** `start`, `open`, `guide`, `record` and `setup` refuse while a recorded Foundry runs, with its pid, its port and the command that stops it. Before, `setup` rebuilt the module links under the running Foundry, and Foundry then failed on its own lock with "Process from config.webServer was not able to start" as the one message Playwright showed.
- **An empty test Foundry quits.** One that nobody has been in for 30 minutes stops itself and says so. `TEST_FOUNDRY_IDLE_MINUTES` sets the time; 0 keeps it up. A Foundry started by a session that ended used to hold the data path until someone found it.
- `pairing.md` and `harness.md` tell an agent to run `npx foundry-test stop` before it reports back.

## 0.5.1
- The guided-test panel's text can be selected.
- A check's `run` commands (`[{ label, js }]`) become buttons in the panel. Each runs its code as a macro would; what it returns, or the error it throws, shows under the button and goes in the report as the check's `outputs`. Checks no longer ask anyone to type into the console.

## 0.5.0
- **Guided tests.** The package carries a Foundry module, Guided Test (`module/`, id `guided-test`): a scene with `flags["guided-test"].checks` opens a checks panel for the GM that walks through its checks, sets the scene up for each from data (settings, documents marked with `flags["guided-test"].id`, doors, the view, a viewing token, sheets) and records the answers and notes. The panel has no close button while its scene is on view; Escape folds it to its title bar. It moved here from Penumbra, where setting keys named no module and the state report was Penumbra's own; a scene now lists the modules, settings and API calls its report reads.
- `setup` links Guided Test into every test data path, and global setup turns it on beside the module under test (`ensureModulesActive`).
- `foundry-test guide <macro>` boots the test Foundry as `open` does, or uses `--port`, and builds a guided test's scene from its macro as the active scene. `guide --report` prints every guided test's answers, notes and state. A macro that switches on a setting needing a reload answers `{ reload: true }` and runs again after it; one that builds no scene has its notifications quoted in the error.
- `foundry-test record <macro>` films a guided test from start to finish in a GPU-backed headless Chromium (Metal on macOS) and writes an MP4 with a chapter per check. A check's `hold` sets how long it is filmed.
- The `guided-test` skill: when to make a guided test, the scene flag and its actions, what makes a check readable, and checking a recording before handing it over.
- `pairing.md`: a headless Chromium draws on the GPU when launched with the ANGLE Metal switches; without them its frames come from SwiftShader.

## 0.4.0
- `foundry-test open [--no-browser]` boots the test Foundry on the first free port from `TEST_FOUNDRY_PORT`, waits for the world, prints the join URL and opens it in your browser. It is for a person and an agent looking at the same world: you join as Gamemaster, the agent as the Assistant GM.
- `create-world` adds a third user, `Assistant`, with the Assistant GM role and no password. `open` adds it to a world built before 0.4.0, in the test copy only.
- `joinAsAssistant(page)` joins as that user. An Assistant GM counts as a GM, and Foundry gives work for "the active GM" to the highest role online, so the Gamemaster's client keeps it while both are in the world.
- `skills/foundry-testing/references/pairing.md` tells an agent how to share a world with a person.

## 0.3.0
- `foundry-test create-world --system <id>` picks a preset: `worldbuilding` (the default) builds `foundry-test` as before; `pf2e` builds `pf2e-test` with PF2e and libWrapper, installing PF2e from its v14 manifest when your Data folder lacks it.
- `create-world` takes the world id from the preset and no longer reads `TEST_WORLD`.

## 0.2.1
- The module under test no longer links entries that are links themselves, such as a template's `_foundry-data`, which leads to the real Data folder.

## 0.2.0
- `foundry-test create-world [--replace]` builds the shared test world `foundry-test` in a scratch Foundry and copies it into your Data folder: Simple Worldbuilding (installed if missing), a Gamemaster and a Player with no passwords, and libWrapper, Wall Profile, Penumbra, Slow Doors and Wall Murals enabled when installed.
- Joining works on Foundry 14: its join form names the user field `userId`. 0.1.0 looked for `userid` and could not log in.
- Global setup waits for `/api/status` to report the world active before joining; Foundry answers `/join` while a launch is still loading. It checks the world and system from that status. `waitForActiveWorld(baseURL)` is exported.

## 0.1.0
- The harness from the generic template, as plain JavaScript with `.d.ts` types: `defineFoundryConfig()`, `globalSetup`, and the `test` / `expect` fixtures with `gmPage`, `playerPage` and `joinAs`.
- Specs fail on an uncaught page error and on the module's `console.error`. Global setup logs `game.release.build`.
- `foundry-test setup | start` replaces the template's `setup-test-env.ts` and `start-test-env.sh`. The module under test, and any module your Data folder links to a repo, becomes a folder of links with `packs` cloned, so the repo's packs are never locked.
- The module id comes from `module.json`; port, world and system from `TEST_FOUNDRY_PORT`, `TEST_WORLD` and `TEST_SYSTEM`.
- The `foundry` plugin with the `foundry-module`, `foundry-testing` and `foundry-pf2e` skills.
