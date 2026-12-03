import "server-only";
import { EventEmitter } from "node:events";
import { redisPub, newSubscriber } from "./redis";
import type { Channel, RealtimeEnvelope, RealtimeEvent } from "@/realtime/events";

/**
 * Realtime bus: Redis pub/sub fan-out to every app instance; each instance keeps a single
 * subscriber connection and dispatches messages to in-process listeners (SSE streams).
 */
const PREFIX = "rt:";

type Bus = { emitter: EventEmitter; subscribed: Map<string, number>; sub: ReturnType<typeof newSubscriber> | null };
const g = globalThis as unknown as { __rtBus?: Bus };

function bus(): Bus {
  if (g.__rtBus) return g.__rtBus;
  const b: Bus = { emitter: new EventEmitter(), subscribed: new Map(), sub: null };
  b.emitter.setMaxListeners(0);
  g.__rtBus = b;
  return b;
}

function subscriber() {
  const b = bus();
  if (!b.sub) {
    b.sub = newSubscriber();
    b.sub.on("message", (redisChannel: string, message: string) => {
      const channel = redisChannel.slice(PREFIX.length);
      try {
        b.emitter.emit(channel, JSON.parse(message) as RealtimeEnvelope);
      } catch {
        /* ignore malformed */
      }
    });
    // Re-subscribe after reconnects
    b.sub.on("ready", () => {
      const chans = [...b.subscribed.keys()].map((c) => PREFIX + c);
      if (chans.length) b.sub!.subscribe(...chans).catch(() => {});
    });
  }
  return b.sub;
}

let seq = 0;
export async function publish(channel: Channel, event: RealtimeEvent) {
  const env: RealtimeEnvelope = { channel, event, id: `${Date.now().toString(36)}-${(seq++).toString(36)}`, ts: Date.now() };
  await redisPub.publish(PREFIX + channel, JSON.stringify(env));
}

/** Publishes several events; never throws (realtime is best-effort, clients resync on reconnect). */
export async function publishMany(items: [Channel, RealtimeEvent][]) {
  await Promise.all(items.map(([c, e]) => publish(c, e).catch((err) => console.error("[realtime]", err.message))));
}

export function subscribe(channels: string[], listener: (env: RealtimeEnvelope) => void): () => void {
  const b = bus();
  const sub = subscriber();
  const toSub: string[] = [];
  for (const c of channels) {
    const n = b.subscribed.get(c) ?? 0;
    if (n === 0) toSub.push(PREFIX + c);
    b.subscribed.set(c, n + 1);
    b.emitter.on(c, listener);
  }
  if (toSub.length) sub.subscribe(...toSub).catch((e) => console.error("[realtime] subscribe", e.message));
  return () => {
    const toUnsub: string[] = [];
    for (const c of channels) {
      b.emitter.off(c, listener);
      const n = (b.subscribed.get(c) ?? 1) - 1;
      if (n <= 0) {
        b.subscribed.delete(c);
        toUnsub.push(PREFIX + c);
      } else b.subscribed.set(c, n);
    }
    if (toUnsub.length) sub.unsubscribe(...toUnsub).catch(() => {});
  };
}

/** Builds an SSE Response streaming the given channels with heartbeats. */
export function sseResponse(channels: string[], req: Request, opts: { onClose?: () => void; heartbeatMs?: number } = {}) {
  const encoder = new TextEncoder();
  let cleanup: () => void = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (event: string, data: unknown, id?: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${id ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };
      const unsub = subscribe(channels, (env) => send("message", env, env.id));
      const hb = setInterval(() => send("ping", { type: "ping", t: Date.now() }), opts.heartbeatMs ?? 15_000);
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(hb);
        unsub();
        opts.onClose?.();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      cleanup = close;
      controller.enqueue(encoder.encode(`retry: 2000\n\n`));
      send("hello", { type: "hello", channels, serverTime: new Date().toISOString() });
      req.signal.addEventListener("abort", close);
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
