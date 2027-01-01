---
name: guided-test
description: >-
  Set up a guided test in Foundry: a check scene whose checks panel walks a person through what to look at,
  sets the scene up for each check, and records their answers. Use whenever the user asks for a guided test,
  a walkthrough, checks to make in Foundry, a visual check of a change the automated tests cannot judge, or a
  video of such a run, and when a change lists things to look at in Foundry (a follow-up's "Checks to make").
  Also use to ship guided tests with a module: a test-scenes compendium, the checks panel inside the module, or the
  list of every module's tests.
---

# Guided tests

A guided test is a macro in the module's `test/scenes/` (`<name>-check-macro.js`) that builds a folder of scenes, one
for each subject. Each scene carries its own checks in `flags["guided-test"].checks`. foundry-test links its Guided
Test module into every test data path and turns it on, and that module opens the checks panel whenever a GM views such
a scene. A test without answers opens on its first check, unless that check reloads the page: then it opens on the list of
checks with Start. The panel lists every check of the test; its Start, its arrows and a press on any check open the check's scene and set it up from
data. It says what to do and what the person should see, and records Pass or Fail for each check, with a note on either when the person writes one.
It can't be closed while its scene is on view: Escape folds it to its title bar, and a double-click on the bar opens it
again. The panel has three pages: the test library, a test and a check. The menu beside the title
goes to the library, any check or the results; in the library it lists the tests. The library has the tests of every active module, in the world or in a compendium. **Hide complete** there hides the tests whose checks all passed. The test's page
lists every check with its answer and comment, comes back after the last check, and has **Copy results** and **Export results**, which copy the report as JSON or save it as a file, to paste into a Claude session or attach to it. **Hide complete** there hides the checks that passed; **Copy visible** then copies
the checks on show, with `omittedChecks` for how many it leaves out, and **Copy all** copies every check. Export and `guide --report` always hold every check. Leaving the test's scenes, or Reset in the window's ⋮ menu, puts back every setting the checks changed.

The person's browser saves the answers, and gives them back when the test is built again, so a rebuild after a fix still shows the old failures
for them to answer again. A check whose `title`, `conditions`, `you`, `expect`, `pass` or `fail` changed starts without an answer. "Clear answers" in the ⋮ menu empties the test. When a change could break checks that passed,
ask the person to clear the answers or to run those checks again.

## Commands

```bash
npx foundry-test guide test/scenes/<name>-check-macro.js     # builds the test in this repo's test Foundry and moves the person's tab to it
npx foundry-test guide <macro> --only <scene key>             # builds one scene again; answers on the others stay
npx foundry-test guide --report                               # every guided test's answers, notes and state, as JSON
npx foundry-test record <macro> [--out x.mp4] [--hold <s>]    # films the whole run, one chapter per check
npx foundry-test export <macro...> --out <dir>                # the scenes as compendium source for foundryvtt-cli
npx foundry-test panel --out <dir>                            # the checks panel, for a module that ships its tests
```

One Foundry and one tab serve every test. The first `guide` boots the repo's test Foundry (in the background, as `open`
does) and opens the join page; the person joins as Gamemaster and leaves the tab open. A later `guide` finds that
Foundry, builds as the Assistant GM in a hidden browser, makes the test's first scene active and reloads the person's
tab, which picks up new module code too. `--port <n>` names another Foundry. `record` and `export` boot their own, so
stop the shared one first (`npx foundry-test stop`), when the person is done with it. `record` needs ffmpeg for MP4
with chapters (WebM without); each check is held for its `hold` seconds, default 6.

A module can ship its tests to users as a compendium with this panel: `references/shipping.md` has the setup.

## The macro

```js
return game.modules.get("guided-test").api.build({
  test: "My module – step 4",         // the folder's name and the panel's title
  report: { modules: ["my-module"], settings: ["my-module.feature.enabled"], calls: ["my-module:status"] },
  scenes: [{
    key: "door", title: "Light at a door", data: { width: 1400, height: 1200, ... },   // Scene.create data
    make: async scene => { ... },      // walls, lights and tokens; the scene is on the canvas by then
    baseline: [actions],               // run before every check of this scene, so the order of clicks never matters
    steps: [{ title, conditions, expect, pass, fail, you, setup: [actions], press: [{ label, actions, back }], run: [{ label, js }], hold }]
  }]
});
```

- `conditions`: what is true before the person starts, stated as facts they can check: "The door is shut." Never write it
  as an instruction or an action ("Shut the door"). Name what the result depends on, and leave out anything `expect`
  already says. It opens from "Initial conditions", the first row of the footer, with a **Conditions are wrong** button, which fails the check
  and says so in its note: that failure means the setup is broken, so fix the test before the feature.
- `expect`: the expected result, as one full sentence that names the place and what is there: "The box in the middle
  of the map is blue." It is the largest text on the card.
- `pass` and `fail`: short guidance over the two buttons, "The box is blue." and "The box is any other colour." They
  help the person decide and need not cover every case. `build` refuses a check that lacks `title`, `conditions`, `expect`,
  `pass` or `fail`, and a scene with more than thirteen checks. (Tests from before 0.11.0 have `look`, the place to look, instead of `expect`, and `did`, what
  the panel did, instead of `conditions`; both still work.)
- `you` (optional): what the person does before looking. Leave it out when there is nothing to operate.
- `press`: a button for each thing the person does in the check, `[{ label, actions }]`, labelled with what it does
  ("Close the settings window"). Never describe a click the panel can make: give a button. For something with two
  states, add `back: { label, actions }`: the button then offers the way back, so the person flips between the two
  and compares. The actions are the ones `setup` takes, with `{ do: "close" }` (close the windows the check opened,
  unsaved) and `{ do: "field", name, value }` (set a field of an opened window as an edit would).
- "Run test" sets the check up again from the start. It shows only when the setup swings a door (its `ds` goes from one state to another, counting the baseline) and the check has no `press` and no `run`. Every button must do something visible each time it is pressed. To set any check up again, the person presses its letter in the bar.
- "Reset Test", on the "Initial conditions" row of every check, puts the check back at its initial conditions and takes its answer back, so it counts as not done. The note stays, and comes back with the same answer. It closes the
  windows the check opened and runs the baseline and the setup. Where "Run test" shows, it leaves out the swing, so each door stands as it did before it moved.
- `run`: buttons for anything the person would otherwise type into the console or chat,
  `[{ label, js }]`. `js` is the body of an async function, run as a macro runs; its return value (or the error it
  throws) shows under the row of buttons, with the button's name, and goes in the report as the check's `outputs`. Never ask the person to type a
  line or paste output: give them a button.
- `report.calls`: `"<module>:<api path>"`, called with no arguments; results go in the copied report and
  `guide --report`, not in the panel.

Actions (`{ do, ... }`):

| `do` | fields | effect |
|---|---|---|
| `setting` | `key: "module.key"`, `value`, `reload` | sets a world setting; `reload: true` reloads the page and the check carries on |
| `scene` | `changes` | updates the scene |
| `update` | `type`, `id`, `changes` | updates a document the macro marked |
| `sheet` | `type`, `id`, `position` | opens its sheet beside the panel, or at `position` (`{ left, top, width, height }`) |
| `open` | `what: "settings" \| "sceneConfig"`, `position` | opens the settings window or the scene's configuration, likewise; the next check closes it unsaved |
| `viewer` | `id`, `x`, `y` | moves a marked token and controls it |
| `gm` | | releases tokens, on the token layer |
| `pan` | `x`, `y`, `scale` | moves the view |
| `run` | `js` | runs code on the check's scene, as a `run` button does; an error stops the setup and shows in a notification |

Mark a document a step acts on with `flags: { "guided-test": { id: "door" } }`. A door moved twice in one check waits
for its first swing, so both moves show.

A macro that needs a setting that takes effect on reload sets it and answers `{ reload: true }`; foundry-test reloads
and runs it again. Check the module under test is active before reading its settings, and say so in a notification
when something is missing: foundry-test quotes a macro's notifications when it returns no scene.

## Grouping the checks

Group the checks before writing the macro. A group is a scene: the panel numbers it, heads its checks with its title in the
menu and the results, and gives it a bar of its own.

1. List every check, then sort them by what they look at: "Moonlight", "Lamps and spotlights", "Bounce".
2. Give each group three to eight checks. Thirteen, a to m, is the most the panel's bar fits, and `build` refuses a scene with more.
3. Title each group with its subject in a few words. "More roofs" and "Roofs, part 2" are no subject: find the difference.
4. Put the groups in the order a person would learn the feature, the plain case first.

Groups can share a map. Write `make` and `data` once and give each scene its own `key`, `title`, `baseline` and `steps`:

```js
const house = { data, make: buildHouse };
scenes: [
  { ...house, key: "moonlight", title: "Moonlight", baseline: [...base, ...only("sun")], steps: moonlight },
  { ...house, key: "lamps", title: "Lamps and spotlights", baseline: [...base, ...only("lamp")], steps: lamps },
]
```

When a change adds checks to a test, sort them into its groups again. Split a group that has grown past eight when it
holds two subjects, and always before it passes thirteen.

## Writing the checks

- Take the checks from the change's own list (a follow-up document's "Checks to make", a PR's test plan). One
  scene per subject, holding only what its checks need.
- Keep each field short enough to read at a glance: a title of six words or fewer, and one or two sentences in `conditions`, `you`, `expect`, `pass` and `fail`.
- One check, one thing to verify. Split a check whose `expect` needs two looks. "Moves smoothly", "looks right" and "as
  before" can't be answered: name the place and what is there.
- State a fact, never a question of taste. Whether something looks good, natural or smooth is for the person to judge, so no check asks it.
- When a number decides, or the difference is too faint to see, give a button that reads it and state the limit in
  `pass` ("55 frames a second or more").
- Read the code before writing `expect`. A check that expects what the code never does fails for ever.
- Name only what shows. Walls and light icons are invisible on the token layer the panel uses: outline or label them
  with a Drawing (`interface: true`).
- Isolate the subject. Leave out every other light, token or effect whose look could be mistaken for the one under
  check; a spotlight's wedge beside a pillar reads as a directional light's shadow.
- Make the subject reach what the check names: a lamp's radius must cover the pillar whose shadow it asks about.
- Frame it clear of the panel and the hotbar. The panel is 520 px wide at the top left (x 120 to 640 at 1440 px);
  the hotbar covers the bottom 150 px. Pan so the subject sits right of centre.
- Keep a comparison (feature on, then off) in one scene, at one view.
- Open a window at its own size, as a person would meet it. Set `left` and `top` in `position` to clear the subject, and leave out `width` and
  `height`: a window forced short hides the fields under check and shows the person something the module never does.
- The initial conditions describe the start the test intends, and the screen matches them. Name each state the result depends on by
  what shows it: "Light Type reads Spotlight, and an oval of light lies below the lamp." The scene's title and the document's flags
  prove nothing: a spotlight with its feature off is drawn as a point light.
- Give `baseline` or `setup` an action for everything the check's buttons, its commands and the person can change, so Reset Test
  restores it: the walker's place, a door's state, a light's settings. When a button's code or the person creates or deletes
  something, a `{ do: "run", js }` action in `baseline` clears it: a painted heightmap, new walls, an open editor. It runs before every check, so
  have it test for what it clears and do nothing on a clean scene. Use the other actions wherever they reach. Add no button whose only job is to set the check up again.
- `setup` on a check without buttons moves a door only when the swing is the thing to watch. When the door just stands open, leave its
  state out of `baseline` and set it in each check's `setup`; otherwise Reset Test shuts it.
- When a wrong start could still pass the check, open `you` with the look that proves the start, for the conditions are folded away:
  "First look at Light Type: Spotlight is highlighted. If it is not, open Initial conditions and press Conditions are wrong."
- Set every world setting a check depends on in its `baseline` or `setup`, features that are on by default included: they are part of
  its initial conditions, and another test or the person may have switched one off. The macro's own switches do not count, for they run
  once, when the test is built, and never for a test imported from a compendium. The panel puts the person's own values back afterwards.
  Before handing a test over, switch the module's features off, open the test and see that its first check still shows what it should.
- Give a door check `hold` long enough for the swing.

## Before handing it over

Run `npx foundry-test record <macro>` and look at frames from each chapter
(`ffmpeg -ss <t> -i run.mp4 -frames:v 1 f.png`). A check whose frame does not show what its `expect` says is a
check to fix before a person spends time on it. Compare each frame with the check's `conditions` too, one fact at a time: every
fact shows, or the setup is wrong. Then start `guide` for the person and give them the join URL.

When they are done, read `guide --report`, or the results they paste or attach. Read the notes on passes too: they hold what the person noticed
beyond the check. For each fail, reproduce the look, measure it
where you can (pixel brightness in a region, a feature's `diagnose()`), and report the cause with the evidence.
