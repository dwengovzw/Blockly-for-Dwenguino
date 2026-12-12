/**
 * Small, forgiving reading of a student's C++ for IntelliSense (A9.5): no parser, a few scans that are
 * right for the programs students write and harmless when they are not.
 */

type ScanState = "code" | "line-comment" | "block-comment" | "string" | "char";

/**
 * Walks the code and calls `keep(i, state)` for each character: whether it is code, or in a comment,
 * a string or a character literal. Returns the state after the last character.
 */
function scan(code: string, keep: (i: number, state: ScanState) => void = () => {}): ScanState {
    let state: ScanState = "code";
    for (let i = 0; i < code.length; i++) {
        const c = code[i];
        const next = code[i + 1];
        if (state === "code") {
            if (c === "/" && next === "/") state = "line-comment";
            else if (c === "/" && next === "*") {
                state = "block-comment";
                keep(i, state);
                i++;
            } else if (c === '"') {
                keep(i, "code"); // the quotes stay, so `"abc".` is not a name followed by a dot
                state = "string";
                continue;
            } else if (c === "'") {
                keep(i, "code");
                state = "char";
                continue;
            }
        } else if (state === "line-comment") {
            if (c === "\n") state = "code";
        } else if (state === "block-comment") {
            if (c === "*" && next === "/") {
                keep(i, state);
                i++;
                keep(i, state);
                state = "code";
                continue;
            }
        } else {
            const quote = state === "string" ? '"' : "'";
            if (c === "\\") {
                keep(i, state);
                i++;
            } else if (c === quote || c === "\n") {
                state = "code";
            }
        }
        keep(i, state);
    }
    return state;
}

/**
 * The code with the insides of comments, strings and character literals replaced by spaces (newlines
 * kept), so offsets stay the same and nothing in them looks like code.
 */
export function blankCommentsAndStrings(code: string): string {
    const chars = code.split("");
    scan(code, (i, state) => {
        if (state !== "code" && chars[i] !== "\n") {
            chars[i] = " ";
        }
    });
    return chars.join("");
}

/** Whether the end of this text (the cursor) is inside a comment, a string or a character literal. */
export function endsInCommentOrString(textBefore: string): boolean {
    return scan(textBefore) !== "code";
}

/**
 * Variables declared with one of these classes: `Servo s;`, `Servo left, right;`,
 * `NewPing sonar(SONAR_1_TRIG, SONAR_1_ECHO, 200);`, `DCMotor motors[2];`. Returns variable → class.
 * Scope is ignored: a name declared anywhere in the file counts.
 */
export function scanDeclarations(code: string, classNames: Iterable<string>): Map<string, string> {
    const text = blankCommentsAndStrings(code);
    const found = new Map<string, string>();
    for (const className of classNames) {
        const at = new RegExp(`(^|[^\\w.>:])${className}(?!\\w)\\s*(?:\\*|&)?\\s*(?=[A-Za-z_])`, "g");
        for (let m; (m = at.exec(text)); ) {
            let i = m.index + m[0].length;
            // One or more declarators: name, then (...), [...] or = ..., up to , or ;. They count only
            // when a ; ends them: `(Servo s, int angle)` is a parameter list.
            const names: string[] = [];
            for (;;) {
                const name = /^[*&\s]*([A-Za-z_]\w*)/.exec(text.slice(i));
                if (!name) break;
                i += name[0].length;
                let depth = 0;
                let end = -1;
                for (let j = i; j < text.length; j++) {
                    const c = text[j];
                    if (c === "(" || c === "[" || c === "{") depth++;
                    else if (c === ")" || c === "]" || c === "}") depth--;
                    if (depth < 0) break;
                    if (depth === 0 && (c === "," || c === ";")) {
                        end = j;
                        break;
                    }
                }
                if (end === -1) break; // not a declaration (a cast, a parameter list, unfinished code)
                names.push(name[1]);
                if (text[end] === ";") {
                    names.forEach((n) => found.set(n, className));
                    break;
                }
                i = end + 1;
            }
        }
    }
    return found;
}

/** `name.` or `name->` (also `name[i].`) right before the cursor: the receiver and what is typed after it. */
export function memberAccessBefore(textBefore: string): { receiver: string; prefix: string } | null {
    const m = /([A-Za-z_]\w*)\s*(?:\[[^\]\n]*\]\s*)*(?:\.|->)\s*([A-Za-z_]\w*)?$/.exec(blankCommentsAndStrings(textBefore));
    return m ? { receiver: m[1], prefix: m[2] ?? "" } : null;
}

/**
 * The call the cursor is in: the function's name, its receiver (for `s.write(`) or the class of a
 * declaration (`NewPing sonar(`), and the index of the argument the cursor is at.
 */
export function callBefore(textBefore: string): { name: string; receiver: string | null; declaredClass: string | null; argument: number } | null {
    const text = blankCommentsAndStrings(textBefore.slice(-2000));
    let depth = 0;
    let argument = 0;
    for (let i = text.length - 1; i >= 0; i--) {
        const c = text[i];
        if (c === ")" || c === "]" || c === "}") depth++;
        else if (c === "[" || c === "{") {
            if (depth === 0) return null;
            depth--;
        } else if (c === ";" && depth === 0) {
            return null;
        } else if (c === "," && depth === 0) {
            argument++;
        } else if (c === "(") {
            if (depth > 0) {
                depth--;
                continue;
            }
            const before = text.slice(0, i);
            const call = /(?:([A-Za-z_]\w*)\s*(?:\[[^\]\n]*\]\s*)*(?:\.|->)\s*)?([A-Za-z_]\w*)\s*$/.exec(before);
            if (!call) return null;
            const declaration = /([A-Za-z_]\w*)\s+[A-Za-z_]\w*\s*$/.exec(before);
            return { name: call[2], receiver: call[1] ?? null, declaredClass: call[1] ? null : declaration?.[1] ?? null, argument };
        }
    }
    return null;
}

export interface ParsedSignature {
    label: string;
    name: string;
    /** Each parameter's text and its position in the label. */
    parameters: { label: string; name: string; start: number; end: number }[];
}

/** "void tone(uint8_t pin, unsigned int frequency)" → its name and parameters (with positions). */
export function parseSignature(signature: string): ParsedSignature {
    const open = signature.indexOf("(");
    const close = signature.lastIndexOf(")");
    const name = /([A-Za-z_]\w*)\s*$/.exec(signature.slice(0, open))?.[1] ?? "";
    const inside = signature.slice(open + 1, close);
    const parameters: ParsedSignature["parameters"] = [];
    if (inside.trim() !== "" && inside.trim() !== "void") {
        let depth = 0;
        let start = 0;
        for (let i = 0; i <= inside.length; i++) {
            const c = inside[i];
            if (c === "(" || c === "[") depth++;
            else if (c === ")" || c === "]") depth--;
            if (i === inside.length || (c === "," && depth === 0)) {
                const raw = inside.slice(start, i);
                const label = raw.trim();
                const offset = open + 1 + start + (raw.length - raw.trimStart().length);
                // The parameter's name: inside (*name) for a function pointer, otherwise the last word before = or [.
                const pointer = /\(\s*\*\s*([A-Za-z_]\w*)\s*\)/.exec(label);
                const plain = /([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(?:=.*)?$/.exec(label);
                parameters.push({ label, name: pointer?.[1] ?? plain?.[1] ?? label, start: offset, end: offset + label.length });
                start = i + 1;
            }
        }
    }
    return { label: signature, name, parameters };
}

/** A snippet that calls the function with placeholders for its parameters: "tone(${1:pin}, ${2:frequency})". */
export function callSnippet(signature: string): string {
    const { name, parameters } = parseSignature(signature);
    return `${name}(${parameters.map((p, i) => `\${${i + 1}:${p.name}}`).join(", ")})`;
}
