import { FLAG } from "./steps.js";
import { buildTest } from "./build.js";
import { install, outline, report, reports, restoreSettings, willReload } from "./panel.js";

const api = {
  /** One scene's key: build() then builds that scene alone. `foundry-test guide --only` sets it. */
  only: null,
  build: test => buildTest(test, api.only),
  outline, report, reports, restoreSettings, willReload,
};

Hooks.once("init", () => { game.modules.get(FLAG).api = api; });
install(FLAG);
