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

/** Web Locks (navigator.locks) in memory, shared by the "tabs" that are given the same object. */
export function memoryLocks() {
    const held = new Set();
    return {
        held,
        async request(name, options, callback) {
            if (held.has(name)) return callback(null);
            held.add(name);
            try {
                return await callback({ name });
            } finally {
                held.delete(name);
            }
        },
        async query() {
            return { held: [...held].map((name) => ({ name })) };
        },
    };
}
