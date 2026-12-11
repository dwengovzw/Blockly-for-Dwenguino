/**
 * Dwengo's colours for Vaadin components (REFACTORING_PLAN.md A8.2). Registered styles go into
 * each component's own shadow root, so they also reach components inside other components'
 * shadow roots, which a page stylesheet (DwenguinoIDE/css/dwengo-theme.css) cannot. The colours
 * themselves are the --dwengo-* tokens of that stylesheet. Import this before any component.
 */
import { registerStyles, css } from "@vaadin/vaadin-themable-mixin/register-styles.js";

registerStyles(
    "vaadin-button",
    css`
        :host {
            --vaadin-button-font-weight: 500;
            min-height: var(--dwengo-touch-target, 44px);
        }
        :host([theme~="primary"]) {
            --vaadin-button-background: var(--dwengo-primary, #4e7d24);
            --vaadin-button-text-color: var(--dwengo-on-primary, #fff);
            --vaadin-button-border-color: transparent;
        }
        :host([theme~="primary"]:hover:not([disabled])) {
            --vaadin-button-background: var(--dwengo-primary-hover, #44701f);
        }
        :host([theme~="error"]) {
            --vaadin-button-text-color: var(--dwengo-error, #c62828);
        }
        :host([theme~="primary"][theme~="error"]) {
            --vaadin-button-background: var(--dwengo-error, #c62828);
            --vaadin-button-text-color: #fff;
        }
        :host([theme~="primary"][theme~="error"]:hover:not([disabled])) {
            --vaadin-button-background: #a82020;
        }
        :host([theme~="icon"]) {
            min-width: var(--dwengo-touch-target, 44px);
            padding: 0;
        }
    `
);
