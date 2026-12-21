// Monaco as the code view uses it: the editor, the features below and two languages: C++ and Python.
// Imported by monaco_loader.ts only, so that webpack puts all of it in the lazily loaded "monaco" chunk.
import * as monaco from "monaco-editor/editor";

import "monaco-editor/features/codeEditor/register";
import "monaco-editor/features/codicon/register";
import "monaco-editor/features/bracketMatching/register";
import "monaco-editor/features/clipboard/register";
import "monaco-editor/features/comment/register";
import "monaco-editor/features/contextmenu/register";
import "monaco-editor/features/cursorUndo/register";
import "monaco-editor/features/dnd/register";
import "monaco-editor/features/find/register";
import "monaco-editor/features/folding/register";
import "monaco-editor/features/fontZoom/register";
import "monaco-editor/features/gotoError/register";
import "monaco-editor/features/gotoLine/register";
import "monaco-editor/features/hover/register";
import "monaco-editor/features/indentation/register";
import "monaco-editor/features/iPadShowKeyboard/register";
import "monaco-editor/features/lineSelection/register";
import "monaco-editor/features/linesOperations/register";
import "monaco-editor/features/multicursor/register";
import "monaco-editor/features/parameterHints/register";
import "monaco-editor/features/smartSelect/register";
import "monaco-editor/features/snippet/register";
import "monaco-editor/features/suggest/register";
// In Monaco 0.58 features/suggest/register only adds the inline variant: the suggestion list itself is here.
import "monaco-editor/editor/contrib/suggest/browser/suggestController";
import "monaco-editor/features/tokenization/register";
import "monaco-editor/features/toggleHighContrast/register";
import "monaco-editor/features/toggleTabFocusMode/register";
import "monaco-editor/features/unicodeHighlighter/register";
import "monaco-editor/features/wordHighlighter/register";
import "monaco-editor/features/wordOperations/register";
import "monaco-editor/features/wordPartOperations/register";

import "monaco-editor/languages/definitions/cpp/register";
import "monaco-editor/languages/definitions/python/register"; // files that end in .py (A18.6)

import { registerIntelliSense } from "./monaco_intellisense";
import { registerPythonIntelliSense } from "./monaco_python";

// The editor worker (word suggestions, diffs) is the only worker: C++ has no language worker.
(self as any).MonacoEnvironment = {
    getWorker: () => new Worker(new URL("monaco-editor/editor/editor.worker", import.meta.url)),
};

registerIntelliSense(monaco);
registerPythonIntelliSense(monaco);

export { monaco };
