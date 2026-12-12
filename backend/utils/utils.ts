import { randomInt } from "crypto"

// A code a teacher gives to students to join a class group. Without 0 and O, which look alike.
const SHARING_CODE_CHARACTERS = 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789';

let makeSharingCode = (length = 8) => {
    let result = '';
    for (let i = 0; i < length; i++) {
        result += SHARING_CODE_CHARACTERS.charAt(randomInt(SHARING_CODE_CHARACTERS.length));
    }
    return result;
}

export { makeSharingCode }
