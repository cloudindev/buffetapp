#!/usr/bin/env node
/**
 * Fake raw (port 9100) printer for local and E2E testing.
 *
 *   node dist/fake-printer.js [--port 9100] [--host 0.0.0.0] [--out ./fake-printer-out]
 *
 * Each connection is one job: bytes are collected until the client closes the
 * socket, saved to `<out>/<timestamp>-<n>.bin` and a text preview is logged.
 */
import { mkdir, writeFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { previewEscPos } from "./escpos.js";

export interface FakePrinterJob {
  index: number;
  bytes: Buffer;
  preview: string;
  file?: string;
  receivedAt: Date;
  remote: string;
}

export interface FakePrinterOptions {
  port?: number;
  host?: string;
  /** Directory for .bin files; null disables writing. */
  outDir?: string | null;
  log?: (msg: string) => void;
  onJob?: (job: FakePrinterJob) => void;
}

export interface FakePrinter {
  port: number;
  jobs: FakePrinterJob[];
  /** Resolves when at least `n` jobs were received (rejects after timeout). */
  waitForJobs(n: number, timeoutMs?: number): Promise<FakePrinterJob[]>;
  close(): Promise<void>;
}

export async function startFakePrinter(opts: FakePrinterOptions = {}): Promise<FakePrinter> {
  const jobs: FakePrinterJob[] = [];
  const waiters: (() => void)[] = [];
  const sockets = new Set<net.Socket>();
  const outDir = opts.outDir === undefined ? null : opts.outDir;
  if (outDir) await mkdir(outDir, { recursive: true });

  const server = net.createServer((socket) => {
    sockets.add(socket);
    const chunks: Buffer[] = [];
    const remote = `${socket.remoteAddress ?? "?"}:${socket.remotePort ?? "?"}`;
    socket.on("data", (c: Buffer) => chunks.push(c));
    socket.on("error", () => {});
    socket.on("end", () => socket.end());
    socket.on("close", () => {
      sockets.delete(socket);
      const bytes = Buffer.concat(chunks);
      if (bytes.length === 0) return; // probe / port scan
      void (async () => {
        const index = jobs.length + 1;
        const receivedAt = new Date();
        const job: FakePrinterJob = {
          index,
          bytes,
          preview: previewEscPos(bytes),
          receivedAt,
          remote,
        };
        jobs.push(job);
        if (outDir) {
          const stamp = receivedAt.toISOString().replace(/[:.]/g, "-");
          job.file = path.join(outDir, `${stamp}-${index}.bin`);
          await writeFile(job.file, bytes).catch(() => {});
        }
        opts.log?.(
          `Trabajo #${index} de ${remote}: ${bytes.length} bytes${job.file ? ` → ${job.file}` : ""}\n` +
            job.preview
              .split("\n")
              .map((l) => `  | ${l}`)
              .join("\n"),
        );
        opts.onJob?.(job);
        waiters.splice(0).forEach((w) => w());
      })();
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 9100, opts.host ?? "0.0.0.0", () => resolve());
  });
  const port = (server.address() as net.AddressInfo).port;

  return {
    port,
    jobs,
    waitForJobs(n, timeoutMs = 10_000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Fake printer: ${jobs.length}/${n} jobs after ${timeoutMs} ms`)),
          timeoutMs,
        );
        const check = () => {
          if (jobs.length >= n) {
            clearTimeout(timer);
            resolve(jobs);
          } else waiters.push(check);
        };
        check();
      });
    },
    close() {
      for (const s of sockets) s.destroy();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

export async function fakePrinterMain(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: "string", default: "9100" },
      host: { type: "string", default: "0.0.0.0" },
      out: { type: "string", default: "fake-printer-out" },
    },
  });
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error(`Puerto no válido: ${values.port}`);
  const printer = await startFakePrinter({
    port,
    host: values.host,
    outDir: path.resolve(values.out!),
    log: (m) => console.log(m),
  });
  console.log(
    `Impresora falsa escuchando en ${values.host}:${printer.port} (salida: ${path.resolve(values.out!)})`,
  );
  const shutdown = () => void printer.close().then(() => process.exit(0));
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  fakePrinterMain(process.argv.slice(2)).catch((err: unknown) => {
    console.error((err as Error).message);
    process.exit(1);
  });
}
