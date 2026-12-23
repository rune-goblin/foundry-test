import { FLAG } from "./steps.js";
import { buildTest } from "./build.js";
import { silencePanel } from "./copies.js";
import { install, outline, report, reports, restoreSettings, willReload } from "./panel.js";

const api = {
  /** One scene's key: build() then builds that scene alone. `foundry-test guide --only` sets it. */
  only: null,
  build: test => buildTest(test, api.only),
  /** `foundry-test export` calls it: a check the panel sets up would change the scenes it writes. */
  silence: silencePanel,
  outline, report, reports, restoreSettings, willReload,
};

Hooks.once("init", () => { game.modules.get(FLAG).api = api; });
install(FLAG);
