# Changelog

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
