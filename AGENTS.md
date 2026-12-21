# AGENTS.md — Blockly-for-Dwenguino

Authoritative, always-on guidance for AI agents working in this repository. Keep changes to this
file deliberate — it shapes every agent interaction.

## What this project is

**Blockly-for-Dwenguino** (Dwenguinoblockly) is an online **physical-computing IDE** for the
**Dwenguino** (ATmega/Arduino-compatible) and **Halberd** boards from dwengo.org. Users program
with **visual blocks (Google Blockly)** or **text (Monaco)**, **simulate in the browser**, and can
**compile & flash real hardware** via the backend. It supports accounts, teacher dashboards,
portfolios, and 7 languages (en, nl, fr, de, el, it, ms).

A detailed walkthrough lives in [APPLICATION_SUMMARY.md](APPLICATION_SUMMARY.md).

## The one thing to understand first

The codebase is **mid-migration between two paradigms**. Refactors should push toward the modern one:

| Layer | Style | Direction |
|-------|-------|-----------|
| `Blockly-for-Dwenguino/DwenguinoIDE/js/src/` | Legacy **JS + jQuery**, global `DwenguinoBlockly` god-object; its header, layout and dialogs are Lit + Vaadin parts from `dashboards/js/src/components/ide/` | ← refactor toward TS + modular services |
| `Blockly-for-Dwenguino/dashboards/js/src/` | Modern **Lit + Redux Toolkit + TypeScript** | ✅ the reference style |
| `backend/` | **TypeScript + ESM + Express + Mongoose**, MVC | ✅ keep clean MVC |

## Repository layout (mind the double nesting)

The git root is `Blockly-for-Dwenguino/`; **frontend source is one level deeper** in
`Blockly-for-Dwenguino/Blockly-for-Dwenguino/`.

```
backend/                      Express + Mongoose (TS, ESM): routes → controllers → models
  compilation/                arduino-cli + Makefile toolchain + bundled bins (linux/windows)
  middleware/ security/       JWT auth, roles, TLS cert
Blockly-for-Dwenguino/        FRONTEND (nested)
  DwenguinoIDE/js/src/        main IDE: dwenguino_blockly.js, simulation/, scenario/, textual_editor/
  dashboards/js/src/          Lit + RTK: components/, state/features/*_slice.ts
  blockly/                    Dwengo's own blocks/ and generators/ (arduino, javascript, python);
                              Blockly itself is the npm package `blockly` (v13), bundled by
                              webpack.blockly.cjs into DwenguinoIDE/js/dist/blockly/ (sets window.Blockly).
                              The block/generator files are still <script> tags (+ goog_shim.js)
shared/types/                 types & constants shared FE↔BE (saved_state, user, portfolio, …)
dashboards/xliff/             translations of the IDE and the dashboards (@lit/localize)
tests/                        unit (jest + mongodb-memory-server) + end_to_end (puppeteer)
webpack.config.cjs / .dev.cjs 3 bundles: blockly, simulator, dashboards
```

## Build, run, test

- **Module system:** ESM (`"type": "module"` in package.json). Node ≥ 16.
- **Frontend build:** `npm run build-dev-frontend` (webpack, 3 bundles) — prod: `npm run build-frontend`.
- **Backend build:** `npm run build-dev-backend` (`tsc` → `backend/dist/`) — prod: `npm run build-backend`.
- **Full:** `npm run build-dev` / `npm run build`.
- **Run backend:** `npm start` (serves `backend/dist/backend/index.js`; settings in `backend/.env`, see
  `backend/.env.example`; port `12032`). With `NODE_ENV=development` the login menu offers test logins, and
  the test users are created at start-up (or with `npm run seed`).
- **Tests:** `npm test` · backend only: `npm run test-backend` · frontend only: `npm run test-frontend`
  (includes the generator snapshots: after an intended change to generated C++, update them with
  `npm run test-frontend -- -u` and review the diff) · browser smoke test: `npm run test-smoke` (needs the builds).
  The smoke test also scans the simulator pane with axe-core: a new control there needs a name and a role.
- **CI:** `.github/workflows/ci.yml` runs the builds and tests above on every push to `develop` or `unified` and on
  every pull request. `image.yml` builds the Docker image on a push to those branches, runs the smoke test
  against it (`tests/smoke/run_against_image.sh <image>`, also usable locally) and pushes it to GHCR. Dependabot
  (`.github/dependabot.yml`) proposes dependency updates on `develop`; CI merges only its `tooling` group itself.
  A new build or test tool belongs in that group's patterns. Jenkins
  (repo `ci_setup`) still builds its own image and deploys; both run side by side until Part B of the plan is finished.
- **Git:** default branch `unified`; active dev on `develop`.

## Rules for agents

**Do not edit (out of scope):**
- Vendored code: `node_modules/`. Dwengo's block definitions and generators in
  `Blockly-for-Dwenguino/blockly/` are our own code; change them when the task asks for it, and keep
  block IDs and generated C++ stable (see the generator snapshots).
- Build outputs: `backend/dist/`, `**/js/dist/`. Edit the sources and rebuild.
- Generated `docs/` (JSDoc, not committed: `npm run docs`).

**Preserve these contracts unless the task is to change them:**
- REST route paths (`backend/routes/`), Blockly block IDs, and generated C++ output.
- Saved-state schema (`shared/types/saved_state.types.ts`) and i18n message keys.
- Auth middleware, Helmet/CSP config, and the compilation flow.

**Safety:**
- Never run destructive git (`push`, `--force`, `reset --hard`, amend published commits) without
  explicit confirmation. Local edits, builds, and tests are fine to run freely.
- Treat compiling as security-sensitive: `backend/compile/` runs the toolchain on user code and
  `backend/controllers/compile_guard.ts` decides what may be compiled. Flag issues; don't casually
  "simplify" a safeguard away.

## Conventions

- Prefer **TypeScript** and small single-responsibility modules for new/refactored code.
- Reuse **`shared/types/`** instead of duplicating data shapes across FE/BE. Some files there have a committed
  `.js` copy next to the `.ts` (`boards`, `saved_state.types`, …), and the IDE bundle reads the `.js` first:
  change both.
- In new frontend work, prefer **Lit components + Redux Toolkit** over jQuery/global state.
- A scenario offers an example program by sending the event `scenario-example` with its blocks as XML from its pane (as the gripper does); `loadScenarioExample` in `dwenguino_blockly.js` asks before it replaces blocks.
- Texts: in Lit code `msg("...")`; in the legacy IDE and the block files `DwengoUI.t("id")` with the id
  added to `dashboards/js/src/localization/ide_messages.ts`. Then, in `dashboards/`: `npx lit-localize extract`,
  translate in `xliff/<lang>.xlf`, `npx lit-localize build` (the generated locales are committed).
- Keep `.js` imports written with explicit extensions where the existing ESM/webpack setup requires it.
- Add a new simulation as one folder `DwenguinoIDE/js/src/scenario/<name>/` with a `manifest.ts` (name, label,
  icon, toolbox in `DwenguinoIDE/levels/`, the board parts it needs, the functions it gives a program) and the module the manifest loads
  (`create`, and `functions` when it has any); then import the manifest in
  `DwenguinoIDE/js/src/simulation/scenario_registry.ts` and add it to `SCENARIOS`. No other file names a
  scenario. Write it against the contract in `scenario/scenario.ts` (as `scenario/board/` does);
  `DwenguinoSimulationScenario` is the base class of the older ones. Free what the scenario holds (listeners,
  timers, observers) in `destroy()`. What the user can set in it and that belongs to the project goes through
  `getSettings()` / `applySettings()` (plain values; call `fireStateChangedEvent()` on a change), and what the
  user builds in it through `getDocument()` / `applyDocument()` (versioned JSON within the limits of
  `shared/types/scenario_document.ts`): both are then saved and in the project file without other changes.
  A scenario that moves does so in `update(dt, board)` in real units, with its model apart from its picture (as
  `scenario/ridingrobot/robot_world.ts`), so that a program behaves the same at every screen size.
- A scenario with `hidden: true` in its manifest (the conveyor, the plotter) is not
  offered; its code, blocks and tests stay and keep building. A site offers it with the server setting
  `EXTRA_SCENARIOS=<name>,<name>` (`backend/.env.example`); to offer it everywhere, remove `hidden`. A project
  made with a hidden scenario opens with the plain board and keeps its scenario.
- A board is one entry in `shared/types/boards.ts` (and its `.js`), with its `language` (`cpp` or `micropython`)
  and, when it is another board's hardware with another language, that board as `hardware`. Code that needs
  pins, the simulator or the scenarios reads `hardwareOf(key)` / `pinsOf(key)`, never the key itself. A board
  with `hidden: true` (none at the moment) is offered with the server
  setting `EXTRA_BOARDS=<key>`.
- `/dwenguinoblockly` serves only an allow-list (`backend/middleware/static_file_guard.ts`). A page
  that loads a file from a new folder needs an entry there, or the file returns 404.
- After edits, run the **narrowest** relevant build + tests and check `get_errors` before reporting.

## Where to find things

| Task | Location |
|------|----------|
| Custom block definition | `Blockly-for-Dwenguino/blockly/blocks/` |
| Block → C++ generation | `Blockly-for-Dwenguino/blockly/generators/arduino/` |
| Block → MicroPython (Dwenguino V3 with Python) | `Blockly-for-Dwenguino/blockly/generators/micropython.js` and `micropython/` |
| Main IDE behavior | `Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js` |
| A simulation scenario | `DwenguinoIDE/js/src/scenario/<scenario>/` (its `manifest.ts` and code), `scenario/scenario.ts` (the contract), `simulation/scenario_registry.ts` (the list; which scenario fits which board), `simulation/scenario_store.ts` (loads a scenario when it is chosen; its settings and document); plan part A12.4 |
| How the simulator runs a program | `DwenguinoIDE/js/src/simulation/program_runner.ts` (the program in JS-Interpreter, simulated time), `simulation_runner.ts` (start, pause, step, stop), `simulation_sandbox.js` (the functions a program can call), `simulation_controls_controller.js` (buttons, speed, messages); plan part A12.2 |
| The pins and built-in parts of each board | `shared/types/board_pins.ts`: the one pin table (names, abilities, names that are one pin, voltage, built-in parts). The pin block reads it as the global `DwenguinoBoardPins` (`blockly/blocks/dwenguino_pins.js`); a test compares it with the cores' header files |
| MicroPython on the Dwenguino V3 | The firmware and its `dwenguino` package are in the repository `dwengo_esp32_micropython`. Here: the release in `DwenguinoIDE/firmware/dwenguino_v3_micropython/` (the `.uf2`, `firmware.json`, the API description `dwenguino_api.json`; put there by `tools/micropython_firmware/vendor.sh`: do not edit), `dashboards/js/src/components/ide/python_board_dialog.ts` (the instructions when the board is chosen) and `firmware_model.ts` (the release's description, comparing versions; tested without a browser), `fillBoardSelector`, `showBoardHelp` and `setCurrentBoard` in `dwenguino_blockly.js`. Sending a program: `DwenguinoIDE/js/src/micropython/` (`board_link.ts`: MicroPython's raw REPL over a `Transport`; `upload_session.ts`: upload, stop and the states the page shows; `python_error.ts`: the error in a program's output; all three without the DOM and tested against the made-up board of `tests/fixtures/micropython/`; `web_serial.ts`: the browser's port, only one with the board's `usb` ids; `python_upload.ts`: joins them to the page), `dashboards/js/src/components/ide/python_console.ts` (the console: in the code view the tab "Board" of the panel under the editor, `boardPanel` of `code_view.ts`; over the blocks in the block view; `placePythonConsole` in `dwenguino_blockly.js`), `uploadPythonProgram` in `dwenguino_blockly.js`. Blocks to MicroPython: `blockly/generators/micropython.js` (the generator `Blockly.MicroPython`: the shape of a program, `part()` for a part on pins, `unsupportedBlocks()`) and `micropython/` (the blocks; `Blockly.Python` is the activity logs' text, not this), `generatedCode` and `blocksWithoutPython` in `dwenguino_blockly.js`. Python typed in the code view: `DwenguinoIDE/js/src/textual_editor/file_language.ts` (a file is Python by its name, `.py`; only the shown file is sent), `textual_editor/python/` (suggestions, calls and hovers from `dwenguino_api.json`; without the DOM and tested), `monaco_python.ts`, `python_code_samples.ts` (the examples), `showProgramError` of the editor pane; the snapshots are in `tests/unit/Blockly-for-Dwenguino/blockly/micropython_generator.test.js`. A block for this board needs a generator there and a call in the firmware's `dwenguino` package; plan part A18 |
| The simulated board | `DwenguinoIDE/js/src/simulation/board_state.ts` (the selected board: what is on each pin, the built-in parts, the notes for the user), `scenario/dwenguino_board_simulation.js` (its picture, which fills its pane: buttons for pointer and keyboard, a name for every part; drawings in `img/board/`, places in shares of the picture in `css/style.css`); plan parts A12.3 and A12.5 |
| The simulator's controls | `dashboards/js/src/components/ide/sim_controls.ts` (the bar: buttons, speed, state, errors and notes), `scenario_picker.ts` (the list of scenarios), `sim_controls_model.ts` (which buttons each state has; tested without a browser); `DwenguinoIDE/js/src/simulation/simulation_controls_controller.js` fills the bar and acts on its events (`sim-action`, `sim-speed`, `scenario-choose`); plan part A12.5 |
| The breadboard | `DwenguinoIDE/js/src/scenario/breadboard/`: `expansion_board.ts` (the sockets of the Dwengo expansion shield and what each is connected to), `parts/` (a part is one file, listed in `parts/index.ts`: its legs, properties, picture, electrical model, and for a module its supply and what it does with a signal), `circuit.ts` (the circuit and its saved document; the line of a straight wire), `editing.ts` (what each action of the user does; undo), `solver/` (voltages, currents and what is wrong, from a part's `electrical()`), `live.ts` (the circuit while a program runs: PWM in phases, LEDs that break, what the pins read). All without the DOM and tested. `breadboard_scenario.ts` joins it to the board (`setInputVolt`, `outputDuty` of `board_state.ts`). `dashboards/js/src/components/ide/breadboard_editor.ts` draws it (the dashboards bundle reads that folder too, so its files import without `.ts`). Plan parts A12.7 to A12.9c |
| The Grip->IT gripper | `DwenguinoIDE/js/src/scenario/gripper/`: `gripper_kit.ts` (the three mechanisms as formulas, in metres; a gripper of 2 to 4 fingers; the numbers to correct after a test on a real kit in `KIT`), `kit_geometry.ts` and `DwenguinoIDE/models/gripper_kit.glb` (generated from the building instructions by `tools/gripper_kit/convert.mjs`: do not edit), `physics/` (the own solver behind `PhysicsWorld`, in SI units: objects, and linkages of blocks with a motor and springs), `gripper_body.ts` (a gripper as linkages: the servo's speed and torque, what a finger is like to touch), `pick_place.ts` (the arm's fixed motion in phases, the pupil's three numbers, the result of a run; the arm's and the table's numbers in `ARM`), `objects.ts` (the task's objects, soft ones too, and what a run did to one: whole, dented or broken; their numbers in `OBJECTS`), `gripper_scene.ts` (table, object and the gripper on the arm in simulated time; the scenario and the tests run it), `sensors.ts` (the pressure and distance sensor of the first fingertip; their numbers in `SENSOR`), `replay.ts` (the last run, kept to look back at), `examples.ts` (the example block programs, the same as two fixtures), `task_settings.ts` (the task as a project keeps it), `gripper_check.ts` (the task as an automatic check: the program on a board of its own, without the picture), `gripper_view.ts` (three.js, loaded when first shown; fixed views, a picture for the project's sheet), `gripper_scenario.ts` (joins them to the board and the pane; the gripper's button and its pin in `BUTTON`), `index.ts` (what the gripper blocks call in the simulator). The gripper blocks are `blockly/blocks/gripper.js` with a `gripper.js` in each generator folder (C++ with the Halberd's `HalberdGripper` and `HalberdGripperSensor` libraries). All but `gripper_view.ts`, `gripper_scenario.ts` and `index.ts` without the DOM and tested; a step of the physics may only use + - * / and the square root (or `physics/xpbd/det_math.ts`), so that a run is the same in every browser. Plan part A17 |
| Textual (Monaco) editor | `DwenguinoIDE/js/src/textual_editor/` |
| Projects and saving | `DwenguinoIDE/js/src/project/project_saver.ts` (where a project is kept, when it is saved), `project/draft_store.ts` (the projects kept in the browser, one per window), `project/project_lock.ts` (the same project open in two windows), `project/project_file.ts` (the project as one `.dwengo` file), `dashboards/js/src/components/ide/project_bar.ts` and `project_dialogs.ts` (header and menu); plan part A11 |
| A picture of the project | `DwenguinoIDE/js/src/project/picture/` (`sheet.ts`: the layout; `svg_copy.ts`: a drawing that needs no style sheet; `blocks_picture.ts`; `pane_picture.ts`: the image of a scenario's pane, in which `data-picture="no"` is left out), `dashboards/js/src/components/ide/picture_dialog.ts` (the dialog), `handout.ts` (the printed page: an element that only shows in print). A scenario that draws with SVG gives its own drawing with `getPicture()`, and one built of parts its parts list with `getPartsList()` (the breadboard's counting is `scenario/breadboard/parts_list.ts`); plan parts A15.1 to A15.3 |
| Presentation mode | `DwenguinoIDE/js/src/presentation/presentation_mode.ts` (on, off, kept for the tab), `initPresentationMode` in `dwenguino_blockly.js` (blocks, code view, the note in the header), `html.dwengo-presenting` in `css/dwengo-theme.css`. Sizes in `rem` grow with it; the header fits by a container query in `css/ide.css`; plan part A15.4 |
| Earlier versions of a project | `shared/types/project_version.ts` (how often, how many, the size of one, which goes when there are too many; tested), `backend/models/project_version.model.ts`, `backend/utils/project_versions.ts` (`keepVersion`: called at a save, a hand-in and before going back), `versions`, `openVersion` and `restoreVersion` in `saved_state.controller.ts` (the owner), `handInVersions` and `openHandInVersion` in `assignmentgroup.controller.ts` (the teacher: only up to the hand-in), `dashboards/js/src/components/ide/versions_dialog.ts`, `version` of `project_bar.ts`, `showVersions` and `restoreVersion` in `dwenguino_blockly.js`. What deletes a saved program also deletes its versions; plan part A15.15 |
| Automatic checks of a project | `shared/types/project_checks.ts` (the kinds of check, what a project may hold, a result), `DwenguinoIDE/js/src/checks/check_run.ts` (runs a program on a board of its own in simulated time and says per check what was seen; tested without a browser; the gripper's check has a run of its own, `scenario/gripper/gripper_check.ts`, loaded when a project has one), `checks` in the saved state (given along with every copy: `backend/utils/project_copy.ts`), `dashboards/js/src/components/ide/checks_dialog.ts` and `check_text.ts` (the dialog; a check and what was seen as a sentence), `checks` of `project_bar.ts`, `share_dialog.ts` and `assignment_dialog.ts`, `runProjectChecks`, `showChecks` and `checksForOverview` in `dwenguino_blockly.js`; the teacher's overview runs them on handed-in work through `components/assignments/handin_frame.ts`, with the starter's checks (`starterChecks` in `assignmentgroup.controller.ts`); plan part A15.16 |
| A share link to a project | `backend/controllers/saved_state.controller.ts` (`share`: the owner switches it on and off; `shared`: the page anyone with the link opens, a copy without the original's id or owner), `shareId` in `backend/models/saved_state.model.ts` (`select: false`: ask for it with `.select("+shareId")`, and never send it to anyone but the owner), `dashboards/js/src/components/ide/share_dialog.ts` (the dialog), `shareProject` in `dwenguino_blockly.js`; plan part A15.5 |
| A starter project: fixed parts | `shared/types/fixed_parts.ts` (the parts, what a request may hold, fixing blocks in the XML), `starter` (the owner's choice for the copies) and `fixed` (what is fixed in a project itself) in the saved state, `applyFixed` and `unlockProject` in `dwenguino_blockly.js` (shows each part as fixed), `setFixed` of a scenario (`scenario/scenario.ts`; the breadboard editor's `fixed`), the options in `share_dialog.ts`; plan part A15.6 |
| The lesson toolbox | `hidden` in `shared/types/fixed_parts.ts` (categories by id, block types, breadboard part types), `DwenguinoIDE/js/src/project/lesson_toolbox.ts` (the toolbox without them), `refreshToolbox` and `lessonChoices` in `dwenguino_blockly.js` (every toolbox goes to Blockly through `refreshToolbox`), `getPalette` / `setHidden` of a scenario (`scenario/scenario.ts`), the section in `share_dialog.ts`; plan part A15.7 |
| Joining a class by link | `dashboards/js/src/components/classes/`: `join_link_model.ts` (the link, the QR code; tested without a browser), `join_link.ts` (the teacher's large view), `join_class.ts` (the page behind the link, `/dashboard/join/<code>`; it asks first and also shows without a login); `invite` in `backend/controllers/classgroup.controller.ts` (the class's name for a pupil); plan part A15.9 |
| An assignment | `shared/types/assignment.ts` (what a pupil sees of it; where the pupil stands), `backend/controllers/assignment_work.controller.ts` (the pupil: list, start, hand in) next to `assignmentgroup.controller.ts` (the teacher), `backend/models/hand_in.model.ts` (the copy that is handed in), `backend/utils/project_copy.ts` (a copy of a project, with what is fixed); dashboards `components/assignments/` (`assignments.ts`: the teacher's dialog; `assignment_text.ts`: the words for a state), `components/classes/student_classes.ts` (the pupil's list), `components/ide/assignment_dialog.ts` and `assignment` of `project_bar.ts`; `showAssignment` in `dwenguino_blockly.js`. The teacher's overview: `overview` and `openHandIn` in `assignmentgroup.controller.ts`, `components/assignments/overview.ts` (the "Insights" tab), `handIn` of `project_bar.ts`. The circuit report in that overview: `scenario/breadboard/circuit_report.ts` (the problems of a circuit as built, without a program; tested without a browser), `circuit` of a pupil in `overview`. The download of all handed-in work: `components/assignments/download_all.ts` (the dialog; a picture comes from the editor in a hidden frame, `pictureForOverview` in `dwenguino_blockly.js`), `download_model.ts` (file names, the class list as CSV) and `zip.ts` (both tested without a browser), `allHandIns` in `assignmentgroup.controller.ts`. The teacher's note: `feedback` in `hand_in.model.ts`, `giveFeedback` and `readFeedback` in the two controllers, `components/ide/feedback_dialog.ts`; plan parts A15.10 to A15.14 |
| Dashboards | `Blockly-for-Dwenguino/dashboards/js/src/` (`components/`, `state/features/`) |
| Backend endpoint | `backend/routes/` → `backend/controllers/` → `backend/models/` |
| Auth / OAuth | `backend/middleware/`, `backend/controllers/oauth.*` |
| Compilation / upload | `backend/compile/` (see `backend/README.md`), `backend/compilation/` (toolchain) |
| Shared types | `shared/types/` |
| Translations | `dashboards/js/src/localization/` (IDE texts: `ide_messages.ts`, read with `DwengoUI.t(id)`), `dashboards/xliff/`, languages in `shared/constants/languages.ts` |

For deep refactoring work, use the **Dwenguino Refactorer** agent
(`.github/agents/refactor.agent.md`) and the **refactor-dwenguino** skill.
