import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface JournalEntry {
  id: string;
  status: "PRINTED";
  /** ISO timestamp of the successful print. */
  at: string;
}

interface JournalFile {
  version: 1;
  entries: JournalEntry[];
}

/**
 * Persistent record of printed job ids (most recent `max`, default 2000).
 *
 * A job id present here was physically sent to the printer, so it must never
 * be printed again — a re-delivered job only gets its ACK re-sent.
 */
export class Journal {
  private entries = new Map<string, JournalEntry>();
  private writeChain: Promise<void> = Promise.resolve();

  private constructor(
    readonly file: string,
    readonly max: number,
  ) {}

  /** Loads the journal; a corrupt file is moved aside and a fresh journal started. */
  static async open(
    file: string,
    max = 2000,
    onWarn?: (msg: string) => void,
  ): Promise<Journal> {
    const journal = new Journal(file, max);
    let raw: string | null = null;
    try {
      raw = await readFile(file, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as JournalFile;
        for (const e of parsed.entries ?? []) {
          if (e && typeof e.id === "string") journal.entries.set(e.id, e);
        }
      } catch {
        const aside = `${file}.corrupt-${Date.now()}`;
        await rename(file, aside).catch(() => {});
        onWarn?.(`Diario de impresión corrupto; movido a ${aside} y reiniciado.`);
      }
    }
    return journal;
  }

  get size(): number {
    return this.entries.size;
  }

  has(jobId: string): boolean {
    return this.entries.has(jobId);
  }

  get(jobId: string): JournalEntry | undefined {
    return this.entries.get(jobId);
  }

  /** Entries ordered from oldest to newest. */
  list(): JournalEntry[] {
    return [...this.entries.values()];
  }

  /** Records a successful print and persists it before returning. */
  async markPrinted(jobId: string, at: Date = new Date()): Promise<void> {
    this.entries.delete(jobId);
    this.entries.set(jobId, { id: jobId, status: "PRINTED", at: at.toISOString() });
    while (this.entries.size > this.max) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    await this.persist();
  }

  /** Serialised atomic write (tmp file + rename). */
  private persist(): Promise<void> {
    const snapshot: JournalFile = { version: 1, entries: this.list() };
    const run = async () => {
      await mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
      const tmp = `${this.file}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(snapshot), { mode: 0o600 });
      await rename(tmp, this.file);
    };
    const next = this.writeChain.then(run, run);
    this.writeChain = next.catch(() => {});
    return next;
  }
}
