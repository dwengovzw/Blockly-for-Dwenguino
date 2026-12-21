/**
 * The USB serial port of a board in the browser (Web Serial: Chrome and Edge), as the Transport
 * of board_link.ts (A18.4). The browser lets the user choose the port once; after that the page
 * may open it without asking. Only ports with the USB ids of a board that runs MicroPython are
 * offered, so a board with a C++ program on it is never opened or reset from here.
 */
import type { Transport } from "./board_link";

export interface UsbId {
    vendorId: number;
    productId: number;
}

/** Why no port was opened: none chosen (or none there), or the port is in use elsewhere. */
export class PortError extends Error {
    readonly kind: "none-chosen" | "busy";

    constructor(kind: "none-chosen" | "busy") {
        super(kind);
        this.kind = kind;
    }
}

function matches(port: SerialPort, ids: readonly UsbId[]): boolean {
    const info = port.getInfo();
    return ids.some((id) => info.usbVendorId === id.vendorId && info.usbProductId === id.productId);
}

/** Opens the board's port; the browser asks the user which one when the page knows none (or several). */
export async function openBoardPort(serial: Serial, ids: readonly UsbId[]): Promise<Transport> {
    const known = (await serial.getPorts()).filter((port) => matches(port, ids));
    let port: SerialPort;
    if (known.length === 1) {
        port = known[0];
    } else {
        try {
            port = await serial.requestPort({ filters: ids.map((id) => ({ usbVendorId: id.vendorId, usbProductId: id.productId })) });
        } catch {
            throw new PortError("none-chosen"); // the user closed the list, or it was empty
        }
    }
    try {
        await port.open({ baudRate: 115200 });
    } catch {
        throw new PortError("busy"); // open in another tab or program
    }
    return serialTransport(port);
}

function serialTransport(port: SerialPort): Transport {
    const reader = port.readable!.getReader();
    const writer = port.writable!.getWriter();
    let closing = false;
    const transport: Transport = {
        onData: null,
        onClosed: null,
        write: (data) => writer.write(data),
        async close() {
            closing = true;
            await reader.cancel().catch(() => undefined);
            await writer.close().catch(() => undefined);
            await port.close().catch(() => undefined);
        },
    };
    void (async () => {
        try {
            for (;;) {
                const { value, done } = await reader.read();
                if (done) {
                    break;
                }
                if (value) {
                    transport.onData?.(value);
                }
            }
        } catch {
            // the cable is pulled
        }
        reader.releaseLock();
        if (!closing) {
            closing = true;
            writer.releaseLock();
            await port.close().catch(() => undefined);
            transport.onClosed?.();
        }
    })();
    return transport;
}
