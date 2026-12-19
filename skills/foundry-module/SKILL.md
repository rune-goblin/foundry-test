---
name: foundry-module
description: >-
  Authoring Foundry VTT modules against Foundry v14 APIs only (ApplicationV2 / DialogV2 /
  DataModel, never the v1 namespace), plus the TypeScript, Svelte 5 and Vite conventions of
  modules built from the runegoblin templates. Use whenever working inside a Foundry module
  repo: editing module.json, esmodules, hooks, settings, document flags, compendium packs
  (the fvtt CLI), an ApplicationV2 window, a Svelte UI mounted in one, the Vite lib build, or
  multi-client state sync. Trigger even when the user only mentions Foundry, a game system,
  ApplicationV2, foundry packs, hooks, or a module.json; don't wait to be named.
---

# Foundry VTT module authoring

Conventions and APIs for the runegoblin family of Foundry modules. Nothing here assumes a game
system: a module runs under whatever system the world uses, and system coupling is something you
add deliberately (a `relationships.systems` entry in `module.json`, a `game.system.id` guard).
For a Pathfinder 2e module, also load the `foundry-pf2e` skill. For tests, load `foundry-testing`.

Two kinds of module follow these rules:

- **Template-built modules** come from `runegoblin-foundrytemplate-generic` (or the PF2e
  `runegoblin-foundrytemplate`): compendium content in `packs/` plus a TypeScript + Svelte 5
  esmodule in `src/`, built by Vite into `dist/<id>.js` + `.css`. A `vite.config.ts` and a
  `src/` folder mark one. Start a new module from a template with `npm run init -- <new-id>`.
- **Plain JavaScript modules** (Penumbra, Slow Doors, Wall Profile) ship their source as is, with
  no build step. Follow the repo's own style and its HANDOFF or README; the TypeScript, Svelte
  and Vite rules below do not apply to them.

## Rules that override defaults

**1. v14 only, no v1 APIs (every module).** Use only current Foundry APIs under the `foundry.*`
tree. Never the v1 namespace or deprecated globals: no `foundry.appv1`; no bare `Application` /
`FormApplication` / `Dialog`; no bare `mergeObject` / `duplicate` / `getProperty` (use the
`foundry.utils.*` forms). Every window is an **ApplicationV2**
(`foundry.applications.api.ApplicationV2`); dialogs are **DialogV2**
(`foundry.applications.api.DialogV2`); structured data is `foundry.abstract.DataModel` with
`defineSchema()`. If a class seems to exist only in v1, find its V2 replacement before writing it.

**2. TypeScript everywhere, including tooling (template-built modules).** App code,
`vite.config.ts`, `svelte.config.ts`, and Node scripts (`scripts/*.ts`) are all TypeScript. Run
scripts with `node scripts/foo.ts`; Node ≥22.18 strips types by default, so no `tsx`/`ts-node`.
Don't introduce `.mjs`/`.js` tooling unless a tool's config loader requires it.

## Reference files

Load the one that fits the task; don't read them all up front.

- **`references/foundry-api.md`**: the API surface: `foundry.*` namespaces, `game.*`, hooks and
  lifecycle, documents and flags, settings, the packs runtime API, ambient globals, and where the
  authoritative docs live. Read when writing hooks, settings, flags, or any Foundry API call.
- **`references/svelte-in-applicationv2.md`** (template-built): a thin ApplicationV2 shell that
  `mount()`s a Svelte 5 component (`unmount()` on close), the `*.svelte` shim, and Svelte's own AI
  tooling. Read when building or editing a Svelte UI.
- **`references/vite-build.md`** (template-built): the lib config emitting one `.js` + one `.css`,
  the `@` alias, what is and isn't bundled, the release zip, and why `npm run check` is separate.
- **`references/packs-cli.md`**: compendium packs: the `fvtt` pack/unpack workflow, the LevelDB
  lock, `_key`, registering packs in `module.json`, and distribution (raw compendia vs. a derived
  Adventure pack). Its build scripts are the template's; the rest applies to any module.
- **`references/multi-client-sync.md`**: keeping state consistent across connected clients:
  document-flag propagation vs. raw socket, GM-authority request/reply, race safety. Read only
  when state must sync across clients.

## Essentials

**Module identity.** The module id is the key for flags, settings, the socket channel
(`module.<id>`), and pack names (`<id>.<pack>`). Keep it in one `MODULE_ID` constant.

**Public API.** Expose it the Foundry way: `game.modules.get(MODULE_ID).api = {...}` (on `ready`,
or earlier if dependents need it). Don't attach to `game`. In TypeScript, `api` isn't a typed
field on `Module`, so cast at the assignment: `(module as { api?: T }).api`.

**Localization.** User-facing strings live in `lang/en.json` under `<id>.*` and are read with
`game.i18n.localize('<id>.key')` / `format(key, data)`. `lang/` ships in the release zip.

**Flags for state.** Persisted module state lives in document flags: `doc.getFlag('<id>', key)` /
`setFlag(...)` / `unsetFlag(...)`. For structured data use `foundry.abstract.DataModel` +
`static defineSchema()`.

**Targeting a system.** To require a system, add a `relationships.systems` entry to
`module.json`; to adapt, branch on `game.system.id` at runtime. In template-built modules,
system document types (`actor.system.*`) are untyped by fvtt-types: declare them through
`fvtt-types/configuration` declaration merging, as `src/fvtt-config.d.ts` does for settings.

**Authoritative docs.** Official reference: https://foundryvtt.com/api/ (pick the v14 build).
The `fvtt-types` typedefs (`node_modules/fvtt-types/src/`) are what `tsc` checks in a
template-built module. On conflict, trust the typedefs for what compiles, the docs for what runs.
