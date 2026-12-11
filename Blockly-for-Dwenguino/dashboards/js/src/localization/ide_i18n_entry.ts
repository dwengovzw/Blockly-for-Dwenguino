/**
 * Entry of ide_i18n.bundle.js, for readonly.ejs: only the IDE's language and texts (window.DwengoUI.t
 * and friends), without the dashboards. The IDE page gets the same from dashboards.bundle.js
 * (components/ide/index.ts); a page loads one of the two, never both.
 */
import { ideLanguage } from "./ide_page";
import type { DwengoUI } from "../components/ide/index";

// No dialogs on the read-only page: only the language part of DwengoUI.
window.DwengoUI = ideLanguage() as DwengoUI;
