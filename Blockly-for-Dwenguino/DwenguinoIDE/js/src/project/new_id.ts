/** A random id: for a draft, or to name a save. */
export function newId(): string {
    // randomUUID only exists on a secure page (https, or localhost).
    if (typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
