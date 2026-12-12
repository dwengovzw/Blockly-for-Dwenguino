import "./config/check_settings.js"; // first: stops here when a setting is wrong
import { app, port } from "./server.js";
import * as http from 'http';
import { webcrypto } from 'node:crypto';
import mongoose from 'mongoose';
import { mockDatabaseData } from './utils/add_mock_database_data.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

if (!globalThis.crypto) {
    globalThis.crypto = webcrypto as Crypto;
}

const httpServer = http.createServer(app);

mongoose.Promise = global.Promise;

mongoose.set("strictQuery", true)
mongoose.connect(settings.mongodbUri).then(async () => {
    if (settings.eraseDatabaseOnSync){
        await dropDb();
    }
    logger.info("Connected to the MongoDB database.");
    if (settings.seedMockData){
        await initDb();
    }
    launch();
}).catch((err) => {
    // Exit, so Docker or the process manager restarts the app instead of leaving a server
    // running that never listens.
    logger.error(`Cannot connect to the database: ${err?.message ?? err}. Exiting.`);
    process.exit(1);
});

let dropDb = async () => {
    logger.warn("ERASE_DATABASE_ON_SYNC=true: dropping the database");
    await mongoose.connection.dropDatabase();
}

// The test users and demo data (SEED_MOCK_DATA). A failure is logged, but the app still starts.
let initDb = async () => {
    try {
        const { createdUsers, demoData } = await mockDatabaseData();
        logger.info(`Mock data: ${createdUsers} test users created${demoData ? ", with the demo data" : ""}.`);
    } catch (err) {
        logger.error(`Mock data could not be created: ${err?.message ?? err}`);
    }
}

let launch = () => {
    httpServer.listen(port, function () {
        logger.info("Running HTTP server on port " + port);
    });
}

// Graceful shutdown: on `docker stop` (SIGTERM) or Ctrl+C (SIGINT), stop accepting requests,
// let running ones finish, close the database connection, then exit. A running compile
// gets at most SHUTDOWN_TIMEOUT_MS (default 30 s) before the process exits anyway.
let shuttingDown = false;
const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received: shutting down.`);
    const timeoutMs = settings.shutdownTimeoutMs;
    setTimeout(() => {
        logger.warn("Shutdown timed out: exiting.");
        process.exit(1);
    }, timeoutMs).unref();
    httpServer.close(async () => {
        await mongoose.disconnect().catch(() => undefined);
        logger.info("Shutdown complete.");
        process.exit(0);
    });
    httpServer.closeIdleConnections?.();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
