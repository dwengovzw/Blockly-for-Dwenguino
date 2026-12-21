# Refactoring Plan — Blockly-for-Dwenguino

*Plan of December 2026, reviewed and shortened on 15 December 2026. Based on audits of the application code,
the CI setup ([dwengovzw/ci_setup](https://github.com/dwengovzw/ci_setup)) and a read-only inspection of the
production server.*

## Goal and ground rules

Turn a research prototype that is already in production into a tool that runs reliably and needs **as little of the
maintainer's time as possible**. One developer, part-time, working with coding agents.

1. **Do not rewrite.** The core works: blocks, compilation, accounts and dashboards. Fix, automate and delete.
   The one exception is the simulator's core (A12), whose bugs came from its design.
2. **Automate before you polish.** Each step should reduce recurring work: no manual builds, no manual dependency
   bumps, no surprise outages.
3. **Delete before you refactor.** Less code means less to maintain, secure and migrate.
4. **Keep steps small enough for an agent.** Every step fits in one branch with a clear *Done when*. Work on
   `develop`, merge to `unified` for production.
5. **Production runs during school hours.** Server changes happen only in scheduled maintenance windows (Part C).

Effort: **S** ≤ ½ day, **M** 1–3 days, **L** 1–4 weeks part-time, with an agent typing and you reviewing.

## How this file is kept

- **A step that is done keeps a few lines:** what it gave, the decisions that still bind, and what it left open.
  How it was built and checked is in its commit and in the code. The full records up to A12.5 (audits, task
  tables, checks) are in this file as of commit `3f301a9d`: `git show 3f301a9d:REFACTORING_PLAN.md`.
- **Open points are in one place:** the two lists under "Open points". A part does not repeat them.
- **When a step is finished:** update the table under "Where we stand", move what is open to "Open points", and
  replace the step's task text by its short record.

## Where we stand (16 December 2026)

| Part | State | In `develop` | In `unified` |
|------|-------|:---:|:---:|
| A1 Security fixes | ✅ done | ✓ | ✓ |
| A2 Deployable image | ✅ done | ✓ | ✓ |
| A3 Dead weight | ✅ done | ✓ | |
| A4 Tests | ✅ done | ✓ | |
| A5 Compile service | ✅ done; no deployment uses the separate worker yet | ✓ | |
| A6 Privacy | ✅ done | ✓ | |
| A7 Blockly 13 | ✅ done; follow-up A7.1 open | ✓ | |
| A8 UI in Lit + Vaadin | ✅ done | ✓ | |
| A9 Code view (Monaco) | ✅ done | ✓ | A9.1 only |
| A10 Backend | ✅ done; two points wait for others (A10.7, A10.8) | ✓ | |
| A11 Projects and saving | ✅ done | ✓ | |
| A12 Simulator | A12.1 to A12.9c ✅ done; A12.10 waits for your word; A12.11 became A17 | ✓ | |
| A13 Accessibility audit | not started | | |
| A14 Toolboxes by input, processing, output | not started | | |
| A15 For teachers | A15.1 to A15.7 and A15.9 to A15.16 ✅ done; A15.8 on hold | ✓ | |
| A16 Tutorials | explored and decided on 16 December; not started | | |
| A17 Grip->IT: pick and place | A17.1 to A17.8 ✅ done (physics trial, the kit's grippers, grasping a cube, the arm and the task, the sensors and the blocks, the soft objects, the pane for pupils, offered with a check); what is left are your checks on a real kit, the filmed objects and a real laptop | | |
| A18 MicroPython on the Dwenguino V3 | A18.1 ✅ done (the firmware trial, on a real board); A18.2 (the `dwenguino` package) built and tested, your checks on the board and the kit are open; A18.3 ✅ done (the board in the editor, behind `EXTRA_BOARDS`); A18.4 ✅ done (upload and console over USB; tried on a real board from Node, in the browser with a made-up board: your try in Chrome is open); A18.5 ✅ done (blocks to MicroPython; Python accepts every block's program, a run on a real board is open); A18.6 ✅ done (text Python in the code view; your look is open); A18.7 ✅ done (every site offers the board; the texts in 7 languages). What is open are your checks with a board and a kit (below) | | |
| B1 to B4 CI, image, updates, staging | ✅ running | ✓ | B3's settings only |
| B5 Retire Jenkins | waits for your word | | |
| C1, C2 Server windows | not started; wait for a window | | |

- **`unified` is 152 commits behind `develop`.** It has A1, A2, the Dwenguino V3, A9.1 and the Dependabot
  settings.
- **Production has not been deployed since this plan started.** The runbook is `PRODUCTION_DEPLOY.md` in `ci_setup`.
- **The staging site `/staging/next/`** on the CI server follows `develop` within minutes of a push.
- Outside this plan: Dwenguino V3 (ESP32-S3) support, on both branches. With its toolchain the image is 4.5 GB
  instead of 2.5 GB.

**The order from here**

1. **C1, the backup window, as soon as possible.** ⚠️ Today the only database backup is one copy on the same disk
   as the database, and it is deleted before each new dump. The off-site backup has never run. C1 needs almost no
   downtime.
2. **`develop` to `unified` and to production**, when you decide. Nothing in A12 blocks it any more.
3. **The breadboard is offered to everyone** since A12.9, with its modules since A12.9b. Then the social robot (A12.10) and the gripper, which is its own part (A17). Each step leaves the simulator
   working, so each can go to production on its own.
4. **A13, the accessibility audit**, when you say. The breadboard editor (A12.7) was built before it, for
   keyboard, touch and screen reader from the start; the audit looks at it with the rest.
5. **B5** when you confirm the new pipeline is stable; **C2** in a school holiday; **A7.1** and **A14** when it
   suits.

## Open points

### Needed from you

| About | What |
|-------|------|
| Release | Whether and when `develop` goes to `unified` and to production. |
| C1 | A date for the backup window. |
| A12.3 | Welcome: a real picture of the Dwenguino V3 and of the Halberd (2358 × 1887, as `img/board/dwenguino.png`), and a look at the list of their built-in parts. The present pictures are plain drawings. |
| A12.4 | A look at the name of the plain board ("Board only", in Dutch "Alleen het bord") and its icon (`img/scenarios/scenario_board.svg`). |
| A12.5 | A look at the controls bar and the board picture on your own phone and with your own keyboard. The choices made while building are listed under A12.5. |
| A12.6 | A look at the riding robot: the field (150 × 100 cm), its speed (50 cm/s), and the robot's size. The size is not the 20 × 15 cm of the question: the picture is wider than long, so the robot is 15 cm long and 19 cm wide, with its wheels 15 cm apart (about one turn per second on the spot). Three numbers in `robot_world.ts`. |
| A12.7, A12.9 | A look at the breadboard, which every site now offers (staging after the push). And a check of what the photo of the shield does not say: that an Arduino socket carries the board's pin of the same name (13 is D13, SDA is D15, SCL is D14); that the top socket of the power row is connected to nothing; that the V3 takes the same shield. All in `expansion_board.ts`. |
| A18.1 | A place for the firmware repository (local, `dwengo_esp32_micropython`, nothing committed), and real USB IDs for the board. |
| A18.2 | On a V3: `python3 scripts/board_link.py run tests/on_board/check_parts.py` in the firmware repository, and look at each step it names (display, LEDs, buzzer, servos, **the DC motors**, a button). With a social robot kit: the sonar, the sensors (does 1 mean sound, motion, touch, light?), the RGB LED, and the LED matrix (which segment is 0, which way round a picture shows). The buttons are on the test boards' pins; the next revision moves them. |
| A18.3 | A look at the Python board on your own machine: `EXTRA_BOARDS=dwenguino_v3_python` in `backend/.env`, choose "Dwenguino V3 (Python)", read the instructions (the words pupils get), and follow them once with a board. |
| A18.4 | A try in Chrome or Edge with a real board: in the code view, a new file with a Python program, "Upload", choose the board in the browser's list, and look at the console (output, an error, "Stop", a line for `input()`). Here it was tried on a real board without a browser, and in the browser without a real board. |
| A18.5 | With a board: a block program sent with "Upload" (LEDs, display, a button, a motor), and a look at the Python it gives in the code view: is this what pupils should read? The choices are listed under A18.5. |
| A18.6 | A look at the code view on the Python board: a new file, what it offers after `lcd.` and inside `lcd.print(`, an example from the list, and an error's line after "Upload" (with a board). The explanations are the firmware's own, in English. |
| A18.7 | A reading of the board's texts in French, German, Greek, Italian and Malay by someone who speaks the language (52 texts each, in `dashboards/xliff/`): they were translated here and not read by a speaker. Spanish, Polish and Arabic show them in English, as most of the editor. |
| A17 | The competition's numbers when they exist: the FR3's speeds and heights, the objects with mass and size, a filmed grasp per object with a kit gripper, the slowest laptop to count on. Each is asked at the step that needs it (listed in A17). |
| A10.7 | Logging in with GitHub, LeerID and ACM on a staging site: it needs the real client ids and secrets, which only the servers have. Also: does ACM have a user info URL of its own? It uses LeerID's unless `ACM_OAUTH_USERINFO_URL` is set. |
| A10.8 | With the research team: do activity logs carry the user? Today they are anonymous, as they always were. The `userId` field stays in the model until this is decided. |
| A10.1 | The secrets in the servers' env files still have their old names. The new ones are `*_OAUTH_CLIENT_SECRET`; until then the app logs a warning at start-up. |
| A10.3 | When class groups, assignments and portfolios go live: `CLASSROOM_FEATURES` is on in development and off elsewhere. |
| A6 | A lifetime for activity logs. Decided 11 December: none yet. The index for it exists. |
| Texts | The texts added since A8 are in Dutch and English only; the other languages show them in English. |
| B2 | GHCR package: stay private or become public. A rule for old `:sha-` tags (every push adds one). |
| B3 | The open Dependabot pull requests: #256 (helmet), #257 (express-rate-limit 8), #258 (Babel 8), #259 (webpack-cli 7), #260 (the browser group, 29 packages), and the old #146 and #216, which are about a folder that no longer has a `package.json`. |
| B4 | The CI server's read-only registry token expires at some date; the pulls then fail until the login is repeated. Docker's build cache there holds 1.2 TB of the 1.8 TB disk: `docker builder prune` frees it and only makes the next Jenkins build slower. |
| B5 | Your word that the new pipeline is stable (what to look at is in Part B). |

### Known and not fixed

Collected from the steps; each was checked again on 15 December unless it says otherwise.

| Where | What | Fixed by |
|-------|------|----------|
| `package.json` | `npm audit --omit=dev` lists one advisory: `zod` 3 (high, GHSA-mrhx-c7xc-m3w5, memory use on very large collections). The fix is zod 4, a major update. Requests are limited to 2 MB (`BODY_LIMIT_KB`). | a step of its own |
| `Dockerfile` | The last `chmod -R` on `backend/compilation` copies 362 MB into a second layer. | with B2's cache point |
| B2 | A build with a changed `package-lock.json` reused no layer at all (4 minutes, and the server downloads the whole image again). | to look into |
| Jenkins | Its nginx proxy refuses webhook payloads over 1 MB, so a very large push does not start "Dev build"; start "Dev build trigger" by hand. `deploy/docker_deploy.sh` is unused. | B5 |
| Backend | `strict` is off in `backend/tsconfig.json` (`noImplicitAny` is on). | later, folder by folder |
| Backend | `Portfolio.created` and `lastEdited` default to the server's start time. | not planned |
| Root `tsconfig.json` | `tsc -p tsconfig.json` is used by no build or test and does not pass. The design notes in `documentation/gripper/` broke it first and are gone (A17.8); behind them were about 770 other errors: 73 imports that end in `.ts` (the IDE's own code, which webpack reads), and untyped parameters and values, 554 of them in `tests/unit/backend/`. The builds check with `dashboards.tsconfig.json` and `backend/tsconfig.json`. | a step of its own: give the IDE's code a tsconfig of its own, or remove this one |
| Generators | Dead: the `dwenguino_delay` generator in `generators/arduino/dwenguino.js` (`base.js` overrides it). The Arduino generator of `math_change` prints the variable's id (the block is in no toolbox). The typed procedure blocks have no Arduino code. The Python generator passes variable objects where it needs ids. | not planned |
| Tests | `tests/integration/frontend/test_block_programs/leds_loop_test.xml` no longer compiles: pin inputs accept only pin blocks. Not checked again. | not planned |
| Toolchain | On a developer machine, arduino-cli prefers a dwengo platform in its own data folder over the one in the repo. The image has none. | not planned |
| IDE | `dwengo-code-view` has `@localized()` above `@customElement()`, so it would stay English if nothing redrew it (see the note in `project_bar.ts`). | not planned |
| IDE | A program saved in the code view logged an error when it opened (A9.2). Not checked again since A11. | not planned |
| IDE | A board chosen in a new, untouched project is not kept over a reload: the list is back on the Dwenguino (seen in A18.3, also with the plain V3). | to look into |
| IDE | The page opened in Dutch in a browser set to English. | A13 looks at it |
| IDE | At 360 px the header is 387 px wide, so the page is shown a little smaller. On a phone the board picture's buttons are 26 to 30 px. | A13 |
| Code view | The serial monitor is a prebuilt, English element whose source is not in this repo. Monaco's own texts stay English in Greek, Arabic and Malay. | not planned |
| Projects | A copy gets the original's name. The read-only pages have no project bar. A project file opens only through "Open a file…". | not planned |
| Simulator | The scenario moves in steps of 16 ms, so a wait of 1000 ms drives the robot for 992 ms (49.6 cm, not 50). The same on every computer. | not planned |
| Simulator | Breadboard: a button of the board itself (SW_N, …) does nothing on a pin that the circuit reaches; there the circuit decides. The LED of pin 13 on the board takes no current from the circuit. | when someone needs it |
| Simulator | Breadboard: the bar has fourteen tools and scrolls sideways on a phone; with A12.10 it gets more parts and needs groups. A module covers the holes beside its pins, and those holes can still be chosen with the keyboard. | A12.10 |
| Simulator | Breadboard on a phone: the shield is 340 px wide (a hole every 11 px) and scrolls; Larger makes it twice or three times that. The picture of the board under it is small there. | A13 looks at it |
| `shared/types/` | The `.js` and `.js.map` files next to `boards.ts`, `saved_state.types.ts` and three more are committed copies, and the IDE bundle reads the `.js` before the `.ts`: a change in one of these `.ts` files has to be made in its `.js` too. | a step of its own: remove the copies |
| Simulator | The chunks `scenario-moving` and `scenario-wall` hold the same code (4.8 kB each). | not planned |
| Saving | A project may hold 2 MB of scenario documents, and a request may be 2 MB (`BODY_LIMIT_KB`), so the request limit is reached first. A circuit is at most about 12 kB. | not planned |
| A7 | Saved programs from a real database dump were never loaded in Blockly 13, only the test programs. | at the first deploy |
| Dev site | Its database may hold doubles and loose portfolios from before A10.4. | by hand |

---

# Part A — Application

## A1 to A11: done

What each part gave, and what still binds. The task lists and the records of the work are in git history.

**A1. Security fixes.** Closed: what the compiler can reach, what the pages print from a request or a saved
program, the OAuth flow's checks, what is logged, and which files are served (`/dwenguinoblockly` is an
allow-list, `backend/middleware/static_file_guard.ts`). Compiling stays anonymous, with rate limits per IP. The
details are in the commits. *Still to do:* new JWT and cookie secrets, in Window 2 (C2), because that logs
everyone out.

**A2. One deployable image.** The `Dockerfile` in this repo builds one image that is configured by environment
variables only (`backend/.env.example`), with `/healthz`, a clean shutdown and a logger with levels (`LOG_LEVEL`).
The web server still runs as root so that it can start the compiler as the user `compiler`; non-root comes with
the separate compile worker (A5).

**A3. Dead weight.** The source tree went from 168 MB to 78 MB and from 7,777 to 1,188 files. Kept on purpose:
`ElementQueries`, `diff.js` and `exercise_templates/`.

**A4. Tests.** Generator snapshots for every example program and every block (296), route and compile tests
against the TypeScript sources, and a browser smoke test with puppeteer. The Halberd and V3 compile tests take
minutes and run only with `COMPILE_TESTS=all`.

**A5. Compile service.** `backend/compile/` (described in `backend/README.md`): a queue that refuses work past
`COMPILE_QUEUE_LIMIT`, a cache of successful compiles that is emptied at start-up, and build folders that are
kept between compiles (Dwenguino 4 s → 0.6 s, Halberd 7.5 s → 2.5 s, V3 23 s → 9 s). `backend/compile_worker.ts`
runs the compiler as a separate service without secrets, network or a writable file system
(`deploy/compose.compile-worker.yml`). *Still to do:* use the worker in the compose files of `ci_setup` (C2).

**A6. Privacy.** A user can export their data and delete their account (`GET /user/export`,
`DELETE /user/account`, "Your data" on the profile page). Google Analytics loads only after consent. The session
lasts 24 hours. If a database holds two users with the same platform and id, the unique index cannot be built:
the app keeps running and logs the doubles.

**A7. Blockly 13.** Blockly is the npm package, bundled by `webpack.blockly.cjs`, which sets `window.Blockly`.
Dwengo's block and generator files are still `<script>` tags with `goog_shim.js`: see A7.1. The Functions
category uses a Dwengo flyout, because Dwengo's procedure blocks read XML only. The event logs keep their old
format.

**A8. One UI.** The IDE's header, layout and dialogs are Lit + Vaadin; Bootstrap, jQuery UI and the Material
components are gone. One set of design tokens, a Dwengo Blockly theme, compile errors in plain words, a layout
for every screen size, keyboard navigation in the workspace, and all texts in `@lit/localize`
(`ide_messages.ts`, read with `DwengoUI.t(id)`).

**A9. Code view.** Monaco 0.58 is loaded only when the code view opens (the IDE in block mode went from 1.36 MB
to 0.32 MB transferred). One editor with a model per tab, in the Lit part `dwengo-code-view`. IntelliSense comes
from a catalog per board (`textual_editor/catalog/`), and compile errors are markers in the editor. To keep in
mind:
- Monaco pins a `dompurify` with an advisory; an npm `overrides` entry gives it the project's own. Keep it at a
  Monaco upgrade until Monaco's pin is fixed.
- Monaco has no Dutch. Ours is `textual_editor/nls/monaco_texts_nl.ts`; after a Monaco upgrade run
  `npm run monaco-messages` (a test fails when it is out of date).
- After adding a board or a library, run `backend/compilation/scripts/extract_code_catalog.mjs` and compare the
  catalog by hand.

**A10. Backend.** Settings are read and checked in `backend/config/` and each has its own switch; `NODE_ENV` only
picks defaults. One way to handle a request: `requireUser`, `HttpError`, one error handler that answers
`{message}`. Every route with a body has a zod schema (`backend/validation/schemas.ts`), and a test fails for a
route without one. One OAuth flow with `fetch`. Express 5, with the "extended" query parser kept so that
`rejectOperatorKeys` still works. The image installs only the server's 12 packages (27 MB instead of 240 MB).
To keep in mind:
- **Decided 12 December:** class groups, assignments and portfolios are kept and finished. Their access checks
  are done (`queries/portfolio_access.ts`), behind `CLASSROOM_FEATURES`.
- **Kept for the IDE:** a compile error is a 200 with `error.log`, the first save answers 302 with
  `redirectUrl`, and an update of a deleted program answers 204.
- The compile settings and `LOG_LEVEL` are read outside `config/`, because the compile worker runs without the
  web app's settings.
- The test users are created only when missing (`npm run seed`, refused in production).

**A11. Projects and saving.** One editor window holds one project: the blocks, the code files, the view, the
board, the scenario with its settings and documents. The header shows its name and where it is kept.
- **Decided 13 December:** autosave stays for a project in an account. Drafts are one per window, kept 30 days in
  the browser. Someone else's project opens without saving to the original, and the user can save a copy. The
  saved-state schema may change, after a check of its other users: portfolio items, the A6 export and deletion,
  the dashboard list, and documents from before the change.
- **Built:** `project/project_saver.ts` (when and where a project is saved), `draft_store.ts` (drafts per window,
  with an owner key that holds no user id), `project_lock.ts` and a `revision` per save (the server answers 409
  for a save based on an older one, and the editor asks which version to keep), `scenarioSettings`, and
  `project_file.ts` (the project as one `.dwengo` file).
- **To know:** a returning student gets a dialog that offers their drafts, one click more than before. On a
  shared computer a visitor's drafts are offered to the next visitor; a logged-in user's drafts are not.

## A7.1. Block and generator files as ES modules *(M, mechanical, one folder per PR; not started)*

The IDE page still loads 55 files from `Blockly-for-Dwenguino/blockly/blocks/` and `generators/` with `<script>`
tags, in a fixed order, and `goog_shim.js` exists only so that the block files can call `goog.provide`.

1. Per file: drop `goog.provide` and `goog.require`, import Blockly and the generator the file extends, and export
   nothing (the files register blocks and generator functions as side effects).
2. Import them from the Blockly bundle (`DwenguinoIDE/js/src/blockly/`) in the order the pages load them today, so
   that `index.ejs`, `readonly.ejs` and the test loader `tests/unit/Blockly-for-Dwenguino/blockly/load_blockly.js`
   need only the bundle.
3. Delete `goog_shim.js` and the script lists; remove `/blockly/blocks/` and `/blockly/generators/` from the
   static file allow-list.
4. The block files read their texts and the pin table (`DwenguinoBoardPins`) when they are defined, so those must
   still load first.

*Done when:* the snapshots are identical, the smoke test passes, and no page loads a file from `blockly/`.

## A12. Simulator *(L in all; one step per branch, in the order below)*

**The model.** A program runs in the simulator as it would on the board the pupil selected: a wait takes as long
as on hardware, and a pin has one state that every part connected to it sees. A simulation (the board alone, a
riding robot, a breadboard, a gripper) is a module with its own picture, parts, blocks and saved content, and it
is loaded only when it is chosen. The pupil can see whether the program runs, which block is running and what
went wrong.

The audit of 14 December (the core read in full, the built IDE run in a browser at three sizes, three code
reviews) gave 30 findings. Those that A12.1 to A12.5 closed are in git history; the open ones are in the table
further down.

### Decided

**For the whole part (14 December)**
- **Engine:** the blocks become JavaScript, and JS-Interpreter runs it step by step. The compiled program is not
  emulated, so code written in the code view is not simulated.
- **Time:** as on the real board. A wait is exact and a block takes microseconds. A speed control and a Step
  button show the blocks one by one.
- **Boards:** the simulator simulates the selected board (Dwenguino, Dwenguino V3, Halberd): its pins, its
  voltage, its built-in parts and its picture.
- **Scenarios that are offered:** the plain board, the riding robot (with and without wall), the spirograph and
  the social robot.
- **The conveyor and the plotter are hidden, not deleted** (changed 15 December; first decided: deleted). Their
  code stays in the repo and keeps building, so that they can be updated and offered again.
- **Breadboard:** a real circuit solver of our own that gives voltages and currents for the steady state:
  resistors, LEDs and diodes, buttons, potentiometers, light sensors, transistors as switches, and the board's
  pins. No capacitors or coils. The known open solvers are GPL (CircuitJS) or large and made for batch runs
  (ngspice as WebAssembly); this project is MIT.
- **Parts:** one parts system for the breadboard and the social robot. It is built for the breadboard, then the
  social robot moves onto it; saved robot designs are converted when they are opened.
- **Gripper:** the real Halberd gripper, so that a program moves from the simulation to the hardware unchanged.
- **Order:** the breadboard before the gripper.

**In the steps**
- **A12.2 (14 December). Speeds:** real time, 10 blocks per second, 2 blocks per second, and Step. In real time a
  block costs about 50 µs of simulated time, ten times the real board, so that a slow computer keeps up; the
  result of a program is the same on every computer. **An edit during a run stops the run**, with a note.
  JS-Interpreter is a copy of the official files at a named commit in `DwenguinoIDE/js/lib/js-interpreter/`
  (Apache 2.0), updated by hand.
- **A12.3 (14 December). Several names can be one pin**, as on the board (servo connector 3 is the pin of a
  button). One pin used for two things: the run goes on, the last value written counts, and a note names both
  uses. An LCD row that does not exist: the text goes on the last row, as on the board, with a note. A part the
  selected board does not have: nothing shows, with a note. The pictures of the V3 and the Halberd are plain
  drawings that better art can replace without a change in the code.
- **A12.4 (14 December). A scenario that does not fit the selected board** stays in the picker, greyed out, and
  says why; when the board changes to one it does not fit, the simulator moves to the plain board and says so.
  **The plain board** is a scenario of its own and the start of a new project. **The scenario document**
  (versioned JSON for what a pupil builds in a scenario) is part of the saved project.
- **A12.5 (15 December). The controls bar shows only the buttons that can be used**, each with its word, and the
  state in words. **The scenario picker is a button that opens a list** with names. **In a scenario with a field
  the field is above and the board under it.** **No notice at the blocks** while a program runs.
- **A12.6 (15 December). A hidden scenario is offered again by a server setting**, `EXTRA_SCENARIOS` (a list of
  names; empty by default). The gripper prototype uses the same setting; its flag is gone. **A project made
  with a hidden scenario opens with the plain board and keeps its scenario** and settings, with a note; it
  changes only when the user chooses another scenario. **The conveyor's blocks are hidden with it** (see A14).
  **The riding robot's world:** a field of 150 × 100 cm, 50 cm/s with both motors at 255, turning as the
  distance between the wheels gives it. In the open field a robot that leaves on one side comes back in on the
  other; between walls it stops at the wall.
- **A12.7 (15 December). The breadboard is the Dwengo expansion shield**, drawn after its photo: the small
  breadboard of 17 rows without power rails, the extension connector with every free pin, and the Arduino
  sockets. **First parts:** wire, resistor, LED, push button, potentiometer. **Placing is two taps:** a tool,
  then a hole (and a second hole for a wire or a part with two legs); the same with mouse, finger and keyboard.
  **Hidden until A12.9**, when a program can light an LED on it.
- **A12.8 (15 December). Limits:** more than 20 mA through an LED or a pin is too much, on every board (the
  value the parts are made for, not the most they survive). **"+" on the V3's shield is 3.3 V.** **No limit
  for the whole circuit:** only a short is named.
- **A12.9 (15 December). Too much current breaks the LED until Stop**, or until the circuit is changed.
  **Measuring is by selecting:** a selected part shows its current and voltage, and the keyboard place says the
  voltage of a hole; no multimeter tool. **The modules are a step of their own** (A12.9b). **The breadboard is
  offered to everyone** from this step on. **The three pin blocks** (set a pin, analog write, analog read) are
  in the shared toolbox `board.xml`, for every scenario that uses it; A14 orders them.
- **A12.9b (15 December). The breadboard gets the parts the social robot has.** Now the simple ones: servo,
  sonar, buzzer, light sensor, RGB LED, sound sensor, touch sensor, motion sensor. The LED matrix, the
  continuous servo and the LCD come with A12.10. **A module without supply is named as a problem.** **No new
  blocks:** a sensor is read with the pin blocks; A14 decides on the social robot's sensor blocks.
- **A12.9c (16 December). How the breadboard is worked with.** The digital pins are printed with a D (D13),
  as the blocks name them. The parts are **a tray with groups** (tiles with picture and name). A wire **hangs
  or lies straight**; a straight wire gets its corners by **dragging a piece of it** after it is drawn.
- **A12.10 (15 December): waits until you say.** Already answered for when it starts: a design is saved as a
  versioned document, and the old XML is converted when a project is opened and stays in the project
  untouched; the work goes in two steps (A12.10a: the LED matrix, the continuous servo and the LCD as parts on
  the breadboard, with the display blocks and groups in the bar; A12.10b: the new robot builder, old designs
  converted, the old code removed). Still open: how a robot part is connected.

### Done: A12.1 to A12.9c

**A12.1. The bugs that needed no design choice.** A robot design is no longer emptied by a reload; a program
error ends the run with a message; the board's buttons and the sonar work while stepping and paused; the sonar
answers on the pins of its block. Finding 29 (security) is fixed; its details stay out of this public file
until the fix is in production.

**A12.2. The runner.** `simulation/program_runner.ts` runs the program in JS-Interpreter against a simulated
clock; `simulation_runner.ts` does start, pause, step and stop. `debugjs` is gone and the CSP has no
`'unsafe-eval'`. A scenario gets one step per 16 ms of simulated time, whatever the number of blocks. On a
computer that is too slow, simulated time runs slower than the clock and a note says so. A hidden tab stands
still.

**A12.3. The board model.** One pin table for the blocks, the generators and the simulator
(`shared/types/board_pins.ts`; a test compares it with the cores' header files). `simulation/board_state.ts` holds
what is on each pin, the built-in parts and the notes. An LED is as bright as the share of the time its pin was
high. One audio context for the page. In the generated JavaScript a pin is its name. Choices made while building:
a program may read back a pin it writes; `analogWrite` on a pin without PWM is low below 128; the riding robot
does not drive on a Halberd. The voltage and the highest analog value of each board are in the table and are
first used by the breadboard (A12.8).

**A12.4. Scenarios as modules.** A scenario is one folder with a `manifest.ts`, listed in
`simulation/scenario_registry.ts`, written against the contract in `scenario/scenario.ts` and fetched when it is
chosen. The IDE bundle went from 1,404,566 to 390,086 bytes; three.js is fetched only with the gripper. A block
of a scenario that is not shown does nothing, with a note. Scenario documents are limited in
`shared/types/scenario_document.ts`. Leaving a scenario leaves no listeners, timers or observers behind. Only
the plain board is written against the contract itself; the older scenarios answer it through their base class.

**A12.5. The simulator's UI.** The controls bar (`dwengo-sim-controls`) and the scenario picker
(`dwengo-scenario-picker`) are Lit parts; `sim_controls_model.ts` says which buttons each state has. The board
picture fills its pane up to 520 px, its five buttons work by pointer and by keyboard, and every part has a name
for a screen reader. The smoke test scans the simulator pane with axe-core. Choices made while building, a
first version for you to look at:
- The first button of a paused run keeps the word "Start".
- The bar keeps its size in every state, so nothing moves under the pointer.
- After a state change the keyboard focus stays in the bar, never on Stop.
- Under a bar width of 640 px the state is a coloured dot, with the word as its title and for a screen reader.
- A scenario name that does not fit the picker's button is cut off; the whole name is in the list and the title.
- An error message stays until the next run or another scenario.
- While paused, a key switches a board button instead of holding it, so that the keyboard is free for Step.

**A12.6. The kept scenarios on a real world; the others hidden.** The riding robot's world is
`scenario/ridingrobot/robot_world.ts`: centimetres, two wheels, movement by `dt`, without the DOM.
`riding_robot_scenario.ts` draws it against the contract, in shares of a field that keeps its shape, so the same
program drives the same path at every screen size (checked on a desktop and on phones of 390 and 360 px). The
spirograph keeps its drawing as dots in the machine's millimetres and draws them again after a resize. A
manifest with `hidden: true` is offered only on a site that names it in `EXTRA_SCENARIOS`: the conveyor, the
plotter ("Drawing robot") and the gripper. The toolbox of the board, the robots and the spirograph is one file,
`levels/board.xml`; its two copies and the six unused toolbox files are gone, and three of those are kept in
`tests/fixtures/old_toolboxes/` so that their blocks stay in the generator snapshots (84 snapshot names changed,
no generated code did). Also fixed: a program read 0 from the scenario's sonar in its first instruction.

**A12.7. Parts and the breadboard editor.** In `scenario/breadboard/`, without the page and with tests:
`expansion_board.ts` (the shield: every socket, its print and what it is connected to), `parts/` (a part is one
file: terminals, how it goes into the holes, properties, picture; listed in `parts/index.ts`), `circuit.ts`
(the circuit and its document, version 1; a hole holds one leg or wire end) and `editing.ts` (what each action
does, undo). The editor is the Lit part `dwengo-breadboard-editor`, which draws that model: the dashboards
bundle reads the folder too. The scenario fits the boards with the expansion connector (`expansion` in the pin
table), so not the Halberd. Choices made while building, a first version for you to look at:
- A resistor reaches 2 to 8 holes and an LED 1 to 4; the push button has four legs and sits over the gap; the
  potentiometer has three legs in a row and can be turned.
- The strips of connected holes are tinted, as on the photo.
- The editor's rows have a fixed height, so no hole moves when a text or a selection comes or goes.
- The bar of tools and the wire colours are one Tab stop each (arrow keys inside); on the shield the arrow keys
  walk over the holes and Enter chooses. A list names every part and wire with its holes.
- A drag with the mouse from hole to hole also places a wire; on a touch screen a drag scrolls.
- The potentiometer's knob position is a property of the part and is saved; a press of the button is not.
- A circuit can be edited while a program runs.

**A12.8. The circuit solver.** In `scenario/breadboard/solver/`, without the page: `netlist.ts` (everything
that is one piece of metal is one node), `board_conditions.ts` (what the board supplies and what each pin
does) and `solve.ts` (nodal analysis; Newton's method for the LEDs). A part's description now has its
electrical model (`electrical()`: resistors, diodes, contacts). `solveCircuit` gives the voltage of every net,
the current through every part and pin, and what is wrong: `short`, `ledCurrent`, `pinCurrent`, `looseInput`,
`pinVoltage` (more than the board's voltage on a pin: the "5V" socket on a V3), `unsolved`. A table of known
circuits is the test; 50 parts take about 4 ms. The model's values:
- A pin that gives a voltage has 25 Ω inside (30 Ω on the V3), so a pin wired to "−" gives 200 mA and not
  infinitely much; a pull-up is 35 kΩ (45 kΩ).
- An LED has its data sheet's voltage at 20 mA (red 2.0 V, yellow 2.1, green 2.2, blue and white 3.2).
  Backwards it lets nothing through and does not break.
- A short is "+" and "−" (or two supplies of a different voltage) joined by metal only, or more than 1 A from
  a supply. Then nothing is solved.
- A loose input is named only when something is in the pin's socket.
- The sockets Vin, RESET and AREF supply nothing.
- No current is given for a wire or the contacts of a button.

**A12.9. The breadboard runs with the program.** While a program runs or is paused the circuit works; after
Stop it is a drawing again. Every step of the scenario `breadboard_scenario.ts` takes what the program does on
the shield's pins from the board, `live.ts` solves the circuit, the pins the circuit reaches get its voltage
(`setInputVolt` of `board_state.ts`), and the editor gets what to show (`live_view.ts`). The breadboard is no
longer hidden.
- **PWM is not an average voltage** (the plan said so): an LED would stay dark below its own voltage, and too
  much current would go unseen. A step is cut in phases, each solved with its pins high or low; currents and
  voltages are the average, and too much current in one phase is too much. A pin that the program switches
  faster than the screen is treated the same way. Answers are kept, so a blinking LED is solved twice in all.
- **Reading:** `digitalRead` gives 1 from 0.6 of the board's voltage on and 0 up to 0.3 of it, and keeps its
  value between; `analogRead` gives the voltage as 0 to 1023 (4095 on the V3). A pin the circuit does not
  reach reads as before.
- **A pin is an output once the program wrote to it**, and an input otherwise: the simulator has no pin modes,
  so no internal pull-up either. The pins of the board's own buttons have the board's pull-up.
- **A loose input** reads 0 and is named when the program reads that pin.
- **The pupil sees:** how bright each LED is; a broken LED, dark with a cross; a push button that is held with
  the pointer (also under a wire) or with "Hold down" for the keyboard; the current and voltage of what is
  selected; every problem in words in the status line, and all of them behind a "Problems" button.
- Checked in the browser: a blinking LED with its resistor, a button with a pull-down, a potentiometer that
  dims an LED through `analogRead` and `analogWrite`, a missing resistor, a loose input and a short, on a
  desktop and a phone, in English and Dutch.

**A12.9b. Modules and more parts.** Eight parts, each one file in `parts/` (what the modules share is in
`parts/module.ts`): light sensor, RGB LED, buzzer, servo, sonar, and the sound, touch and motion sensors. A
description can now say more than its electrical model, and nothing else names a part:
- `supply`: the + and − terminals of a module. A module is solved twice: without its output, which gives its
  supply voltage, then with the output that supply allows (a new element, `source`). Under 3 V it does nothing,
  and when a pin of the board is on it, that is said (`noSupply`).
- `signal`: a servo shows the angle and a buzzer the tone that the program puts on its pin; a buzzer sounds
  through the board's sound button. A tone counts as a pin that is high half of the time.
- `sonar`: the sonar block reads the part's distance on the pins its trigger and echo are wired to. The slider
  for the sonar next to the board is gone in this scenario.
- `hold`: what the user does to it while the circuit works ("Touch", "Make sound"), by pointer or by keyboard.
- The light sensor has 1 MΩ in the dark and 1 kΩ in full light, set with a slider; each colour of the RGB LED
  is an LED of its own with the same 20 mA.
- A module lies beside its pins and covers the holes next to them; its prints are readable only when zoomed in.

**A12.9c. How the breadboard is worked with.** No change to what a circuit does.
- The tray (`PART_GROUPS` in `parts/index.ts`) stands left of the shield in a wide pane and above it in a high
  one, wherever the shield stays largest (`fitTray`); the fold button makes it one row, and in a pane as small
  as a phone's it starts folded and folds again after a choice. In the usual pane the room is at the sides,
  not above, as the question of 16 December wrongly said: hence the place at the left.
- What the next choice does is drawn before it is made (`renderGhost`): a part that is placed or moved is
  shown half see-through where it would land, grey where it cannot. A click on an end takes it up at once.
  With a mouse an end, a whole item (`moveItem`) or a piece of a straight wire is dragged.
- A wire can have `route: "straight"` and corners `via` (half pitches, at most 16) in the same document
  version 1; a hanging wire is saved as before. `wirePath` is its line, `bendWire` shifts a piece. By keyboard:
  the Bend button takes a piece up, the arrow keys shift it.
- Not done: dragging with a finger (taps only, so that the shield still scrolls), and shifting a whole item
  by keyboard (an end is moved with Enter).

### Findings that are still open

| # | Finding | Step |
|---|---------|------|
| 10 | Only block programs can be simulated. | stays so (decided) |
| 18 | Social robot: nothing checks for two parts on one pin when the user chooses the pins. | A12.10 |
| 20 | Dead files: the social robot's `costumes/`. | A12.10 |
| 25 | On a phone the conveyor is cut off and the social robot's stage is cropped. | conveyor: when it is offered again; A12.10 |
| 26 | Social robot builder: new parts land on the same spot, pin labels show only on hover, options open only by double-click, and only the part of a type that was added last can be removed. The design is kept in four places and its XML has no version. One new kind of part touches about 12 places in 5 files. | A12.10 |
| 27, 28 | The gripper prototype (hidden) is a viewer, not a gripper, and is not the kit's hardware. The audit is in A17. | A17 |

### Steps to do

| # | Step | Where | Done when |
|---|------|-------|-----------|
| A12.10 | **The social robot on the parts system** (18, 20, 25, 26). *(L)* The robot's parts are the same descriptions, with a picture for the stage. The LED matrix, the continuous servo and the LCD become parts too, for the robot and the breadboard, and the robot's display blocks work in both; the breadboard's bar of tools gets groups. Designs in the old XML are converted when opened. The builder's problems of finding 26 are solved in the new builder. The old factory and renderer and `costumes/` go. | `scenario/socialrobot/`, the parts of A12.7 | Old designs, also from before A11, open as the same robot (tests with saved designs). A part written once works on the breadboard and on the robot. |
| A12.11 | **The gripper:** moved to part A17 (19 December). | | |

**Asked at the start of a step.** Every step with a design choice starts with questions to you, with the options
explained; the answers are written under "Decided". Known so far:

| Step | Questions |
|------|-----------|
| A12.10 | How a robot part is connected: by choosing a pin as today, or with wires. |

## A13. Accessibility audit *(M for the audit; its findings size the fixes; not started)*

**Why.** The application is used in classrooms, where some pupils and teachers work with the keyboard only, with
a screen reader, with the page zoomed in, or on a phone or tablet. Parts were made accessible one by one: the
layout and the touch targets (A8.4), keyboard navigation in the workspace, the toolbar and the dialogs (A8.5),
the code view (A9.4) and the simulator pane (A12.5, the only part with an automatic scan). The application as a
whole was never checked, and nobody has used it with a real screen reader.

**The measure.** WCAG 2.2, level AA: the level that schools ask for and that the European standard for public
websites (EN 301 549) builds on. Where a criterion cannot be met (programming by dragging blocks), the audit says
what the alternative is.

**What is looked at.** Every screen a user meets, in Dutch and in English, on a desktop and on a phone:
- The IDE: the header and its menus, the project bar and its dialogs, the board and language choices, the
  Blockly workspace and its toolbox, the code view, the simulator with every scenario that is offered, the
  cookie notice.
- The read-only pages (`/readonly`, `/portfolioitem`).
- Logging in and the first visit after it.
- The dashboards, as a student, a teacher and an admin: the list of programs, the profile with "Your data",
  class groups, assignments and portfolios.
- The error pages and the messages of a failed save or compile.

**How.**
1. **By script:** axe-core on every screen and in every state (a dialog open, a menu open, an error shown), at
   desktop and phone size. This finds the faults a machine can find, about a third of all.
2. **By keyboard alone:** each main task from start to end. Build a block program and run it. Write code,
   compile it and read the error. Save, open, rename and download a project. Log in. As a teacher, make a class
   group and an assignment; as a student, hand in work. Noted per task: the order of the focus, whether the focus
   can be seen, where it gets stuck, and what cannot be reached.
3. **For a screen reader:** the names, roles, states and announcements of every control, read from the browser's
   accessibility tree by script. Then the same tasks with a real screen reader (NVDA on Windows, VoiceOver or
   TalkBack on a phone). A script cannot do this part: it needs a person.
4. **For low vision:** contrast of texts, icons, focus rings and the blocks of the Dwengo theme; zoom to 200%
   and larger text spacing; the page at 320 px wide without scrolling sideways; what is told by colour alone (an
   LED that is on, the state dot, an error in the code); movement that cannot be switched off.
5. **For touch:** the size of every target (24 px is the minimum of level AA; 44 px is our own aim since A8.4),
   and another way for everything that is done by dragging: blocks, the divider between the panes, the social
   robot's parts.
6. **The content:** page titles, the page's language in each of the ten languages, the page in Arabic (which
   reads from right to left), headings, labels and error texts of forms, texts for pictures, and what happens
   when the session ends after 24 hours.

**Known before it starts.**
- On a phone the board picture's buttons are 26 to 30 px, and at 360 px the IDE's header is wider than the screen.
- The social robot builder shows pin labels on hover only and opens options by double-click only (finding 26).
  It is rebuilt in A12.10, and the gripper in A17, so the audit looks at both briefly and gives its findings
  to those steps.
- The riding robot and the spirograph are drawings without a text for what happens in them, and the buzzer is
  sound only.
- How far block programming works with a screen reader depends on Blockly 13. The audit says what works today,
  and whether the code view is a full alternative.
- The serial monitor is a prebuilt element from outside this repo.

**What it gives.** No fixes: a table of findings in this file, as for A11 and A12. Each finding has its WCAG
criterion, the screen, how it was seen, how much it hinders (a task cannot be done, a task is hard, a detail)
and the step that fixes it. Then the steps A13.1 and further, in order of how much they hinder, each with a
*Done when*. The scan of the smoke test is widened in the first of those steps, so that what is fixed stays
fixed.

*Done when:* the findings and the steps are in this file, and you have decided which steps are done and when.

**Asked at the start.** Whether level AA is the aim. Who does the session with a real screen reader: you, a
colleague, or a pupil or teacher who uses one daily. Whether the site gets an accessibility statement (a page
that says what works, what does not, and where to report a problem). Whether the audit comes before the
breadboard, as proposed, or later.

## A14. Toolboxes by input, processing and output *(S–M; not started; asked for on 15 December)*

**Why.** The Flemish educational goals teach three principles: input ("invoer"), processing ("verwerking") and
output ("uitvoer"). The social robot's toolbox already has the categories Input and Output. The other toolboxes
(`levels/board.xml` and those of the hidden scenarios) put every board block in one category, "Dwenguino".

**What.** A review of the toolbox of each scenario, and a proposal that orders the blocks by these three
principles: sensors and buttons as input; logic, loops, functions, math, text and variables as processing; LEDs,
LCD, motors, servos and sound as output. The blocks of a scenario that is offered again (the conveyor's eight)
get their place in it. Block IDs and generated code do not change; the generator snapshots name a block by its
category, so their names do.

**Asked at the start.** The names and the order of the categories, also in Dutch. Whether "processing" is one
category with sub-categories or stays the present five. Whether every scenario gets the same structure.

## A15. For teachers: teaching materials, the classroom and assessment *(L in all; not started; asked for on 16 December)*

**Why.** Teachers should want to use the environment, and find it easy to put parts of it in their own teaching
materials and to assess their pupils with it. An audit on 16 December showed what a teacher has today:

- **Out:** a project as a `.dwengo` file, the blocks as `blocks.xml`. No picture of the blocks or the breadboard.
- **In:** another site opens the IDE with blocks (`?xml=`) or with text code (a form post); neither carries the
  board, the scenario or a circuit. There is no link to a saved project. The IDE may only be framed on dwengo.org
  and the configured origins.
- **Classes:** a class with a code and approval of students. An assignment is a name, a description and teams,
  each with a portfolio (text, a program, a robot design). No starter project, deadline or handing in. The
  question items are in the data model without a screen; "Insights" is empty; the attention marks are a
  highlight only. All of it is off in production (`CLASSROOM_FEATURES`), and only the ACM login gives the
  teacher role.

**The rule for every step: the environment does not get bloated.** What a pupil or a first-time teacher sees
stays what it is today; more is revealed step by step, to those who look for it.

- The base features (blocks, simulate, save, upload) keep their place and stay one action away. No step adds a
  permanent control to the IDE's header, the simulator's bar or the breadboard's tray.
- A new feature lives where its user already looks: exports and sharing in the project menu, class features in
  the dashboard, and only for the teacher role. A pupil never sees a teacher's control.
- Nothing asks for an account, a class or a setting before the base features work.
- An option of a feature (a locked circuit, a chosen toolbox, a deadline) is closed by default and has a
  default that fits most lessons: the short path is one action, the long one is there for who opens it.
- Each step is checked against this rule before it is merged: what the pupil's screen and the teacher's first
  screen show in addition, which should be nothing or one menu entry.

**Steps.** Each is a branch of its own and starts with its design questions. The order is the proposed one: first
what needs no backend and no account, then sharing, then the classroom features before they go live.

| Step | What | Size |
|------|------|------|
| A15.1 | ✅ **Save as picture.** Done, see below. | S |
| A15.2 | ✅ **Parts list** of a breadboard circuit. Done, see below. | S |
| A15.3 | ✅ **Printable handout** of a project. Done, see below. | S |
| A15.4 | ✅ **Presentation mode:** everything larger for the projector. Done, see below. | S |
| A15.5 | ✅ **Share link** to a project. Done, see below. | M |
| A15.6 | ✅ **Starter project:** a share link whose copies have fixed parts. Done, see below. | M |
| A15.7 | ✅ **Lesson toolbox:** the copies of a share link offer fewer blocks and breadboard parts. Done, see below. | M |
| A15.8 | ⏸ **On hold** (the user's word, 16 December). **Embed code** for a teacher's own site or learning platform. Small in code, but it widens the frame rule of the security settings: a decision of its own first. | S |
| A15.9 | ✅ **Join a class by link or QR code** instead of typing the code. Done, see below. | S |
| A15.10 | ✅ **A real assignment:** instructions, a starter project (A15.6), a deadline, a hand-in button. Done, see below. | M–L |
| A15.11 | ✅ **Overview per assignment:** every pupil with state and last change, and the handed-in work opened read-only. Fills "Insights". Done, see below. | M |
| A15.12 | ✅ **Feedback:** the teacher's note on handed-in work, shown to the pupil, with marks for what is new. Done, see below. | M |
| A15.13 | ✅ **Circuit report:** what the solver knows (a short, a broken LED, a part without supply) per pupil in the overview. Done, see below. | S |
| A15.14 | ✅ **Download all handed-in work** of an assignment at once: project files and pictures. Done, see below. | M |
| A15.15 | ✅ **Version history** of a project, to see the process and not only the result. Done, see below. | M |
| A15.16 | ✅ **Automatic checks:** the teacher states expected behaviour ("LED 13 blinks once a second") and the simulator says per pupil whether it holds. Done, see below. | L |

### Done: A15.10, a real assignment (16 December)

**Decided.** **Each pupil** gets a project and hands it in alone; teams and their portfolios stay next to
it. Handing in stores **a fixed copy, and handing in again replaces it**. **Late is possible and marked**;
a deadline is optional. The pupil hands in **from the project menu, with a note in the header**, and both
only exist for a project of an assignment.

**What it gave.**
- *Teacher.* The assignment dialog has instructions (the old description, to 5000 characters), a starter
  project chosen from the teacher's own saved projects, and a deadline. The list shows the deadline and
  "handed in 3 / 20".
- *Pupil, dashboard.* "Class groups" starts with "Your assignments" when a class has one: state, deadline,
  the instructions behind a closed line, and Start or Open. Start makes the pupil's project once: a copy of
  the starter as it is then, with what the teacher fixed in it under "Share…" (A15.6, A15.7), or an empty
  project.
- *Pupil, IDE.* The header's second line says "Hand in by …", "Handed in", "Deadline passed"; the menu has
  "Assignment: hand in…", a dialog with the instructions and the button. The project is saved first; a save
  that fails hands in nothing.
- *Server.* `deadline` and `starter` on the assignment, `assignment` on a saved project, a `HandIn` per
  pupil and assignment with the copy. Routes for pupils: `GET /assignment/mine`, `PUT /assignment/start/:uuid`,
  `PUT /assignment/handin/:uuid`. What was handed in goes with the assignment and with the pupil's account,
  and is in the pupil's data export.

**Fixed on the way.** The Assignments tab of a class stayed empty when the page was opened or reloaded on
it. Editing an assignment no longer removes its star.

**Left open.** A pupil who leaves
the class keeps the project; what was handed in stays until the assignment or the account is deleted.
The starter is read when a pupil starts, so pupils who start after the teacher changed it get the new one.
Texts in Dutch and English only. The date field is the browser's own.

## A16. Tutorials *(L in all; not started; asked for on 16 December)*

**Why.** The IDE had step-by-step tutorials: a box with Next and Previous that pointed at the button or block to
use. They were removed in A3 (`f7b64bbf`) because nothing started them any more. They cannot come back as they
were:

- A tutorial was a JavaScript file in the repository, with its texts in the old `MSG` files: only a developer
  could make one.
- A step named a DOM id and a position in pixels (`xOffset: "-375"`). The header, the simulator's bar and the
  dialogs are now Lit parts with their own shadow DOM, where an id from outside finds nothing, and the layout
  changes with the screen.
- Its texts were HTML, and it could not tell whether the pupil did the step.
- It used hopscotch, which is no longer maintained.

The 25 old tutorials are in git history (`git show f7b64bbf^:Blockly-for-Dwenguino/DwenguinoIDE/tutorials/`),
their texts in the language files of before A8.6.

### Decided (16 December)

- **A tutorial is a part of a project:** an optional `tutorial` in the saved state and in the `.dwengo` file. A
  tutorial file is a project file. Saving, drafts, the share link (A15.5), fixed parts (A15.6), the lesson
  toolbox (A15.7) and assignments (A15.10) then carry it without a route or model of their own. A tour of the
  environment itself is a nearly empty project.
- **Next and Previous, plus "do it" steps.** A step may have a condition from a fixed list; when it holds, the
  tutorial moves on. Next always works, so nobody is stuck.
- **Teachers make one by pointing and clicking in the IDE.** We and an agent write the file; the format is
  documented and a script checks it.
- **A step holds** text with light formatting, texts in several languages, images, and multiple-choice
  questions. The last two start with questions of their own (below).

### The design

**The document** (`shared/types/tutorial.ts`, with `validTutorial` as `fixed_parts.ts` has `validFixedParts`;
limits on steps and lengths; the backend's schema uses the same check):

```json
"tutorial": {
  "version": 1,
  "title": { "en": "Blink an LED", "nl": "Laat een led knipperen" },
  "steps": [
    { "text": "Open the simulator.", "target": "header.simulator", "next": { "when": "clicked" } },
    { "title": "The LED block", "text": "Drag **led on** into *loop*.",
      "target": "toolbox.block:dwenguino_set_led", "next": { "when": "block-present", "type": "dwenguino_set_led" } },
    { "text": "Press start and watch LED 13.", "target": "sim.start", "next": { "when": "sim-running" } }
  ]
}
```

- A text is one string or one per language; a missing language shows the project's first one.
- Formatting is a small fixed set (bold, italic, code, lists, line breaks), parsed to DOM nodes. Never HTML.
- No positions or sizes: the box places itself next to its target.

**Targets are names, not selectors** (`DwenguinoIDE/js/src/tutorial/targets.ts`). Each part of the IDE registers
what can be pointed at and how to get it on screen:

| Name | What |
|------|------|
| `header.run`, `header.simulator`, `header.view`, `header.board`, … | the header's controls; one behind "More" opens that menu first |
| `project.menu`, `project.menu:share` | the project menu and an entry (`data-action` in `project_bar.ts`) |
| `sim.start`, `sim.stop`, `sim.speed`, `sim.scenario`, `sim.scenario:breadboard` | the simulator's bar; opens the simulator pane first |
| `toolbox`, `toolbox.category:catDwenguino`, `toolbox.block:<type>` | a block in the toolbox opens its category first |
| `workspace`, `workspace.block:<type>` | the first block of that type in the workspace |
| `code.editor`, `code.output`, … | the code view |
| `board.part:<name>`, `breadboard.part:<type>`, `breadboard.tray:<type>` | given by the scenario (a new optional `getTargets()` in `scenario/scenario.ts`) |

A name gives an element or a rectangle (a block is SVG). A target that cannot be shown (a hidden block, another
scenario) shows the step in the middle without a highlight; it never blocks. The list of names is one table in
the code: the editor's picker, the check script and the documentation read it, and the smoke test checks that
every name of the plain page resolves.

**Conditions** (`tutorial/conditions.ts`, without the DOM, tested): `clicked` (the target), `block-present`
(type, optionally a count), `sim-running`, `sim-stopped`, `scenario` (name), `view` (blocks or code),
`breadboard-part` (type). They read what exists: Blockly's workspace events, `sim-action`, `scenario-choose`,
`project-action`, the scenario's document. The same list is the start of the automatic checks of A15.16.

**The player** (`dashboards/js/src/components/ide/tutorial_box.ts`, Lit): a box that is not modal (the pupil
works while it is open) with title, text, "step 3 of 7", Previous, Next and Close, and a ring around the target
that follows it on resize and scroll. Keyboard, a live region for the step's text, presentation mode and the
axe scan as the other parts. No library: the box is small, and a library (driver.js, shepherd) would still need
the targets, the conditions, our theme and the translations. The step a pupil is at is kept with the draft, not
on the server.

**Where it shows (the rule of A15).** A project without a tutorial shows nothing new. With one, the box opens
and the project menu has "Tutorial" to open it again. The built-in tutorials are one entry, "Tutorials…", in
the project menu. "Make a tutorial" is in the project menu too.

**The editor** (A16.4): "Make a tutorial" shows the list of steps next to the IDE. "Add step" → click what it
points at (the registered targets light up under the pointer) → type the text → choose how it continues, with
the condition proposed from the target (a toolbox block proposes "this block is in the workspace"). Preview
plays it. It is saved and shared as the project it is in.

**For an agent** (A16.5): `documentation/tutorials.md` (the format, every target and condition, two examples),
`npm run check-tutorial <file>` (the format, the target names, block types against the block files, languages
that miss a text), and a short skill that names both. An agent then makes a `.dwengo` file from a lesson
description and checks it itself.

### Steps

| Step | What | Size |
|------|------|------|
| A16.1 | **Format, targets and player:** the document and its check, in the saved state and the project file; the targets of the header, toolbox, workspace and simulator's bar; the box with Next and Previous; one built-in tour of the environment. | M |
| A16.2 | **"Do it" steps:** the conditions; targets from scenarios (board, breadboard). | S–M |
| A16.3 | **Built-in tutorials:** the "Tutorials…" list, files in `DwenguinoIDE/tutorials/`, texts per language; the old tutorials worth keeping, rewritten. | M |
| A16.4 | **The editor** for teachers. | M |
| A16.5 | **For agents:** the documentation, the check script, the skill. Can come right after A16.1. | S |
| A16.6 | **Images** in a step. | S–M |
| A16.7 | **Multiple-choice questions.** | M |

**Asked at the start of a step.**
- *A16.1:* the impact check of the schema change (A11): old pages that save a project without `tutorial` must
  keep it, as with `scenarioDocuments`.
- *A16.3:* which of the old tutorials return, and who translates them.
- *A16.4:* whether everyone or only the teacher role sees "Make a tutorial".
- *A16.6:* where an image is kept (in the file as data, with a size limit, or uploaded), and what a public share
  link may show: today a shared project holds no free picture.
- *A16.7:* whether answers are kept at all (the old system saved them and the terms text in `accept_terms.ts`
  still says so), for how long, and who sees them; without keeping them a question is only feedback to the
  pupil. Belongs with the overview of A15.11.

### Done: A15.11, the overview per assignment (16 December)

**Decided.** The teacher opens **only what was handed in**; of work in progress the overview shows that it
was started and when it was last saved. The work opens **in the editor, read-only, in a new tab**. The
overview is in the **"Insights" tab, one assignment at a time**.

**What it gave.** The tab has a list to choose the assignment, a line of counts and a table: pupil, state
(not started, started, handed in, handed in late), last saved, handed in, Open. It says when a pupil
changed the project after handing in, and marks a pupil who handed in and left the class. The count in the
list of assignments is a link to it, and the address names the assignment. Open shows the copy in the
editor the way someone else's project opens: the header says "Handed-in work" and when, nothing the
teacher changes is kept, "Save a copy" puts it in the teacher's own account. Routes for the teacher of the
class only: `GET /assignment/overview/:uuid`, `GET /assignment/handedin/:uuid` (not kept by the browser).

**Left open.** The overview is as fresh as the last Refresh. No sorting or filter: a class fits on a
screen. "Save a copy" of handed-in work was not tried here.

### Done: A15.12, feedback (16 December)

**Decided.** **One note from the teacher per pupil** and assignment, no conversation. With it an optional
**"please improve and hand in again"**; no marks or scores. The teacher writes it **in the editor, next to
the work**.

**What it gave.**
- *Teacher.* Handed-in work has "Feedback…" in the project menu: a text, the tick box, and where the note
  stands (not read, read, the pupil handed in again since). The overview has a Feedback column and counts
  who waits: handed in without a note on that version.
- *Pupil.* The note is in the list of assignments (a closed line, marked "new") and at the top of the
  assignment dialog in the editor. Asked to improve, the assignment reads "To improve" and comes first,
  until the pupil hands in again. Opening the note tells the teacher it was read.
- *Server.* The note is part of the `HandIn` (`feedback`: text, improve, when, on which version, read).
  `PUT /assignment/handedin/:uuid/feedback` for the teacher of the class, `PUT /assignment/feedback/:uuid/read`
  for the pupil. A note is only taken on the version the teacher had open. It goes with the hand-in: deleted
  and exported with it.

The attention marks of the portfolio items were not used: they belong to items of a team's portfolio, and
since A15.10 the work is a pupil's own project. The marks here are worked out from the dates.

**Left open.** One note, so an earlier note is gone once the teacher writes on a new version. The teacher
reaches a pupil only through handed-in work. No notice outside the application (no e-mail). Texts in Dutch
and English only.

### Done: A15.13, circuit report (16 December)

**Decided.** The circuit is tried **as it is built, without the program**. In the overview it is **one
column**: the size and the number of problems, which opens to the list.

**What it gave.**
- The overview of an assignment has a "Circuit" column when someone handed in a breadboard: "No problems
  found" or "2 problems" (closed; it opens to the problems in words, with the part and its place), and the
  number of parts and wires. The counts line says how many circuits have a problem. A line under the table
  says what the check covers.
- It tells: a short circuit (also one that only comes when a button is held), an LED that breaks for lack
  of a resistor, a pin wired straight to + or −, too high a voltage on a pin, a module without supply.
  After a short nothing else is told of that circuit.
- `circuit_report.ts` works it out with the solver the simulator uses: at rest, with every button held,
  and with each wired pin high and low in turn. The server only sends the breadboard of the handed-in copy
  with the overview; the report is made in the teacher's browser, so the server does not run the solver.

**Left open.** Without the program the report cannot say that a pin is used the wrong way round (an output
on a button), nor that the circuit does what the assignment asks. Two pins switched against each other are
not tried. Only handed-in work is checked. Texts in Dutch and English only.

### Done: A15.14, download all handed-in work (17 December)

**Decided.** Per pupil **one picture: the blocks and the scenario on one sheet**, as "Save as picture"
gives; the teacher can leave the pictures out. The zip also holds **the class list as CSV**. The files are
**flat, by pupil name** ("Peeters Jana.dwengo", "Peeters Jana.png"), with "(late)" in the name of late work.

**What it gave.**
- The overview has "Download all…" next to Refresh, once someone handed in. Its dialog says what the file
  holds, has one tick box (with pictures, on) and shows the progress per pupil. Closing it stops.
- The zip is named after the assignment. A project file opens in the editor as "assignment – pupil". The
  class list has a row for every pupil of the class: name, state, last saved, handed in, late, problems in
  the circuit, feedback, file. Its separator follows the computer's language, so that Excel opens it in
  columns; a name that looks like a formula stays text.
- Everything is put together in the teacher's browser. `GET /assignment/work/:uuid` gives the handed-in
  copies to the teacher of the class. A picture is made by the editor itself: the overview opens the work in
  a frame that is not shown (`picture=1`), and the editor gives the picture back as a message to a page of
  the same site. The zip is written by our own small writer (stored, not compressed): no new dependency.

**Left open.** A project of code has no picture (the dialog names those pupils). The pictures come one
after the other, well under a second each on a fast computer, but a large class on a slow one waits. Work
that is not handed in is not in the file. The picture mode of the editor has a browser check by hand, not
one in the smoke test (which runs without a login). Texts in Dutch and English only.

### Done: A15.15, version history (17 December)

**Decided.** Versions are kept of **every project in an account**, not only of assignments. **The owner**
sees them and can go back to one; **the teacher sees the versions of handed-in work, up to the hand-in**.
A version **at most every 10 minutes** of work and one at each hand-in, **50 per project**, kept as long as
the project. Shown as **a timeline; a version opens read-only** in a new tab.

**What it gave.**
- "Versions…" in the project menu of a project in the account, and of handed-in work a teacher has open:
  the versions with their moment and size (blocks or lines of code, what is on the breadboard), what was
  handed in marked. The dialog says what is kept, how long and who sees it.
- A version opens like handed-in work: not saved, "Earlier version" and its moment in the header. The
  owner has "Go back to this version…" there: the project gets that content, and what it was is kept as
  a version first, so going back can be undone. A window that still had the project open is asked before
  it saves (the conflict of A11.4).
- *Server.* `ProjectVersion` (a copy of the content, its size, handed in or not), kept by
  `utils/project_versions.ts` at a save of an existing project. Content equal to the last version is not
  kept twice. Above 50, the version closest in time to its neighbours goes; the first, the last and what
  was handed in stay. Versions are deleted with the project and with the account, and are in the export.
- The teacher reaches versions only through handed-in work of an own class, and only those up to the
  hand-in: what the pupil does afterwards stays with the pupil, as in A15.11.

**Left open.**
- The privacy notice users accept (`components/util/accept_terms.ts`, and the document on dwengo.org)
  speaks of "the programs users save"; it does not name earlier versions or handed-in copies. Whether it
  needs a sentence is for Dwengo to decide.
- Storage: up to 50 copies of every project in an account. No limit in time other than the project's life.
- A pupil who deletes the project takes its versions along; the handed-in copy stays with the teacher.
- No comparison of two versions side by side, and no picture per version. Texts in Dutch and English only.

### Done: A15.16, automatic checks (17 December)

**Decided.** The teacher picks from **a short list of ready-made checks, in a form**; no language to write
them in. **The pupil runs them** on the own work, and **the teacher sees handed-in work checked** in the
overview. They are written **in the editor, with the starter project**, from "Share…". A result is **the
sentence and what was seen instead**; no marks.

**What it gave.**
- *The checks* (`shared/types/project_checks.ts`, at most 12 per project): a pin or LED blinks about every
  n seconds, is on or is off after n seconds; the LCD shows a text; the buzzer sounds; a servo is at an
  angle; the program uses a block; the circuit has a part. Each can hold "while a button is held".
- *Writing them.* "Share…" has a closed line "Automatic checks in the copy" with "Write checks…". The
  dialog shows each check as a sentence, and "Try the checks on this project" runs them on the teacher's
  own solution. Only a project with checks has "Checks…" in its menu: nothing new shows without them.
- *The pupil.* The checks go along with every copy (assignment, share link, project file), marked as
  given: there they are run, not changed. "Check my work…" in the project menu and in the assignment
  dialog says per check "Done" or "Not yet" with what was seen ("It blinks about every 0.2 s"). It works
  without an account, from a share link too.
- *The teacher.* "Run the checks" in the overview runs them on each handed-in copy, in the teacher's own
  browser (the hidden frame of A15.14), with the checks as the starter has them now. The "Checks" column
  opens to each check; the class list of A15.14 has "Checks done".
- *How a check runs* (`DwenguinoIDE/js/src/checks/check_run.ts`, tested without a browser): the program
  runs on a board of its own in simulated time (3 to 90 s of it, in well under a second), once per button
  situation. The simulator the user sees is not touched. A blink may be 25 % off, an angle 5°.

**Left open.**
- Only the board is simulated: not a scenario (a robot that drives) and not the breadboard's circuit. A
  project in the code view is not run; its checks say so.
- The pupil sees the checks, and can change them in the own copy or file; the teacher's overview does not
  rely on that copy's checks. The results in the overview are not stored: they are run again when asked.
- A check says whether something happens, not whether the work is good; the dialogs say so.
- Texts in Dutch and English only.

## A17. Grip->IT: pick and place with the kit's grippers *(XL in all; A17.1 to A17.8 done; asked for on 18 and 19 December)*

**Why.** Dwengo organises a competition in which pupils of secondary schools design a gripper that picks up
everyday objects, also soft ones and ones that break. The gripper sits on a robot arm whose motion we define.
The simulation is the practice ground for it: the same task, the grippers of the Grip->IT kit, objects that
behave as real ones do. It replaces the gripper step A12.11 and the gripper prototype.

**The task.** The arm starts above the object, goes straight down, the gripper closes, the arm goes up, moves
to another point above the table, goes down, the gripper opens, the arm goes up. The pupil chooses three
numbers: an offset in x and in y of the start position, and how far the arm goes down. The rest is the gripper
and its program.

### The audit of the prototype (18 December)

Read in full and run in a browser (`EXTRA_SCENARIOS=gripper`). It is a viewer for a mechanism described in a
file, not yet a gripper.

| What | Finding |
|------|---------|
| The mechanism | One merged STL of 11.5 MB, cut into loose pieces at every load; the largest piece is taken as the base and the next two as the jaws. The other pieces never move. |
| The solver | A general constraint solver (about 1,500 lines). The gripper's constraints ask two points of one rigid part to meet, so it never converges, and with a program running the model falls apart. |
| Grasping | The list of touch sensors is empty, and the test object is 0.015 units in a model in millimetres. Nothing can be held or sensed. |
| The hardware | Moved by servo 1 and 2 of a simulated Dwenguino. The kit runs on a Halberd, with a pressure sensor and a distance sensor, and has no blocks. |
| Time | Servo movement by the wall clock, the object falls 1/60 s per update: speed and pause of the simulator do not apply. |
| Loading | The model is served uncompressed and loaded again at every Stop. The loader for compressed models fetches its decoder from a Google server. |
| The interface | A developer panel in English over the model, `alert()`, debug labels in the scene, about 75 console lines per load and one per update. No message without WebGL. |
| The contract | On the old base class; no saved settings, no picture, no tests. |
| Leftovers | Two `utils.js` with the same functions, eight documents that exist twice, the copy in `documentation/gripper/` that breaks the root type check, an icon of 673 KB. |

Of all this the three.js view stays. The solver, the descriptors, the uploads and the panel go.

### The kit (from the Grip->IT sheets)

Learning path `gripit_fiches` in `dwengovzw/learning_content`; the design files of every printed part are
there as STEP and STL (`learning_objects/*/content/gripit/fiches/*/final_designs/`).

- **A gripper is built of finger modules** on the Halberd connection plate: two to four fingers. Each finger has
  its own MG90s servo.
- **Two mechanisms:** the parallelogram (the fingers stay parallel) and the rotating arm, which also exists in
  a flexible version.
- **The fingertip** is plain, or the sensor module: a pressure sensor (analog, A0) and a VL53L4CD distance
  sensor (I2C), under a soft TPU cap.
- **Own work** goes on the dovetail connection: an own fingertip, an own finger, or a gripper from nothing on
  the plate.

### Decided (19 December)

- **Real physics, not a rule:** contact, friction and deformation decide whether an object is held, slips, is
  crushed or breaks.
- **Three kinds of object:** rigid (a cube), soft and elastic (a sponge), soft and permanently deformed (a
  paper cup, a sheet of paper, a strawberry). Small everyday objects, **under 300 g**.
- **First the grippers of the kit**, chosen within it: mechanism, number of fingers, fingertip. An own design
  comes later, if feasible.
- **The gripper acts on its own; no remote control.** What starts it is one of: the arm's command over
  Bluetooth (open and close of `HalberdGripper`), a button on the gripper, or its own sensors.
- **The arm is a Fairino FR3.** Its speeds and heights follow from tests in practice that are still to be done;
  until then they are placeholders in one file.
- **An own physics solver is tried first** (A17.1). An existing engine stays possible: when the trial or a
  later step shows it is better, or when the application gets bloated (the limits are below).
- **The models of the 3D building instructions on dwengo.org may be reused.**

### The design

**One scene, in real units.** A table, the object, a target, the gripper on the arm's wrist. Millimetres,
grams, seconds; simulated time with a fixed step, so speed, pause and step of the simulator apply and a
program gives the same result on every computer (as `robot_world.ts` does for the riding robot). The model is
apart from its picture and runs without a browser.

**A gripper is data** (`gripper_kit.ts`): the fingers, each with a mechanism, a place on the plate and a
fingertip. A mechanism is a formula from the servo's angle to the pose of its parts, taken from the CAD and
tested against it. An own finger or fingertip later is one more entry with its own shape.

**A servo has a speed and a largest torque.** A finger stops on an object instead of going through it; how
hard it presses follows from the servo, the mechanism and the flexible parts (the flexible arm, the TPU cap).
Without this nothing can be squeezed too hard.

**The physics** stands behind one small interface (`PhysicsWorld`: add a body, step, read poses, contact
forces and damage), so that the engine can be changed without touching the scene, the task or the view.
- *Tried first:* an own solver of the position-based kind (XPBD). The scene is small (one gripper, one object,
  a table). A constraint that is stretched too far keeps its new length (permanent deformation) or is removed
  (breaking), which no ready engine for the browser is known to offer. No dependency and no WebAssembly.
- *The other options:* Rapier and Jolt as WebAssembly, compared in A17.1 (below). Rapier has soft bodies
  with permanent deformation since 0.21; Jolt has soft bodies without it.
- *Units:* the physics computes in metres, kilograms, seconds and newtons; the scene converts.
- *Contact with a finger* uses a simplified shape of each part (made when the models are converted), not the
  printed mesh.

**The arm** follows the fixed motion with the FR3's speeds; the pupil's three numbers are settings of the
scenario, saved with the project. The arm sends "close" and "open" at the moments of the task.

**The program** runs on a simulated Halberd, as every scenario's does:
- servo blocks for the fingers (they exist);
- the pressure and the distance of the sensor module, read from the physics: the force on the cap, and the
  distance to the nearest surface in front of the sensor;
- "when the arm says close" and "when the arm says open" (the Bluetooth commands), and a button the user can
  also press during a run;
- generated C++ that uses `HalberdGripper` and `HalberdGripperSensor`, so the same blocks run on the kit.

**The result** of a run is a fact, not a mark: placed on the target, dropped, missed, never released; and for
a soft object how much it was deformed for good or whether it broke. It is shown after the run, can be a check
(A15.16) and can stand in the teacher's overview (A15.11).

**The rule of A15 holds:** the scenario opens with a kit gripper, a cube and a working example program. The
choice of gripper, object and numbers is in the scenario's pane, closed by default.

### Limits that decide "bloated" and "another engine"

Measured in A17.1 and again at the end of each step.

| What | Limit |
|------|-------|
| Speed | The task with a soft object runs at real time or faster on a school laptop (the slowest device Dwengo names; until then a Chromebook of about 2020), with the view at 30 frames per second or more. |
| Size | The scenario's own code under 150 KB compressed (three.js not counted, it is fetched only here); all models together under 2 MB; nothing of it in the IDE's first load. |
| The solver | Under about 3,000 lines with its tests apart; a rigid 300 g cube is held for 10 s of simulated time without creeping or shaking. |
| Same result | Twice the same run gives the same numbers, in Chrome and in Firefox. |

A limit that cannot be kept is told to you with the options (a simpler object, an existing engine, a smaller
view), not worked around.

### Steps

| Step | What | Done when | Size |
|------|------|-----------|------|
| A17.1 | ✅ **Physics trial.** The own solver behind `PhysicsWorld`, without a gripper: a cube, a sponge and a paper cup squeezed and lifted by two flat plates with a force limit, compared with Rapier and Jolt. Done, see below. | You have the numbers and a go or no-go per kind of object, and the engine is chosen. | M |
| A17.2 | ✅ **The kit's grippers.** The parts of the building instructions as one compressed model with named parts and a contact box per part; `gripper_kit.ts` with both mechanisms as formulas; 2 to 4 fingers, fingertip plain or with the sensor module. The prototype's STL, solver, descriptors and panel are removed. Done, see below. | Each mechanism's formulas give the pose of the building instructions exactly, and what must hold at every angle is tested; the 3D view shows every configuration move, loaded once. | M |
| A17.3 | ✅ **Grasping a rigid cube.** The flexible rotating arm. The fingers as bodies in the physics, the servo's speed and torque, friction, the table. On every board with servos, with the servo blocks. Done, see below. | A program closes the gripper on a cube and holds it; with too little force or a bad position it slips; tested without a browser. | L |
| A17.4 | ✅ **The arm and the task.** The fixed motion, the three numbers, the target, the result. The arm waits for the gripper's button, which the program reads on a pin. Done, see below. | The whole pick and place runs with an example program; the result is right for a good run, a miss and a drop (tested). | M |
| A17.5 | ✅ **The sensors and the blocks.** Pressure and distance from the physics; the gripper blocks with C++ and simulator generators; the catalog of the code view. Done, see below; the check on a real kit is yours. | One block program picks and places in the simulation and compiles for the Halberd; on the real kit it closes on the arm's command (checked by you). | M |
| A17.6 | ✅ **Soft objects:** sponge, strawberry, paper cup, each with its damage; the sheet of paper is left out. Done, see below; the comparison with filmed grasps waits for the films. | Per object: it deforms and recovers or stays deformed as the film shows, within the limits; or it is left out with the reason. | L |
| A17.7 | ✅ **The pane for pupils.** Done, see below; the smoke test opens the scenario in A17.8, when it is offered. Choosing gripper, object and numbers; the run, replay and result; camera; translated, by keyboard, a text for screen readers of what happens, a message without WebGL; saved with the project; a picture for the project sheet (A15.2). | Scanned with axe; usable on a phone; the smoke test opens the scenario. | M |
| A17.8 | ✅ **Offered.** Done, see below. `hidden` goes; the result as a kind of check (A15.16), which the overview's Checks column shows (A15.11); `documentation/gripper/` goes; AGENTS.md. | The scenario is in the list on every site. The root type check does not pass: see the open points. | S |
| Later | **Own designs.** First an own fingertip or finger as an STL on the dovetail connection (a contact shape is made from it in the browser); a gripper from nothing after that. Not sized. | | |

After A17.4 there is something to use: the kit's grippers pick and place a cube. The soft objects then come
one at a time, and each can be left out without holding up the rest.

**Asked at the start of a step.**
- *A17.1:* which laptop counts as the slowest. **Still open:** the trial counted with a processor 6 times
  slower than a 2022 laptop.
- *A17.3:* answered, see below. **Still open:** the rotating arm's servo angles when open and closed and the
  flexible arm's stiffness, measured on a real kit.
- *A17.4:* answered, see below. **Still open:** the FR3's heights, speeds and waiting times, where the target
  is, and the pin and wiring of the gripper's button in the competition.
- *A17.5:* answered, see below. **Still open:** a run on a real kit with the arm's software; the pressure
  sensor's curve and where the distance sensor looks, measured on a real module.
- *A17.6:* answered, see below. **Still open:** the objects of the competition, each with its mass, size and a
  filmed grasp with a kit gripper.

### Done: A17.1, the physics trial (19 December)

**The engine: the own solver stays.** Go for all three kinds of object. Code in
`scenario/gripper/physics/`: `physics_world.ts` (the interface), `xpbd/` (the solver, about 1,100 lines,
6.5 KB compressed), `squeeze_trial.ts` (the trial, which runs on any engine behind the interface).

**What the model became.** Springs between points were tried first and failed for a light thin object: a
spring is at most as stiff as a point's mass over the square of the substep, and a cup of 8 g went oval by
2 cm under 0.3 N. A soft object is now points in **groups** that are pulled back to their own shape (shape
matching): a group pushed past its yield keeps a dent, and past its tearing point falls apart. A plate (later
a fingertip) has a soft face and a motor with a largest force, and gives way to a clearly larger force.

**Measured** (20 substeps per step of 1/60 s; two plates; a 2022 laptop):

| | Cube, 300 g | Sponge, 10 g, 10 kPa | Paper cup, 8 g |
|---|---|---|---|
| Force on a plate against its limit | within 2 % from 3.2 N | exact | exact |
| Lifted from | 2.9 N (theory 2.9 to 3.1 N) | 0.09 N (theory 0.06 to 0.08 N) | any force: with little it hangs by its rim |
| Slip in 10 s held | 0.1 mm at 4 N | 0 | 0 |
| Squeeze | none | 13 % at 3 N (theory 11 %), the same at 40 substeps | 0.3 N: keeps its shape; 6 N: dented for good |
| Computing per simulated second | 50 ms | 18 ms | 22 ms |
| With a processor 6 times slower | 300 ms | 110 ms | 140 ms |

- *Same result:* Chrome 158, Firefox 159 and Node give the same numbers, point for point.
- *Off centre:* an object that starts 8 mm off is pushed to the middle and lifted.
- *Tearing:* a soft block with a tearing point is whole at 1 N, dented at 4 N and torn at 10 N.
- *Tests:* 18, without a browser (`tests/unit/.../scenario/gripper/physics.test.js`).

**Against the limits:** speed, size, solver size, the 10 s hold and the same result are all kept, for a scene
of two plates. The view and real fingers are not in these numbers.

**Rapier 0.21 and Jolt 1.1.2 for the same trial** (Rapier run behind the same interface, Jolt read only):

| | Own solver | Rapier | Jolt |
|---|---|---|---|
| Download | 6.5 KB | 1.2 MB, loaded asynchronously | 0.9 MB |
| Cube | 50 ms | 3 ms, threshold exact | not run |
| Sponge | 18 ms | 540 ms (77 ms on a coarser grid); creeps while held; shoots out at the default settings | not run |
| Cup | 22 ms | 140 to 200 ms; stiffness is a frequency, and changes with the iteration count | no permanent deformation |
| Same result everywhere | yes | this build: only on one machine (its README); a separate deterministic build exists, not checked for soft bodies | not checked |

Rapier is better for rigid bodies and worse for the soft ones, at 180 times the download. It stays the option
if rigid contact with many finger parts becomes too slow in A17.3.

**Known weak spots, for A17.3 and A17.6.**
- The cup's stiffness is capped by the substep: about 7 mm per newton at 20 substeps, 3.4 mm at 30. A real
  cup must be measured before choosing.
- A squeezed cup keeps a round rim where a real one goes oval; the dent is local.
- The rigid body is the dearest part (every surface point against every plate); it can skip what is far.
- A plate holds up to 1.15 times its largest force before it gives way (a guess for the servo's gears).
- The materials are guesses until there are filmed grasps (see A17.6).

### Done: A17.2, the kit's grippers (19 December)

**Decided (your answers).** Servo 0° is fully open for both mechanisms and a larger angle closes, as the kit's
example sketch, with the printed gears' ratios. The check against the CAD is one pose plus
geometry: the building instructions hold each gripper in one pose only. Now both mechanisms, 2 to 4 fingers
and the fingertip; the flexible arm goes to A17.3 and the short arms for own designs to "own designs".

**What there is.** In `scenario/gripper/`:
- `tools/gripper_kit/convert.mjs` makes, from the downloaded building instructions, `DwenguinoIDE/models/gripper_kit.glb`
  (20 meshes grouped by what moves together and by colour, 75,000 triangles, 760 KB, about 490 KB as sent) and
  `kit_geometry.ts` (the axes, the tip's place, a box per part that can touch). Both are generated: run the
  tool again, do not edit them.
- `gripper_kit.ts`: one finger as formulas in metres, a gripper as that finger turned about the wrist's axis,
  the servo's speed, the contact boxes. The numbers that may need correcting after a test on a real kit are
  together in `KIT`.
- `gripper_view.ts` (three.js, in a part of the bundle of its own, loaded when the scenario is first shown)
  and `gripper_scenario.ts`: finger k follows servo k; the choice of gripper is a closed "Gripper" list in the
  pane and is saved with the project. The scenario stays hidden until A17.8.

**Measured.** The parallelogram opens to 79.6 mm between two pads at servo 0° (the sketch: 79 mm), the pads
meet on the axis at 142°, and the finger stays parallel at every angle. In the browser: the model is fetched
once (also after leaving the scenario and coming back), every configuration shows and moves with a servo
program, in Dutch too, and axe finds nothing in the pane. The 11.5 MB STL and the other 45 files of the prototype are gone.

**Guesses, to correct in `KIT`.**
- The rotating arm is open as the building instructions show it and closed where its pads meet. The sketch
  gives no numbers for it.
- The servo turns at 600° per second.

**Corrected in A17.3.** The rotating arm's large gear only passes the turning on: the arm has its own gear
and turns about its own bolt, as far as the servo (1:1), not 14:25 about the large gear's axis. It closes in
42° of servo and opens 144 mm wide.

The picture of the 3D pane for the project sheet came in A17.7.

### Done: A17.3, grasping a rigid cube (19 December)

**Decided (your answers).** The scenario works on every board with servos; finger k is on the board's k-th
servo connector, as the kit's sketch, and on a board with fewer connectors than fingers some fingers share
(the choice of gripper says so). The flexible arm is stiff pieces with spring hinges. Until the arm is there
(A17.4) a small lift shows the grip: a second after the closed fingers have stopped, the gripper rises 5 cm,
and it comes down when they open.

**What there is.**
- The solver has *linkages* (`addLinkage` of `PhysicsWorld`): blocks whose places follow from a few
  coordinates, the first turned by a motor with a speed and a largest torque, the others giving like springs.
  A rigid object and a block touch both ways (the object's points in the block, the block's corners in the
  object). The pusher of A17.1 is a linkage of one block.
- `gripper_body.ts`: a finger is a linkage with the blocks of its parts, an MG90s as motor (600°/s, 0.18 N m).
  `gripper_scene.ts`: table, cube, gripper and the lift, in steps of 1/60 s; the scenario and the tests run the
  same scene. The cube is wood, 4 cm, 40 g.
- The flexible arm is a finger of its own (two walls with ribs, 9 cm, no tip): its print file from the kit's
  sheets is in the model. It bends at two places; its top turns back in as the rest is pushed out, as its ribs
  make it do. In the picture it bends smoothly.

**Measured** (the tests hold these).
- The parallelogram stops against the cube at the servo's torque, lifts it without slipping and holds a 300 g
  cube 10 s within 0.3 mm. With a servo of a sixth of the torque the 300 g cube slips out. A cube beside the
  fingers is missed; one 12 mm off the middle is pushed there and held. 3 and 4 fingers hold it too.
- The rotating arm presses with under 2 N (its arm is 10 cm and its gears are 1:1) and its pads lean 13° on
  a 4 cm cube: it holds the 40 g cube, a 100 g cube slips, and with more friction (0.9) it is held.
- The flexible arm bends 3° and 1.5° on the cube and is straight again when it opens.
- Speed, in Node on a 2022 laptop: 40 to 115 ms per simulated second (two parallel fingers 60, four 115).
  Size: the scenario's code 17 KB compressed, the model 950 KB (570 KB as sent); the solver 1,470 lines.
  Twice the same run gives the same numbers.

**Changed in the solver, with A17.1's tests still passing.** Friction on a block now counts for its motor (a
sponge is squeezed 12 % at 3 N, theory 11 %; it was 13 %). A motor stops at once for a rising force and goes
on only when the force has been lower for some time, and its gears are judged on the force over some time:
without that a light cube rattled between the fingers and one finger slowly pushed the other back.

**Guesses** (in `KIT` of `gripper_kit.ts` and `FINGER_SURFACE` of `gripper_body.ts`): the flexible arm's
stiffness (2.5 N m per radian at each place), how far it leans out when open (30°) and how much its top turns
back; the friction and the give of the cap, the bare tip and the flexible arm; the lift's speed.

**Known limits.**
- The fingers do not touch the table or each other. (Since A17.4 the arm stops when they would reach the table.)
- A block must be clearly thicker than its face gives, or what is pressed in comes out at its back (the cap is
  3.8 mm, it gives 0.5 mm).
- In a headless browser without a graphics card the pane drew 21 frames per second with two fingers and 15
  with four. That is software drawing; on a school laptop it is still to be looked at (the limit is 30).
- At a high speed of the simulator the scene follows at most 0.1 s per frame and falls behind the program.

### Done: A17.4, the arm and the task (19 December)

**Decided (your answers).** The arm waits at the bottom of its way down until the user presses a button of the
gripper in the simulator; the button puts a signal on a digital input of the board, and the program acts on
it. The same at the target. The target is one fixed point, 15 cm to the side of the object.

**What there is.**
- `pick_place.ts`: the arm's motion as a list of phases in simulated time (start, down, wait for the button,
  time to grasp, up, across, down, wait for the button, time to let go, up), the three numbers with their
  limits, and the result of a run. `ARM` holds every number of the arm and the table.
- `gripper_scene.ts` carries the gripper along that motion in the physics; the lift of A17.3 is gone.
- The three numbers (start to the side, start forwards, distance down; whole millimetres) are in the closed
  "Gripper" choice and are settings of the project. Without a distance down it is the usual one for the
  gripper that is built: its fingers end 4 mm above the table (93 mm for the parallelogram).
- Below the picture: a line that says what the arm does or what the run came to (read out by a screen
  reader), and the gripper's button, which works only while the arm waits. The target is a ring on the table.
- **The button** is on pin D4 (`BUTTON` in `gripper_scenario.ts`) and reads 0 while pressed, as the board's
  own buttons and the "read pin" blocks (pull-up). A press lasts 0.3 s for the program.
- **The result** is one of: placed (within 2 cm of the target's middle), beside the target, dropped on the
  way, missed, not released, the gripper hit the table, the gripper came down on the object. It is also on
  the pane as `data-result`, with the phase and the places, for A17.8's check.
- **The arm stops when it hits something**, as an arm that works among people: when the fingers reach the
  table, or when something pushes the gripper up with more than 30 N. Before that an open finger that came
  down on the cube shot it off the table. For this a linkage reports the force on it as a whole (`load`).

**The example program** (blocks of the scenario's toolbox; the browser check runs it): in the loop, "repeat
until [read pin D4] = PRESSED", servo 1 and servo 2 to 180, wait 1 s, "repeat until" again, both servos to 0,
wait 1 s. Since A17.7 the "Gripper" choice loads it.

**Measured** (the tests hold these).
- A good run takes 10 s of simulated time and puts the cube within 2 mm of where the arm aimed (0.1 mm in the run); with 3 and
  4 fingers within 5 mm. A start 10 mm to the side ends 10 mm from the target's middle.
- A miss: a start 40 mm forwards, 5 cm down instead of 9.3, or a program that does not close. A drop: a
  program that opens on the way. Not released: a program that stays closed. 2 cm too far down: the arm stops
  on the table. A start 35 mm to the side: the open finger lands on the cube and the arm stops.
- In a browser: the whole run with the block program, the button by keyboard, a miss and a table hit through
  the number fields, axe without findings, Dutch.

**Placeholders in `ARM`,** until the FR3 is tried: start height 25 cm, 8 cm/s down and up, 12 cm/s across,
1.5 s to grasp and 1 s to let go, the target's place and its 2 cm, the 30 N.

**Seen, not solved.**
- The rotating arm and the flexible arm carry the 40 g cube to the target but put it down 2 to 2.5 cm off:
  the cube turns in their grip (they hold it low, on a line) and tips over when it is put down. Whether a real
  kit does this is for the filmed grasps of A17.6.
- A program that does not look at the pin for longer than 0.3 s misses the press. The arm then goes on
  without it, and the result says missed or not released.
- At a high speed of the simulator the scene still falls behind the program (A17.3): the arm's 10 s take
  longer than the program's.

### Done: A17.5, the sensors and the blocks (19 December)

**Decided (your answers).** A program learns what the arm asks from a value block, not from event blocks. In
the simulator the arm waits for the button (the default) or sends "close" and "open" itself: a choice in the
closed "Gripper" choice, saved with the project. The pressure block gives the sensor's raw number, 0 to 4095.
The arm sends only open and close for now.

**The blocks** (category "Gripper" of the scenario's toolbox; `blockly/blocks/gripper.js` and a `gripper.js`
per generator):

| Block | In the simulator | On the Halberd |
|-------|------------------|----------------|
| the arm asks to close (true or false) | true from the arm's "close" until its "open" | `HalberdGripper`: one axis, the poses "open" and "closed", and a function that calls `update()` and gives the last command. It reports the asked opening at once, so the arm gets its "done" and waits as long as it is set to |
| pressure on the fingertip | the force that pushes the first finger's cap outwards, 20 N = 4095 | `readPressureRaw()` of `HalberdGripperSensor` |
| distance at the fingertip (mm) | from the middle of the first finger's cap to the gripper's axis: the object or another finger, at most 1300 | the last valid `readDistance` |
| connect the gripper to the arm as [name] | nothing | `begin(name)`; without the block the name is "gripper". Only letters, digits, - and _, at most 20 |

The fingers still move with the servo blocks. Outside the gripper scenario the blocks do nothing and the
simulator says so, as for every scenario's blocks.

**What there is besides.** `sensors.ts` (the two sensors, with their numbers in `SENSOR`); the scenario gives
the program `gripperCloseAsked`, `gripperPressure` and `gripperDistance`; an arm that sends its commands does
not wait and the button is not shown; `HalberdGripperSensor` and `definePose` in the code view's catalog; two
example programs in `tests/fixtures/block_programs/` (`gripper_arm_commands.xml`: closed while the arm asks;
`gripper_sensors.xml`), whose C++ is in the generator snapshots.

**Measured.** Both example programs compile for the Halberd with the repository's toolchain (131 KB and 64 KB).
With the first one the whole pick and place runs in the simulator without a button, in the tests and in a
browser. Holding the cube the parallelogram reads about 2150, the rotating arm 400; open fingers read 78 mm
(the opposite cap), on the cube 1 mm. Without the sensor module and on the flexible arm both sensors give
nothing (0 and 1300).

**Guesses** (in `SENSOR`): 20 N for the full range and a straight line; that the distance sensor looks from
the cap towards the gripper's axis; that only the first finger has a module that is read (the library reads
one, on A0).

**Not done, on purpose.**
- A program with these blocks does not compile for a Dwenguino: the libraries exist for the Halberd only, and
  the compiler's message said that a header is missing. Since A17.7 the editor explains it.
- No width from the arm, no "grasped" report to the arm, no event blocks.
- The check "on the real kit it closes on the arm's command" is still to be done by you.

### Done: A17.6, the soft objects (19 December)

**Decided (your answers).** The materials are guessed now and corrected when the objects are measured and
filmed. Damage is a word and a number (whole, dented or broken, with how far the shape stays off in
millimetres): a fact, not a mark. The sheet of paper is left out for now: a thin sheet that lies flat on the
table is the solver's hardest case and no kit gripper picks one up from above.

**What there is.**
- `objects.ts`: the four objects (`OBJECTS`: cube, sponge 5 x 6 x 8 cm of 10 g, strawberry of 20 g, paper cup
  of 8 g) with their material and the two limits of their damage, and `damageOf`. The sponge and the cube are
  never damaged; the strawberry dents and breaks; the cup dents.
- The object is a setting of the project (`object`), chosen in the closed "Gripper" choice. The result line
  says what became of a soft object, and the pane has `data-damage` for A17.8's check.
- The solver has an egg shape (`ellipsoid`) and gives the outside of a soft object as triangles (`skin`),
  which the view draws as it deforms; what is torn loose is not drawn.

**Changed in the solver.** A point of a soft object that is inside a finger's block now leaves on the side it
came in from, and that side is kept while it is inside. Before, it left through the nearest face, so a thin
fingertip that closed fast pushed the sponge out at its back and shot it 30 cm away. The earlier tests pass
unchanged.

**Measured** (parallelogram, 2 fingers, the gripper closed to one servo angle; most of these runs are tests):

| Object | Too loose | Whole | Dented | At the servo's full force |
|--------|-----------|-------|--------|---------------------------|
| Sponge | 45°: left behind | 60° to 180°: placed | never | placed, squeezed 4 mm and back |
| Strawberry | 80°: left behind | 88°: placed | 100°: placed, 0.6 mm | broken |
| Paper cup | 15°: left behind | 30°: placed | 70°: placed, 1.7 mm | dented 7 mm, put down 4.5 cm beside the target |

At full force the rotating arm and the flexible arm place the strawberry whole, and dent the cup less (1 and
2.7 mm): the difference between the mechanisms that the competition is about shows. A run costs 95 to 140 ms
of computing per simulated second (220 ms with four fingers on the cup) on this machine.

**Guesses:** every material and both damage limits (`OBJECTS`), until the films.

**Rough, on purpose or for now.**
- Of a broken object the result goes by its lowest piece and its middle: a crushed strawberry counts as left
  behind even when most of it was carried. Its pieces can fly off faster than real ones would.
- The dented cup sometimes stays hanging on a finger after the gripper opens (flexible arm, four fingers):
  the result is then "did not let go".
- The cup's weak spots of A17.1 still hold (stiffness capped by the substep, a round rim).
- Not yet compared with a filmed grasp: there are none.

### Done: A17.7, the pane for pupils (19 December)

**Decided (your answers).** The last run is recorded and a slider looks back at it. The picture gets three
fixed views and a way back to the first one. A button in the closed "Gripper" choice loads the example
program.

**What there is,** all inside the scenario's pane (nothing new in the simulator's bar):
- *What happens, in words.* The line under the picture names each part of the run ("The arm goes down to the
  object", "The arm moves to the target. The gripper holds the object", ...). It is a status region, so a
  screen reader says each change once.
- *Looking back.* `replay.ts` keeps the scene every thirtieth of a simulated second up to the result (at most
  40 s). Once the run has its result, or while the simulator stands still, a slider under the picture shows
  any moment again, with its time and what the arm was doing. It works with the arrow keys. The run is kept
  through Stop and forgotten at the next Start or when the gripper, object or numbers change.
- *The camera.* Buttons Front, Side, Top and Reset view in the picture's corner. The picture takes the focus:
  the arrow keys turn it, + and - bring it nearer or farther.
- *The example program.* "Load the example program" loads the one for the chosen signal
  (`examples.ts`: the button, or the arm's commands). The editor (`loadScenarioExample` in
  `dwenguino_blockly.js`, on the event `scenario-example`) asks first when there are blocks, and does nothing
  in the code view, in a project that is read-only or whose blocks are fixed. Another scenario can offer an
  example the same way.
- *The project's sheet.* `getPicture()` gives the 3D picture as it is shown, also a moment looked back at,
  with a line that names the gripper, the object and what the run came to.
- *A clearer compile message.* The gripper blocks compiled for a Dwenguino now say that the library only
  exists for the Halberd (`halberdLibrary` in `explain_compile_errors.ts`).

Already there and checked again: the choices are saved with the project, the message when the browser has
no WebGL, Dutch, axe clean with the choice open and the slider shown.

**Measured in a browser.** A run looked back at holds about 215 moments. At 390 px wide the views, the choice
and the task's line stay inside the pane.

**Not done.**
- The smoke test does not open the scenario: its server does not offer hidden scenarios. It belongs to A17.8.
- Looking back shows the picture and the line, not the board (its LEDs and servo values of that moment).
- No slow motion and no camera that follows the gripper (not chosen).
- In headless Chrome with software 3D the simulator says it cannot keep up (a run of 10 s takes 16 to 19 s).
  The frame rate on a real school laptop is still to be seen.

### Done: A17.8, offered (19 December)

**Asked first.** A check names its object (one check per object, as the competition tests several). In the
button mode the check presses the button itself. No column of its own in the overview: the Checks column.

- *Offered.* `hidden` is gone from the gripper's manifest: it is the seventh scenario in the list on every
  site. The conveyor and the plotter stay hidden.
- *The check.* A kind `gripper` in `shared/types/project_checks.ts`: "The gripper puts the strawberry on the
  target", with a tick box "It has to stay whole". It is offered in the checks dialog of a project that is at
  the gripper. `scenario/gripper/gripper_check.ts` runs the program on a board of its own with the project's
  gripper and three numbers on the object of the check, without the picture; one run per object. Where the
  check does not hold it says what the task came to, in the words of the pane's result line ("The gripper did
  not take the object along. The object is broken (38 mm)."). The physics is fetched only for a project with
  such a check. `task_settings.ts` reads the task from a project's settings, for the scenario and the check.
- *The overview.* The teacher's Checks column and the class list as CSV show these checks as the others.
- *The smoke test* opens the scenario: its task stands ready, the picture or the note without 3D, axe clean.
- *Removed:* `documentation/gripper/` (five design notes of the prototype). The doubled documents of the
  audit went with the prototype in A17.2.

**Measured in a browser.** Three objects checked in 5 s (cube, sponge, strawberry; a run of about 10
simulated seconds each).

**Not done, and what stays rough.**
- The root type check does not pass: the removed notes hid about 770 other errors (see the open points).
- A check takes the project's signal. A program written for the other signal misses.
- A program that reads the button outside the arm's two waits is not pressed for: the check only presses
  while the arm waits, as the pane's button.
- What is still yours: a run on a real kit, the filmed objects, the frame rate on a real school laptop
  (A17.7), and with them the numbers in `KIT`, `ARM`, `OBJECTS`, `SENSOR` and `BUTTON`.

### What it will and will not be

- **Plausible, not predictive.** It can show that a flexible finger spares a strawberry and that too much
  force crushes a cup. It does not say whether a gripper wins. Thin objects that buckle (the cup, the paper)
  are the hardest and may stay rough.
- **As good as its measurements.** Without masses, friction and filmed grasps the objects are guesses.
- **The arm is a motion, not a robot:** no joints, no reach, no collisions of the arm itself.
- **It is the largest single part of this plan,** larger than the breadboard (A12.7 to A12.9c).

## A18. MicroPython on the Dwenguino V3 *(XL in all; A18.1 to A18.7 done, checks with a board open; asked for on 20 December)*

**Why.** Pupils program the V3 in Python as well as in C++, with blocks and with text, from the same editor.

**What is different from C++.** The server compiles nothing. The board gets a fixed MicroPython firmware
once, as a `.uf2` through the TinyUF2 bootloader it already has. A program is a `main.py` that the editor
sends to the board over USB with Web Serial.

### Decided (20 December)

- **MicroPython, not CircuitPython.**
- **Web Serial carries the program.** Uploading works in Chromium browsers only (Chrome, Edge); the rest of
  the editor works everywhere.
- **A board of its own in the board list: "Dwenguino V3 (Python)".** No separate choice of language.
- **Blocks and text both work.**
- **The firmware is in a new repository.**
- **The editor makes flashing the firmware easy**, as a `.uf2`.
- **Choosing the board shows instructions** in the editor.

### The design

- **The board entry.** `dwenguino_v3_python` in `shared/types/boards.ts` (and its `.js` copy), with two new
  fields on every board: `language` (`cpp` or `micropython`) and `hardware` (the board whose pins, picture and
  simulation it has: `dwenguino_v3`). It has no `compilationRoute`. Everything that asks about the hardware
  (`board_pins.ts`, `board_state.ts`, the pin block, the scenarios, the breadboard) asks for `hardware`;
  everything that asks about code (generator, code view, catalog, upload) asks for `language`. The saved
  state needs no new field: `board` says it. The text of a Python project is kept in the existing `cppCode`
  field (a rename would touch 14 files and the database for a name).
- **The firmware repository** holds the MicroPython board definition (ESP32-S3, 8 MB flash, PSRAM, the
  partition table of TinyUF2), the frozen module `dwenguino` (LCD, LEDs, buttons, buzzer, motors, servos,
  sonar, the pin names) and the drivers the blocks need. A release is one `.uf2`, a version number and a
  description of the module's API. A script in this repo copies a release in, as
  `vendor_esp32_core.sh` does for the C++ core; the server serves the `.uf2` itself (no download from another
  site in a classroom). The pin names come from `board_pins.ts`, so there stays one pin table.
- **Installing the firmware.** A dialog with the steps (cable, RESET then S, the drive `DWENGUINO3`), and a
  button that writes the `.uf2` onto the drive the pupil points at; where the browser cannot, a plain
  download with the copy step. On connecting, the editor asks the board for its firmware version: no answer
  means "this board has no MicroPython yet" and opens the dialog; an older version offers the update.
- **The instructions on choosing the board** say: Python runs from a firmware that is installed once; a C++
  program replaces it, and it is then installed again; uploading needs Chrome or Edge. With "don't show
  again", as the UF2 help.
- **Upload and console.** Connect, upload (writes `main.py`, restarts the program), stop, and a console with
  what the program prints and its errors. The talking to the board (MicroPython's raw REPL) is a module
  without the DOM, tested against a recorded board; the bar and console are Lit components. An error's line
  number marks the line in the code view, or the block it came from.
- **Blocks.** The present `generators/python/` is not usable: it prints pseudo-code for the activity logs
  (`DwenguinoSimulation.setLeds(...)`) and has known faults. It is rewritten as real MicroPython against the
  `dwenguino` module, with snapshots as the C++ generators have, and each snapshot is compiled by MicroPython
  in the tests. A block without a Python form is not in this board's toolbox. The simulator, the checks and
  the hand-ins run the blocks as before, through the JavaScript generator.
- **Text.** Monaco in Python mode, `.py` files, the catalog (completion, help) generated from the firmware's
  API description, Python code samples, tracebacks as markers. Text is not simulated, as C++ text is not.
- **Hidden until it is whole.** The board is offered with a server setting (as `EXTRA_SCENARIOS` does for
  scenarios) until A18.7.

### Steps

| Step | What | Done when | Size |
|------|------|-----------|------|
| A18.1 | ✅ **Firmware trial** (new repo). Done, see below. MicroPython for the V3 as a `.uf2`: boots from TinyUF2, a prompt over USB, files on the board's FAT partition, and a C++ `.uf2` after it still works. | A program sent by hand runs after a reset, on a real board. This decides whether the rest goes on as planned. | M |
| A18.2 | **The `dwenguino` module** and the drivers, with its API description, tests that run without a board, and a checklist for a real one. | Every block of the V3 toolbox has a call; the checklist passes on a board (yours). | L |
| A18.3 | ✅ **The board in the editor.** Done, see below. Was: the entry, `hardware` and `language` everywhere a board key is read, the instructions, the firmware dialog, the vendored release. | The board can be chosen (with the setting), simulates as the V3, and a board gets its firmware from the editor. | M |
| A18.4 | ✅ **Upload and console** over Web Serial. Done, see below. | A text typed by hand as `main.py` runs on the board from the editor; stop and errors work; a browser without Web Serial says so. | M |
| A18.5 | ✅ **Blocks to MicroPython.** Done, see below. | Every block of the toolbox has a snapshot that MicroPython compiles; a block program runs on the board. | L |
| A18.6 | ✅ **Text Python** in the code view. Done, see below. | A text project is written, saved, opened and uploaded; completion knows the module. | M |
| A18.7 | ✅ **Offered.** Done, see below. The setting goes, texts in 7 languages, smoke test, AGENTS.md. | The board is in the list on every site. | S |

A18.1 comes first. A18.3 and A18.5 need only the API of A18.2, not a finished firmware, so they can run
beside it.

**Asked at the start of a step.**
- *A18.1:* the repository's name and where it is hosted; which board revision it is for (the buttons move in
  the next one, as in the C++ core's TODO).
- *A18.2:* the names in the `dwenguino` module (pupils read and type them); which sensors and actuators the
  first version has.

### Done: A18.1, the firmware trial (21 December)

The repository is `dwengo_esp32_micropython`, next to `dwengo_esp32_core`: local, not committed, no remote.
`scripts/build.sh` builds MicroPython 1.29.0 in Docker (ESP-IDF 5.5.2; this machine's 6.1 is not supported)
into a `.uf2`; `scripts/trial_check.py` checks a board. On a real V3:

- The `.uf2` installs through the `DWENGUINO3` drive, MicroPython's prompt comes over USB, a `main.py` runs
  after a restart, and the files are in TinyUF2's `ffat` partition (3.7 MB). A C++ `.uf2` after it runs, and
  the Python files are still there when MicroPython comes back.
- **The image is 1.71 MB, 81% of the 2 MB slot:** what A18.2 adds must fit in the remaining 390 KB.
- **The board has no PSRAM** (ESP32-S3-MINI-1-N8): a Python program has about 220 KB of memory. Enough for
  school programs; A18.2 builds its modules into the firmware, where they take no memory.
- The board's own parts (I/O expander 0x20, LCD 0x3E) answer on `I2C(1)`; `I2C(0)` is the expansion connector.
- **Added beyond the plan:** `machine.bootloader()` and opening the serial port at 1200 baud restart the
  board in UF2 mode (the drive is there after 4 s). So the editor can update the firmware without the buttons.
- **Found:** a board with a C++ program answers 1200 baud by going to the chip's download mode, not to the
  UF2 drive, and stays there until RESET. The editor must not do that to a C++ board (A18.3); from C++ to
  Python stays "RESET, then S", unless the C++ core changes.
- The USB IDs are placeholders: MicroPython shows as `303a:844a`, the C++ program and TinyUF2 as `303a:7002`.

**Still unknown:** that the DC motors work (they did not in C++ on 10 December).

### A18.2, the `dwenguino` package: built, your checks are open (21 December)

**Decided (21 December).** The repository is `dwengo_esp32_micropython`. The first version has the parts on the
board and the sensors and actuators of the social robot kit. A program names **an object per part**
(`lcd.print("Hello")`, `leds[0].on()`, `button.north.is_pressed()`, `motor1.speed(100)`,
`Sonar(trigger, echo).distance()`), in **English**.

- The package is built into the firmware (version 0.2.0, 11 KB of the slot, 11 KB of memory, imported in
  76 ms). The README of the repository lists the API; `api/dwenguino_api.json` describes it for the editor
  (A18.3, A18.6) and is written from the source.
- **Beside the objects, six functions for a pin by its name** (`digital_write`, `digital_read`,
  `analog_read`, `analog_write`, `tone`, `no_tone`): the pin blocks take any pin, also from a variable.
- It does what the C++ core does: the same pin names (a test compares them with `pins_arduino.h`), the same
  start state, motor drive, servo pulses and sonar limit (200 cm). `analog_read` gives 0 to 4095.
- **Limits a program can meet:** 8 PWM signals in all and 4 different frequencies; the message says so.
- **For A18.4:** what a program switched on stays on when it is stopped, until the next program starts or
  the board is reset. "Stop" in the editor should restart MicroPython, not only interrupt.
- Tested without a board (40 tests), and on the board for what can be read back (the expander, pins, PWM).
  `tests/on_board/check_parts.py` ran without an error; what it shows and sounds is for you to look at.

### Done: A18.3, the board in the editor (21 December)

- **A board entry has a `language` and a `hardware`** (`shared/types/boards.ts` and its `.js`). The Python
  board is `dwenguino_v3_python`, with the hardware of `dwenguino_v3`: pins, simulator and scenarios read
  `hardwareOf(key)` / `pinsOf(key)`, so nothing is copied. A saved project keeps the key of the Python board.
- **Hidden until A18.7** (`hidden: true` on the entry, `EXTRA_BOARDS` on a site that wanted it).
- **Choosing the board opens the instructions** (`python_board_dialog.ts`): download the firmware, press RESET
  twice, copy the file to the drive `DWENGUINO3`; what changes on the board (the C++ program goes, files stay);
  a warning in a browser without Web Serial; "don't show again", and a button beside the board list that
  opens it again.
- **The firmware is in the editor's own files** (`DwenguinoIDE/firmware/dwenguino_v3_micropython/`: the `.uf2`,
  `firmware.json` with its version, the API description), put there by `tools/micropython_firmware/vendor.sh`
  from the firmware repository, which refuses when that repository's tests fail. 3.4 MB in the repository per
  release: when a host for the firmware repository exists, a release download can replace it.
- **Left for later steps:** the run button on this board says "not in this version yet" (A18.4); the code
  view and text mode still show C++ (A18.5, A18.6). Saving the
  file onto the drive from the browser is not built: it cannot be tested without a person at the board, and
  the download with three steps works in every browser.
- Tested: unit tests for the board list and the firmware description, the server setting and the served
  files; a smoke test chooses the board, reads the dialog and downloads the firmware.

### Done: A18.4, upload and console (21 December)

**Decided (21 December).** One button, "Upload": the program is kept on the board as `main.py` and started,
so it starts again at every power-on, as a C++ program does. And for A18.5: on the Python board the activity
logs carry the real MicroPython in `pythonCode`.

- **Upload** (`DwenguinoIDE/js/src/micropython/`): stop what runs, write the program beside the old `main.py`
  and put it in its place (a cable pulled half-way leaves the old one), restart MicroPython. About half a
  second for a school program; 3 s for 16 KB.
- **Stop** restarts MicroPython without the program and loads the `dwenguino` package, so motors, sound and
  LEDs go off and the display is empty. The program stays on the board.
- **The console** lies over the bottom of the editor pane: how the upload goes, what the program prints, a
  line to type for `input()`, "Stop". A Python error is named with its line, and a button shows that line.
- **Only a port with the USB ids of MicroPython on the board is offered** (`usb` of the board entry), so a
  board with a C++ program is never opened or reset. When the browser's list is empty, the console says the
  board does not run Python yet and offers the instructions.
- **The firmware is checked at the first upload of a connection:** an older one than the editor's gives a
  note with the two versions; MicroPython without the `dwenguino` package too.
- **Known:** the code view's own serial monitor can hold the port; the upload then says the board is in use.
  The cookie question lies over the console's input line until it is answered.
- Tested: the protocol, the error reader and the session against a made-up board that answers as the real
  one (`tests/fixtures/micropython/`, 29 tests); the same code from Node on a real board (a program that
  ends, an error, an endless one stopped, `input()`, 16 KB); a smoke test in the browser with a made-up
  `navigator.serial`. Not tried: Chrome's own port list with a real board (in the open points).

### Done: A18.5, blocks to MicroPython (21 December)

- **A generator of its own,** `Blockly.MicroPython` (`blockly/generators/micropython.js` and
  `micropython/`), for every block of the plain board's and the social robot's toolbox, and the blocks old
  programs hold for variables, functions and loops. `Blockly.Python` stays what it was: the logs' text.
- **A program reads as Python:** the imports, the parts on pins (`sonar = Sonar(D11, D12)`, once, at the
  top), the functions, then "setup" and `while True:` with "loop". A block that names a part of the board
  gives that part's object (`leds[3].on()`, `motor1.speed(100)`, `buzzer.tone(440)`); a block that takes any
  pin gives the function for a pin (`digital_write(D5, HIGH)`). "Button north = pressed" is
  `button.north.is_pressed()`.
- **Choices, to look at:**
  - "÷" is `//`: block programs count in whole numbers, as on the boards with C++, and a wait or a LED
    pattern takes no 2.5.
  - A wait with a number is in seconds (`time.sleep(0.5)`), a calculated one in milliseconds
    (`time.sleep_ms(duur)`).
  - A sensor of the kit gives what its pin reads (`sound_sensor.read()`), as the C++ does, not the
    package's question (`hears_sound()`), whose direction is not yet tried on a kit.
  - "Count from a to b" with numbers counts down when b is lower; with a variable it counts up.
  - "Random from a to b" includes b (in C++ it does not).
  - Blocks that lie loose are left out: in Python they would run before the program.
- **A block without MicroPython** (the gripper's, the conveyor's, the plotter's) is named in a notice at
  "Upload" and in the code view; nothing is sent.
- **In the editor:** "Upload" in the block view sends the blocks' program; the code view shows it as
  `blocks.py`; the picture and the printed page of a project show it; the
  activity logs carry it in `pythonCode` on this board (decided 21 December).
- Tested: a snapshot for each of the 71 blocks the two toolboxes offer and the example programs, which Python itself
  (`python3`) must accept; the smoke test sends a block program to the made-up board. By hand: 66 of the
  programs ran against the firmware's package on its stand-in chip (every call exists, with these
  arguments). **Not run on a real board:** it was no longer connected. In the open points.

### Done: A18.6, text Python in the code view (21 December)

**Decided (21 December).** One program file: the file that is shown goes to the board as `main.py`; other
files of the project are not sent. Python typed in the code view is not simulated, as typed C++ is not.

- **A file is Python by its name** (`.py`; `textual_editor/file_language.ts`). On the Python board a new
  file is `program.py`, and the blocks' program `blocks.py`. A file with another name is not sent: a notice
  says to give it a name that ends in `.py`.
- **The code view knows Python and the board's package:** colours, and from the firmware's own description
  (`dwenguino_api.json`, the one the editor serves) suggestions after a dot (`lcd.`, `leds[2].`,
  `button.north.`, a variable made with `Sonar(...)`), the explanation of a call with the parameter being
  typed, and a hover. Also `time` and `random`, Python's words and a few whole lines. Without the DOM, in
  `textual_editor/python/`; `monaco_python.ts` gives it to Monaco.
- **An error on the board marks its line** in the file that was sent, with the error on hover, next to the
  console's "Show line".
- **Examples in Python** in the code view's list on this board (`python_code_samples.ts`: LEDs, buttons,
  display, motors, a tune, a pin, the sonar, a servo).
- **Known:** the explanations come from the firmware and are in English. Import of a second file of the
  project does not work on the board (one file is sent).
- Tested: the suggestions, calls and hovers against the served description, the file's language, and the
  examples (Python accepts them; every call exists in the package): 14 tests. The smoke test, with the
  made-up board: a new file is `program.py`, `lcd.` offers `print`, an error's line is marked, a file that
  is not `.py` is not sent. Not tried separately: saving and opening a project with `.py` files (the
  existing way files are kept, which keeps their names). Not tried with a real board.

### Done: the console as a tab in the code view (21 December, asked after A18.7)

In the code view the board's console is the tab "Board" of the panel under the editor, next to the Output
and the serial monitor, and "Upload" brings it into view. On this board it is the first tab. The block view
has no such panel: there the console still lies over the bottom of the blocks while it is open. On this
board the Output tab stays, though nothing compiles; whether it and the serial monitor (which can hold the
board's port) should go there is not decided. Tested in the smoke test.

### Done: A18.7, offered (21 December)

- **Every site offers "Dwenguino V3 (Python)":** `hidden` is off the entry. The setting `EXTRA_BOARDS`
  stays for a next hidden board; no board is hidden now, and a site that still sets it loses nothing.
- **The texts** of the instructions, the upload, the console and the notices (52) are in English, Dutch,
  French, German, Greek, Italian and Malay.
- **The smoke test** no longer skips on a site without the setting: the image in CI now runs the two tests
  of this board too (the firmware is in the image, with the rest of `DwenguinoIDE/`).
- **Not done before offering:** the checks with a real board and a kit (A18.2, A18.4, A18.5, A18.6 under
  "Needed from you"), the firmware repository's host, and the board's real USB ids. With the placeholder ids
  the browser's list shows only a board with this firmware.

## What we are deliberately **not** doing

- No emulation of the compiled program in the browser (an AVR emulator such as avr8js). Every run would wait for
  a compile, and it exists only for the classic Dwenguino's chip. So code written in the code view is not
  simulated.
- No capacitors, coils or behaviour over time in the breadboard's circuit solver, and no embedded SPICE.
- No new editor shell or framework rewrite. No microservices beyond the compile worker. No Kubernetes.
- No breaking up `DwenguinoBlockly` or moving everything to TypeScript just for neatness. Change those files only
  when a step requires it.
- No `strict: true` across the whole repo at once.
- No C++ language server for the code view (clangd in the browser or on the server). The browser would have to
  download clangd plus the board's headers (the ESP32 core alone is 81 MB), and a server-side clangd would be a
  second service that parses student code. The catalog (A9) and the compile markers cover what students need.
- No teachers editing student work in place (A11).

---

# Part B — CI pipeline

Goal: retire Jenkins. It is a maintenance burden, and because it has the Docker socket and passwordless sudo,
anyone who gets into Jenkins controls the whole CI server.

| # | What | State |
|---|------|-------|
| B1 | **`ci.yml`:** on every push to `develop` or `unified` and every pull request: `npm ci`, both builds, the unit tests with the generator snapshots, and the browser smoke test (without compiling: the runner has no toolchain). | ✅ running since 13 December |
| B2 | **`image.yml`:** builds the `Dockerfile`, runs the smoke test with compiling against the image (`tests/smoke/run_against_image.sh`), and pushes to `ghcr.io/dwengovzw/blockly` (private) only when it passes. Tags: `develop` → `:develop` and `:sha-<short>`; `unified` → `:prod`, `:sha-<short>` and `:YYYY.MM.DD`. A weekly rebuild of `unified` brings the base image's updates. | ✅ running for `develop`. No `:prod` image and no weekly rebuild until `unified` has the workflow. |
| B3 | **Dependabot** (`.github/dependabot.yml`, on `unified` and `develop`), every Monday on `develop`, no release younger than 7 days. | ✅ running since 14 December |
| B4 | **Staging follows `develop`:** the site `/staging/next/` on the CI server runs the `:develop` image. Production is never updated automatically. | ✅ running since 14 December |
| B5 | **Retire Jenkins.** Stop the Jenkins container. Remove `jenkins/`, `blockly_development/` and the Apache folders from `ci_setup`, and the `/staging/jenkins` proxy from nginx. Delete `deploy/docker_deploy.sh` here. | waits for your word |

**How it works, where it differs from what one would expect**
- **Dependabot, not Renovate** (decided 13 December): it is part of GitHub, so no outside party gets write access.
  It does not merge by itself; the job `merge-tooling-updates` in `ci.yml` does.
- **Only the `tooling` group is merged without review:** build and test tools (Babel, webpack, TypeScript, Jest,
  Puppeteer, axe-core, the type packages). The job merges only when the tests of that commit passed, the pull
  request is Dependabot's alone, it holds no major update, and `package-lock.json` is the only changed file.
  The groups `browser` (what ends up in pupils' browsers), `server` and `actions` come as one pull request each to
  review; a major update comes on its own. A new build or test tool belongs in the `tooling` patterns.
- **After a merge the job starts the image build itself:** GitHub starts no workflow for a merge that a workflow
  did.
- **The actions are pinned to a commit**, and the image job uses plain `docker` commands: it may write to the
  registry, so it runs as little outside code as possible.
- **The image never contains `.env`.** Secrets are passed at run time from `/var/environments`.
- **B4 deploys by pulling.** GitHub's runners cannot reach the CI server, so cron there runs `follow.sh`
  (`ci_setup`, folder `staging/`, checked out in `/opt/ci_setup`) every two minutes; it replaces the container
  only when the tag points at a new image. Seen: the site ran a new image 90 seconds after its build finished.
  **Rollback:** a tag in `/var/environments/blockly_next_server.tag` keeps the site on that version until the
  file is removed.
- **What `/staging/next/` cannot do:** school and Google logins (its address is not registered with the
  providers); the test logins work. It empties its database at every start, like the development site.
- **Security updates** are a separate setting of the repository and always target `unified`.

## Jenkins and GitHub Actions side by side (until B5)

Jenkins keeps doing everything it did. Nothing the new pipeline adds shares a trigger, an image name, a
container, a port or a URL with it.

| | Jenkins | GitHub Actions |
|---|---|---|
| Starts on | The webhook for a push to `develop` ("Dev build trigger"); every night for `unified` ("T and I build"); by hand for production | GitHub's own push and pull-request events |
| Image | Built on the CI server from this repo's `Dockerfile`. Production: `tomneutens/blockly_production_server` on Docker Hub | `ghcr.io/dwengovzw/blockly` |
| Sites on the CI server | `/staging/develop/` (port 12033), `/staging/tandi/` (port 12034) | `/staging/next/` (container `blockly_next_server`, port 12035, its own database) |
| Production | The manual job and the runbook `PRODUCTION_DEPLOY.md` | Not touched before C2 |

Rules while both run:
- **The `Dockerfile` is shared.** Do not add build arguments or files that only one pipeline provides.
- **Nothing in this repo that Jenkins reads is removed:** the `Dockerfile`, `.dockerignore`,
  `deploy/install_compilation_toolchains.sh`.
- **No required checks or branch protection yet.** A red check from a pipeline that is still being tuned must not
  block a merge or a Jenkins deploy.

**The switch (start of B5), when you confirm it:** point `/staging/develop/` and `/staging/tandi/` at containers
that run the GHCR image (the same `follow.sh`, with `dev.env` and `:develop`, `staging.env` and `:prod`), disable
the three Jenkins jobs without deleting them, and keep Jenkins stopped but in place for two weeks. Going back in
that time is re-enabling the jobs and starting "Dev build trigger". What to look at before confirming:
- CI and the image build have been green on real changes for two weeks or more, and a red run was a real fault.
- `/staging/next/` showed each merge into `develop` within minutes and behaved like the site Jenkins deploys.
- One rollback to an older `:sha-<short>` tag was tried on `/staging/next/` (done once, on 14 December).

---

# Part C — Server (production, scheduled windows only)

Current state (inspected December 2026):
- **OS:** Ubuntu 20.04 (end of standard support), 357 days without a reboot, 89% of the disk used.
- **Database:** MongoDB 6.0.5 (end-of-life), without authentication, with its data in an **anonymous Docker volume**.
- **Backups:** the backup container has crashed on every run since September and points at a stale 2024 volume. The only real backup is one local `mongodump` copy.
- **Fine as is:** SSH keys only, the firewall, TLS through Apache and certbot.

**Until Window 2, never run `docker volume prune`, `docker compose down -v`, or recreate the `mongodb_server` container.**
The live data is in volume `c94b0b…`.

## C1. Window 1: backups and disk *(about 30–45 min, almost no downtime; schedule soon, in the evening)*

Prepare everything as a PR on `ci_setup` beforehand, so the window is only copy-and-run.

1. **Take a fresh dump first** and copy it off the server (`scp` to your machine).
2. **New `auto_dump.sh`:**
   - Write to `backup/blockly-YYYY-MM-DD.gz`.
   - Delete files older than 14 days **only if the dump succeeded**.
   - Pin `mongo:6.0` instead of `latest`.
3. **Off-site copy:**
   - Remove the quotes in `backup.env` (`BACKUP_RETENTION_DAYS=30`).
   - Point the backup container at `/home/ubuntu/backup` (the dump files, not the stale volume).
   - Schedule it after the dump, for example 01:00.
   - Check it once with `docker exec … backup`.
   - Recreating the *backup* container is safe; it doesn't touch mongo or the app.
4. **Free disk space:** `docker image prune -a` and `docker builder prune` (about 29 GB). **No volume prune.**
5. **Log rotation for the app container:** `logging: max-size 20m, max-file 5` in compose. This recreates the app container: about 10 s of downtime.
6. **Test a restore off the server:** restore the copied dump into a local mongo on your own machine and count the documents in the main collections. This doesn't touch production.
7. **Monitoring (no server change):**
   - A free uptime monitor on `https://blockly.dwengo.org/healthz` (once A2 is deployed) or `/`.
   - Disk and backup alerts: a small daily cron that emails or pings when disk use is over 85% or no backup file exists from today.

## C2. Window 2: move to a new server *(about 2–3 h, during a school holiday)*

Building a new VM is safer than upgrading 20.04 in place: the old server stays untouched as an instant rollback.

**Preparation, without downtime, days before:**
- New VM with Ubuntu 24.04, Docker, ufw (22, 80, 443), SSH keys only, unattended-upgrades with automatic reboot at night, swap of 2–4 GB.
- `ci_setup/docker-compose.production.yml` rewritten:
  - **`caddy`** as reverse proxy with automatic TLS. It replaces host Apache, the certbot snap and the letsencrypt containers.
  - **`app`**: `ghcr.io/dwengovzw/blockly:<tag>`, `env_file`, memory limit, non-root user, `healthcheck` on `/healthz`.
  - **`compiler`** (the worker of A5): no network except the internal one, no secrets, CPU and memory limits.
  - **`mongo:8`** with **authentication**, data in the **named volume** `mongo-data:/data/db`, memory limit.
  - **`backup`**: the nightly `mongodump` plus off-site copy from C1, now inside compose.
- New secrets in `/var/environments/prod.env`: JWT secret, cookie secret, Mongo user. Also new OAuth client secrets under their new names (A10), and register the redirect URLs if they change.
- Restore last night's dump on the new server and click through the app via a temporary hostname. Check login, opening saved programs (the first with Blockly 13 on real data), compiling for the three boards, and the dashboards.
- Lower the DNS TTL of `blockly.dwengo.org` to 5 minutes, at least a day ahead.

**The window itself:**
1. Put the old server in maintenance: stop the app container, or show a maintenance page from Apache.
2. Run a final `mongodump` on the old server, copy it, and `mongorestore` on the new one. A dump from 6.0 restores into 8.0.
3. Start the stack and run the smoke checklist (login, save, open, compile for each board, teacher dashboard).
4. Switch DNS. Caddy obtains the certificate.
5. **Rollback:** point DNS back to the old server and start its app container again. Any data written on the new server in between is lost, which is why this happens in a holiday.

**Afterwards:**
- Keep the old server shut down but intact for 2–4 weeks, then delete it.
- The new JWT secret logs everyone out once; mention that in an announcement.

## C3. Steady state

| Task | Frequency | Effort |
|------|-----------|--------|
| Review and merge Dependabot's pull requests | weekly or biweekly | 15 min |
| Deploy to production (`deploy.sh prod <tag>`) | when you want | 5 min |
| Check that the backup and uptime alerts are quiet | automatic | 0 |
| Restore test of a backup | every 6 months | 30 min |
| Upgrade the OS / Mongo major version | every 2–3 years, in a holiday window | a few hours |

---

## How to work through this with agents

- **One step per session**, on a branch off `develop`, merged into `develop` when its checks pass. Pushing, and
  anything on a server, waits for your word.
- **A step with a design choice starts with questions to you**, with the options explained. The answers go under
  "Decided" in the step's part.
- **Each step ends with** the narrowest build and test run, a check in the browser where a user would see the
  change, and this file updated as described under "How this file is kept".
- C1 is the only urgent item. Everything else can pause for weeks without risk.
