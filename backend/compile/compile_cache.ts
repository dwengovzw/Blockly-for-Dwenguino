// Compiled programs by content: the same program for the same board is compiled once. In a
// class, many pupils send exactly the same program (an example, or the step the teacher
// shows), so this saves most of the compiles.
//
// The files are kept in a folder on disk, the index in memory. When the folder grows past
// maxBytes, the least recently used programs are removed. The folder is emptied when the
// process starts, so a new toolchain (a new image) never serves programs from the old one.

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { logger } from "../utils/logger.js";

export interface CachedProgram {
    file: Buffer;
    filename: string;
}

export class CompileCache {
    /** Key → size and file name. A Map keeps insertion order: the first entry is the oldest used. */
    private readonly index = new Map<string, { size: number; filename: string }>();
    private totalBytes = 0;
    private ready: Promise<void> | null = null;

    constructor(readonly dir: string, readonly maxBytes: number) {}

    static key(board: string, code: string): string {
        return crypto.createHash("sha256").update(board).update("\0").update(code).digest("hex");
    }

    private init(): Promise<void> {
        this.ready ??= (async () => {
            await fs.promises.rm(this.dir, { recursive: true, force: true });
            await fs.promises.mkdir(this.dir, { recursive: true });
        })();
        return this.ready;
    }

    async get(key: string): Promise<CachedProgram | null> {
        const entry = this.index.get(key);
        if (!entry) return null;
        try {
            const file = await fs.promises.readFile(path.join(this.dir, key));
            // Used now: move to the end of the line.
            this.index.delete(key);
            this.index.set(key, entry);
            return { file, filename: entry.filename };
        } catch (error) {
            logger.warn("A cached program could not be read", error);
            this.forget(key);
            return null;
        }
    }

    async put(key: string, program: CachedProgram): Promise<void> {
        if (program.file.length > this.maxBytes || this.index.has(key)) return;
        try {
            await this.init();
            // Write under a temporary name first, so a half-written file is never served.
            const temporary = path.join(this.dir, key + ".tmp-" + crypto.randomBytes(4).toString("hex"));
            await fs.promises.writeFile(temporary, program.file);
            await fs.promises.rename(temporary, path.join(this.dir, key));
            if (this.index.has(key)) return; // stored at the same time by another compile
            this.index.set(key, { size: program.file.length, filename: program.filename });
            this.totalBytes += program.file.length;
            while (this.totalBytes > this.maxBytes) {
                const oldest = this.index.keys().next().value as string;
                this.forget(oldest);
            }
        } catch (error) {
            logger.warn("A compiled program could not be cached", error);
        }
    }

    private forget(key: string) {
        const entry = this.index.get(key);
        if (!entry) return;
        this.index.delete(key);
        this.totalBytes -= entry.size;
        fs.promises.rm(path.join(this.dir, key), { force: true }).catch(() => undefined);
    }

    get stats() {
        return { programs: this.index.size, bytes: this.totalBytes };
    }
}
