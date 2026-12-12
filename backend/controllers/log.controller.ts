import type { Request, Response } from 'express';
import Logitem from '../models/logitem.model.js';
import { randomUUID } from "crypto";
import type { Body } from '../validation/validate.js';
import type { eventBody } from '../validation/schemas.js';

/** A new id for the IDE to group the events of one session. */
let newSessionId = function(req: Request, res: Response) {
    res.status(200).send(randomUUID());
};

/**
 * Stores one event from the IDE (checked by eventBody). The events are anonymous: this route does
 * not read the session (REFACTORING_PLAN.md A10.8 leaves that to the research team).
 */
let event = async function(req: Request, res: Response) {
    const { timestamp, sessionId, activityId, eventName, data }: Body<typeof eventBody> = req.body;
    await new Logitem({ sessionId, activityId, timestamp, eventName, data }).save();
    res.sendStatus(200);
};

export { event, newSessionId };
