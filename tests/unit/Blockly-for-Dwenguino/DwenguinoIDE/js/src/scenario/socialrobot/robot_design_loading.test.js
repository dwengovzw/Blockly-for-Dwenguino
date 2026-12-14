/**
 * @jest-environment jsdom
 */

import { beforeAll, describe, expect, jest, test } from "@jest/globals";

let Scenario;
let DwenguinoScenarioUtils;

beforeAll(async () => {
    // What the IDE page gives the scenario's code.
    global.settings = { basepath: "/" };
    global.DwengoUI = { t: (id) => id, showDialog: jest.fn() };
    global.ResizeSensor = class {};
    Scenario = (await import("../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/dwenguino_simulation_scenario_social_robot.js")).default;
    DwenguinoScenarioUtils = (await import("../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/dwenguino_scenario_utils.js")).DwenguinoScenarioUtils;
});

/**
 * The scenario's own design code, with a factory that makes no pictures: it keeps the items it
 * was given, reports each change, and cannot make a part of type "button" (as a part with a bug
 * would).
 */
function scenarioWithFactory() {
    const scenario = Object.create(Scenario.prototype);
    const counts = {};
    const robot = [];
    scenario.unshownItems = [];
    scenario.reportedItems = "";
    scenario.isShowingDesign = false;
    scenario.stateChangedListeners = [];
    scenario._background = 1;
    scenario.backgroundClassName = "background1";
    scenario.scenarioUtils = new DwenguinoScenarioUtils(scenario, null);
    scenario.simulationComponentsMenu = { resetButtons() {}, changeValue() {} };
    scenario.robotComponentsFactory = {
        getRobot: () => robot,
        getNumberOf: (type) => counts[type] || 0,
        // As the real factory: emptying the robot and adding a part are reported as changes.
        removeAllSocialRobotComponents() { robot.length = 0; Object.keys(counts).forEach((type) => delete counts[type]); scenario.fireStateChangedEvent(); },
        addRobotComponentFromXml(item) {
            const type = item.getAttribute("Type");
            counts[type] = (counts[type] || 0) + 1;
            if (type === "button") {
                throw new TypeError("this part cannot be made");
            }
            robot.push({ toXml: () => "<Item Type='" + type + "' Pins='" + item.getAttribute("Pins") + "'></Item>" });
            scenario.fireStateChangedEvent();
        },
        forgetFailedComponent(type, count, robotLength) { robot.length = robotLength; counts[type] = count; },
    };
    return { scenario, robot, counts };
}

const design = (items) => '<xml xmlns="http://www.w3.org/1999/xhtml">' + "<Item Type='background' Class='background2' Id='2'></Item>" + items + "</xml>";
const types = (xml) => Array.from(new DOMParser().parseFromString(xml, "text/xml").firstChild.children).map((item) => item.getAttribute("Type"));

describe("showing a robot design", () => {
    test("a part that cannot be made does not stop the parts after it, and stays in the design", () => {
        const { scenario, robot, counts } = scenarioWithFactory();
        scenario.xmlToRobot(design(
            `<Item Type='servo' Pins='{"digitalPin":"SERVO_3"}'></Item>` +
            `<Item Type='button' Pins='{"digitalPin":"SW_N"}' Classes='sim_canvas button_canvas'></Item>` +
            `<Item Type='led' Pins='{"digitalPin":"LED0"}'></Item>`));

        expect(robot.length).toBe(2);
        expect(counts.button).toBe(0);
        expect(types(scenario.robotToXml()).sort()).toEqual(["background", "button", "led", "servo"]);
        // the part that is not shown is kept as it was
        expect(scenario.robotToXml()).toContain("SW_N");
        expect(scenario.robotToXml()).toContain("button_canvas");
        expect(global.DwengoUI.showDialog).toHaveBeenCalledTimes(1);
    });

    test("a design that was shown in part is the same design when it is shown again", () => {
        const { scenario } = scenarioWithFactory();
        scenario.xmlToRobot(design(`<Item Type='button' Pins='{"digitalPin":"SW_N"}'></Item><Item Type='led' Pins='{"digitalPin":"LED0"}'></Item>`));
        const once = scenario.robotToXml();
        scenario.xmlToRobot(once);
        expect(types(scenario.robotToXml()).sort()).toEqual(types(once).sort());
    });

    test("an item with a value that is not trusted, or of an unknown type, is kept and not shown", () => {
        const { scenario, robot } = scenarioWithFactory();
        scenario.xmlToRobot(design(
            `<Item Type='led' Pins='{"digitalPin":"LED0"}' Classes="x' onpointerover='alert(1)"></Item>` +
            `<Item Type='laser' Pins='{}'></Item>` +
            `<Item Type='led' Pins='{"digitalPin":"LED1"}'></Item>`));

        expect(robot.length).toBe(1);
        const saved = scenario.robotToXml();
        expect(types(saved).sort()).toEqual(["background", "laser", "led", "led"]);
        // what is kept is still XML that can be read, with the value as a value
        const kept = Array.from(new DOMParser().parseFromString(saved, "text/xml").firstChild.children)
            .find((item) => (item.getAttribute("Classes") || "").includes("onpointerover"));
        expect(kept.getAttribute("Classes")).toBe("x' onpointerover='alert(1)");
    });

    test("text that is no design changes nothing", () => {
        const { scenario, robot } = scenarioWithFactory();
        scenario.xmlToRobot(design(`<Item Type='led' Pins='{"digitalPin":"LED0"}'></Item>`));
        expect(() => scenario.xmlToRobot("this is not a design")).toThrow();
        expect(robot.length).toBe(1);
    });

    test("a design that is shown completely has nothing kept aside", () => {
        const { scenario } = scenarioWithFactory();
        scenario.xmlToRobot(design(`<Item Type='button' Pins='{}'></Item>`));
        expect(scenario.unshownItems.length).toBe(1);
        scenario.xmlToRobot(design(`<Item Type='led' Pins='{"digitalPin":"LED0"}'></Item>`));
        expect(scenario.unshownItems.length).toBe(0);
    });

    test("a listener hears of a design when it is complete, and its answer doubles no part", () => {
        const { scenario, robot } = scenarioWithFactory();
        const project = design(`<Item Type='servo' Pins='{"digitalPin":"SERVO_3"}'></Item><Item Type='led' Pins='{"digitalPin":"LED0"}'></Item>`);
        let heardWhileShowing = 0;
        let answered = false;
        // As the IDE: the first change of a scenario that was just opened is answered with the project's design.
        scenario.stateChangedListeners.push(() => {
            heardWhileShowing += scenario.isShowingDesign ? 1 : 0;
            if (!answered) {
                answered = true;
                scenario.xmlToRobot(project);
            }
        });

        scenario.xmlToRobot(design(`<Item Type='led' Pins='{"digitalPin":"LED3"}'></Item><Item Type='sonar' Pins='{}'></Item>`));

        expect(heardWhileShowing).toBe(0);
        expect(robot.length).toBe(2);
        expect(types(scenario.robotToXml()).sort()).toEqual(["background", "led", "servo"]);
    });

    test("the user is told once about the same parts, also when the kept design is shown again", () => {
        const { scenario } = scenarioWithFactory();
        global.DwengoUI.showDialog.mockClear();
        scenario.xmlToRobot(design(`<Item Type='button' Pins='{"digitalPin":"SW_N"}' Classes='sim_canvas button_canvas'></Item>`));
        scenario.xmlToRobot(scenario.robotToXml());
        scenario.xmlToRobot(scenario.robotToXml());
        expect(global.DwengoUI.showDialog).toHaveBeenCalledTimes(1);
    });
});
