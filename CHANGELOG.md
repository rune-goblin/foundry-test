# Changelog

## 0.1.0
- The harness from the generic template, as plain JavaScript with `.d.ts` types: `defineFoundryConfig()`, `globalSetup`, and the `test` / `expect` fixtures with `gmPage`, `playerPage` and `joinAs`.
- Specs fail on an uncaught page error and on the module's `console.error`. Global setup logs `game.release.build`.
- `foundry-test setup | start` replaces the template's `setup-test-env.ts` and `start-test-env.sh`. The module under test, and any module your Data folder links to a repo, becomes a folder of links with `packs` cloned, so the repo's packs are never locked.
- The module id comes from `module.json`; port, world and system from `TEST_FOUNDRY_PORT`, `TEST_WORLD` and `TEST_SYSTEM`.
- The `foundry` plugin with the `foundry-module`, `foundry-testing` and `foundry-pf2e` skills.
