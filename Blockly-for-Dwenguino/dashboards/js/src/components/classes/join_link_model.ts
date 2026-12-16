/**
 * The link with which pupils join a class group and its QR code (REFACTORING_PLAN.md A15.9),
 * without the DOM, so that it is tested without a browser.
 */
import qrcode from "qrcode-generator";

/** A sharing code as the backend makes it; anything else never reaches a link or a request. */
export const SHARING_CODE = /^[A-Z0-9]{4,16}$/;

/** The link a pupil opens to join the class group with this code. */
export function joinLink(sharingCode: string, hostname: string, locale: string): string {
    return `${hostname}/dashboard/join/${encodeURIComponent(sharingCode)}?lang=${encodeURIComponent(locale)}`;
}

/** The dark squares of the QR code of a text as one SVG path, and the number of squares on a side. */
export function qrPath(text: string): { path: string, size: number } {
    const code = qrcode(0, "M");
    code.addData(text);
    code.make();
    const size = code.getModuleCount();
    let path = "";
    for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
            if (code.isDark(row, column)) {
                path += `M${column} ${row}h1v1h-1z`;
            }
        }
    }
    return { path, size };
}
