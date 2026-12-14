/**
 * The pins a new part of the robot gets. Two names can be one pin of the board (SERVO_3 and
 * SW_W are both D19 on the Dwenguino), so the choice is made on the pins of the selected board
 * (shared/types/board_pins.ts): a part gets the first pins of its list that no other part of the
 * robot uses.
 */

/**
 * @param {Array<Object>} parts - the parts of the robot
 * @param {(pin: string | number) => string | undefined} slotOf - the pin of the board that a pin name stands for
 * @returns {Set<string>} the board pins the parts use
 */
export function usedSlots(parts, slotOf) {
    const used = new Set();
    for (const part of parts) {
        let pins = [];
        if (typeof part.getPins === "function") {
            pins = Object.values(part.getPins() || {});
        } else {
            // the LED matrix keeps its three pins by name
            pins = ["getDataPin", "getCsPin", "getClkPin"]
                .filter((getter) => typeof part[getter] === "function")
                .map((getter) => part[getter]());
        }
        for (const pin of pins) {
            const slot = slotOf(pin);
            if (slot !== undefined) {
                used.add(slot);
            }
        }
    }
    return used;
}

/**
 * @param {string[]} names - the pins the part has, such as ["triggerPin", "echoPin"]
 * @param {Array<Array<string | number>>} preferred - sets of pins in order of preference, one pin per name
 * @param {Array<string | number>} possible - every pin the part can be connected to
 * @param {Set<string>} used - the board pins that are taken
 * @param {(pin: string | number) => string | undefined} slotOf
 * @returns {Object} a pin for every name. When the board has no free pins left: the first
 *   preferred set, which then shares pins with another part.
 */
export function chooseFreePins(names, preferred, possible, used, slotOf) {
    const toPins = (set) => Object.fromEntries(names.map((name, index) => [name, set[index]]));
    const isFree = (set) => {
        const slots = set.map(slotOf);
        return slots.every((slot) => slot !== undefined && !used.has(slot)) && new Set(slots).size === slots.length;
    };

    const free = preferred.find((set) => set.length === names.length && isFree(set));
    if (free) {
        return toPins(free);
    }

    // No preferred set is free: the first free pins of the possible ones, a different one per name.
    const taken = new Set(used);
    const set = [];
    for (const pin of possible) {
        const slot = slotOf(pin);
        if (slot !== undefined && !taken.has(slot)) {
            taken.add(slot);
            set.push(pin);
            if (set.length === names.length) {
                return toPins(set);
            }
        }
    }
    return toPins(preferred[0]);
}
