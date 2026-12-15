# Blockly-for-Dwenguino — Application Summary

*A senior-developer walkthrough of the codebase, produced as the foundation for building a
codebase-specific agent and a subsequent refactoring effort.*

---

## 1. What the application is

**Blockly-for-Dwenguino** (a.k.a. *Dwenguinoblockly*) is an online environment for **physical
computing education**. It lets learners program the **Dwenguino** board (an ATmega-based
Arduino-compatible board from [dwengo.org](https://dwengo.org)) and the **Halberd** board using
either **visual blocks** (Google Blockly) or **text** (Monaco / VS Code editor), simulate the
result **in the browser**, and optionally **compile and upload** real firmware to a physical board.

It is a **hybrid app**: the vast majority runs client-side in the browser; a Node.js backend
provides compilation, user accounts, classroom management, portfolios and logging. The two halves
can run independently.

### Headline features
- Block editor that generates Arduino/Dwenguino **C++** with **live block→code translation**.
- **In-browser simulation** with multiple pluggable *scenarios*: the plain board, a riding robot (in an open
  field and between walls), a spirograph and a social robot. Three more are hidden and offered only on a site
  that names them in `EXTRA_SCENARIOS`: the conveyor, the plotter and a 3D **gripper** prototype.
- Example programs for classroom workshops (`DwenguinoIDE/exercise_templates/`).
- **Textual editor** (Monaco) as an alternative to blocks, with tabs and error logging.
- **Server-side compilation & upload** to the Dwenguino/Halberd board.
- **User accounts** with OAuth (LeerID, ACM, GitHub, plus a mock provider).
- **Teacher dashboards**: class groups, assignment groups, student teams, portfolios, saved programs.
- **i18n**: English, Dutch, French, German, Spanish, Italian, Greek, Polish, Arabic, Malay (`@lit/localize`).

---

## 2. High-level architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (3 webpack bundles)"]
        IDE["DwenguinoIDE\n(legacy JS + jQuery)\nBlockly + Simulation + Monaco"]
        DASH["Dashboards\n(Lit + Redux Toolkit, TS)"]
        BLK["Blockly 13\n(npm, sets window.Blockly)"]
    end

    subgraph Server["Node.js backend (Express + Mongoose, TS/ESM)"]
        API["REST routes\n(user, oauth, classgroup,\nassignment, portfolio, saved_state,\nlogging, stats, utilities)"]
        COMPILE["Compilation service\n(arduino-cli + Makefile\nvia child_process)"]
        VIEWS["EJS views\n(index, dashboard, readonly,\nsocialrobot)"]
    end

    DB[("MongoDB\n(Mongoose)")]
    BOARD["Dwenguino / Halberd\nhardware (USB bootloader)"]

    IDE -->|"REST / fetch"| API
    IDE -->|"POST code"| COMPILE
    DASH -->|"REST + JWT"| API
    API --> DB
    COMPILE -->|".hex / .uf2 binary"| IDE
    IDE -->|"download / flash"| BOARD
    Server --> VIEWS
```

### Two coding paradigms coexist (the central architectural tension)
| Area | Style | Notes |
|------|-------|-------|
| **DwenguinoIDE** (main IDE) | Legacy **ES5/ES6 + jQuery**, a large global object; header, layout and dialogs in Lit + Vaadin | The oldest, largest, most feature-rich part. |
| **Dashboards** | Modern **Lit web components + Redux Toolkit**, TypeScript | Cleanly structured, slice-based state. |
| **Editor** | **Lit** shell, TypeScript | Newest, minimal, appears to be an in-progress rewrite direction. |
| **Backend** | **TypeScript, ESM, Express, Mongoose** | MVC-ish (routes → controllers → models). |

This split is the single most important thing to understand: the project is mid-migration from a
legacy jQuery IDE toward modern Lit/TS components, and refactoring should generally push in that
direction.

---

## 3. Repository layout

> ⚠️ Note the **double-nested folder**: the git root is `Blockly-for-Dwenguino/`, and the frontend
> source lives one level deeper in `Blockly-for-Dwenguino/Blockly-for-Dwenguino/`.

```
Blockly-for-Dwenguino/                 ← git root / workspace
├── backend/                           ← Express + Mongoose (TypeScript, ESM)
│   ├── index.ts / server.ts           ← DB connect + app bootstrap
│   ├── routes/ controllers/ models/   ← MVC
│   ├── middleware/ security/          ← JWT auth, roles, TLS cert
│   ├── compilation/                   ← arduino-cli + Makefile toolchain + bins
│   ├── config/ datatypes/ queries/ utils/ views/ msg/
│   └── tsconfig.json
├── Blockly-for-Dwenguino/             ← FRONTEND (nested)
│   ├── DwenguinoIDE/js/src/           ← main IDE (legacy JS)
│   ├── dashboards/js/src/             ← Lit + RTK dashboards (TS)
│   ├── blockly/                       ← Dwengo's blocks/generators (Blockly 13 from npm)
│   └── *.ejs / *.html                 ← page templates
├── shared/                            ← types & constants shared FE↔BE
├── msg/                               ← unused e-mail texts (translations: dashboards/xliff/)
├── tests/                             ← unit (jest) + end_to_end (puppeteer)
├── deploy/                            ← deploy.sh, docker_deploy.sh
├── documentation/                    ← design notes (JSDoc: npm run docs → docs/)
├── webpack.config.cjs / .dev.cjs      ← 3-bundle build (+ webpack.blockly.cjs)
└── package.json                       ← scripts, deps
```

---

## 4. Backend deep-dive (`backend/`)

**Stack:** Express 4, Mongoose 9, TypeScript (ESM), JWT auth, Helmet/CSP, cookie-session, CORS.

- **Bootstrap** — `index.ts` connects to MongoDB (`MONGODB_URI`), optionally drops/seeds mock data
  in development, then starts the HTTP server. `server.ts` builds the Express app: view engine
  (EJS), production hardening (compression + Helmet CSP), body parsing, cookie parsing, and mounts
  all routers. Port is **hardcoded to `12032`**; SSL port from env.
- **Routing → Controllers → Models (MVC):**
  - `routes/` — `blockly`, `dashboard`, `oauth`, `user`, `classgroup`, `assignmentgroup`,
    `portfolio`, `saved_state`, `logging`, `stats`, `utilities`.
  - `controllers/` — one per domain plus an OAuth family: `abstract.oauth.controller` with
    concrete `acm`, `github`, `leerid`, and `mock` implementations.
  - `models/` — Mongoose schemas: `user` (+ `role`), `class_group`, `assignment_group`,
    `student_team`, `portfolio` (+ `portfolio_items/`), `saved_state`, `logitem`.
- **Auth & security** — `middleware/authJwt.ts`, `middleware.ts`
  (`verifyTokenAjax`, `verifyUserExists`, `roleCheck("teacher")`). `security/` holds TLS cert/key.
- **Compilation service** — `compile/` is the heart of hardware support (`controllers/util.controller.ts`
  only turns its result into a response; details in `backend/README.md`):
  1. Receives generated C++ (`getDwenguinoBinary` / `getHalberdBinary` / `getDwenguinoV3Binary`) and
     checks it (`controllers/compile_guard.ts`).
  2. Queues it: a limited number of compiles run at once.
  3. Builds it in a work folder with the toolchain in `compilation/` (`make` for the Dwenguino,
     `arduino-cli` for Halberd and V3), without a shell and with a minimal environment.
  4. Returns a board-flashable file (`.dw` for the Dwenguino USB bootloader, `.uf2` for Halberd and V3).
- **Views** — EJS templates (`index.ejs`, `dashboard.ejs`, `readonly.ejs`)
  are served for the SPA entry points.

---

## 5. Frontend deep-dive

### 5a. DwenguinoIDE — the main IDE (`DwenguinoIDE/js/src/`)
The largest and oldest part. Written mostly in **plain JS with jQuery**. Its interface parts come from
the dashboards bundle, which the IDE page loads first (`dashboards/js/src/components/ide/`):
`dwengo-ide-layout` (editor and simulator side by side with a drag handle; tabs on narrow screens),
`dwengo-code-view` (the code view's toolbar, file tabs, editor and Output / serial monitor panel; both use
`dwengo-split-handle`), `dwengo-sim-controls` with `dwengo-scenario-picker` (the simulator's bar: the buttons
that can be used in the state of the run, the speed, the state, the scenario, and the strip for errors and
notes; `sim_controls_model.ts` holds what is shown in each state) and `window.DwengoUI.showDialog` (every dialog, from `components/util/dialog.ts`). The header in `index.ejs` uses Vaadin buttons and selects.
Styles: `css/dwengo-theme.css` (tokens, shared with the dashboards), `css/ide.css` (the IDE's own
interface), `css/blockly-dwengo.css` (toolbox), and the older `css/style.css`.

- **`dwenguino_blockly.js`** — the entry point and a large global object `DwenguinoBlockly` that acts
  as a *god object*: it holds editor state (`workspace`, `simulatorState`, current board, current
  programming context "blocks" vs "text"), wires up all menu buttons, and owns save/load/upload/
  download plus autosave-to-cloud logic.
- **`simulation/`** — the simulation engine:
  - `scenario_registry.ts` lists the scenarios by their manifests and says which fit the selected board;
    `scenario_store.ts` loads a scenario's code when it is chosen (a webpack chunk `scenario-<name>`) and
    keeps its settings and document; `dwenguino_simulation.js` is the IDE's entrance to both.
  - `simulation_controls_controller.js` (gives the bar `dwengo-sim-controls` what it shows and does what
    its buttons, speed control and scenario picker ask for),
    `simulation_runner.ts` (start, pause, step, stop; one frame of the browser at a time),
    `program_runner.ts` (runs the JavaScript the blocks generate in JS-Interpreter and owns the
    simulated clock), `program_code.ts` (the program with a marker before each block),
    `board_state.ts` (the simulated board: the board that is selected, with its pins and built-in
    parts from `shared/types/board_pins.ts`, and notes for the user such as one pin used for two
    things), `simulation_sandbox.js` (the functions the program calls on the simulated board).
    JS-Interpreter itself is a copy in `js/lib/js-interpreter/`.
- **`scenario/`** — a **pluggable scenario system**. A scenario is one folder with a `manifest.ts` (name,
  label, icon, toolbox, the board parts it needs, the functions it gives a program) and is loaded when the
  user chooses it. The contract is in `scenario/scenario.ts` (`init`, `update(dt)`, `render`, `reset`,
  `setRunState`, `destroy`, settings and a document); the older scenarios extend
  `DwenguinoSimulationScenario`, which answers the contract with their own methods:
  - `board/` — the selected board alone; the scenario of a new project, and part of the IDE bundle.
  - `dwenguino_board_simulation.js` — the picture of the selected board that a scenario shows: as large as
    its pane allows, with the board's buttons as buttons (pointer and keyboard) and a name for every part.
    A scenario with a field puts the field above and the board under it (`makeFieldAndBoard`).
  - `socialrobot/` — **2D canvas** robot with a component factory (`robot_components_factory.js`) and
    a rich `components/` library (led, rgbled, ledmatrix, servo, continuous/base servo, lcd, buzzer,
    sonar, pir, light/sound/touch sensors, button). Uses an `event_bus` and draggable components.
  - `gripper/` — a **3D kinematics simulator** built on Three.js: `KinematicsEngine`,
    `ConstraintSolver`, `ModelLoader` (GLB/GLTF + DRACO), `ThreeSceneManager`, `TouchSensorManager`,
    `GraspableObject`, driven by JSON **kinematics descriptors**. This is an **actively developed
    area** — see `documentation/gripper/` (`KINEMATICS_DESCRIPTOR_GUIDE.md`, `PER_ENTITY_WEIGHTS_*`,
    `ROTATION_GAIN_TUNING.md`) and the many markdown notes inside `gripper/`.
  - `ridingrobot/` — the riding robot, with and without walls: `robot_world.ts` is its world (a field of
    150 × 100 cm, a robot on two wheels, movement by `dt`; no DOM), `riding_robot_scenario.ts` draws it in
    shares of the field, so a program drives the same path at every screen size.
  - `spyrograph/` — the spirograph; `spyrograph_drawing.ts` keeps the drawing in the machine's millimetres, so
    it is drawn again after a resize.
  - `breadboard/` — the Dwengo expansion shield with its breadboard, on which the user builds a circuit
    (wires, resistors, LEDs, push buttons, potentiometers, light sensors, RGB LEDs, buzzers, servos,
    sonar sensors, and sound, touch and motion sensors). The model is plain TypeScript
    (`expansion_board.ts`, `parts/`, `circuit.ts`, `editing.ts`, and the circuit solver in `solver/`); the editor is the Lit part
    `<dwengo-breadboard-editor>` in `dashboards/js/src/components/ide/`. The circuit is saved with the
    project. While a program runs the circuit works: the pins drive it, LEDs light, and `digitalRead` and
    `analogRead` give what the circuit puts on a pin (`live.ts`; plan A12.9).
  - `conveyor/`, `plotter/` (and `gripper/`) — hidden scenarios (`hidden: true` in the manifest): not in the
    picker unless the server setting `EXTRA_SCENARIOS` names them. A project made with one opens with the
    plain board and keeps its scenario.
- **`textual_editor/`** — the code view's files and its one Monaco editor, with a text model per tab:
  `textual_editor.ts` (puts the editor, Output and serial monitor into `<dwengo-code-view>` and handles its
  toolbar), `editor_pane.ts` (tabs and editor; tells the view which files are open and acts on its events,
  see `code_view_element.ts`), `tab_info.ts`, `error_log.ts` (the Output), `monaco_theme.ts` (colours from the
  design tokens), `dwenguino_code_samples.ts`, and IntelliSense: `catalog/` (what each board offers, the
  C++ scans and the providers) connected to Monaco by `monaco_intellisense.ts`, and `compile_markers.ts` (compile
  errors as squiggles on the compiled tab). Monaco is
  loaded the first time the code view opens (`monaco_loader.ts` → `monaco_setup.ts`, which picks Monaco's
  features and the C++ language), after its own texts in the page language (`monaco_language.ts`; Dutch is
  ours, in `nls/`, regenerated with `npm run monaco-messages`). Emits "has become unsaved" events back to the IDE.
- **Supporting modules** — `logging/` (event logger + event names), `user/` (cookie consent/info),
  `utils/` (`file_io_controller.js`, `bindmethods.js`), `graphics_lib/` (`point.js`, `line.js`).

### 5b. Dashboards — teacher/student portal (`dashboards/js/src/`)
A **modern, cleanly-structured** SPA and the reference for where the codebase is heading.

- **`dashboard.ts`** — root `LitElement` using `@lit-labs/router`, connected to a Redux store via
  `pwa-helpers`, localized with `@lit/localize`.
- **`components/`** — feature areas: `classes/`, `assignments/`, `portfolios/`, `savedstates/`,
  `user/`, plus `header`, `menu`, `intro_page`, `notify`.
- **`state/`** — Redux Toolkit `store.ts` + `features/*_slice.ts` (user, class_group,
  student_class_group, assignment_group, student_team, portfolio, public_profile, saved_state,
  log_item, oauth, notification). Async thunks call the backend REST API with JWT.
- **`localization/`, `middleware/`, `styles/`, `util.ts`**.

### 5c. Editor — newer shell (removed)
A minimal Lit editor shell lived in `editor/js/src/`; it was removed in REFACTORING_PLAN.md A3
because its bundle was no longer built.

### 5d. Blockly integration (`Blockly-for-Dwenguino/blockly/`)
**Google Blockly 13** comes from npm. `DwenguinoIDE/js/src/blockly/blockly_global.js` (webpack config
`webpack.blockly.cjs`) bundles it with the colour and multiline-text field plugins into
`DwenguinoIDE/js/dist/blockly/blockly.bundle.js` and sets `window.Blockly`; the same build copies
Blockly's language files and media next to it. Dwengo's own Blockly texts and category colours are set
by `dashboards/js/src/localization/ide_text.ts` (`applyBlocklyMessages`). The pages then load Dwengo's block and generator files with
`<script>` tags (`goog_shim.js` still provides `goog.provide`). This folder holds only those files:
- **`blocks/`** — custom block definitions: `dwenguino_new.js`, `drawingrobot.js`, `conveyor.js`,
  `arduino.js`, `output_actuators.js`, `input.js`, plus standard categories.
- **`generators/arduino/`** — **C++ code generation**. `dwenguino.js` maps blocks to Dwenguino/
  Arduino C++ (e.g. `setup_loop_structure` emits `#include`s + `initDwenguino()`, `dc_motor`,
  `dwenguino_lcd`, `set_leds`). This is what powers live block→code translation.

---

## 6. Shared code & i18n

- **`shared/types/`** — TypeScript types/constants shared between frontend and backend
  (`user.ts`, `portfolio.ts`, `saved_state.ts`, `saved_state.types.ts` with the `SCENARIO` enum,
  `log_item.ts`). Currently used by dashboards and the simulation scenario-name mapping; the legacy
  IDE largely does **not** consume these yet.
- **Localization** — `@lit/localize` for the IDE and the dashboards: `dashboards/lit-localize.json`,
  translations in `dashboards/xliff/<lang>.xlf`, generated locale modules in `dashboards/generated/`.
  The IDE's texts keep their old dotted keys as ids (`localization/ide_messages.ts`); the legacy IDE
  code and the block files read them with `window.DwengoUI.t(id)`. The language list is
  `shared/constants/languages.ts`; the server renders `?lang=` into the IDE page, which loads that
  locale's chunk before the dashboards bundle so the block texts are translated when they load.
  `msg/` and `backend/msg/` hold unused e-mail texts from an older login flow.

---

## 7. Build, run & test

- **Module system:** ESM (`"type": "module"`), Node ≥ 16.
- **Frontend build:** webpack produces **three bundles** — `blockly` (Blockly from npm,
  `webpack.blockly.cjs`), `simulator` (DwenguinoIDE) and `dashboards` — via babel + `ts-loader` (`webpack.config.cjs` prod,
  `webpack.config.dev.cjs` dev). Monaco is a separate, lazily loaded chunk built from its own ESM entry
  points (no webpack plugin); webpack bundles its one worker from `new Worker(new URL(...))`.
- **Backend build:** `tsc --project backend/tsconfig.json` → `backend/dist/`.
- **Scripts:** `npm run build` / `build-dev`; `npm start` runs `backend/dist/backend/index.js`.
- **Tests:** Jest (`jsdom` + `mongodb-memory-server`) for unit tests (`tests/unit/`), Puppeteer for
  end-to-end (`tests/end_to_end/`). `npm test` runs frontend + backend suites.
- **Deploy:** `deploy/deploy.sh` (Linux) and `deploy/docker_deploy.sh`.
- **Git:** default branch `unified`; active development on `develop`.

---

## 8. Data & control flow (typical "write, simulate, flash" loop)

```mermaid
sequenceDiagram
    participant U as User
    participant B as Blockly workspace
    participant G as Arduino generator
    participant S as Simulation scenario
    participant BE as Backend /utilities
    participant HW as Board

    U->>B: Drag blocks / edit text
    B->>G: Workspace change event
    G-->>U: Live C++ code (blocks→code)
    U->>S: Press "Run" in simulator
    S->>S: Execute code vs. simulated BoardState (step loop)
    S-->>U: Animated scenario (2D canvas / 3D gripper)
    U->>BE: POST code to getDwenguinoBinary
    BE->>BE: Write sketch, run arduino-cli/make
    BE-->>U: .hex / .uf2 binary
    U->>HW: Flash via USB bootloader
```

Accounts/persistence flow (dashboards & saved programs) is separate: the Lit dashboards and the IDE
call JWT-protected REST endpoints (`/user`, `/savedstate`, `/portfolio`, `/classgroup`, …) which read/
write MongoDB via Mongoose.

---

## 9. Senior-developer observations & refactoring targets

These are candidate areas for the later cleanup/DRY/readability and UI-revamp phases:

**Architecture / consistency**
- **Two paradigms** (legacy jQuery god-object vs. modern Lit/RTK). Converging the IDE toward the
  Lit/TypeScript component model used by `dashboards` is the biggest structural win.
- `DwenguinoBlockly` mixes **state, persistence, UI wiring, and board selection** in one global
  object — a prime candidate for decomposition (state store, persistence service, UI controllers).
- The **double-nested `Blockly-for-Dwenguino/Blockly-for-Dwenguino/`** path and duplicate tsconfigs
  (`tsconfig.json`, `dashboards.tsconfig.json`, `DwenguinoIDE.tsconfig.json`, `tsconfigold.json.txt`)
  add friction; consolidating the build config would help.

**Type safety & DRY**
- The legacy IDE barely uses `shared/types`; migrating shared models (saved state, scenarios, user)
  to TypeScript and reusing `shared/` across FE & BE would remove duplication.
- Scenario classes share a lot of boilerplate around state/display init — an opportunity for a
  cleaner base-class contract.

**Backend**
- Compiling (`backend/compile/`) runs user code through the toolchain: keep the checks in
  `controllers/compile_guard.ts` and the minimal compiler environment when changing it.
- Commented-out middleware (mongo-sanitize) and code blocks in `server.ts` should be resolved.

**Housekeeping**
- The root design notes moved to `documentation/gripper/`; more notes remain inside `gripper/docs/`.
- Generated `docs/` (JSDoc) is no longer committed (`npm run docs`).

**UI/UX (for the revamp phase)**
- The UI framework is Lit + Vaadin (REFACTORING_PLAN.md A8); Bootstrap, jQuery UI and Material (`mwc-*`)
  are gone. Every dialog goes through `dashboards/js/src/components/util/dialog.ts` (`showDialog`,
  `confirmDialog`). Vaadin components get Dwengo's colours from `dashboards/js/src/styles/vaadin_theme.ts`.

---

## 10. Quick reference — where to find things

| I want to… | Look in |
|------------|---------|
| Add/adjust a block | `Blockly-for-Dwenguino/blockly/blocks/` |
| Change generated C++ | `Blockly-for-Dwenguino/blockly/generators/arduino/` |
| Work on the main IDE behavior | `Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js` |
| Add/modify a simulation | `DwenguinoIDE/js/src/scenario/<scenario>/` |
| Work on the 3D gripper | `DwenguinoIDE/js/src/scenario/gripper/` (+ root kinematics docs) |
| Textual (Monaco) editor | `DwenguinoIDE/js/src/textual_editor/` |
| Teacher/student dashboards | `dashboards/js/src/` (components + `state/features`) |
| Backend API endpoint | `backend/routes/` → `backend/controllers/` → `backend/models/` |
| Auth / roles | `backend/middleware/`, `backend/controllers/oauth.*` |
| Compilation / upload | `backend/compile/`, `backend/compilation/` (toolchain) |
| Shared types | `shared/types/` |
| Translations | `dashboards/js/src/localization/`, `dashboards/xliff/`, `shared/constants/languages.ts` |
```
