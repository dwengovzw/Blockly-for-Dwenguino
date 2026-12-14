# JS-Interpreter

The simulator runs the JavaScript that the blocks generate in this interpreter, step by step and
without access to the page (REFACTORING_PLAN.md, A12.2).

- **Source:** https://github.com/NeilFraser/JS-Interpreter, the author's own repository. There is no
  official npm package; the npm package `js-interpreter` is a repackaging by someone else.
- **Commit:** `7577f0e9c6402f59cf0849b45a03e3df92039021` (11 December 2026).
- **Files:** `interpreter.js` (Apache 2.0, see `LICENSE`) and `acorn.js` (the ES5 parser that comes
  with it; MIT, see its header). Both are copied unchanged. The repository's compressed file
  `acorn_interpreter.js` is not used: it runs about half as fast.
- **Loaded by:** `../../src/simulation/js_interpreter.js`, the only file that imports them.
- **Update:** by hand. Copy the two files and `LICENSE` from a newer commit, change the commit above,
  and run `npm run test-frontend`. Security notices are posted at
  https://groups.google.com/g/js-interpreter-announce.
