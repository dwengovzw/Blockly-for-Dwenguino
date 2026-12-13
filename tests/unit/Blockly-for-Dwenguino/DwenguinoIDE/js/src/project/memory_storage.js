/** A Storage (localStorage, sessionStorage) in memory, with what it holds in `items`. */
export function memoryStorage(initial = {}) {
    const items = { ...initial };
    return {
        items,
        get length() { return Object.keys(items).length; },
        key: (index) => Object.keys(items)[index] ?? null,
        getItem: (key) => (key in items ? items[key] : null),
        setItem: (key, value) => { items[key] = String(value); },
        removeItem: (key) => { delete items[key]; },
    };
}

/**
 * Web Locks (navigator.locks) in memory, shared by the "tabs" that are given the same object.
 * release(name) gives a lock up, as the browser does when the page that holds it is closed.
 */
export function memoryLocks() {
    const held = new Set();
    const waiting = [];
    const take = async (name, callback) => {
        held.add(name);
        try {
            return await callback({ name });
        } finally {
            held.delete(name);
        }
    };
    return {
        held,
        async request(name, options, callback) {
            if (!held.has(name)) return take(name, callback);
            if (options.ifAvailable) return callback(null);
            return new Promise((resolve) => waiting.push({ name, start: () => resolve(take(name, callback)) }));
        },
        release(name) {
            held.delete(name);
            const next = waiting.findIndex((request) => request.name === name);
            if (next >= 0) waiting.splice(next, 1)[0].start();
        },
        async query() {
            return { held: [...held].map((name) => ({ name })) };
        },
    };
}
