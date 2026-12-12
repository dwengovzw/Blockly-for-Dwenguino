/**
 * The code view's IntelliSense (A9.5) without Monaco: what to suggest, which signature to show and
 * what a hover says, from the board's catalog and the program's text. monaco_intellisense.ts turns
 * the results into Monaco's types.
 */
import { catalogFor } from "./catalog";
import { callBefore, callSnippet, endsInCommentOrString, memberAccessBefore, parseSignature, scanDeclarations } from "./cpp_text";
import type { BoardKey, BoardPin, Catalog, CatalogCallable, CatalogClass } from "./types";

/** What the providers need besides the code: the selected board, its pins and the text lookup. */
export interface IntelliSenseContext {
    board: BoardKey;
    pins: BoardPin[];
    /** A text by id: DwengoUI.t in the IDE. */
    text: (id: string) => string;
}

export type SuggestionKind = "function" | "method" | "constant" | "class" | "object" | "pin" | "keyword" | "snippet" | "header";

export interface Suggestion {
    label: string;
    kind: SuggestionKind;
    /** A short line next to the label: a signature, a type or a header. */
    detail?: string;
    documentation?: string;
    insertText: string;
    /** Whether insertText is a snippet (placeholders ${1:name}). */
    snippet: boolean;
}

export interface SignatureHelpResult {
    signatures: { label: string; documentation: string; parameters: { start: number; end: number }[] }[];
    activeSignature: number;
    activeParameter: number;
}

export interface HoverResult {
    /** The C++ signatures or declaration, shown as code. */
    code: string[];
    documentation: string;
}

/** The board's catalog, kept per board: the catalog does not change while the IDE runs. */
const boardCatalogs = new Map<BoardKey, Catalog>();
function catalogOf(board: BoardKey): Catalog {
    let catalog = boardCatalogs.get(board);
    if (!catalog) {
        catalog = catalogFor(board);
        boardCatalogs.set(board, catalog);
    }
    return catalog;
}

/** The class with this name, on the board. */
function classOf(catalog: Catalog, name: string): CatalogClass | undefined {
    return catalog.classes.find((c) => c.name === name);
}

/** A class's methods, its base classes' included; a method of the class hides one of its base. */
export function methodsOf(catalog: Catalog, className: string): CatalogCallable[] {
    const result: CatalogCallable[] = [];
    const seen = new Set<string>();
    for (let c = classOf(catalog, className), depth = 0; c && depth < 10; c = c.base ? classOf(catalog, c.base) : undefined, depth++) {
        for (const method of c.methods) {
            if (!seen.has(method.name)) {
                seen.add(method.name);
                result.push(method);
            }
        }
    }
    return result;
}

/** The class of `receiver`: a library object (Serial, dwenguinoLCD) or a variable the program declares. */
export function classOfReceiver(catalog: Catalog, code: string, receiver: string): string | null {
    const object = catalog.objects.find((o) => o.name === receiver);
    if (object) {
        return object.className;
    }
    return scanDeclarations(code, catalog.classes.map((c) => c.name)).get(receiver) ?? null;
}

function detailOf(callable: CatalogCallable): string {
    const more = callable.signatures.length - 1;
    return more > 0 ? `${callable.signatures[0]}  (+${more})` : callable.signatures[0];
}

function callableSuggestion(callable: CatalogCallable, kind: "function" | "method", context: IntelliSenseContext): Suggestion {
    return {
        label: callable.name,
        kind,
        detail: detailOf(callable),
        documentation: context.text(callable.doc),
        insertText: callSnippet(callable.signatures[0]),
        snippet: true,
    };
}

/** The headers a program can #include on the board. */
function headersOf(catalog: Catalog): string[] {
    const headers = new Set<string>(["Arduino.h", "Dwenguino.h"]);
    for (const entry of [...catalog.classes, ...catalog.objects]) {
        if (entry.header) {
            headers.add(entry.header);
        }
    }
    return [...headers].sort();
}

/** What a pin can do, as a line of text: "Pin: digital, PWM, servo, tone". */
function pinDetail(pin: BoardPin, context: IntelliSenseContext): string {
    const abilities = pin.capabilities.map((c) => context.text(`code.pin.${c}`)).join(", ");
    return context.text("code.pin").replace("%1", abilities);
}

/**
 * The suggestions at the cursor. `textBefore` is the code up to the cursor, `code` the whole program.
 * Returns null where nothing should be suggested: in a comment or a string.
 */
export function completions(textBefore: string, code: string, context: IntelliSenseContext): Suggestion[] | null {
    const catalog = catalogOf(context.board);
    const line = textBefore.slice(textBefore.lastIndexOf("\n") + 1);

    if (/^\s*#\s*include\s*[<"][\w./]*$/.test(line)) {
        return headersOf(catalog).map((header) => ({ label: header, kind: "header", insertText: header, snippet: false }));
    }
    if (endsInCommentOrString(textBefore)) {
        return null;
    }

    const member = memberAccessBefore(textBefore);
    if (member) {
        // After `x.` only x's methods: nothing when x's class is unknown, so the list does not mislead.
        const className = classOfReceiver(catalog, code, member.receiver);
        return className ? methodsOf(catalog, className).map((m) => callableSuggestion(m, "method", context)) : [];
    }

    const suggestions: Suggestion[] = [];
    for (const f of catalog.functions) {
        suggestions.push(callableSuggestion(f, "function", context));
    }
    for (const c of catalog.constants) {
        suggestions.push({ label: c.name, kind: "constant", detail: c.type, documentation: context.text(c.doc), insertText: c.name, snippet: false });
    }
    for (const c of catalog.classes) {
        if (!c.internal) {
            suggestions.push({ label: c.name, kind: "class", detail: c.header ? `#include <${c.header}>` : undefined, documentation: context.text(c.doc), insertText: c.name, snippet: false });
        }
    }
    for (const o of catalog.objects) {
        suggestions.push({ label: o.name, kind: "object", detail: o.header ? `#include <${o.header}>` : undefined, documentation: context.text(o.doc), insertText: o.name, snippet: false });
    }
    for (const pin of context.pins) {
        suggestions.push({ label: pin.name, kind: "pin", detail: pinDetail(pin, context), insertText: pin.name, snippet: false });
    }
    for (const keyword of catalog.keywords) {
        suggestions.push({ label: keyword, kind: "keyword", insertText: keyword, snippet: false });
    }
    for (const s of catalog.snippets) {
        suggestions.push({ label: s.label, kind: "snippet", documentation: context.text(s.doc), insertText: s.body, snippet: true });
    }
    return suggestions;
}

/** The signatures of the call the cursor is in, with the parameter it is at. */
export function signatureHelp(textBefore: string, code: string, context: IntelliSenseContext): SignatureHelpResult | null {
    if (endsInCommentOrString(textBefore)) {
        return null;
    }
    const call = callBefore(textBefore);
    if (!call) {
        return null;
    }
    const catalog = catalogOf(context.board);

    let signatures: string[] = [];
    let documentation = "";
    if (call.receiver) {
        const className = classOfReceiver(catalog, code, call.receiver);
        const method = className ? methodsOf(catalog, className).find((m) => m.name === call.name) : undefined;
        if (method) {
            signatures = method.signatures;
            documentation = context.text(method.doc);
        }
    } else {
        // `NewPing sonar(` constructs a NewPing; `String(` too.
        const constructed = classOf(catalog, call.declaredClass ?? "") ?? classOf(catalog, call.name);
        const f = catalog.functions.find((fn) => fn.name === call.name);
        if (constructed && constructed.constructors.length > 0) {
            signatures = constructed.constructors;
            documentation = context.text(constructed.doc);
        } else if (f) {
            signatures = f.signatures;
            documentation = context.text(f.doc);
        }
    }
    if (signatures.length === 0) {
        return null;
    }

    const parsed = signatures.map(parseSignature);
    // The first signature with enough parameters for the argument the cursor is at.
    let active = parsed.findIndex((p) => p.parameters.length > call.argument);
    if (active === -1) {
        active = 0;
    }
    return {
        signatures: parsed.map((p) => ({ label: p.label, documentation, parameters: p.parameters.map(({ start, end }) => ({ start, end })) })),
        activeSignature: active,
        activeParameter: call.argument,
    };
}

/**
 * What hovering a word says. `textToWordEnd` is the code up to the end of the hovered word, so that
 * `s.write` is known as Servo's write when s is a Servo.
 */
export function hover(word: string, textToWordEnd: string, code: string, context: IntelliSenseContext): HoverResult | null {
    if (endsInCommentOrString(textToWordEnd)) {
        return null;
    }
    const catalog = catalogOf(context.board);

    const member = memberAccessBefore(textToWordEnd);
    if (member && member.prefix === word) {
        const className = classOfReceiver(catalog, code, member.receiver);
        const method = className ? methodsOf(catalog, className).find((m) => m.name === word) : undefined;
        return method ? { code: method.signatures, documentation: context.text(method.doc) } : null;
    }

    const f = catalog.functions.find((fn) => fn.name === word);
    if (f) {
        return { code: f.signatures, documentation: context.text(f.doc) };
    }
    const constant = catalog.constants.find((c) => c.name === word);
    if (constant) {
        return { code: [`${constant.type} ${constant.name}`], documentation: context.text(constant.doc) };
    }
    const cls = classOf(catalog, word);
    if (cls) {
        const include = cls.header ? [`#include <${cls.header}>`] : [];
        return { code: [...include, ...cls.constructors], documentation: context.text(cls.doc) };
    }
    const object = catalog.objects.find((o) => o.name === word);
    if (object) {
        return { code: [`${object.className} ${object.name}`], documentation: context.text(object.doc) };
    }
    const pin = context.pins.find((p) => p.name === word);
    if (pin) {
        return { code: [], documentation: pinDetail(pin, context) };
    }
    return null;
}
