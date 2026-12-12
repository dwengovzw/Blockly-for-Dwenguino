import type { Request, Response } from 'express';
import Logitem from '../models/logitem.model.js';
import { v4 } from 'uuid';
import Validator from '../utils/validator.js';

/** A new id for the IDE to group the events of one session. */
let newSessionId = function(req: Request, res: Response) {
    res.status(200).send(v4());
};

/** Stores one event from the IDE. */
let event = async function(req: Request, res: Response) {
    const { timestamp, sessionId, activityId, eventName, data } = req.body ?? {};

    const errors = Validator.validateLoggingFields(timestamp, eventName);
    if (errors.length > 0) {
        return res.status(400).json({ message: "Invalid event", errors });
    }
    const logitem = new Logitem({ sessionId, activityId, timestamp, eventName, data });
    if (req.user){
        logitem.userId = req.user._id;
    }
    await logitem.save();
    res.sendStatus(200);
};

export { event, newSessionId };
