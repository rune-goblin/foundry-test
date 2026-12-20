import { FLAG, shown, splitKey, stateRows, stepLabel, tally } from "./steps.js";

const L = key => game.i18n.localize(`GUIDED_TEST.${key}`);

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const readChecks = scene => scene.getFlag(FLAG, "checks");

function moduleVersion(id) {
  const mod = game.modules.get(id);
  if (!mod) return "not installed";
  return mod.active ? mod.version : `${mod.version} (off)`;
}

function settingValue(key) {
  const [namespace, name] = splitKey(key);
  try { return game.settings.get(namespace, name); }
  catch (err) { return `unreadable: ${err.message}`; }
}

/** "penumbra:softShadows.diagnose" calls game.modules.get("penumbra").api.softShadows.diagnose(). */
function callApi(spec) {
  const [id, path] = spec.split(":");
  const mod = game.modules.get(id);
  if (!mod?.active) return `${id} is not active`;
  if (!mod.api) return `${id} has no api`;
  const fn = foundry.utils.getProperty(mod.api, path);
  if (typeof fn !== "function") return `${id}'s api has no function ${path}`;
  try { return fn(); }
  catch (err) {
    console.error(`${FLAG} | ${spec} failed`, err);
    return `failed: ${err.message}`;
  }
}

export function checkState(checks) {
  const report = checks.report ?? {};
  return {
    foundry: game.version,
    system: `${game.system.id} ${game.system.version}`,
    modules: Object.fromEntries((report.modules ?? []).map(id => [id, moduleVersion(id)])),
    settings: Object.fromEntries((report.settings ?? []).map(key => [key, settingValue(key)])),
    calls: Object.fromEntries((report.calls ?? []).map(spec => [spec, callApi(spec)])),
  };
}

export function checkReport(scene) {
  const checks = readChecks(scene);
  const results = checks.results ?? {};
  return {
    scene: scene.name,
    state: checkState(checks),
    checks: checks.steps.map((step, i) => ({
      label: stepLabel(checks.steps, i), group: step.group, title: step.title, result: results[i] ?? "unchecked",
      ...(checks.outputs?.[i] ? { outputs: checks.outputs[i] } : {}),
    })),
    notes: checks.notes ?? "",
  };
}

function marked(scene, type, id) {
  const doc = scene.getEmbeddedCollection(type).find(d => d.getFlag(FLAG, "id") === id);
  if (!doc) throw new Error(`the scene has no ${type} marked "${id}"`);
  return doc;
}

const OPENERS = {
  settings: () => game.settings.sheet.render({ force: true }),
  sceneConfig: scene => scene.sheet.render({ force: true }),
};

const ACTIONS = {
  setting: (scene, { key, value }) => {
    const [namespace, name] = splitKey(key);
    return game.settings.get(namespace, name) === value ? null : game.settings.set(namespace, name, value);
  },
  scene: (scene, { changes }) => scene.update(changes),
  update: (scene, { type, id, changes }) => marked(scene, type, id).update(changes),
  sheet: (scene, { type, id }) => marked(scene, type, id).sheet.render({ force: true }),
  open: (scene, { what }) => OPENERS[what](scene),
  // Foundry shows door icons on the token layer only.
  gm: () => { canvas.tokens.activate(); canvas.tokens.releaseAll(); },
  viewer: async (scene, { id, x, y }) => {
    const token = marked(scene, "Token", id);
    await token.move([{ x, y, action: "displace" }]);
    canvas.tokens.activate();
    token.object.control({ releaseOthers: true });
  },
  pan: (scene, { x, y, scale }) => canvas.animatePan({ x, y, scale, duration: 300 }),
};

const movesDoor = action => action.do === "update" && action.type === "Wall" && action.changes.ds !== undefined;

/** How long to wait after a door's move: its whole swing when a later action moves the same door again, so both moves show. */
const movedAgain = (action, later) => later.some(next => movesDoor(next) && next.id === action.id);

function doorSwing(scene, action, later) {
  if (!movesDoor(action) || !movedAgain(action, later)) return 0;
  const door = marked(scene, "Wall", action.id);
  return door.ds === action.changes.ds ? 0 : (door.animation?.duration ?? 0) + 250;
}

const stepActions = (checks, index) => [...checks.baseline, ...(index === null ? [] : checks.steps[index].setup)];

function changesOnReload(action) {
  if (action.do !== "setting" || action.reload !== true) return false;
  const [namespace, name] = splitKey(action.key);
  return game.settings.get(namespace, name) !== action.value;
}

/** Whether showing the step changes a setting that takes effect on reload. */
export const willReload = (scene, index) => stepActions(readChecks(scene), index).some(changesOnReload);

/** A step's view (null: none): the scene's baseline first, so every step starts from the same state whatever was shown before. */
export async function showStep(scene, index) {
  const actions = stepActions(readChecks(scene), index);
  const reload = actions.some(changesOnReload);
  for (const [i, action] of actions.entries()) {
    const run = ACTIONS[action.do];
    if (!run) throw new Error(`unknown check action "${action.do}"`);
    const swing = doorSwing(scene, action, actions.slice(i + 1));
    await run(scene, action);
    if (swing) await new Promise(resolve => setTimeout(resolve, swing));
  }
  return reload;
}

const GLYPH = { pass: "✓", fail: "✗" };

const button = (label, onClick, { disabled = false, className = "" } = {}) => {
  const b = el("button", { type: "button", textContent: L(label), disabled, className });
  b.addEventListener("click", onClick);
  return b;
};

function stepRow(app, checks, index) {
  const step = checks.steps[index];
  const result = checks.results?.[index];
  const show = el("button", { type: "button", className: "gt-show", textContent: step.title, title: L("Show") });
  show.addEventListener("click", () => app.show(index));
  const row = el("li", { className: `gt-item ${result ?? ""}` }, [
    el("span", { className: "gt-mark", textContent: GLYPH[result] ?? stepLabel(checks.steps, index), title: L(result ? (result === "pass" ? "Pass" : "Fail") : "Unanswered") }), show,
  ]);
  row.classList.toggle("current", app.at === index);
  return row;
}

function introCard(app) {
  return el("div", { className: "gt-card" }, [
    el("h3", { textContent: L("IntroTitle") }),
    el("ol", { className: "gt-how" }, ["Intro1", "Intro2", "Intro3"].map(key => el("li", { textContent: L(key) }))),
    button("Start", () => app.show(0), { className: "gt-go" }),
  ]);
}

const AsyncFunction = (async () => {}).constructor;

/** Runs a step's command as a macro would and keeps what it returned (or threw) on the scene, under the check. */
async function runCommand(scene, at, index, command) {
  let output;
  try { output = shown(await new AsyncFunction(command.js)()); }
  catch (err) {
    console.error(`${FLAG} | "${command.label}" failed`, err);
    output = `Error: ${err.message}`;
  }
  await scene.update({ [`flags.${FLAG}.checks.outputs.${at}.${index}`]: { label: command.label, output } });
}

function commands(app, checks, step) {
  const { scene, at } = app;
  return (step.run ?? []).map((command, i) => {
    const kept = checks.outputs?.[at]?.[i];
    const run = el("button", { type: "button", className: "gt-run", textContent: command.label });
    run.addEventListener("click", () => runCommand(scene, at, i, command));
    return el("div", { className: "gt-command" }, [
      run,
      el("code", { className: "gt-code", textContent: command.js }),
      ...(kept ? [el("pre", { className: "gt-output", textContent: kept.output })] : []),
    ]);
  });
}

function currentCard(app, checks) {
  const { scene, at } = app;
  if (at === null) return introCard(app);
  const step = checks.steps[at];
  const result = checks.results?.[at];
  const last = checks.steps.length - 1;
  const verdict = (value, label) => {
    const b = button(label, async () => {
      const cleared = result === value;
      await scene.update({ [`flags.${FLAG}.checks.results.${at}`]: cleared ? null : value });
      if (!cleared && at < last) await app.show(at + 1);
    }, { className: `gt-verdict ${value}` });
    b.classList.toggle("active", result === value);
    return b;
  };
  return el("div", { className: "gt-card" }, [
    el("div", { className: "gt-where", textContent: `${L("Check")} ${stepLabel(checks.steps, at)} · ${step.group}` }),
    el("h3", { textContent: step.title }),
    ...(step.did ? [el("div", { className: "gt-label", textContent: L("Did") }), el("p", { textContent: step.did })] : []),
    el("div", { className: "gt-label", textContent: L("Expect") }),
    el("p", { textContent: step.text }),
    ...(step.you ? [el("div", { className: "gt-label", textContent: L("You") }), el("p", { textContent: step.you })] : []),
    ...commands(app, checks, step),
    el("div", { className: "gt-verdicts" }, [verdict("pass", "Pass"), verdict("fail", "Fail")]),
    button("Again", () => app.show(at), { className: "gt-again" }),
  ]);
}

function bar(app, checks) {
  const { at } = app;
  const count = tally(checks.steps, checks.results);
  const arrow = (label, glyph, to, disabled) => {
    const b = el("button", { type: "button", className: "gt-arrow", textContent: glyph, title: L(label), ariaLabel: L(label), disabled });
    b.addEventListener("click", () => app.show(to));
    return b;
  };
  const picker = el("button", { type: "button", className: "gt-picker", ariaExpanded: String(app.listOpen) }, [
    el("span", { className: "gt-picked", textContent: at === null ? L("Choose") : `${stepLabel(checks.steps, at)} · ${checks.steps[at].title}` }),
    el("span", { className: "gt-count", textContent: game.i18n.format(`GUIDED_TEST.${count.failed ? "CountFailed" : "Count"}`, count) }),
    el("span", { className: "gt-caret", textContent: "▾" }),
  ]);
  picker.addEventListener("click", () => { app.listOpen = !app.listOpen; app.render(); });
  return el("header", { className: "gt-bar" }, [
    arrow("Previous", "‹", at - 1, !(at > 0)),
    picker,
    arrow("Next", "›", at === null ? 0 : at + 1, at === count.total - 1),
  ]);
}

function list(app, checks) {
  const groups = [...new Set(checks.steps.map(s => s.group))];
  const node = el("div", { className: "gt-list" }, groups.map(group => el("section", {}, [
    el("h4", { textContent: group }),
    el("ul", {}, checks.steps.map((s, i) => (s.group === group ? stepRow(app, checks, i) : null)).filter(Boolean)),
  ])));
  node.classList.toggle("open", app.listOpen);
  return node;
}

const rowsOf = checks => stateRows(checkState(checks))
  .map(([k, v]) => el("div", { className: "gt-row" }, [el("span", { textContent: k }), el("b", { textContent: v })]));

function report(app, checks) {
  const { scene } = app;
  const notes = el("textarea", { value: checks.notes ?? "", placeholder: L("Notes"), rows: 3 });
  notes.addEventListener("change", () => scene.update({ [`flags.${FLAG}.checks.notes`]: notes.value }));
  const state = el("div", { className: "gt-state" }, rowsOf(checks));
  return el("footer", { className: "gt-report" }, [
    notes,
    el("div", { className: "gt-nav" }, [
      button("Copy", async () => {
        await game.clipboard.copyPlainText(JSON.stringify(checkReport(scene)));
        ui.notifications.info(L("Copied"));
      }),
      button("Reset", () => app.show(null)),
    ]),
    el("details", {}, [el("summary", { textContent: L("State") }), state, button("Refresh", () => state.replaceChildren(...rowsOf(checks)))]),
  ]);
}

function panelBody(app) {
  const checks = readChecks(app.scene);
  return el("div", { className: "gt-panel" }, [
    bar(app, checks),
    list(app, checks),
    el("div", { className: "gt-main" }, [
      ...(app.busy ? [el("div", { className: "gt-busy", textContent: L("Busy") })] : []),
      currentCard(app, checks), report(app, checks),
    ]),
  ]);
}

const RESUME = `${FLAG}.resume`;

let panel = null;
let GuidedTestPanel = null;

function panelClass() {
  GuidedTestPanel ??= class extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: FLAG,
      classes: [FLAG],
      window: { title: "GUIDED_TEST.Title", resizable: true },
      position: { width: 460, height: 560, top: 80, left: 120 },
    };

    at = null;

    busy = false;

    listOpen = false;

    leaving = false;

    constructor(scene) {
      super();
      this.scene = scene;
    }

    get title() {
      return readChecks(this.scene).title ?? L("Title");
    }

    async show(index) {
      this.busy = true;
      this.listOpen = false;
      this.at = index;
      await this.render();
      try {
        const reload = await showStep(this.scene, index);
        if (reload) {
          sessionStorage.setItem(RESUME, JSON.stringify({ scene: this.scene.id, index }));
          ui.notifications.info(L("Reloading"));
          foundry.utils.debouncedReload();
        }
      } catch (err) {
        console.error(`${FLAG} | step ${index} could not be shown`, err);
        ui.notifications.error(`${L("ShowFailed")} ${err.message}`);
      }
      this.busy = false;
      await this.render();
    }

    async _renderHTML() {
      return panelBody(this);
    }

    async _renderFrame(options) {
      const frame = await super._renderFrame(options);
      frame.querySelector('[data-action="close"]').remove();
      return frame;
    }

    // Escape closes the active window: the panel folds to its title bar instead, so the checks can't be lost.
    async close(options = {}) {
      if (this.leaving) return super.close(options);
      await this.minimize();
      return this;
    }

    _replaceHTML(result, content) {
      const open = content.querySelector("details")?.open;
      const PANES = [".gt-list", ".gt-main"];
      const scroll = PANES.map(pane => content.querySelector(pane)?.scrollTop ?? 0);
      content.replaceChildren(result);
      if (open) result.querySelector("details").open = true;
      PANES.forEach((pane, i) => { result.querySelector(pane).scrollTop = scroll[i]; });
    }
  };
  return GuidedTestPanel;
}

async function closePanel() {
  const old = panel;
  panel = null;
  old.leaving = true;
  await old.close();
}

/** Carry on with the check that reloaded the page. */
async function resume() {
  const saved = JSON.parse(sessionStorage.getItem(RESUME));
  sessionStorage.removeItem(RESUME);
  if (saved?.scene === panel.scene.id) await panel.show(saved.index);
}

async function sync() {
  if (!game.user.isGM) return;
  const scene = canvas.scene;
  const bound = scene && readChecks(scene) ? scene : null;
  if (panel && panel.scene !== bound) await closePanel();
  if (!bound || panel) return;
  panel = new (panelClass())(bound);
  await panel.render({ force: true });
  await resume();
}

Hooks.once("init", () => {
  game.modules.get(FLAG).api = {
    report: (scene = canvas.scene) => checkReport(scene),
    reports: () => game.scenes.filter(readChecks).map(checkReport),
    willReload: (index, scene = canvas.scene) => willReload(scene, index),
  };
});

Hooks.once("ready", () => {
  Hooks.on("canvasReady", sync);
  Hooks.on("updateScene", (scene, changes) => {
    if (scene !== canvas.scene || foundry.utils.getProperty(changes, `flags.${FLAG}.checks`) === undefined) return;
    if (panel?.scene === scene) panel.render();
    else sync();
  });
  if (canvas.ready) sync();
});
