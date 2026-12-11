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

The toolchain in `backend/compilation/` is only read. Programs are built in `COMPILE_WORK_DIR`.

| Variable | Default | Meaning |
|----------|---------|---------|
| `COMPILE_CONCURRENCY` | CPU cores − 1 | Compiles at the same time |
| `COMPILE_QUEUE_LIMIT` | 100 | Compiles that may wait; past this the user gets "the compiler is busy" |
| `COMPILE_TIMEOUT_MS` | 60000 (V3: 120000) | Time limit for one toolchain step |
| `COMPILE_CACHE_MB` | 256 | Size of the cache of compiled programs; 0 turns it off |
| `COMPILE_WORK_DIR` | `<tmp>/dwenguino-compile` | Where programs are built |
| `COMPILE_UID`, `COMPILE_GID`, `COMPILE_HOME` | unset | Run the toolchain as this user (set in the Docker image) |
