/**
 * The names and the class list of the download of all handed-in work (REFACTORING_PLAN.md
 * A15.14), without the DOM, so that they are tested without a browser.
 */
/** A text as (part of) a file name: letters and digits of any script, spaces and _ - ( ) ' and dots inside. */
function forFileName(text: string, fallback: string): string {
    const name = text.replace(/[^\p{L}\p{N} ._()'-]/gu, " ").replace(/\s+/g, " ").trim().replace(/^[. ]+|[. ]+$/g, "").slice(0, 80).trim();
    return name || fallback;
}

/**
 * A file name per pupil, without extension: "Peeters Jana", with the word for late behind it in
 * brackets. Pupils with the same name get a number. In the order given.
 */
export function fileBaseNames(pupils: { firstname: string; lastname: string; late: boolean }[], lateWord: string): string[] {
    const seen = new Map<string, number>();
    return pupils.map((pupil) => {
        const person = forFileName(`${pupil.lastname} ${pupil.firstname}`, "pupil");
        const number = (seen.get(person.toLowerCase()) ?? 0) + 1;
        seen.set(person.toLowerCase(), number);
        return `${person}${number > 1 ? ` ${number}` : ""}${pupil.late ? ` (${forFileName(lateWord, "late")})` : ""}`;
    });
}

/** The name of the zip file: the assignment's name. */
export function zipFileName(assignmentName: string): string {
    return `${forFileName(assignmentName, "assignment")}.zip`;
}

/** A moment as a spreadsheet reads it: "2026-12-16 17:07", local time; "" without a moment. */
export function sheetMoment(value: string | Date | null | undefined): string {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) {
        return "";
    }
    const two = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/**
 * The separator a spreadsheet program expects on this computer: ";" where a comma is the
 * decimal sign (Dutch, French, German …), "," elsewhere.
 */
export function csvSeparator(locale?: string): "," | ";" {
    return new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",";
}

/**
 * The rows as CSV. A cell that a spreadsheet would read as a formula (a pupil's name is free
 * text) starts with an apostrophe, so that it stays text. With a byte order mark, by which
 * Excel reads the file as UTF-8.
 */
export function csvText(rows: string[][], separator: "," | ";"): string {
    const cell = (value: string) => {
        const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
        return /["\r\n,;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return "﻿" + rows.map((row) => row.map(cell).join(separator)).join("\r\n") + "\r\n";
}
