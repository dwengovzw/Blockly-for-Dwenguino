/**
 * Sine and cosine that give the same digits in every browser. `Math.sin` may differ in its last
 * digit between engines, and a run of the physics has to give the same numbers everywhere
 * (REFACTORING_PLAN.md A17). Only +, -, * and / are used, which are exact by the standard.
 */

const PI = 3.141592653589793;
const HALF_PI = PI / 2;
const TWO_PI = 2 * PI;

/** The sine of an angle between -pi/2 and pi/2, by its series. */
function sinSmall(x: number): number {
    const x2 = x * x;
    let term = x;
    let sum = x;
    for (let n = 1; n <= 10; n++) {
        term *= -x2 / (2 * n * (2 * n + 1));
        sum += term;
    }
    return sum;
}

export function detSin(angle: number): number {
    let x = angle - TWO_PI * Math.floor((angle + PI) / TWO_PI); // now between -pi and pi
    if (x > HALF_PI) {
        x = PI - x;
    } else if (x < -HALF_PI) {
        x = -PI - x;
    }
    return sinSmall(x);
}

export function detCos(angle: number): number {
    return detSin(angle + HALF_PI);
}

export const DET_PI = PI;
