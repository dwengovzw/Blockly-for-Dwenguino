import db from "../../shared/constants/db.config.shared.js"
import { settings } from "./settings.js"

// The mock login platform exists only with TEST_LOGINS=true (never in production, see settings.ts).
if (settings.testLogins){
    db.PLATFORMS["test"] = "test"
}


export default db