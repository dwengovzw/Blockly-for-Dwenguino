import { explainCompileErrors, fillMessage, type CompileErrorExplanation } from "./explain_compile_errors";

/** Looks up a text under `compileErrors` in the message files. */
type Translate = (key: string) => string;

/** At most this many errors are explained; the rest are usually caused by the first ones. */
const MAX_SHOWN = 5;

function explanationText(explanation: CompileErrorExplanation, translate: Translate): string {
    if (explanation.key === "unknown") {
        return explanation.raw;
    }
    return fillMessage(translate(explanation.key), explanation.params);
}

/**
 * A list that explains the errors in compiler output, or null when the output contains no
 * error the IDE can point at (a timeout, a server problem): then only the raw output is useful.
 */
export function renderCompileErrors(trace: string, translate: Translate): HTMLElement | null {
    const explanations = explainCompileErrors(trace);
    if (explanations.length === 0) {
        return null;
    }
    const container = document.createElement("div");
    container.className = "compile-errors";
    if (explanations.length > 1) {
        const hint = document.createElement("p");
        hint.className = "compile-errors__hint";
        hint.textContent = translate("fixFirst");
        container.append(hint);
    }
    const list = document.createElement("ol");
    list.className = "compile-errors__list";
    for (const explanation of explanations.slice(0, MAX_SHOWN)) {
        const item = document.createElement("li");
        item.className = "compile-errors__item";
        if (explanation.line !== null) {
            const line = document.createElement("span");
            line.className = "compile-errors__line";
            line.textContent = fillMessage(translate("line"), [String(explanation.line)]);
            item.append(line, " ");
        }
        const text = document.createElement("span");
        text.className = "compile-errors__text";
        text.textContent = explanationText(explanation, translate);
        // The compiler's own words, for students who want to learn to read them.
        text.title = explanation.raw;
        item.append(text);
        list.append(item);
    }
    container.append(list);
    return container;
}
