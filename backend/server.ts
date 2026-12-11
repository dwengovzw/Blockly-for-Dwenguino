import path from 'path';
let __dirname = path.resolve();

import express from 'express';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';

//mongoose.set('debug', true);
//import i18n from 'i18n-x';

// Import routers
import blocklyRoutes from './routes/blockly-routes.js'
import dashboardRouter from './routes/dashboard-routes.js'
import oauthRouter from './routes/oauth-routes.js'
import userRouter from "./routes/user.routes.js"
import classGroupRouter from './routes/classgroup.router.js';
import savedProgramsRouter from "./routes/saved_state.router.js"
// Import test router
//import testRouter from './routes/test_auth.routes.js';

// For deploying to production
import compression from 'compression';
import helmet from 'helmet';

// For keeping track of sessions
import cookieSession from "cookie-session"

// For profiling the application in development
//import profiler from 'v8-profiler-node8'

//Configure cors middleware for the run route to allow all requests
import cors from 'cors';
import assignmentGroupRouter from './routes/assignmentgroup.router.js';
import { portfolioRouter } from './routes/portfolio.router.js';
import { rejectOperatorKeys } from './middleware/reject_operator_keys.js';
import { staticFileGuard } from './middleware/static_file_guard.js';

let corsOptions = {
    origin: process.env.CORS_ORIGIN,
};

let options = {}

// Setup server port
var port = parseInt(process.env.PORT || "12032", 10);


let sslPort = process.env.SSLPORT || 443;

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
let viewDirs = resolveViewDirectories(process.env.VIEWS_DIR)
app.set('views', viewDirs);   // For debug


// Optimizations for production
if (process.env.NODE_ENV === 'production') {
    app.use(compression());
    app.use(helmet({
        frameguard: false, // Allow use in iframe
        crossOriginResourcePolicy: { policy: "same-site" }
      }));
    app.use(helmet.contentSecurityPolicy({
    directives: {
        defaultSrc: ["'self'"],
        formAction: ["'self'", `${process.env.CORS_ORIGIN}`],
        scriptSrcAttr: ["'self'", "'unsafe-inline'", `${process.env.CORS_ORIGIN}`],
        scriptSrc: ["'self'", "www.googletagmanager.com", "'unsafe-eval'", "'unsafe-inline'", `${process.env.CORS_ORIGIN}`],
        frameSrc: ["'self'", "www.googletagmanager.com", "'unsafe-eval'", "'unsafe-inline'", `${process.env.CORS_ORIGIN}`],
        styleSrc: ["'self'", "'unsafe-inline'", process.env.CORS_ORIGIN, "fonts.googleapis.com"],
        imgSrc: ["'self'", `${process.env.CORS_ORIGIN}`, "data:", "https://blockly-demo.appspot.com"],
        connectSrc: ["'self'", `${process.env.CORS_ORIGIN}`, "*.google-analytics.com"],
        fontSrc: ["'self'", "fonts.googleapis.com", `${process.env.CORS_ORIGIN}`, "https:", "data:"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameAncestors: ["'self'", "https://dwengo.org", "https://www.dwengo.org", `${process.env.CORS_ORIGIN}`],
    }
    }));
}else{
    app.use(cors({
        origin: '*',
        credentials: true
      }));
}

app.use(cookieParser());
app.use(express.json()); //Used to parse JSON bodies
app.use(express.urlencoded({extended: true})); //Parse URL-encoded bodies
app.use(rejectOperatorKeys); // Refuse MongoDB operators like ?uuid[$ne]=x in any input
//app.use(mongoSanitize({ replaceWith: '_' }));  // Sanitize data in the request body/params/header/query
// app.use((req, res, next) => {
//   if (req.body) mongoSanitize.sanitize(req.body);
//   if (req.params) mongoSanitize.sanitize(req.params);

//   // Do NOT assign to req.query
//   // Instead, if you need sanitized query values, read them into a new object
//   const sanitizedQuery = req.query
//     ? mongoSanitize.sanitize({ ...req.query })
//     : {};

//   // You can use sanitizedQuery in your route handlers instead of req.query
//   //req.sanitizedQuery = sanitizedQuery; // attach as a new property

//   next();
// });
//app.use(expressMongoSanitize());

app.use(
    cookieSession({
        name: process.env.COOKIE_NAME,
        secret: process.env.COOKIE_SECRET,
        sameSite: true,
        secure: process.env.COOKIE_SECURE === "true" ? true : false
    })
)

if (process.env.NODE_ENV === 'production') {
    // Trust only the proxy in front of the app (Apache), so clients cannot fake their IP address
    // with an X-Forwarded-For header and dodge the rate limits. TRUST_PROXY_HOPS overrides it.
    app.set('trust proxy', parseInt(process.env.TRUST_PROXY_HOPS || "1", 10))
}

    // Setup static file serving (the guard keeps source code, notes and backups private)
app.use('/dwenguinoblockly', staticFileGuard);
if (process.env.NODE_ENV === 'production') {
    app.use('/dwenguinoblockly', express.static(path.join(__dirname, 'Blockly-for-Dwenguino')));
} else if (process.env.NODE_ENV === 'standalone') {
    app.use('/dwenguinoblockly', express.static(path.join(__dirname, '..', 'Blockly-for-Dwenguino')));
} else {
    // Debug setup
    app.use('/dwenguinoblockly', express.static(path.join(__dirname, 'Blockly-for-Dwenguino')));
}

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

// Disable these routes for next release
if (process.env.NODE_ENV === 'development') {
    
    // Use classgroup routes
    app.use("/classgroup", classGroupRouter)

    // Use assignment group routes
    app.use("/assignment", assignmentGroupRouter)

    // Use assignment group routes
    app.use("/portfolio", portfolioRouter)
}


// Add default route
app.get("/", (req, res) => res.send('Welcome to blockly'));

export { app, port, sslPort, options }


