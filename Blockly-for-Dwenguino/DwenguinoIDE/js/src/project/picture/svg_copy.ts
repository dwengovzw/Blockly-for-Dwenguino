/**
 * A copy of a drawn SVG element that stands on its own (REFACTORING_PLAN.md A15.1): the look
 * that the page's style sheets give is written on each element, and pictures it refers to are
 * taken in. The copy then looks the same in a file, in a worksheet and as a PNG.
 */

/** Properties an element takes over from its parent: written only where they differ from it. */
const INHERITED = [
    "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
    "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "font-family", "font-size", "font-weight", "font-style",
    "text-anchor", "dominant-baseline", "letter-spacing", "visibility", "paint-order", "color",
];

/** Properties an element does not take over, with the value that says nothing. */
const OWN: [string, string][] = [["opacity", "1"], ["filter", "none"], ["mix-blend-mode", "normal"], ["vector-effect", "none"], ["text-decoration-line", "none"]];

export interface CopyOptions {
    /** True for an element that stays out of the copy (with what is in it). */
    skip?: (element: Element) => boolean;
}

/** The copy of the element, with the look it has on the page; null when it is not shown. */
export function standaloneCopy(source: Element, options: CopyOptions = {}): Element | null {
    return copy(source, null, options);
}

function copy(source: Element, parentStyle: CSSStyleDeclaration | null, options: CopyOptions): Element | null {
    if (options.skip?.(source)) {
        return null;
    }
    const style = getComputedStyle(source);
    if (style.display === "none") {
        return null;
    }
    const clone = source.cloneNode(false) as Element;
    clone.removeAttribute("class");
    clone.removeAttribute("id");
    for (const name of [...clone.getAttributeNames()]) {
        if (name.startsWith("data-") || name.startsWith("aria-") || name === "tabindex" || name === "role") {
            clone.removeAttribute(name);
        }
    }
    const rules: string[] = [];
    for (const name of INHERITED) {
        const value = style.getPropertyValue(name);
        if (value && (!parentStyle || parentStyle.getPropertyValue(name) !== value)) {
            rules.push(`${name}:${value}`);
        }
    }
    for (const [name, nothing] of OWN) {
        const value = style.getPropertyValue(name);
        if (value && value !== nothing) {
            rules.push(`${name}:${value}`);
        }
    }
    if (rules.length > 0) {
        clone.setAttribute("style", rules.join(";"));
    } else {
        clone.removeAttribute("style");
    }
    // A text keeps the width it has on the page, whatever font the reader of the file has: the
    // page's own font does not travel with the picture, and a wider one would stick out of a block.
    if (source.localName === "text" && source.childElementCount === 0) {
        const length = (source as SVGTextElement).getComputedTextLength?.() ?? 0;
        if (length > 0) {
            clone.setAttribute("textLength", String(Math.round(length * 100) / 100));
            clone.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
    }
    // An id is kept where the drawing refers to it (a filter, a pattern, a clip path).
    const id = source.getAttribute("id");
    if (id && ["filter", "pattern", "clipPath", "mask", "linearGradient", "radialGradient", "marker", "symbol"].includes(source.localName)) {
        clone.setAttribute("id", id);
    }
    for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
            clone.appendChild(child.cloneNode());
        } else if (child.nodeType === Node.ELEMENT_NODE) {
            const copied = copy(child as Element, style, options);
            if (copied) {
                clone.appendChild(copied);
            }
        }
    }
    return clone;
}

const XLINK = "http://www.w3.org/1999/xlink";

/** A file of this site as a data URL; null when it cannot be read. */
async function asDataUrl(url: string): Promise<string | null> {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            return null;
        }
        const blob = await response.blob();
        return await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
}

/** Takes the pictures the copy refers to (<image href>) into it: a file on its own cannot fetch them. */
export async function inlineImages(root: Element): Promise<void> {
    const images = [...root.querySelectorAll("image")];
    const urls = new Map<string, Promise<string | null>>();
    await Promise.all(images.map(async (image) => {
        const url = image.getAttribute("href") ?? image.getAttributeNS(XLINK, "href");
        if (!url || url.startsWith("data:")) {
            return;
        }
        if (!urls.has(url)) {
            urls.set(url, asDataUrl(new URL(url, document.baseURI).href));
        }
        const data = await urls.get(url);
        image.removeAttributeNS(XLINK, "href");
        if (data) {
            image.setAttribute("href", data);
        } else {
            image.remove();
        }
    }));
}

/** The element as SVG text. */
export function svgText(element: Element): string {
    return new XMLSerializer().serializeToString(element);
}
