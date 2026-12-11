# Backend code

Make sure this folder only contains backend typescript that is not also used in the frontend. Otherwise, Webpack will bundle it into the frontend package!
## Compiling

`POST /utilities/getDwenguinoBinary`, `getHalberdBinary` and `getDwenguinoV3Binary` compile a
program and return the file for the board's bootloader, or an `error.log` attachment with the
compiler output. The work happens in `backend/compile/`:

- `compiler.ts`: checks the program (`controllers/compile_guard.ts`), runs the toolchain and
  returns the file or an error report. It does not know about Express.
- `compile_cache.ts`: compiled programs by a hash of board and code, so a program a whole class
  sends is compiled once. A program sent twice at the same time is built once. The cache is a
  folder in `COMPILE_WORK_DIR`, emptied when the process starts.
- `compile_queue.ts`: at most `COMPILE_CONCURRENCY` compiles run at the same time; others wait.
- `run_command.ts`: runs one toolchain program without a shell, with a minimal environment and
  as `COMPILE_UID`/`COMPILE_GID` when set. On timeout its whole process group is killed.

The toolchain in `backend/compilation/` is only read. Programs are built in `COMPILE_WORK_DIR`,
in build folders ("slots") that are kept between compiles: the core and the libraries are built
once per slot, after that only the program is (Dwenguino 4 s → 0.6 s, Halberd 7.5 s → 2.5 s,
V3 23 s → 9 s on a developer laptop). A board gets at most `COMPILE_CONCURRENCY` slots, of about
5 MB (Dwenguino), 70 MB (Halberd) and 95 MB (V3). Before each build the slot's previous output is
removed; a slot whose compiler was killed is thrown away; slots of an earlier process are
removed at start.

| Variable | Default | Meaning |
|----------|---------|---------|
| `COMPILE_CONCURRENCY` | CPU cores − 1 | Compiles at the same time |
| `COMPILE_QUEUE_LIMIT` | 100 | Compiles that may wait; past this the user gets "the compiler is busy" |
| `COMPILE_TIMEOUT_MS` | 60000 (V3: 120000) | Time limit for one toolchain step |
| `COMPILE_CACHE_MB` | 256 | Size of the cache of compiled programs; 0 turns it off |
| `COMPILE_WORK_DIR` | `<tmp>/dwenguino-compile` | Where programs are built |
| `COMPILE_UID`, `COMPILE_GID`, `COMPILE_HOME` | unset | Run the toolchain as this user (set in the Docker image) |
| `COMPILER_URL` | unset | Compile in the compile worker at this URL instead of in the web app |
| `COMPILER_TIMEOUT_MS` | 600000 | How long the web app waits for the worker, queue included |
| `COMPILER_PORT` | 12033 | The worker's port |

### The compile worker

`compile_worker.ts` runs the same compiler as a small HTTP service, from the same image with
another command (`node backend/dist/backend/compile_worker.js`). With `COMPILER_URL` set, the web
app sends programs there (`compile/remote_compiler.ts`); without it, the web app compiles itself,
which keeps local development simple. The web app keeps the rate limits and checks programs
before sending them; the worker checks them again.

The worker needs no secrets, database or internet. `deploy/compose.compile-worker.yml` shows how
to run it: read-only, as the image's `compiler` user, writing only to a tmpfs `/tmp`, with CPU and
memory limits, on an internal network that only the web app can reach. Never publish its port: it
has no login or rate limits.
