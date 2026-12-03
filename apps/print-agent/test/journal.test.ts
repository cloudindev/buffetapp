import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintAgent, type JobEvent } from "../src/agent.js";
import { Journal } from "../src/journal.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "bpa-journal-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("Journal", () => {
  it("persists printed ids across instances", async () => {
    const file = path.join(dir, "journal.json");
    const j = await Journal.open(file);
    expect(j.has("job1")).toBe(false);
    await j.markPrinted("job1");
    const j2 = await Journal.open(file);
    expect(j2.has("job1")).toBe(true);
    expect(j2.get("job1")!.status).toBe("PRINTED");
  });

  it("keeps only the most recent `max` entries", async () => {
    const file = path.join(dir, "journal.json");
    const j = await Journal.open(file, 3);
    for (const id of ["a", "b", "c", "d"]) await j.markPrinted(id);
    expect(j.list().map((e) => e.id)).toEqual(["b", "c", "d"]);
    const j2 = await Journal.open(file, 3);
    expect(j2.has("a")).toBe(false);
    expect(j2.size).toBe(3);
  });

  it("handles concurrent writes", async () => {
    const file = path.join(dir, "journal.json");
    const j = await Journal.open(file);
    await Promise.all(Array.from({ length: 20 }, (_, i) => j.markPrinted(`job${i}`)));
    const saved = JSON.parse(await readFile(file, "utf8")) as { entries: unknown[] };
    expect(saved.entries).toHaveLength(20);
  });

  it("recovers from a corrupt file", async () => {
    const file = path.join(dir, "journal.json");
    await writeFile(file, "{not json");
    const warn = vi.fn();
    const j = await Journal.open(file, 2000, warn);
    expect(j.size).toBe(0);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("agent idempotency", () => {
  function setup() {
    const acks: { jobId: string; body: unknown }[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const m = /\/jobs\/([^/]+)\/ack$/.exec(String(url));
      if (m) acks.push({ jobId: decodeURIComponent(m[1]!), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    const print = vi.fn(async () => {});
    return { acks, fetchMock, print };
  }

  const job: JobEvent = {
    jobId: "job-1",
    printerId: "p1",
    connection: "AGENT_NETWORK",
    host: "127.0.0.1",
    port: 9100,
    copies: 1,
    escpos: Buffer.from("hola\n").toString("base64"),
    docType: "KITCHEN_TICKET",
  };

  it("same job twice → printed once, acked twice", async () => {
    const { acks, fetchMock, print } = setup();
    const journal = await Journal.open(path.join(dir, "journal.json"));
    const agent = new PrintAgent({
      server: "http://test",
      token: "t",
      journal,
      fetch: fetchMock as unknown as typeof fetch,
      print,
    });
    await agent.enqueueJob(job);
    await agent.enqueueJob(job);
    expect(print).toHaveBeenCalledTimes(1);
    expect(acks).toEqual([
      { jobId: "job-1", body: { status: "PRINTED" } },
      { jobId: "job-1", body: { status: "PRINTED" } },
    ]);
    expect(agent.stats).toMatchObject({ printed: 1, duplicates: 1 });
  });

  it("survives a restart: journal from disk prevents reprint", async () => {
    const file = path.join(dir, "journal.json");
    const first = setup();
    const a1 = new PrintAgent({
      server: "http://test",
      token: "t",
      journal: await Journal.open(file),
      fetch: first.fetchMock as unknown as typeof fetch,
      print: first.print,
    });
    await a1.enqueueJob(job);

    const second = setup();
    const a2 = new PrintAgent({
      server: "http://test",
      token: "t",
      journal: await Journal.open(file),
      fetch: second.fetchMock as unknown as typeof fetch,
      print: second.print,
    });
    await a2.enqueueJob(job);
    expect(first.print).toHaveBeenCalledTimes(1);
    expect(second.print).not.toHaveBeenCalled();
    expect(second.acks).toHaveLength(1);
  });

  it("a re-delivery while the job is still printing is ignored", async () => {
    const { acks, fetchMock } = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const print = vi.fn(() => gate);
    const agent = new PrintAgent({
      server: "http://test",
      token: "t",
      journal: await Journal.open(path.join(dir, "journal.json")),
      fetch: fetchMock as unknown as typeof fetch,
      print,
    });
    const p1 = agent.enqueueJob(job);
    const p2 = agent.enqueueJob(job);
    release();
    await Promise.all([p1, p2]);
    expect(print).toHaveBeenCalledTimes(1);
    expect(acks).toHaveLength(1);
  });

  it("failed prints are acked FAILED and not journaled", async () => {
    const { acks, fetchMock } = setup();
    const journal = await Journal.open(path.join(dir, "journal.json"));
    const agent = new PrintAgent({
      server: "http://test",
      token: "t",
      journal,
      fetch: fetchMock as unknown as typeof fetch,
      print: async () => {
        throw new Error("Conexión rechazada");
      },
    });
    await agent.enqueueJob(job);
    expect(journal.has("job-1")).toBe(false);
    expect(acks).toEqual([
      { jobId: "job-1", body: { status: "FAILED", error: "Conexión rechazada" } },
    ]);
  });

  it("concatenates copies into a single write", async () => {
    const { fetchMock } = setup();
    const writes: Buffer[] = [];
    const agent = new PrintAgent({
      server: "http://test",
      token: "t",
      journal: await Journal.open(path.join(dir, "journal.json")),
      fetch: fetchMock as unknown as typeof fetch,
      print: async (_job, data) => {
        writes.push(data);
      },
    });
    await agent.enqueueJob({ ...job, jobId: "job-copies", copies: 3 });
    expect(writes).toHaveLength(1);
    expect(writes[0]!.toString()).toBe("hola\nhola\nhola\n");
  });
});
