import express from 'express';
import { newSessionId, event } from '../controllers/log.controller.js';
import { loggingRateLimit } from '../middleware/rate_limits.js';

let loggingRouter = express.Router();

loggingRouter.use(loggingRateLimit);


loggingRouter.route('/newSessionId')
.get(newSessionId);

loggingRouter.route('/event')
.post(event);

export { loggingRouter } 