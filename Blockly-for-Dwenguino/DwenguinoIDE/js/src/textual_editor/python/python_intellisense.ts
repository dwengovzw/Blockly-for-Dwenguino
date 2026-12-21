/**
 * The code view's help for Python (A18.6), without Monaco: what to suggest, which call to explain
 * and what a hover says, from the description of the `dwenguino` package (python_api.ts) and the
 * program's text. monaco_python.ts turns the results into Monaco's types. Tested in
 * tests/unit/.../textual_editor/python_intellisense.test.js.
 *
 * It knows the type of the package's objects (`lcd`, `leds[0]`, `button.north`) and of a variable
 * the program makes from a class of the package (`eyes = LedMatrix()`); for anything else it has
 * no suggestions after a dot.
 */
import type { ApiCallable, ApiClass, PythonApi } from "./python_api";

export type PythonSuggestionKind = "function" | "method" | "constant" | "class" | "object" | "property" | "keyword" | "module" | "snippet";

export interface PythonSuggestion {
    label: string;
    kind: PythonSuggestionKind;
    /** A short line next to the label: the call with its parameters, or a class. */
    detail?: string;
    documentation?: string;
    insertText: string;
    /** Whether insertText is a snippet (placeholders ${1:name}). */
    snippet: boolean;
}

export interface PythonSignature {
    label: string;
    documentation: string;
    /** Where each parameter is in the label. */
    parameters: { start: number; end: number }[];
    activeParameter: number;
}

export interface PythonHover {
    code: string;
    documentation: string;
}

const KEYWORDS = ["False", "None", "True", "and", "as", "break", "class", "continue", "def", "del", "elif", "else", "except", "finally", "for",
    "from", "global", "if", "import", "in", "is", "not", "or", "pass", "return", "try", "while", "with",
    "abs", "bool", "float", "input", "int", "len", "list", "max", "min", "print", "range", "round", "str"];

const SNIPPETS: { label: string; body: string }[] = [
    { label: "from dwenguino import *", body: "from dwenguino import *\n" },
    { label: "import time", body: "import time\n" },
    { label: "while True", body: "while True:\n    $0" },
    { label: "if", body: "if ${1:condition}:\n    $0" },
    { label: "if else", body: "if ${1:condition}:\n    $2\nelse:\n    $0" },
    { label: "for range", body: "for ${1:i} in range(${2:10}):\n    $0" },
    { label: "def", body: "def ${1:name}(${2}):\n    $0" },
];

/** The modules of MicroPython a school program uses, with the functions worth suggesting. */
const MODULES: Record<string, ApiCallable[]> = {
    time: [
        { name: "sleep", parameters: [{ name: "seconds" }], doc: "Waits this many seconds; 0.5 is half a second." },
        { name: "sleep_ms", parameters: [{ name: "milliseconds" }], doc: "Waits this many milliseconds." },
        { name: "ticks_ms", parameters: [], doc: "The time since the board started, in milliseconds." },
    ],
    random: [
        { name: "randint", parameters: [{ name: "low" }, { name: "high" }], doc: "A random whole number from low to high, both included." },
        { name: "random", parameters: [], doc: "A random number from 0 up to 1." },
        { name: "choice", parameters: [{ name: "items" }], doc: "A random item of a list." },
    ],
};

/** A call as text: "print(text, row=None, column=None)". */
export function callText(callable: ApiCallable, prefix = ""): string {
    return `${prefix}${callable.name}(${callable.parameters.map((p) => (p.default === undefined ? p.name : `${p.name}=${p.default}`)).join(", ")})`;
}

function classOf(api: PythonApi, name: string | null): ApiClass | null {
    return (name && api.classes.find((c) => c.name === name)) || null;
}

/** True when the text ends inside a comment or a text between quotes: no help there. */
export function inCommentOrString(before: string): boolean {
    const line = before.slice(before.lastIndexOf("\n") + 1);
    let quote = "";
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (quote) {
            if (char === "\\") {
                i++;
            } else if (char === quote) {
                quote = "";
            }
        } else if (char === "#") {
            return true;
        } else if (char === '"' || char === "'") {
            quote = char;
        }
    }
    return quote !== "";
}

/** The parts of "button.north" or "leds[0]": names, and "[]" for an index. */
function chainParts(chain: string): string[] {
    const parts: string[] = [];
    for (const segment of chain.split(".")) {
        const match = /^([A-Za-z_]\w*)((?:\[[^\]]*\])*)$/.exec(segment.trim());
        if (!match) {
            return [];
        }
        parts.push(match[1]);
        for (let i = 0; i < (match[2].match(/\[/g) ?? []).length; i++) {
            parts.push("[]");
        }
    }
    return parts;
}

/** The class of what a chain of names gives ("button.north" is a Button), or null when unknown. */
export function typeOf(chain: string, code: string, api: PythonApi): string | null {
    const parts = chainParts(chain);
    if (parts.length === 0) {
        return null;
    }
    const first = parts[0];
    let type: string | null = api.objects.find((o) => o.name === first)?.type ?? null;
    if (!type) {
        // A variable of the program: its last "name = Class(" of a class of the package.
        const made = [...code.matchAll(new RegExp(`^[ \\t]*${first}[ \\t]*=[ \\t]*([A-Za-z_]\\w*)[ \\t]*\\(`, "gm"))].pop();
        type = made && classOf(api, made[1]) ? made[1] : null;
    }
    for (const part of parts.slice(1)) {
        type = classOf(api, type)?.attributes.find((a) => a.name === part)?.type ?? null;
    }
    return type && classOf(api, type) ? type : null;
}

const CHAIN = "[A-Za-z_]\\w*(?:\\[[^\\]\\n]*\\])*(?:\\.[A-Za-z_]\\w*(?:\\[[^\\]\\n]*\\])*)*";

/** The suggestions where the text ends; null where there is no help (a comment, a text). */
export function pythonCompletions(before: string, code: string, api: PythonApi): PythonSuggestion[] | null {
    if (inCommentOrString(before)) {
        return null;
    }
    const call = (c: ApiCallable, kind: PythonSuggestionKind, prefix = ""): PythonSuggestion => ({
        label: c.name,
        kind,
        detail: callText(c, prefix),
        documentation: c.doc,
        insertText: c.parameters.some((p) => p.default === undefined) ? `${c.name}($0)` : `${c.name}()`,
        snippet: true,
    });
    const member = new RegExp(`(${CHAIN})\\.\\w*$`).exec(before);
    if (member) {
        const parts = chainParts(member[1]);
        if (parts.length === 1 && MODULES[parts[0]]) {
            return MODULES[parts[0]].map((f) => call(f, "function", parts[0] + "."));
        }
        const owner = classOf(api, typeOf(member[1], code, api));
        if (!owner) {
            return [];
        }
        return [
            ...owner.methods.map((m) => call(m, "method")),
            ...owner.attributes.filter((a) => a.name !== "[]").map((a): PythonSuggestion => ({ label: a.name, kind: "property", detail: a.type, documentation: classOf(api, a.type)?.doc, insertText: a.name, snippet: false })),
        ];
    }
    if (/\.\w*$/.test(before)) {
        return []; // after a dot of something else: nothing known
    }
    return [
        ...api.objects.map((o): PythonSuggestion => ({ label: o.name, kind: "object", detail: o.type, documentation: classOf(api, o.type)?.doc, insertText: o.name, snippet: false })),
        ...api.functions.map((f) => call(f, "function")),
        ...api.classes.filter((c) => api.constructible.includes(c.name)).map((c) => call(c, "class")),
        ...api.constants.map((name): PythonSuggestion => ({ label: name, kind: "constant", insertText: name, snippet: false })),
        ...Object.keys(MODULES).map((name): PythonSuggestion => ({ label: name, kind: "module", insertText: name, snippet: false })),
        ...KEYWORDS.map((word): PythonSuggestion => ({ label: word, kind: "keyword", insertText: word, snippet: false })),
        ...SNIPPETS.map((s): PythonSuggestion => ({ label: s.label, kind: "snippet", insertText: s.body, snippet: true })),
    ];
}

/** What a name before "(" or under the pointer is: a function, a class, or a method of the chain before it. */
function findCallable(name: string, ownerChain: string | null, code: string, api: PythonApi): { callable: ApiCallable; prefix: string } | null {
    if (ownerChain) {
        const parts = chainParts(ownerChain);
        if (parts.length === 1 && MODULES[parts[0]]) {
            const found = MODULES[parts[0]].find((f) => f.name === name);
            return found ? { callable: found, prefix: parts[0] + "." } : null;
        }
        const owner = classOf(api, typeOf(ownerChain, code, api));
        const method = owner?.methods.find((m) => m.name === name);
        return method && owner ? { callable: method, prefix: owner.name + "." } : null;
    }
    const found = api.functions.find((f) => f.name === name) ?? api.classes.find((c) => c.name === name && api.constructible.includes(c.name));
    return found ? { callable: found, prefix: "" } : null;
}

/** The code with every character inside a text ("...", '...') replaced by a space, so that a comma or bracket in it does not count. */
function withoutTexts(code: string): string {
    let out = "";
    let quote = "";
    for (let i = 0; i < code.length; i++) {
        const char = code[i];
        if (quote) {
            if (char === "\\" && i + 1 < code.length) {
                out += "  ";
                i++;
            } else if (char === quote || char === "\n") {
                quote = "";
                out += char;
            } else {
                out += " ";
            }
        } else {
            if (char === '"' || char === "'") {
                quote = char;
            }
            out += char;
        }
    }
    return out;
}

/** The call the text ends in ("lcd.print(\"Hi\", "), with the parameter that is being typed; null outside a call. */
export function pythonSignature(before: string, code: string, api: PythonApi): PythonSignature | null {
    if (inCommentOrString(before)) {
        // inside a text of an argument the call is still explained: look before the text
        const line = before.slice(before.lastIndexOf("\n") + 1);
        if (line.includes("#") && !/["']/.test(line.slice(0, line.indexOf("#")))) {
            return null;
        }
    }
    let depth = 0;
    let commas = 0;
    let open = -1;
    const plain = withoutTexts(before);
    for (let i = plain.length - 1; i >= 0 && plain.length - i < 2000; i--) {
        const char = plain[i];
        if (char === ")" || char === "]") {
            depth++;
        } else if (char === "[") {
            depth--;
        } else if (char === "(") {
            if (depth === 0) {
                open = i;
                break;
            }
            depth--;
        } else if (char === "," && depth === 0) {
            commas++;
        } else if (char === "\n" && depth === 0 && !/[,(\\]\s*$/.test(before.slice(0, i))) {
            return null; // the line before does not go on: no call is open
        }
    }
    if (open < 0) {
        return null;
    }
    const callee = new RegExp(`(?:(${CHAIN})\\.)?([A-Za-z_]\\w*)[ \\t]*$`).exec(before.slice(0, open));
    if (!callee) {
        return null;
    }
    const found = findCallable(callee[2], callee[1] ?? null, code, api);
    if (!found) {
        return null;
    }
    const label = callText(found.callable, found.prefix);
    const parameters: { start: number; end: number }[] = [];
    let at = label.indexOf("(") + 1;
    for (const p of found.callable.parameters) {
        const text = p.default === undefined ? p.name : `${p.name}=${p.default}`;
        parameters.push({ start: at, end: at + text.length });
        at += text.length + 2;
    }
    return { label, documentation: found.callable.doc, parameters, activeParameter: Math.min(commas, Math.max(parameters.length - 1, 0)) };
}

/** What the word the text ends with is, for a hover; null when the package does not know it. */
export function pythonHover(before: string, code: string, api: PythonApi): PythonHover | null {
    if (inCommentOrString(before)) {
        return null;
    }
    const match = new RegExp(`(?:(${CHAIN})\\.)?([A-Za-z_]\\w*)$`).exec(before);
    if (!match) {
        return null;
    }
    const [, ownerChain, word] = match;
    const found = findCallable(word, ownerChain ?? null, code, api);
    if (found) {
        return { code: callText(found.callable, found.prefix), documentation: found.callable.doc };
    }
    if (ownerChain) {
        const attribute = classOf(api, typeOf(ownerChain, code, api))?.attributes.find((a) => a.name === word);
        return attribute ? { code: `${word}: ${attribute.type}`, documentation: classOf(api, attribute.type)?.doc ?? "" } : null;
    }
    const object = api.objects.find((o) => o.name === word);
    if (object) {
        return { code: `${word}: ${object.type}`, documentation: classOf(api, object.type)?.doc ?? "" };
    }
    const type = typeOf(word, code, api);
    return type ? { code: `${word}: ${type}`, documentation: classOf(api, type)?.doc ?? "" } : null;
}
