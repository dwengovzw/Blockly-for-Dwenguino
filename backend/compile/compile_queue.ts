// Limits how many compiles run at the same time. The rest wait in line, up to a maximum:
// past that, a compile is refused at once instead of waiting minutes.

export class QueueFullError extends Error {
    constructor() {
        super("The compile queue is full");
    }
}

export class CompileQueue {
    private running = 0;
    private readonly waiting: Array<() => void> = [];

    constructor(readonly concurrency: number, readonly maxWaiting: number) {
        if (!(concurrency >= 1)) throw new Error("concurrency must be at least 1");
    }

    /** Runs task when a place is free. Rejects with QueueFullError when the line is full. */
    async run<T>(task: () => Promise<T>): Promise<T> {
        if (this.running >= this.concurrency) {
            if (this.waiting.length >= this.maxWaiting) {
                throw new QueueFullError();
            }
            await new Promise<void>((resolve) => this.waiting.push(resolve));
        } else {
            this.running++;
        }
        try {
            return await task();
        } finally {
            const next = this.waiting.shift();
            if (next) {
                next(); // the place goes straight to the next in line
            } else {
                this.running--;
            }
        }
    }

    get stats() {
        return { running: this.running, waiting: this.waiting.length };
    }
}
