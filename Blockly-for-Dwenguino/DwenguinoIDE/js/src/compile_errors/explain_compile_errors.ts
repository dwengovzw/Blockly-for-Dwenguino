/**
 * Turns compiler output (avr-gcc, arduino-cli) into short explanations for students.
 *
 * Only the reason is recognised here; the texts live in the message files under
 * `compileErrors.<key>`, with %1, %2 for the parts taken from the compiler message.
 */

export interface CompileErrorExplanation {
    /** Message key under `compileErrors`, or "unknown". */
    key: string;
    /** Parts of the compiler message that the explanation shows, in order (%1, %2, ...). */
    params: string[];
    /** The file the compiler names (without its folder), or null (linker errors). See isSketchFile. */
    file: string | null;
    /** Line in that file, or null when the compiler gives none (linker errors). */
    line: number | null;
    column: number | null;
    /** The compiler's own message, without the file name. */
    raw: string;
}

interface Rule {
    key: string;
    pattern: RegExp;
    /** Turns the pattern's groups into the explanation's params. Default: the groups as they are. */
    params?: (match: RegExpMatchArray) => string[];
}

/** The last identifier in a declaration such as `int a` or `void f(int)`. */
function declaredName(declaration: string): string {
    const withoutParams = declaration.replace(/\(.*$/, "");
    const names = withoutParams.match(/[A-Za-z_]\w*/g);
    return names ? names[names.length - 1] : declaration;
}

// Order matters: the first rule that matches wins, so specific rules come before general ones.
const RULES: Rule[] = [
    { key: "missingSemicolon", pattern: /expected (?:',' or ';'|';') (?:before|at end of)/ },
    { key: "notDeclared", pattern: /'([^']+)' was not declared in this scope/ },
    { key: "notAType", pattern: /'([^']+)' does not name a type/ },
    { key: "missingCloseBrace", pattern: /expected '}' at end of input/ },
    { key: "extraCloseBrace", pattern: /expected declaration before '}' token/ },
    { key: "functionInFunction", pattern: /a function-definition is not allowed here/ },
    { key: "missingParenthesis", pattern: /expected '\)' before/ },
    { key: "unclosedText", pattern: /missing terminating (["']) character/ },
    { key: "strayCharacter", pattern: /stray '([^']+)' in program/ },
    {
        key: "declaredTwice",
        pattern: /(?:redeclaration|redefinition|conflicting declaration) of '([^']+)'/,
        params: (m) => [declaredName(m[1])],
    },
    {
        key: "declaredTwice",
        pattern: /conflicting declaration '([^']+)'/,
        params: (m) => [declaredName(m[1])],
    },
    { key: "wrongType", pattern: /(?:invalid conversion|cannot convert) from '([^']+)' to '([^']+)'/ },
    { key: "wrongType", pattern: /cannot convert '([^']+)' to '([^']+)'/ },
    { key: "tooManyArguments", pattern: /too many arguments to function '([^']+)'/, params: (m) => [declaredName(m[1])] },
    { key: "tooFewArguments", pattern: /too few arguments to function '([^']+)'/, params: (m) => [declaredName(m[1])] },
    { key: "returnWithoutValue", pattern: /return-statement with no value/ },
    { key: "returnValueFromVoid", pattern: /return-statement with a value, in function returning 'void'/ },
    { key: "elseWithoutIf", pattern: /'else' without a previous 'if'/ },
    { key: "notAssignable", pattern: /lvalue required as left operand of assignment/ },
    { key: "breakOutsideLoop", pattern: /(?:break|continue) statement not within/ },
    { key: "missingValue", pattern: /expected primary-expression before '([^']+)' token/ },
    // A library that only the Halberd has (the gripper blocks), compiled for another board.
    { key: "halberdLibrary", pattern: /(Halberd\w*)\.h: No such file or directory/ },
    { key: "missingFile", pattern: /([^\s:]+): No such file or directory/ },
    { key: "undefinedFunction", pattern: /undefined reference to [`']([^'`(]+)/ },
];

/** `file:line:col: error: message` (column optional), and linker lines without a position. */
const ERROR_LINE = /^(?:.*?[\\/])?([^\\/:\s]+):(\d+)(?::(\d+))?:\s*(?:fatal )?error:\s*(.*)$/;
const LINKER_LINE = /undefined reference to [`'][^'`]+'/;

/**
 * The errors in compiler output, explained, in the order the compiler reported them.
 * Notes and warnings are skipped; an error the rules do not know gets the key "unknown".
 * The same explanation for the same line is listed once.
 */
export function explainCompileErrors(trace: string): CompileErrorExplanation[] {
    const explanations: CompileErrorExplanation[] = [];
    const seen = new Set<string>();
    for (const outputLine of (trace ?? "").split(/\r?\n/)) {
        let file: string | null = null;
        let line: number | null = null;
        let column: number | null = null;
        let raw: string;
        const position = outputLine.match(ERROR_LINE);
        if (position) {
            file = position[1];
            line = Number(position[2]);
            column = position[3] ? Number(position[3]) : null;
            raw = position[4].trim();
        } else if (LINKER_LINE.test(outputLine)) {
            raw = outputLine.slice(outputLine.search(LINKER_LINE)).trim();
        } else {
            continue;
        }
        let key = "unknown";
        let params: string[] = [];
        for (const rule of RULES) {
            const match = raw.match(rule.pattern);
            if (match) {
                key = rule.key;
                params = rule.params ? rule.params(match) : match.slice(1);
                break;
            }
        }
        const id = `${key}|${file}|${line}|${params.join("|")}`;
        if (seen.has(id)) {
            continue;
        }
        seen.add(id);
        explanations.push({ key, params, file, line, column, raw });
    }
    return explanations;
}

/**
 * Whether the compiler means the program itself: the backend compiles it as sketch.cpp (Dwenguino, make) or
 * sketch-<slot>.ino (arduino-cli), and both report the lines of the program as the student wrote it. Errors
 * can also be in a library's header; their line numbers are not the program's.
 */
export function isSketchFile(file: string | null): boolean {
    return file !== null && /^sketch(?:-[A-Za-z0-9]+)?\.(?:cpp|ino)$/.test(file);
}

/** Fills %1, %2, ... in a message with the params. */
export function fillMessage(message: string, params: string[]): string {
    return message.replace(/%(\d+)/g, (placeholder, index) => params[Number(index) - 1] ?? placeholder);
}
