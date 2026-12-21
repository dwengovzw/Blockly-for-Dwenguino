// A made-up navigator.serial with one board with MicroPython behind it, for the smoke test of
// the upload (A18.4). The function is put in the page as text, with makeFakeBoard
// (fake_board.js) as its argument: page.evaluateOnNewDocument(`(${installFakeSerial})(${makeFakeBoard}, {})`).
// The page then has window.__fakeSerial: the board, the filters the page asked a port with,
// unplug() and plug().
export function installFakeSerial(makeFakeBoard, options) {
    const board = makeFakeBoard(options);
    let present = true;
    let granted = false;
    let controller = null;
    let open = false;
    const port = {
        getInfo: () => ({ usbVendorId: 0x303a, usbProductId: 0x844a }),
        async open() {
            if (open) {
                throw new DOMException("The port is already open.", "InvalidStateError");
            }
            open = true;
            port.readable = new ReadableStream({ start(c) { controller = c; } });
            port.writable = new WritableStream({ write(chunk) { board.receive(chunk); } });
        },
        async close() {
            open = false;
            controller = null;
        },
    };
    board.onSend = (data) => setTimeout(() => controller?.enqueue(data), 0);
    const state = {
        board,
        requested: [],
        isOpen: () => open,
        unplug() {
            present = false;
            granted = false;
            try { controller?.error(new DOMException("The device has been lost.", "NetworkError")); } catch { /* closed already */ }
            controller = null;
        },
        plug() { present = true; },
    };
    const serial = {
        addEventListener() {}, // the page listens for boards that come and go
        removeEventListener() {},
        getPorts: async () => (present && granted ? [port] : []),
        async requestPort(request) {
            state.requested.push(request?.filters ?? null);
            if (!present) {
                throw new DOMException("No port selected by the user.", "NotFoundError");
            }
            granted = true;
            return port;
        },
    };
    Object.defineProperty(navigator, "serial", { value: serial, configurable: true });
    window.__fakeSerial = state;
}
