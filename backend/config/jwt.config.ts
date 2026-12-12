import { settings } from "./settings.js"

const jwt_settings = {
    secret: settings.jwtSecret,
    expiresIn: 86400, // 24h
}

export default jwt_settings