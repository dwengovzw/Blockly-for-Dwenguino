// Imported first by index.ts: stops the app before anything else starts when a setting is
// missing or wrong (see settings.ts). ES modules run in import order, so server.ts never runs
// with half its settings.
import { settings, describeSettings } from "./settings.js";
import { logger } from "../utils/logger.js";

settings.warnings.forEach((warning) => logger.warn(warning));
if (settings.problems.length > 0) {
    settings.problems.forEach((problem) => logger.error(problem));
    logger.error("The settings are not valid (see backend/.env.example). Exiting.");
    process.exit(1);
}
logger.info(describeSettings(settings));
