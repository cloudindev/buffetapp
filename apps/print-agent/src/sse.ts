/**
 * Server-Sent Events parser (WHATWG "event stream interpretation"), written
 * by hand so the agent needs no EventSource dependency.
 */

export interface SseEvent {
  /** Event type; "message" when the stream gives none. */
  event: string;
  data: string;
  id?: string;
}

export class SseParser {
  private buffer = "";
  private scanFrom = 0;
  private pendingCR = false;
  private started = false;
  private dataLines: string[] = [];
  private eventType = "";
  /** Last event id seen (persists across events, as in the spec). */
  lastEventId: string | undefined;
  /** Reconnection time requested by the server via `retry:`. */
  retryMs: number | undefined;

  /** Feeds decoded text; returns the events completed by this chunk. */
  feed(chunk: string): SseEvent[] {
    let text = chunk;
    if (!this.started && text.length > 0) {
      this.started = true;
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    }
    if (this.pendingCR && text.length > 0) {
      // A CR ended the previous chunk; a leading LF here belongs to that CRLF.
      if (text.charCodeAt(0) === 0x0a) text = text.slice(1);
      this.pendingCR = false;
    }
    this.buffer += text;

    const events: SseEvent[] = [];
    let start = 0;
    let i = this.scanFrom;
    while (i < this.buffer.length) {
      const c = this.buffer.charCodeAt(i);
      if (c !== 0x0a && c !== 0x0d) {
        i++;
        continue;
      }
      const line = this.buffer.slice(start, i);
      if (c === 0x0d) {
        if (i + 1 < this.buffer.length) {
          if (this.buffer.charCodeAt(i + 1) === 0x0a) i++;
        } else {
          this.pendingCR = true;
        }
      }
      i++;
      start = i;
      const ev = this.processLine(line);
      if (ev) events.push(ev);
    }
    this.buffer = this.buffer.slice(start);
    this.scanFrom = this.buffer.length;
    return events;
  }

  /** Resets per-connection state (call before parsing a new stream). */
  reset(): void {
    this.buffer = "";
    this.scanFrom = 0;
    this.pendingCR = false;
    this.started = false;
    this.dataLines = [];
    this.eventType = "";
  }

  private processLine(line: string): SseEvent | null {
    if (line === "") return this.dispatch();
    if (line.charCodeAt(0) === 0x3a /* ":" comment */) return null;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.charCodeAt(0) === 0x20) value = value.slice(1);
    switch (field) {
      case "event":
        this.eventType = value;
        break;
      case "data":
        this.dataLines.push(value);
        break;
      case "id":
        if (!value.includes("\0")) this.lastEventId = value;
        break;
      case "retry":
        if (/^\d+$/.test(value)) this.retryMs = Number(value);
        break;
      default:
        break;
    }
    return null;
  }

  private dispatch(): SseEvent | null {
    if (this.dataLines.length === 0) {
      this.eventType = "";
      return null;
    }
    const ev: SseEvent = { event: this.eventType || "message", data: this.dataLines.join("\n") };
    if (this.lastEventId !== undefined) ev.id = this.lastEventId;
    this.dataLines = [];
    this.eventType = "";
    return ev;
  }
}

/**
 * Reads an SSE byte stream (e.g. `fetch(...).body`) and yields events.
 * `onChunk` is called for every received chunk (used as an idle watchdog).
 */
export async function* readSse(
  body: AsyncIterable<Uint8Array>,
  onChunk?: () => void,
): AsyncGenerator<SseEvent> {
  const decoder = new TextDecoder("utf-8");
  const parser = new SseParser();
  for await (const chunk of body) {
    onChunk?.();
    yield* parser.feed(decoder.decode(chunk, { stream: true }));
  }
  yield* parser.feed(decoder.decode());
}
