/**
 * The IDE's texts by id (see ./ide_messages.ts), in the active @lit/localize locale.
 * Without a locale set, msg() gives the English text: the unit tests use that.
 */
import { IDE_MESSAGES, BLOCKLY_MESSAGES } from "./ide_messages";

/**
 * lit-localize writes the translations as HTML text (&, < and > as entities), for Lit templates.
 * The IDE uses its texts as plain strings (textContent, Blockly labels, HTML it builds itself), so
 * undo that. The English source comes back from msg() as written, without entities.
 */
function plain(text: string): string {
    return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** The text with this id, or "No translation" for an id the catalog does not have. */
export function t(id: string): string {
    const text = IDE_MESSAGES[id];
    return text ? plain(text()) : "No translation";
}

/** Block colours (hues) Dwengo's blocks refer to as %{BKY_..._HUE}. Constants, not texts. */
const BLOCK_COLOURS: Record<string, string> = {
    LOGIC_HUE: "0",
    MATH_HUE: "45",
    TEXTS_HUE: "225",
    VARIABLES_HUE: "90",
    DWENGUINO_HUE: "315",
    COMMENTS_HUE: "195",
    DRAWINGROBOT_HUE: "230",
};

/**
 * Puts Dwengo's colours and texts into Blockly.Msg, over Blockly's own language file. Call it with
 * the locale set and before the block scripts define their blocks.
 */
export function applyBlocklyMessages(blocklyMsg: Record<string, string>): void {
    Object.assign(blocklyMsg, BLOCK_COLOURS);
    for (const [key, text] of Object.entries(BLOCKLY_MESSAGES)) {
        blocklyMsg[key] = plain(text());
    }
}
