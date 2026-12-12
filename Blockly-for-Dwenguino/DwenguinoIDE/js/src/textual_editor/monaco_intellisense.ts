import type * as Monaco from "monaco-editor/editor";
import type { MonacoApi } from "./monaco_loader";
import { completions, hover, signatureHelp, type IntelliSenseContext, type SuggestionKind } from "./catalog/intellisense";
import { currentContext } from "./catalog/board_context";

/**
 * Connects catalog/intellisense.ts to Monaco (A9.5): completion, signature help and hover for C++,
 * from the catalog of the board the board selector shows. Replaces the fixed list of cpp_completions.ts.
 */

/** Plain text as Markdown: the descriptions are plain text, a * or _ in them is meant literally. */
export function escapeMarkdown(text: string): string {
    return text.replace(/[\\`*_{}[\]()#+\-.!|<>]/g, "\\$&");
}

function kindOf(monaco: MonacoApi, kind: SuggestionKind): Monaco.languages.CompletionItemKind {
    const kinds = monaco.languages.CompletionItemKind;
    switch (kind) {
        case "function": return kinds.Function;
        case "method": return kinds.Method;
        case "constant": return kinds.Constant;
        case "class": return kinds.Class;
        case "object": return kinds.Module;
        case "pin": return kinds.EnumMember;
        case "keyword": return kinds.Keyword;
        case "snippet": return kinds.Snippet;
        case "header": return kinds.File;
    }
}

function textBefore(model: Monaco.editor.ITextModel, lineNumber: number, column: number): string {
    return model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: lineNumber, endColumn: column });
}

/** Registers the providers; `context` gives the board, pins and texts of each request. */
export function registerIntelliSense(monaco: MonacoApi, context: () => IntelliSenseContext = currentContext): Monaco.IDisposable[] {
    const languages = monaco.languages;
    return [
        languages.registerCompletionItemProvider("cpp", {
            triggerCharacters: [".", ">", "<", "\""],
            provideCompletionItems(model, position) {
                const before = textBefore(model, position.lineNumber, position.column);
                const items = completions(before, model.getValue(), context());
                if (!items) {
                    return { suggestions: [] };
                }
                // Replace the word being typed; a header name also has dots and slashes.
                const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
                const typed = items[0]?.kind === "header" ? /[\w./]*$/.exec(line)![0] : model.getWordUntilPosition(position).word;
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
        languages.registerSignatureHelpProvider("cpp", {
            signatureHelpTriggerCharacters: ["(", ","],
            signatureHelpRetriggerCharacters: [")"],
            provideSignatureHelp(model, position) {
                const help = signatureHelp(textBefore(model, position.lineNumber, position.column), model.getValue(), context());
                if (!help) {
                    return null;
                }
                return {
                    value: {
                        signatures: help.signatures.map((s) => ({
                            label: s.label,
                            documentation: s.documentation,
                            parameters: s.parameters.map((p) => ({ label: [p.start, p.end] as [number, number] })),
                        })),
                        activeSignature: help.activeSignature,
                        activeParameter: help.activeParameter,
                    },
                    dispose() {},
                };
            },
        }),
        languages.registerHoverProvider("cpp", {
            provideHover(model, position) {
                const word = model.getWordAtPosition(position);
                if (!word) {
                    return null;
                }
                const result = hover(word.word, textBefore(model, position.lineNumber, word.endColumn), model.getValue(), context());
                if (!result) {
                    return null;
                }
                const contents: Monaco.IMarkdownString[] = [];
                if (result.code.length > 0) {
                    contents.push({ value: "```cpp\n" + result.code.join("\n") + "\n```" });
                }
                contents.push({ value: escapeMarkdown(result.documentation) });
                return {
                    range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
                    contents,
                };
            },
        }),
    ];
}
