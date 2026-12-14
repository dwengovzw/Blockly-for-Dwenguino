/**
 * JS-Interpreter, the interpreter that runs the program of the blocks (REFACTORING_PLAN.md, A12.2).
 * The only file that loads the copy in js/lib/js-interpreter/ (see its README.md).
 *
 * The two files are scripts, not modules: each puts its result on the global object, or, where a
 * bundler offers `exports`, the parser exports it instead. Both cases are handled here.
 */
import * as acornModule from "../../lib/js-interpreter/acorn.js";
import "../../lib/js-interpreter/interpreter.js";

// A copy of what the parser exported, if anything: read as a whole, because a bundler checks
// each name that is read from an import against the file's exports, and this file has none.
const exported = Object.assign({}, acornModule);
const parser = [exported, exported.default].find((candidate) => candidate && typeof candidate.parse === "function");
if (parser && !(globalThis.acorn && typeof globalThis.acorn.parse === "function")) {
    // The interpreter looks for its parser on the global object.
    globalThis.acorn = parser;
}

/** @type {any} */
const Interpreter = globalThis.Interpreter;

// A regular expression of the program runs in the page, not in a worker thread: the blocks write
// every expression themselves (trim, replace), and what the user types into them is escaped.
Interpreter.prototype["REGEXP_MODE"] = 1;

export default Interpreter;
