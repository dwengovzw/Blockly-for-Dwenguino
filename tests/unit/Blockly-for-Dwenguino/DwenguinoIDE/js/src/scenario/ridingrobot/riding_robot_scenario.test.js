/**
 * @jest-environment jsdom
 */
// The riding robot's picture (A12.6): it shows the world of robot_world.ts in shares of its
// field, so that the picture and the path are the same at every size of the simulator.
import { beforeEach, describe, expect, test } from "@jest/globals";
import { moving, wall } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/ridingrobot/manifest.ts";
import { FIELD, ROBOT, START } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/ridingrobot/robot_world.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

async function make(manifest) {
    const module = (await manifest.load()).default;
    return module.create(null, manifest.name);
}

const robot = () => document.getElementById("sim_animation");

/** Lets the scenario run for this long, in steps of 16 ms as the simulator gives them. */
function run(scenario, board, ms) {
    for (let t = 0; t < ms; t += 16) {
        scenario.update(16, board);
    }
}

beforeEach(() => {
    globalThis.DwengoUI = { t: (id) => id };
    globalThis.settings = { basepath: "/" };
    document.body.innerHTML = '<div id="panes"><p>what another scenario left</p></div>';
});

describe("the riding robot", () => {
    test("shows the field above and the board under it, and nothing of the scenario before", async () => {
        const scenario = await make(moving);
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(document.querySelector("#panes p")).toBeNull();
        expect(document.querySelector("#sim_field_pane #sim_robot_field #sim_animation")).not.toBeNull();
        expect(document.querySelector("#sim_field_pane + #sim_board_pane #sim_board")).not.toBeNull();
        expect(document.getElementById("sim_robot_field").className).not.toContain("sim_robot_walls");
    });

    test("stands at its start, drawn in shares of the field and never in pixels", async () => {
        const scenario = await make(moving);
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(robot().style.left).toBe(`${START.x / FIELD.width * 100}%`);
        expect(robot().style.top).toBe(`${START.y / FIELD.height * 100}%`);
        expect(robot().style.width).toBe(`${ROBOT.length / FIELD.width * 100}%`);
        expect(robot().style.height).toBe(`${ROBOT.width / FIELD.height * 100}%`);
        expect(robot().getAttribute("style")).not.toMatch(/\dpx/);
        expect(scenario.getPose()).toEqual(START);
    });

    test("drives by the time that passed: a second at full speed is 50 cm, a third of the field", async () => {
        const scenario = await make(moving);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setMotorSpeed(1, 255);
        board.setMotorSpeed(2, 255);
        run(scenario, board, 1000); // 63 steps of 16 ms: 1008 ms
        expect(scenario.getPose().x).toBeCloseTo(START.x + 50.4, 6);
        expect(parseFloat(robot().style.left)).toBeCloseTo((START.x + 50.4) / FIELD.width * 100, 2);
        expect(robot().dataset.x).toBe("80.40");
        expect(robot().dataset.heading).toBe("0.00");
    });

    test("turns its picture with its heading", async () => {
        const scenario = await make(moving);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setMotorSpeed(1, -255);
        board.setMotorSpeed(2, 255);
        run(scenario, board, 160);
        const heading = scenario.getPose().heading;
        expect(heading).toBeGreaterThan(55);
        expect(heading).toBeLessThan(65);
        expect(robot().style.transform).toBe(`translate(-50%, -50%) rotate(${Math.round(heading * 100) / 100}deg)`);
    });

    test("Stop puts it back at its start", async () => {
        const scenario = await make(moving);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setMotorSpeed(1, 100);
        board.setMotorSpeed(2, 200);
        run(scenario, board, 500);
        expect(scenario.getPose()).not.toEqual(START);
        scenario.reset(board);
        expect(scenario.getPose()).toEqual(START);
        expect(robot().dataset.x).toBe(START.x.toFixed(2));
    });

    test("in the open field it comes back in on the other side, and the board keeps its own sonar", async () => {
        const scenario = await make(moving);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setMotorSpeed(1, 255);
        board.setMotorSpeed(2, 255);
        run(scenario, board, 4000); // 250 steps: 200 cm further on a field of 150
        expect(scenario.getPose().x).toBeCloseTo(START.x + 200 - FIELD.width, 6);
        expect(document.getElementById("sim_sonar")).not.toBeNull(); // the slider of the board's picture
    });

    test("leaving it takes its panes away", async () => {
        const scenario = await make(moving);
        scenario.init(new BoardState("dwenguino"), "panes");
        scenario.destroy();
        expect(document.getElementById("panes").children).toHaveLength(0);
        scenario.init(new BoardState("dwenguino"), "panes"); // and it can be shown again
        expect(robot()).not.toBeNull();
    });
});

describe("the riding robot between walls", () => {
    test("has walls, and its sonar reads the distance to the wall from the start on", async () => {
        const scenario = await make(wall);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        expect(document.getElementById("sim_robot_field").className).toContain("sim_robot_walls");
        expect(board.getScenarioSonarDistance()).toBeCloseTo(FIELD.width - START.x - ROBOT.length / 2, 6);
    });

    test("stops at the wall, where the sonar reads 0; after Stop it reads the start again", async () => {
        const scenario = await make(wall);
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setMotorSpeed(1, 255);
        board.setMotorSpeed(2, 255);
        run(scenario, board, 1000);
        expect(board.getScenarioSonarDistance()).toBeCloseTo(112.5 - 50.4, 6);
        run(scenario, board, 5000);
        expect(scenario.getPose().x).toBeCloseTo(FIELD.width - ROBOT.length / 2, 6);
        expect(board.getScenarioSonarDistance()).toBeCloseTo(0, 6);
        scenario.reset(board);
        expect(board.getScenarioSonarDistance()).toBeCloseTo(112.5, 6);
    });
});
