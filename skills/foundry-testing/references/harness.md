# The foundry-test harness

## One run

```
npx playwright test
  ├─ webServer:   foundry-test start   → setup, then Foundry on :30005 with --world=$TEST_WORLD
  ├─ globalSetup: foundry-test         → join as GM, check world/system, enable the module, log the build
  └─ specs:       test/e2e/*.spec.js   → drive the UI or the module's API, assert game.*
```

Playwright serves nothing itself: the test Foundry serves the module's files from the repo.

## The test data path

`foundry-test setup` builds `test/foundry-data/` (gitignore it) from the real Foundry Data
folder: `FOUNDRY_DATA`, else `.dev-paths.json`'s `foundryData`, else the usual install paths.

- `Config/options.json` sets the port and turns UPnP off. `license.json` is copied from the real
  `Config/`. There is no `admin.txt`, so there is no admin password: specs join a world, never
  `/setup`. `open` and `guide` set one, `password`, for the person who joins.
- `systems` and `modules` are cloned on every start (copy-on-write on APFS, so seconds and a few
  MB). Clones keep the test Foundry from taking LevelDB locks on the real packs and worlds, so the
  desktop Foundry can run during a suite. Set `TEST_FOUNDRY_SKIP_SETUP=1` to boot without
  re-cloning.
- The module under test becomes a folder of links to each top-level entry of the repo, with
  `packs` cloned and `.git` and `test` left out. Edits in the repo are live after a reload. Any
  other module that the real modules folder links to a repo gets the same treatment, and a module
  folder whose `packs` links into a repo gets that one entry cloned.
- foundry-test's own Guided Test module (`module/` in this package, id `guided-test`) is linked in
  beside it. Global setup, `guide` and `record` turn it on in the world. It shows the checks panel
  for a guided test's scene (the `guided-test` skill).
- The world is cloned once and then kept until `foundry-test stop`, with whatever global setup and the specs left in it.
  `npx foundry-test setup --reset-world` re-clones it.

## Commands

```bash
npm install
npx playwright install chromium            # once
npx foundry-test create-world              # once per machine: the shared world (SKILL.md, The test world); --system pf2e for pf2e-test
npx foundry-test setup                     # optional: build the data path and see what it cloned
npm run test:e2e                           # boot Foundry if needed, run the specs (TEST_WORLD picks another world)
npx playwright test --ui                   # Playwright UI mode
npx playwright show-report test/e2e-report # the last HTML report
TEST_WORLD=my-world npx foundry-test start # just boot the test Foundry, for poking at it
npx foundry-test open                      # boot it on a free port and open the join page, to share with an agent (pairing.md)
npx foundry-test guide <macro>             # a guided test in the repo's running test Foundry, or a new one (the guided-test skill)
npx foundry-test guide --report            # the guided tests' answers and notes, as JSON
npx foundry-test export <macro> --out <dir> # a guided test's scenes as compendium source
npx foundry-test record <macro>            # film a guided test start to finish, as MP4 with a chapter per check
```

Environment: `TEST_FOUNDRY_PORT` (30005), `TEST_WORLD` (`foundry-test`), `TEST_SYSTEM` (any),
`FOUNDRY_DATA`, `FOUNDRY_APP` (the folder holding Foundry's `main.js`), `FOUNDRY_VERSION` (14,
for the versioned app name), `TEST_FOUNDRY_SKIP_SETUP=1`.

## Failures before any spec

- **`No active world at this port`** or **`No world became active`**: Foundry started without the
  world, almost always because it needs migration. Open it once in the desktop Foundry, let it
  migrate, re-run.
- **`World "foundry-test" not found`**: build the shared world with `npx foundry-test create-world`;
  for `pf2e-test`, add `--system pf2e`.
- **`http://127.0.0.1:<port> is already used`**: a Foundry that is not this repo's holds the port. Run with `TEST_FOUNDRY_PORT` set to a free
  one. Ignore Playwright's advice to set `reuseExistingServer`: the run would join the other repo's world and change its modules.
- **`Connected to world "x" but TEST_WORLD is "y"`**: this repo's Foundry was left running with another world. Stop
  it (`npx foundry-test stop --keep`) and re-run.
- **`World "x" not found`**: the message lists the worlds in the real Data folder.
- **`license.json not found`**: the real `Config/` has no licence; activate Foundry once.
- **The module stays inactive after enabling**: open the test world in the test Foundry
  (`npx foundry-test start`, then the port in a browser), enable it in Manage Modules, re-run.
- **Webserver timeout**: run `npx foundry-test start` by hand to see Foundry's own output.
- **"A test Foundry already runs on …"**: an earlier `start`, `open` or `guide` still holds the
  data path, on the port the message names. `npx foundry-test stop` stops it; if another session
  started it, ask the user first; the message and `npx foundry-test status` name the session. Stop
  every Foundry you start before you finish. `stop` deletes `test/foundry-data/`, with its worlds and
  guided-test answers: run `guide --report` first if you need the answers, or `stop --keep`.
  `test/foundry-data/Logs/` holds its logs.

## create-world failures

- **`No world preset for system "x"`**: `--system` takes `worldbuilding` or `pf2e`.
- **`Port 30005 is in use`**: another test Foundry (any repo's) holds the port. Set
  `TEST_FOUNDRY_PORT` to a free one; this changes nothing else.
- **`… is open in another process`** (with `--replace`): a Foundry has the world launched. Return
  it to setup.
- **Anything after Foundry starts**: the scratch data path is kept, and the error ends with
  Foundry's log. Delete the scratch folder once you have read it.

## Overriding the config

`defineFoundryConfig(overrides)` replaces any top-level Playwright key and merges `use`:

```js
export default defineFoundryConfig({ testDir: './e2e', use: { trace: 'on' } });
```
