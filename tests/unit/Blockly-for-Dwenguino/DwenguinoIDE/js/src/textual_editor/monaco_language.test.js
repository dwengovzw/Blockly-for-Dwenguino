// Monaco's own texts in the IDE's language (A9.7): which table is set for which language, the Dutch table
// against the installed Monaco, and the order: the texts before Monaco itself.
import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { readFileSync } from "node:fs";

const SRC = "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor";
const { loadMonacoMessages, setMessages, MONACO_MESSAGES } = await import(`${SRC}/monaco_language.ts`);
const { MONACO_TEXTS_NL } = await import(`${SRC}/nls/monaco_texts_nl.ts`);
const { MONACO_MESSAGES_NL } = await import(`${SRC}/nls/monaco_messages_nl.ts`);
const script = await import("../../../../../../../Blockly-for-Dwenguino/scripts/monaco_messages.mjs");

beforeEach(() => {
    delete globalThis._VSCODE_NLS_MESSAGES;
    delete globalThis._VSCODE_NLS_LANGUAGE;
});

describe("loadMonacoMessages", () => {
    it("has Monaco's translations for the IDE languages Monaco has, and ours for Dutch", () => {
        expect(Object.keys(MONACO_MESSAGES).sort()).toEqual(["de", "es", "fr", "it", "nl", "pl"]);
    });

    it("calls the language's loader, and none for a language without texts", async () => {
        const loaders = { fr: jest.fn(async () => {}) };
        await loadMonacoMessages("fr", loaders);
        expect(loaders.fr).toHaveBeenCalled();
        await loadMonacoMessages("el", loaders);
        await loadMonacoMessages("constructor", loaders); // not a language
        expect(globalThis._VSCODE_NLS_MESSAGES).toBeUndefined();
    });

    it("leaves Monaco in English when the texts can't be loaded", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        await expect(loadMonacoMessages("de", { de: () => Promise.reject(new Error("offline")) })).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it("sets the Dutch table where Monaco reads it, by number", async () => {
        await MONACO_MESSAGES.nl();
        expect(globalThis._VSCODE_NLS_LANGUAGE).toBe("nl");
        const english = script.monacoTexts();
        const cut = [...english].find(([, text]) => text === "Cut")[0];
        expect(globalThis._VSCODE_NLS_MESSAGES[cut]).toBe("Knippen");
        // A text without a translation is missing, so Monaco shows its English.
        expect(globalThis._VSCODE_NLS_MESSAGES.filter(Boolean)).toHaveLength(Object.keys(MONACO_MESSAGES_NL).length);
    });

    it("makes a sparse table from number → text", () => {
        setMessages({ 3: "drie", 10: "tien" }, "nl");
        expect(globalThis._VSCODE_NLS_MESSAGES[3]).toBe("drie");
        expect(globalThis._VSCODE_NLS_MESSAGES[4]).toBeUndefined();
        expect(globalThis._VSCODE_NLS_MESSAGES).toHaveLength(11);
    });
});

describe("the Dutch table", () => {
    it("translates only texts the installed Monaco has", () => {
        const { missing } = script.messagesTable(MONACO_TEXTS_NL);
        expect(missing).toEqual([]);
    });

    it("is up to date with monaco_texts_nl.ts and the installed Monaco (else: npm run monaco-messages)", () => {
        const { table } = script.messagesTable(MONACO_TEXTS_NL);
        expect(readFileSync(script.OUTPUT, "utf8")).toBe(script.renderTable(table, script.monacoVersion()));
    });

    it("keeps Monaco's placeholders in each translation", () => {
        for (const [english, dutch] of Object.entries(MONACO_TEXTS_NL)) {
            const placeholders = (text) => (text.match(/\{\d+\}/g) ?? []).sort();
            expect([english, placeholders(dutch)]).toEqual([english, placeholders(english)]);
        }
    });

    it("covers the context menu, find and the hover of a compile error", () => {
        for (const english of ["Cut", "Copy", "Paste", "Change All Occurrences", "Find", "Replace", "No results", "View Problem", "No quick fixes available"]) {
            expect(MONACO_TEXTS_NL).toHaveProperty([english]);
        }
    });
});

describe("loadMonaco", () => {
    it("sets the page language's texts before Monaco's code runs", async () => {
        jest.resetModules();
        const order = [];
        globalThis.DwengoUI = { t: (id) => id, getLanguage: () => "nl" };
        jest.unstable_mockModule(`${SRC}/monaco_setup`, () => {
            order.push(["monaco", globalThis._VSCODE_NLS_LANGUAGE]);
            return { monaco: {} };
        });
        const { loadMonaco } = await import(`${SRC}/monaco_loader.ts`);
        await loadMonaco();
        expect(order).toEqual([["monaco", "nl"]]);
    });
});
