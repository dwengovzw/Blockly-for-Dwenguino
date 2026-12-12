// The Monaco side of IntelliSense (A9.5): the providers registered for C++ and the shapes they return.
import { describe, expect, it, beforeAll } from "@jest/globals";

const SRC = "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor";
let registerIntelliSense, escapeMarkdown;

class Range {
    constructor(startLineNumber, startColumn, endLineNumber, endColumn) {
        Object.assign(this, { startLineNumber, startColumn, endLineNumber, endColumn });
    }
}

/** A fake Monaco that keeps the registered providers. */
function fakeMonaco() {
    const providers = {};
    const register = (type) => (language, provider) => {
        providers[type] = { language, provider };
        return { dispose() {} };
    };
    return {
        providers,
        Range,
        languages: {
            CompletionItemKind: { Function: 1, Method: 0, Constant: 14, Class: 5, Module: 8, EnumMember: 16, Keyword: 17, Snippet: 27, File: 20 },
            CompletionItemInsertTextRule: { InsertAsSnippet: 4 },
            registerCompletionItemProvider: register("completion"),
            registerSignatureHelpProvider: register("signature"),
            registerHoverProvider: register("hover"),
        },
    };
}

/** A fake text model of `text`; positions are 1-based like Monaco's. */
function model(text) {
    const lines = text.split("\n");
    const offset = (line, column) => lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + column - 1;
    const wordAt = (line, column, untilCursor) => {
        const content = lines[line - 1];
        let start = column - 1;
        while (start > 0 && /\w/.test(content[start - 1])) start--;
        let end = column - 1;
        if (!untilCursor) while (end < content.length && /\w/.test(content[end])) end++;
        return { word: content.slice(start, end), startColumn: start + 1, endColumn: end + 1 };
    };
    return {
        getValue: () => text,
        getLineContent: (line) => lines[line - 1],
        getValueInRange: (r) => text.slice(offset(r.startLineNumber, r.startColumn), offset(r.endLineNumber, r.endColumn)),
        getWordUntilPosition: (p) => wordAt(p.lineNumber, p.column, true),
        getWordAtPosition: (p) => {
            const w = wordAt(p.lineNumber, p.column, false);
            return w.word ? w : null;
        },
    };
}

/** The position at the end of `text`. */
function end(text) {
    const lines = text.split("\n");
    return { lineNumber: lines.length, column: lines[lines.length - 1].length + 1 };
}

const TEXTS = { "code.pin": "Pin: %1", "code.pin.digital": "digital", "code.Servo.write": "Turns *the* servo." };
const context = (board = "dwenguino") => () => ({
    board,
    pins: [{ name: "SW_N", capabilities: ["digital"] }],
    text: (id) => TEXTS[id] ?? id,
});

beforeAll(async () => {
    ({ registerIntelliSense, escapeMarkdown } = await import(`${SRC}/monaco_intellisense`));
});

describe("registerIntelliSense", () => {
    it("registers completion, signature help and hover for C++, triggered by . ( and ,", () => {
        const monaco = fakeMonaco();
        const disposables = registerIntelliSense(monaco, context());
        expect(disposables).toHaveLength(3);
        expect(Object.values(monaco.providers).map((p) => p.language)).toEqual(["cpp", "cpp", "cpp"]);
        expect(monaco.providers.completion.provider.triggerCharacters).toContain(".");
        expect(monaco.providers.signature.provider.signatureHelpTriggerCharacters).toEqual(["(", ","]);
    });

    it("completes methods as snippets over the word being typed", () => {
        const monaco = fakeMonaco();
        registerIntelliSense(monaco, context());
        const text = "Servo s;\nvoid loop() {\n  s.wri";
        const { suggestions } = monaco.providers.completion.provider.provideCompletionItems(model(text), end(text));
        const write = suggestions.find((s) => s.label === "write");
        expect(write).toMatchObject({ kind: 0, insertText: "write(${1:angle})", insertTextRules: 4, documentation: "Turns *the* servo." });
        expect(write.range).toEqual(new Range(3, 5, 3, 8));
        expect(suggestions.every((s) => s.kind === 0)).toBe(true);
    });

    it("completes pins and constants as plain text, and nothing in a comment", () => {
        const monaco = fakeMonaco();
        registerIntelliSense(monaco, context());
        const { suggestions } = monaco.providers.completion.provider.provideCompletionItems(model("SW"), end("SW"));
        expect(suggestions.find((s) => s.label === "SW_N")).toMatchObject({ kind: 16, detail: "Pin: digital", insertTextRules: undefined });
        expect(suggestions.find((s) => s.label === "HIGH")).toMatchObject({ kind: 14 });
        expect(monaco.providers.completion.provider.provideCompletionItems(model("// SW"), end("// SW")).suggestions).toEqual([]);
    });

    it("replaces the whole header name being typed, dots included", () => {
        const monaco = fakeMonaco();
        registerIntelliSense(monaco, context());
        const text = "#include <Servo.";
        const { suggestions } = monaco.providers.completion.provider.provideCompletionItems(model(text), end(text));
        expect(suggestions.find((s) => s.label === "Servo.h")).toMatchObject({ kind: 20, range: new Range(1, 11, 1, 17) });
    });

    it("gives signatures with parameter offsets", () => {
        const monaco = fakeMonaco();
        registerIntelliSense(monaco, context());
        const text = "digitalWrite(LED13, ";
        const { value } = monaco.providers.signature.provider.provideSignatureHelp(model(text), end(text));
        expect(value.activeParameter).toBe(1);
        const [signature] = value.signatures;
        expect(signature.label).toBe("void digitalWrite(uint8_t pin, uint8_t value)");
        expect(signature.label.slice(...signature.parameters[1].label)).toBe("uint8_t value");
        expect(monaco.providers.signature.provider.provideSignatureHelp(model("x = 1;"), end("x = 1;"))).toBeNull();
    });

    it("hovers with the signature as C++ and the description as escaped Markdown", () => {
        const monaco = fakeMonaco();
        registerIntelliSense(monaco, context());
        const text = "Servo s;\ns.write(90);";
        const result = monaco.providers.hover.provider.provideHover(model(text), { lineNumber: 2, column: 4 });
        expect(result.contents).toEqual([{ value: "```cpp\nvoid write(int angle)\n```" }, { value: "Turns \\*the\\* servo\\." }]);
        expect(result.range).toEqual(new Range(2, 3, 2, 8));
        expect(monaco.providers.hover.provider.provideHover(model(text), { lineNumber: 2, column: 9 })).toBeNull();
    });

    it("reads the context on every request, so the board can change", () => {
        const monaco = fakeMonaco();
        let board = "dwenguino";
        registerIntelliSense(monaco, () => context(board)());
        const labels = () => monaco.providers.completion.provider.provideCompletionItems(model("W"), end("W")).suggestions.map((s) => s.label);
        expect(labels()).not.toContain("WiFi");
        board = "dwenguino_v3";
        expect(labels()).toContain("WiFi");
    });
});

describe("escapeMarkdown", () => {
    it("escapes Markdown's special characters", () => {
        expect(escapeMarkdown("a*b_c [d](e) <f> `g` #h")).toBe("a\\*b\\_c \\[d\\]\\(e\\) \\<f\\> \\`g\\` \\#h");
    });
});
