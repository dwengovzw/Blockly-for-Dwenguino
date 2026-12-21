// Browser smoke test (REFACTORING_PLAN.md, A4.3): what a pupil does in the first minute.
// Open the IDE, drag a block from the toolbox into the program, run it in the simulator and
// compile it, all through the page as a user would.
//
// Run: npm run test-smoke
// - Without SMOKE_URL it starts the built server (npm run build-dev first) on an in-memory
//   MongoDB. Compiling then needs make and avr-gcc on this machine.
// - With SMOKE_URL=http://host:port it tests a server that is already running, for example
//   the Docker image in CI.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";
import { MongoMemoryServer } from "mongodb-memory-server";
import { makeFakeBoard } from "../fixtures/micropython/fake_board.js";
import { installFakeSerial } from "../fixtures/micropython/fake_serial.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = 12097;
const BASE = process.env.SMOKE_URL ? process.env.SMOKE_URL.replace(/\/$/, "") : `http://localhost:${PORT}`;

let mongo, server, serverLog = "", browser, page, downloads;
const problems = [];
const ideScripts = []; // scripts the page loaded from DwenguinoIDE/js/dist/ (not Blockly's dist/blockly/)

// The simulator's controls bar is <dwengo-sim-controls id="db_simulator_controls"> (A12.5): its
// buttons and the scenario picker are in shadow roots, which ">>>" looks into.
const BAR = "#db_simulator_controls";
const runState = () => page.$eval(BAR, (bar) => bar.runState);
/** The id of the element that has the keyboard focus, also inside a shadow root. */
const focused = () => page.evaluate(() => {
    let element = document.activeElement;
    while (element && element.shadowRoot && element.shadowRoot.activeElement) element = element.shadowRoot.activeElement;
    return element ? element.id : "";
});
async function chooseScenario(name) {
    await page.click(`${BAR} >>> #sim_scenario_button`);
    await page.click(`${BAR} >>> #sim_scenario_${name}`);
}
/** The accessibility rules (axe-core) that the simulator pane breaks, each with the elements. */
async function simulatorViolations() {
    if (!(await page.evaluate(() => typeof window.axe !== "undefined"))) {
        await page.evaluate(readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"));
    }
    return page.evaluate(async () => {
        // preload: false: the rules here need no style sheet of another site.
        const result = await window.axe.run(document.getElementById("db_infopane"), { resultTypes: ["violations"], preload: false });
        return result.violations.map((rule) => `${rule.id}: ${rule.nodes.map((node) => node.target.flat().join(" >>> ")).join(", ")}`);
    });
}

function hasAvrToolchain() {
    try {
        execSync("command -v make && command -v avr-gcc", { stdio: "ignore" });
        return true;
    } catch {
        return false;
    }
}

async function startServer() {
    mongo = await MongoMemoryServer.create();
    server = spawn("node", ["backend/dist/backend/index.js"], {
        cwd: ROOT,
        env: {
            PATH: process.env.PATH, HOME: process.env.HOME,
            NODE_ENV: "production", PORT: String(PORT), SERVER_URL: BASE, CORS_ORIGIN: BASE,
            MONGODB_URI: mongo.getUri("smoke"), JWT_SECRET: "smoke-jwt", COOKIE_SECRET: "smoke-cookie",
            COOKIE_NAME: "smoke", COOKIE_SECURE: "false", LOG_LEVEL: "warn", TRUST_PROXY_HOPS: "0",
        },
        stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (d) => (serverLog += d));
    server.stderr.on("data", (d) => (serverLog += d));
}

async function waitHealthy() {
    for (let i = 0; i < 120; i++) {
        try {
            if ((await fetch(BASE + "/healthz")).ok) return;
        } catch { /* not up yet */ }
        await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`${BASE}/healthz did not answer.\n${serverLog}`);
}

before(async () => {
    if (!process.env.SMOKE_URL) await startServer();
    await waitHealthy();
    browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--lang=en-US"] });
    page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    // The compiled program is offered as a download: keep it out of the working folder.
    downloads = mkdtempSync(path.join(tmpdir(), "smoke-downloads-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });

    const sameOrigin = (url) => url.startsWith(BASE);
    page.on("pageerror", (e) => problems.push("page error: " + e.message.split("\n")[0]));
    page.on("requestfailed", (r) => { if (sameOrigin(r.url())) problems.push("request failed: " + r.url()); });
    // /user/info answers 401 to a visitor who is not logged in; that is how the page finds out.
    const expected = (r) => r.status() === 401 && new URL(r.url()).pathname.endsWith("/user/info");
    page.on("response", (r) => { if (sameOrigin(r.url()) && r.status() >= 400 && !expected(r)) problems.push(`${r.status()}: ${r.url()}`); });
    page.on("request", (r) => { const m = r.url().match(/\/DwenguinoIDE\/js\/dist\/([^/]+\.js)$/); if (m) ideScripts.push(m[1]); });
});

after(async () => {
    await browser?.close();
    server?.kill("SIGTERM");
    await mongo?.stop();
    if (downloads) rmSync(downloads, { recursive: true, force: true });
});

test("the IDE opens with an empty program and no errors", async () => {
    await page.goto(BASE + "/", { waitUntil: "networkidle0", timeout: 60000 });
    const blocks = await page.evaluate(() => Blockly.getMainWorkspace().getAllBlocks().map((b) => b.type));
    assert.deepEqual(blocks, ["setup_loop_structure"]);
    assert.deepEqual(problems, []);
});

test("a block dragged from the toolbox snaps into the loop", async () => {
    // "Dwenguino" is the category's name in every language.
    const category = await page.waitForSelector("xpath/.//*[contains(@class,'blocklyToolboxCategoryLabel')][text()='Dwenguino']");
    await category.click();
    await page.waitForFunction(() => Blockly.getMainWorkspace().getFlyout().isVisible());

    // Scroll the flyout with the mouse wheel until the LED block is in view.
    const ledBox = () => page.evaluate(() => {
        const flyout = Blockly.getMainWorkspace().getFlyout();
        const led = flyout.getWorkspace().getTopBlocks(true).find((b) => b.type === "dwenguino_set_led");
        const box = led.getSvgRoot().getBoundingClientRect();
        const flyoutBox = flyout.getWorkspace().getParentSvg().getBoundingClientRect();
        return { top: box.top, left: box.left, bottom: box.bottom, flyoutTop: flyoutBox.top, flyoutBottom: flyoutBox.bottom, flyoutX: flyoutBox.left + 20 };
    });
    let box = await ledBox();
    for (let i = 0; i < 40 && (box.bottom > box.flyoutBottom - 20 || box.top < box.flyoutTop); i++) {
        await page.mouse.move(box.flyoutX, (box.flyoutTop + box.flyoutBottom) / 2);
        await page.mouse.wheel({ deltaY: box.top < box.flyoutTop ? -200 : 200 });
        await new Promise((r) => setTimeout(r, 50));
        box = await ledBox();
    }
    assert.ok(box.bottom <= box.flyoutBottom && box.top >= box.flyoutTop, "the LED block is not visible in the toolbox");

    // Where the block has to go: the loop's statement input, in page pixels.
    const from = { x: box.left, y: box.top };
    const to = await page.evaluate(() => {
        const ws = Blockly.getMainWorkspace();
        const loop = ws.getTopBlocks(false).find((b) => b.type === "setup_loop_structure");
        const loopBox = loop.getSvgRoot().getBoundingClientRect();
        const loopXY = loop.getRelativeToSurfaceXY();
        const target = loop.getInput("LOOP").connection;
        return {
            x: loopBox.left + (target.x - loopXY.x) * ws.scale,
            y: loopBox.top + (target.y - loopXY.y) * ws.scale,
        };
    });
    const grab = { x: 12, y: 8 }; // a point on the block's label, away from its inputs
    await page.mouse.move(from.x + grab.x, from.y + grab.y);
    await page.mouse.down();
    // First sideways, towards the workspace: a drag that starts upwards scrolls the flyout.
    const start = { x: from.x + 60, y: from.y };
    await page.mouse.move(start.x + grab.x, start.y + grab.y, { steps: 5 });
    await page.mouse.move(to.x + grab.x, to.y + grab.y, { steps: 15 });
    await page.mouse.up();

    const program = await page.evaluate(() => {
        const loop = Blockly.getMainWorkspace().getTopBlocks(false).find((b) => b.type === "setup_loop_structure");
        const inLoop = loop.getInputTargetBlock("LOOP");
        return { inLoop: inLoop && inLoop.type, code: Blockly.Arduino.workspaceToCode(Blockly.getMainWorkspace()) };
    });
    assert.equal(program.inLoop, "dwenguino_set_led");
    assert.match(program.code, /digitalWrite\(LED13, HIGH\)/);
});

test("the simulator runs the program and turns LED 13 on", async () => {
    // The simulator is open when the IDE starts, with the board alone and the code of no scenario (A12.4).
    await page.waitForSelector("#sim_board_pane.sim_board_only #sim_light_13.sim_light_off", { visible: true });
    assert.deepEqual(ideScripts.filter((name) => name.startsWith("scenario-")), []);
    // The bar shows what can be done: Start and Step now, Stop and Pause during the run (A12.5).
    const buttons = () => page.$eval(BAR, (bar) => [...bar.shadowRoot.querySelectorAll(".set:not(.sizer) button")].map((button) => button.id));
    assert.deepEqual(await buttons(), ["sim_start", "sim_step"]);
    await page.click(`${BAR} >>> #sim_start`);
    await page.waitForSelector("#sim_light_13.sim_light_on", { timeout: 10000 });
    assert.equal(await runState(), "running");
    assert.deepEqual(await buttons(), ["sim_stop", "sim_pause"]);
    await page.click(`${BAR} >>> #sim_stop`);
    await page.waitForSelector("#sim_light_13.sim_light_off");
    assert.equal(await runState(), "stopped");
    assert.deepEqual(problems, []);
});

test("a program is started and stepped, and a board button pressed, by keyboard alone (A12.5)", async () => {
    // From the top of the page the Tab key reaches the bar.
    await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute("tabindex"); });
    for (let presses = 0; presses < 100 && (await focused()) !== "sim_start"; presses++) await page.keyboard.press("Tab");
    assert.equal(await focused(), "sim_start", "Tab does not reach the Start button");
    // Step: the run is paused at its first block, and the focus stays on Step for the next one.
    await page.keyboard.press("Tab");
    assert.equal(await focused(), "sim_step");
    await page.keyboard.press("Enter");
    await page.waitForFunction((bar) => document.querySelector(bar).runState === "paused", {}, BAR);
    assert.equal(await focused(), "sim_step");
    // Start: the run goes on, and the focus moves to Pause (not to Stop, where Start was).
    await page.keyboard.down("Shift");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Shift");
    assert.equal(await focused(), "sim_start");
    await page.keyboard.press("Enter");
    await page.waitForFunction((bar) => document.querySelector(bar).runState === "running", {}, BAR);
    assert.equal(await focused(), "sim_pause");
    await page.waitForSelector("#sim_light_13.sim_light_on", { timeout: 10000 });
    // On to the board: the north button is held down for as long as Space is.
    for (let presses = 0; presses < 10 && (await focused()) !== "sim_button_N"; presses++) await page.keyboard.press("Tab");
    assert.equal(await focused(), "sim_button_N", "Tab does not go from the bar to the board's buttons");
    const pressed = () => page.$eval("#sim_button_N", (button) => button.getAttribute("aria-pressed"));
    await page.keyboard.down("Space");
    assert.equal(await pressed(), "true");
    await page.keyboard.up("Space");
    assert.equal(await pressed(), "false");
    assert.deepEqual(await simulatorViolations(), [], "the accessibility scan of the running simulator finds faults");
    await page.click(`${BAR} >>> #sim_stop`);
    assert.deepEqual(problems, []);
});

test("an accessibility scan of the simulator pane is clean, also with the list of scenarios open (A12.5)", async () => {
    assert.deepEqual(await simulatorViolations(), []);
    await page.click(`${BAR} >>> #sim_scenario_button`);
    const names = await page.$eval(BAR, (bar) => [...bar.shadowRoot.querySelector("dwengo-scenario-picker").shadowRoot.querySelectorAll("[role=menuitemradio] .label")].map((label) => label.textContent.trim()));
    assert.equal(names.length, 7); // the hidden scenarios (conveyor, plotter) are not in the list
    assert.ok(names.every((name) => name.length > 3), "a scenario in the list has no name");
    assert.deepEqual(await simulatorViolations(), []);
    await page.keyboard.press("Escape");
    assert.equal(await focused(), "sim_scenario_button");
    assert.deepEqual(problems, []);
});

test("the run button compiles the program", { skip: !process.env.SMOKE_URL && !hasAvrToolchain() && "make or avr-gcc is not installed" }, async () => {
    const compiled = page.waitForResponse((r) => r.url().includes("/utilities/") && r.request().method() === "POST", { timeout: 120000 });
    await page.click("#db_menu_item_run");
    const response = await compiled;
    assert.match(new URLSearchParams(response.request().postData() || "").get("code") || "", /digitalWrite\(LED13, HIGH\)/, "the program sent is not the one in the workspace");
    assert.equal(response.status(), 200);
    const disposition = response.headers()["content-disposition"] || "";
    assert.doesNotMatch(disposition, /error\.log/, "the server sent compiler errors instead of a program");
    assert.match(disposition, /attachment/);
    assert.deepEqual(problems, []);
});

test("the code editor (Monaco) is loaded only when the code view is opened", async () => {
    // Block mode needs only the IDE's own bundle: Monaco is a chunk of its own (A9.2). Monaco's
    // styles are added when its code runs, so they show whether it was loaded.
    const monacoStyles = () => page.evaluate(() => [...document.querySelectorAll("style")].some((el) => el.textContent.includes(".monaco-editor")));
    assert.deepEqual([...new Set(ideScripts)], ["dwenguinoblockly.bundle.js"]);
    assert.equal(await monacoStyles(), false, "Monaco was loaded in block mode");
    await page.click("#code_checkbox");
    const editor = await page.waitForSelector("#editor_pane_editor .monaco-editor .view-lines", { visible: true, timeout: 30000 });
    await page.waitForFunction((el) => el.innerText.includes("digitalWrite"), {}, editor);
    const code = await editor.evaluate((el) => el.innerText.replace(/\u00a0/g, " "));
    assert.match(code, /digitalWrite\(LED13, HIGH\)/, "the code view does not show the program of the blocks");
    // The code view (A9.4) lists the file as a selected tab.
    const files = await page.evaluate(() => [...document.getElementById("db_code_pane").shadowRoot.querySelectorAll(".files vaadin-tab")]
        .map((tab) => [tab.querySelector(".file-title").textContent, tab.hasAttribute("selected")]));
    assert.deepEqual(files, [["blocks.cpp", true]]);
    assert.ok(new Set(ideScripts).size > 1, "switching to code loaded no editor chunk");
    assert.equal(await monacoStyles(), true);
    // Back to blocks: nothing of the code view may stay in front of Blockly.
    await page.click("#code_checkbox");
    const shown = await page.evaluate(() => [...document.querySelectorAll("#db_code_pane *")]
        .filter((el) => getComputedStyle(el).visibility === "visible" && el.getBoundingClientRect().width > 0).length);
    assert.equal(shown, 0, "the code view stays visible in block mode");
    assert.deepEqual(problems, []);
});

test("the header shows the project, and a visitor's project is kept in the browser with its name (A11.2, A11.3)", async () => {
    const bar = () => page.evaluate(() => {
        const root = document.getElementById("db_project_bar").shadowRoot;
        return { name: root.querySelector(".name-text").textContent, status: root.querySelector(".status").className };
    });
    // A project without a name is "Untitled project", in the page's language.
    const untitled = await bar();
    assert.equal(untitled.status.trim(), "status draft");
    assert.equal(await page.title(), `${untitled.name} – dwengo IDE`);
    // The project menu of a visitor: no saving in an account.
    await page.evaluate(() => document.getElementById("db_project_bar").shadowRoot.querySelector("#project-button").click());
    const actions = await page.evaluate(() => [...document.getElementById("db_project_bar").shadowRoot.querySelectorAll("[role^=menuitem]")].map((item) => item.dataset.action));
    assert.deepEqual(actions, ["new", "open", "rename", "download", "open-file", "export", "picture", "presentation"]);
    await page.evaluate(() => document.getElementById("db_project_bar").shadowRoot.querySelector('[data-action="rename"]').click());
    const field = await page.waitForSelector("#project-name", { visible: true });
    await field.evaluate((el) => { el.value = "Blink"; el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await page.waitForFunction(() => document.title === "Blink – dwengo IDE");
    // Ctrl+S saves the project: for a visitor, in this browser.
    await page.keyboard.down("Control");
    await page.keyboard.press("s");
    await page.keyboard.up("Control");
    // One draft, of this tab.
    const drafts = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("dwengo.draft.")).map((key) => JSON.parse(localStorage.getItem(key))));
    assert.equal(drafts.length, 1);
    const draft = drafts[0];
    assert.equal(await page.evaluate(() => sessionStorage.getItem("dwengo.draft")), draft.id);
    assert.equal(draft.name, "Blink");
    assert.match(draft.blocklyXml, /setup_loop_structure/);
    await page.reload({ waitUntil: "networkidle0" });
    assert.equal((await bar()).name, "Blink");
    // The page that was loaded again goes on with the same draft, not with a copy.
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal(await page.evaluate(() => sessionStorage.getItem("dwengo.draft")), draft.id);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("dwengo.draft.")).length), 1);
    assert.deepEqual(problems, []);
});

test("the social robot of a project with a design shows the design's background", async () => {
    // The project (this tab's draft) gets a design with the second background, and another scenario
    // to open with: the design is then applied before the social robot is drawn.
    await page.evaluate(() => {
        const key = "dwengo.draft." + sessionStorage.getItem("dwengo.draft");
        const draft = JSON.parse(localStorage.getItem(key));
        draft.scenario = "spyrograph";
        draft.socialRobotXml = "<xml xmlns=\"http://www.w3.org/1999/xhtml\"><Item Type='background' Class='background2' Id='2'></Item></xml>";
        localStorage.setItem(key, JSON.stringify(draft));
    });
    await page.reload({ waitUntil: "networkidle0" });
    await chooseScenario("socialrobot");
    await page.waitForSelector("#sim_background_img");
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const background = await page.evaluate(() => {
        const image = document.getElementById("sim_background_img");
        return { className: image.className, image: getComputedStyle(image).backgroundImage };
    });
    assert.equal(background.className, "background2");
    assert.match(background.image, /background2\.svg/);
    assert.deepEqual(problems, []);
});

test("the code of a scenario is loaded when the scenario is chosen (A12.4)", async () => {
    assert.deepEqual(ideScripts.filter((name) => name.startsWith("scenario-wall")), []);
    await chooseScenario("wall");
    // The field with the robot above, the board under it (A12.5).
    await page.waitForSelector("#sim_field_pane #sim_animation", { visible: true });
    await page.waitForSelector("#sim_field_pane + #sim_board_pane #sim_board", { visible: true });
    assert.deepEqual(await simulatorViolations(), []);
    assert.equal(ideScripts.filter((name) => name.startsWith("scenario-wall")).length, 1);
    assert.deepEqual(problems, []);
});

test("the riding robot stands in a world of centimetres; a hidden scenario is not offered (A12.6)", async () => {
    // The scenarios with `hidden: true` are offered only on a site that names them in EXTRA_SCENARIOS.
    assert.deepEqual(await page.$eval(BAR, (bar) => bar.scenarios.map((scenario) => scenario.name)),
        ["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "gripper"]);
    // The robot starts 30 cm from the left and from the top of a field of 150 x 100 cm, at any size of the pane.
    const robot = await page.evaluate(() => {
        const element = document.getElementById("sim_animation"), field = document.getElementById("sim_robot_field");
        const box = element.getBoundingClientRect(), around = field.getBoundingClientRect();
        return {
            x: Number(element.dataset.x), y: Number(element.dataset.y),
            left: ((box.left + box.right) / 2 - around.left - field.clientLeft) / field.clientWidth,
            top: ((box.top + box.bottom) / 2 - around.top - field.clientTop) / field.clientHeight,
            shape: field.clientWidth / field.clientHeight,
        };
    });
    assert.deepEqual([robot.x, robot.y], [30, 30]);
    assert.ok(Math.abs(robot.left - 0.2) < 0.01 && Math.abs(robot.top - 0.3) < 0.01, JSON.stringify(robot));
    assert.ok(Math.abs(robot.shape - 1.5) < 0.03, JSON.stringify(robot));
});

test("the breadboard editor places a wire with two clicks, by mouse and by keyboard (A12.7)", async () => {
    // The editor is part of the page: it is put over the page here, so that the simulator's own
    // layout plays no part.
    await page.evaluate(() => {
        const editor = document.createElement("dwengo-breadboard-editor");
        editor.id = "smoke_breadboard";
        editor.style.cssText = "position: fixed; inset: 0; z-index: 100000;";
        document.body.appendChild(editor);
    });
    const EDITOR = "#smoke_breadboard";
    await page.waitForSelector(`${EDITOR} >>> #shield`, { visible: true });
    // A place on the shield, in pitches (hole a5 is at 7, 7.5: see expansion_board.ts), on the page.
    const at = (x, y) => page.$eval(`${EDITOR} >>> #shield`, (shield, x, y) => {
        const point = new DOMPoint(x, y).matrixTransform(shield.getScreenCTM());
        return { x: point.x, y: point.y };
    }, x, y);
    const wires = () => page.$eval(EDITOR, (editor) => editor.circuit.wires.map((wire) => `${wire.from}-${wire.to}`));

    await page.click(`${EDITOR} >>> button[data-tool=wire]`);
    for (const [x, y] of [[7, 7.5], [7, 11.5]]) {
        const point = await at(x, y);
        await page.mouse.click(point.x, point.y);
    }
    assert.deepEqual(await wires(), ["a5-a9"]);
    // It says in words what happened (in the page's language): "Wire (red) is placed."
    assert.match(await page.$eval(`${EDITOR} >>> #bb_status`, (status) => status.textContent), /\(\S+\)/);

    // By keyboard: the arrow keys start where the last hole was chosen (a9); Enter chooses.
    await page.$eval(`${EDITOR} >>> #shield`, (shield) => shield.focus());
    for (const key of ["ArrowRight", "Enter", "ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
    assert.deepEqual(await wires(), ["a5-a9", "b9-b11"]);

    // With the mouse an end is dragged: the wire is shown on its way and lands where it is let go.
    await page.click(`${EDITOR} >>> button[data-tool=select]`);
    const [from, over, to] = [await at(8, 13.5), await at(8, 14.5), await at(8, 15.5)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(over.x, over.y, { steps: 3 });
    await page.mouse.move(to.x, to.y, { steps: 3 });
    await page.waitForSelector(`${EDITOR} >>> #shield .wire.ghost`);
    await page.mouse.up();
    assert.deepEqual(await wires(), ["a5-a9", "b9-b13"]);
    // Laid straight, the selected wire has a handle to bend it by.
    await page.click(`${EDITOR} >>> button[data-route=straight]`);
    await page.waitForSelector(`${EDITOR} >>> #shield .handle`);

    // The accessibility rules, for the editor with a wire selected.
    if (!(await page.evaluate(() => typeof window.axe !== "undefined"))) {
        await page.evaluate(readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"));
    }
    const violations = await page.evaluate(async () => {
        const result = await window.axe.run(document.getElementById("smoke_breadboard"), { resultTypes: ["violations"], preload: false });
        return result.violations.map((rule) => `${rule.id}: ${rule.nodes.map((node) => node.target.flat().join(" >>> ")).join(", ")}`);
    });
    assert.deepEqual(violations, []);
    await page.evaluate(() => document.getElementById("smoke_breadboard").remove());
    assert.deepEqual(problems, []);
});

test("the gripper shows its task, and its 3D picture or a message when the browser has no 3D (A17.8)", async () => {
    assert.deepEqual(ideScripts.filter((name) => name.startsWith("scenario-gripper")), []);
    await chooseScenario("gripper");
    // The gripper stands ready above the cube; the board is under it.
    await page.waitForSelector("#sim_field_pane[data-phase=start]");
    await page.waitForSelector("#sim_field_pane + #sim_board_pane #sim_board", { visible: true });
    // The model and three.js come after the scenario: then there is the picture, or a note that says why not.
    await page.waitForFunction(() => document.querySelector(".sim_gripper_canvas") || !/…|\.\.\./.test(document.querySelector(".sim_gripper_note").textContent));
    const pane = await page.$eval("#sim_field_pane", (field) => ({
        gripper: field.dataset.gripper, object: field.dataset.objectName, result: field.dataset.result,
        picture: !!field.querySelector(".sim_gripper_canvas"), note: field.querySelector(".sim_gripper_note").textContent.trim(),
    }));
    assert.equal(pane.gripper, "parallel 2 sensor");
    assert.equal(pane.object, "cube");
    assert.equal(pane.result, "");
    assert.ok(pane.picture || pane.note.length > 10, JSON.stringify(pane));
    assert.deepEqual(await simulatorViolations(), []);
    assert.ok(ideScripts.some((name) => name.startsWith("scenario-gripper")));
    assert.deepEqual(problems, []);
});

test("on the breadboard an LED lights when the program makes its pin high, and breaks without a resistor (A12.9)", async () => {
    await chooseScenario("breadboard");
    const EDITOR = "#sim_breadboard";
    await page.waitForSelector(`${EDITOR} >>> #shield`, { visible: true });
    const give = (circuit) => page.$eval(EDITOR, (editor, circuit) => {
        editor.circuit = circuit;
        editor.dispatchEvent(new CustomEvent("circuit-change", { detail: { circuit }, bubbles: true, composed: true }));
    }, circuit);
    const led = () => page.$eval(EDITOR, (editor) => editor.live && editor.live.parts.p2);
    // Pin 13 (xr5) - 220 ohm - LED - "-" (xl1).
    const wires = [{ id: "w1", from: "xr5", to: "a1", color: "red" }, { id: "w2", from: "a6", to: "xl1", color: "black" }];
    const ledPart = { id: "p2", type: "led", at: ["c5", "c6"], props: { color: "red" } };
    await give({ parts: [{ id: "p1", type: "resistor", at: ["b1", "b5"], props: { ohm: 220 } }, ledPart], wires });
    await page.evaluate(() => {
        const workspace = Blockly.getMainWorkspace();
        workspace.clear();
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(
            '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" x="10" y="10"><statement name="LOOP">'
            + '<block type="dwenguino_digital_write"><value name="PIN"><block type="dwenguino_pins"><field name="PIN">D13</field></block></value>'
            + '<value name="NUM"><block type="dwenguino_highlow"><field name="BOOL">HIGH</field></block></value></block>'
            + "</statement></block></xml>"), workspace);
    });
    assert.equal(await led(), null); // no run: the circuit is a drawing
    await page.click(`${BAR} >>> #sim_start`);
    await page.waitForFunction(() => document.getElementById("sim_breadboard").live?.parts.p2.light > 0.5, { timeout: 10000 });
    const lit = await led();
    assert.ok(lit.amp > 0.011 && lit.amp < 0.013, JSON.stringify(lit)); // about 12 mA
    assert.deepEqual(await page.$eval(EDITOR, (editor) => editor.live.problems), []);
    assert.deepEqual(await simulatorViolations(), []);

    // A wire in place of the resistor: the LED breaks, and the editor says so.
    await give({ parts: [ledPart], wires: [...wires, { id: "w3", from: "b1", to: "b5", color: "red" }] });
    await page.waitForFunction(() => document.getElementById("sim_breadboard").live?.parts.p2.broken === true, { timeout: 10000 });
    assert.deepEqual(await page.$eval(EDITOR, (editor) => editor.live.problems), [{ kind: "ledBroken", part: "p2" }]);
    await page.waitForSelector(`${EDITOR} >>> #bb_problems`, { visible: true });
    assert.match(await page.$eval(`${EDITOR} >>> #bb_status`, (status) => status.textContent), /20 mA/);
    assert.deepEqual(await simulatorViolations(), []);
    await page.click(`${BAR} >>> #sim_stop`);
    assert.equal(await led(), null);
    assert.deepEqual(problems, []);
});

test("\"Save as picture\" shows the blocks and the breadboard on one sheet (A15.1)", async () => {
    // The breadboard of the test before, with its circuit and its blocks.
    await page.evaluate(() => document.getElementById("db_project_bar").shadowRoot.querySelector("#project-button").click());
    await page.evaluate(() => document.getElementById("db_project_bar").shadowRoot.querySelector("[role=menuitem][data-action=picture]").click());
    const PANEL = "dwengo-picture-panel";
    await page.waitForSelector(`${PANEL} >>> #picture_preview`, { visible: true, timeout: 15000 });
    assert.deepEqual(await page.$$eval(`${PANEL} >>> input[type=radio]`, (radios) => radios.map((radio) => `${radio.value}${radio.checked ? "*" : ""}`)), ["blocks", "scene", "both*"]);
    const sheet = await page.$eval(PANEL, (panel) => panel.sheet.svg);
    const parts = await page.evaluate((svg) => {
        const drawing = new DOMParser().parseFromString(svg, "image/svg+xml");
        // The sheet holds one frame, and that the two pictures.
        const pictures = [...drawing.querySelectorAll("svg > svg > svg")];
        return { error: drawing.querySelector("parsererror") !== null, pictures: pictures.length, texts: pictures.map((picture) => picture.querySelectorAll("text").length), classes: drawing.querySelectorAll("[class]").length };
    }, sheet);
    // Two drawings, both with texts (block labels, pin names), and nothing that needs the page's style sheets.
    assert.equal(parts.error, false);
    assert.equal(parts.pictures, 2);
    assert.ok(parts.texts[0] > 3 && parts.texts[1] > 50, JSON.stringify(parts));
    assert.equal(parts.classes, 0);
    assert.doesNotMatch(sheet, /(href|src)="(?!data:|#)/);
    // Only what the simulator shows: the same circuit alone, and the PNG of it is made.
    await page.click(`${PANEL} >>> input[value=scene]`);
    await page.waitForFunction(() => { const sheet = document.querySelector("dwengo-picture-panel").sheet; return sheet && sheet !== "making" && (sheet.svg.match(/<svg /g) || []).length === 2; }, { timeout: 15000 });
    const png = await page.$eval(PANEL, async (panel) => { const blob = await panel.png; return { type: blob.type, size: blob.size }; });
    assert.equal(png.type, "image/png");
    assert.ok(png.size > 5000, JSON.stringify(png));
    // With the parts list (A15.2): the board, the LED of the circuit, the three wires counted.
    // The page's language depends on the tests before, so only names that are the same in each are looked for.
    const texts = () => page.$eval(PANEL, (panel) => [...new DOMParser().parseFromString(panel.sheet.svg, "image/svg+xml").querySelectorAll("text")].map((text) => text.textContent));
    const without = await texts();
    assert.equal(await page.$eval(`${PANEL} >>> #picture_parts`, (box) => box.checked), false);
    await page.click(`${PANEL} >>> #picture_parts`);
    await page.waitForFunction((count) => { const sheet = document.querySelector("dwengo-picture-panel").sheet; return sheet && sheet !== "making" && (sheet.svg.match(/<text /g) || []).length > count; }, { timeout: 15000 }, without.length);
    const listed = (await texts()).slice(without.length);
    // A title, and three lines of a number and a name: the board, the LED, the wires.
    assert.equal(listed.length, 7, listed.join(" | "));
    assert.deepEqual([listed[1], listed[3], listed[5]], ["1 \u00d7", "1 \u00d7", "3 \u00d7"]);
    assert.match(listed[2], /^Dwenguino /);
    assert.match(listed[4], /^LED, /);
    // Print (A15.3): the page with the picture, the list as text and the code. The print window itself is not opened.
    await page.evaluate(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; });
    await page.click(`${PANEL} >>> #print_code`);
    await page.click(`${PANEL} >>> #picture_print`);
    await page.waitForFunction(() => window.printed === 1, { timeout: 15000 });
    const printedPage = await page.$eval("body > .dwengo-print-sheet", (sheet) => ({
        shown: getComputedStyle(sheet).display, title: sheet.querySelector("h1").textContent.length > 0, picture: sheet.querySelectorAll("img.picture").length,
        list: sheet.querySelectorAll(".list tr").length, code: sheet.querySelector("pre").textContent,
    }));
    assert.equal(printedPage.shown, "none"); // only in print
    assert.deepEqual([printedPage.title, printedPage.picture, printedPage.list], [true, 1, 3]);
    assert.match(printedPage.code, /digitalWrite\(D13, HIGH\)/);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    assert.equal(await page.$("body > .dwengo-print-sheet"), null);
    await page.$eval("vaadin-dialog#picture-dialog", (dialog) => { dialog.opened = false; });
    await page.waitForFunction(() => !document.querySelector("vaadin-dialog#picture-dialog"));
    await page.evaluate(() => { localStorage.removeItem("dwengo.picture.content"); localStorage.removeItem("dwengo.picture.partsList"); localStorage.removeItem("dwengo.picture.printCode"); });
    assert.deepEqual(problems, []);
});

test("presentation mode makes everything larger and stays after a reload (A15.4)", async () => {
    const sizes = () => page.evaluate(() => ({
        blocks: Blockly.getMainWorkspace().scale, text: parseFloat(getComputedStyle(document.documentElement).fontSize),
        code: document.getElementById("db_code_pane").fontSize, note: !document.getElementById("db_presentation_leave").hidden,
        ticked: document.getElementById("db_project_bar").shadowRoot.querySelector("[data-action=presentation]")?.getAttribute("aria-checked") ?? null,
        wide: document.documentElement.scrollWidth > window.innerWidth,
    }));
    const choose = () => page.evaluate(() => {
        const root = document.getElementById("db_project_bar").shadowRoot;
        root.querySelector("#project-button").click();
        return new Promise((done) => requestAnimationFrame(() => { root.querySelector("[role=menuitemcheckbox][data-action=presentation]").click(); done(); }));
    });
    const before = await sizes();
    assert.equal(before.note, false);
    await choose();
    await page.waitForFunction(() => document.documentElement.classList.contains("dwengo-presenting"));
    const on = await sizes();
    assert.ok(Math.abs(on.blocks / before.blocks - 1.4) < 0.01, `blocks ${before.blocks} -> ${on.blocks}`);
    assert.ok(on.text > before.text && on.code > before.code, JSON.stringify([before, on]));
    assert.deepEqual([on.note, on.wide], [true, false]);
    // The same tab keeps the mode.
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.documentElement.classList.contains("dwengo-presenting") && !document.getElementById("db_presentation_leave").hidden);
    assert.ok(Math.abs((await sizes()).blocks / before.blocks - 1.4) < 0.01);
    // The note in the header leaves it.
    await page.click("#db_presentation_leave");
    await page.waitForFunction(() => !document.documentElement.classList.contains("dwengo-presenting"));
    const off = await sizes();
    assert.deepEqual([off.blocks, off.text, off.code, off.note], [before.blocks, before.text, before.code, false]);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("dwengo.presenting")), null);
    assert.deepEqual(problems, []);
});

test("the Dwenguino V3 with Python is in the list of boards; chosen, it explains itself and offers its firmware (A18.3, A18.7)", async () => {
    await page.goto(BASE + "/?lang=en", { waitUntil: "networkidle0", timeout: 60000 });
    const select = "#db_menu_item_board_selection";
    const offered = await page.$eval(select, (list) => list.items.map((item) => item.value));
    assert.deepEqual(offered, ["dwenguino", "dwenguino_v3", "dwenguino_v3_python", "halberd"]);
    assert.equal(await page.$eval("#db_menu_item_board_help", (button) => button.hidden), true);

    const choose = (board) => page.$eval(select, (list, value) => { list.value = value; list.dispatchEvent(new Event("change")); }, board);
    await choose("dwenguino_v3_python");
    const panel = await page.waitForSelector("dwengo-python-board-panel");
    const download = await page.waitForSelector("dwengo-python-board-panel >>> #python_board_download");
    const href = await download.evaluate((link) => link.href);
    assert.match(href, /\/DwenguinoIDE\/firmware\/dwenguino_v3_micropython\/dwenguino_v3_micropython-\d+\.\d+\.\d+\.uf2$/);
    const firmware = await fetch(href);
    assert.equal(firmware.status, 200);
    assert.equal((await firmware.arrayBuffer()).byteLength % 512, 0, "a .uf2 is blocks of 512 bytes");
    assert.match(await panel.evaluate((element) => element.shadowRoot.textContent), /DWENGUINO3/);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#python-board-dialog[opened]"));

    // The pins and the simulator are the Dwenguino V3's; the run button sends, it does not compile.
    assert.equal(await page.evaluate(() => DwenguinoPins.getBoardKey()), "dwenguino_v3");
    assert.equal(await page.$eval("#db_menu_item_run .ide-run-label", (label) => label.textContent), "Upload");
    assert.equal(await page.$eval("#db_menu_item_board_help", (button) => button.hidden), false);
    await page.evaluate(() => document.getElementById("db_menu_item_board_help").click());
    await page.waitForSelector("#python-board-dialog[opened]");
    await page.evaluate(() => { document.querySelector("#python-board-dialog[opened]").opened = false; });
    await page.waitForFunction(() => !document.querySelector("#python-board-dialog[opened]"));

    await choose("dwenguino");
    assert.equal(await page.$eval("#db_menu_item_run .ide-run-label", (label) => label.textContent), "Compile");
    assert.equal(await page.$eval("#db_menu_item_board_help", (button) => button.hidden), true);
    assert.deepEqual(problems, []);
});

test("a program of blocks and one typed in the code view go to the board with MicroPython and run there (A18.4 to A18.6)", async () => {
    // No real board here: navigator.serial is a made-up one with a made-up board with MicroPython
    // behind it (tests/fixtures/micropython/). The page's own code does the rest (A18.4).
    await page.evaluateOnNewDocument(`(${installFakeSerial})(${makeFakeBoard}, {})`);
    await page.goto(BASE + "/?lang=en", { waitUntil: "networkidle0", timeout: 60000 });
    const select = "#db_menu_item_board_selection";
    await page.evaluate(() => localStorage.setItem("dwenguino_hide_board_help_dwenguino_v3_python", "1"));
    await page.$eval(select, (list) => { list.value = "dwenguino_v3_python"; list.dispatchEvent(new Event("change")); });

    const CONSOLE = "#db_python_console";
    const consoleState = (...states) => page.waitForFunction((id, states) => states.includes(document.querySelector(id).state), { timeout: 10000 }, CONSOLE, states);
    const status = () => page.$eval(`${CONSOLE} >>> #python_console_status`, (line) => line.textContent.trim());
    const printed = () => page.$eval(`${CONSOLE} >>> #python_console_output`, (log) => log.textContent);
    const notice = async (pattern) => {
        const dialog = await page.waitForSelector("#notificationModal[opened]");
        assert.match(await dialog.evaluate((element) => element.textContent), pattern);
        await dialog.evaluate((element) => { element.opened = false; });
        await page.waitForFunction(() => !document.querySelector("#notificationModal[opened]"));
    };
    const write = async (code) => {
        await page.click("#editor_pane_editor .monaco-editor .view-lines");
        await page.keyboard.down("Control");
        await page.keyboard.press("a");
        await page.keyboard.up("Control");
        await page.keyboard.press("Backspace");
        await page.keyboard.type(code);
    };
    assert.equal(await page.$eval(CONSOLE, (element) => getComputedStyle(element).display), "none");

    // The blocks' program goes to the board as MicroPython (A18.5); the browser is asked for a
    // port with the board's USB ids only.
    await page.evaluate(() => {
        const workspace = Blockly.getMainWorkspace();
        workspace.clear();
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(`<xml><block type="setup_loop_structure"><statement name="SETUP">
            <block type="dwenguino_set_led"><value name="LED"><block type="dwenguino_led_pins"><field name="LED_NUMBER">13</field></block></value>
            <value name="LED_STATE"><block type="dwenguino_on_off"><field name="LED_ON_OFF">ON</field></block></value></block></statement>
            <statement name="LOOP"><block type="dwenguino_delay"><value name="DELAY_TIME"><block type="char_type"><field name="BITMASK">100</field></block></value></block></statement>
            </block></xml>`), workspace);
    });
    const blocksProgram = "from dwenguino import *\nimport time\n\nled13.on()\n\nwhile True:\n    time.sleep(0.1)\n";
    await page.click("#db_menu_item_run");
    await consoleState("running");
    assert.equal(await page.evaluate(() => window.__fakeSerial.board.files["main.py"]), blocksProgram);
    assert.deepEqual(await page.evaluate(() => window.__fakeSerial.requested), [[{ usbVendorId: 0x303a, usbProductId: 0x844a }]]);
    await page.$eval(`${CONSOLE} >>> #python_console_stop`, (button) => button.click());
    await consoleState("stopped");

    // A block this board has no Python for is named, and nothing is sent.
    await page.evaluate(() => {
        const block = Blockly.getMainWorkspace().newBlock("conveyor_belt");
        Blockly.getMainWorkspace().getBlocksByType("dwenguino_delay", false)[0].nextConnection.connect(block.previousConnection);
    });
    await page.click("#db_menu_item_run");
    await notice(/cannot run these blocks/);
    await page.evaluate(() => Blockly.getMainWorkspace().getBlocksByType("conveyor_belt", false)[0].dispose());

    // The code view shows the same program, as a file of its own.
    await page.click("#code_checkbox");
    const editor = await page.waitForSelector("#editor_pane_editor .monaco-editor .view-lines", { visible: true, timeout: 30000 });
    await page.waitForFunction((el) => el.innerText.includes("led13.on()"), {}, editor);
    assert.deepEqual(await page.evaluate(() => [...document.getElementById("db_code_pane").shadowRoot.querySelectorAll(".files vaadin-tab[selected] .file-title")].map((title) => title.textContent)), ["blocks.py"]);

    // A program typed in a new file, that ends.
    await page.evaluate(() => document.getElementById("db_code_pane").shadowRoot.querySelector("#new-file").click());
    await page.waitForFunction(() => {
        const selected = document.getElementById("db_code_pane").shadowRoot.querySelector(".files vaadin-tab[selected] .file-title");
        return selected && selected.textContent === "program.py"; // a new file is a Python file on this board (A18.6)
    });

    // The code view knows the board's package: after "lcd." it offers what the display can do (A18.6).
    await write("from dwenguino import *\nlcd.");
    const suggestions = await page.waitForSelector("#editor_pane_editor .suggest-widget.visible .monaco-list-row", { timeout: 10000 });
    await page.waitForFunction(() => [...document.querySelectorAll("#editor_pane_editor .suggest-widget.visible .monaco-list-row")].some((row) => row.textContent.includes("print")));
    assert.ok(suggestions);
    await page.keyboard.press("Escape");

    await write("print('one')\nprint('two')\n");
    await page.click("#db_menu_item_run");
    await consoleState("ended");
    assert.equal(await printed(), "one\ntwo\n");
    assert.equal(await page.evaluate(() => window.__fakeSerial.board.files["main.py"]), "print('one')\nprint('two')\n");
    assert.equal((await page.evaluate(() => window.__fakeSerial.requested)).length, 1, "the page asked for a port again");
    assert.match(await status(), /has ended/);

    // In the code view the console is the tab "Board" of the panel under the editor, next to the
    // Output and the serial monitor; an upload brings it into view. It has no close button there.
    assert.deepEqual(await page.evaluate(() => {
        const pane = document.getElementById("db_code_pane");
        const view = document.getElementById("db_python_console");
        const tabs = [...pane.shadowRoot.querySelectorAll(".panel-tabs vaadin-tab")];
        return [tabs.map((tab) => tab.id), tabs.find((tab) => tab.selected)?.textContent.trim(), view.parentElement.id, view.slot,
            view.getBoundingClientRect().height > 60, !!view.shadowRoot.querySelector("#python_console_close"),
            pane.shadowRoot.querySelector("#area-output").hidden];
    }), [["tab-board", "tab-output", "tab-serial"], "Board", "db_code_pane", "board", true, false, true]);

    // An error names its line, and a button shows that line.
    await write("print('one')\nprint(nothing)\n");
    await page.click("#db_menu_item_run");
    await consoleState("error");
    assert.match(await status(), /error on line 2: NameError/);
    assert.equal(await page.$eval(`${CONSOLE} >>> #python_console_line`, (button) => button.textContent.trim()), "Show line 2");
    // The line is marked in the file too, with the error (A18.6).
    await page.waitForSelector("#editor_pane_editor .monaco-editor .squiggly-error");

    // A program that goes on is stopped: MicroPython restarts without it, the program stays on the board.
    await write("print('start')\nwhile True:\n");
    await page.click("#db_menu_item_run");
    await consoleState("running");
    await page.waitForFunction((id) => document.querySelector(id).shadowRoot.querySelector("#python_console_output").textContent.includes("tick"), {}, CONSOLE);
    await page.$eval(`${CONSOLE} >>> #python_console_stop`, (button) => button.click());
    await consoleState("stopped");
    assert.deepEqual(await page.evaluate(() => [window.__fakeSerial.board.running, window.__fakeSerial.board.log.slice(-2), "main.py" in window.__fakeSerial.board.files]),
        [false, ["restart", "import"], true]);

    // A line typed for the program's input().
    await write("name = input('Name? ')\nprint('Hello', name)\n");
    await page.click("#db_menu_item_run");
    await consoleState("running");
    await page.$eval(`${CONSOLE} >>> #python_console_input`, (input) => input.focus());
    await page.keyboard.type("Ann\n");
    await consoleState("ended");
    assert.equal(await printed(), "Name? Ann\nHello Ann\n");

    // A file is Python by its name: one with another name (from the time the project had another
    // board) is not sent (A18.6). The name is changed as the code view's rename button does.
    const rename = async (title) => {
        await page.evaluate((title) => {
            const view = document.getElementById("db_code_pane");
            view.dispatchEvent(new CustomEvent("file-rename", { detail: { id: view.selected, title } }));
        }, title);
        await page.waitForFunction((title) => document.getElementById("db_code_pane").shadowRoot.querySelector(".files vaadin-tab[selected] .file-title")?.textContent === title, {}, title);
    };
    await rename("old.cpp");
    await write("void setup() {}\n");
    await page.click("#db_menu_item_run");
    await notice(/not a Python file/);
    assert.equal(await page.evaluate(() => window.__fakeSerial.board.files["main.py"]), "name = input('Name? ')\nprint('Hello', name)\n");
    await rename("program.py");

    // The cable comes out: the next upload finds no board and says what to do; with the board back it works.
    await page.evaluate(() => window.__fakeSerial.unplug());
    await page.click("#db_menu_item_run");
    await consoleState("failed");
    assert.match(await status(), /No board was chosen/);
    assert.ok(await page.$(`${CONSOLE} >>> #python_console_help`));
    await page.evaluate(() => window.__fakeSerial.plug());
    await write("print('back')\n");
    await page.click("#db_menu_item_run");
    await consoleState("ended");
    assert.equal(await printed(), "back\n");

    // The console has names and roles (axe-core), and another board lets go of the port.
    if (!(await page.evaluate(() => typeof window.axe !== "undefined"))) {
        await page.evaluate(readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"));
    }
    const violations = await page.evaluate(async (id) => {
        const result = await window.axe.run(document.querySelector(id), { resultTypes: ["violations"], preload: false });
        return result.violations.map((rule) => `${rule.id}: ${rule.nodes.map((node) => node.target.flat().join(" >>> ")).join(", ")}`);
    }, CONSOLE);
    assert.deepEqual(violations, []);
    await page.$eval(select, (list) => { list.value = "dwenguino"; list.dispatchEvent(new Event("change")); });
    await page.waitForFunction(() => !window.__fakeSerial.isOpen());
    assert.equal(await page.$eval(CONSOLE, (element) => getComputedStyle(element).display), "none");
    // A board with C++ has no tab "Board": the panel is the Output and the serial monitor again.
    assert.deepEqual(await page.evaluate(() => [
        [...document.getElementById("db_code_pane").shadowRoot.querySelectorAll(".panel-tabs vaadin-tab")].map((tab) => tab.id),
        document.getElementById("db_python_console").parentElement.id,
    ]), [["tab-output", "tab-serial"], "db_blockly"]);
    assert.deepEqual(problems, []);
});
