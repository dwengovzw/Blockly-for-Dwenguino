import path from 'path';
let __dirname = path.resolve();

import express from 'express';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';

//mongoose.set('debug', true);

// Import routers
import blocklyRoutes from './routes/blockly-routes.js'
import dashboardRouter from './routes/dashboard-routes.js'
import oauthRouter from './routes/oauth-routes.js'
import userRouter from "./routes/user.routes.js"
import classGroupRouter from './routes/classgroup.router.js';
import savedProgramsRouter from "./routes/saved_state.router.js"
// Import test router

// For deploying to production
import compression from 'compression';
import helmet from 'helmet';

// For keeping track of sessions
import cookieSession from "cookie-session"
import { SESSION_MAX_AGE_MS } from "./config/session.config.js"

// For profiling the application in development

//Configure cors middleware for the run route to allow all requests
import cors from 'cors';
import assignmentGroupRouter from './routes/assignmentgroup.router.js';
import { portfolioRouter } from './routes/portfolio.router.js';
import { rejectOperatorKeys } from './middleware/reject_operator_keys.js';
import { staticFileGuard } from './middleware/static_file_guard.js';
import { settings } from './config/settings.js';
import { errorHandler } from './middleware/errors.js';

let corsOptions = {
    origin: settings.corsOrigin,
};

// Setup server port
var port = settings.port;

const defaultViewDirectories = [
    "backend/views",
    "Blockly-for-Dwenguino",
];

const resolveViewDirectories = (viewsDirEnv: string | undefined) => {
    if (!viewsDirEnv) {
        return defaultViewDirectories.map((entry) => path.resolve(__dirname, entry));
    }

    try {
        const parsedValue = JSON.parse(viewsDirEnv);
        const entries = Array.isArray(parsedValue) ? parsedValue : [parsedValue];
        return entries.map((entry) => path.resolve(__dirname, String(entry)));
    } catch {
        return viewsDirEnv
            .split(",")
            .map((entry) => entry.trim())
            .filter((entry) => entry.length > 0)
            .map((entry) => path.resolve(__dirname, entry));
    }
}


// Initialize the app
let app = express();

app.use(cors(corsOptions));

// Set view engine
app.set('view engine', 'ejs');
let viewDirs = resolveViewDirectories(settings.viewsDir)
app.set('views', viewDirs);   // For debug


app.use(compression());

// Security headers, in every environment (SECURITY_HEADERS=false turns them off). The CSP lists
// CORS_ORIGIN only when it is set.
if (settings.securityHeaders) {
    const origin = settings.corsOrigin ? [settings.corsOrigin] : [];
    app.use(helmet({
        frameguard: false, // Allow use in iframe
        crossOriginResourcePolicy: { policy: "same-site" },
        strictTransportSecurity: settings.hsts,
      }));
    app.use(helmet.contentSecurityPolicy({
    directives: {
        defaultSrc: ["'self'"],
        formAction: ["'self'", ...origin],
        scriptSrcAttr: ["'self'", "'unsafe-inline'", ...origin],
        // No 'unsafe-eval': the simulator runs the program in JS-Interpreter, which does not
        // evaluate text as code of the page (REFACTORING_PLAN.md, A12.2).
        scriptSrc: ["'self'", "www.googletagmanager.com", "'unsafe-inline'", ...origin],
        frameSrc: ["'self'", "www.googletagmanager.com", "'unsafe-inline'", ...origin],
        styleSrc: ["'self'", "'unsafe-inline'", ...origin, "fonts.googleapis.com"],
        imgSrc: ["'self'", ...origin, "data:", "https://blockly-demo.appspot.com"],
        connectSrc: ["'self'", ...origin, "*.google-analytics.com"],
        fontSrc: ["'self'", "fonts.googleapis.com", ...origin, "https:", "data:"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameAncestors: ["'self'", "https://dwengo.org", "https://www.dwengo.org", ...origin],
    }
    }));
}

app.use(cookieParser());
// Express's default of 100 kB refused larger saved programs and compile requests (BODY_LIMIT_KB).
const bodyLimit = `${settings.bodyLimitKb}kb`;
// Express 5 parses queries "simple" by default; keep "extended" (nested keys, as in Express 4), so
// rejectOperatorKeys still sees ?uuid[$ne]=x as an operator and refuses it.
app.set("query parser", "extended");
app.use(express.json({ limit: bodyLimit })); //Used to parse JSON bodies
app.use(express.urlencoded({ extended: true, limit: bodyLimit })); //Parse URL-encoded bodies
app.use(rejectOperatorKeys); // Refuse MongoDB operators like ?uuid[$ne]=x in any input

app.use(
    cookieSession({
        name: settings.cookieName,
        secret: settings.cookieSecret,
        sameSite: true,
        secure: settings.cookieSecure,
        maxAge: SESSION_MAX_AGE_MS,
    })
)

// Trust only the proxies in front of the app (Apache, nginx), so clients cannot fake their IP address
// with an X-Forwarded-For header and dodge the rate limits. TRUST_PROXY_HOPS=0: no proxy.
if (settings.trustProxyHops > 0) {
    app.set('trust proxy', settings.trustProxyHops)
}

    // Setup static file serving (the guard keeps source code, notes and backups private)
app.use('/dwenguinoblockly', staticFileGuard);
app.use('/dwenguinoblockly', express.static(path.join(__dirname, settings.frontendDir)));

// Health check for Docker and uptime monitors: 200 when the database is reachable, else 503.
app.get("/healthz", async (req, res) => {
    try {
        if (mongoose.connection.readyState === 1) {
            await mongoose.connection.db?.admin().ping();
            return res.status(200).json({ status: "ok" });
        }
    } catch {
        // fall through to 503
    }
    res.status(503).json({ status: "database unavailable" });
});

// Set favicon
app.get("/favicon.ico", (req, res) => {
    return res.sendFile(path.join(__dirname + "/Blockly-for-Dwenguino/favicon.ico"));
})

// Use blockly routes for the app
app.use('/', blocklyRoutes);

// Use dashboard routes
app.use('/dashboard', dashboardRouter);

// Use oauth routes
app.use('/oauth', oauthRouter);

// Use user routes
app.use("/user", userRouter);

// Use saved program routes
app.use("/savedstates", savedProgramsRouter)

// Class groups, assignments and portfolios (REFACTORING_PLAN.md A10.3): CLASSROOM_FEATURES.
if (settings.classroomFeatures) {
    
    // Use classgroup routes
    app.use("/classgroup", classGroupRouter)

    // Use assignment group routes
    app.use("/assignment", assignmentGroupRouter)

    // Use assignment group routes
    app.use("/portfolio", portfolioRouter)
}


// Turns every error of a handler into a status with {message} as JSON (middleware/errors.ts).
app.use(errorHandler);

export { app, port }


