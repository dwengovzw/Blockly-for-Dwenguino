/**
 * The error a MicroPython program stopped with, read from what it printed (A18.4). Without the
 * DOM; tested in tests/unit/.../micropython/python_error.test.js.
 */

export interface PythonError {
    /** The kind of error, e.g. "NameError". */
    type: string;
    /** What MicroPython says about it, e.g. "name 'x' isn't defined"; "" when it says nothing. */
    message: string;
    /** The line of `file` the error is on, or null when the traceback names none in it. */
    line: number | null;
}

const START = "Traceback (most recent call last):";

/** The last error in `output`, or null when the program printed none. `file` is the program's file on the board. */
export function readPythonError(output: string, file = "main.py"): PythonError | null {
    const start = output.lastIndexOf(START);
    if (start < 0) {
        return null;
    }
    const lines = output.slice(start + START.length).split(/\r?\n/).filter((line) => line.trim() !== "");
    let line: number | null = null;
    for (const text of lines) {
        const frame = /^\s+File "([^"]*)", line (\d+)/.exec(text);
        if (frame) {
            if (frame[1] === file) {
                line = Number(frame[2]); // the deepest frame in the program itself
            }
            continue;
        }
        if (/^\s/.test(text)) {
            continue;
        }
        const error = /^([A-Za-z_][A-Za-z0-9_.]*)(?::\s?(.*))?$/.exec(text);
        if (error) {
            return { type: error[1], message: (error[2] ?? "").trim(), line };
        }
        return null;
    }
    return null;
}
