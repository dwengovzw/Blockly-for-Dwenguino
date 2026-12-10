import { rateLimit } from "express-rate-limit";

// Limits per client IP address. A whole class usually shares one school IP address, so the
// limits are generous: they stop floods, not normal classroom use. All can be tuned with env.

const perMinute = (name: string, fallback: number) => {
    const value = parseInt(process.env[name] || "", 10);
    return Number.isInteger(value) && value > 0 ? value : fallback;
};

/** Compiling is CPU-heavy: about 30 students compiling every 30 s is 60 a minute. */
const compileRateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: perMinute("RATE_LIMIT_COMPILE_PER_MINUTE", 120),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    // The IDE shows a compile error only for a 200 response with an error.log attachment
    // (see sendErrorMessage in util.controller.ts), so a refusal is sent the same way.
    handler: (req, res) => {
        const body = JSON.stringify({
            status: "error",
            info: "Too many compile requests",
            message: {},
            trace: "Too many programs were compiled from your network in the last minute. Wait a minute and try again.",
        });
        res.writeHead(200, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-disposition": "attachment;filename=error.log",
            "Content-Length": Buffer.byteLength(body, "utf8"),
        });
        res.end(body, "utf8");
    },
});

/** Activity logging sends an event for most clicks in the editor. */
const loggingRateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: perMinute("RATE_LIMIT_LOGGING_PER_MINUTE", 3000),
    standardHeaders: "draft-7",
    legacyHeaders: false,
});

export { compileRateLimit, loggingRateLimit };
