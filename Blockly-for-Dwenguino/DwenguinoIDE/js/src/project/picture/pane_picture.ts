/**
 * What a scenario shows in the simulator, as a picture (REFACTORING_PLAN.md A15.1). A scenario
 * that draws with SVG gives its own picture (Scenario.picture); for the others, which draw with
 * HTML, pictures and canvases each in their own way, this file takes the pane as the browser
 * shows it, without its controls, and cuts the empty space around it away.
 */
import { toCanvas } from "html-to-image";
import type { Picture } from "./sheet.ts";
import { contentBox, type Rgb } from "./pane_box.ts";

/**
 * What stays out: controls, and the menus of the older scenarios. A new scenario marks what is
 * not part of its picture with data-picture="no".
 */
const LEFT_OUT = "button, input, select, textarea, label, .resize-sensor, [data-picture=no], "
    + "#sim_components, #robot_components_menu, #scenario_options, #sensor_options, #sim_settings, #conveyor_modal, #pin_modal";

function rgbOf(color: string): Rgb | null {
    const parts = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(color);
    return parts && (parts[4] === undefined || Number(parts[4]) > 0) ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : null;
}

/** The colour behind the pane's content: its own background, or the nearest one behind it. */
function backgroundOf(element: Element): Rgb {
    for (let at: Element | null = element; at; at = at.parentElement) {
        const color = rgbOf(getComputedStyle(at).backgroundColor);
        if (color) {
            return color;
        }
    }
    return [255, 255, 255];
}

/** Pixels of the image per CSS pixel. */
const SHARPNESS = 2;

/** The pane as it is shown, as a picture; null when it is not shown or shows nothing. */
export async function panePicture(pane: HTMLElement, redraw?: () => void): Promise<Picture | null> {
    if (pane.getClientRects().length === 0) {
        return null;
    }
    const background = backgroundOf(pane);
    // Right before the copy: a 3D canvas holds its drawing only until the browser has shown it.
    redraw?.();
    const canvas = await toCanvas(pane, {
        pixelRatio: SHARPNESS,
        backgroundColor: `rgb(${background.join(",")})`,
        // The pane's texts use the fonts of the system; fetching every web font of the page is slow.
        skipFonts: true,
        // The pane is a layer of its own, as on the page: what lies behind its content (z-index -1) stays in front of its background.
        style: { isolation: "isolate" },
        filter: (node) => !(node instanceof Element) || node === pane || !node.matches(LEFT_OUT),
    });
    const context = canvas.getContext("2d");
    if (!context || canvas.width === 0 || canvas.height === 0) {
        return null;
    }
    const box = contentBox(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, background);
    if (!box) {
        return null;
    }
    const cut = document.createElement("canvas");
    cut.width = box.width;
    cut.height = box.height;
    cut.getContext("2d")!.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    const width = box.width / SHARPNESS;
    const height = box.height / SHARPNESS;
    return { width, height, body: `<image width="${width}" height="${height}" href="${cut.toDataURL("image/png")}"/>` };
}
