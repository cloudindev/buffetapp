"use client";
import { useEffect, useRef, useState } from "react";
import type { RealtimeEnvelope, RealtimeEvent } from "./events";

export type RealtimeStatus = "connecting" | "open" | "reconnecting";

/**
 * Subscribes to SSE channels. On every (re)connection the server sends `hello`, and we call
 * `onSync` so the UI refetches full state (heartbeat + reconnect + resync pattern).
 */
export function useRealtime(
  channels: (string | null | undefined | false)[],
  onEvent: (e: RealtimeEvent, env: RealtimeEnvelope) => void,
  opts: { onSync?: () => void; enabled?: boolean } = {},
) {
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  const onEventRef = useRef(onEvent);
  const onSyncRef = useRef(opts.onSync);
  useEffect(() => {
    onEventRef.current = onEvent;
    onSyncRef.current = opts.onSync;
  });
  const list = channels.filter((c): c is string => !!c);
  const key = list.join("|");
  const enabled = opts.enabled !== false && list.length > 0;

  useEffect(() => {
    if (!enabled) return;
    let es: EventSource | null = null;
    let lastBeat = Date.now();
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    const url = `/api/realtime?${key.split("|").map((c) => `ch=${encodeURIComponent(c)}`).join("&")}`;

    const connect = () => {
      if (closed) return;
      es?.close();
      es = new EventSource(url);
      es.addEventListener("hello", () => {
        lastBeat = Date.now();
        retry = 0;
        setStatus("open");
        onSyncRef.current?.();
      });
      es.addEventListener("ping", () => {
        lastBeat = Date.now();
      });
      es.addEventListener("message", (m) => {
        lastBeat = Date.now();
        try {
          const env = JSON.parse((m as MessageEvent).data) as RealtimeEnvelope;
          onEventRef.current(env.event, env);
        } catch {
          /* ignore */
        }
      });
      es.onerror = () => {
        setStatus("reconnecting");
        if (es?.readyState === EventSource.CLOSED) scheduleReconnect();
      };
    };
    const scheduleReconnect = () => {
      if (closed || timer) return;
      const delay = Math.min(15_000, 1000 * 2 ** retry++) + Math.random() * 500;
      timer = setTimeout(() => {
        timer = null;
        connect();
      }, delay);
    };
    const watchdog = setInterval(() => {
      if (Date.now() - lastBeat > 40_000) {
        setStatus("reconnecting");
        lastBeat = Date.now();
        connect();
      }
    }, 10_000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastBeat > 20_000) connect();
    };
    const onOnline = () => connect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    connect();
    return () => {
      closed = true;
      clearInterval(watchdog);
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      es?.close();
    };
  }, [key, enabled]);

  return status;
}
