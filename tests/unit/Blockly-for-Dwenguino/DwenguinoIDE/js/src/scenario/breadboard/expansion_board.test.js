// The expansion shield of the breadboard scenario (A12.7): its sockets, what they are connected
// to, and how the arrow keys walk over them.
import { describe, expect, test } from "@jest/globals";
import { SHIELD, SOCKETS, nearestSocket, neighbour, socket, socketAt }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/expansion_board.ts";
import { BOARD_PINS } from "../../../../../../../../shared/types/board_pins.ts";

describe("the sockets", () => {
    test("the breadboard has 17 rows of two strips of five holes; a strip is one net", () => {
        const holes = SOCKETS.filter((s) => s.group === "breadboard");
        expect(holes).toHaveLength(170);
        expect(new Set(holes.map((s) => s.net)).size).toBe(34);
        expect(socket("a5").net).toBe(socket("e5").net);
        expect(socket("e5").net).not.toBe(socket("f5").net); // the gap
        expect(socket("f5").net).toBe(socket("j5").net);
        expect(socket("a5").net).not.toBe(socket("a6").net);
    });

    test("the extension connector has two columns of 20 with every pin of the board, + and -", () => {
        const extension = SOCKETS.filter((s) => s.group === "extension");
        expect(extension).toHaveLength(40);
        const nets = extension.map((s) => s.net);
        for (let pin = 0; pin <= 23; pin++) expect(nets.filter((net) => net === "D" + pin)).toHaveLength(1);
        for (let pin = 0; pin <= 7; pin++) expect(nets.filter((net) => net === "A" + pin)).toHaveLength(1);
        expect(nets.filter((net) => net === "GND")).toHaveLength(4);
        expect(nets.filter((net) => net === "VCC")).toHaveLength(3);
        expect(nets.filter((net) => net === "RESET")).toHaveLength(1);
        // As printed on the shield: A7 next to 15, 16 next to 0.
        expect([socket("xl3").label, socket("xr3").label]).toEqual(["A7", "D15"]);
        expect([socket("xl18").label, socket("xr18").label]).toEqual(["D16", "D0"]);
        expect([socket("xl19").label, socket("xr19").label]).toEqual(["-", "RST"]);
    });

    test("the Arduino sockets carry the pin of the same name: 13 is D13, SDA is D15, SCL is D14", () => {
        expect(socket("ad13").net).toBe("D13");
        expect(socket("ad0").net).toBe("D0");
        expect(socket("aa3").net).toBe("A3");
        expect(socket("asda").net).toBe("D15");
        expect(socket("ascl").net).toBe("D14");
        expect(socket("ap5").net).toBe("5V");
        expect(socket("ap1").net).toBeNull(); // the socket without a name is connected to nothing
        expect(SOCKETS.filter((s) => s.group === "arduino")).toHaveLength(32);
    });

    test("every pin net is a pin of the Dwenguino and of the Dwenguino V3", () => {
        const pinNets = SOCKETS.map((s) => s.net).filter((net) => net && /^[DA]\d+$/.test(net));
        expect(pinNets.length).toBeGreaterThan(50);
        for (const net of pinNets) {
            expect(BOARD_PINS.dwenguino.pins[net]).toBeDefined();
            expect(BOARD_PINS.dwenguino_v3.pins[net]).toBeDefined();
        }
    });

    test("ids are unique, no two sockets share a place, and all lie on the shield", () => {
        expect(new Set(SOCKETS.map((s) => s.id)).size).toBe(SOCKETS.length);
        expect(new Set(SOCKETS.map((s) => s.x + "/" + s.y)).size).toBe(SOCKETS.length);
        for (const s of SOCKETS) {
            expect(s.x).toBeGreaterThanOrEqual(1);
            expect(s.x).toBeLessThanOrEqual(SHIELD.width - 1);
            expect(s.y).toBeGreaterThanOrEqual(1);
            expect(s.y).toBeLessThanOrEqual(SHIELD.height - 1);
            expect(/^[a-z][a-z0-9]*$/.test(s.id)).toBe(true);
        }
    });
});

describe("finding a socket", () => {
    test("by id, by place, and the nearest one within reach", () => {
        expect(socket("c5").id).toBe("c5");
        expect(socket("z99")).toBeNull();
        expect(socket(5)).toBeNull();
        const c5 = socket("c5");
        expect(socketAt(c5.x, c5.y).id).toBe("c5");
        expect(socketAt(c5.x + 0.3, c5.y)).toBeNull();
        expect(nearestSocket(c5.x + 0.3, c5.y - 0.2, 0.6).id).toBe("c5");
        expect(nearestSocket(0.2, 0.2, 0.6)).toBeNull();
    });

    test("the arrow keys walk over the breadboard, over its gap, and on to the connectors", () => {
        expect(neighbour("c5", "right").id).toBe("d5");
        expect(neighbour("c5", "down").id).toBe("c6");
        expect(neighbour("e5", "right").id).toBe("f5");
        expect(neighbour("a1", "up")).toBeNull();
        expect(neighbour("xr1", "right")).toBeNull();
        expect(neighbour("j5", "right").group).toBe("arduino");
        expect(neighbour("a12", "left").group).toBe("arduino");
        expect(neighbour("ad13", "right").group).toBe("extension");
        expect(neighbour("ad8", "down").id).toBe("ad7"); // over the gap in the row of sockets
        // Every socket can be reached from a1 with the arrow keys.
        const seen = new Set(["a1"]);
        const queue = ["a1"];
        while (queue.length) {
            const from = queue.pop();
            for (const direction of ["left", "right", "up", "down"]) {
                const next = neighbour(from, direction);
                if (next && !seen.has(next.id)) {
                    seen.add(next.id);
                    queue.push(next.id);
                }
            }
        }
        expect(seen.size).toBe(SOCKETS.length);
    });
});
