/**
 * End-to-end: mock buffetapp.es (SSE + JSON endpoints) → PrintAgent → fake
 * TCP printer. Verifies jobs print exactly once despite server re-deliveries
 * and lost ACKs.
 */
import http from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PrintAgent } from "../src/agent.js";
import { buildTestTicket, previewEscPos } from "../src/escpos.js";
import { startFakePrinter, type FakePrinter } from "../src/fake-printer.js";
import { Journal } from "../src/journal.js";
import { sendToNetwork } from "../src/printers.js";

const TOKEN = "secret-token";

interface MockServerState {
  connections: number;
  acks: { jobId: string; status: string; error?: string }[];
  heartbeats: unknown[];
  discoveries: unknown[];
  unauthorized: number;
}

interface MockServer {
  url: string;
  state: MockServerState;
  close(): Promise<void>;
}

type StreamHandler = (
  conn: number,
  send: (event: string, data: unknown) => void,
  res: http.ServerResponse,
  state: MockServerState,
) => void;

/** Minimal implementation of the print-agent protocol. */
async function startMockServer(
  onStream: StreamHandler,
  onAck?: (jobId: string, n: number) => number,
): Promise<MockServer> {
  const state: MockServerState = {
    connections: 0,
    acks: [],
    heartbeats: [],
    discoveries: [],
    unauthorized: 0,
  };
  const open = new Set<http.ServerResponse>();
  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      state.unauthorized++;
      res.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthorized"}');
      return;
    }
    const url = req.url ?? "";
    if (req.method === "GET" && url === "/api/print-agent/stream") {
      state.connections++;
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      open.add(res);
      res.on("close", () => open.delete(res));
      const send = (event: string, data: unknown) => {
        if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      onStream(state.connections, send, res, state);
      return;
    }
    let body = "";
    req.on("data", (c: Buffer) => (body += c.toString()));
    req.on("end", () => {
      const json = body ? (JSON.parse(body) as Record<string, unknown>) : {};
      const ack = /^\/api\/print-agent\/jobs\/([^/]+)\/ack$/.exec(url);
      if (req.method === "POST" && ack) {
        const jobId = decodeURIComponent(ack[1]!);
        const n = state.acks.filter((a) => a.jobId === jobId).length + 1;
        state.acks.push({
          jobId,
          status: String(json.status),
          error: json.error as string | undefined,
        });
        const status = onAck?.(jobId, n) ?? 200;
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(status === 200 ? '{"ok":true}' : '{"error":"boom"}');
        return;
      }
      if (req.method === "POST" && url === "/api/print-agent/heartbeat") {
        state.heartbeats.push(json);
        res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
        return;
      }
      if (req.method === "POST" && url === "/api/print-agent/discovery") {
        state.discoveries.push(json);
        res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
        return;
      }
      res.writeHead(404).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as net.AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    state,
    close: () =>
      new Promise((r) => {
        for (const res of open) res.destroy();
        server.closeAllConnections();
        server.close(() => r());
      }),
  };
}

async function waitFor(cond: () => boolean, timeoutMs = 10_000, what = "condition"): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`Timeout waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address() as net.AddressInfo;
  await new Promise((r) => srv.close(r));
  return port;
}

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

async function setup(onStream: StreamHandler, onAck?: (jobId: string, n: number) => number) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bpa-e2e-"));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  const printer: FakePrinter = await startFakePrinter({
    port: 0,
    host: "127.0.0.1",
    outDir: path.join(dir, "out"),
  });
  cleanups.push(() => printer.close());
  const server = await startMockServer(onStream, onAck);
  cleanups.push(() => server.close());
  const journal = await Journal.open(path.join(dir, "journal.json"));
  return { dir, printer, server, journal };
}

function startAgent(
  server: MockServer,
  journal: Journal,
  extra: Partial<ConstructorParameters<typeof PrintAgent>[0]> = {},
) {
  const agent = new PrintAgent({
    server: server.url,
    token: TOKEN,
    journal,
    backoff: { baseMs: 20, maxMs: 100 },
    ackRetryBaseMs: 20,
    heartbeatMs: 100,
    idleTimeoutMs: 2000,
    ...extra,
  });
  const running = agent.run();
  cleanups.push(async () => {
    agent.stop();
    await running;
  });
  return { agent, running };
}

describe("print agent end-to-end", () => {
  it("prints a job exactly once despite duplicates, a lost ACK and re-delivery on reconnect", async () => {
    const ticket = buildTestTicket({
      host: "cocina",
      port: 9100,
      paperWidth: 58,
      date: new Date(0),
    });
    let printerPort = 0;
    const job = () => ({
      jobId: "job-A",
      printerId: "printer-1",
      connection: "AGENT_NETWORK",
      host: "127.0.0.1",
      port: printerPort,
      copies: 2,
      escpos: ticket.toString("base64"),
      docType: "KITCHEN_TICKET",
    });

    const ctx = await setup(
      (conn, send, res, state) => {
        send("hello", { agentId: "agent-1", restaurantName: "Sushi Kaze" });
        // Server re-sends every still-pending job on each (re)connect; the
        // first connection additionally delivers it twice.
        send("job", job());
        if (conn === 1) {
          send("job", job());
          // Drop the stream once the agent has tried to ACK → forces a reconnect.
          const t = setInterval(() => {
            if (state.acks.length > 0) {
              clearInterval(t);
              res.end();
            }
          }, 10);
          res.on("close", () => clearInterval(t));
        }
      },
      // The first ACK is "lost" (HTTP 500); the agent must retry it.
      (_jobId, n) => (n === 1 ? 500 : 200),
    );
    printerPort = ctx.printer.port;

    startAgent(ctx.server, ctx.journal);

    await waitFor(() => ctx.server.state.connections >= 2, 10_000, "reconnect");
    await waitFor(
      () => ctx.server.state.acks.filter((a) => a.status === "PRINTED").length >= 3,
      10_000,
      "3 acks (failed delivery, retry, re-ack after re-delivery)",
    );
    // Give any (incorrect) duplicate print a chance to arrive.
    await new Promise((r) => setTimeout(r, 300));

    expect(ctx.printer.jobs).toHaveLength(1);
    const printed = ctx.printer.jobs[0]!;
    expect(printed.bytes.equals(Buffer.concat([ticket, ticket]))).toBe(true);
    expect(printed.preview).toContain("PRUEBA");
    expect(printed.preview).toContain("Acentos: á é í ó ú ü Ñ ñ");
    expect(printed.preview).toContain("26,90 €");
    expect(printed.file).toMatch(/-1\.bin$/);
    expect(ctx.server.state.acks.every((a) => a.jobId === "job-A" && a.status === "PRINTED")).toBe(
      true,
    );
    expect(ctx.journal.has("job-A")).toBe(true);
    expect(ctx.server.state.heartbeats.length).toBeGreaterThan(0);
    expect(ctx.server.state.heartbeats[0]).toMatchObject({
      version: expect.any(String),
      hostInfo: expect.any(Object),
    });
  });

  it("acks FAILED with a readable error when the printer is unreachable", async () => {
    const deadPort = await freePort();
    const ctx = await setup((_conn, send) => {
      send("hello", { agentId: "agent-1", restaurantName: "Sushi Kaze" });
      send("job", {
        jobId: "job-dead",
        printerId: "p2",
        connection: "AGENT_NETWORK",
        host: "127.0.0.1",
        port: deadPort,
        copies: 1,
        escpos: Buffer.from("x\n").toString("base64"),
        docType: "BILL",
      });
    });
    startAgent(ctx.server, ctx.journal);
    await waitFor(() => ctx.server.state.acks.length >= 1, 10_000, "FAILED ack");
    const ack = ctx.server.state.acks[0]!;
    expect(ack).toMatchObject({ jobId: "job-dead", status: "FAILED" });
    expect(ack.error).toContain("rechazada");
    expect(ctx.journal.has("job-dead")).toBe(false);
  });

  it("runs discovery on request and posts results", async () => {
    const ctx = await setup((_conn, send) => {
      send("hello", { agentId: "agent-1", restaurantName: "Sushi Kaze" });
      send("discover", {});
    });
    startAgent(ctx.server, ctx.journal, {
      discover: async () => [
        { host: "192.168.1.50", port: 9100, name: "EPSON TM-T20III", source: "mdns" },
      ],
    });
    await waitFor(() => ctx.server.state.discoveries.length >= 1, 10_000, "discovery POST");
    expect(ctx.server.state.discoveries[0]).toEqual({
      printers: [{ host: "192.168.1.50", port: 9100, name: "EPSON TM-T20III", source: "mdns" }],
    });
  });

  it("reconnects when the stream goes silent", async () => {
    const ctx = await setup((_conn, send) => {
      send("hello", { agentId: "agent-1", restaurantName: "Sushi Kaze" });
      // ...and then nothing: no pings.
    });
    startAgent(ctx.server, ctx.journal, { idleTimeoutMs: 200 });
    await waitFor(() => ctx.server.state.connections >= 3, 10_000, "idle reconnects");
  });

  it("keeps retrying with a revoked token", async () => {
    const ctx = await setup(() => {});
    startAgent({ ...ctx.server }, ctx.journal, { token: "wrong" });
    await waitFor(() => ctx.server.state.unauthorized >= 2, 10_000, "retries after 401");
  });
});

describe("sendToNetwork", () => {
  it("delivers bytes to a raw TCP printer", async () => {
    const printer = await startFakePrinter({ port: 0, host: "127.0.0.1" });
    cleanups.push(() => printer.close());
    const data = buildTestTicket({ host: "x", port: 1 });
    await sendToNetwork("127.0.0.1", printer.port, data);
    const [job] = await printer.waitForJobs(1);
    expect(job!.bytes.equals(data)).toBe(true);
    expect(previewEscPos(data)).toContain("--------- corte ---------");
  });

  it("succeeds even if the printer never closes its side", async () => {
    const received: Buffer[] = [];
    const sockets: net.Socket[] = [];
    const srv = net.createServer({ allowHalfOpen: true }, (s) => {
      sockets.push(s);
      s.on("data", (c: Buffer) => received.push(c));
      s.on("error", () => {});
      // never call s.end()
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    cleanups.push(
      () =>
        new Promise((r) => {
          sockets.forEach((s) => s.destroy());
          srv.close(() => r());
        }),
    );
    const { port } = srv.address() as net.AddressInfo;
    await sendToNetwork("127.0.0.1", port, Buffer.from("hola"), 2000, 100);
    await waitFor(() => Buffer.concat(received).toString() === "hola", 2000, "bytes");
  });
});
