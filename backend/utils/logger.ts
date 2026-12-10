// Minimal leveled logger. LOG_LEVEL = error | warn | info | debug (default: info).
// Production logs only what helps to run the server: start-up, errors and warnings.
// Per-request details (compile commands, student events) are debug-level.

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 } as const;
type Level = keyof typeof LEVELS;

function currentLevel(): number {
    const name = (process.env.LOG_LEVEL || "info").toLowerCase() as Level;
    return LEVELS[name] ?? LEVELS.info;
}

function write(level: Level, args: unknown[]) {
    if (LEVELS[level] > currentLevel()) return;
    const line = [new Date().toISOString(), level.toUpperCase(), ...args];
    (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(...line);
}

export const logger = {
    error: (...args: unknown[]) => write("error", args),
    warn: (...args: unknown[]) => write("warn", args),
    info: (...args: unknown[]) => write("info", args),
    debug: (...args: unknown[]) => write("debug", args),
};
