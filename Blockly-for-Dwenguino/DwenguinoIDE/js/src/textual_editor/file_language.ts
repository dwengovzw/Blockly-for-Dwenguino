/**
 * The language of a file of the code view, by its name (A18.6): "program.py" is Python, anything
 * else C++, as before. Without the DOM; tested in tests/unit/.../textual_editor/file_language.test.js.
 */
export type FileLanguage = "cpp" | "python";

export function languageOfFile(name: string): FileLanguage {
    return /\.py$/i.test(name.trim()) ? "python" : "cpp";
}

/** The name of a new file, and of the file the blocks' program is shown in, for a board's language. */
export function defaultFileName(language: FileLanguage, generated = false): string {
    return (generated ? "blocks" : "program") + (language === "python" ? ".py" : ".cpp");
}
