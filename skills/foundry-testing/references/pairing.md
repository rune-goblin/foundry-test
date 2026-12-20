# Sharing a Foundry world with the user

A person and an agent join the same test world: the person sees real rendering and judges it, the
agent drives the scene, reads state and takes screenshots. Use it for visual checks, for a bug the
user describes but you can't reproduce from tests, and for trying a UI together.

## Start

```bash
npx foundry-test open        # run it in the background; it stays up until stopped
```

It builds the test data path, boots Foundry on the first free port from `TEST_FOUNDRY_PORT`
(30005), waits for the world, prints the join URL and opens it in the user's browser. Read the
port from its output. The module under test is linked to the repo, so a page reload picks up your
edits to scripts, styles and language files.

## Roles

- The user joins as **Gamemaster**.
- You join as **Assistant**, an Assistant GM with no password. `open` adds the user to a world
  that lacks one, in the test copy only.

Foundry disables a user in the join list while that user is online, so two sessions cannot share
the Gamemaster. An Assistant GM passes `game.user.isGM` and can edit scenes, documents and world
settings. `game.users.activeGM` is the highest role online, so code that runs "on the active GM"
runs on the user's client while both are in the world, and on yours when you are alone. Code that
tests only `game.user.isGM` runs on both clients: a doubled effect while paired is a finding to
report, and the fix is `game.user.isActiveGM`.

## Browser

Join through the Chrome browser tools, in a tab of your own. Ask before opening the browser unless
the user has already asked you to join.

A headless Playwright Chromium draws WebGL in software by default (SwiftShader): its frames are slow
and no evidence of how something renders. Launched with `--use-angle=metal --enable-gpu
--ignore-gpu-blocklist` on macOS it draws on the GPU, and its frames match the desktop app's.
`launchBrowser()` in `src/guided.js` does that, and `foundry-test record` films with it.

Joining through Playwright is right for set-up work with nothing to look at:

```js
import { chromium } from '@playwright/test';
import { joinAsAssistant } from 'foundry-test';
const page = await (await chromium.launch()).newPage({ baseURL: 'http://localhost:30005' });
await joinAsAssistant(page);
```

## Working in the shared world

- Documents, scene flags and world settings are shared: the user sees every change you make. Say
  what you are about to change when it will move their view or their scene.
- The view, the active layer, selection and client settings are yours alone. Pan, zoom and hide
  windows in your own tab freely.
- To look at one thing, isolate it: hide the other lights, zoom in, take the screenshot, then put
  back what you hid.
- Read the module's own diagnosis (`api.status()`, a feature's `diagnose()`) beside the picture.
  A frame shows what is wrong; the diagnosis shows why.
- A world setting that needs a reload leaves the user's page stale. Tell them to press F5.
- Before you finish, restore what you changed: settings, hidden documents, door states, and any
  test answers you recorded.

## Stop

Stop the `open` process you started, by its task or process id, when the user is done. Leave any
other Foundry on the machine alone.
