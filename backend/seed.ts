// `npm run seed`: puts the test users and demo data (utils/add_mock_database_data.ts) in the
// database of MONGODB_URI, then exits. Safe to run again. Refused with NODE_ENV=production.
// Needs the test platform, so TEST_LOGINS must be on (the default in development).

import mongoose from "mongoose";
import { settings } from "./config/settings.js";
import { mockDatabaseData } from "./utils/add_mock_database_data.js";
import { logger } from "./utils/logger.js";

if (settings.nodeEnv === "production") {
    logger.error("npm run seed is refused with NODE_ENV=production.");
    process.exit(1);
}
if (!settings.testLogins) {
    logger.error("The test users can only log in with TEST_LOGINS=true: set it, or NODE_ENV=development.");
    process.exit(1);
}

try {
    await mongoose.connect(settings.mongodbUri);
    const { createdUsers, demoData } = await mockDatabaseData();
    logger.info(`${createdUsers} test users created${demoData ? ", with the demo data" : ""}.`);
    await mongoose.disconnect();
} catch (err) {
    logger.error(`Seeding failed: ${err?.message ?? err}`);
    process.exit(1);
}
