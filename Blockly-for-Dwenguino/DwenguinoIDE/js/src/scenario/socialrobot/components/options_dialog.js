/**
 * The options dialog of a social robot component (pins, rotation, scale, ...).
 *
 * The components fill #componentOptionsModalBody with jQuery before the dialog opens, so the
 * body first waits in a hidden holder in the page; showOptionsDialog then moves it into the
 * application's dialog (window.DwengoUI.showDialog).
 */
let current = null;

/** Starts a new options dialog; the previous one, if any, is removed. */
export function createOptionsDialog(title) {
    removeOptionsDialog();
    const holder = document.createElement("div");
    holder.id = "componentOptionsModal";
    holder.hidden = true;
    const body = document.createElement("div");
    body.id = "componentOptionsModalBody";
    body.className = "component-options";
    holder.append(body);
    document.body.append(holder);
    current = { title, holder, body, dialog: null };
}

export function showOptionsDialog() {
    if (!current || current.dialog) {
        return;
    }
    const shown = current;
    shown.dialog = window.DwengoUI.showDialog({
        id: "componentOptionsDialog",
        title: shown.title,
        body: shown.body,
        width: "36rem",
    });
    shown.holder.remove();
    shown.dialog.closed.then(() => {
        if (current === shown) {
            current = null;
        }
    });
}

export function removeOptionsDialog() {
    if (!current) {
        return;
    }
    current.holder.remove();
    if (current.dialog) {
        current.dialog.close();
    }
    current = null;
}
