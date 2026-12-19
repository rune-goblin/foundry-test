# Move 12 modules onto foundry-test

You can start this plan in a fresh session. It covers step 0 (foundry-test 0.3.0 and the `pf2e-test` world) and the migration. Step 0 runs first in the same session, because the modules pin 0.3.0.

## Context
- **foundry-test:** the package, with a Claude plugin, lives at `~/Documents/repos/runegoblin/foundry-test` (public, rune-goblin/foundry-test, now 0.2.1). It provides `defineFoundryConfig`, `test` / `expect` with `gmPage`, `playerPage`, `joinAs` and `moduleId` fixtures, `npx foundry-test setup | start | create-world`, and the skills `foundry-module`, `foundry-testing` and `foundry-pf2e`.
- **Worked examples:** the template migrations. Run `git show bee5c35` in `~/Documents/repos/runegoblin/modules/runegoblin-foundrytemplate-generic`, and `git show 098bbb2` in `~/Documents/repos/runegoblin/modules/runegoblin-foundrytemplate` (the PF2e version, which sets TEST_WORLD and TEST_SYSTEM in `playwright.config.ts`).
- **Foundry:** the licensed Foundry v14 lives in `~/Library/Application Support/FoundryVTT/Data`. Its worlds are `foundry-test` (Simple Worldbuilding), `stolen-lands` (pf2e plus Kingmaker, 1.5 GB) and `decagone`. Use `TEST_FOUNDRY_PORT=30015`, because another project often holds 30005.
- **Landing:** everything goes straight to `main` (`master` for pitax-talent) once tests pass. No branches, no PRs.

## Step 0: foundry-test 0.3.0
- `create-world` takes `--system <id>`, default `worldbuilding`. Each system has a preset with its manifest, world id and modules to enable: worldbuilding builds `foundry-test` with today's list, and pf2e builds `pf2e-test` with `lib-wrapper`. Look up and check the pf2e manifest URL; pf2e is installed, so nothing downloads here.
- Add tests to `test/create-world.test.js` with the fake app. Update the `foundry-testing` skill, the README and CHANGELOG, and bump to 0.3.0. Run `npm test` and `npm run check`, push to `main`, and push tag `0.3.0`.
- Run `npx foundry-test create-world --system pf2e`, then check `worlds/pf2e-test`: system pf2e, users Gamemaster and Player with no passwords.

## Modules, under `~/Documents/repos/runegoblin/modules/`
- **chat-filters:** generic, world `foundry-test`. Its specs open a player browser with `joinAs`, `newFoundryContext` and `waitForModuleActive`. This is the pilot, migrated by Opus.
- **pf2e-test world:** flip-timer, marks-mods, pf2e-encounter-builder (it has no `ci.yml`), pf2e-trooper, tears-of-stone and tatzleford-tempest (no specs).
- **pitax (no specs):** world `pf2e-test`.
- **pitax-talent:** old world `km-test`, which doesn't exist; branch `master`. It uses `joinAs`. Use `pf2e-test` unless its specs need Kingmaker content; if so, use `stolen-lands`.
- **points-of-interest:** uses `joinAs`. Keep its own `.claude/skills/wall-tracing`. Kingmaker is only recommended, so try `pf2e-test`.
- **kingmaker-cyclops-thresholders:** requires `pf2e-kingmaker`, so it uses world `stolen-lands`. It uses `joinAs`.
- **pf2e-creature-crispr:** 22 specs, old world `pf2e-tesbed`. Move its helpers from `fixtures/foundry-clients.ts` (`openBuilder`, `readCreature` and others) into `src/tests/e2e/helpers.ts`, next to `creature-ui.ts`. `convert-troop.spec.ts` mentions Kingmaker, so check whether it needs `stolen-lands`.
- **Skipped:** mothership-decagone and mothership-rpg, which have unfinished work.

## Recipe for each module
1. Pull `main`, and stop if the working tree isn't clean.
2. Compare the module's `.claude/skills/foundry-*` copy with the template's copy, and report any edits before deleting it.
3. Delete `scripts/setup-test-env.ts`, `scripts/start-test-env.sh`, `src/tests/e2e/global-setup.ts`, `src/tests/e2e/fixtures/foundry-clients.ts`, `src/tests/e2e/README.md` and the `foundry-*` skill.
4. Add `foundry-test: github:rune-goblin/foundry-test#0.3.0` and `.claude/settings.json` (copy it from the template). `playwright.config.ts` becomes `defineFoundryConfig`, setting TEST_WORLD and TEST_SYSTEM only when the world isn't the default.
5. Specs import from `foundry-test` and use `moduleId`, `playerPage` or `joinAs` in place of the old helpers. Add `src/tests/e2e/globals.d.ts`.
6. Copy the template's changes to package scripts, `.gitignore` (`test/e2e-report/`, `test/e2e-results/`), CLAUDE.md, README, CHANGELOG and `removeExampleFiles.ts`.
7. Run `npm install`, `npm run check`, `npm run check:e2e` and `npm test`. Check that nothing still references `setup-test-env`, `start-test-env`, `fixtures/foundry-clients` or `.claude/skills/foundry-`.

## Orchestration (Workflow tool; you asked for Sonnet agents under one Opus thread)
- Opus does step 0 and migrates chat-filters, then sends both diffs to the agents as the example.
- About 6 Sonnet agents take two modules each, with crispr on its own. They run steps 1–7, never start Foundry and never push, and report what they changed and every judgment call.
- Opus reviews each diff, then runs `TEST_FOUNDRY_PORT=30015 npm run test:e2e` for one module at a time. It fixes or sends back failures, commits, pushes to `main`, and checks that CI passes.
- Afterwards, update `docs/plans/foundry-test-package.md` in Penumbra (Later section) and the `foundry-test-plan` memory.
