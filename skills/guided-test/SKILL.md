---
name: guided-test
description: >-
  Set up a guided test in Foundry: a check scene whose checks panel walks a person through what to look at,
  sets the scene up for each check, and records their answers. Use whenever the user asks for a guided test,
  a walkthrough, checks to make in Foundry, a visual check of a change the automated tests cannot judge, or a
  video of such a run, and when a change lists things to look at in Foundry (a follow-up's "Checks to make").
---

# Guided tests

A guided test is a macro in the module's `test/scenes/` (`<name>-check-macro.js`) that builds one scene. The scene
carries its checks in `flags["guided-test"].checks`. foundry-test links its Guided Test module into every test data
path and turns it on, and that module opens the checks panel whenever a GM views such a scene. The panel's Start and
arrows walk the checks. The panel can't be closed while its scene is on view: Escape folds it to its title bar,
and a double-click on the bar opens it again. Each check sets the scene up from data, says what it did, what the person should see and
what they do, and records Looks as described or Looks different, with notes.

## Commands

```bash
npx foundry-test guide test/scenes/<name>-check-macro.js     # boots the test Foundry, builds the scene, opens the join page
npx foundry-test guide <macro> --port <n>                     # builds it in a Foundry already running there
npx foundry-test guide --report --port <n>                    # every guided test's answers, notes and state, as JSON
npx foundry-test record <macro> [--out x.mp4] [--hold <s>]    # films the whole run, one chapter per check
```

`guide` without `--port` runs in the background like `open`: the person joins as Gamemaster and the panel is there.
With `--port`, foundry-test joins as the Assistant GM and the scene becomes the active one, so it moves the person's
view. `record` boots its own Foundry on a free port (or uses `--port`), films in a GPU-backed headless Chromium, and
needs ffmpeg for MP4 with chapters (WebM without). Each check is held for its `hold` seconds, default 6.

## The scene flag

```js
await scene.update({ "flags.guided-test.checks": {
  title: "My module – step 4 check",
  baseline: [actions],               // run before every check, so the order of clicks never matters
  steps: [{ group, title, did, text, you, setup: [actions], run: [{ label, js }], hold }],
  report: { modules: ["my-module"], settings: ["my-module.feature.enabled"], calls: ["my-module:status"] }
} });
return { scene: scene.id };          // the macro's value: foundry-test reads the id
```

- `run`: buttons for anything the person would otherwise type into the console or chat,
  `[{ label, js }]`. `js` is the body of an async function, run as a macro runs; its return value (or the error it
  throws) shows under the button and goes in the report as the check's `outputs`. Never ask the person to type a
  line or paste output: give them a button.
- `group` names a station; the panel labels checks 1a, 1b, 2a by group and place.
- `did`: what the panel just did, in the past tense. `text`: what the person should see, concrete enough to judge
  ("the south half of the room is dark"), with the failure stated when it is not obvious. `you`: what they do, or
  that there is nothing to operate.
- `report.calls`: `"<module>:<api path>"`, called with no arguments; results go in the copied report and
  `guide --report`, not in the panel.

Actions (`{ do, ... }`):

| `do` | fields | effect |
|---|---|---|
| `setting` | `key: "module.key"`, `value`, `reload` | sets a world setting; `reload: true` reloads the page and the check carries on |
| `scene` | `changes` | updates the scene |
| `update` | `type`, `id`, `changes` | updates a document the macro marked |
| `sheet` | `type`, `id` | opens its sheet |
| `open` | `what: "settings" \| "sceneConfig"` | opens the settings window or the scene's configuration |
| `viewer` | `id`, `x`, `y` | moves a marked token and controls it |
| `gm` | | releases tokens, on the token layer |
| `pan` | `x`, `y`, `scale` | moves the view |

Mark a document a step acts on with `flags: { "guided-test": { id: "door" } }`. A door moved twice in one check waits
for its first swing, so both moves show.

A macro that needs a setting that takes effect on reload sets it and answers `{ reload: true }`; foundry-test reloads
and runs it again. Check the module under test is active before reading its settings, and say so in a notification
when something is missing: foundry-test quotes a macro's notifications when it returns no scene.

## Writing the checks

- Take the checks from the change's own list (a follow-up document's "Checks to make", a PR's test plan). One
  station per subject, labelled with a Drawing.
- Isolate the subject. Hide every other light, token or effect whose look could be mistaken for the one under
  check; a spotlight's wedge beside a pillar reads as a directional light's shadow. Use `baseline` to show them
  again.
- Make the subject reach what the check names: a lamp's radius must cover the pillar whose shadow it asks about.
- Frame it clear of the panel and the hotbar. The panel is 460 px wide at the top left (x 120 to 580 at 1440 px);
  the hotbar covers the bottom 150 px. Pan so the subject sits right of centre.
- Pair a look with its comparison (feature on, then off) and say in `text` how the two differ.
- End with a check that puts everything back: every setting the checks switched, doors, hidden documents.
- Give a door check `hold` long enough for the swing.

## Before handing it over

Run `npx foundry-test record <macro>` and look at frames from each chapter
(`ffmpeg -ss <t> -i run.mp4 -frames:v 1 f.png`). A check whose frame does not show what its `text` says is a
check to fix before a person spends time on it. Then start `guide` for the person and give them the join URL.

When they are done, read `guide --report --port <n>`, and for each Looks different, reproduce the look, measure it
where you can (pixel brightness in a region, a feature's `diagnose()`), and report the cause with the evidence.
