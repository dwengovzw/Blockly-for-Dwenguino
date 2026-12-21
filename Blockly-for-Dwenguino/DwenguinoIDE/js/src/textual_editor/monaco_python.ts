import type * as Monaco from "monaco-editor/editor";
import type { MonacoApi } from "./monaco_loader";
import { escapeMarkdown } from "./monaco_intellisense";
import { pythonApi } from "./python/api_source";
import type { PythonApi } from "./python/python_api";
import { pythonCompletions, pythonHover, pythonSignature, type PythonSuggestionKind } from "./python/python_intellisense";

/**
 * Connects python/python_intellisense.ts to Monaco (A18.6): completion, the explanation of a call
 * and hover for Python files, from the description of the firmware's `dwenguino` package.
 */
function kindOf(monaco: MonacoApi, kind: PythonSuggestionKind): Monaco.languages.CompletionItemKind {
    const kinds = monaco.languages.CompletionItemKind;
    switch (kind) {
        case "function": return kinds.Function;
        case "method": return kinds.Method;
        case "constant": return kinds.Constant;
        case "class": return kinds.Class;
        case "object": return kinds.Variable;
        case "property": return kinds.Property;
        case "module": return kinds.Module;
        case "keyword": return kinds.Keyword;
        case "snippet": return kinds.Snippet;
    }
}

function textBefore(model: Monaco.editor.ITextModel, lineNumber: number, column: number): string {
    return model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: lineNumber, endColumn: column });
}

export function registerPythonIntelliSense(monaco: MonacoApi, api: () => Promise<PythonApi | null> = pythonApi): Monaco.IDisposable[] {
    const languages = monaco.languages;
    return [
        languages.registerCompletionItemProvider("python", {
            triggerCharacters: ["."],
            async provideCompletionItems(model, position) {
                const description = await api();
                const items = description && pythonCompletions(textBefore(model, position.lineNumber, position.column), model.getValue(), description);
                if (!items) {
                    return { suggestions: [] };
                }
                const typed = model.getWordUntilPosition(position).word;
                const range = new monaco.Range(position.lineNumber, position.column - typed.length, position.lineNumber, position.column);
                return {
                    suggestions: items.map((item) => ({
                        label: item.label,
                        kind: kindOf(monaco, item.kind),
                        detail: item.detail,
                        documentation: item.documentation,
                        insertText: item.insertText,
                        insertTextRules: item.snippet ? languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
                        range,
                    })),
                };
            },
        }),
        languages.registerSignatureHelpProvider("python", {
            signatureHelpTriggerCharacters: ["(", ","],
            signatureHelpRetriggerCharacters: [")"],
            async provideSignatureHelp(model, position) {
                const description = await api();
                const help = description && pythonSignature(textBefore(model, position.lineNumber, position.column), model.getValue(), description);
                if (!help) {
                    return null;
                }
                return {
                    value: {
                        signatures: [{ label: help.label, documentation: help.documentation, parameters: help.parameters.map((p) => ({ label: [p.start, p.end] as [number, number] })) }],
                        activeSignature: 0,
                        activeParameter: help.activeParameter,
                    },
                    dispose() {},
                };
            },
        }),
        languages.registerHoverProvider("python", {
            async provideHover(model, position) {
                const word = model.getWordAtPosition(position);
                const description = word && (await api());
                const result = word && description && pythonHover(textBefore(model, position.lineNumber, word.endColumn), model.getValue(), description);
                if (!word || !result) {
                    return null;
                }
                return {
                    range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
                    contents: [{ value: "```python\n" + result.code + "\n```" }, { value: escapeMarkdown(result.documentation) }],
                };
            },
        }),
    ];
}
