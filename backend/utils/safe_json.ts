/**
 * Serializes a value as JSON that is safe to print inside an inline <script> in a template.
 * Escapes the characters that could end the script element (`</script>`), open a comment, or
 * break the JS string (U+2028/U+2029), so user data cannot become HTML or code.
 */
export function jsonForInlineScript(value: unknown): string {
    const json = JSON.stringify(value === undefined ? null : value);
    return json
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}
