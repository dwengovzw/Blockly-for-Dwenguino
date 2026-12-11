import type * as Monaco from "monaco-editor/editor";

export const THEME_NAME = "dwengo-dark";

/** Reads a design token (DwenguinoIDE/css/dwengo-theme.css, A8.2) from the page. */
export type TokenReader = (name: string) => string;

export const pageTokens: TokenReader = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const FALLBACK: Record<string, string> = {
    "--dwengo-code-bg": "#1e1e1e",
    "--dwengo-code-text": "#d4d4d4",
    "--dwengo-green": "#87c544",
    "--dwengo-text-disabled": "#9aa391",
};

/** Monaco wants #rrggbb: a token in another form, or a missing one, gives the default. */
function color(read: TokenReader, name: string): string {
    const value = read(name);
    return /^#[0-9a-f]{6}$/i.test(value) ? value : FALLBACK[name];
}

/**
 * The editor's colours, from the design tokens: dark like the Output (--dwengo-code-*), with Dwengo green
 * for keywords, the cursor and the current line number. Other syntax colours are Monaco's dark ones.
 */
export function dwengoTheme(read: TokenReader = pageTokens): Monaco.editor.IStandaloneThemeData {
    const background = color(read, "--dwengo-code-bg");
    const text = color(read, "--dwengo-code-text");
    const green = color(read, "--dwengo-green");
    const muted = color(read, "--dwengo-text-disabled");
    const hex = (c: string) => c.slice(1);
    return {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "keyword", foreground: hex(green) },
            { token: "comment", foreground: hex(muted), fontStyle: "italic" },
        ],
        colors: {
            "editor.background": background,
            "editor.foreground": text,
            "editorCursor.foreground": green,
            "editorLineNumber.activeForeground": green,
            "editorGutter.background": background,
            "focusBorder": green,
        },
    };
}
