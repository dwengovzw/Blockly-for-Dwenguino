/**
 * Monaco's own texts (menus, find, hovers) in the IDE's language (A9.7). Monaco reads them from a global
 * table, by number, when its code runs: so the table is set before monaco_setup.ts is loaded, and stays for
 * the page (changing the language reloads it). A text the table lacks falls back to English.
 *
 * Monaco ships translations for fr, de, es, it and pl of the IDE's languages; each is a chunk loaded only
 * for that language. Dutch is ours (./nls/monaco_texts_nl.ts), for the texts students see. The other
 * languages (el, ar, Malay) stay English.
 */
type Loader = () => Promise<unknown>;

interface NlsGlobals {
    _VSCODE_NLS_MESSAGES?: (string | undefined)[];
    _VSCODE_NLS_LANGUAGE?: string;
}

/** IDE language → what sets Monaco's table. */
export const MONACO_MESSAGES: Record<string, Loader> = {
    // Monaco's own: each file sets the two globals.
    fr: () => import(/* webpackChunkName: "monaco-nls-fr" */ "monaco-editor/nls/lang/fr"),
    de: () => import(/* webpackChunkName: "monaco-nls-de" */ "monaco-editor/nls/lang/de"),
    es: () => import(/* webpackChunkName: "monaco-nls-es" */ "monaco-editor/nls/lang/es"),
    it: () => import(/* webpackChunkName: "monaco-nls-it" */ "monaco-editor/nls/lang/it"),
    pl: () => import(/* webpackChunkName: "monaco-nls-pl" */ "monaco-editor/nls/lang/pl"),
    nl: () => import(/* webpackChunkName: "monaco-nls-nl" */ "./nls/monaco_messages_nl").then(({ MONACO_MESSAGES_NL }) => {
        setMessages(MONACO_MESSAGES_NL, "nl");
    }),
};

/** Puts a sparse table (number → text) where Monaco reads it. */
export function setMessages(messages: Record<number, string>, language: string): void {
    const table: (string | undefined)[] = [];
    for (const [number, text] of Object.entries(messages)) {
        table[Number(number)] = text;
    }
    const globals = globalThis as NlsGlobals;
    globals._VSCODE_NLS_MESSAGES = table;
    globals._VSCODE_NLS_LANGUAGE = language;
}

/**
 * Sets Monaco's texts for the language, if there are any; call it before Monaco is loaded. Never fails:
 * when the texts can't be loaded, Monaco is in English.
 */
export async function loadMonacoMessages(language: string, loaders: Record<string, Loader> = MONACO_MESSAGES): Promise<void> {
    if (!Object.hasOwn(loaders, language)) {
        return;
    }
    try {
        await loaders[language]();
    } catch (error) {
        console.warn(`Monaco's texts in "${language}" could not be loaded; it stays in English.`, error);
    }
}
