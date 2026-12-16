/**
 * The link with which pupils join a class group, and the large view of it for the teacher
 * (REFACTORING_PLAN.md A15.9): a QR code, the link and the code in letters a class can read.
 * The link opens the page of ./join_class.ts, which asks before it does anything.
 */
import { html, svg, type TemplateResult } from "lit";
import { msg } from "@lit/localize";
import "@vaadin/button";
import { showDialog } from "../util/dialog";
import { getLocale } from "../../localization/localization";
import { SHARING_CODE, joinLink, qrPath } from "./join_link_model";

const QUIET = 4; // the white border a scanner needs, in squares

function qrPicture(text: string, label: string): TemplateResult {
    const { path, size } = qrPath(text);
    const side = size + 2 * QUIET;
    return html`<svg class="join-qr" role="img" aria-label=${label} viewBox="0 0 ${side} ${side}"
            shape-rendering="crispEdges" style="width: min(100%, 22rem); height: auto; display: block; margin: 0 auto;">
            ${svg`<rect width=${side} height=${side} fill="#fff"></rect>
            <path transform="translate(${QUIET} ${QUIET})" fill="#000" d=${path}></path>`}
        </svg>`;
}

/** The large view for the teacher: show it on the board, pupils scan it or type the code. */
export function showJoinDialog(classGroup: { name: string, sharingCode?: string }) {
    const code = classGroup.sharingCode ?? "";
    if (!SHARING_CODE.test(code)) {
        return null;
    }
    const link = joinLink(code, globalSettings.hostname, getLocale());
    const copy = async (event: Event) => {
        const button = event.currentTarget as HTMLElement;
        const status = button.parentElement?.parentElement?.querySelector("#join_status");
        try {
            await navigator.clipboard.writeText(link);
            if (status) status.textContent = msg("The link is copied.");
        } catch {
            const input = button.parentElement?.querySelector("input");
            input?.select();
            if (status) status.textContent = msg("Copying did not work. The link is selected: copy it yourself.");
        }
    };
    return showDialog({
        id: "join_dialog",
        title: `${msg("Let pupils join")}: ${classGroup.name}`,
        width: "34rem",
        body: html`
            <div class="join-view" style="display: flex; flex-direction: column; gap: 1rem; text-align: center;">
                <p style="margin: 0;">${msg("Scan the code with a phone or tablet, or open the link. Then log in and confirm.")}</p>
                ${qrPicture(link, msg("QR code of the link to join this class"))}
                <div style="display: flex; gap: 0.5rem; align-items: center;">
                    <input id="join_link" readonly aria-label=${msg("Link to join this class")} .value=${link}
                        @focus=${(e: Event) => (e.target as HTMLInputElement).select()}
                        style="flex: 1; min-width: 0; font: inherit; padding: 0.5rem; border: 1px solid #8a8a8a; border-radius: 4px;">
                    <vaadin-button id="join_copy" theme="primary" @click=${copy}>${msg("Copy")}</vaadin-button>
                </div>
                <p style="margin: 0;">${msg("Or under 'Class groups', 'Join class', with this code:")}</p>
                <p id="join_code" style="margin: 0; font-size: 3rem; font-weight: 700; letter-spacing: 0.15em;
                    font-family: ui-monospace, monospace; overflow-wrap: anywhere;">${code}</p>
                <p style="margin: 0; color: #555;">${msg("You approve each pupil afterwards, under 'Awaiting students'.")}</p>
                <p id="join_status" role="status" style="margin: 0; min-height: 1.5em;"></p>
            </div>`,
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
    });
}
