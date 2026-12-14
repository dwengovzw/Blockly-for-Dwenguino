/**
 * @jest-environment jsdom
 */

import { describe, expect, test } from "@jest/globals";
import { isSafeItem, isSafePins } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/robot_design_guard.js";

/** The first item of a design, parsed as the scenario parses it. */
function item(xml) {
    const document = new DOMParser().parseFromString('<xml xmlns="http://www.w3.org/1999/xhtml">' + xml + "</xml>", "text/xml");
    expect(document.getElementsByTagName("parsererror").length).toBe(0);
    return document.firstChild.children[0];
}

describe("an item of a robot design", () => {
    test.each([
        ["a servo", `<Item Type='servo' Name='servo' Id='1' Width='100' Height='100' Rotation='0' Scale='1' OffsetLeft='12.5' OffsetTop='-3' Pins='{"digitalPin":"SERVO_3"}' State='0' CanvasId='sim_servo_canvas1' Classes='sim_canvas servo_canvas' Angle='0' PrevAngle='0' Costume='plain' X='0' Y='0'></Item>`],
        ["an LED with colours", `<Item Type='led' Name='led' Id='2' Pins='{"digitalPin":13}' State='0' CanvasId='sim_led_canvas2' Classes='sim_canvas led_canvas' Radius='10' OnColor='#ffcc00' OffColor='gray' BorderColor='rgb(0, 0, 0)'></Item>`],
        ["a sonar", `<Item Type='sonar' Pins='{"triggerPin":"SONAR_1_TRIG","echoPin":"A0"}' State='NaN' CanvasId='sim_sonar_canvas1' Classes=''></Item>`],
        ["an LED matrix", `<Item Type='ledmatrix' DataPin='2' CsPin='10' ClkPin='13' Classes='sim_canvas ledmatrix_canvas' State='[object Object]'></Item>`],
        ["an RGB LED", `<Item Type='rgbled' State='0,0,0' RedPin='RGB_1_R' GreenPin='RGB_1_G' BluePin='RGB_1_B' Pins='{"redPin":"11","greenPin":"14","bluePin":"15"}'></Item>`],
    ])("is shown when it is %s as the IDE writes it", (_, xml) => {
        expect(isSafeItem(item(xml))).toBe(true);
    });

    test.each([
        ["a quote in a class", `<Item Type='led' Classes="x' onpointerover='alert(1)" Pins='{}'></Item>`],
        ["a tag in a canvas id", `<Item Type='led' CanvasId='a&gt;&lt;img src=x&gt;' Pins='{}'></Item>`],
        ["an attribute hidden in a pin", `<Item Type='ledmatrix' DataPin='2 autofocus onfocus=alert(1)'></Item>`],
        ["markup as a pin of the list", `<Item Type='led' Pins='{"digitalPin":"&lt;b&gt;13&lt;/b&gt;"}'></Item>`],
        ["markup as the name of a pin", `<Item Type='led' Pins='{"&lt;i&gt;":13}'></Item>`],
        ["pins that are no list", `<Item Type='led' Pins='[13]'></Item>`],
        ["pins that are no JSON", `<Item Type='led' Pins='digitalPin:13'></Item>`],
        ["an equals sign in a costume", `<Item Type='servo' Costume='plain onload=x' Pins='{}'></Item>`],
        ["an element inside it", `<Item Type='led' Pins='{}'><script>alert(1)</script></Item>`],
        ["a very long value", `<Item Type='led' Pins='{}' Classes='${"a".repeat(2001)}'></Item>`],
    ])("is not shown with %s", (_, xml) => {
        expect(isSafeItem(item(xml))).toBe(false);
    });
});

describe("the pins of an item", () => {
    test("are names with a number or a pin name", () => {
        expect(isSafePins('{"digitalPin":13}')).toBe(true);
        expect(isSafePins('{"digitalPin":"SW_N","analogPin":"A5"}')).toBe(true);
        expect(isSafePins("{}")).toBe(true);
    });

    test("are nothing else", () => {
        expect(isSafePins("null")).toBe(false);
        expect(isSafePins('{"digitalPin":{"a":1}}')).toBe(false);
        expect(isSafePins('{"digitalPin":"13 14"}')).toBe(false);
        expect(isSafePins('{"digitalPin":null}')).toBe(false);
        expect(isSafePins(JSON.stringify(Object.fromEntries("abcdefghi".split("").map((name) => [name, 1]))))).toBe(false);
    });
});
