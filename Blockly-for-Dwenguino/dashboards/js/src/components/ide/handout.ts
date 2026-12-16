/**
 * The printed page of a project (REFACTORING_PLAN.md A15.3): its name, a line for the pupil's
 * name and class, the board and the date, the picture, and by choice the parts list, the code
 * and room for notes. It is printed with the browser's own print window, which also saves a PDF.
 *
 * The page is an element at the end of <body> that only shows in print, where everything else
 * is hidden; it goes when the print window closes.
 */
import { html, nothing, render, type TemplateResult } from "lit";
import { msg } from "@lit/localize";

export interface Handout {
    /** The project's name; "" for a project without one. */
    title: string;
    /** What stands under the title: the board, the scenario. The date is added here. */
    facts: string[];
    /** The picture as an SVG document; null for a page without one. */
    picture: { svg: string; width: number; height: number } | null;
    /** The parts list; null for a page without one. */
    list: { title: string; lines: { count: number; name: string }[] } | null;
    /** The code, a file each; empty for a page without code. */
    code: { name: string; text: string; generated?: boolean }[];
    notes: boolean;
}

/** The lines to write on in the room for notes. */
const NOTE_LINES = 7;

/** Generated code as it is printed: without its rows of empty lines. Code the user wrote is printed as it is. */
export function tidyCode(text: string): string {
    return text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/\n\n(\s*})/g, "\n$1").trim();
}

const SHEET_CLASS = "dwengo-print-sheet";
const STYLE_ID = "dwengo-print-style";

const STYLE = `
.${SHEET_CLASS} { display: none; }
@page { margin: 15mm; }
@media print {
    html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
    /* Not shown and, for an open dialog, which keeps itself displayed (and lies over the page, out of its flow): not visible. */
    body > *:not(.${SHEET_CLASS}) { display: none !important; visibility: hidden !important; }
    .${SHEET_CLASS} { display: block; position: static; color: #111; font: 11pt/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
    .${SHEET_CLASS} header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12mm; border-bottom: 0.4mm solid #4e7d24; padding-bottom: 2mm; }
    .${SHEET_CLASS} h1 { margin: 0; font-size: 18pt; line-height: 1.2; overflow-wrap: anywhere; }
    .${SHEET_CLASS} .fill { flex: none; white-space: nowrap; font-size: 10pt; }
    .${SHEET_CLASS} .fill span { display: inline-block; border-bottom: 0.2mm solid #555; vertical-align: bottom; margin: 0 4mm 0 1.5mm; }
    .${SHEET_CLASS} .fill span.name { width: 45mm; }
    .${SHEET_CLASS} .fill span.class { width: 18mm; margin-right: 0; }
    .${SHEET_CLASS} .facts { margin: 1.5mm 0 6mm; font-size: 9pt; color: #555; }
    .${SHEET_CLASS} h2 { margin: 6mm 0 2mm; font-size: 12pt; break-after: avoid; }
    .${SHEET_CLASS} .picture { display: block; max-width: 100%; max-height: 200mm; margin: 0 auto; break-inside: avoid; }
    .${SHEET_CLASS} .list { break-inside: avoid; }
    .${SHEET_CLASS} table { border-collapse: collapse; }
    .${SHEET_CLASS} td { padding: 0.6mm 0; vertical-align: top; }
    .${SHEET_CLASS} td.count { padding-right: 3mm; text-align: right; color: #555; white-space: nowrap; }
    .${SHEET_CLASS} h3 { margin: 3mm 0 1mm; font: 600 9pt ui-monospace, "Cascadia Mono", Consolas, monospace; break-after: avoid; }
    .${SHEET_CLASS} pre { margin: 0; padding: 3mm; border: 0.2mm solid #bbb; border-radius: 1.5mm; font: 9pt/1.35 ui-monospace, "Cascadia Mono", Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
    .${SHEET_CLASS} .notes { break-inside: avoid; }
    .${SHEET_CLASS} .lines div { height: 9mm; border-bottom: 0.2mm solid #999; }
}
`;

function page(handout: Handout): TemplateResult {
    const date = new Date().toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: "long" });
    const several = handout.code.length > 1;
    return html`
        <header>
            <h1>${handout.title || msg("Untitled project")}</h1>
            <div class="fill">${msg("Name:")}<span class="name"></span>${msg("Class:")}<span class="class"></span></div>
        </header>
        <p class="facts">${[...handout.facts, date].join(" · ")}</p>
        ${handout.picture ? html`<img class="picture" alt="" src=${"data:image/svg+xml;charset=utf-8," + encodeURIComponent(handout.picture.svg)} style="width: ${Math.round(handout.picture.width * 0.75)}pt" />` : nothing}
        ${handout.list
            ? html`<section class="list">
                  <h2>${handout.list.title}</h2>
                  <table>${handout.list.lines.map((line) => html`<tr><td class="count">${line.count} ×</td><td>${line.name}</td></tr>`)}</table>
              </section>`
            : nothing}
        ${handout.code.length > 0
            ? html`<section class="code">
                  <h2>${msg("Code")}</h2>
                  ${handout.code.map((file) => html`${several ? html`<h3>${file.name}</h3>` : nothing}<pre>${file.generated ? tidyCode(file.text) : file.text}</pre>`)}
              </section>`
            : nothing}
        ${handout.notes ? html`<section class="notes"><h2>${msg("Notes")}</h2><div class="lines">${Array.from({ length: NOTE_LINES }, () => html`<div></div>`)}</div></section>` : nothing}
    `;
}

/** Shows the browser's print window with the page. */
export async function printHandout(handout: Handout): Promise<void> {
    Array.from(document.querySelectorAll(`body > .${SHEET_CLASS}`)).forEach((old) => old.remove());
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = STYLE;
        document.head.append(style);
    }
    const sheet = document.createElement("div");
    sheet.className = SHEET_CLASS;
    // Read out as a page of its own would be; on screen it is not shown.
    sheet.lang = document.documentElement.lang;
    render(page(handout), sheet);
    document.body.append(sheet);
    // The picture must be read before the print window takes its copy of the page.
    await Promise.all(Array.from(sheet.querySelectorAll("img")).map((image) => image.decode().catch(() => undefined)));
    window.addEventListener("afterprint", () => sheet.remove(), { once: true });
    window.print();
}
