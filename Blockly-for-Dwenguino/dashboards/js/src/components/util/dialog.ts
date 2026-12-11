/**
 * One dialog for the whole application (REFACTORING_PLAN.md A8.3), built on vaadin-dialog.
 * It replaces the Bootstrap modals of the IDE. The IDE's own code reaches it through
 * window.DwengoUI.showDialog (see ./index.ts).
 */
import "@vaadin/dialog";
import "@vaadin/button";
import type { Dialog } from "@vaadin/dialog";
import { html, render, type TemplateResult } from "lit";
import { msg } from "@lit/localize";

export interface DialogButton {
    label: string;
    /** What showDialog's `closed` resolves to when this button is pressed. */
    value: string;
    /** Vaadin button theme, e.g. "primary", "tertiary", "error". */
    theme?: string;
}

export interface DialogOptions {
    title: string;
    /** Text (shown as text, never as HTML), a node, or a Lit template. */
    body: Node | string | TemplateResult;
    /** Default: one "OK" button. An empty list shows no buttons. */
    buttons?: DialogButton[];
    /** CSS width, e.g. "32rem". The dialog is never wider than the screen. */
    width?: string;
    /** Id of the dialog element, for tests and styling. */
    id?: string;
    /** Whether clicking outside the dialog or pressing Escape closes it (default true). */
    dismissable?: boolean;
}

export interface DialogHandle {
    /** The value of the button that closed the dialog, or null when it was dismissed. */
    closed: Promise<string | null>;
    close(value?: string | null): void;
    element: Dialog;
}

export function showDialog(options: DialogOptions): DialogHandle {
    const dialog = document.createElement("vaadin-dialog") as Dialog;
    if (options.id) {
        dialog.id = options.id;
    }
    dialog.classList.add("dwengo-dialog");
    dialog.headerTitle = options.title;
    dialog.setAttribute("aria-label", options.title);
    const dismissable = options.dismissable ?? true;
    dialog.noCloseOnOutsideClick = !dismissable;
    dialog.noCloseOnEsc = !dismissable;
    if (options.width) {
        dialog.width = `min(${options.width}, calc(100vw - 2rem))`;
    }

    let result: string | null = null;
    let resolveClosed: (value: string | null) => void;
    const closed = new Promise<string | null>((resolve) => (resolveClosed = resolve));
    const close = (value: string | null = null) => {
        result = value;
        dialog.opened = false;
    };

    const body = toNode(options.body);
    const buttons = options.buttons ?? [{ label: msg("OK"), value: "ok", theme: "primary" }];

    dialog.headerRenderer = (root) => {
        render(html`<vaadin-button theme="tertiary icon" class="dwengo-dialog__close"
                aria-label="${msg("Close")}" title="${msg("Close")}" @click=${() => close(null)}>
                <span aria-hidden="true" class="material-symbols-outlined">close</span>
            </vaadin-button>`, root);
    };
    dialog.renderer = (root) => {
        if (root.firstChild !== body) {
            root.replaceChildren(body);
        }
    };
    if (buttons.length > 0) {
        dialog.footerRenderer = (root) => {
            render(html`${buttons.map((button) => html`
                <vaadin-button theme="${button.theme ?? ""}" data-value="${button.value}"
                    @click=${() => close(button.value)}>${button.label}</vaadin-button>`)}`, root);
        };
    }
    dialog.addEventListener("closed", () => {
        dialog.remove();
        resolveClosed(result);
    });
    document.body.append(dialog);
    // Open after the current event: a click that opens the dialog would otherwise reach the
    // document and count as a click outside it, which closes it again.
    setTimeout(() => {
        dialog.opened = true;
    });
    return { closed, close, element: dialog };
}

function toNode(body: DialogOptions["body"]): Node {
    if (typeof body === "string") {
        return document.createTextNode(body);
    }
    if (body instanceof Node) {
        return body;
    }
    const container = document.createElement("div");
    render(body, container);
    return container;
}

export interface ConfirmOptions {
    title: string;
    body: DialogOptions["body"];
    /** Label of the button that confirms; default "Yes". */
    confirmLabel?: string;
    /** Shows the confirm button in the error colour, for deleting. */
    danger?: boolean;
}

/** Asks a yes/no question; resolves true only when the user confirms. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
    const { closed } = showDialog({
        title: options.title,
        body: options.body,
        width: "28rem",
        buttons: [
            { label: msg("Cancel"), value: "cancel", theme: "tertiary" },
            { label: options.confirmLabel ?? msg("Yes"), value: "confirm", theme: options.danger ? "primary error" : "primary" },
        ],
    });
    return closed.then((value) => value === "confirm");
}
