import { explainCompileErrors, isSketchFile } from "../compile_errors/explain_compile_errors";
import { explanationText } from "../compile_errors/render_compile_errors";

/**
 * Compile errors as squiggles in the editor (A9.6), without Monaco: the ranges and texts of the markers.
 * The editor pane hands them to monaco.editor.setModelMarkers.
 */
export interface CompileMarker {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
    /** The explanation for students; the compiler's own words on the next line. */
    message: string;
}

/**
 * Where the squiggle goes on a line (1-based columns, end exclusive): under the word or the character at
 * the compiler's column; without a column, under the line's text. A column past the end of the line
 * marks its last character.
 */
export function markerRange(lineText: string, column: number | null): { startColumn: number; endColumn: number } {
    const firstText = lineText.search(/\S/);
    if (firstText === -1) {
        return { startColumn: 1, endColumn: 2 };
    }
    if (column === null) {
        return { startColumn: firstText + 1, endColumn: lineText.trimEnd().length + 1 };
    }
    let start = Math.min(Math.max(column, 1), lineText.length) - 1;
    // The AVR's older gcc points at the brackets after a name (`undefinedThing();` at the `)`): mark the name.
    let back = start;
    while (back > 0 && /[()]/.test(lineText[back])) back--;
    if (back < start && /\w/.test(lineText[back])) {
        start = back;
    }
    if (/\w/.test(lineText[start])) {
        let end = start;
        while (end < lineText.length && /\w/.test(lineText[end])) end++;
        while (start > 0 && /\w/.test(lineText[start - 1])) start--;
        return { startColumn: start + 1, endColumn: end + 1 };
    }
    return { startColumn: start + 1, endColumn: start + 2 };
}

/**
 * The markers for the errors in compiler output, on the lines of the compiled program (`code`). Errors in
 * other files (a library's header) and without a line (the linker) are left out: the Output lists them.
 */
export function compileMarkers(trace: string, code: string, translate: (key: string) => string): CompileMarker[] {
    const lines = code.split(/\r?\n/);
    const markers: CompileMarker[] = [];
    for (const explanation of explainCompileErrors(trace)) {
        if (explanation.line === null || !isSketchFile(explanation.file)) {
            continue;
        }
        const lineNumber = Math.min(Math.max(explanation.line, 1), lines.length);
        const text = explanationText(explanation, translate);
        markers.push({
            startLineNumber: lineNumber,
            endLineNumber: lineNumber,
            ...markerRange(lines[lineNumber - 1], explanation.column),
            message: text === explanation.raw ? text : `${text}\n${explanation.raw}`,
        });
    }
    return markers;
}
