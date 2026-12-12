/** The login platforms; the backend adds "test" when test logins are on. Keys and values are the same. */
const PLATFORMS: { github: string, leerId: string, beACM: string, [platform: string]: string } = {
    "github": "github",
    "leerId": "leerId",
    "beACM": "beACM",
}

export const ROLES = {
    user: "user",
    student: "student", 
    teacher: "teacher", 
    admin: "admin",
};


const db = {
    PLATFORMS: PLATFORMS,
    ROLES: ROLES,
}

export default db