// shared/constants/file_names.ts
//
// File names of the code view's tabs. They come from other sites (POST /openTextualProgram), from saved
// programs and from uploaded files, and the IDE shows them in the page, so the backend and the IDE keep
// only the characters below. The IDE also sets tab titles as text, never as HTML.
export const DEFAULT_FILE_NAME = "program.cpp";
export const MAX_FILE_NAME_LENGTH = 64;
// Letters and digits in any script, spaces, and . _ - ( )
const NOT_ALLOWED = /[^\p{L}\p{N} ._()-]/gu;
/** The name without the characters a file name may not have; DEFAULT_FILE_NAME if nothing is left. */
export function safeFileName(value) {
    if (typeof value !== "string") {
        return DEFAULT_FILE_NAME;
    }
    const name = value.replace(/\s+/g, " ").replace(NOT_ALLOWED, "").replace(/ {2,}/g, " ").trim().slice(0, MAX_FILE_NAME_LENGTH).trim();
    return name.replace(/\./g, "") === "" ? DEFAULT_FILE_NAME : name;
}
//# sourceMappingURL=file_names.js.map