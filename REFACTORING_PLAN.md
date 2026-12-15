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
| Jan–Mar 2027 | A10 backend (A10.1–A10.4 first) | — | — |
| Spring–Summer 2027 | A7 Blockly v12 | — | Shut down the old server |
| Dec 2026–Jan 2027 | A11 projects and saving | — | — |
| From Dec 2026 | A12 simulator: A12.1 to A12.5 ✅ done (15 December), then the rest of the core (A12.6), the breadboard (A12.7–A12.9), the social robot (A12.10) and the gripper (A12.11) | — | — |
| Later, opportunistic | A8 UI refresh; A9 textual editor | — | — |

> ⚠️ The one exception to "application first": **Window 1 (backups) should be scheduled as soon as possible.**
> Today the only database backup is a single copy on the same disk as the database, and it is deleted before each
> new dump. The off-site backup container has never run successfully. Window 1 needs almost no downtime.

### Status (14 December 2026)

| Part | Status |
|------|--------|
| A1 Security fixes | ✅ Done, on `develop` and `unified`. Not yet deployed to production. |
| A2 Deployability | ✅ Done, on `develop` and `unified`. The dev site on the CI server runs the new image; production not yet deployed (runbook: `PRODUCTION_DEPLOY.md` in `ci_setup`). |
| A3 Dead weight | ✅ Done, on `develop` (merged 11 December). Dev build #177 passed and the dev site works at first glance; not yet on `unified` or production. |
| A4 Tests | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. |
| A5 Compile service | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. The worker (A5.4) is ready but no deployment uses it yet: that needs the compose files in `ci_setup`. |
| A6 Privacy | ✅ Done, on `develop` (merged 11 December); not yet on `unified`. |
| A7 Blockly upgrade | ✅ Done, on `develop` (merged 11 December; Blockly **13**, not 12); not yet on `unified`. Follow-up A7.1 (block and generator files as ES modules) not started. |
| A8 UI refresh | ✅ Done (A8.1–A8.6), on `develop` (merged 11 December); not yet on `unified`. The merge also brought a fix for two Blockly 13 API changes (commit `af4d2f7a`). |
| A9 Textual editor | Audited 11 December. A9.1 (a script injection through file names) ✅ done, on `develop` and `unified` (cherry-picked, commit `c823246b`); not yet deployed to production. A9.2 (Monaco upgraded and loaded only for the code view) ✅ done, on `develop`. A9.3 (one editor that follows its pane) ✅ done, on `develop`. A9.4 (the code view in Lit + Vaadin) ✅ done, on `develop`. A9.5 (IntelliSense from a board catalog) ✅ done, on `develop`. A9.6 (compile errors in the editor) ✅ done, on `develop`. A9.7 (Monaco's own texts in the IDE language) ✅ done, on `develop`. |
| A10 Backend | Analysed 12 December. A10.1 (settings) ✅ done, on `develop`. A10.2 (dead code) ✅ done, on `develop`. A10.4 (seed data) ✅ done, on `develop`. The request size limit (part of A10.6) was fixed separately the same day. A10.3 decided: keep class groups, assignments and portfolios; their access checks are finished, on `develop`, behind `CLASSROOM_FEATURES`. A10.5 (one way to handle a request) ✅ done, on `develop`. A10.6 (request bodies) ✅ done, on `develop`. A10.7 (one OAuth flow) ✅ done in code, on `develop`; logging in with all three providers still has to be tried on staging. A10.8 (event names) ✅ one list, on `develop`; whether logs carry the user is still the research team's decision, until then they stay anonymous. A10.9 (type checker) ✅ `noImplicitAny` on, on `develop`; `strict` is a later step. A10.10 (Express 5) ✅ done, on `develop`. A10.11 (server packages only in the image) ✅ done, on `develop`. The test logins on the dev site were fixed separately the same day (they follow `/oauth/platforms`). |
| A11 Projects and saving | Audited 13 December. A11.1 (save bugs that need no design choice) ✅ done, on `develop`. A11.2 (the project's name, status and menu in the header) ✅ done, on `develop`. A11.3 (one draft per window, kept 30 days) ✅ done, on `develop`. A11.4 (two windows on one project cannot overwrite each other unnoticed) ✅ done, on `develop`. A11.5 (scenario settings saved, the project as one file) ✅ done, on `develop`. **A11 is complete.** |
| A12 Simulator | Audited 14 December; the design decisions are taken (engine, time, boards, scenarios, breadboard, parts, gripper, order). A12.1 (the bugs that need no design choice) ✅ done, on `develop`; not yet on `unified`. The robot design that a page reload emptied no longer keeps `develop` from going to `unified`. A12.2 (the new runner, JS-Interpreter in place of `debugjs`, and the CSP without `'unsafe-eval'`) ✅ done, on `develop`. A12.3 (the board model: one pin table, the selected board simulated and drawn, notes) ✅ done, on `develop`. A12.4 (scenarios as modules: a registry, a scenario's code loaded when it is chosen, the plain board, the scenario document in the saved project) ✅ done, on `develop`. A12.5 (the simulator's UI: a controls bar and a scenario picker in Lit, the board picture that fills its pane and works by keyboard, an accessibility scan in the smoke test) ✅ done, on `develop`. A12.6 and later not started. |
| B1 | ✅ Done, on `develop`: `.github/workflows/ci.yml`. The first run on GitHub (13 December) passed in under 2 minutes. Not yet on `unified`. Jenkins is unchanged (see "Jenkins and GitHub Actions side by side" in Part B). |
| B2 | ✅ Done, on `develop`: `.github/workflows/image.yml`. The first run on GitHub (13 December) built the image, passed the smoke test with compiling and pushed `ghcr.io/dwengovzw/blockly:develop` (private) in 7 minutes. Not yet on `unified`, so no `:prod` image and no weekly rebuild yet. Open: a rule for removing old `:sha-` tags; and the layer cache: the first build with a changed `package-lock.json` (14 December) reused no layer at all, also not the unchanged system and toolchain layers (build 4 minutes instead of seconds, and the server downloads the whole image again). |
| B3 | ✅ Active since 14 December: `.github/dependabot.yml` is on `unified` (GitHub reads it only there) and on `develop`; the job in `ci.yml` merges the tooling updates. **The first round:** the tooling update (#254, 11 packages, only the lock file) passed CI, was merged by the job, and the job started the image build; the staging site ran it 10 minutes after the merge. The other updates were left open for review, as intended: the browser group, the server group and three major updates (one of them fails at `npm ci`). |
| B4 | **Running since 14 December.** The site `/staging/next/` on the CI server runs the `:develop` image from GHCR and follows it: cron runs `follow.sh` from `/opt/ci_setup/staging/` every two minutes. First start, the page through nginx, a rollback to an older `:sha-` tag and back, and a run by cron were checked on the server. **Seen on a push (a2ebd918):** the site ran the new image 90 seconds after the image run finished. Scripts and runbook: `ci_setup`, folder `staging/`. |
| B5 | Not started; waits for your confirmation that the new pipeline is stable. Bridge until B5, in place since 11 December: the Jenkinsfiles (`ci_setup`, `kiks-server-deploy`) build the image from this repo's Dockerfile and pass the env file at run time (Compose for development and staging, `env_file:` for production). The nginx proxy in front of Jenkins refuses webhook payloads over 1 MB (413), so a very large push (like A3's) does not start Dev build; start "Dev build trigger" by hand then. |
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
→ Decided 14 December: JS-Interpreter, as step A12.2.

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

## A9. Textual editor (Monaco) *(M–L; A9.1 first and soon)*

The code view (`DwenguinoIDE/js/src/textual_editor/`, about 900 lines plus 500 lines of example programs) was
left out of A8. It is still jQuery with inline styles, and the editor itself is barely configured.

> **Audit, 11 December 2026.** Done by reading the code and with a headless Chrome check at 1400, 1000 and 390 px
> on the dev build.
>
> **Security**
> - **Script injection through the file name (high; fixed in A9.1).** `editor_pane.ts` puts a tab's title into the page with
>   jQuery `.html()`. Titles come from `POST /openTextualProgram`, from saved programs and from uploaded files.
>   `/openTextualProgram` accepts a form from any site, without a login, and the CSP allows inline event handlers
>   (`scriptSrcAttr: 'unsafe-inline'`). A form on another site that posts the file name
>   `<img src=x onerror=…>` therefore runs script on the IDE's origin; the browser check confirmed it. The
>   SameSite=Strict session cookie does not stop this: the injected script's own requests are same-site, so it can
>   call the API as the logged-in user.
>
> **Layout**
> - `automaticLayout` is commented out and nothing calls `editor.layout()`, so an editor keeps the size it had
>   when it was created. At 1000 px it stays 699 px wide in a 500 px column and taller than its pane, and the serial
>   monitor is pushed partly off screen.
> - The code view sizes itself with `100vw` and `50vw` and absolute positioning instead of following its pane. At
>   390 px the editor, the Output pane and the serial monitor stand side by side, and the code column is 100 px wide.
> - Its colours are hard-coded (`layout_config.ts`, Monaco's `vs-dark`) instead of the A8.2 tokens.
> - Tabs are `<span>`s with click handlers: they can't be reached with the keyboard and have no roles, and the
>   close icon has no label. Renaming works only by double-click, and closing an unsaved tab uses `confirm()`.
>
> **Editor lifecycle**
> - Every tab creates its own Monaco editor. Closing a tab removes its DOM but never disposes the editor or its model.
> - Each switch from Blocks to Code opens another `blocks.cpp` tab if the generated code has changed. Tabs are
>   matched by identical code, so two different files with the same text also collapse into one tab.
> - `setCode`, `looseFocus` and `createDCmotorDependencyProposals` are unused or empty.
> - The copy fallback creates a `<dummy-text-area>` element, so it never copies.
>
> **IntelliSense**
> - There is one completion provider, a fixed list of 199 items ("many thanks to gpt for this"). Every item is
>   offered everywhere, whatever comes before the cursor.
> - The list has problems of its own:
>   - Methods are offered without their object (`write` 7 times, `begin` 5 times).
>   - It includes the private fields of `LiquidCrystal` (`_rs_pin`, …).
>   - `snippetCompletionProvider` is not a Monaco option.
>   - The documentation texts are English only.
> - **Missing:**
>   - The boards' own names: `LEDS`, `SW_N`…`SW_C`, `BUZZER` and `PRESSED`.
>   - Methods after a dot for objects the student declared: `Servo s; s.` should list Servo's methods.
>   - Signature help and hover.
> - The list is the same for all three boards, although the V3 (ESP32-S3) and the Halberd have other libraries.
> - Compile errors appear only as text in the Output pane. The editor shows no squiggles, and clicking an error
>   doesn't jump to its line, although A8.1 already parses the line numbers (`compile_errors/explain_compile_errors.ts`).
>
> **Build and loading**
> - `MonacoWebpackPlugin` runs with its defaults, so the build emits workers for TypeScript, CSS, HTML and JSON
>   (the TypeScript worker alone is 13 MB in the dev build) and 81 language chunks. The page uses only C++: the
>   check showed that the browser loads only the `cpp` chunk and `editor.worker.js`.
> - Monaco is in the main IDE bundle, so every visitor downloads it, including students who never open the code view.
> - Monaco 0.55.1 bundles a vulnerable `dompurify` (high, the one advisory A1.9 left). A1.9 left the upgrade
>   (now 0.58) to Renovate, which does not exist yet (B3).
>
> **Texts and tests**
> - "Output" and "No file selected" are hard-coded English.
> - The serial monitor is a prebuilt file (`dashboards/assets/js/serial-monitor.js`) whose source is not in this
>   repo, and it is English.
> - Monaco's own menus are English.
> - There are no tests for the code view.

| # | Step | Done when |
|---|------|-----------|
| A9.1 | ✅ **Fix the file-name injection** *(S, before B)*. Set tab titles with `textContent`, never `.html()`. In addition, `/openTextualProgram`, saved programs and the IDE keep only letters (any script), digits, spaces and `._-()` of a file name, at most 64 characters; if nothing is left, the name is `program.cpp` (`shared/constants/file_names.ts`). | The cross-site form post shows the name as text and runs nothing; unit tests for the route, the saved-state check and the tab header. |
| A9.2 | ✅ **Monaco current and smaller.** Upgrade `monaco-editor` (0.58 now) and its webpack plugin. If the plugin does not support the new version, use Monaco's own worker setup. Build only `cpp` and the features in use. Load Monaco with a dynamic `import()` the first time the code view opens, or when a program opens in text mode. | `npm audit` shows no Monaco/dompurify advisory; `dist` has one worker and no other language chunks; the IDE in blocks mode loads no Monaco code (bytes before and after in the PR); smoke test passes. |
| A9.3 | ✅ **One editor with a model per tab.** One Monaco editor, one text model per tab, and each tab's cursor and scroll position kept when switching. Models are disposed on close. The editor follows its container (a `ResizeObserver` calling `editor.layout()`, as Blockly does since A8.4), and `fixedOverflowWidgets` keeps suggestions from being clipped. Blocks → Code reuses `blocks.cpp` while the student hasn't changed it, otherwise opens `blocks (2).cpp`. Remove the dead code and the broken copy fallback (the clipboard API works on https in every supported browser). The saved-state schema stays the same. | Unit tests for opening, renaming, closing and saving tabs and for a save/load round trip; in the browser check the editor always has its pane's size. |
| A9.4 | ✅ **The code view in Lit + Vaadin, for every screen size.** A `dwengo-code-view` component with: a toolbar (copy, examples, font size − / +); file tabs (`vaadin-tabs`, keyboard-reachable, a labelled close button, rename in a text field, an unsaved marker); the editor; and below it an Output / Serial monitor panel (`vaadin-tabsheet`), resizable with the A8.4 split handle. Below 768 px the panel becomes a tab next to the editor, and Monaco drops the minimap and uses a larger font. A Monaco theme from the A8.2 tokens; the unsaved-tab question uses the A8.3 dialog. Document Monaco's Ctrl+M (Tab moves focus) next to the editor, so keyboard users are not trapped. All texts through `msg()`. | Usable at 360, 768 and 1024 px and on desktop (screenshots in the PR); the code view works with the keyboard alone; smoke test passes. |
| A9.5 | ✅ **IntelliSense from a board catalog.** A typed catalog per board: functions, constants, classes with their public methods, signatures and a one-line description. A script generates a first version once from the board's headers (`backend/compilation/hardware/dwengo/<arch>/`, `board_libraries/`, the Arduino core), then it is curated by hand. Descriptions go through `msg()`, English and Dutch first. Providers: completion (global names; after `x.` the methods of `x`'s class, found by a simple scan for declarations such as `Servo x;` plus the library objects such as `dwenguinoLCD`), signature help on `(` and `,`, and hover. Keep the snippets (setup/loop skeleton, control structures). The catalog follows the board selector. Replaces the 199-item list. | Unit tests for the declaration scan and the providers; after `Servo s;`, typing `s.` lists only Servo's methods; `SW_N` and `LEDS` are suggested; V3-only libraries appear only for the V3. |
| A9.6 | ✅ **Compile errors in the editor.** After a compile, turn the parsed errors (`explainCompileErrors`) into Monaco markers on the right tab: a squiggle on the line, with the student-friendly text on hover. Clicking an error in Output moves the cursor to its line. Markers clear at the next compile. Check that the line numbers match on all boards (arduino-cli adds `#line` directives when it preprocesses `.ino` files). | Unit tests for the mapping; a wrong program shows a squiggle on the right line for all three boards. |
| A9.7 | ✅ *Optional:* Monaco's own menus in the IDE language, for the languages Monaco has translations for, if the Monaco version in use supports loading them. | The editor's context menu is in Dutch on the Dutch page. |

Order: A9.1 first (done, 11 December). A9.2 and A9.3 come before A9.4, because the new component is built on
one editor that resizes. A9.5 and A9.6 are independent of A9.4.

> **How A9.2 was done (11 December):**
> - **Monaco 0.58 without the webpack plugin.** Since 0.56 Monaco has its own entry points:
>   `textual_editor/monaco_setup.ts` imports `monaco-editor/editor`, the features the code view uses
>   (`monaco-editor/features/<name>/register`) and only the C++ language. Its one worker comes from
>   `new Worker(new URL(...))`, which webpack bundles by itself. `monaco-editor-webpack-plugin` is gone.
>   - In 0.58, `features/suggest/register` leaves out the suggestion list itself, so `monaco_setup.ts` imports
>     `suggestController` directly.
>   - Monaco's own fallback worker URL makes webpack copy one inert 544-byte file into `dist`. Nothing loads it, and
>     switching webpack's URL handling off for Monaco would put the build machine's paths into the bundle.
> - **Loaded when needed.** `monaco_loader.ts` imports `monaco_setup.ts` with `import()`. `TextualEditor.show()`
>   runs it the first time the code view is shown; a tab gets its editor when it is first selected, and until then
>   it only keeps its code. Saving now keeps the code of tabs that were never shown (before, `getCode()` of a tab
>   without an editor returned an empty string). The completion list moved unchanged to `cpp_completions.ts`.
> - **`dompurify`:** Monaco 0.58 still pins 3.4.17, which the advisory covers, so an npm `overrides` entry gives
>   Monaco the project's own `dompurify` (3.5.1). `npm audit --omit=dev` no longer lists it.
> - **Numbers (production build, measured in Chrome):**
>
>   | | Before | After |
>   |---|---|---|
>   | IDE in block mode, transferred (unpacked) | 1.36 MB (5.4 MB) | 0.32 MB (1.26 MB) |
>   | Opening the code view adds | 4 KB plus the worker | 1.0 MB (4.0 MB), worker included |
>   | JS files the IDE build emits | 98 (23.7 MB) | 7 (5.5 MB) |
>   | IDE build time | 66 s | 24 s |
>
>   The worker now starts only when a feature needs it, for example the highlighting of look-alike Unicode
>   letters. Before, it always started, probably for clickable links, a feature the code view leaves out.
> - **Tests:** a smoke test checks that block mode loads no Monaco code and that the code view shows the
>   blocks' C++ (it fails on the old build); a unit test checks when tabs get their editor.
> - **Found on the way, not fixed:**
>   - A program saved in text mode logs an error when it opens. `loadState` switches to the code view, which
>     saves before `loadState` has set the scenario (`getCurrentScenario()` is still null). It was like this before A9.2.
>   - `npm audit --omit=dev` still lists jQuery (≤ 3.4.1, moderate), `glob` and `source-map-js` (high), which are
>     unrelated to the editor.

> **How A9.3 was done (11 December):**
> - **One editor.** `EditorPane` creates one Monaco editor (`automaticLayout`, `fixedOverflowWidgets`) in a box
>   that gets its size from the layout, not from the editor, so the editor follows the pane both ways. Each
>   `TabInfo` has a text model, created when the tab is first shown, and keeps its cursor and scroll position
>   (`saveViewState`/`restoreViewState`). Closing a tab disposes its model.
> - **Blocks → Code:** `EditorPane.openGeneratedCode` reuses the tab with generated code while the student has not
>   changed it, and otherwise opens `blocks (2).cpp`, … Saved programs do not record which tab was generated
>   (the schema is unchanged), so after loading, `loadState` marks the tabs whose code equals what the blocks
>   generate.
> - **Fixed on the way:** `openTab` matched tabs on code alone, so two files with the same text became one tab; it
>   now matches title and code (the same example or file opened twice is still one tab). `closeTabs` forgot every
>   tab, even the unsaved ones the student chose to keep. Copying showed no confirmation, because
>   `#notification-copy` did not exist; the code view's toolbar now has a `role="status"` line. The broken copy
>   fallback, `looseFocus`, `setTabId`, `setEditorContainerId` and the per-tab editor containers are gone.
> - The root `tsconfig.json` (used only by the editor's type checking) now resolves modules like webpack
>   (`"moduleResolution": "bundler"`), so `monaco-editor/editor` has types there.
> - **Checks:** unit tests for opening, renaming, closing (with the question), view state, generated code, unsaved
>   state, and a save/load round trip. In the browser, with live window resizes from 1400 to 1000 to 390 px and
>   back, the editor always has exactly its box's size and stays inside the window (before: 699 px wide in a
>   500 px column). At 390 px the code column is still only half the screen: that is A9.4.
> - **Found on the way, not fixed:** `ScenarioNames.SPYROGRAPH` in `simulation/dwenguino_simulation.js` reads
>   `SCENARIO.SPYROGRAPH`, but the key is `spyrograph`, so it is `undefined`. The IDE then warns "Scenario
>   'undefined' not found" and falls back to the spyrograph, and states saved with that default have no scenario.

> **How A9.4 was done (11 December):**
> - **`dwengo-code-view`** (`dashboards/js/src/components/ide/code_view.ts`) draws the toolbar, the file tabs and
>   the panels; the IDE keeps the files and the editor. `EditorPane` sets the element's `files` and `selected`
>   and acts on its events (`file-select`, `file-close`, `file-rename`, `file-new`, `copy-code`,
>   `example-open`, `editor-settings-changed`); `code_view_element.ts` describes that interface on the IDE side.
>   The editor, the Output and the serial monitor stay in the light DOM (slots), because Monaco puts its styles
>   in the page's `<head>`.
> - **Toolbar:** new file, rename, copy, examples, smaller / larger text (kept in `localStorage`) and keyboard
>   shortcuts. Copying shows a status message over the editor.
> - **File tabs:** `vaadin-tabs`; the arrow keys move between tabs and Enter selects one. F2 renames, Delete closes.
>   Each tab has a labelled close button (`tabindex="-1"`, because a control inside a tab can't be in the tab
>   order) and a dot for unsaved changes. Renaming uses a dialog with a text field. Closing an unsaved file asks
>   with the A8.3 dialog instead of `confirm()`.
> - **Panel:** Output and Serial monitor under the editor, with a handle between them. The A8.4 handle is now
>   its own element, `dwengo-split-handle` (both orientations), used by `dwengo-ide-layout` and the code view.
>   Below 768 px, Code, Output and Serial monitor are tabs over the whole view; the editor then has no minimap
>   and a 16 px font (14 px otherwise). A compile error brings the Output into view.
> - **Deviations from the plan:** the panel uses `vaadin-tabs` with its own panels instead of `vaadin-tabsheet`,
>   which isn't installed and would put the panels in its own shadow DOM, where Monaco can't run. The Examples menu
>   is a small menu button of its own (WAI-ARIA pattern). `vaadin-menu-bar` would be a new dependency, and npm
>   would install it with newer versions of the shared Vaadin packages than the 25.0.3 in use.
> - **Theme:** `monaco_theme.ts` defines `dwengo-dark` from the tokens: `--dwengo-code-bg` and `--dwengo-code-text`,
>   green keywords, cursor and current line number, and comments in `--dwengo-text-disabled`. The Output uses the
>   same colours, with errors and warnings in colours that have at least 4.5:1 contrast. `layout_config.ts`
>   and the old menu and tooltip CSS are removed.
> - **Keyboard:** the keyboard button lists the shortcuts, starting with Ctrl+M (Ctrl+Shift+M on a Mac), which
>   lets Tab leave the editor. The editor's accessible name says the same.
> - **Texts:** `msg()` in the component, `DwengoUI.t()` for the editor's label and the empty Output. All are in Dutch;
>   the other languages show English until they are translated (as for the A8 texts).
> - **Fixed on the way:** `TabInfo.setSaved` told its listeners before it changed its state, so they read the old
>   state. An example name like `constructor` matched an object property. Downloads in text mode without a file
>   are called `program.cpp` (was "No file selected").
> - **Checks:**
>   - Unit tests (24) cover the view's files and events, the editor settings, the theme, the Output and the toolbar.
>   - The smoke test checks that `blocks.cpp` is shown as the selected tab.
>   - In the browser (Dutch page) at 1440×900, 1024×768, 768×1024 and 360×740: the editor fills its box (within
>     1 px of rounding) and the page never scrolls sideways.
>   - With the keyboard alone: Tab reaches the file tab, the seven tool buttons and the editor, and Ctrl+M then
>     Tab leaves the editor. The arrows, F2 (rename, with the name cleaned) and Delete (asks; Escape keeps the
>     file) work on the tabs, and the arrows, Enter and Escape in the Examples menu.
>   - Dragging the panel handle resizes the editor and is remembered.
>   - The IDE's own handle still works with the mouse and the keys, is remembered after a reload, and is hidden
>     on narrow screens.
>   - Cost: the dashboards bundle grows by 20 KB (4.4 KB gzipped).
> - **Not done:** the serial monitor is still the prebuilt, English element (its source is not in this repo).

> **How A9.5 was done (12 December):**
> - **The catalog** (`textual_editor/catalog/catalog.ts`, types in `types.ts`): functions with their overloads,
>   constants, classes (constructors, public methods, base class, header) and the library objects (`Serial`,
>   `dwenguinoLCD`, `Wire`, `EEPROM`, `WiFi`). An entry or a method can list the boards that have it. Classes that
>   students only reach through an object (`HardwareSerial`, `BufferedLCD`, ...) are marked internal, so they are
>   not suggested as types. Signatures use readable parameter names. The snippets of the old list are kept.
> - **The script** `backend/compilation/scripts/extract_code_catalog.mjs` lists what each board's headers declare
>   (core, variant and the bundled libraries), as text or JSON. It was used once for the first version; run it
>   again after adding a board or a library, and compare by hand. It misses names that are only macros, such as
>   `Serial` on the V3 and the Halberd.
> - **Reading the program** (`catalog/cpp_text.ts`): no parser, a few scans. Comments and strings are blanked
>   first. Declarations such as `Servo s;`, `Servo a, b;`, `NewPing sonar(...);` and `DCMotor m[2];` give each
>   variable its class; parameter lists don't count, because a declaration must end with `;`. Also: `x.` or
>   `x->` before the cursor, and the call the cursor is in, with the argument it is at.
> - **Providers** (`catalog/intellisense.ts`, without Monaco; `monaco_intellisense.ts` connects it):
>   - Completion: after `x.`, only the methods of `x`'s class, base classes included, and nothing when the
>     class is unknown. Otherwise functions, constants, classes, objects, the board's pins (their C++ names, with
>     what each pin can do), keywords and snippets. After `#include <`, the board's headers. Nothing inside
>     comments and strings.
>   - Signature help on `(` and `,`: overloads, the active parameter, and constructors for `NewPing sonar(`.
>   - Hover: the signatures as C++ and the description; for `s.write`, the method of `s`'s class.
> - **The board:** each request reads the board from `DwenguinoPins` (`catalog/board_context.ts`).
>   `setCurrentBoard` already passes the selected board there, so the IDE code needed no change.
> - **Texts:** 180 descriptions in `dashboards/js/src/localization/ide_code_messages.ts` (ids `code.<name>` and
>   `code.<Class>.<method>`), part of `IDE_MESSAGES`, in English and Dutch.
> - **Removed:** `cpp_completions.ts`. Its `LiquidCrystal`, `SPIClass`, `SoftwareSerial` and `dht` entries are
>   not in the catalog; add a class there if students need one.
> - **Checks:**
>   - Unit tests (50): the scans, the providers per board, the Monaco side with a fake Monaco, and the catalog
>     itself (every entry has a text; bases and objects name existing classes).
>   - In the browser (Dutch page): after `Servo s;`, `s.` lists Servo's six methods. Parameter hints show while
>     typing `tone(` and `s.write(`, and close after leaving the call. `SW_` lists the five buttons and `LED`
>     includes `LEDS`. `WiFi` appears only after switching the board selector to the V3. Nothing is suggested in
>     a comment. Hovering `delay` shows its signature and Dutch description.
>   - Cost: the lazily loaded Monaco chunk (dev build) is 79 KB; the main bundles are unchanged.

> **How A9.6 was done (12 December):**
> - **Line numbers:** a program with three errors was compiled on all three boards. The Dwenguino (make, file
>   `sketch.cpp`) and the V3 and Halberd (arduino-cli, `sketch-<slot>.ino`) all report the lines as the student
>   wrote them: arduino-cli's `#line` directives point back to the `.ino`. The three traces are a test fixture
>   (`tests/unit/.../textual_editor/compile_traces.js`).
> - **Which file:** `explainCompileErrors` now also gives the file the compiler names, and `isSketchFile` tells
>   the program from a library's header. Only errors in the program get a marker or a clickable line; the others,
>   and linker errors, stay in the Output.
> - **Markers** (`textual_editor/compile_markers.ts`, without Monaco): one per error, under the word at the
>   compiler's column. The older gcc of the Dwenguino points at the brackets after a name, so then the name is
>   marked. The message is the student text with the compiler's own words below it. A missing `;` is marked
>   where the compiler reports it (the next line), because the explanation says to look at the line before.
> - **The right tab:** a compile in text mode calls `startCompile(code)`. It clears every tab's markers and
>   remembers the selected tab if that tab holds the compiled code (the IDE's empty program does not). The
>   markers go on that tab even if the student has selected another tab in the meantime. Monaco moves them
>   along with later edits.
> - **Output:** with a handler (the code view only), "Line 8" is a button. It selects the compiled tab, puts the
>   cursor on that line and column and gives the editor the focus; on a narrow view it switches to Code first
>   (`revealEditor` on `dwengo-code-view`). The dialog in block mode keeps plain line numbers.
> - **Checks:**
>   - Unit tests (21 new): the mapping for the three real traces, the ranges, the buttons, and the pane (right
>     tab, cleared at the next compile, no markers for other code, going to a line, a closed tab).
>   - In the browser (Dutch page), for each board: compiling the wrong program from the IDE puts squiggles on
>     lines 8, 10 and 14. "Regel 14" in the Output puts the cursor on line 14 with the focus in the editor.
>     Hovering shows the Dutch explanation and the compiler's words. Compiling a correct program removes the
>     squiggles.
> - **Left for A9.7:** the bar under a marker's hover ("View Problem", "No quick fixes available") is Monaco's
>   own English text.

> **How A9.7 was done (12 December):**
> - **How Monaco 0.58 translates:** its code looks texts up by number (`localize(872, "Cut")`) in a global table,
>   when that code runs; a missing number falls back to the English text. `monaco-editor/nls/lang/<lang>` sets the
>   table. So `loadMonaco()` first sets the table for the page language (`monaco_language.ts`), then loads
>   Monaco. Each language is a chunk of its own, loaded only on that language's page; it never stops Monaco from
>   loading (English then).
> - **Monaco's own translations** cover fr, de, es, it and pl of the IDE's languages (140 to 160 KB each,
>   uncompressed).
> - **Deviation: Dutch is ours.** Monaco has no Dutch, but the done criterion asks for a Dutch context menu, and
>   Dutch is the IDE's default language. `textual_editor/nls/monaco_texts_nl.ts` translates the 63 texts students
>   see: the context menu, find and replace, go to line, the suggestion list, the hover of a compile error (A9.6),
>   folding and the Ctrl+M messages. Keys are Monaco's English texts. `npm run monaco-messages`
>   (`Blockly-for-Dwenguino/scripts/monaco_messages.mjs`) finds their numbers in the installed Monaco and writes
>   `monaco_messages_nl.ts` (89 numbers, 4 KB). A unit test fails when that file is out of date or a text is no
>   longer in Monaco, so a Monaco upgrade can't silently break it.
> - **Other languages** (el, ar, Malay) stay English: Monaco has no translation for them.
> - **Checks:**
>   - Unit tests (10): which language loads what, the Dutch table against the installed Monaco (up to date, every
>     text found, placeholders kept), and the order (the texts before Monaco).
>   - In the browser, each page in a fresh profile: the context menu reads "Alle voorkomens wijzigen, Knippen,
>     Kopiëren, Plakken" on the Dutch page and "Modifier toutes les occurrences, Couper, Copier, Coller" on the
>     French one. Find says "Geen resultaten" / "Aucun résultat". English and Greek stay English. No page errors.

## A10. Backend *(M–L; one task per PR, in the order below)*

> **Status:** analysed 12 December 2026. Separately, the test logins on the dev site were fixed the same day: the
> login menu now shows them when the backend offers the `test` platform (`/oauth/platforms`), not only in a
> development webpack build, which the Docker image never makes.
>
> **A10.1 done** (on `develop`). Settings live in `backend/config/settings.ts`; `config/check_settings.ts`,
> imported first by `index.ts`, logs the problems and exits. Deviations from the task:
> - **Not in `config/`:** the compile settings (`backend/compile/`, `compile_guard.ts`, `compile_worker.ts`) and
>   `LOG_LEVEL` (`utils/logger.ts`). The compile worker uses them and runs without the web app's settings and
>   secrets. Each is read in one function there.
> - **`NODE_ENV` still picks the defaults**, in `settings.ts` only. `development` turns on test logins, mock data
>   and the class groups and portfolios (`CLASSROOM_FEATURES`, renamed from `UNFINISHED_ROUTES` in A10.3). `production` turns on HSTS and secure cookies, blocks the source maps, and refuses
>   test logins and mock data. The security headers are on everywhere unless `SECURITY_HEADERS=false`.
>   `TRUST_PROXY_HOPS` defaults to 1 everywhere.
> - **Production behaves as before.** The dev site gains the CSP and the other security headers, without HSTS, and
>   trusts one proxy hop (nginx).
> - **Not done here:** renaming the secrets in the env files on the servers (`*_OAUTH_CLIENT_SECRET`). Until then
>   the app logs a warning at start-up.
>
> **A10.2 done** (on `develop`). Removed:
> - `GET /user/`, `POST /lang` with `setLanguage` and the IDE's two calls to it, and `getLogItem`.
> - The `bin` entry.
> - The unused packages, plus four more no code imports: `open-cli`, `@types/uuid4`, `@types/validator` and
>   `@types/morgan`. 87 packages left the lockfile, and no remaining package changed version.
> - `options` and `sslPort` in `server.ts` were already removed in A10.1.
> - The four backend `@types/*` packages are now `devDependencies`.
>
> **A10.4 done** (on `develop`).
> - The eight test users are only created when they are missing. Existing users are never changed, so a tester's
>   profile and accepted terms stay.
> - The demo data is only created together with all the users. On a database that already has some test users,
>   it would belong to no one or be there twice.
> - `npm run seed` (`backend/seed.ts`) does the same on its own, and is refused in production.
> - Fixed on the way: two assignment saves were not awaited, the class groups had no creation date ("Invalid
>   Date"), and errors were swallowed. A seed failure is now logged, and the app still starts.
> - Checked: two restarts and a seed on one database leave the same documents, and the test login works each time.
> - The dev site's database may still hold the duplicates and orphan portfolios that earlier starts left behind.
>   They do no harm; remove them by hand if they get in the way.
>
> **A10.3 decided and done** (on `develop`). Decision (12 December): **keep** class groups, assignments and
> portfolios, and finish them. Done:
> - **Access checks.** Every uuid in a request is checked against the logged-in user.
>   - One rule for portfolios (`queries/portfolio_access.ts`): the owner, the users it is shared with, the
>     student team, and the teachers of the team's class group.
>   - An item is saved or deleted only through the portfolio that holds it. Children from another portfolio are
>     not linked. Only the editable fields are copied from the request.
>   - An assignment is changed only in its own class group. Its teams hold only students of that class, and only
>     the assignment's own teams are reused.
>   - A shared program opens for everyone who can open its portfolio. Before, this never worked: ObjectIds were
>     compared as objects, and the aggregation was passed a string.
>   - `/user/publicInfo` gives a name only to users who share a class group or a team.
>   - Populated users show only their name and uuid.
>   - Class group codes come from `crypto.randomInt`.
> - **Built:** `GET /classgroup/students/:uuid` and `GET /classgroup/pending/:uuid`.
> - **Removed:** `POST /portfolio/filter`. No screen used it, and it listed every portfolio to any logged-in user.
> - **Fixed:**
>   - Unawaited saves.
>   - A crash (500) for every unknown uuid; these now answer 404.
>   - The delete hooks of assignments and teams: a team's portfolio with items now really goes to its students.
>   - Deleting a class group now deletes its assignments.
> - **Switch:** `CLASSROOM_FEATURES` (was `UNFINISHED_ROUTES`) mounts the routes and shows the dashboard menu
>   items. It defaults to on in development and off elsewhere. Production behaves as before until it is turned
>   on there.
> - **Tests:** `tests/unit/backend/routes/classroom.test.ts` has route tests per role. They replace the mock test
>   of the assignment controller.

> **A10.5 done** (on `develop`).
> - `requireUser` (`middleware/authJwt.ts`) loads the user once into a typed `req.user` (`backend/types/express.d.ts`).
>   `roleCheck` and the controllers use it.
> - `middleware/errors.ts`:
>   - `HttpError` and its helpers `badRequest`, `notLoggedIn`, `forbidden` and `notFound`.
>   - `asyncHandler`.
>   - The error handler at the end of `server.ts`. It always answers `{message}` as JSON: 400 for invalid input
>     (also invalid JSON and Mongoose cast and validation errors), 413 for too large, 500 for faults (logged).
> - The controllers throw instead of catching. Every `save()` is awaited, and status codes follow the task.
> - **Kept for the IDE:** the compile error as a 200 with `error.log`, the 302 with `redirectUrl` after the first
>   save, and the 204 for an update of a deleted program.
> - `processStartBlocks` became `renderIdePage` in `utils/ide_page.ts`. `/savedstates/open` now also passes the
>   language.
> - The compile routes are one loop over the boards.
> - The logout redirect for a visitor without a login now uses `SERVER_URL`, so it also works under a path such
>   as `/staging/develop`.
> - **Still calling `User.findOne` by platform and userId:** only the OAuth controllers, at login. They are A10.7.

> **A10.6 done** (on `develop`).
> - `zod` (already in the lockfile through puppeteer) is now a direct dependency.
> - `backend/validation/schemas.ts` has one schema per route with a body. The types come from `shared/` (views,
>   item types).
> - `validateBody()` replaces `req.body` with the checked body, so fields a schema does not name never reach a
>   document. A body that does not fit gets 400 `Invalid request. <field>: <problem>`.
> - `tests/unit/backend/routes/validation.test.ts` walks the app's routes and fails when a POST or PUT route
>   has no schema. It also sends a bad body to each route.
> - **Not here:** the compile routes. `compile_guard.ts` checks their code and answers with the `error.log` the
>   IDE expects.
> - **Size:** the body limit is `BODY_LIMIT_KB` (2 MB, see below). An event's `data` may hold 256 kB (the A10.8
>   size limit).
> - Checked in the browser: the IDE's events, both kinds of save and the profile form pass.

> **A10.7 done in code** (on `develop`).
> - `AbstractOAuthController` does the whole flow with async/await and Node's `fetch`: the authorize redirect
>   with the nonce, the code exchange, the user info, then sign-in.
> - Each provider is left with its settings, how it reads its user info, and its logout.
> - `axios`, `octokit` and `config/oauth.config.ts` are gone (36 packages left the lockfile).
> - Client secrets go in the token request's body, never in a URL. GitHub's used to be in the URL.
> - Requests to a provider time out after 10 s. A failed step logs only the step and the status, never the
>   provider's answer.
> - Two first logins at the same moment no longer fail on the unique index.
> - GitHub: the user info URL is its REST API (`GITHUB_OAUTH_USERINFO_URL` can override it). A GitHub user
>   without a public name gets their login as first name.
> - **ACM user info URL: not settled.** It is still LeerID's unless `ACM_OAUTH_USERINFO_URL` is set, because
>   that is what has worked so far. Check with the ACM documentation or on staging whether ACM has its own.
> - Tests: `tests/unit/backend/routes/oauth_providers.test.ts`, per provider through the real routes, with a
>   mocked token and user info endpoint.
> - **Still to do:** log in with GitHub, LeerID and ACM on staging. That needs the real client ids and secrets,
>   which only the servers have.

> **A10.8: the event list done, the decision open** (on `develop`).
> - The event names are in one list, `shared/constants/event_names.ts` (`EVENT_NAMES`, `isEventName()`). The IDE's
>   `logging/event_names.js` re-exports it; the backend's `eventBody` schema accepts only those names.
>   `utils/validator.ts` and `utils/event_names.ts` are gone.
> - The size of `data` (256 kB) was limited in A10.6.
> - **Anonymous or not: still for the research team.** `/logging/event` has never read the session, so `userId`
>   was never set on new logs. It stays that way: the controller no longer pretends otherwise. The `userId` field
>   and its index stay in the model, because older logs may have it and the data export and account deletion
>   (A6) look for it. If the team chooses logs with the user, the route needs `checkIfUserIsLoggedIn`-style
>   session reading and the A6 privacy texts need checking; if it chooses anonymous, the field and those texts
>   can go.

> **A10.9 done** (on `develop`).
> - `backend/tsconfig.json`: `lib` ES2023, `types: ["node"]` (no more jQuery types), `noImplicitAny: true`. `tsc -p
>   backend` passes. `strict` stays off: turning it on folder by folder is a later step.
> - Handlers take Express's `Request` and `Response`; `req.user` is typed since A10.5. The OAuth state has a type
>   (with its nonce), the controller map is `Record<string, AbstractOAuthController>`, and `PLATFORMS` has an index
>   signature, so the casts for the test platform are gone. `@types/jsonwebtoken` is added.
> - `uuid` is replaced by `crypto.randomUUID()` and removed from the dependencies.
> - Found on the way: `SolutionItemSchema()` and `AssignmentItemSchema()` copied each item type's fields into one
>   shared object, so every portfolio item type also got the fields of the types defined before it. They now copy.
>   `getAllowedItemsForRoles()` and `getAllowedItemsForSourceItemType()` no longer log on every call.
> - The root `tsc -p tsconfig.json` still fails on two `PER_ENTITY_WEIGHTS_EXAMPLES.js` files (design notes written
>   as `.js`, from before this work).

> **A10.10 done** (on `develop`). The backend runs on Express 5.3.
> - The dashboard's catch-all route is `/{*splat}` (the new route syntax); it also serves `/dashboard` itself.
> - `asyncHandler` is gone: Express 5 passes a rejected promise to the error handler. A test checks that an
>   unexpected failure in an async handler answers 500 without its message.
> - Express 5 parses queries "simple" by default. `server.ts` keeps "extended", as in Express 4, so queries mean
>   the same and `rejectOperatorKeys` still refuses `?uuid[$ne]=x`.
> - `validation.test.ts` reads the mount paths from Express 5's router (`app.router`, `layer.rawPath`).
> - No route used the removed APIs (`req.param()`, `res.send(status)`, `redirect("back")`, ...), and none writes to
>   `req.query`. `webpack-dev-server` keeps its own Express 4.

> **A10.11 done** (on `develop`).
> - `dependencies` holds only what the server loads: `compression`, `cookie-parser`, `cookie-session`, `cors`,
>   `dotenv` (for `npm start` and `npm run seed`), `ejs` (loaded by Express by name), `express`,
>   `express-rate-limit`, `helmet`, `jsonwebtoken`, `mongoose` and `zod`. The built backend imports nothing else,
>   and no page is served from `node_modules`. The other 38 packages (Blockly, Monaco, Lit, Vaadin, Redux, jQuery,
>   ...) moved to `devDependencies`; no version changed.
> - `npm ci --omit=dev` now installs 27 MB (114 packages) instead of 240 MB (221). The Dockerfile already runs
>   `npm prune --omit=dev` after the build, so the image shrinks without other changes.
> - Checked: the built server, run from a folder with only those packages, passes the smoke test (compiling
>   included).
> - The npm package `debugjs` is not used: the IDE loads its own copy, `DwenguinoIDE/js/lib/debugjs.js`. It is now a
>   dev package and could be removed.

> **Request size fixed** (12 December, ahead of A10.6). Saving a large program in the account failed with "saving
> failed": Express refused every body over its default of 100 kB with a 413. That also capped compile requests
> far below the 512 kB of source that `compile_guard.ts` allows. The limit is now `BODY_LIMIT_KB`, 2048 (2 MB) by
> default, for JSON and forms. A proxy in front can have its own limit (nginx: `client_max_body_size`, 1 MB by
> default).

The backend is small: about 5,400 lines in `backend/` without the toolchains. A1, A2, A5 and A6 already fixed its
security, deployment, compile and privacy problems, and 216 route, model and compile tests cover it. What is left
is mostly **consistency**: every controller finds the user, checks input, handles errors and picks status codes in
its own way, `NODE_ENV` switches unrelated things, and the type checker is off.

**Findings**

- **`NODE_ENV` does seven jobs.**
  - With `development`, it seeds mock data, enables the test logins, and mounts the class group, assignment and
    portfolio routes.
  - With `production`, it turns on Helmet with the CSP, compression, `trust proxy`, secure cookies, and the
    static guard's strict mode.
  - So the dev site can't have test logins and still run like production: it has no CSP, and its CORS allows
    every origin.
- **Settings are read everywhere.** `process.env` is read in about 15 files and nothing is checked at start-up: a
  missing `JWT_SECRET` only shows at the first login. The production OAuth secrets are in variables named
  `*_OAUTH_APPLICATION_TEST_SECRET`.
- **The user is looked up three times per request.**
  - `verifyUserExists` loads `req.user`.
  - `roleCheck` loads the same user again.
  - Most controllers then load it a third time with `User.findOne({userId, platform})`.
- **There is no shared error handling.**
  - Every handler has its own `try`/`catch`.
  - Status codes vary: 401 for invalid input, 500 for "not found", 204 with a body, 302 with a JSON body.
  - Error responses are sometimes a plain string and sometimes `{message: err}`.
  - Several `save()` calls are not awaited, so the response goes out before the save and a failed save goes
    unnoticed.
- **No input validation.** Request bodies go into the models unchecked. In portfolios, `Object.assign(item,
  req.body)` copies every field the client sends. A save without `cppCode` answers "Unable to retrieve user".
- **Three OAuth controllers are near-copies**, each with nested axios promises. GitHub's uses all of `octokit` for
  one `GET /user`. The ACM controller reads `LEERID_OAUTH_USERINFO_URL`: check whether that is intended.
- **The layers are crossed.**
  - `saved_state.controller.ts` imports page rendering (`processStartBlocks`) from `routes/blockly-routes.ts`.
  - Route files have imports halfway down.
  - `server.ts` finds its folders from the working directory (`path.resolve()`).
- **Half-built features.** Class groups, assignments and portfolios are mounted only in development, with the
  comment "Disable these routes for next release". They span roughly 1,500 lines of controllers, models and
  aggregations, plus dashboard screens. Two class group endpoints answer "Not implemented". Their access checks
  need a full review before they can go live.
- **Activity logs never get a user.** `/logging/event` doesn't read the session, so `req.user` is always empty and
  every log is anonymous. As a result, A6's export and deletion of a user's logs finds nothing. The list of event
  names exists three times: in `utils/validator.ts`, in `utils/event_names.ts` and in the IDE.
- **The mock data isn't idempotent.** It runs at every start in development. On a database that already has the
  test users, every restart adds orphan portfolios and items, then stops at the unique index on users.
- **The type checker is mostly off.**
  - `backend/tsconfig.json` has `strict: false`, `noImplicitAny: false`, `lib: ["es6"]` and `types: ["jquery", …]`.
  - `req.user`, `req.userId` and `req.platform` are untyped.
- **Dead code.**
  - `GET /user/` answers "Success!".
  - `POST /lang` sets an httpOnly `lang` cookie that nothing reads; the IDE calls it twice.
  - Also unused: `getLogItem`, and `options` and `sslPort` in `server.ts`.
  - `"bin": "./cli.js"` points to a file that doesn't exist.
- **Dependencies.**
  - One `package.json` serves both sides. The frontend packages (Blockly, Monaco, Vaadin, Lit, …) are
    `dependencies`, so they stay in the runtime image after `npm prune --omit=dev`.
  - Unused: `i18n`, `i18n-x`, `@types/i18n`, `mkdirp`, `open`, `regenerator`, `ts-node`. Several `@types/*` are in
    `dependencies`.
  - Node's own `fetch` and `crypto.randomUUID` can replace `axios`, `octokit` and `uuid`.
  - Express is still 4. Express 5 passes errors from async handlers to the error handler by itself.

**Tasks**

| # | Task | Where | Done when |
|---|------|-------|-----------|
| A10.1 | **Explicit settings instead of `NODE_ENV`.** One `backend/config/env.ts` reads every variable, checks it at start-up and exports typed settings; a missing required one stops the app with a clear message. Separate switches: `TEST_LOGINS=true`, `SEED_MOCK_DATA=true` and a flag for the routes that are not finished (A10.3). Helmet with the CSP, compression, `trust proxy` and secure cookies are on everywhere unless a variable turns them off. The app refuses to start with test logins on when `NODE_ENV=production`. New names `*_OAUTH_CLIENT_SECRET`; the old names keep working, with a warning. Update `.env.example` and the dev and staging env files in `ci_setup`. | `server.ts`, `index.ts`, `config/`, `routes/oauth-routes.ts`, `.env.example` | `grep process.env` only finds `config/`. The dev site has test logins *and* the CSP. Starting without `JWT_SECRET` fails at once. |
| A10.2 | **Delete dead code and unused packages.** Remove `GET /user/`, `POST /lang` (and its two calls in `dwenguino_blockly.js`), `getLogItem`, the unused variables in `server.ts`, the `bin` entry, and `i18n`, `i18n-x`, `@types/i18n`, `mkdirp`, `open`, `regenerator`, `ts-node`. Move the `@types/*` packages to `devDependencies`. | `routes/`, `controllers/util.controller.ts`, `package.json` | Builds, unit tests and the smoke test pass; `npm ls` no longer lists them. |
| A10.3 | ✅ **Decided: finish** (see the status above). **Decide: finish or delete class groups, assignments and portfolios.** This is your decision, with the research team. **Finish:** build the two missing endpoints, review every access check (each uuid taken from a request must be checked against the logged-in user), add route tests per role, then turn the routes on with the A10.1 flag. **Delete:** remove the routes, controllers, models, aggregations, mock data and dashboard screens. Leave the data in the database, and adapt `saved_state.controller.ts` `open` and the A6 export and deletion. Delete first if in doubt: the feature has been switched off since 2023. | `routes/`, `controllers/`, `models/`, `queries/aggregation.ts`, `dashboards/` | The decision is written here, and no route is mounted only in development. |
| A10.4 | **Seed data and test accounts that can be rerun.** Create the test users with an upsert by `userId`, and their demo data only when the user is new. `npm run seed` fills a local database. Seed at start-up only with `SEED_MOCK_DATA=true`. | `utils/add_mock_database_data.ts`, `index.ts`, `package.json` | Restarting the dev site twice leaves the same number of documents; the test logins work on an empty and on an existing database. |
| A10.5 | ✅ **One way to handle a request.** A `requireUser` middleware (token plus user) sets a typed `req.user`. `roleCheck` and the controllers use it instead of querying again. A central error handler with an `HttpError(status, message)`, and an async wrapper (until A10.10). Await every `save()`. Status codes: 400 invalid input, 401 not logged in, 403 no access, 404 not found, always `{message}` as JSON. Keep the formats the frontend depends on (the compile error as a 200 with `error.log`, the redirect after the first save), or change them together with their callers. Move `processStartBlocks` from `routes/` to a module of its own. | `middleware/authJwt.ts`, `controllers/`, `routes/blockly-routes.ts` | No controller calls `User.findOne({userId, platform})`. Route tests check 400, 403 and 404 for saved states and users. |
| A10.6 | ✅ **Check request bodies.** One small schema per route with a body (`zod`, or plain checks in `backend/validation/`), typed with `shared/types/`. Copy only allowed fields into documents: no `Object.assign(doc, req.body)`. Choose the JSON size limit on purpose: today it is Express's default of 100 kB, including for saved programs. | `routes/`, `controllers/`, `server.ts` | Each route with a body has a schema and a test that a bad body gives 400. |
| A10.7 | ✅ (staging check open) **One OAuth flow, with `fetch`.** `AbstractOAuthController` does the shared steps with async/await: exchange the code, fetch the user info, sign in. Each provider is left with its settings and a mapping from its user info to `MinimalUserInfo`. Remove `axios` and `octokit`. Send client secrets in the request body, not in the URL. Settle the ACM user info URL. | `controllers/oauth.*.ts`, `config/oauth.config.ts` | Tests per provider with a mocked token and user info endpoint. Logging in with all three works on staging. |
| A10.8 | ✅ (list done, decision open) **Activity logs: anonymous or not.** Decide with the research team. Either `/logging/event` reads the session and stores the user, or new logs stay anonymous and `userId` goes, together with the A6 texts that mention it. Keep one list of event names in `shared/constants/`, used by the IDE and the backend. Limit the size of `data`. | `controllers/log.controller.ts`, `utils/`, `DwenguinoIDE/js/src/logging/` | The decision is written here; there is one event list. |
| A10.9 | ✅ (`strict` later) **Turn on the type checker.** Backend `tsconfig`: `lib` ES2023 and `types: ["node"]`, then `noImplicitAny: true`, then `strict` folder by folder. Type the Express `Request` (`user`, `userId`, `platform`). Replace `uuid` with `crypto.randomUUID`. | `backend/tsconfig.json`, `backend/types/` | `tsc -p backend` passes with `noImplicitAny`. |
| A10.10 | ✅ **Express 5.** After A10.5, so there are fewer kinds of handlers to check. Fix the route patterns (`":splat(*)"` in `dashboard-routes.ts`), the read-only `req.query`, and the removed APIs. Drop the async wrapper. | `routes/`, `server.ts` | Unit tests and the smoke test pass on Express 5. |
| A10.11 | ✅ **Only server packages in the image.** Move the packages that only webpack uses (Blockly, Monaco, Vaadin, Lit, Redux, …) to `devDependencies`, so `npm prune --omit=dev` removes them from the runtime image. Check first that the backend and `shared/` import none of them. | `package.json`, `Dockerfile` | The image's `node_modules` is much smaller, and the image passes the smoke test. |

A10.1, A10.2 and A10.4 are small and make the dev site useful for testing. Decide A10.3 before A10.5–A10.7, so no
time goes into code that will be deleted.

## A11. Projects and saving *(M–L; one step per PR, in the order below)*

> **Status:** audited 13 December 2026. **A11.1 to A11.5 done** (on `develop`): A11 is complete.

**The model.** One editor window holds one project. A project is everything a save holds: the blocks, the code
files, the view, the board, the scenario and its settings. The window shows the project's name and, in words,
where it is kept. A project of a logged-in user that was saved once is saved by itself after every change.

**What the audit found** (13 December; items 1–4, 10 and 12 were seen in a browser, the rest read in the code)

| # | Finding | Step |
|---|---------|------|
| 1 | All tabs share one draft (`localStorage.editorState`): a second tab opens with the first tab's draft, and the tab that saves last wins. A save in the account also deleted that draft, whichever tab it came from. | A11.3 (the deleting: A11.1) |
| 2 | A link with `?xml=` replaces the draft within 5 seconds. | A11.3 |
| 3 | The draft belongs to nobody: after logging in, the editor shows the draft made while logged out. On a shared computer the next student gets the previous student's work. | A11.3 |
| 4 | Opening a saved project saved it again within 5 seconds, so "Saved at" meant "last opened". | A11.1 |
| 5 | The same project open in two tabs or on two devices: the last save overwrites the other, without a warning. | A11.4 |
| 6 | The social robot design was only sent while that scenario was shown; a save with another scenario reset the design in the account. | A11.1 |
| 7 | "Open file" in a saved project replaces its blocks, and the autosave then overwrites the saved project. | A11.3 |
| 8 | The project name is shown nowhere; the page title is "dwengo IDE DwenguinoBlockly DwenguinoBlockly". | A11.2 |
| 9 | The editor has no "new project" and no "open project"; the only way is the list in the dashboard. | A11.2 |
| 10 | Chromium asked "leave page?" every time, also when all was saved and on the redirect after the first save. | A11.1 |
| 11 | A logged-out user sees no status at all; a logged-in user a small cloud icon with a tooltip. | A11.2 |
| 12 | Without a connection the autosave opened a new "Saving failed" dialog every 5 seconds. | A11.1 |
| 13 | One message ("Are you logged in?") for every failure. | A11.1 |
| 14 | Changing a project of someone else (opened through a portfolio) gave "This project no longer exists in your account". | A11.1 |
| 15 | Settings inside the other scenarios are not saved. Download and upload hold the blocks or one code file, not the project. Ctrl+S downloads a file. | A11.2 (Ctrl+S), A11.5 |
| 16 | A change made while a save was under way counted as saved. A project saved again after it was deleted got the name "no name". | A11.1 |

**Decided (13 December)**
- **Autosave stays** for a project saved in an account; the status says so.
- **Drafts:** one per window, kept for 30 days in the browser.
- **Someone else's project** opens without saving to the original; the user can save a copy. Teachers editing
  student work is a separate feature, not planned.
- **The saved-state schema may change** (A11.4, A11.5). Before each change, check its other users: portfolio
  items, the A6 export and deletion, the dashboard list, and documents from before the change.

**Tasks**

| # | Task | Where | Done when |
|---|------|-------|-----------|
| A11.1 | ✅ **Fix what needs no design choice** (findings 4, 6, 10, 12, 13, 14, 16). Opening a project is not a change. The robot design is part of every save. Ask before leaving only when changes would be lost. A failed autosave shows in the status icon; only a save the user asked for opens a dialog, with the cause. Saving someone else's project answers 403 and the IDE saves a copy. | `dwenguino_blockly.js`, `saved_state.controller.ts`, `index.ejs` | Route tests for the 403 and the copy; the browser checks in the note below. |
| A11.2 | ✅ **Make the project visible** (8, 9, 11, part of 15). A project bar in the header (Lit): the name, renamed with a click, and the status in words ("Saved in your account", "Saving…", "Only in this browser", "Not saved"). The name in the page title. A project menu: New, Open, Save, Save a copy, Download, Open file. Ctrl+S saves the project. A short notice instead of the "saved" dialog. The save logic moves from `dwenguino_blockly.js` to a TypeScript module with unit tests. | `dashboards/js/src/components/ide/`, `DwenguinoIDE/js/src/`, `index.ejs` | A user can tell from the header which project is open and where it is kept, and can start or open another one without the dashboard. |
| A11.3 | ✅ **One draft per window** (1, 2, 3, 7). Each tab has its own draft, with its owner (a user or nobody) and the time of the last change. A link (`?xml=`, `openTextualProgram`) or an opened file becomes a new project instead of replacing the current one. A new window starts empty and offers the recent drafts. Drafts older than 30 days are removed. After logging in the editor offers to save the draft in the account. The social robot's own copy in the browser (`dwenguinoSocialRobot`) becomes part of the window's draft. | the save module of A11.2 | Two tabs keep two projects. A draft made by one user is not shown to another. |
| A11.4 | ✅ **Notice conflicts** (5). The editor warns when the project is already open in another tab (Web Locks). A save carries the revision it is based on; the server answers 409 for an older one, and the editor offers: reload, overwrite or save a copy. Schema: a `revision` number. | `saved_state.controller.ts`, `saved_state.model.ts`, `shared/types/saved_state.types.ts`, the save module | A route test for the 409; two tabs on one project cannot overwrite each other unnoticed. |
| A11.5 | ✅ **The whole project** (15). List the settings each scenario has, and save them per scenario. A project file for download with everything in it; `blocks.xml` and code files stay readable. Schema: the scenario settings. | `scenario/`, the save module, `shared/types/saved_state.types.ts` | A project downloaded and opened again in another browser is the same project. |

> **A11.1 done** (on `develop`).
> - **A change is a change.** While the page opens its project nothing counts as a change, and an autosave
>   whose content equals what the account has is not sent (the social robot reports a change after loading).
> - **Saves do not overlap.** A second save waits for the first, and a change made during a save stays unsaved.
>   A small save (under 60 kB) may finish after the tab is closed, and leaving the tab saves at once.
> - **Leaving the page.** A draft is written to the browser at that moment, without a question. With a project
>   in the account the browser only asks when a change is not saved yet, so within about 5 seconds of it.
> - **The status icon** has four states for a logged-in user: saved, saving, failed (with the cause as
>   tooltip) and "not yours". A11.2 replaces it with words.
> - **Messages:** `saveFailedOffline`, `saveFailedLoggedOut`, `saveFailedRejected`, `savingChanges`,
>   `saveStatusNotYours`, `saveCopyToProfile`; `saveProjectToProfileFailed` is gone. Like the other save texts
>   they are translated in Dutch only.
> - **`POST /savedstates/save`** with the uuid of someone else's program answers 403; 204 now only means "gone".
>   The page gets `ownProgram` in `globalSettings`.
> - **The social robot design** is kept by the IDE while another scenario is shown, and given back to the
>   scenario when it is shown again. `xmlToRobot` skips the text between the tags of the server's empty design.
> - **Checked in a browser** (local server, test logins): opening a saved project in the blocks view, in the
>   code view and with the social robot sends no save and leaves "Saved at" alone; no question on leaving a
>   saved project, on the first save or as a logged-out user; a change made just before leaving is kept;
>   offline gives no dialog from the autosave and one from the save button, and the change is saved when the
>   connection is back; the robot design survives a save with another scenario; a deleted project is asked
>   about once and keeps its name; the admin opens a student's portfolio program, changes it without a save
>   being sent, and saves a copy.
> - **Not done here:** the name of a copy is the original's name. The copy is a loose project in the saver's
>   list, not an item in a portfolio.

> **A11.2 done** (on `develop`).
> - **The save logic** is `DwenguinoIDE/js/src/project/project_saver.ts` (`ProjectSaver`), with unit tests. It
>   knows nothing of the page: `dwenguino_blockly.js` gives it the project's content and draws what it reports.
> - **`<dwengo-project-bar>`** (`dashboards/js/src/components/ide/project_bar.ts`) replaces the cloud icon. Two
>   lines: the name, which is the button of the project menu, and under it where the project is kept:
>   "Saved in your account", "Saving…", "Not saved" (the cause as tooltip), "Only in this browser" or "Someone
>   else's project". On a phone it is one button with the status icon; the menu then starts with the name and
>   the status. The page title is "<name> – dwengo IDE".
> - **The project menu:** New project, Open project… (a list of the user's saved projects, opened in the same
>   window), Save, Save a copy…, Rename…, Download as a file, Open a file…. A visitor gets New, Rename and the
>   two file entries, with a line that logging in allows saving. The dialogs are in `project_dialogs.ts`.
> - **A draft has a name too**, kept in the draft. Saving it in the account starts from that name.
> - **New project, until A11.3.** The browser keeps one draft, and a new project takes its place. So the editor
>   asks first: from a draft, whether to drop it; from a project in the account while a draft exists, whether to
>   go on with that draft or start a new one.
> - **Ctrl+S** (and Cmd+S) saves the project instead of downloading a file. After a save the user asked for the
>   status lights up; the "saved" dialog is gone. A failed save still opens a dialog.
> - **The save, download and upload buttons stay** in the header. The header had no room left between 1100 and
>   1250 px, so the other actions now move into the ⋮ menu under 1250 px instead of 1100 px.
> - **Texts:** the new texts are `msg()` in the two Lit files, translated in Dutch. Nine texts of the old dialog
>   and icon left `ide_messages.ts`; `saveFailedBrowser` is new.
> - **Found on the way:** `@localized()` above `@customElement()` misses elements that are already in the page
>   when the bundle loads: they are created before they listen to the locale and stay English until something
>   else redraws them. The project bar has the decorators the other way round. `dwengo-code-view` and
>   `dwengo-ide-layout` still have the old order; they get redrawn by the IDE, so it does not show.
> - **Checked in a browser:** every entry of the menu as a visitor and as a logged-in user, the header at nine
>   widths from 390 to 1536 px, English and Dutch, and all the A11.1 checks again. The smoke test has a test for
>   the bar.
> - **Not done here:** the read-only pages (`/readonly`, `/portfolioitem`) have no project bar; they still read
>   and write the browser's draft as before (A11.3).

> **A11.3 done** (on `develop`).
> - **The drafts** are `DwenguinoIDE/js/src/project/draft_store.ts` (`DraftStore`), with unit tests. A draft is
>   one key in `localStorage` (`dwengo.draft.<id>`): the project, its name, its owner, the time of the last
>   change and what it was started from. The tab keeps the id of its draft in `sessionStorage`
>   (`dwengo.draft`), so a reload and the Back button stay with the same project.
> - **Two tabs never share a draft.** A tab holds a Web Lock on its draft. A duplicated tab starts with the id of
>   the tab it came from, finds the lock taken and goes on with a copy. Without Web Locks (old browsers) the
>   drafts work, without that guard.
> - **The owner** is a key that the server puts in the page (`globalSettings.userKey`, `backend/utils/user_key.ts`):
>   an HMAC of the user's id, so the browser's storage holds no user id. A visitor's draft belongs to nobody.
>   A user sees their own drafts and nobody's; a visitor only nobody's. A visitor's draft that a user changes
>   becomes that user's.
> - **After logging in** with a draft of nobody in the tab, the editor asks once whether to save it in the
>   account ("Not now" keeps it as a draft).
> - **A new window** starts empty. When the browser keeps drafts that no tab has open, a dialog offers them;
>   closing it starts a new project. **New project** no longer asks anything: the project that was open stays
>   where it is kept. **Open project…** is there for visitors too: "In this browser" (with a delete button, after
>   a confirmation) and, when logged in, "In your account".
> - **A link** (`?xml=`, a posted form, `openTextualProgram`) starts a project of its own; the tab's draft stays in
>   the list. Loading the link's page again goes on with the draft that was started from it.
> - **A file with blocks** becomes a project of its own, named after the file, unless the open project is still
>   empty and kept nowhere. So a file no longer overwrites a saved project (finding 7). A code file still
>   becomes a tab of the open project.
> - **30 days:** a draft that was not changed for 30 days is removed when the editor starts. The status tooltip
>   and the open dialog say so.
> - **The draft of before** (`editorState`, with `dwenguinoSocialRobot`) becomes a draft of nobody at the first
>   visit. The social robot scenario now keeps its working copy in `sessionStorage`, so per tab; the design
>   itself is in the draft.
> - **A project from an account** leaves the tab's draft alone: the draft is not that page's project, and
>   another window may open it. The read-only pages keep nothing in the browser.
> - **Checked in a browser:** two tabs with two projects, a link in a tab with a draft, the offer in a third tab,
>   new, open and delete as a visitor, a file in an empty and in a used project, a duplicated tab, five reloads
>   (no copy), a draft across login and logout (teacher, visitor, another user), accepting the login offer, the
>   open dialog from an account project, the robot per window, and the A11.1 and A11.2 checks again.
> - **To know:** a returning student (new browser session) gets the offer dialog instead of the project itself:
>   one click more than before. On a shared computer, visitors' drafts are offered to the next visitor, as the
>   one draft was before; a user's drafts are not.

> **A11.4 done** (on `develop`).
> - **Schema:** a saved program has a `revision` (a string, `""` by default), and every save gives it a new one.
>   It is a name, not a number as first planned: the editor names each save itself, so it knows its own save
>   again when the answer to it got lost. **Checked before the change:** portfolio items make a program with
>   the default; the A6 export shows the field as one more value and deletion does not look at it; the
>   dashboard list ignores it; a program of before has no field, which counts as `""` (a route test covers it).
>   No migration is needed.
> - **`POST /savedstates/save`** takes two optional fields for an update: `baseRevision` (what the editor's
>   content is based on) and `revision` (the name of this save). With `baseRevision` the update is done only
>   when that is still the program's revision, in one database step; else the answer is **409** with the
>   `revision` and `savedAt` the account has. Without `baseRevision` the save is done as before: that is an
>   editor page from before this change, or the user chose to overwrite. 200 now also returns `{revision}`.
> - **The editor** (`ProjectSaver`): on a 409 it stops saving, the status becomes "Changed in another window",
>   and a dialog asks which version to keep: **keep both** (this window's version becomes a copy), **use the
>   other version** (the page loads it; this window's changes are lost) or **use this window's version** (it
>   replaces the other). "Decide later" leaves the project unsaved; the save button and Ctrl+S ask again, and
>   the browser asks before the page is left.
> - **The same browser:** a window holds a Web Lock on its account project (`project/project_lock.ts`). A second
>   window on the same project says so when it opens. It is a warning only; the 409 is what protects the work.
>   Another device or browser gets no warning at opening and is noticed at the first save.
> - **Renaming** is not part of this: a name changed in one window is not seen by the other until it is loaded
>   again, and neither overwrites the other's name.
> - **Checked in a browser:** two windows on one project (warning, conflict, each of the three choices, "decide
>   later", leaving with an open conflict), a second browser as another device, three reloads without a
>   warning, and the A11.1 and A11.2 checks again.
> - **To know:** a change made just before a reload is sent while the page loads again. When the page wins that
>   race it opens the version without the change, and its next save gets the conflict dialog ("use the other
>   version" brings the change back). Before A11.4 that change was lost without a word. Not seen in the checks.

> **A11.5 done** (on `develop`).
> - **What each scenario lets the user set**, and what a project keeps of it:
>
>   | Scenario | The user can set | In the project |
>   |---|---|---|
>   | Spirograph | the colour that is drawn with | ✅ new: `color` |
>   | Conveyor | the pins of the five sensors and the five buttons | ✅ new: `sensorPins`, `buttonPins` |
>   | Social robot | the design: components, their places and pins, the background | ✅ already: `socialRobotXml` |
>   | Riding robot, with and without wall | nothing | – |
>   | Gripper (switched off by a flag) | not looked at | – |
>   | Every scenario | the sonar slider, the buttons, sound on or off | no: these are for trying out the program |
>
>   What the program makes (the spirograph's drawing) is not kept either.
> - **In the code:** a scenario has `getSettings()` and `applySettings()` (base class
>   `scenario/dwenguino_simulation_scenario.js`) and reports a change with `fireStateChangedEvent()`. The project
>   holds them per scenario name (`scenarioSettings`), also for the scenarios that are not shown. A new setting
>   needs no change outside its scenario.
> - **Schema:** a saved program has `scenarioSettings` (an object per scenario name; empty is not stored). The
>   save route takes only plain values under plain names, with limits. **Checked before the change:** the same
>   users as in A11.4, with the same outcome; a program of before has none and every scenario starts with its
>   defaults; an editor page of before that saves without the field leaves the stored settings alone.
> - **The project file** (`project/project_file.ts`): "Download project" in the project menu, and the download
>   button in the header, give `<name>.dwengo`: JSON with everything a save holds and the project's name.
>   Opening it starts a project of its own in the window, as a draft in the browser; the project that was open
>   stays where it is kept. A file is read with care: only what a project can hold is used, and a file whose
>   blocks cannot be read is refused with a message.
> - **Blocks and code files:** "Open a file…" decides from the file itself what it is: a project, blocks (as
>   before, A11.3), or else code, which becomes a tab in the code view. A file that is none of these now gets a
>   message instead of nothing. **Export** in the project menu gives what the download button gave before:
>   `blocks.xml` in the blocks view, the open code file in the code view.
> - **Found on the way:** `ScenarioNames.SPYROGRAPH` was undefined (a wrong key); the spirograph was only shown
>   because an unknown scenario falls back to it. The social robot's own "download design" button gave a file
>   with "undefined" when nothing had changed yet.
> - **Checked in a browser:** the colour and the pins are saved, come back after loading again and do not count
>   as a change at opening; a project with blocks, a robot design, a colour and pins, downloaded as a teacher and
>   opened by a visitor in another browser, is the same project (downloaded again, the file is the same text);
>   a blocks file, a code file in both views, a damaged project file; and the A11.1 to A11.3 checks again.
> - **Not done:** the gripper's settings (the scenario is switched off). A project file is not opened by
>   dropping it on the page or from a link; only through "Open a file…".

## A12. Simulator *(L in all; one step per PR, in the order below)*

> **Status:** audited 14 December 2026; the decisions below were taken the same day. Nothing is built yet.

**The model.** A program runs in the simulator as it would on the board the pupil selected: a wait takes as long
as on hardware, and a pin has one state that every part connected to it sees. A simulation (the board alone, a
riding robot, a breadboard, a gripper) is a module with its own picture, parts, blocks and saved content, and it
is loaded only when it is chosen. The pupil can see whether the program runs, which block is running and what
went wrong.

**This part goes further than ground rule 1** ("do not rewrite"). The runner and the board state are replaced:
the bugs below come from their design, and a breadboard or a gripper cannot be built on them. The blocks, the
generated C++ and what the kept scenarios do for the pupil stay as they are.

**How the audit was done.** The simulator core was read in full. The built IDE was run in headless Chrome at
desktop, tablet and phone size against a local server. Three code reviews covered the scenarios and the board
picture, the gripper, and the social robot: about 130 findings with file and line, of which the table holds what
matters. "Seen" means reproduced in the browser, "read" means found in the code only.

**What the audit found**

| # | Finding | How | Step |
|---|---------|-----|------|
| 1 | A robot design with a button is emptied by a page reload, and the autosave then stores the empty design. By the code the same holds for the touch, PIR, light and sound sensors. Only on `develop`: the reload path came with A11.1; the crash under it (`Button.insert()` calls a function that does not exist) is older. | seen | A12.1 |
| 2 | A wait block with a calculation (`50 * 2`) or a decimal number stops the run with a page error. The buttons keep showing "running". | seen | A12.1; the cause in A12.2 |
| 3 | A wait inside a function that has a parameter is skipped. | seen | A12.1; A12.2 |
| 4 | Pausing during a wait drops the rest of the wait (an LED was on for 1.0 s where 3.5 s was expected). | seen | A12.1; A12.2 |
| 5 | A program error (LCD row 2, motor 3) freezes the simulation. The message goes to the console only; the buttons keep showing "running". | seen | A12.1 |
| 6 | Step mode highlights no block for several steps and then the wrong one, once the program has a function. Blocks are matched to lines of text. | seen | A12.2 |
| 7 | Every run leaves a hidden iframe behind (20 runs: 20 iframes, about 10 MB) and a console error. | seen | A12.2 |
| 8 | **Time.** One statement runs per 16 ms, so about 60 per second whatever the program does: an empty "repeat 100" takes 1.75 s and a wait of 1 s takes 1.09 s. A scenario moves a fixed step per statement, so one more block in a loop changes how far the robot drives. There is no speed control (the code handles a `#sim_speed` element that does not exist). | seen | A12.2 |
| 9 | **Engine.** `debugjs` is unmaintained, 1.2 MB, and needs `unsafe-eval`. The runner finds a wait with a regular expression on the text of the current line, which causes 2 to 4. | read | A12.2 |
| 10 | Only block programs can be simulated; the simulator is switched off in the code view. | read | stays so (decided) |
| 11 | **Board state.** 44 untyped slots hold everything, and slots are shared: servo 3 to 6 with the switches, RGB LED 3 with the sonar pins, the buzzer with an RGB LED. There are three pin tables. The simulator always simulates the classic Dwenguino, whichever board is selected. | read | A12.3 |
| 12 | **Sandbox.** One class holds the board's functions together with conveyor, plotter and LED matrix code, and asks `instanceof` conveyor. A new scenario means editing the core. | read | A12.4 |
| 13 | A scenario is named in about seven places, and all scenarios are built when the page opens. three.js and the gripper are over half of the IDE bundle although the gripper is switched off; `csvtojson` (3%) is imported and not used. | seen (bundle), read | A12.4 |
| 14 | The board's buttons and the sonar slider only react while a program runs, so not while stepping or paused. A button released outside its picture stays pressed. Mouse only. | read | A12.1 |
| 15 | The conveyor sets a developer shortcut on `document.onkeydown` (w, x, c, v, b) and never removes it, so it stays active in every scenario shown after it. | read | A12.1 |
| 16 | Sound is muted again after every Stop, and a tone keeps sounding during Pause. Every board picture and every buzzer part makes its own audio context and never closes it. | read | A12.1, A12.3 |
| 17 | The sonar is fixed to pins 11 and 12 although its block lets the pupil choose pins. In the wall scenario the bottom wall never reads below 25. | read | A12.1 |
| 18 | Social robot: default pins collide (servo 1 and a board button share a slot), sonar 3 and 4 can be added but get no pins, and nothing checks for two parts on one pin. | read | A12.1, A12.10 |
| 19 | Scenarios mix their model with their picture. The riding robot's world is the pane in screen pixels, so a program behaves differently on a phone. The spirograph adds an observer at every visit and its drawing shifts after a resize. | read | A12.6 |
| 20 | **Dead code:** the plotter scenario with its blocks and sandbox functions, the speed selector, `levels/lvl0–4.xml`, `lvl_arduino.xml` and `plotter.xml`, the social robot's `costumes/`. `levels/moving.xml`, `wall.xml` and `spyrograph.xml` are the same file three times. | read | A12.6, A12.10 |
| 21 | **Tests.** The runner, the sandbox and the scenarios' physics have none. The generator snapshots do cover the JavaScript the simulator runs. | seen | every step |
| 22 | While a program runs, "stop the simulation first" is unstyled text drawn over the toolbox, and the blocks can still be edited (the change does nothing until the next start). | seen | A12.5 |
| 23 | The board picture is 251 px wide with 15 px buttons on a desktop, and 105 px with 10 px buttons on a phone. Its buttons, LEDs and LCD cannot be reached by keyboard and have no text for a screen reader. The four control buttons are `div`s. | seen | A12.5 |
| 24 | The scenario bar shows icons only and wraps to three rows on a phone (167 of 739 px). | seen | A12.5 |
| 25 | On a phone the conveyor is cut off (two of five sensors are not visible), the riding robot leaves half its pane empty and the social robot's stage is cropped. | seen | A12.5, A12.6 |
| 26 | Social robot builder: new parts land on the same spot, pin labels show only on hover, options open only by double-click, and only the part of a type that was added last can be removed. The design is kept in four places and its XML has no version. One new kind of part touches about 12 places in 5 files. | read | A12.10 |
| 27 | **Gripper** (behind a flag, off). It loads, but it is a 3D viewer and not yet a gripper. The model is cut into parts by guesswork: 2 of 150 parts move and one swings loose. The solver cannot meet its constraints (455 warnings in 2.5 s). Every Stop loads the 11.5 MB model again, uncompressed. Nothing can be sensed or grasped. The panel is a developer tool in English. Without WebGL2 the page gets an uncaught error. | seen | A12.11 |
| 28 | The gripper prototype is moved by servo 1 and 2 of a simulated Dwenguino. The real gripper runs on a Halberd with the libraries `HalberdGripper` and `HalberdGripperSensor`, and has no blocks. | read | A12.11 |
| 29 | One security finding in the simulator. Its details stay out of this public file until the fix is in production. | read | A12.1 |
| 30 | **In order:** 60 scenario switches leak nothing; every block in the scenario toolboxes has a simulator generator, and every function those generators call exists. | seen | – |

Found on the way, outside the simulator: the page opened in Dutch in a browser set to English.

**Decided (14 December)**
- **Engine:** the blocks become JavaScript as today, and a maintained interpreter (JS-Interpreter, the one
  Blockly's own demos use) runs it step by step. The compiled program is not emulated, so code written in the
  code view is still not simulated.
- **Time:** as on the real board. A wait is exact and a block takes microseconds, so an LED toggled without a
  wait looks half lit. A speed control (slow motion) and step mode show the blocks one by one. Existing programs
  without waits will look different from today.
- **Boards:** the simulator simulates the selected board (Dwenguino, Dwenguino V3, Halberd): its pins, its
  voltage, its built-in parts and its picture.
- **Scenarios that stay:** the riding robot (with and without wall), the spirograph and the social robot.
  **The conveyor and the plotter go**; a saved project that names one of them opens with the plain board.
- **Breadboard:** a real circuit solver that gives voltages and currents, for the steady state: resistors, LEDs
  and diodes, buttons, potentiometers, light sensors, transistors as switches, and the board's pins. No
  capacitors or coils, so nothing charges or fades over time. The solver is our own: the project is MIT, the
  known open solvers are GPL (CircuitJS) or large and made for batch runs (ngspice as WebAssembly).
- **Parts:** one parts system for the breadboard and the social robot. It is built for the breadboard, then the
  social robot moves onto it; saved robot designs are converted when they are opened.
- **Gripper:** the real Halberd gripper, so that a program moves from the simulation to the hardware unchanged.
- **Order:** the breadboard before the gripper. The breadboard needs only the new core. The gripper needs blocks
  that do not exist yet, the Halberd as a simulated board and a 3D model with correct joints.

**Decided for A12.2 (14 December)**, after a trial: JS-Interpreter ran 139 of the 144 generated programs and
blocks, 135 as they are and 4 once `let` is `var`; the other 5 fail today too. With a call per block for the
highlight, one block costs about 10 µs of computing in the interpreter on a fast laptop (its uncompressed files;
the compressed file is twice as slow), against about 5 µs on the real Dwenguino.
- **Speeds:** real time, 10 blocks per second and 2 blocks per second, and the Step button. At the two block
  paces a block takes one step of the scenario (16 ms), as in the old simulator, and a wait takes its real time:
  the highlight can be followed, but the program does not have the board's timing there.
- **An edit during a run** stops the run, with a note. A click on the workspace that changes nothing no longer
  stops it.
- **JS-Interpreter** is a copy of the official files at a named commit, with its licence (Apache 2.0), in
  `DwenguinoIDE/js/lib/js-interpreter/`. Not the npm package of that name, which is a repackaging by someone
  else. Updates are done by hand.
- **The cost of a block** in real time is about 50 µs of simulated time, ten times the real board, counted per
  step of the interpreter. The board's own 5 µs was the first choice, but measured it lets a loop without a wait
  run at 1/3 of real speed on a fast laptop and at about 1/12 on a computer four times slower. With 50 µs a
  fast laptop keeps up and that slower computer runs at about 3/4 speed. Below that, simulated time runs
  slower than the clock and the simulator says so. The result of a program is the same on every computer. A
  loop that is used as a wait takes ten times longer than on the board.

**Decided for A12.3 (14 December).** On the real boards several names are one pin: servo connectors 3 to 6 are
the pins of the N, E, S and W buttons, RGB LED 3 has the sonar pins, RGB LED 2 shares a pin with the sound
sensor, and LED 13 is D13. The model keeps pins as they are on the board; a name is an alias.
- **One pin used for two things at once:** the run goes on and the last value written counts. A note names the
  pin and both uses.
- **An LCD row that does not exist:** as on the board, the text goes on the last row and the run goes on, with a
  note. This replaces the stop of A12.1; the exercise `Workshop1/name_on_lcd.xml` then runs as on the board.
- **Pictures:** plain drawings of the Dwenguino V3 and of the Halberd, made in this step in the style of the
  present one. They are placeholders that better art can replace without a change in the code.
- **Built-in parts**, read from the boards' cores. Dwenguino V3: as the classic board (8 LEDs, LED 13, LCD,
  5 buttons, buzzer, 2 motors, 2 servo connectors), at 3.3 V, analog values 0 to 4095. Halberd: one RGB LED and
  four servo connectors; every LED name lights its one LED.
- **A part the selected board does not have** (the LCD on a Halberd): nothing shows, as on the board, the run
  goes on and a note names the part.

**Decided for A12.4 (14 December).** A scenario names the built-in parts of the board it cannot do without; the
riding robot (with and without wall) and the spirograph need the two motors, which the Halberd does not have.
- **A scenario that does not fit the selected board** stays in the picker, greyed out, and says why. When the
  board is changed to one it does not fit, the simulator moves to the plain board and says so.
- **The plain board** is a scenario of its own ("Board"): only the picture of the selected board. It fits every
  board, and a new project starts with it in place of the spirograph. Saved projects keep their scenario.
- **The scenario document** (versioned JSON per scenario, for what a pupil builds in it) is added to the saved
  project in this step: the server, the project file and the drafts carry it. The server checks that it is plain
  JSON within a size limit; a scenario checks its own content. No scenario writes one before the breadboard
  (A12.7). The social robot's design stays in `socialRobotXml` until A12.10.

**Decided for A12.5 (15 December)**, from a mock-up of the options.
- **The controls bar shows only the buttons that can be used**, each with its word: stopped, Start and Step;
  running, Stop and Pause; paused, Start, Step and Stop. The state is in words next to them, and errors and
  notes are in a strip under the bar.
- **The scenario picker is a button that opens a list.** The button shows the chosen scenario with its icon and
  name; the list has a name for every scenario, and the reason under one that does not fit the board.
- **In a scenario with a field** (the riding robot, the spirograph) the pane is split: the field above, the
  board under it, as large as its part of the pane allows. Nothing lies over the field.
- **No notice at the blocks while a program runs.** The text over the list of block categories goes. The bar
  says that a program runs, and when a change of the blocks stops the run, the message under the bar says why.

**Tasks**

| # | Task | Where | Done when |
|---|------|-------|-----------|
| A12.1 | ✅ **Fix what needs no design choice** (1–5, 14–18, 29). *(M)* The robot design: fix the crash, and a design that cannot be shown never replaces the stored one. The wait: the runner takes the time from the call itself and no longer from the text of the line; a pause keeps the rest of the wait. A program error stops the run, resets the buttons and shows a translated message. The board's buttons and the sonar slider work while stepping and paused; a button is released wherever the pointer is. The conveyor's key shortcut goes. Sound stays as the user set it; a tone stops on Pause. The sonar uses the pins of its block; the wall's distance is right. The social robot's default pins do not collide, and sonar 3 and 4 get pins. The security fix. | `simulation/`, `scenario/`, `dwenguino_blockly.js` | A unit test per bug where it can run without a browser, and each "seen" finding checked again in the browser. **`develop` goes to `unified` only after this step** (finding 1). |
| A12.2 | ✅ **A new runner** (6–9). *(M–L)* First a short trial: JS-Interpreter runs the generated JavaScript of every example program. It understands ES5 only and the generators write `let` in loops, so the generators write `var` or the code is converted first. Then a runner in TypeScript: the interpreter runs in a frame loop against a simulated clock, a statement costs a small fixed time, a wait moves the clock, and a scenario gets `update(dt)`. A speed control. The running block is highlighted through Blockly's statement prefix. An endless loop does not freeze the page. The event logging, now written out five times, in one place. `debugjs` goes: its file, its script tag and its `#debug` element, and `unsafe-eval` leaves the CSP if nothing else needs it (in a commit of its own). | `simulation/`, `blockly/generators/javascript/`, `index.ejs`, `backend/server.ts` | Unit tests with a fixed clock: a wait with a calculation, a wait in a function, pause and resume, an error, an endless loop. A wait of 1 s takes 1 s within a frame. The robot drives the same distance with or without extra blocks in its loop. No page loads `debugjs`. The JavaScript snapshots change and are reviewed; the C++ snapshots do not change. |
| A12.3 | **A board model** (11, 16). *(M–L)* `BoardState` becomes a typed model in TypeScript. Its pins come from the table in `blockly/blocks/dwenguino_pins.js`; the other two tables are derived from it or go. A pin has a mode and a value, and the built-in parts (LEDs, LCD, buttons, buzzer, motors, servos) are devices connected to pins. Two parts driving one pin are reported instead of overwriting each other. The selected board decides the table, the voltage and the built-in parts. One audio context for the page. | `simulation/`, `blockly/blocks/dwenguino_pins.js`, `shared/types/` | With the V3 selected the simulator shows and simulates the V3. No slot is shared. A test checks for each board that every function the JavaScript generators call exists. |
| A12.4 | **Scenarios as modules** (12, 13). *(M)* A registry: a scenario has a manifest (name, label, icon, toolbox, the boards it supports, the functions it adds to the sandbox, what it saves) and is loaded with `import()` when it is chosen. The sandbox core keeps only the board's functions. The contract in TypeScript: `init`, `update(dt)`, `render`, `reset`, `destroy`, `getSettings` / `applySettings`, and a document (versioned JSON) for what the user builds in a scenario, saved with the project. Schema: the scenario document, after the impact check of A11; `socialRobotXml` stays readable. | `simulation/`, `scenario/`, `shared/types/saved_state.types.ts`, `backend/validation/schemas.ts` | A new scenario is one folder and one line in the registry. three.js is not in the IDE bundle (sizes in the PR). Switching scenarios leaves no listeners or timers behind. |
| A12.5 | **The simulator's UI** (22–25). *(M)* A controls bar in Lit: real buttons, the state in words, the speed control, the error text, announced to a screen reader. A scenario picker with names. One board component: the picture of the selected board, with buttons, LEDs and LCD that have roles, labels and keyboard handling, and that scales with its pane. A styled notice while a program runs. The smoke test's selectors (`#sim_light_13`, `sim_light_on`) move with it. | `dashboards/js/src/components/ide/`, `scenario/`, `tests/smoke/` | A program can be started and stepped, and a board button pressed, by keyboard alone. Usable at phone size (screenshots in the PR). An accessibility scan of the simulator pane is clean. |
| A12.6 | **Move the kept scenarios, delete the rest** (19, 20, 25). *(M)* Riding robot and wall: a world in centimetres, movement by `dt`, the model apart from the picture, tests with a fixed `dt`. Spirograph: the drawing survives a resize. The conveyor and the plotter go, with their sandbox functions, the dead `levels/` files and the speed code. A saved project that names a removed scenario opens with the plain board. | `scenario/`, `simulation/`, `levels/` | The same program drives the same path on a phone and on a desktop. Projects saved with the conveyor still open and compile. |
| A12.7 | **Parts and the breadboard editor.** *(L)* A part is one description: picture, terminals, properties, electrical model, behaviour, texts. A circuit is a document: parts, their places and wires (versioned JSON in the scenario document). The editor in Lit: a breadboard with rows and rails next to the selected board, parts dragged from a palette, wires drawn by mouse, touch and keyboard, undo. No simulation yet. | a new `scenario/breadboard/`, `dashboards/js/src/components/ide/` | A circuit can be built, saved, downloaded in the project file and opened again. A new part is one file. |
| A12.8 | **The circuit solver.** *(L)* Our own, in TypeScript, without the DOM. It makes a netlist from the document (a breadboard row is one net) and solves it (modified nodal analysis, with iterations for diodes and LEDs). Sources are the board's supply and its output pins; an input pin draws no current, or has a pull-up. It returns the voltage of every net and the current through every part, and it names what is wrong: a short, an input connected to nothing, too much current through an LED or a pin. | `scenario/breadboard/solver/` | A table of known circuits with expected values passes: series, parallel, divider, LED with and without resistor, LED reversed, short, loose input. A circuit of 50 parts is solved within one frame. |
| A12.9 | **The breadboard runs with the program.** *(M–L)* The board's pins are sources and meters in the circuit. The circuit is solved again when a pin or a part changes (a button, a potentiometer, the light on a light sensor), at most once per frame. PWM counts as its average voltage. `digitalRead` uses the thresholds of the board's voltage; `analogRead` reads the net's voltage. The pupil sees how bright an LED is and reads warnings in words. Modules (servo, sonar, LCD, buzzer) are parts with supply and signal terminals. | `scenario/breadboard/`, `simulation/` | A blinking LED with its resistor, a button with a pull-down, and a potentiometer that dims an LED behave as on a real breadboard. A missing resistor is named. |
| A12.10 | **The social robot on the parts system** (18, 20, 26). *(L)* The robot's parts are the same descriptions, with a picture for the stage. Designs in the old XML are converted when opened. The builder's problems of finding 26 are solved in the new builder. The old factory and renderer, `costumes/` and `csvtojson` go. | `scenario/socialrobot/`, the parts of A12.7 | Old designs, also from before A11, open as the same robot (tests with saved designs). A part written once works on the breadboard and on the robot. |
| A12.11 | **The gripper** (27, 28). *(L)* It starts with questions (below). Then: gripper blocks with C++ and JavaScript generators, the Halberd in the simulator (A12.3), a model of the sensors, and the scene as a module: the model loaded once and compressed, Stop puts the pose back, drawing only when something changed, a message without WebGL2, no developer panel for pupils, settings saved, tests for the kinematics. The doubled files in `documentation/gripper/` go. | `scenario/gripper/`, `blockly/blocks/`, `blockly/generators/` | The same block program opens and closes the simulated and the real gripper. The flag `ENABLE_GRIPPER_SCENARIO` is gone. |

> **A12.1 done** (on `develop`).
> - **The robot design.** The crash is fixed for every part with a button of its own (button, touch, PIR, light,
>   sound). A design is shown item by item: an item that cannot be shown does not stop the others, stays in the
>   design as it was, and the user is told once. Showing a design is one change, and a listener hears of it when
>   it is complete. Two faults came out in the browser only: the project's design was shown before the scenario's
>   page existed, and a design shown from inside another one doubled the parts.
> - **The wait.** `sleep()` records the time and the runner takes it after the step; the text of the line is no
>   longer read. The wait is measured with the clock (1 s took 1.09 s and now takes 1.02 s). Pause keeps the rest
>   of the wait, and a Step during a wait ends it.
> - **A program error** (an LCD row or a motor that does not exist) ends the run: the buttons show "stopped", a
>   translated message stands under the controls, and the board picture stays as it was until the next Start or
>   Step. The real board would show nothing here; the simulator says why.
> - **Inputs.** While paused or stepping, a click on a board button switches it and it stays so (the pointer is
>   needed for Step). While running it is pressed as long as the pointer is down and released wherever the
>   pointer is. Touch and pen work too. The sonar slider works in every state and keeps its value over Stop.
> - **Sound** stays as the user set it, and a tone stops on Pause and on Stop. A buzzer part closes its audio
>   context when it is removed; one audio context for the whole simulator comes with A12.3.
> - **The sonar** of a scenario answers on the pins its block names. The wall's distance is measured from the
>   robot's front along its heading (`ridingrobot/wall_geometry.js`).
> - **Default pins** of a new robot part are chosen on the board's pin numbers, so two names for one pin count as
>   one pin, and a third and fourth sonar get free pins. Pins the user chooses are still not checked: A12.10.
> - **The conveyor's key shortcut** is gone. **Finding 29** is fixed; its details stay out of this file until the
>   fix is in production.
> - **Not in this step:** one statement still takes 16 ms (finding 8), so the two motors of a robot start one
>   step after each other and it turns a little at the start: A12.2. The four new texts are translated in Dutch
>   only; the other languages show them in English.
> - **Checked:** a unit test per bug that can run without a browser (7 new test files), and 39 checks in the
>   browser: every "seen" finding of this step again, and a project file with a design that has untrusted values.

> **A12.2 done** (on `develop`).
> - **The engine.** JS-Interpreter runs the JavaScript that the blocks generate (`simulation/program_runner.ts`).
>   The program can call the functions of `simulation_sandbox.js` and read the pin names, and nothing else of the
>   page. `debugjs` is gone: its file (1.2 MB), its package, its script tag and its `#debug` element. A run
>   leaves no iframe behind.
> - **Time.** The simulated clock moves with every step of the interpreter (2.5 µs, so about 50 µs per block)
>   and with every wait. The scenario gets one step per 16 ms of simulated time, whatever the number of blocks.
>   Measured: the riding robot drives 74 to 75 px/s with a loop of waits, with a loop of blocks without a wait
>   and with an empty loop; a wait of 1 s takes 986 ms. Both motors of a robot start in the same step, so it no
>   longer turns at the start.
> - **A slow computer.** One frame computes for at most 10 ms and makes up for at most 100 ms of real time.
>   Beyond that, simulated time runs slower than the clock: the program does the same, only slower, and after
>   1 s of it a note says so. One frame that hangs, or a tab that was hidden, gives no note. Measured in a
>   browser that was slowed 4, 8 and 20 times: a loop without a wait runs at 78 %, 49 % and 22 % of real speed.
>   A program that waits keeps real time (checked at 4 and 8 times).
> - **Speeds.** Real time, 10 blocks per second and 2 blocks per second, in a list next to the buttons. The
>   speed can change during a run and stays as it was set.
> - **Step** runs one block and stops before the next one, which is marked. A step on a wait plays the wait; a
>   second step cuts it short. The marked block comes from Blockly's statement prefix
>   (`simulation/program_code.ts`), so a function or a loop no longer confuses it. In real time the block of a
>   wait is marked while it waits. The blocks are no longer dimmed during a run.
> - **An edit during a run** stops it, with a note: a changed value, a block that is moved, added or deleted, a
>   variable, a project that is loaded. A click that changes nothing does not stop it.
> - **Errors.** A block with an empty input: the run does not start, a message says so and the block is marked.
>   A function that calls itself without end is stopped at 5000 calls inside each other, with a message. An
>   endless loop does not freeze the page. A program that ends shows what it did, and no block stays marked.
> - **The JavaScript generators:** `var` in place of `let` in the two loops of the drawing robot, a helper in
>   place of `.fill` for a new list, no `pinMode` lines in the setup, and one dead line removed. Seven
>   JavaScript snapshots changed and were reviewed; no C++ snapshot changed. A unit test runs every example
>   program in the interpreter (`generated_programs_run.test.js`): of 14, 12 run, 1 is refused for an empty
>   input and 1 stops on LCD row 2 (see below).
> - **Logging.** The data of a simulator event is built in one place. `simStop` is logged only when a run was
>   stopped, and `setSpeed` when the speed changes.
> - **The CSP** has no `'unsafe-eval'` anymore, in a commit of its own. Checked in the browser with the
>   production build: the page's own `eval` is refused, and the IDE, the five scenarios, the code editor and the
>   dashboards (as a teacher and as a student) break no rule of the policy. Google's script is `gtag.js`, which
>   does not need it. The development build of the dashboards had an "eval" source map and now has a plain one.
>   In a development build Vaadin's check for development mode still tries `new Function`; it is refused, the
>   check catches that and the page goes on.
> - **Open, for a later step or a decision:**
>   - *LCD row 2.* The exercise `exercise_templates/Workshop1/name_on_lcd.xml` writes to row 2. The simulator
>     stops with its message (A12.1). The board's own library writes such a text on the last row. To decide:
>     follow the board, or keep the message.
>   - *An LED in a loop without a wait* is drawn on or off as it happens to be every 16 ms, so it flickers; on
>     the board it looks dim. The board model (A12.3) can show the share of the time it was on.
>   - A hidden tab stands still: the frame loop is the browser's. The new texts are in Dutch and English only.
> - **Checked:** 73 unit tests of the runner (the program runner with a clock the test sets, the simulation
>   runner with a scenario that counts its steps, the interpreter's loader, the functions a program gets, the
>   example programs), and 63 checks in the browser on the development and the production build: the 29 of
>   A12.1 again, the 10 of the social robot again, and 24 new ones for this step.

> **A12.3 done** (on `develop`).
> - **One pin table**, in `shared/types/board_pins.ts`: per board the pin names, what each pin can do, which
>   names are one pin, the voltage, the highest analog value and the built-in parts. The pin block reads it (the
>   Blockly bundle sets it as the global `DwenguinoBoardPins`), and the simulator imports it. The tables in
>   `BoardState` and in `generators/arduino.js` are gone. A test reads the header files of the three cores and
>   checks that two names are one pin in the table exactly when the core gives them one number.
> - **The board model** (`simulation/board_state.ts`, TypeScript). A pin is a pin of the real board: SW_N and
>   SERVO_6 are both D16 on the Dwenguino, and D13 on the Halberd is another pin than on the Dwenguino. A pin
>   holds what the program puts on it (a level, a PWM value, a servo signal, a tone, data) and what a part
>   puts on it (a button, a sensor); a read gives the one that was set last. A part sees only its kind of
>   signal: a servo does not move on a level. The LCD, the motors and a sonar are on no pin of their own and
>   keep their state in the model; the motors and the pen of the drawing robot moved off the pins.
>   A pin has no mode: the model writes down what the program used each pin for in this run.
> - **The selected board is simulated.** A change of the board stops a run and shows the scenario again with
>   that board. The Dwenguino V3 has the parts of the Dwenguino, and PWM on every GPIO. The Halberd has one RGB
>   LED and four servo connectors; every LED name is the green of its LED.
> - **Notes** (they never stop a run; each once per run, at most 12): one pin used for two things at once, with
>   the pin and both uses; a text for an LCD row that does not exist, which is written on the last row as on
>   the board; an LCD or a motor block on a board without that part; a pin the board does not have. The notes
>   are listed under the buttons, next to the note for slow motion. The stop for LCD row 2 of A12.1 is gone.
> - **The picture** of the board is built from its parts. The V3 and the Halberd have a plain drawing
>   (`img/board/dwenguino_v3.svg`, `halberd.svg`) of the same shape as the picture of the Dwenguino; a better
>   picture can replace a file without a change in the code.
> - **An LED is as bright as the share of the time its pin was high** in the last step of the scenario, and a
>   PWM value shows as that share. An LED in a loop without a wait is dim and no longer flickers. When the run
>   stands still (a pause, a step, the end) the LEDs show the level of that moment.
> - **Sound:** one audio context for the page, made when a sound is first asked for. The board picture and the
>   buzzer part of the social robot use it. (Blockly makes three of its own for its click sounds.)
> - **Pins in the generated JavaScript** are the names, as words: `digitalWrite(LED0, 1)`. A word is the old
>   number of the pin when it had one and else the name as a text, and the board reads both as the name. So a
>   program can still count with pins (a loop from LED0 to LED7), and a pin from a number block or an old
>   number still works. A variable cannot take the name of a pin. Four generators put the pin between quotes,
>   which broke a pin from a variable; they no longer do. 33 JavaScript snapshots changed and were reviewed; no
>   C++ snapshot changed.
> - **Choices made while building** (not asked before; easy to change):
>   - Two uses of one pin are "two things at once" with one exception: a program may read back a pin it writes
>     (to toggle an LED), as long as no part puts a value on that pin.
>   - `analogWrite` on a pin without PWM gives low below 128 and high from 128 on, as the boards' cores do.
>   - A tone plays on the pin it is given; the buzzer of the board sounds for the pin BUZZER only.
>   - A part of the social robot that senses something puts its value on its pin at the start of a run too, not
>     only when it changes.
>   - The riding robot does not drive on a Halberd (no motors), with a note.
> - **Not in this step:** the voltage and the highest analog value are in the table and are not used yet (the
>   breadboard, A12.7 and A12.8). The servo connectors of the Halberd are drawn and are not parts that move.
>   The conveyor and the plotter got only what the new model needs (A12.6 decides on them). The new texts are
>   in Dutch and English only.
> - **Seen, not changed:** the banner that says the simulation stops when the program is changed lies over the
>   list of block categories. Its layout is older than A12; A12.5 (the controls bar) is the place for it.
> - **Checked:** 625 unit tests of the frontend (89 new), among them the board model (37), the runner with the
>   board and its notes (32), the functions a program calls (16), the picture of each board (15), the parts of
>   the social robot on the model (13), every example program on each of the three boards, and for every block
>   of the toolboxes that the simulator has the functions it calls. In the browser, on the development and
>   the production build: 27 new checks (the three pictures, the notes, a board change during a run, PWM per
>   board, a dim LED, counting with pins, one audio context, the social robot), the 23 of A12.1 (LCD row 2 is
>   now a note), the 24 of A12.2 and the 10 of the social robot.

> **A12.4 done** (on `develop`).
> - **A scenario is one folder** of `scenario/` with a manifest (`manifest.ts`): its name, the id of its label,
>   its icon, its toolbox file, the built-in parts of the board it needs, the names of the functions it gives a
>   program, the version of its document, and how its code is loaded. The registry
>   (`simulation/scenario_registry.ts`) is the list of the manifests: a new scenario is its folder, plus an import
>   and its name in that list. The picker, the toolbox, the functions of the sandbox and the check against the
>   board all read the manifest; no other file names a scenario. (Its label is a text like any other, in
>   `ide_messages.ts`.)
> - **The contract** (`scenario/scenario.ts`): `init`, `update(dt)`, `render`, `reset`, `setRunState`,
>   `destroy`, `getSettings` / `applySettings`, `getDocument` / `applyDocument`. The scenarios of before this
>   step keep their own methods: their base class answers the contract with them. Only the plain board is
>   written against the contract itself.
> - **Loaded when chosen.** The page fetches the code of no scenario when it opens. Choosing a scenario fetches
>   its file (`scenario-<name>`) once. The plain board is part of the page itself, so there is always something
>   to show. When a file cannot be fetched, the user is told, the plain board is shown, the project stays at the
>   scenario that was chosen, and choosing it again tries again. Of several quick choices only the last is shown.
>   Opening a project waits for its scenario (at most 4 seconds) before it counts changes, so opening is no change.
> - **Sizes** (production build, in bytes, gzipped between brackets). The IDE bundle went from 1,404,566
>   (361,566) to 390,086 (113,274). three.js is a file of its own, 593,375 (147,156), and is fetched only with
>   the gripper, which is behind its flag. The scenarios: social robot 128,848 and 96,854 for interact.js,
>   gripper 70,723 (with three.js), conveyor 25,260, spirograph 18,693, plotter 9,953, wall 6,842, riding
>   robot 4,289. `csvtojson` was imported and not used: it is out of the packages.
> - **The sandbox** keeps only the functions of the board. A scenario gives its own: the social robot the LED
>   matrix, the conveyor the LED strip and the colour sensor, the plotter its motors and pen. A block of a
>   scenario that is not the one shown does nothing, the run goes on, and a note names the scenario the block
>   belongs to (as for a part the board does not have, A12.3). Two functions that no block called are gone.
> - **The plain board** ("Board only"): the picture of the selected board, with the sonar under it. A new
>   project, a project that names no scenario and a project file without one start with it.
> - **A scenario that does not fit the board** is greyed out in the picker and can still get the focus: its
>   tooltip and its name for a screen reader give the reason, and choosing it shows the reason as a message.
>   The riding robot (with and without wall), the spirograph and the conveyor need the motors. When the board
>   changes to one the scenario does not fit, the simulator shows the plain board and says why; it does not
>   go back by itself when the board changes again. A project that names a scenario that cannot be chosen (the
>   plotter, an unknown name) opens with the plain board.
> - **The scenario document:** `scenarioDocuments` in the saved project, the project file and the drafts: per
>   scenario name `{ version, data }`. The limits are in `shared/types/scenario_document.ts`: 20 scenarios,
>   100,000 characters of JSON per document, 12 levels deep, plain JSON values only. The server refuses what is
>   outside them; a project file drops such a document and keeps the rest. A document of a scenario that is
>   not loaded, or of a newer version than the scenario knows, is kept as it is. No scenario writes one yet.
> - **The impact of the change of the saved project** (as agreed in A11):
>   - No saved project changes, and nothing has to be converted. A project without the field reads as "no
>     documents".
>   - The server never checked the scenario's name against a list, so `board` needs no change there. The
>     default for a save that names none went from the spirograph to the plain board; the IDE always names one.
>   - A page of before this step (left open over a deploy) sends no documents: the server keeps the ones it
>     has. Such a page shows a project at `board` with the spirograph, as it does for any name it does not know.
>   - After a step back to the version before, the field stays in the database and is not read.
>   - The dashboards read the name of the scenario only to pass it on; they show nothing of it.
>   - The largest project grows by at most 2 MB of documents; the limit of a request is 2 MB (`BODY_LIMIT_KB`),
>     so the request limit is reached first. To look at again when the breadboard writes documents (A12.7).
> - **Leaving a scenario leaves nothing behind.** `destroy` is called on the scenario that is left. Measured in
>   the browser over 60 changes of scenario, each with a run: the same number of listeners on the window and
>   the document, timers, frames asked for, observers and elements after 2 rounds as after 12. One leak was
>   found this way and fixed: the spirograph watched the size of its pane once more at every visit.
> - **Choices made while building** (not asked before; easy to change):
>   - The file names of the parts that are loaded later carry their name in the production build too
>     (`scenario-wall…`, `monaco…`), where they had a number.
>   - The toolbox files were not merged: the plain board and the riding robot use `moving.xml`. Their names are
>     the keys of the generator snapshots; the doubles go with A12.6.
>   - The plotter is in the registry and cannot be chosen; the conveyor stays as it was. A12.6 decides on both.
> - **Not in this step:** the scenarios of before are not rewritten against the contract (the social robot in
>   A12.10, the gripper in A12.11). The new texts are in Dutch and English only.
> - **Checked:** 726 unit tests of the frontend (101 new: the registry, the store, the document's limits, every
>   scenario folder against its manifest, the plain board, the moved functions, the runner with the contract,
>   the spirograph when left) and 341 of the backend (the documents on the save route). The smoke test: 8,
>   one new (the plain board at the start, a scenario's code fetched when chosen). In the browser, on the
>   development and the production build: 55 new checks (loading on demand, each scenario after a reload,
>   greyed-out scenarios, a board change, the notes for blocks of another scenario, a failed fetch, quick
>   choices, the leak figures, the gripper with its flag), and again the 23 of A12.1, the 24 of A12.2, the 27
>   of A12.3 (one changed: the riding robot can no longer be chosen with the Halberd) and the 10 of the social
>   robot.

> **A12.5 done** (on `develop`).
> - **The controls bar** is a Lit part, `dwengo-sim-controls` (`dashboards/js/src/components/ide/sim_controls.ts`;
>   what it shows in each state is in `sim_controls_model.ts`, tested without a browser). Real buttons with their
>   words; only the ones that can be used; the state in words with a coloured dot, announced to a screen reader;
>   the speed as a list; an error in a red strip under the bar (an alert) and notes in a yellow one (a status).
>   `simulation_controls_controller.js` fills the bar and acts on its events (from 686 to 482 lines).
> - **The scenario picker** (`scenario_picker.ts`) is a button with the icon and the name of the chosen scenario
>   that opens a list with every name. With the keyboard: Enter or an arrow opens it, the arrows, Home and End
>   move, Enter chooses, Escape and Tab close it. A scenario that does not fit the board is grey with the
>   reason under its name; choosing it changes nothing and shows the reason under the bar.
> - **The board picture** (`scenario/dwenguino_board_simulation.js`) fills its pane, up to 520 px wide: on a
>   desktop it was 251 px with buttons of 15 px and is 520 px with buttons of 42 px; on a phone of 390 px it
>   was 105 px with buttons of 10 px and is 370 px with buttons of 30 px. Every part is placed in shares of
>   the picture. The five buttons are buttons: Tab reaches them, Space or Enter holds one down as long as the
>   key is down (while paused the key switches it, so that the keyboard is free for Step). Every LED, the LCD,
>   the buttons and the sound button have a name for a screen reader, and an LED says whether it is on. The
>   sonar is next to the picture or under it, whichever leaves the larger picture.
> - **A scenario with a field** (riding robot, wall, spirograph) has the field above and the board under it
>   (`makeFieldAndBoard` in the base class). Nothing lies over the field any more.
> - **No notice at the blocks.** The text over the list of block categories is gone, with its message
>   `simulator.alertDebug`. A change of the program stops the run, and the note under the bar says why.
> - **The accessibility scan** is axe-core, a new development dependency (in Dependabot's `tooling` group). The
>   smoke test scans the simulator pane stopped, running, with the list open and in a scenario with a field. The
>   first scan found three kinds of controls without a name, now named: the sonar's slider and number, the
>   spirograph's colour, and the counters of the social robot's parts.
> - **Findings:** 22, 23 and 24 are closed. Of 25: the riding robot uses its pane and nothing is cut off; the
>   conveyor (A12.6 decides on it) and the social robot's stage (A12.10) are as they were.
> - **Choices made while building** (not asked before; easy to change):
>   - The first button of a paused run keeps the word "Start"; it goes on with the run.
>   - The bar keeps its size in every state: the buttons and the state word of the other states take their room
>     without being shown. So nothing moves under the pointer when the state changes.
>   - A double click on Start does not land on Stop, which takes Start's place: the second click is ignored.
>   - After a state change the keyboard focus stays in the bar: on the same button when it is still there,
>     else on Pause during a run and on Start otherwise, never on Stop.
>   - In a bar narrower than 640 px the state is the coloured dot alone, with the word as its title and for a
>     screen reader. The speed has no visible label (it has one for a screen reader). A bar of 636 px is one
>     row; one of 546 px, and the bar on a phone, are two. A name that does not fit the picker is cut off: of
>     the six only "Bewegende robot met muur", seen in bars of 636, 679 and 696 px (a window of 1280 to
>     1400 px); the whole name is in the list and in the button's title.
>   - With only the usable buttons there is no Stop after a run has ended, so an error message stays until the
>     next run or another scenario.
>   - The board picture stays in the older code (jQuery, the page's own elements, the same ids and classes), with
>     an observer of its pane's size that is freed when the scenario is left. The conveyor's board has no sonar.
>   - The spirograph is drawn as large as its field allows, in the middle, and its base plate scales with it.
>     Its colour and two buttons got a box that fits their texts (on a phone the texts ran over the edge).
> - **Seen, not changed:**
>   - On a phone the board's buttons are 26 to 30 px, under the 44 px that a finger needs to hit easily. They are
>     drawn where the real board has them; larger ones would overlap.
>   - On a screen of 360 px the IDE's header is 387 px wide, so the page is shown a little smaller. This is
>     older than A12.5; nothing of the simulator is wider than the screen.
>   - The scanner cannot decide on the contrast of a note whose last line is a single word (it reports
>     "partially overlaps"); nothing overlaps, and the contrast is 7.1 to 1.
> - **Not in this step:** the riding robot's world in centimetres and the fate of the conveyor (A12.6), the
>   social robot's own panes and menus (A12.10). The new texts are in Dutch and English only.
> - **Checked:** 757 unit tests of the frontend (31 new: the buttons of each state, the focus after a state
>   change and the keys of the list; the board picture's buttons by key, its names for a screen reader, its
>   size in a wide, a narrow and a very large pane, its observer freed; the spirograph's base plate) and 341
>   of the backend. The smoke test: 10, two new (start, step and a board button by keyboard alone; the scan
>   with axe-core, also with the list open) and two moved to the new controls. In the browser, on the
>   development and the production build: 136 new checks (the buttons and words of each state, a double click,
>   every step of the keyboard route from the top of the page to the board's buttons, the picker by keyboard,
>   greyed-out scenarios, the error and note strips, an edit during a run, the divider, the picture inside its
>   pane in every scenario and for every board, phones of 390 and 360 px with a finger on a board button, the
>   bar as high in every state and scenario, and 24 scans with axe-core: no violations), and again the 24 of
>   A12.1 (23 before: an error message now stays until the next run), the 24 of A12.2, the 27 of A12.3,
>   the 55 of A12.4 and
>   the 10 of the social robot, read through the new controls. After 60 more scenario switches with a run each,
>   the page holds as many listeners (47), timers (1), observers (25) and elements (623) as before them. The
>   IDE bundle is 386,587 bytes (112,448 gzipped), from 390,086 (113,274).

The breadboard (A12.7 to A12.9) is about half of the work of A12. A12.2 to A12.6 can go to production step by
step; each of them leaves the simulator working.

**Asked at the start of a step.** Every step with a design choice starts with a question to you, with the
options explained, and the answer is written under "Decided". Known so far:

| Step | Question |
|------|----------|
| A12.2 | Asked and answered: see "Decided for A12.2". |
| A12.3 | Asked and answered: see "Decided for A12.3". |
| A12.4 | Asked and answered: see "Decided for A12.4". |
| A12.5 | Asked and answered: see "Decided for A12.5". |
| A12.6 | The conveyor's blocks also generate C++ for the real conveyor. Do they stay in a toolbox once the scenario is gone? Before the removal: a count of the saved projects that use the conveyor (a read-only query on production, with your approval). |
| A12.7 | The first set of parts. A breadboard as in real life (holes, rows, rails), a schematic, or both. How a wire is drawn on a touch screen. |
| A12.8 | The limits: the current an LED and a pin can take, for each board. |
| A12.9 | What too much current does: the LED breaks until Stop, or only a warning. Whether the pupil gets a meter to measure voltage and current. |
| A12.10 | How a robot part is connected: by choosing a pin as today, or with wires. |
| A12.11 | What a pupil programs. `HalberdGripper` is firmware for a gripper that gets its commands over Bluetooth (axes, poses, sensors), so which of it becomes blocks has to be defined first. Which sensor readings the simulation gives. How a grasp is decided: by a rule, or by a physics engine. |

**Needed from you**
- A12.3: done with plain drawings and the parts as read from the cores. Still welcome: a real picture of the
  Dwenguino V3 and of the Halberd (2358 x 1887, as `img/board/dwenguino.png`), and a look at the list of parts.
- A12.4: a look at the name of the plain board ("Board only", in Dutch "Alleen het bord") and at its icon
  (`img/scenarios/scenario_board.svg`): both are a first choice.
- A12.5: a look at the new bar and the board on your own phone and with your own keyboard. The choices under
  "Choices made while building" are a first version: say what you want different.
- A12.11: a 3D model of the gripper with its joints (from the CAD files), and the definition of the gripper blocks.

## What we are deliberately **not** doing
- No emulation of the compiled program in the browser (an AVR emulator such as avr8js). Every run would wait for a
  compile, and it exists only for the classic Dwenguino's chip, not for the V3 or the Halberd. So code written
  in the code view is not simulated (A12).
- No capacitors, coils or behaviour over time in the breadboard's circuit solver, and no embedded SPICE (A12).
- No new editor shell or framework rewrite. No microservices beyond the compile worker. No Kubernetes.
- No breaking up `DwenguinoBlockly` or moving everything to TypeScript just for neatness. Change those files only when a task requires it.
- No `strict: true` across the whole repo at once. Do enable `noImplicitAny` for `backend/` after A2.
- No C++ language server for the code view (clangd as WebAssembly in the browser, or a clangd service on the
  server). It would give exact completions and errors while typing, but the browser would have to download clangd
  plus the board's headers (the ESP32 core alone is 81 MB, with 400 headers). A server-side clangd would be a
  second service that parses student code and needs the same isolation as the compile worker (A5). The catalog
  in A9.5 plus the compile markers in A9.6 cover what students need; reconsider only if they prove too limited.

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

> **B1 (13 December):** `.github/workflows/ci.yml`. Differences from the row above:
> - **It also runs the browser smoke test (A4.3)**, on the server it has just built. Pull requests get no image
>   (B2), so this is their only check in a browser, and B3 merges on the word of these checks. The compile test
>   in it is skipped: the runner has no AVR toolchain. B2 runs it against the image.
> - **Node 24**, the version in the `Dockerfile`, and `npm ci --ignore-scripts` like the `Dockerfile`.
> - **MongoDB and Chrome for the tests** are downloaded in a step of their own and cached, so no test waits for a download.
> - **The actions are pinned to a commit.** B3 keeps the pins up to date.
> - **`unified` gets the workflow with the next merge from `develop`.** Until then only `develop` and pull requests are checked.

> **B2 (13 December):** `.github/workflows/image.yml` and `tests/smoke/run_against_image.sh`. Differences from the row above:
> - **The smoke test is the Puppeteer one of A4.3**, not Playwright. The script starts the image with a MongoDB next
>   to it and runs the test against it, with the compile test. It runs the same way on a developer machine.
> - **Nothing is pushed when the smoke test fails.**
> - **Plain `docker` commands**, no build actions from others: the job may write to the registry, so it uses as
>   little outside code as possible and restores no cache from an earlier run.
> - **Layers are reused from the branch's previous image** (`--cache-from`), so a push does not download the
>   toolchains again and does not store them again. The weekly run and a run started by hand reuse nothing.
> - **The weekly run rebuilds `unified` only**, and only once `unified` has the workflow. `develop` gets the
>   base image's updates with its next push.
> - **Visibility:** a new package on GHCR is private until someone changes that in its settings. Storage of
>   container images on GHCR is free at the moment, also for private ones; GitHub promises a month's notice
>   before that changes.
> - **Not done yet: removing old `:sha-` tags.** Every push adds one. Decide on a rule (for example: keep the
>   last 20) once the size per push is known.

> **B3 (13 December):** Dependabot, with `.github/dependabot.yml` and the job `merge-tooling-updates` in `ci.yml`.
> - **Dependabot, not Renovate** (decided 13 December): it is part of GitHub, so nothing is installed and no
>   outside party gets write access. The price is that it does not merge by itself; the job in `ci.yml` does.
> - **Every Monday, on `develop`**, and no release younger than 7 days:
>
>   | Group | What | Minor and patch |
>   |---|---|---|
>   | `tooling` | Build and test tools: Babel, webpack and its loaders, TypeScript, Jest, Puppeteer, the type packages (57 packages) | **Merged automatically** when CI passes |
>   | `browser` | The other development packages: what ends up in the bundles (Blockly, Lit, Vaadin, Monaco, …; 42 packages) | One pull request to review |
>   | `server` | `dependencies`: the packages of the running server (12 packages) | One pull request to review |
>   | `actions` | The actions in `.github/workflows` | One pull request to review |
>
>   A major update comes as a pull request of its own.
> - **"Dev-dependency updates" in the row above means the `tooling` group.** Since A10.11 the libraries in the
>   bundles are development packages too, and those go to pupils' browsers: they are not merged unseen.
>   To widen it, move patterns from `browser` to `tooling` in `dependabot.yml`.
> - **The job merges only when all of this holds:** the tests of that same commit passed; the pull request is
>   Dependabot's and nobody else pushed to it; it is the `tooling` group; no major update is in it; and
>   `package-lock.json` is the only changed file (`package.json` changes only for an update outside the allowed
>   range). Anything else is left open, with the reason in the run's summary.
> - **After a merge the job starts the image build** (`image.yml`) for `develop`: GitHub starts no workflow for
>   a merge that a workflow did. Jenkins gets its webhook as for any push.
> - **Not for the Docker base image.** `node:24-bookworm` is a moving tag that the weekly rebuild follows (B2);
>   a new Node major is a deliberate change.
> - **To switch it on:** put `.github/dependabot.yml` on `unified`. It is a commit of its own, so it can be
>   cherry-picked. Dependabot then runs at once and after that every Monday.
> - **Security updates** are a separate setting of the repository and always target `unified`; the alerts
>   GitHub reports at a push are about `unified`, which is behind `develop`.

> **B4 (13 December):** in `ci_setup`, folder `staging/`.
> - **A script on a timer, not Watchtower and not a deploy job over SSH.** GitHub's runners cannot reach the CI
>   server, so the server asks the registry itself. `follow.sh` is run by cron every two minutes: it pulls the
>   tag and replaces the container only when the tag points at a new image. It needs no extra container with
>   the Docker socket, which is what Watchtower would be.
> - **A third site next to Jenkins' two:** `/staging/next/`, container `blockly_next_server`, port 12035 (this
>   machine only), `next.env`, its own database name and cookie name.
> - **Rollback:** a tag in `/var/environments/blockly_next_server.tag` keeps the site on that version until the
>   file is removed.
> - **Tested with stand-in images** against a registry on a developer machine: first start, no change, a moved
>   tag, a pinned tag and back, a wrong tag, a tag that does not exist, two runs at once, and the settings file
>   with quotes and a value over several lines.
> - **Done on the CI server (13 December):** `/var/environments/next.env`, a copy of `dev.env` with the address
>   `/staging/next`, the database `dwenguinoblockly_next_db`, its own cookie name and new secrets; and the
>   `location /staging/next/` block in nginx (the file before the change is kept in `/root`). The two Jenkins
>   sites and Jenkins itself answered as before after the reload.
> - **Running since 14 December.** The server has a registry login with a read-only token (it is in
>   `/root/.docker/config.json`; when the token expires the pulls fail and the login must be repeated). The
>   scripts are a checkout in `/opt/ci_setup`; the cron line is `/etc/cron.d/blockly-follow` and writes to
>   `/var/log/blockly-follow.log`, one line per change and nothing otherwise. Checked on the server: the first
>   start (about two minutes, most of it the download), `/healthz` and the IDE page through nginx, a pin to an
>   older `:sha-` tag and back (about 30 seconds each), a run started by cron, and the two Jenkins sites
>   answering as before. The push of a2ebd918 then showed the whole chain: the image run finished at 05:21:07
>   UTC and the site ran that revision, healthy, at 05:22:35.
> - **What this site cannot do:** school and Google logins do not work unless its address is registered with
>   the provider; the test logins do. Like the development site, it empties its database at every start
>   (`ERASE_DATABASE_ON_SYNC=true`, copied from `dev.env`).
> - **Seen on the CI server:** Docker's build cache holds 1.2 TB of the 1.8 TB disk (84% full). It is left
>   from Jenkins' image builds; `docker builder prune` frees it and only makes the next Jenkins build slower.
> - **At the switch (B5)** the same script runs the two existing sites (`dev.env` on 12033 with `:develop`,
>   `staging.env` on 12034 with `:prod`).

## Jenkins and GitHub Actions side by side (until B5)

Jenkins keeps doing everything it does today until the new pipeline has proven itself. B1–B4 are built so
that nothing they add shares a trigger, an image name, a container, a port or a URL with Jenkins. Moving
away from Jenkins (B5) is one deliberate step, taken only when you say the new pipeline is stable.

| | Jenkins (stays as it is) | GitHub Actions (new) |
|---|---|---|
| Starts on | The GitHub webhook for a push to `develop` ("Dev build trigger"); every night for `unified` ("T and I build"); by hand for production | GitHub's own push and pull-request events. No webhook, nothing on the CI server |
| Image | Built on the CI server: `blockly_development_server`, `blockly_staging_server`. Production: `tomneutens/blockly_production_server` on Docker Hub | B2: `ghcr.io/dwengovzw/blockly`. Another registry and another name; neither side pulls the other's image |
| Sites on the CI server | `/staging/develop/` (port 12033), `/staging/tandi/` (port 12034) | B4: a container and port of its own (`blockly_next_server`, 12035) behind a path of its own (`/staging/next/`), with its own database name |
| Production | The manual job and the runbook `PRODUCTION_DEPLOY.md` | Not touched before C2 |

Rules while both run:
- **The `Dockerfile` is shared.** Both pipelines build it, so a change to it is tested by both. Do not add
  build arguments or files that only one of them provides.
- **Nothing in this repo that Jenkins reads is removed:** the `Dockerfile`, `.dockerignore`,
  `deploy/install_compilation_toolchains.sh`. `.github/` is not in the build context, so a change to a
  workflow does not rebuild anything on Jenkins.
- **No required checks or branch protection yet.** A red check from a pipeline that is still being tuned
  must not block a merge or a Jenkins deploy.
- **The schedule (weekly rebuild) and the dependency updates (B3) only work from the default branch**,
  `unified`. They start when `develop` is merged into `unified`; until then only pushes and pull requests
  start a run.
- **B3 merges on the word of the checks**, so it merges only the build and test tools by itself, and only
  into `develop`. Every merge into `develop` also starts Jenkins' Dev build, which is why the updates are
  grouped per week.
- **B4 deploys by pulling.** GitHub's runners cannot log in to the CI server, so the server fetches the
  `:develop` image itself. The site Jenkins deploys stays where it is.

**The switch (start of B5), when you confirm it:** point `/staging/develop/` and `/staging/tandi/` at
containers that run the GHCR image, disable the three Jenkins jobs (do not delete them yet), and keep
Jenkins stopped but in place for two weeks. Going back in that time is re-enabling the jobs and starting
"Dev build trigger". What to look at before confirming:
- CI and the image build have been green on real changes for two weeks or more, and a red run was a real fault.
- `/staging/next/` showed each merge into `develop` within minutes and behaved like the site Jenkins deploys.
- One rollback to an older `:sha-<short>` tag was tried on `/staging/next/`.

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
