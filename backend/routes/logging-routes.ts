import express from 'express';
import { newSessionId, event } from '../controllers/log.controller.js';
import { loggingRateLimit } from '../middleware/rate_limits.js';
import { asyncHandler } from '../middleware/errors.js';
import { validateBody } from "../validation/validate.js"
import { eventBody } from "../validation/schemas.js"

let loggingRouter = express.Router();

loggingRouter.use(loggingRateLimit);

loggingRouter.get('/newSessionId', newSessionId);
loggingRouter.post('/event', validateBody(eventBody), asyncHandler(event));

export { loggingRouter }
