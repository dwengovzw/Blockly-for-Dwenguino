// What the middleware adds to an Express request (middleware/authJwt.ts).

import type { Types } from "mongoose";
import type { IUserDoc } from "../models/user.model.js";

declare global {
    namespace Express {
        interface Request {
            /** The logged-in user, set by requireUser. */
            user?: IUserDoc & { _id: Types.ObjectId };
            /** From the login token: the user's id at the login platform, and the platform. */
            userId?: string;
            platform?: string;
        }
    }
}

export {};
