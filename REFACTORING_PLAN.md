# Refactoring Plan — Blockly-for-Dwenguino

*Final plan, December 2026. Based on an audit of the application code, the CI setup
([dwengovzw/ci_setup](https://github.com/dwengovzw/ci_setup)) and a read-only inspection of the production
server. It replaces the earlier 8-phase plan, which is still in git history.*

## Goal and ground rules

Turn a research prototype that is already in production into a tool that runs reliably and needs **as little of the
maintainer's time as possible**. One developer, part-time, working with coding agents.

1. **Do not rewrite.** The core works: blocks, the simulator, compilation, accounts and dashboards. Fix, automate,
   delete, and do one big upgrade (Blockly).
2. **Automate before you polish.** Each step should reduce recurring work: no manual builds, no manual dependency
   bumps, no surprise outages.
3. **Delete before you refactor.** Less code means less to maintain, secure and migrate.
4. **Keep tasks small enough for an agent.** Every task below fits in one PR with a clear *Done when*. Work on
   `develop`, merge to `unified` for production.
5. **Production runs during school hours.** Server changes happen only in scheduled maintenance windows (Part C).
   App deploys go through the pipeline as usual.

Effort estimates assume an agent does most of the typing and you review: **S** ≤ ½ day, **M** 1–3 days,
**L** 1–4 weeks part-time.

## Timeline

| When | Application (A) | CI (B) | Server (C) |
|------|-----------------|--------|------------|
| Dec 2026 | A1 security fixes, A2 deployability | — | **Window 1** (short evening slot): backups and disk |
| Jan 2027 | A3 delete dead weight, A4 tests | B1–B3 GitHub Actions, GHCR, Renovate | — |
| Feb–Mar 2027 | A5 compile service, A6 privacy | B4–B5 automatic staging, retire Jenkins | **Window 2** (school holiday, e.g. spring break): move to a new server |
| Spring–Summer 2027 | A7 Blockly v12 | — | Shut down the old server |
| Later, opportunistic | A8 UI refresh | — | — |

> ⚠️ The one exception to "application first": **Window 1 (backups) should be scheduled as soon as possible.**
> Today the only database backup is a single copy on the same disk as the database, and it is deleted before each
> new dump. The off-site backup container has never run successfully. Window 1 needs almost no downtime.

### Status (11 December 2026)

| Part | Status |
|------|--------|
| A1 Security fixes | ✅ Done, on `develop` and `unified`. Not yet deployed to production. |
| A2 Deployability | ✅ Done, on `develop` and `unified`. The dev site on the CI server runs the new image; production not yet deployed (runbook: `PRODUCTION_DEPLOY.md` in `ci_setup`). |
| A3 Dead weight | ✅ Done, on `develop` (merged 11 December). Dev build #177 passed and the dev site works at first glance; not yet on `unified` or production. |
| A4 Tests | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. |
| A5 Compile service | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. The worker (A5.4) is ready but no deployment uses it yet: that needs the compose files in `ci_setup`. |
| A6 Privacy | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. |
| A7 Blockly upgrade | ✅ Done, on `develop` (merged 11 December; Blockly **13**, not 12); not yet on `unified`. Follow-up A7.1 (block and generator files as ES modules) not started. |
| A8 UI refresh | ✅ Done (A8.1–A8.6) on branch `feat/a8-ui-refresh`; not yet merged into `develop`. The branch also holds a fix for two Blockly 13 API changes that `develop` lacks (commit `af4d2f7a`). |
| B1 | Partly done: `package-lock.json` is committed (A2). No GitHub Actions workflow yet. |
| B2–B5 | Not started. Bridge until B2, in place since 11 December: the Jenkinsfiles (`ci_setup`, `kiks-server-deploy`) build the image from this repo's Dockerfile and pass the env file at run time (Compose for development and staging, `env_file:` for production). The nginx proxy in front of Jenkins refuses webhook payloads over 1 MB (413), so a very large push (like A3's) does not start Dev build; start "Dev build trigger" by hand then. |
| C1, C2 | Not started; waiting for a maintenance window. |

Outside this plan: Dwenguino V3 (ESP32-S3) support, on `develop` and `unified`. The image also compiles for the V3, which makes it
4.5 GB instead of 2.5 GB.

---

# Part A — Application

## A1. Security fixes *(S–M, do first)*

All findings below were confirmed in the code.

> **Status:** done, on `develop` and `unified`; production not yet deployed. Deviations from the table:
> - **A1.2:** compiling stays anonymous, as in the IDE today, with per-IP rate limits.
> - **A1.7:** started as a deny-list; since A3, `backend/middleware/static_file_guard.ts` is an allow-list.
> - **A1.9:** one high advisory remains, a dompurify copy inside `monaco-editor`; the Monaco upgrade (0.55 → 0.58) is left for Renovate.
> - **A1.1:** set `COMPILE_UID`/`COMPILE_GID` in A2.1 so the compiler cannot read the `.env` files at all.

| # | Task | Where | Done when |
|---|------|-------|-----------|
| A1.1 | **Compile secret leak.** The compiler inherits the whole server environment, and `/var/environments` is mounted in the container, so `.incbin` can copy `.env` or `/proc/self/environ` into the downloaded binary. Pass a minimal `env` (PATH, HOME, ARDUINO_*) to `exec`. Reject `.incbin` and `#include` with absolute paths or `..`, as defence in depth. | `backend/controllers/util.controller.ts:23,151` | A test proves compiled output never contains a test secret; the compiler env has no app secrets |
| A1.2 | **Login required to compile, plus rate limiting.** `express-rate-limit` on `/utilities/*` (per IP and per user) and on `/logging/event`. *Check first:* is anonymous compiling used in classrooms? If so, keep it anonymous but rate-limited. | `backend/routes/utilities-router.ts`, `log` routes | A burst of 50 requests gets 429s |
| A1.3 | **Reflected XSS through `?xml=`.** Use `<%=` escaping; in JS contexts use JSON with `<` escaped. | `Blockly-for-Dwenguino/index.ejs:158`, `readonly.ejs:38,92` | A test request with `<img onerror>` renders inert |
| A1.4 | **Stored XSS through saved state.** Serialize `editorState` with `<`, `>`, `&` and U+2028 escaped. | `index.ejs:404`, `backend/routes/blockly-routes.ts:41` | A program containing `</script>` loads without running script |
| A1.5 | **OAuth: check the `state` nonce and stop open redirects.** Compare the nonce, then clear it; accept only `originalTarget` values that start with a single `/`. Add a `return` after every error response. | `backend/controllers/abstract.oauth.controller.ts:31-43,73`, `oauth.controller.ts:25` | Unit tests for a bad nonce and `//evil.com` |
| A1.6 | **Stop leaking secrets and personal data into logs.** Remove `console.log(req)`, the userinfo and profile dumps, `console.log(process.env)` and the axios interceptor. | `user.controller.ts:38`, `oauth.leerid.controller.ts:40`, `oauth.github.controller.ts:38`, `server.ts:137,174` | `grep` finds no logging of req, env or userinfo |
| A1.7 | **Serve only build output.** Replace `express.static(<whole frontend folder>)` with an allow-list: `dist`, `css`, `img`, `msg`, `tutorials`, and the Blockly files still needed until A7. | `backend/server.ts:166-171` | `/dwenguinoblockly/blockly/demos/…` and `*.ts` return 404 |
| A1.8 | **Small security fixes:** cast query params to strings before Mongo queries (`?uuid[$ne]=`); `git rm backend/security/cert.*`; remove or protect the test routes `/user/all` and `/user/student`; drop `/utilities/…environment`. | `saved_state.controller.ts:105,191`, routes | — |
| A1.9 | **Update vulnerable dependencies:** mongoose/mongodb, body-parser, compression, axios, dompurify, nodemailer, fast-xml-parser. Use plain `npm update` plus targeted bumps, **never** `npm audit fix --force`. | `package.json` | `npm audit --omit=dev` shows no critical or high |

Changing the JWT and cookie secrets after A1.1 is deployed is part of Window 2 (C2), because it logs everyone out.

## A2. Make the app deployable *(M)*

> **Status:** done, on `develop` and `unified`; production not yet deployed. Deviations from the list below:
> - **Web server user:** it still runs as root, so it can start the compiler as the unprivileged user `compiler` (`COMPILE_UID`). Running the web server itself as non-root comes with the separate compile container (A5.4).
> - **`COMPILE_TMP_DIR`:** dropped. The Dwenguino Makefile needs each compile's folder inside `backend/compilation`.
> - **Logger:** a small leveled logger (`LOG_LEVEL`) replaces `pino`, so no new dependency.
> - **`deploy/docker_deploy.sh`:** kept until Jenkins is retired (B5), because the current pipeline still uses it. The Jenkinsfiles no longer use it since 11 December; delete it in B5.
> - **Toolchains:** the image also installs the Dwenguino V3 toolchain (`dwengo:esp32`) with `deploy/install_compilation_toolchains.sh`. The image build needs the Adafruit and dwengo ESP32 board indexes to be reachable.
> - **Image size:** the final `chmod -R` on `backend/compilation` copies 362 MB into a second layer; use `COPY --chmod` or set the permissions in the build stage.

Goal: one image, configured only through environment variables, that starts the same way everywhere.

- **A2.1 Dockerfile in this repo (multi-stage).**
  - Build stage: `npm ci` plus `npm run build`.
  - Runtime stage: slim Node with the AVR and ARM toolchains, CMSIS, arduino-cli, and the `dwengo:nrf52` core **installed at build time** (today it is downloaded at every container start).
  - Runs as a non-root user.
  - Exclude `.env`, `.git`, `docs/`, tests and dev `node_modules` with a `.dockerignore`.
  - Replaces the Dockerfile the Jenkinsfile writes with `echo`, and replaces `deploy/docker_deploy.sh`.
- **A2.2 Configuration.**
  - `PORT` from env, instead of the hardcoded 12032.
  - Fail fast: `process.exit(1)` when the DB connection fails.
  - `ERASE_DATABASE_ON_SYNC` only when it equals `"true"`.
  - `trust proxy 1`.
  - Compile work directory from env (`COMPILE_TMP_DIR`, default `/tmp`) instead of the source tree.
  - Add a `.env.example` that documents every variable.
- **A2.3 Health and shutdown.** `GET /healthz` checks the DB ping; on SIGTERM, close the HTTP server and the DB.
- **A2.4 Logging.**
  - Stop printing every student event (`changedWorkspace`, `blocklyChange`, …) to stdout; that is most of the 729 MB log.
  - Stop printing full compiler command lines.
  - Use a small logger with levels (`pino`). Keep errors and one summary line per compile.
- **A2.5 Clean up the npm scripts.** `npm start` = `node backend/dist/backend/index.js`, without the ts-node loader or experimental flags. Delete `deploy/deploy.sh`.
- **A2.6 Fix the startup bugs** that leave requests hanging or send headers twice (`authJwt.ts:97`, the LeerID controller, the mock controller `res.send(401).send`, `putInfo`, `sendErrorMessage` with its broken `'binary'` encoding).

*Done when:* `docker build .` followed by `docker run --env-file x.env -p 12032:12032 img` gives a working IDE, with a healthy `/healthz`, that compiles for the Dwenguino and the Halberd.

## A3. Delete dead weight *(S–M, low risk, large payoff)*

Delete in small PRs and smoke-test the IDE after each one.

> **Status:** done, on `develop` since 11 December (one commit per group); not yet on `unified`. The dev site runs it; a first manual check found no problems. Deviations from the list below:
> - **Compressed Blockly:** the pages load `blockly_compressed.js` plus a small `goog_shim.js`, but still load the block and generator files one by one instead of `blocks_compressed.js`. Same files as before, so less risk; A7 replaces all of it.
> - **Also removed:** `jquery.contextMenu`, hopscotch and the old step-by-step tours (`DwenguinoIDE/tutorials`; nothing started a tour any more), `socialroboteditor.ejs` (no route), the unused log statistics handlers, 17 more npm packages nothing imports (among them `bcrypt`, so the image build no longer runs `npm rebuild`), and stray root files.
> - **Kept:** `debugjs` (until A7), the `@material/mwc-*` packages (the dashboards still use them), `ElementQueries`, `diff.js`, `exercise_templates/`.
> - **Static files (A1.7):** `/dwenguinoblockly` now serves only an allow-list.
> - **Undo button image:** 967 KB → 3 KB.
> - **Results:** source tree without the compilation toolchains 168 MB → 78 MB (7,777 → 1,188 files). IDE page 245 → 101 requests and 15.4 MB → 11.6 MB, so the page-weight target of half is not met: what remains is mostly the 5.4 MB simulator bundle, the 1.3 MB dashboards bundle and the 1.2 MB `debugjs` (A7/A8 work).
> - **Checked:** builds, all unit tests, and a headless Chrome run on the production build against an in-memory MongoDB: IDE, read-only view, dashboard page, the simulator, and identical Arduino and JavaScript code for all example programs before and after. Not checked: compiling for a real board, and the logged-in dashboards and portfolios.

- **Frontend libraries the source never uses:** `dropzone`, `matterjs`, `nerdamer`, `prettify`, `auto-complete`, `socket.io.js`; the duplicate `jquery-ui` tag (`index.ejs:287` and `:478`).
- **Unused pages and features:**
  - `admin.html` and `js/lib/admin` (31 MB).
  - The abandoned `editor/` shell, plus its `/editor` route and `backend/views/editor.ejs`.
  - Backup and old files (`*_backup.js`, `*_old.*`, `scenario/gripper/legacy`, `tsconfigold.json.txt`).
  - `img/glyphicons_free`, if nothing uses it.
- **Vendored Blockly extras:** `blockly/demos`, `blockly/tests`, and the Dart, Lua and PHP generators.
- **Switch to the compressed Blockly build** (`blockly_compressed.js` + `blocks_compressed.js`) instead of `blockly_uncompressed.js` + Closure. If that works, delete `closure-library/` (29 MB).
- **npm packages nothing uses:** `react`, `react-dom`, `tailwindcss`, `@material/web`, `i18next*`, `esm`, `babel-core` bridge, `babel-preset-env@0`, `bent`, `browser-sync-close-hook`, `debugjs` (only if A7 replaces it). The `@material/mwc-*` packages go too, once the dashboards use Vaadin only.
- **Backend dead code:** `verifySignUp.ts`, `stats-routes.ts`, the unused export functions, commented-out routes and middleware.
- **Docs:** move the gripper and kinematics design notes from the repo root into `documentation/`. Stop committing generated `docs/`.
- **Webpack:** `output.clean: true` (117 MB of stale chunks); in production, no 17 MB source map.

*Done when:* the IDE, the simulator, compiling, the dashboards and the portfolios all work. The repository source tree and the page weight should each be roughly half of today's.

## A4. Safety net: tests that protect what matters *(M)*

These tests let agents make changes without you checking every detail by hand.

> **Status:** done on branch `feat/a4-tests`, not yet merged. What runs now:
> - `npm run test-frontend`: 295 generator snapshots (A4.1) plus the unit tests and the social robot integration test.
> - `npm run test-backend`: route and compile tests against the TypeScript sources; `backend/dist` is not needed.
> - `npm run test-smoke`: the browser smoke test (A4.3); needs the builds.
>
> Deviations from the list below:
> - **A4.1:** there are no tutorials any more (removed in A3). Besides the example programs, every block in the scenario toolboxes and every other block with an Arduino generator is snapshotted on its own, so a changed generator shows up even if no example uses it. Blocks that cannot generate C++ today are snapshotted as such: the drawing robot blocks have no Arduino generator, and one typed-parameter block cannot be created.
> - **A4.2:** babel-jest instead of ts-jest (the setup already used it); this needed `isolatedModules` and `export type` in about 20 backend files. The class group, assignment and portfolio routes are only mounted with `NODE_ENV=development`, so their tests run in that mode and the production tests check that they answer 404. The Halberd and V3 compile tests take minutes and only run with `COMPILE_TESTS=all`.
> - **A4.3:** puppeteer instead of Playwright: it was already a dependency. Running it against the Docker image is part of B2.
> - **A4.4:** the sonar test was already fixed. The 2022 Puppeteer recordings could not start and were deleted, not archived.
>
> Found while writing the tests, not fixed:
> - The `delay` generator in `generators/arduino/dwenguino.js` is dead code: `base.js` loads later and overrides it.
> - The toolboxes `levels/lvl0.xml` to `lvl4.xml` are not used; `lvl2`–`lvl4` are not valid XML and `lvl0`–`lvl1` use block types that no longer exist.
> - arduino-cli prefers a dwengo platform in its data folder over the vendored one. The Docker image has none, but a developer machine with an old one compiles against that.

- **A4.1 Generator snapshot tests (highest value).**
  - For every example, tutorial and exercise `.xml` in the repo, load it headlessly and generate the C++.
  - Compare against a committed snapshot.
  - This fixes today's C++ output in place, so the A7 Blockly upgrade can be checked against it.
- **A4.2 Backend route tests with supertest:**
  - Auth required where expected.
  - Role checks.
  - Owner scoping for saved states and portfolios.
  - Compile happy path and error path, using the real toolchain inside the Docker image.
  - Make tests import from `backend/` source (ts-jest) instead of `backend/dist`.
  - Fix `testMatch` so the `*.test.js` files run.
- **A4.3 One Playwright smoke test:** open the IDE, place a block, run the simulator, compile. It runs against the Docker image in CI.
- **A4.4 Fix or delete tests:** fix the failing `dwenguino_board_simulation.test.js` (sonar rounding), delete `expect(5).toBe(5)`, and archive the 2022 Puppeteer recordings if they no longer run.

## A5. Compile service: performance and isolation *(M)*

At 46k compiler invocations a week, compiling is the scalability bottleneck and the biggest attack surface.

> **Status:** done, on `develop` (merged 11 December). Compiling now lives in `backend/compile/`
> (described in `backend/README.md`). The 14 example programs compile to byte-identical files for the
> Dwenguino and the Halberd before and after; V3 files differ only in the build time the ESP32 build embeds.
> Deviations from the list below:
> - **A5.1:** no `p-limit`: a small queue of our own, which also refuses compiles past `COMPILE_QUEUE_LIMIT`
>   ("the compiler is busy"). Toolchain programs now run without a shell. The timeout is 60 s, but 120 s for
>   the V3, whose cold compile takes about 25 s on a laptop. The Dwenguino signature is written in TypeScript
>   (`signature/package.sh` and `xxd` are gone).
> - **A5.2:** only successful compiles are cached. The cache is emptied when the process starts, so a new
>   image never serves programs built with the old toolchain. A program sent twice at the same time is built once.
> - **A5.3:** confirmed: the Makefile built the core and all 24 libraries (84 objects) for every compile, and
>   arduino-cli rebuilt the libraries. Instead of precompiling at image build time, build folders ("slots")
>   are kept between compiles, so only the first compile in a slot is cold. Same benefit, no extra build step,
>   and it works the same for make and arduino-cli. Example programs one after the other: Dwenguino 4 s → 0.6 s,
>   Halberd 7.5 s → 2.5 s, V3 23 s → 9 s each. A slot takes up to 95 MB (V3), at most `COMPILE_CONCURRENCY`
>   slots per board.
> - **A5.4:** `backend/compile_worker.ts`; an example compose file is in `deploy/compose.compile-worker.yml`.
>   Tested locally with the image: all three boards compile through the worker, and the smoke test passes.
>   In the worker, the file system is read-only except /tmp, there are no secrets, and there is no route to
>   the internet or the database. Its /tmp must allow exec: the V3 toolchain's esptool unpacks a Python
>   library there. Using the worker in staging and production means adding it to the compose files in `ci_setup`.

- **A5.1 Concurrency limit + queue in-process** (`p-limit`, N = CPU cores − 1). Kill the whole process group on
  timeout (`detached: true` + `process.kill(-pid)`). Lower the timeout from 180 s to 60 s.
- **A5.2 Cache by content hash.** Hash board + code → binary. A class uploading the same program compiles it once.
  Store the cache in an LRU folder on disk.
- **A5.3 Precompile the core and libraries.** The logs suggest libraries such as `LinxDwenguino` are recompiled on
  every request; *verify this in the Makefile first*. Build `core.a` and the library objects once, at image build time.
- **A5.4 (prepares C2)** Make the compiler callable as a separate small HTTP worker, from the same image with a
  different command. It runs **with no secrets, no network and a read-only toolchain**, plus CPU and memory limits.
  The web app calls it through `COMPILER_URL`. If that variable is unset, the app falls back to compiling
  in-process, so local development stays simple.

## A6. Privacy (GDPR, minors) *(S–M)*

> **Status:** done, on `develop` since 11 December; not yet on `unified`. Decisions and deviations from the list below:
> - **Export and deletion:** `GET /user/export` (a JSON file with the profile, programs, portfolios and their
>   items, class groups, teams and the user's logs) and `DELETE /user/account` (body `{"confirm": "DELETE"}`),
>   with a "Your data" section on the dashboard profile page. Deletion removes the user's programs, logs and own
>   portfolios, and the class groups they own alone (with those groups' assignments, teams and team portfolios).
>   In class groups they share with other teachers, they are only removed from the group.
> - **Logs:** deleted with the account. **No TTL yet** (decided 11 December); only the `timestamp` index, so a
>   TTL can be added later without a slow first scan.
> - **Indexes:** the unique index on `User{platform,userId}` cannot be built if duplicates already exist in a
>   database. The app keeps running, and logs an aggregate that lists the duplicates; remove them and restart.
> - **Analytics:** Google Analytics loads only after the visitor allows it (`analytics.ejs`). The choice can be
>   changed later via the cookie icon in the menu. The cookie texts were rewritten (the English ones were in
>   Dutch, and they described a Jenkins cookie the site does not set); languages that only had a copy of the
>   English block now fall back to English.
> - **Session:** `maxAge` is 24 hours, the same as the JWT. The cookie is `secure` when `COOKIE_SECURE=true`,
>   or by default when `NODE_ENV=production`.
>
> Found on the way, not fixed: `Portfolio.created`/`lastEdited` default to `new Date()` evaluated once at
> startup, so portfolios created without these fields get the server's start time; the example program
> `tests/integration/frontend/test_block_programs/leds_loop_test.xml` no longer compiles, because pin inputs
> accept only pin blocks since `ea5a3132`.

- **Account deletion and export:** endpoints, and a button in the dashboard, for a user to delete their account or export their data (profile, programs, portfolios).
- **Database housekeeping:** TTL index on `loggings` (for example 12 months; choose with the research and privacy owner); indexes on `User{platform,userId}` (unique), `uuid` fields and `loggings.timestamp`.
- **Analytics consent:** load Google Analytics only after consent (`index.ejs:5`).
- **Session lifetime:** set `maxAge` on the session cookie; `COOKIE_SECURE=true` in production.

## A7. Upgrade Blockly to v12 *(L, the single big investment)*

> **Status:** done, on `develop` since 11 December; not yet on `unified`. Decisions and deviations from the list below:
> - **Blockly 13.5, not 12.** Blockly 13 is the current major version, and the current colour and multiline-text
>   field plugins (`@blockly/field-colour`, `@blockly/field-multilineinput`) need it.
> - **A bridge instead of ES modules everywhere.** `DwenguinoIDE/js/src/blockly/blockly_global.js` imports
>   Blockly from npm, registers the two field plugins and sets `window.Blockly`; webpack builds it as a third
>   bundle (`webpack.blockly.cjs` → `DwenguinoIDE/js/dist/blockly/`, with Blockly's language files and media).
>   Dwengo's block and generator files are still loaded with `<script>` tags, and `goog_shim.js` stays because the
>   block files still call `goog.provide`. Turning them into ES modules is follow-up A7.1.
> - **Generators ported in place** (not one PR per file): `Blockly.Arduino['x']` → `Blockly.Arduino.forBlock['x']`
>   (same for JavaScript and Python), `variableDB_` → `nameDB_`, and the other renamed APIs. The `goog.*` lines are
>   gone from the generators. A missing input still generates an empty string, as in Blockly 3.
> - **Blocks:** mutators use `Blockly.icons.MutatorIcon`; variables use the workspace's variable map (Blockly 13
>   removed the workspace variable methods). The Functions category uses a Dwengo flyout that builds XML, because
>   Blockly 13's own flyout produces JSON state, which Dwengo's XML-only procedure blocks cannot read.
> - **Messages:** Blockly's own texts come from npm (`dist/blockly/msg/<lang>.js`; the IDE's `my` is Malay, so it
>   loads Blockly's `ms.js`). Dwengo's extra keys and category colours are in `DwenguinoIDE/msg/blockly_dwengo.js`.
> - **Local core patches (step 4):** neither is needed. Blockly 13 hides the Help item when a block has no help
>   URL (no Dwengo block has one), and its block menus no longer scroll.
> - **Event logging:** create/delete events no longer carry XML, so the IDE rebuilds the block XML for the log;
>   UI events are mapped to the old `{element, oldValue, newValue}` shape, so the logs keep the same format.
> - **Deleted:** everything in `Blockly-for-Dwenguino/blockly/` except `blocks/`, `generators/` and `LICENSE`
>   (11 MB → 0.8 MB), Blockly 3's media in `DwenguinoIDE/img/`, and the unused dashboard `blockly_editor.ts`.
>   `closure-library/` was already gone (A3).
> - **Checks:** the generator snapshots are identical except for two expected changes: `procedures_defreturn_typed_params`
>   can now be created (it threw in Blockly 3), and `math_change` prints a different test id (see below). The
>   smoke test passes. Also checked in the browser: all languages, loading programs, mutators, the Functions and
>   Variables categories, renaming a function and adding a parameter, and the read-only page.
> - **Not done:** step 5 with a real database dump (only the test programs in `tests/fixtures` and
>   `tests/integration` were loaded). Zelos, themes and keyboard navigation are now possible but not switched on
>   (A8). `debugjs` is still there.
>
> Found on the way, not fixed (they behave as before):
> - The Arduino generator for `math_change` prints the variable's id instead of its name. The block is in no toolbox.
> - The typed procedure blocks (`procedures_defreturn_typed*`) could not be created in Blockly 3 (an undefined
>   colour); they now work but have no Arduino code.
> - The Python generator's `init` passed variable objects where it needed ids, so Python output with variables was broken.
> - The `drawingrobot_color` block in the toolbox sets a field named `color` that the block does not have.

The biggest improvement in how the IDE looks and how students use it:
- Modern themes and the Zelos renderer.
- Keyboard navigation and accessibility plugins.
- About 60 MB of vendored code that you no longer maintain.

1. Prerequisite: the A4.1 snapshots are green.
2. Load Blockly from npm (ESM) through the webpack bundle instead of `<script>` tags.
3. **Port the generators mechanically, one file per PR, so agents can do it:**
   - About 103 block definitions, 54 Arduino, 135 JavaScript and the Python generator functions.
   - `Blockly.Arduino[...]` → `arduinoGenerator.forBlock[...]`.
   - `goog.*` → ES modules.
4. Re-apply or drop the local patches to `blockly/core` (see commits `5e10b7c6`, `60482dc5`).
5. Saved programs stay XML, which v12 still reads; check by loading a sample of saved states from a DB dump.
6. Delete `Blockly-for-Dwenguino/blockly/` and `closure-library/`.

*Done when:* all A4.1 snapshots are identical and the Playwright smoke test passes.

**Follow-up A7.1: turn the block and generator files into ES modules** *(M, mechanical, one folder per PR)*.
After A7 the IDE page still loads 55 files from `Blockly-for-Dwenguino/blockly/blocks/` and `generators/`
with `<script>` tags, in a fixed order, and `goog_shim.js` only exists so the block files can call `goog.provide`.
1. Per file: drop `goog.provide`/`goog.require`, `import * as Blockly from "blockly/core"` and the generator it
   extends, and export nothing (the files register blocks and generator functions as side effects).
2. Import them from the blockly bundle (`DwenguinoIDE/js/src/blockly/`) in the order the pages load them today, so
   `index.ejs`, `readonly.ejs` and the test loader `tests/unit/Blockly-for-Dwenguino/blockly/load_blockly.js` need
   only the bundle instead of the list.
3. Delete `goog_shim.js` and the script lists; remove `/blockly/blocks/` and `/blockly/generators/` from the static
   file allow-list.
4. Messages: the block files read `Blockly.Msg` and `DwenguinoBlocklyLanguageSettings` when they are defined, so the
   language files must still load first (or the blocks must read the texts lazily, through `%{BKY_...}`).

*Done when:* the snapshots are identical, the smoke test passes, and no page loads a file from `blockly/`.

**Optional, only if a strict CSP becomes important:** replace `debugjs` (unmaintained, needs `unsafe-eval`) with JS-Interpreter or a Web Worker runner.

## A8. UI refresh *(optional, opportunistic)*

Only for screens you are touching anyway:
- Replace Bootstrap modals and jQuery panels with Vaadin components inside Lit, which the dashboards already use.
- Rewrite common gcc errors into student-friendly messages; mapping the top 10 errors in the logs covers most cases.
- A tablet-friendly layout for the IDE.
- Move translations to `@lit/localize` + Blockly's own message files, *when* a screen moves to Lit.

> **Scope decided 11 December 2026:** do all of A8 now, not only opportunistically, and also: move *all*
> translations to `@lit/localize`, make the IDE scale to every screen size, use one UI framework, and make it
> look good. The framework is **Lit + Vaadin**: the dashboards already use it, and its bundle is already on the
> IDE page. Bootstrap (CSS and JS) and jQuery UI go. Steps, in order; the IDE keeps working after each one:
>
> | # | Step | Done when |
> |---|------|-----------|
> | A8.1 | **Friendly compile errors.** Map the common gcc errors to a short explanation per error, with the line; the raw compiler output stays one click away. Both in block mode (the error dialog) and text mode (the error log). | A wrong program shows "line 7: a `;` is missing" instead of only the raw output; unit tests for the mapping. |
> | A8.2 | **One look.** Design tokens (colours, spacing, radius, fonts) in one stylesheet for the IDE and the dashboards, the Vaadin Lumo theme set to Dwengo's colours, and a Blockly theme (Zelos renderer, Dwengo colours, readable fonts). | IDE and dashboards use the same tokens; Blockly uses the Dwengo theme. Snapshots unchanged (looks only). |
> | A8.3 | **IDE shell in Lit + Vaadin.** The header/toolbar (icon buttons with tooltips, board and language selects, the Blocks/Code switch) and one dialog component that replaces all Bootstrap modals (error, notification, save, file drop, cookies, social-robot component options). Then remove Bootstrap, jQuery UI and their CSS. | No page loads Bootstrap or jQuery UI; smoke test passes. |
> | A8.4 | **Layout for every screen size.** A CSS grid shell; a split pane with a drag handle (mouse and touch) instead of jQuery UI `resizable`; on narrow screens a Blocks/Simulator tab switch instead of side by side; touch targets of at least 44 px; the simulator scales to its pane. | Usable at 360 px (phone), 768 px and 1024 px (tablet) and on desktop; screenshots in the PR. |
> | A8.5 | **Keyboard navigation** in the Blockly workspace (Blockly's keyboard navigation), and keyboard-reachable toolbar and dialogs. | A program can be built and run without a mouse. |
> | A8.6 | **All translations in `@lit/localize`.** One lit-localize configuration for the IDE and the dashboards with all IDE languages; a one-off script converts `DwenguinoIDE/msg/*.js` into XLIFF and the `translate(...)` calls into `msg(...)` with the old keys as ids. Blockly's own texts stay in Blockly's message files. | `DwenguinoIDE/msg/` and `DwenguinoBlocklyLanguageSettings.translate` are gone; every language shows the same texts as before. |
>
> **How A8.6 was done:** the IDE's texts are `msg()` calls with the old keys as ids, in one catalog
> (`dashboards/js/src/localization/ide_messages.ts`); the legacy code reads them with `DwengoUI.t("a.b")`.
> Only the texts the code uses moved (432 of 861 ids; the tutorial and old login texts were unused). The block
> files did *not* have to become modules (A7.1 stays a separate step): the server renders the language into the
> page, which loads the locale's chunk with a `<script>` tag before the dashboards bundle, so the locale is active
> in microtasks before the first block script runs. A browser check compared every text in all 10 languages
> with the old page: all equal, except where the old page showed "No translation" (an English text missing from
> `fallback.js`); those now show the English text. `shared/constants/languages.ts` holds the language list for
> the backend and the frontend; `readonly.ejs` gets the texts from the small `ide_i18n.bundle.js`.
>
> **Other differences from the table:** A8.2 has no Lumo theme. Vaadin 25 runs on its base styles, and
> `DwenguinoIDE/css/dwengo-theme.css` sets their `--vaadin-*` properties; buttons inside other components'
> shadow roots get Dwengo's colours from `dashboards/js/src/styles/vaadin_theme.ts`. The Material web
> components (`@material/mwc-*`) also went: the dashboards now use only Vaadin.

## What we are deliberately **not** doing
- No new editor shell or framework rewrite. No microservices beyond the compile worker. No Kubernetes.
- No breaking up `DwenguinoBlockly` or moving everything to TypeScript just for neatness. Change those files only when a task requires it.
- No `strict: true` across the whole repo at once. Do enable `noImplicitAny` for `backend/` after A2.

---

# Part B — CI pipeline

Goal: retire Jenkins. Today it is a maintenance burden, and because it has the Docker socket and passwordless sudo,
anyone who gets into Jenkins controls the whole CI server. GitHub Actions is free for this public repository, and its
runners have enough RAM for the 5.5 GB frontend build.

| # | Task | Done when |
|---|------|-----------|
| B1 | **Workflow `ci.yml`.** First commit `package-lock.json`: it is gitignored today, so every build resolves different dependency versions. Then, on every push and PR: `npm ci`, backend and frontend build, unit tests, generator snapshots (A4.1). | PRs show green or red checks |
| B2 | **Workflow `image.yml`.** Build the A2.1 Dockerfile, run the Playwright smoke test (A4.3) against it, and push to **GHCR (private)**. Tags: `develop` → `:develop` + `:sha-<short>`; `unified` → `:prod` + `:sha-<short>` + `:YYYY.MM.DD`. Rebuild weekly so base-image security updates arrive automatically. | Every merge produces an image you can roll back to |
| B3 | **Renovate (or Dependabot).** Group updates weekly and auto-merge patch and minor dev-dependency updates when CI passes. Major updates come as PRs for review. | Dependency updates need no manual work |
| B4 | **Automatic staging deploy.** The staging/develop environment on the CI server follows `:develop` automatically (Watchtower watching only that container, or a deploy job over SSH). **Production is never updated automatically:** you set the tag or run `deploy.sh prod <tag>`. | Merging to `develop` updates staging within minutes |
| B5 | **Retire Jenkins.** Stop the Jenkins container. Remove `jenkins/`, `blockly_development/` and the Apache folders from `ci_setup`, and the `/staging/jenkins` proxy from nginx. `ci_setup` shrinks to compose files, `deploy.sh` and runbooks. | Jenkins no longer runs; no Docker Hub push with secrets inside |

After B2 the image never contains `.env`. Secrets are passed at runtime with `env_file` from `/var/environments`.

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
   - A free uptime monitor on `https://blockly.dwengo.org/healthz` (after A2.3) or `/`.
   - Disk and backup alerts: a small daily cron that emails or pings when disk use is over 85% or no backup file exists from today.

## C2. Window 2: move to a new server *(about 2–3 h, during a school holiday)*

Building a new VM is safer than upgrading 20.04 in place: the old server stays untouched as an instant rollback.

**Preparation, without downtime, days before:**
- New VM with Ubuntu 24.04, Docker, ufw (22, 80, 443), SSH keys only, unattended-upgrades with automatic reboot at night, swap of 2–4 GB.
- `ci_setup/docker-compose.production.yml` rewritten:
  - **`caddy`** as reverse proxy with automatic TLS. It replaces host Apache, the certbot snap and the letsencrypt containers.
  - **`app`**: `ghcr.io/dwengovzw/blockly:<tag>`, `env_file`, memory limit, non-root user, `healthcheck` on `/healthz`.
  - **`compiler`** (A5.4): no network except the internal one, no secrets, CPU and memory limits.
  - **`mongo:8`** with **authentication**, data in the **named volume** `mongo-data:/data/db`, memory limit.
  - **`backup`**: the nightly `mongodump` plus off-site copy from C1, now inside compose.
- New secrets in `/var/environments/prod.env`: JWT secret, cookie secret, Mongo user. Also new OAuth client secrets, and register the redirect URLs if they change.
- Restore last night's dump on the new server and click through the app via a temporary hostname. Check login, opening saved programs, compiling for both boards, and the dashboards.
- Lower the DNS TTL of `blockly.dwengo.org` to 5 minutes, at least a day ahead.

**The window itself:**
1. Put the old server in maintenance: stop the app container, or show a maintenance page from Apache.
2. Run a final `mongodump` on the old server, copy it, and `mongorestore` on the new one. A dump from 6.0 restores into 8.0.
3. Start the stack and run the smoke checklist (login, save, open, compile Dwenguino, compile Halberd, teacher dashboard).
4. Switch DNS. Caddy obtains the certificate.
5. **Rollback:** point DNS back to the old server and start its app container again. Any data written on the new server in between is lost, which is why this happens in a holiday.

**Afterwards:**
- Keep the old server shut down but intact for 2–4 weeks, then delete it.
- The new JWT secret logs everyone out once; mention that in an announcement.

## C3. Steady state

| Task | Frequency | Effort |
|------|-----------|--------|
| Review and merge Renovate PRs | weekly or biweekly | 15 min |
| Deploy to production (`deploy.sh prod <tag>`) | when you want | 5 min |
| Check that the backup and uptime alerts are quiet | automatic | 0 |
| Restore test of a backup | every 6 months | 30 min |
| Upgrade the OS / Mongo major version | every 2–3 years, in a holiday window | a few hours |

---

## How to work through this with agents
- Give an agent **one task ID per session** ("Do A1.3"), on a branch off `develop`; review the PR yourself.
- Each task ends with the narrowest build and test run and a short manual check, listed in the PR description.
- A1 and C1 are the only urgent items. Everything else can pause for weeks without risk.
