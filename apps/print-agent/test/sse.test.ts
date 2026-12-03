import { describe, expect, it } from "vitest";
import { readSse, SseParser, type SseEvent } from "../src/sse.js";

function parseAll(chunks: string[]): SseEvent[] {
  const p = new SseParser();
  return chunks.flatMap((c) => p.feed(c));
}

describe("SseParser", () => {
  it("parses named events with JSON data", () => {
    const events = parseAll([
      'event: hello\ndata: {"agentId":"a1"}\n\n',
      'event: ping\ndata: {"t":1}\n\n',
    ]);
    expect(events).toEqual([
      { event: "hello", data: '{"agentId":"a1"}' },
      { event: "ping", data: '{"t":1}' },
    ]);
  });

  it("defaults the event type to message and joins multi-line data", () => {
    expect(parseAll(["data: a\ndata: b\ndata\n\n"])).toEqual([
      { event: "message", data: "a\nb\n" },
    ]);
  });

  it("handles CRLF and CR line endings", () => {
    expect(parseAll(["event: x\r\ndata: 1\r\n\r\nevent: y\rdata: 2\r\r"])).toEqual([
      { event: "x", data: "1" },
      { event: "y", data: "2" },
    ]);
  });

  it("handles CRLF split across chunks", () => {
    expect(parseAll(["event: x\r", "\ndata: 1\r", "\n\r", "\n"])).toEqual([
      { event: "x", data: "1" },
    ]);
  });

  it("reassembles events split at arbitrary positions", () => {
    const text =
      'event: job\ndata: {"jobId":"j1","escpos":"' + "QUJD".repeat(500) + '"}\n\n: keepalive\n\n';
    for (const size of [1, 3, 7, 64, 1000]) {
      const chunks: string[] = [];
      for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
      const events = parseAll(chunks);
      expect(events).toHaveLength(1);
      expect(events[0]!.event).toBe("job");
      expect(JSON.parse(events[0]!.data).jobId).toBe("j1");
    }
  });

  it("ignores comments, unknown fields and events without data", () => {
    expect(parseAll([": comment\nfoo: bar\nevent: empty\n\nevent: ok\ndata:x\n\n"])).toEqual([
      { event: "ok", data: "x" },
    ]);
  });

  it("strips a leading BOM and tracks id/retry", () => {
    const p = new SseParser();
    const events = p.feed("﻿id: 7\nretry: 2500\ndata: hi\n\ndata: again\n\n");
    expect(events).toEqual([
      { event: "message", data: "hi", id: "7" },
      { event: "message", data: "again", id: "7" },
    ]);
    expect(p.retryMs).toBe(2500);
  });

  it("does not dispatch an unterminated event", () => {
    expect(parseAll(["event: job\ndata: {}\n"])).toEqual([]);
  });
});

describe("readSse", () => {
  it("decodes UTF-8 split across byte chunks", async () => {
    const bytes = new TextEncoder().encode(
      'event: hello\ndata: {"restaurantName":"Señor Sushi €"}\n\n',
    );
    const idx = bytes.indexOf(0xc3); // first byte of "ñ"
    const chunks = [bytes.slice(0, idx + 1), bytes.slice(idx + 1)];
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const ch of chunks) c.enqueue(ch);
        c.close();
      },
    });
    let seen = 0;
    const events: SseEvent[] = [];
    for await (const ev of readSse(stream as unknown as AsyncIterable<Uint8Array>, () => seen++)) {
      events.push(ev);
    }
    expect(seen).toBe(2);
    expect(events).toHaveLength(1);
    expect(JSON.parse(events[0]!.data).restaurantName).toBe("Señor Sushi €");
  });
});
