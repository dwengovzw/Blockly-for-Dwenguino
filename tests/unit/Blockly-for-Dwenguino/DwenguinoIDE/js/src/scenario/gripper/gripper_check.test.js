/**
 * @jest-environment jsdom
 */
// The gripper's task as an automatic check of a project (A17.8): the program runs with the
// project's gripper on the object the check names, and the check presses the button itself.
import { describe, expect, test } from "@jest/globals";
import { runGripperChecks, runTask } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_check.ts";
import { runChecks } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/checks/check_run.ts";
import { OBJECT_NAMES } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/objects.ts";
import { taskFrom } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/task_settings.ts";
import { GRIPPER_OBJECTS, validChecks } from "../../../../../../../../shared/types/project_checks.ts";

const S = "DwenguinoSimulation";
const both = (angle) => `${S}.servoWithPin(SERVO_1, ${angle}); ${S}.servoWithPin(SERVO_2, ${angle});`;
const waitButton = `while (!(${S}.digitalRead(D4) == 0)) {}`;
/** The example program for the button (examples.ts), closing to this angle. */
const withButton = (angle) => `while (true) { ${waitButton} ${both(angle)} ${S}.sleep(1000); ${waitButton} ${both(0)} ${S}.sleep(1000); }`;
/** The example program for the arm's commands over Bluetooth. */
const withBluetooth = `while (true) { if (${S}.gripperCloseAsked()) { ${both(180)} } else { ${both(0)} } ${S}.sleep(20); }`;
const check = (object, extra = {}) => ({ id: object, kind: "gripper", object, ...extra });
const one = (code, item, settings = {}, board = "halberd") => runGripperChecks([item], code, board, settings)[0];

describe("a gripper check as a project keeps it", () => {
    test("names one of the task's objects", () => {
        expect([...GRIPPER_OBJECTS]).toEqual(OBJECT_NAMES);
        expect(validChecks({ items: [check("strawberry", { whole: true })] }).items[0]).toEqual({ id: "strawberry", kind: "gripper", object: "strawberry", whole: true });
        expect(validChecks({ items: [check("cube", { whole: false })] }).items[0]).toEqual({ id: "cube", kind: "gripper", object: "cube" });
        expect(validChecks({ items: [check("anvil")] })).toBeNull();
        expect(validChecks({ items: [{ id: "a", kind: "gripper" }] })).toBeNull();
        expect(validChecks({ items: [check("cube", { whole: "yes" })] })).toBeNull();
        // no button of the board is held during the gripper's task
        expect(validChecks({ items: [check("cube", { button: "N" })] })).toBeNull();
    });
});

describe("the run of a gripper check", () => {
    test("holds for the example program with the button: the check presses it", () => {
        expect(one(withButton(180), check("cube"))).toEqual({ id: "cube", passed: true, seen: null });
    });

    test("holds for the example program with the arm's commands", () => {
        expect(one(withBluetooth, check("cube"), { signal: "bluetooth" }).passed).toBe(true);
    });

    test("tells a program that does not close, one that ends at once and one written for the other signal", () => {
        const missed = { kind: "gripper", outcome: "missed" };
        expect(one(`while (true) { ${S}.sleep(100); }`, check("cube")).seen).toEqual(missed);
        expect(one("", check("cube")).seen).toEqual(missed);
        expect(one(withBluetooth, check("cube")).seen).toEqual(missed);
    });

    test("uses the object of the check with the gripper and the numbers of the project", () => {
        // The project is at the cube; the check asks for the sponge.
        expect(one(withButton(180), check("sponge", { whole: true }), { object: "cube" }).passed).toBe(true);
        // An offset next to the object: the gripper closes on nothing.
        expect(one(withButton(180), check("cube"), { offsetX: 40 }).seen).toMatchObject({ kind: "gripper" });
        expect(taskFrom({ offsetX: 40, fingers: 3 })).toMatchObject({ chosen: { offsetX: 40, offsetY: 0 }, config: { fingers: 3 }, object: "cube", signal: "button" });
    });

    test("with 'whole', a strawberry that is squeezed too hard does not count", () => {
        const hard = runGripperChecks([check("strawberry"), { ...check("strawberry", { whole: true }), id: "w" }], withButton(180), "halberd", {});
        expect(hard[1].passed).toBe(false);
        expect(hard[1].seen.kind).toBe("gripper");
        expect(["dented", "broken"]).toContain(hard[1].seen.damage);
        expect(hard[1].seen.millimetres).toBeGreaterThan(0);
        // closed just far enough, it is placed whole (A17.6: 88 degrees)
        expect(one(withButton(88), check("strawberry", { whole: true }))).toEqual({ id: "strawberry", passed: true, seen: null });
    });

    test("tells an error of the program, and does not run a project of code", () => {
        expect(one("nothing.here();", check("cube")).seen.kind).toBe("error");
        expect(one(null, check("cube")).seen).toEqual({ kind: "code" });
    });

    test("is the same twice", () => {
        const run = () => runTask(withButton(100), "halberd", {}, "cup").result;
        expect(run()).toEqual(run());
    });
});

describe("gripper checks among the other checks", () => {
    test("are run by what the caller gives, in the order of the list", () => {
        const checks = [check("cube"), { id: "s", kind: "sound" }];
        const results = runChecks(checks, {
            code: withButton(180), board: "dwenguino", blocks: [], parts: [],
            gripper: (items, code, board) => runGripperChecks(items, code, board, {}),
        });
        expect(results.map((result) => result.id)).toEqual(["cube", "s"]);
        expect(results[0].passed).toBe(true);
        // The other check looks at the board in a run of its own.
        expect(results[1]).toEqual({ id: "s", passed: false, seen: { kind: "silent" } });
    });

    test("do not hold when nothing can run them", () => {
        expect(runChecks([check("cube")], { code: "", board: "dwenguino", blocks: [], parts: [] })).toEqual([{ id: "cube", passed: false, seen: { kind: "gripper", outcome: "unfinished" } }]);
    });
});
