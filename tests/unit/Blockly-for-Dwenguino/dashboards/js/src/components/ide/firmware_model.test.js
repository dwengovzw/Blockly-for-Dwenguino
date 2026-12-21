// The firmware the editor offers for a board (A18.3): what firmware.json may say.
import { describe, expect, test } from "@jest/globals";
import { canUseSerial, compareVersions, firmwareUrl, readFirmware } from "../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/components/ide/firmware_model.ts";

describe("firmware.json", () => {
    test("a firmware description is read", () => {
        expect(readFirmware({ version: "0.2.0", file: "dwenguino_v3_micropython-0.2.0.uf2", micropython: "v1.29.0", bytes: 3 }))
            .toEqual({ version: "0.2.0", file: "dwenguino_v3_micropython-0.2.0.uf2", micropython: "v1.29.0" });
        expect(readFirmware({ version: "1.0.0", file: "a.uf2" })).toEqual({ version: "1.0.0", file: "a.uf2", micropython: "" });
    });

    test("anything else is no firmware, so no link is made of it", () => {
        for (const wrong of [null, "text", [], {}, { version: "0.2", file: "a.uf2" }, { version: "0.2.0" },
            { version: "0.2.0", file: "../../secret.uf2" }, { version: "0.2.0", file: "https://elsewhere/a.uf2" },
            { version: "0.2.0", file: "a.exe" }, { version: "0.2.0", file: "a b.uf2" }, { version: 2, file: "a.uf2" }]) {
            expect(readFirmware(wrong)).toBeNull();
        }
        expect(readFirmware({ version: "1.0.0", file: "a.uf2", micropython: "<b>" }).micropython).toBe("");
    });

    test("the address of a file in the firmware folder", () => {
        expect(firmwareUrl("https://site/dwenguinoblockly/", "firmware/dwenguino_v3_micropython", "firmware.json"))
            .toBe("https://site/dwenguinoblockly/DwenguinoIDE/firmware/dwenguino_v3_micropython/firmware.json");
        expect(firmwareUrl("/dwenguinoblockly", "/firmware/x/", "a.uf2")).toBe("/dwenguinoblockly/DwenguinoIDE/firmware/x/a.uf2");
    });
});

describe("versions", () => {
    test("older, the same, newer", () => {
        expect(compareVersions("0.2.0", "0.2.0")).toBe(0);
        expect(compareVersions("0.2.0", "0.10.0")).toBe(-1);
        expect(compareVersions("1.0.0", "0.9.9")).toBe(1);
        expect(compareVersions("0.2.1", "0.2.0")).toBe(1);
    });

    test("what is no version is older than every version", () => {
        expect(compareVersions("", "0.0.0")).toBe(-1);
        expect(compareVersions("0.0.0", "nonsense")).toBe(1);
    });
});

describe("Web Serial", () => {
    test("a browser has it or not", () => {
        expect(canUseSerial({ serial: {} })).toBe(true);
        expect(canUseSerial({})).toBe(false);
        expect(canUseSerial(undefined)).toBe(false);
    });
});
