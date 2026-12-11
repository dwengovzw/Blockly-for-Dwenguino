// Safeguards for compiling user-submitted code on the server.
//
// User code is compiled with gcc. gcc can read files from the server's disk at compile time
// (`#include "/path"` or the assembler's `.incbin "/path"`) and put their contents into the
// binary or into the error messages that are sent back. The checks below block those routes
// and keep server secrets out of the compiler's environment.
//
// This is defence in the application. The stronger fix is the compile worker
// (backend/compile_worker.ts, REFACTORING_PLAN.md A5.4): a container without secrets. When the
// web app compiles itself, COMPILE_UID / COMPILE_GID run the compiler as a user that cannot read
// the .env files.

/** Largest program we accept, in characters. Generated programs are a few KB. */
export const MAX_SOURCE_LENGTH = 512 * 1024;

/** Environment variables the compiler toolchain needs. Everything else is left out. */
const ALLOWED_ENV_VARS = ["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TZ"];

/**
 * Builds the environment for a compiler process: only the variables the toolchain needs,
 * never secrets like JWT_SECRET, COOKIE_SECRET or MONGODB_URI.
 */
export function buildCompilerEnv(
    extra: Record<string, string> = {},
    source: NodeJS.ProcessEnv = process.env
): Record<string, string> {
    const env: Record<string, string> = {};
    for (const name of Object.keys(source)) {
        if (ALLOWED_ENV_VARS.includes(name) || name.startsWith("ARDUINO_")) {
            env[name] = source[name] as string;
        }
    }
    // The compile user (COMPILE_UID) needs a home folder it can write to, e.g. for caches.
    if (source.COMPILE_HOME) {
        env.HOME = source.COMPILE_HOME;
    }
    return { ...env, ...extra };
}

/**
 * Options to run the compiler as another OS user, when COMPILE_UID and COMPILE_GID are set
 * and the server runs as root. Returns an empty object otherwise.
 */
export function compilerUserOptions(source: NodeJS.ProcessEnv = process.env): { uid?: number, gid?: number } {
    const uid = parseInt(source.COMPILE_UID || "", 10);
    const gid = parseInt(source.COMPILE_GID || "", 10);
    if (Number.isInteger(uid) && Number.isInteger(gid)) {
        return { uid, gid };
    }
    return {};
}

/**
 * Removes what the C preprocessor removes before it looks at directives: line continuations
 * (backslash-newline) and comments. Comment markers inside string literals are kept.
 * Done so the checks below cannot be dodged with `#inc\<newline>lude` or `#/ * * /include`.
 */
export function normalizeSource(code: string): string {
    const spliced = code.replace(/\\\r?\n/g, "");
    let out = "";
    let i = 0;
    while (i < spliced.length) {
        const c = spliced[i];
        const next = spliced[i + 1];
        if (c === '"' || c === "'") {
            // Copy a string or character literal unchanged.
            let j = i + 1;
            while (j < spliced.length && spliced[j] !== c && spliced[j] !== "\n") {
                j += spliced[j] === "\\" ? 2 : 1;
            }
            out += spliced.slice(i, j + 1);
            i = j + 1;
        } else if (c === "/" && next === "/") {
            while (i < spliced.length && spliced[i] !== "\n") i++;
        } else if (c === "/" && next === "*") {
            const end = spliced.indexOf("*/", i + 2);
            i = end === -1 ? spliced.length : end + 2;
            out += " ";
        } else {
            out += c;
            i++;
        }
    }
    return out;
}

/**
 * Directives that read another file: #include, #include_next, #import, #embed.
 * Comments may sit before the # and between the # and the directive name.
 */
const FILE_DIRECTIVE = /^(?:[ \t]|\/\*[\s\S]*?\*\/)*(?:#|%:)(?:[ \t]|\/\*[\s\S]*?\*\/)*(include_next|include|import|embed)\b(.*)$/gm;

/** Checks the file named by each file directive found in the source. */
function checkFileDirectives(source: string): string | null {
    for (const match of source.matchAll(FILE_DIRECTIVE)) {
        const argument = match[2].trim();
        const literal = /^(?:<([^>]*)>|"([^"]*)")/.exec(argument);
        if (!literal) {
            // A computed include (#include SOME_MACRO) could point anywhere.
            return `#${match[1]} must name a file directly, e.g. #include <Servo.h>.`;
        }
        const file = literal[1] ?? literal[2];
        if (file.startsWith("/") || file.startsWith("\\") || /^[a-zA-Z]:/.test(file) || file.split(/[\\/]/).includes("..")) {
            return `#${match[1]} "${file}" is not allowed: only libraries can be included.`;
        }
    }
    return null;
}

/**
 * Checks user code before it is compiled. Returns null when the code may be compiled, or a
 * message for the user when it is refused.
 *
 * The checks err on the side of refusing: they look at the raw text, so a word like "asm" in
 * a string is refused too. Programs made with the blocks never trigger them.
 */
export function validateSketchSource(code: unknown): string | null {
    if (typeof code !== "string") {
        return "No program code was sent.";
    }
    if (code.length > MAX_SOURCE_LENGTH) {
        return "The program is too large to compile.";
    }
    // Lines joined the way the preprocessor joins them, comments still in place.
    const spliced = code.replace(/\\\r?\n/g, "");

    // Inline assembly is the only way to reach the assembler's .incbin, which copies any file
    // into the binary. Token pasting (##) could build the asm keyword from pieces.
    if (/\b(?:asm|__asm|__asm__)\b/.test(spliced) || /incbin/i.test(spliced)) {
        return "Inline assembly (asm) is not supported by the online compiler.";
    }
    if (spliced.includes("##") || spliced.includes("%:%:")) {
        return "The token-pasting operator (##) is not supported by the online compiler.";
    }
    // Raw string literals (R"(...)") make it hard to tell code from text: not supported.
    if (/(?:^|[^A-Za-z0-9_])(?:u8|u|U|L)?R"/.test(spliced)) {
        return "Raw string literals (R\"...\") are not supported by the online compiler.";
    }
    // Check directives both with comments in place and with comments removed.
    return checkFileDirectives(spliced) ?? checkFileDirectives(normalizeSource(code));
}

/**
 * Removes the server's folder layout from compiler output before it is sent to the user,
 * e.g. "/home/node/deploy/backend/compilation/sketch-abc/sketch.cpp" becomes "sketch.cpp".
 */
export function hideServerPaths(text: string, folders: string | string[]): string {
    if (!text) return text;
    for (const compilationFolder of Array.isArray(folders) ? folders : [folders]) {
        const folder = compilationFolder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        text = text
            .replace(new RegExp(folder + "/sketch-[A-Za-z0-9]+/(?:build-[A-Za-z0-9]+/)?", "g"), "")
            .split(compilationFolder).join("<compiler>");
    }
    return text;
}
