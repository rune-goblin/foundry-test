(async () => {
  const { api } = game.modules.get("guided-test");
  const FLAG = "guided-test";

  // A module that ships the panel loads its own copy of this stylesheet later, which hides edits to the one here.
  const shipsPanel = m => m.active && m.id !== FLAG && [...m.styles].some(({ src }) => src.endsWith("/guided-test.css"));
  const copies = game.modules.filter(shipsPanel).map(m => m.id);
  if (copies.length) {
    const active = game.settings.get("core", "moduleConfiguration");
    await game.settings.set("core", "moduleConfiguration", { ...active, ...Object.fromEntries(copies.map(id => [id, false])) });
    return { reload: true };
  }
  await game.togglePause(false, { broadcast: true });

  const data = { width: 1400, height: 1200, padding: 0, backgroundColor: "#2b2a33", tokenVision: false, grid: { size: 100 } };
  const view = { do: "pan", x: 340, y: 600, scale: 0.7 };

  const drawing = (id, x, y, fillColor, text) => ({
    x, y, shape: { type: "r", width: 300, height: 300 }, fillType: CONST.DRAWING_FILL_TYPES.SOLID, fillColor, fillAlpha: 1,
    strokeWidth: 6, strokeColor: "#ffffff", strokeAlpha: 1, text, fontSize: 40, textColor: "#ffffff", interface: true, flags: { [FLAG]: { id } },
  });
  const make = scene => scene.createEmbeddedDocuments("Drawing", [drawing("box", 300, 450, "#3b6ea5", "Box")]);
  const paint = fillColor => ({ do: "update", type: "Drawing", id: "box", changes: { fillColor } });
  const door = ds => ({ do: "update", type: "Wall", id: "door", changes: { ds } });
  const baseline = [{ do: "gm" }, paint("#3b6ea5"), view];

  const demo = {
    test: "Panel demo",
    report: { modules: [FLAG], settings: ["core.language"] },
    scenes: [
      {
        key: "layouts", title: "Card layouts", data, make, baseline,
        steps: [
          {
            title: "Shortest card",
            conditions: "The map holds one box.",
            expect: "The box in the middle of the map is blue.",
            pass: "The box is blue.",
            fail: "The box is any other colour.",
            setup: [],
          },
          {
            title: "Buttons with a way back",
            conditions: "The box is blue.",
            you: "Press each button, then press it again to go back.",
            expect: "The box in the middle of the map turns red, then green, and returns to blue each time.",
            pass: "The box changes colour with each press.",
            fail: "The box keeps its colour.",
            setup: [],
            press: [
              { label: "Paint the box red", actions: [paint("#a53b3b")], back: { label: "Paint the box blue", actions: [paint("#3b6ea5")] } },
              { label: "Paint the box green", actions: [paint("#3ba55c")], back: { label: "Return the box to blue", actions: [paint("#3b6ea5")] } },
              { label: "Open the scene's configuration", actions: [{ do: "open", what: "sceneConfig" }], back: { label: "Close the scene's configuration", actions: [{ do: "close" }] } },
            ],
          },
          {
            title: "Commands with output",
            conditions: "The scene is 1400 pixels wide and 1200 pixels high.",
            you: "Run each command and read what it prints.",
            expect: "The first button prints text, the second prints JSON and the third prints an error.",
            pass: "All three buttons print a result.",
            fail: "A button prints nothing.",
            setup: [],
            run: [
              { label: "Read the frame rate", js: "return `${Math.round(canvas.app.ticker.FPS)} frames a second`;" },
              { label: "Read the scene's size", js: "const { width, height, grid } = canvas.scene;\nreturn { width, height, grid: { size: grid.size, type: grid.type } };" },
              { label: "Throw an error", js: "throw new Error(\"This command fails on purpose\");" },
            ],
          },
          {
            title: "A long title that wraps onto a second line and is cut short in the bar at the top",
            conditions: "The map holds one box, no token is selected, the token layer is active, and the view is placed so that the box stands to the right of the panel.",
            you: "Compare the colour of the box with the ring in the bar. These two sentences are here to show how an instruction reads when it runs over several lines.",
            expect: "The box in the middle of the map is orange, and the letter of this check in the bar at the top of the panel has an amber ring around it.",
            pass: "The box is orange, and the ring in the bar sits on the letter d, which is the last of this scene's four checks.",
            fail: "The box is any other colour, or the ring sits on another letter, or no letter in the bar has a ring at all.",
            setup: [paint("#c77d2e")],
          },
        ],
      },
      {
        key: "answers", title: "Answers and notes", data, make, baseline,
        steps: [
          { title: "Answered Pass", conditions: "This check is answered Pass and has a note.", expect: "The Pass button is filled in, and the note reads \"The green is a little pale.\"", pass: "The Pass button is green and the note has its text.", fail: "The Pass button has no fill, or the note is missing.", setup: [] },
          { title: "Answered Fail", conditions: "This check is answered Fail and has no note.", expect: "The Fail button is filled in, and Fail with note opens an empty note.", pass: "The Fail button is red and the note is empty.", fail: "The Fail button has no fill, or the note already has text.", setup: [] },
          { title: "Unanswered", conditions: "This check has no answer.", expect: "Both buttons are outlined.", pass: "Neither button is filled in.", fail: "One button is filled in.", setup: [] },
        ],
      },
      {
        key: "door", title: "A setup worth replaying", data,
        make: scene => scene.createEmbeddedDocuments("Wall", [
          { c: [300, 600, 400, 600] },
          {
            c: [400, 600, 500, 600], door: CONST.WALL_DOOR_TYPES.DOOR, flags: { [FLAG]: { id: "door" } },
            animation: { type: "swing", texture: "canvas/doors/small/Door_Wood_Ashen_A_1x1.webp", duration: 1500 },
          },
          { c: [500, 600, 600, 600] },
        ]),
        baseline: [{ do: "gm" }, door(CONST.WALL_DOOR_STATES.CLOSED), view],
        steps: [{
          title: "A door that swings",
          conditions: "The door is shut before it moves.",
          expect: "The door in the middle of the map swings open.",
          pass: "The door turns on its hinge.",
          fail: "The door jumps from shut to open.",
          setup: [door(CONST.WALL_DOOR_STATES.OPEN)],
        }],
      },
    ],
  };

  // A second test gives the "All tests" list more than one row.
  const second = {
    test: "Panel demo – second test",
    scenes: [{ key: "only", title: "One check", data, make, baseline, steps: [demo.scenes[0].steps[0]] }],
  };

  if (!api.only) await api.build(second);
  const made = await api.build(demo);
  const answers = made.scenes.map(id => game.scenes.get(id)).find(s => s.flags[FLAG].checks.key === "answers");
  await answers?.update({ [`flags.${FLAG}.checks`]: {
    results: { 0: "pass", 1: "fail" }, passNotes: { 0: "The green is a little pale." },
  } });
  return made;
})();
