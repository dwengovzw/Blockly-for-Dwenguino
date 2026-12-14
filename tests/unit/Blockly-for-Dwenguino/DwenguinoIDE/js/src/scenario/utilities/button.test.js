/**
 * @jest-environment jsdom
 */

import { expect, test } from "@jest/globals";
import { Button } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/utilities/button.js";

test("a button whose place on the page does not exist yet is made without an error", () => {
    document.body.innerHTML = "";
    let button;
    expect(() => { button = new Button("button1", "sensor_options", "Button 1"); }).not.toThrow();
    expect(button.getButtonElement()).toBeNull();
});

test("a button is put in its place on the page", () => {
    document.body.innerHTML = '<div id="sensor_options"></div>';
    const button = new Button("button1", "sensor_options", "Button 1");
    expect(button.getButtonElement().parentElement.id).toBe("sensor_options");
});
