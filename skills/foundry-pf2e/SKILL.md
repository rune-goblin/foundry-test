---
name: foundry-pf2e
description: >-
  Pathfinder 2e (PF2e) add-on to the foundry-module skill: the foundry-pf2e typedefs,
  GamePF2e, PF2e packs, rule-element UUIDs that must stay in compendia, and testing
  against a pf2e world. Use together with foundry-module whenever a Foundry module
  targets the pf2e system: its module.json names pf2e, it reads actor.system data from
  PF2e, it imports foundry-pf2e types, or the user mentions PF2e, Pathfinder, Kingmaker
  or ReignMaker in a module repo.
---

# PF2e modules

Everything in `foundry-module` applies, and `foundry-testing` for tests. This skill adds what
changes when the module targets the `pf2e` system. New PF2e modules start from the
`runegoblin-foundrytemplate` template (`npm run init -- <new-id>`), which binds to pf2e.

## Types

- The `foundry-pf2e` typedefs (`node_modules/foundry-pf2e/types/`) replace `fvtt-types`. They
  supply the ambient globals (`game`, `ui`, `canvas`, `CONFIG`, `CONST`, `Hooks`, `foundry`,
  `Roll`) and add the PF2e document classes and `system` data.
- In a PF2e world `game` is typed `GamePF2e`; actors and items carry typed `system` data, so no
  declaration merging is needed for `actor.system.*`.
- `npm run check` runs `svelte-check && tsc --noEmit` against those types.

## Binding to the system

- `module.json` names the system:
  `"relationships": { "systems": [{ "id": "pf2e", "type": "system", "compatibility": { "minimum": "8.0.0" } }] }`.
- Module ids start with `pf2e-` (`pf2e-my-module`).

## Packs

- Actor and Item packs declare `"system": "pf2e"` in `module.json`.
- A document referenced by UUID from PF2e data, such as an `Aura` rule element's
  `effects[].uuid`, must stay in a compendium. Importing it into the world breaks the reference.
  Keep such documents out of any Adventure pack.
- PF2e premium content modules merge errata into their compendia; content that tracks errata
  belongs in a compendium, not an Adventure.

## Multi-client sync

The runegoblin `pf2e-reignmaker` module is the worked reference for `multi-client-sync.md`'s
pattern (Svelte stores fed by document hooks). It is Svelte 4: translate its snippets to Svelte 5
runes when you copy from them.

## Testing

Point the harness at a pf2e world and pin the system, so a stray server on another system fails
global setup:

```bash
TEST_WORLD=<pf2e-world> TEST_SYSTEM=pf2e npm run test:e2e
```
