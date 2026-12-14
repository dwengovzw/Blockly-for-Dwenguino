/**
 * A robot design is not trusted. It comes from a file, from the browser's storage, from the
 * server or from a project of someone else, and the parts of the robot put its values into the
 * page. An item of a design is only shown when every value in it is of a harmless form; an item
 * that is not, is kept in the design as it is and never shown (see xmlToRobot).
 */

/** Text without any character that means something in HTML or in an attribute. */
const SAFE_TEXT = /^[\w #.,:()\[\]%\/+-]{0,2000}$/;
/** A pin: a number or a name such as A0, SW_N or SONAR_1_TRIG. */
const PIN = /^[A-Za-z0-9_]{1,20}$/;
const ATTRIBUTE_NAME = /^[A-Za-z]{1,20}$/;
const MAX_PINS = 8;

/**
 * @param {string} text - the Pins attribute: JSON such as {"digitalPin":"SW_N"}
 * @returns {boolean} true when it is a small list of named pins and nothing else
 */
export function isSafePins(text) {
    let pins;
    try {
        pins = JSON.parse(text);
    } catch (e) {
        return false;
    }
    if (pins === null || typeof pins !== "object" || Array.isArray(pins)) {
        return false;
    }
    const names = Object.keys(pins);
    if (names.length > MAX_PINS) {
        return false;
    }
    return names.every((name) => {
        const pin = pins[name];
        const isPin = (typeof pin === "number" && Number.isFinite(pin)) || (typeof pin === "string" && PIN.test(pin));
        return ATTRIBUTE_NAME.test(name) && isPin;
    });
}

/**
 * @param {Element} item - one <Item> of a robot design
 * @returns {boolean} true when the item can be shown
 */
export function isSafeItem(item) {
    if (item.children.length > 0) {
        return false;
    }
    return Array.from(item.attributes).every(({ name, value }) => {
        if (name === "xmlns") {
            return true;
        }
        if (!ATTRIBUTE_NAME.test(name)) {
            return false;
        }
        if (name === "Pins") {
            return isSafePins(value);
        }
        if (/pin$/i.test(name)) {
            return PIN.test(value);
        }
        return SAFE_TEXT.test(value);
    });
}
