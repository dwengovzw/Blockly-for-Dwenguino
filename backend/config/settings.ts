// The web app's settings (REFACTORING_PLAN.md A10.1). Every environment variable of the web app is
// read here, once, when this module is imported. The rest of the backend uses `settings`.
//
// NODE_ENV only picks defaults: each behaviour has its own variable, so for example the dev site
// can have test logins and still send the same security headers as production.
//
// Not here: the compile settings (backend/compile/, COMPILE_*, COMPILER_*, DEPLOYED_OS) and
// LOG_LEVEL (utils/logger.ts). The compile worker uses those and runs without the web app's
// settings or secrets.

export type ProviderKey = "github" | "leerId" | "beACM";

export interface OAuthProviderSettings {
    clientId: string;
    clientSecret: string;
    authorizeUrl: string;
    tokenUrl: string;
    userinfoUrl: string;
    defaultScope: string;
    responseTypes: string;
    logoutUrl: string;
}

export interface Settings {
    nodeEnv: string;
    port: number;
    /** Public URL of the site, without a trailing slash. */
    serverUrl: string;
    /** Origin allowed by CORS and added to the CSP; unset: CORS allows every origin, without cookies. */
    corsOrigin: string | undefined;
    viewsDir: string | undefined;
    /** Folder with the frontend, relative to the working directory. */
    frontendDir: string;

    mongodbUri: string;
    eraseDatabaseOnSync: boolean;

    jwtSecret: string;
    cookieSecret: string;
    cookieName: string | undefined;
    cookieSecure: boolean;
    trustProxyHops: number;

    /** Helmet: the CSP and the other security headers. */
    securityHeaders: boolean;
    /** Strict-Transport-Security; only meaningful on a site served over HTTPS. */
    hsts: boolean;
    /** Serve *.map files under /dwenguinoblockly: they expose the original source. */
    serveSourceMaps: boolean;

    /** Log in as a mock user without OAuth (/oauth/login?platform=test). Never in production. */
    testLogins: boolean;
    /** Put the mock users and their demo data in the database at start-up. Never in production. */
    seedMockData: boolean;
    /**
     * Class groups, assignments and portfolios (A10.3): their routes and their dashboard menu items.
     * Off in production until the research team turns them on.
     */
    classroomFeatures: boolean;
    /**
     * Simulator scenarios that are hidden from users and that this site offers all the same
     * (REFACTORING_PLAN.md A12.6): their names, as in each scenario's manifest. The IDE ignores a
     * name that is no hidden scenario.
     */
    extraScenarios: string[];
    /**
     * Boards that are hidden from users and that this site offers all the same (REFACTORING_PLAN.md
     * A18): their keys, as in shared/types/boards.ts. The IDE ignores a name that is no hidden board.
     */
    extraBoards: string[];

    rateLimitCompilePerMinute: number;
    rateLimitLoggingPerMinute: number;
    rateLimitSharePerMinute: number;
    shutdownTimeoutMs: number;
    /**
     * Largest request body in kB (JSON and forms). Saved programs carry the Blockly XML and every
     * code tab, and a compile request carries the code (compile_guard allows 512 kB of source).
     */
    bodyLimitKb: number;

    oauthRedirectUrl: string;
    oauthPostLogoutRedirect: string;
    oauth: Record<ProviderKey, OAuthProviderSettings>;

    /** Settings that are missing or wrong: the app must not start (see index.ts). */
    problems: string[];
    /** Settings that work but should change. */
    warnings: string[];
}

const DEV_DATABASE = "mongodb://localhost/dwenguinoblockly_test_users";
const PLACEHOLDER_SECRET = "change-me";

const PROVIDER_PREFIX: Record<ProviderKey, string> = { github: "GITHUB", leerId: "LEERID", beACM: "ACM" };

export function loadSettings(env: NodeJS.ProcessEnv = process.env): Settings {
    const problems: string[] = [];
    const warnings: string[] = [];
    const nodeEnv = env.NODE_ENV || "";
    const production = nodeEnv === "production";
    const development = nodeEnv === "development";

    const text = (name: string, fallback = ""): string => {
        const value = env[name];
        return value === undefined || value.trim() === "" ? fallback : value.trim();
    };
    const required = (name: string): string => {
        const value = text(name);
        if (!value) problems.push(`${name} is not set.`);
        return value;
    };
    const flag = (name: string, fallback: boolean): boolean => {
        const value = text(name).toLowerCase();
        if (value === "") return fallback;
        if (value === "true") return true;
        if (value === "false") return false;
        problems.push(`${name} must be true or false, not "${env[name]}".`);
        return fallback;
    };
    const integer = (name: string, fallback: number, min: number): number => {
        const value = text(name);
        if (value === "") return fallback;
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < min) {
            problems.push(`${name} must be a whole number of at least ${min}, not "${env[name]}".`);
            return fallback;
        }
        return parsed;
    };
    const names = (name: string): string[] => {
        const list = text(name).split(",").map((part) => part.trim()).filter((part) => part !== "");
        const wrong = list.filter((part) => !/^[a-z][a-z0-9_]{0,39}$/.test(part));
        if (wrong.length > 0 || list.length > 20) {
            problems.push(`${name} must be a list of at most 20 names (small letters, digits and _) with commas between them, not "${env[name]}".`);
            return [];
        }
        return [...new Set(list)];
    };
    const secret = (name: string): string => {
        const value = required(name);
        if (production && value === PLACEHOLDER_SECRET) problems.push(`${name} still has the example value.`);
        return value;
    };

    const serverUrl = required("SERVER_URL").replace(/\/+$/, "");

    let mongodbUri = text("MONGODB_URI");
    if (!mongodbUri) {
        if (production) problems.push("MONGODB_URI is not set.");
        mongodbUri = DEV_DATABASE;
    }

    const testLogins = flag("TEST_LOGINS", development);
    if (testLogins && production) problems.push("TEST_LOGINS is on with NODE_ENV=production: anyone could log in as any test user.");
    const seedMockData = flag("SEED_MOCK_DATA", development);
    if (seedMockData && production) problems.push("SEED_MOCK_DATA is on with NODE_ENV=production.");

    const oauth = {} as Record<ProviderKey, OAuthProviderSettings>;
    for (const key of Object.keys(PROVIDER_PREFIX) as ProviderKey[]) {
        const p = PROVIDER_PREFIX[key];
        let clientSecret = text(`${p}_OAUTH_CLIENT_SECRET`);
        if (!clientSecret && text(`${p}_OAUTH_APPLICATION_TEST_SECRET`)) {
            clientSecret = text(`${p}_OAUTH_APPLICATION_TEST_SECRET`);
            warnings.push(`${p}_OAUTH_APPLICATION_TEST_SECRET is an old name: rename it to ${p}_OAUTH_CLIENT_SECRET.`);
        }
        oauth[key] = {
            clientId: text(`${p}_OAUTH_CLIENT_ID`),
            clientSecret,
            authorizeUrl: text(`${p}_OAUTH_AUTHORIZE_URL`),
            tokenUrl: text(`${p}_OAUTH_TOKEN_URL`),
            userinfoUrl: text(`${p}_OAUTH_USERINFO_URL`),
            defaultScope: text(`${p}_OAUTH_DEFAULT_SCOPE`),
            responseTypes: text(`${p}_OAUTH_RESPONSE_TYPES`),
            logoutUrl: text(`${p}_OAUTH_LOGOUT_URL`),
        };
    }
    // The ACM login has always asked LeerID's user info URL; ACM_OAUTH_USERINFO_URL can override it (A10.7).
    oauth.beACM.userinfoUrl ||= oauth.leerId.userinfoUrl;
    // GitHub's user info is its REST API; GITHUB_OAUTH_USERINFO_URL can override it.
    oauth.github.userinfoUrl ||= "https://api.github.com/user";

    return {
        nodeEnv,
        port: integer("PORT", 12032, 1),
        serverUrl,
        corsOrigin: text("CORS_ORIGIN") || undefined,
        viewsDir: text("VIEWS_DIR") || undefined,
        frontendDir: text("FRONTEND_DIR", nodeEnv === "standalone" ? "../Blockly-for-Dwenguino" : "Blockly-for-Dwenguino"),

        mongodbUri,
        // Only the exact value "true" erases the database: anything else must not.
        eraseDatabaseOnSync: env.ERASE_DATABASE_ON_SYNC === "true",

        jwtSecret: secret("JWT_SECRET"),
        cookieSecret: secret("COOKIE_SECRET"),
        cookieName: text("COOKIE_NAME") || undefined,
        cookieSecure: flag("COOKIE_SECURE", production),
        trustProxyHops: integer("TRUST_PROXY_HOPS", 1, 0),

        securityHeaders: flag("SECURITY_HEADERS", true),
        hsts: flag("HSTS", production),
        serveSourceMaps: flag("SERVE_SOURCE_MAPS", !production),

        testLogins,
        seedMockData,
        classroomFeatures: flag("CLASSROOM_FEATURES", development),
        extraScenarios: names("EXTRA_SCENARIOS"),
        extraBoards: names("EXTRA_BOARDS"),

        rateLimitCompilePerMinute: integer("RATE_LIMIT_COMPILE_PER_MINUTE", 120, 1),
        rateLimitLoggingPerMinute: integer("RATE_LIMIT_LOGGING_PER_MINUTE", 3000, 1),
        rateLimitSharePerMinute: integer("RATE_LIMIT_SHARE_PER_MINUTE", 300, 1),
        shutdownTimeoutMs: integer("SHUTDOWN_TIMEOUT_MS", 30000, 0),
        bodyLimitKb: integer("BODY_LIMIT_KB", 2048, 100),

        oauthRedirectUrl: text("OAUTH_REDIRECT_URL"),
        oauthPostLogoutRedirect: text("OAUTH_POST_LOGOUT_REDIRECT"),
        oauth,

        problems,
        warnings,
    };
}

/** The switches worth one line in the start-up log. */
export function describeSettings(s: Settings): string {
    const on = (name: string, value: boolean) => `${name} ${value ? "on" : "off"}`;
    return [
        `NODE_ENV=${s.nodeEnv || "(unset)"}`,
        on("security headers", s.securityHeaders),
        on("HSTS", s.hsts),
        on("secure cookies", s.cookieSecure),
        on("test logins", s.testLogins),
        on("mock data", s.seedMockData),
        on("class groups and portfolios", s.classroomFeatures),
        `extra scenarios ${s.extraScenarios.length > 0 ? s.extraScenarios.join(" ") : "none"}`,
        `extra boards ${s.extraBoards.length > 0 ? s.extraBoards.join(" ") : "none"}`,
    ].join(", ");
}

export const settings: Settings = loadSettings();
