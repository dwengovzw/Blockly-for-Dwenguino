# Part A: what changed, and where

An overview of the changes made in Part A of [REFACTORING_PLAN.md](REFACTORING_PLAN.md), with links into the
code. It covers only what changed and where. The reasons, deviations and measurements are in the plan's "Status"
and "How … was done" notes.

All paths are relative to the git root. The frontend is one folder deeper, in `Blockly-for-Dwenguino/Blockly-for-Dwenguino/`.

## At a glance

| Part | In one line | Main places | Where it is |
|------|-------------|-------------|-------------|
| A1 | Security fixes | [compile_guard.ts](backend/controllers/compile_guard.ts), [backend/middleware/](backend/middleware/) | `develop` + `unified` |
| A2 | One Docker image, configured by env | [Dockerfile](Dockerfile), [backend/.env.example](backend/.env.example), [backend/index.ts](backend/index.ts) | `develop` + `unified` |
| A3 | Dead code and libraries removed | (mostly deletions), [static_file_guard.ts](backend/middleware/static_file_guard.ts) | `develop` |
| A4 | Tests: generator snapshots, routes, smoke | [tests/](tests/) | `develop` |
| A5 | Compiling moved to its own module (queue, cache, slots, worker) | [backend/compile/](backend/compile/), [compile_worker.ts](backend/compile_worker.ts) | `develop` |
| A6 | Privacy: export/delete account, consent, indexes | [account.controller.ts](backend/controllers/account.controller.ts) | `develop` |
| A7 | Blockly 3 → Blockly 13 from npm | [blockly_global.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/blockly/blockly_global.js), [blockly/](Blockly-for-Dwenguino/blockly/) | `develop` |
| A8 | UI in Lit + Vaadin, one theme, all texts in lit-localize | [components/ide/](Blockly-for-Dwenguino/dashboards/js/src/components/ide/), [ide_messages.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_messages.ts) | `develop` |
| A9 | Code view: Monaco rebuilt, IntelliSense, compile markers | [textual_editor/](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/) | `develop` (A9.1 also on `unified`) |

**Production:** none of Part A is deployed yet. Deploying it, and merging `develop` into `unified`, are still open.

**Also on `develop` and `unified`, outside the plan:** support for the Dwenguino V3 (ESP32-S3) board
(merge `e897a8ea`). It adds a board selector, its compile toolchain and libraries.

---

## A1. Security fixes

Commit `c23a7591`.

| Change | Code | Also updated |
|--------|------|--------------|
| The compiler gets a minimal environment, so no secrets. Unsafe `.incbin` and `#include` paths are refused. Server paths are hidden in compiler output. | [compile_guard.ts](backend/controllers/compile_guard.ts) (`buildCompilerEnv`, `validateSketchSource`, `hideServerPaths`) | [util.controller.ts](backend/controllers/util.controller.ts), later moved to A5's [compiler.ts](backend/compile/compiler.ts) |
| Rate limits on compiling and logging | [rate_limits.ts](backend/middleware/rate_limits.ts) | [utilities-router.ts](backend/routes/utilities-router.ts), [logging-routes.ts](backend/routes/logging-routes.ts) |
| XSS through `?xml=` and through saved programs | [safe_json.ts](backend/utils/safe_json.ts) (`jsonForInlineScript`) | [blockly-routes.ts](backend/routes/blockly-routes.ts), [index.ejs](Blockly-for-Dwenguino/index.ejs), [readonly.ejs](Blockly-for-Dwenguino/readonly.ejs) |
| OAuth: the `state` nonce is checked and redirects are restricted | [abstract.oauth.controller.ts](backend/controllers/abstract.oauth.controller.ts) | [oauth.controller.ts](backend/controllers/oauth.controller.ts) and the per-provider controllers |
| Mongo operator keys (`?uuid[$ne]=`) are refused | [reject_operator_keys.ts](backend/middleware/reject_operator_keys.ts) | [saved_state.controller.ts](backend/controllers/saved_state.controller.ts) |
| Only an allow-list of frontend files is served | [static_file_guard.ts](backend/middleware/static_file_guard.ts) | [server.ts](backend/server.ts). **Each new frontend folder needs an entry here.** |
| Logging of requests, env and profiles removed; test routes removed | — | [user.controller.ts](backend/controllers/user.controller.ts), [user.routes.ts](backend/routes/user.routes.ts), [server.ts](backend/server.ts) |
| Vulnerable dependencies bumped | [package.json](package.json) | — |

Tests: [security.test.ts](tests/unit/backend/security/security.test.ts) and the OAuth tests in [tests/unit/backend/controllers/](tests/unit/backend/controllers/).

## A2. Deployable image

Commit `2c082133`.

| Change | Code | Also updated |
|--------|------|--------------|
| Multi-stage Dockerfile with the toolchains installed at build time | [Dockerfile](Dockerfile), [.dockerignore](.dockerignore), [install_compilation_toolchains.sh](deploy/install_compilation_toolchains.sh) | The Jenkinsfiles in `ci_setup`, which build from this Dockerfile |
| All configuration from env (`PORT`, fail fast without a DB, `trust proxy`, …) | [backend/index.ts](backend/index.ts), [server.ts](backend/server.ts) | [backend/.env.example](backend/.env.example) documents every variable |
| `GET /healthz` and a clean shutdown | [server.ts](backend/server.ts) (`/healthz`) | [health.test.ts](tests/unit/backend/server/health.test.ts) |
| A leveled logger (`LOG_LEVEL`); student events are no longer printed | [logger.ts](backend/utils/logger.ts) | — |
| `package-lock.json` committed; `deploy/deploy.sh` removed | [package-lock.json](package-lock.json) | [README.md](README.md) |

## A3. Dead weight removed

Merge `e41f1d67`, one commit per group. About 6,600 files and 1.2 million lines were deleted.

- **Deleted:** the unused frontend libraries, the admin page, the `editor/` shell, backup files, Blockly's demos,
  tests and extra generators, `closure-library/`, hopscotch and the old tours, 17+ npm packages, and the dead
  backend code.
- **Moved:** the gripper and kinematics notes into [documentation/gripper/](documentation/gripper/).
- **What had to be updated:**
  - [index.ejs](Blockly-for-Dwenguino/index.ejs) and [readonly.ejs](Blockly-for-Dwenguino/readonly.ejs): the script tags. A small [goog_shim.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/goog_shim.js) was added.
  - [static_file_guard.ts](backend/middleware/static_file_guard.ts): now an allow-list.
  - [webpack.config.cjs](webpack.config.cjs) and [webpack.config.dev.cjs](webpack.config.dev.cjs): `output.clean`, and no source map in production.
  - [package.json](package.json), [.gitignore](.gitignore) (`docs/` is no longer committed), [AGENTS.md](AGENTS.md) and [APPLICATION_SUMMARY.md](APPLICATION_SUMMARY.md).

## A4. Tests

Merge `5dcb71fc`.

| Test | File | Run with |
|------|------|----------|
| Generator snapshots: every example and every block's C++ | [generator_snapshots.test.js](tests/unit/Blockly-for-Dwenguino/blockly/generator_snapshots.test.js), [`__snapshots__/`](tests/unit/Blockly-for-Dwenguino/blockly/__snapshots__/) | `npm run test-frontend` (`-- -u` after an intended change) |
| Headless Blockly loader used by the frontend tests | [load_blockly.js](tests/unit/Blockly-for-Dwenguino/blockly/load_blockly.js) | — |
| Backend routes: auth, roles, owner scoping, compile | [tests/unit/backend/routes/](tests/unit/backend/routes/) | `npm run test-backend` |
| Browser smoke test: open, place a block, simulate, compile | [ide.smoke.test.mjs](tests/smoke/ide.smoke.test.mjs) | `npm run test-smoke` (needs the builds) |

**What had to be updated:**
- About 20 backend models now use `export type` (babel needs `isolatedModules`).
- The jest configs: [frontend](tests/unit/Blockly-for-Dwenguino/jest.config.json) and [backend](tests/unit/backend/jest.config.json).
- The old Puppeteer recordings were deleted.

## A5. Compile service

Merge `5c403f64`. The full description is in [backend/README.md](backend/README.md).

| Change | Code |
|--------|------|
| Compiling for each board (make or arduino-cli), with "slots" that keep build folders between compiles | [compiler.ts](backend/compile/compiler.ts) |
| Runs toolchain programs without a shell and kills the whole process group on timeout | [run_command.ts](backend/compile/run_command.ts) |
| A queue with a concurrency limit; refuses work past `COMPILE_QUEUE_LIMIT` | [compile_queue.ts](backend/compile/compile_queue.ts) |
| A cache by content hash (successful compiles only) | [compile_cache.ts](backend/compile/compile_cache.ts) |
| A separate worker process, used when `COMPILER_URL` is set | [compile_worker.ts](backend/compile_worker.ts), [remote_compiler.ts](backend/compile/remote_compiler.ts), [compose.compile-worker.yml](deploy/compose.compile-worker.yml) |

**What had to be updated:**
- [util.controller.ts](backend/controllers/util.controller.ts) is now thin and calls `backend/compile/`.
- The Dwenguino signature is now written in TypeScript; `signature/package.sh` is gone.
- Tests are in [tests/unit/backend/compile/](tests/unit/backend/compile/).
- **Not done yet:** wiring the worker into the compose files in `ci_setup`.

## A6. Privacy

Merge `22482800`.

| Change | Code | Also updated |
|--------|------|--------------|
| `GET /user/export` and `DELETE /user/account` | [account.controller.ts](backend/controllers/account.controller.ts) | [user.routes.ts](backend/routes/user.routes.ts); the "Your data" section in [profile.ts](Blockly-for-Dwenguino/dashboards/js/src/components/user/profile.ts) and [user_slice.ts](Blockly-for-Dwenguino/dashboards/js/src/state/features/user_slice.ts) |
| Indexes (unique `User{platform,userId}`, `uuid` fields, `loggings.timestamp`) | [user.model.ts](backend/models/user.model.ts), [logitem.model.ts](backend/models/logitem.model.ts) and other models | — |
| Google Analytics only after consent | [analytics.ejs](Blockly-for-Dwenguino/analytics.ejs), [cookies_information.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/user/cookies_information.js) | [index.ejs](Blockly-for-Dwenguino/index.ejs), [readonly.ejs](Blockly-for-Dwenguino/readonly.ejs), the cookie texts |
| Session lifetime of 24 h; secure cookie in production | [session.config.ts](backend/config/session.config.ts) | [server.ts](backend/server.ts), [.env.example](backend/.env.example) |

Tests: [tests/unit/backend/privacy/](tests/unit/backend/privacy/).

## A7. Blockly 13

Merge `a313b378`. Blockly 13.5, not 12.

| Change | Code | Also updated |
|--------|------|--------------|
| Blockly from npm, bundled separately; sets `window.Blockly` and registers the field plugins | [blockly_global.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/blockly/blockly_global.js), [webpack.blockly.cjs](webpack.blockly.cjs) | [index.ejs](Blockly-for-Dwenguino/index.ejs), [readonly.ejs](Blockly-for-Dwenguino/readonly.ejs), [dashboard.ejs](backend/views/dashboard.ejs), [static_file_guard.ts](backend/middleware/static_file_guard.ts) |
| Generators ported (`Blockly.Arduino['x']` → `.forBlock['x']`, `nameDB_`, …) | [blockly/generators/](Blockly-for-Dwenguino/blockly/generators/) (Arduino, JavaScript, Python) | The snapshots are unchanged except for 2 expected differences |
| Blocks ported (mutators, the variable map, the Functions flyout) | [blockly/blocks/](Blockly-for-Dwenguino/blockly/blocks/) | [dwenguino_blockly.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js) (event logging kept in the old format) |
| Blockly's own texts come from npm (`dist/blockly/msg/<lang>.js`). Dwengo's extra `Blockly.Msg` keys were first put in `msg/blockly_dwengo.js`; A8.6 moved them into the catalog. | `applyBlocklyMessages` in [ide_text.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_text.ts) | — |
| The vendored Blockly 3 deleted (11 MB → 0.8 MB) | — | [blockly/README.md](Blockly-for-Dwenguino/blockly/README.md) |

Follow-up **A7.1** (block files as ES modules, dropping `goog_shim.js`) has not been started.

## A8. UI refresh

Merge `50d11c99`, one commit per step.

| Step | Code | Also updated |
|------|------|--------------|
| A8.1 Student-friendly compile errors | [explain_compile_errors.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/explain_compile_errors.ts), [render_compile_errors.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/render_compile_errors.ts) | [dwenguino_blockly.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js) (error dialog); [its test](tests/unit/Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/explain_compile_errors.test.js) |
| A8.2 One look: design tokens, Vaadin colours, a Blockly theme with Zelos | [dwengo-theme.css](Blockly-for-Dwenguino/DwenguinoIDE/css/dwengo-theme.css), [vaadin_theme.ts](Blockly-for-Dwenguino/dashboards/js/src/styles/vaadin_theme.ts), [blockly-dwengo.css](Blockly-for-Dwenguino/DwenguinoIDE/css/blockly-dwengo.css), `Blockly.Themes.Dwengo` in [blockly_global.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/blockly/blockly_global.js) | The inline CSS removed from [index.ejs](Blockly-for-Dwenguino/index.ejs) and [dashboard.ejs](backend/views/dashboard.ejs) |
| A8.3 One dialog instead of the Bootstrap modals; Vaadin header | [dialog.ts](Blockly-for-Dwenguino/dashboards/js/src/components/util/dialog.ts) (`DwengoUI.showDialog`), [components/ide/index.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/index.ts), the header in [index.ejs](Blockly-for-Dwenguino/index.ejs) | [file_io_controller.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/utils/file_io_controller.js), [cookies_information.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/user/cookies_information.js), [options_dialog.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/components/options_dialog.js). Bootstrap, jQuery UI and `@material/mwc-*` removed. |
| A8.4 Layout for every screen size | [ide_layout.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/ide_layout.ts) (`dwengo-ide-layout`), [ide.css](Blockly-for-Dwenguino/DwenguinoIDE/css/ide.css) | Blockly follows its pane with a `ResizeObserver` ([dwenguino_blockly.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js)) |
| A8.5 Keyboard navigation | [simulation_controls_controller.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_controls_controller.js), [login.ts](Blockly-for-Dwenguino/dashboards/js/src/components/user/login.ts) | — |
| A8.6 All texts in `@lit/localize`; `DwengoUI.t(id)` in the legacy code | [ide_messages.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_messages.ts), [ide_text.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_text.ts), [ide_page.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_page.ts), [languages.ts](shared/constants/languages.ts) | `DwenguinoIDE/msg/*.js` and `language_select.js` removed. Every `translate(...)` call in the IDE, the scenarios and the block files was changed; see [xliff/](Blockly-for-Dwenguino/dashboards/xliff/) and [lit-localize.json](Blockly-for-Dwenguino/dashboards/lit-localize.json) |

Commit `af4d2f7a` in this merge also fixed two Blockly 13 API changes that A7 had missed.

## A9. Code view (Monaco)

Everything is in [textual_editor/](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/) unless a path says otherwise. Each step was merged on its own.

| Step | Code | Also updated |
|------|------|--------------|
| A9.1 File names cleaned; tab titles set as text, not HTML | [file_names.ts](shared/constants/file_names.ts) (`safeFileName`), [tab_info.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/tab_info.ts) | [blockly-routes.ts](backend/routes/blockly-routes.ts) (`/openTextualProgram`), [saved_state.model.ts](backend/models/saved_state.model.ts) |
| A9.2 Monaco 0.58 without the webpack plugin, loaded only when the code view opens | [monaco_setup.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_setup.ts) (what gets imported), [monaco_loader.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_loader.ts) (`import()`) | [webpack.config.cjs](webpack.config.cjs), [package.json](package.json) (an `overrides` entry for `dompurify`) |
| A9.3 One editor with one model per tab, sized to its pane | [editor_pane.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/editor_pane.ts) (`openGeneratedCode`, view state, dispose on close) | [dwenguino_blockly.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js) (`loadState`), [tsconfig.json](tsconfig.json) (`moduleResolution: bundler`) |
| A9.4 `dwengo-code-view` in Lit + Vaadin: toolbar, tabs, Output/Serial panel, theme | [code_view.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/code_view.ts), [split_handle.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/split_handle.ts), [code_view_element.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/code_view_element.ts) (the interface on the IDE side), [monaco_theme.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_theme.ts) | [ide_layout.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/ide_layout.ts) (uses the shared handle), [error_log.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/error_log.ts), [index.ejs](Blockly-for-Dwenguino/index.ejs), [ide.css](Blockly-for-Dwenguino/DwenguinoIDE/css/ide.css). `layout_config.ts` removed. |
| Fix: the code view stayed in front of Blockly | [editor_pane.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/editor_pane.ts) | Smoke test |
| A9.5 IntelliSense from a per-board catalog | [catalog/](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/): [catalog.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/catalog.ts) (the data), [cpp_text.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/cpp_text.ts) (declaration scan), [intellisense.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/intellisense.ts) (providers), [board_context.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/board_context.ts); [monaco_intellisense.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_intellisense.ts) connects them to Monaco | 180 texts in [ide_code_messages.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_code_messages.ts) and [nl.xlf](Blockly-for-Dwenguino/dashboards/xliff/nl.xlf); the generator script [extract_code_catalog.mjs](backend/compilation/scripts/extract_code_catalog.mjs). `cpp_completions.ts` removed. |
| A9.6 Compile errors as squiggles; "Line 8" in the Output jumps to the line | [compile_markers.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/compile_markers.ts), `startCompile` / `showCompileErrors` / `goToLine` in [editor_pane.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/editor_pane.ts) and [textual_editor.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/textual_editor.ts) | [explain_compile_errors.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/explain_compile_errors.ts) (`file`, `isSketchFile`), [render_compile_errors.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/render_compile_errors.ts) (clickable lines), [dwenguino_blockly.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js), `revealEditor` in [code_view.ts](Blockly-for-Dwenguino/dashboards/js/src/components/ide/code_view.ts) |
| A9.7 Monaco's own menus in the page language (Dutch is our own translation) | [monaco_language.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_language.ts), [nls/monaco_texts_nl.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/nls/monaco_texts_nl.ts) (the translations) | [monaco_loader.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/monaco_loader.ts); the generated [nls/monaco_messages_nl.ts](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/nls/monaco_messages_nl.ts), written by `npm run monaco-messages` ([monaco_messages.mjs](Blockly-for-Dwenguino/scripts/monaco_messages.mjs)) |

Tests: [tests/unit/…/textual_editor/](tests/unit/Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/), including [editor_pane.test.js](tests/unit/Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/editor_pane.test.js) and the real compile traces in [compile_traces.js](tests/unit/Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/compile_traces.js).

---

## Things that now need to be kept in step

These links between files did not exist before Part A, or matter more now:

- **A new frontend folder** needs an entry in [static_file_guard.ts](backend/middleware/static_file_guard.ts), or its files return 404.
- **A new IDE text:** add the id to [ide_messages.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_messages.ts),
  then run `npx lit-localize extract`, translate it in `xliff/`, and run `npx lit-localize build`. Commit the generated locales.
- **A changed block generator:** update the snapshots (`npm run test-frontend -- -u`) and review the diff.
- **A Monaco upgrade:** run `npm run monaco-messages`. A unit test fails until the Dutch table matches the new version.
- **A new board or library:** add it to the [catalog](Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/catalog.ts)
  (start from the output of [extract_code_catalog.mjs](backend/compilation/scripts/extract_code_catalog.mjs)) and give its entries texts in [ide_code_messages.ts](Blockly-for-Dwenguino/dashboards/js/src/localization/ide_code_messages.ts).
- **A new environment variable:** document it in [backend/.env.example](backend/.env.example).

## Known loose ends (found, not fixed)

- A program saved in text mode logs "Cannot read properties of null (reading 'name')" when it opens.
- `ScenarioNames.SPYROGRAPH` is `undefined` ([dwenguino_simulation.js](Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/dwenguino_simulation.js)).
- The serial monitor is a prebuilt, English-only file whose source is not in this repo.
- A7.1 (block files as ES modules) has not been started; there is no TTL on the logs yet (A6).
- `npm audit --omit=dev` still lists jQuery, `glob` and `source-map-js`.
