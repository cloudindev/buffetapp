"use client";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { guestCart, guestSendRound } from "@/server/actions/guest";
import type { ActionResult } from "@/lib/actions";

type CartOp = Parameters<typeof guestCart>[1];
export type OutboxOp = { kind: "cart"; op: CartOp } | { kind: "send" };
type Entry = OutboxOp & { id: string; at: number };

const key = (sessionId: string) => `buffetapp:outbox:${sessionId}`;
const read = (sessionId: string): Entry[] => {
  try {
    return JSON.parse(localStorage.getItem(key(sessionId)) ?? "[]") as Entry[];
  } catch {
    return [];
  }
};
const write = (sessionId: string, list: Entry[]) => localStorage.setItem(key(sessionId), JSON.stringify(list));

/**
 * Offline retry queue (kiosk): if a server action can't reach the server (network error, not a
 * business error), the operation is stored in localStorage and replayed in order when the
 * connection returns. Business errors (e.g. round limit) are reported, never retried.
 */
export function useOutbox(sessionId: string, enabled: boolean, onFlushed: () => void) {
  const flushing = useRef(false);

  const exec = useCallback((e: OutboxOp) => (e.kind === "cart" ? guestCart(sessionId, e.op) : guestSendRound({ sessionId })), [sessionId]);

  const flush = useCallback(async () => {
    if (!enabled || flushing.current || !navigator.onLine) return;
    const list = read(sessionId);
    if (!list.length) return;
    flushing.current = true;
    try {
      while (true) {
        const [head, ...rest] = read(sessionId);
        if (!head) break;
        let res: ActionResult<unknown>;
        try {
          res = await exec(head);
        } catch {
          break; // still offline
        }
        write(sessionId, rest);
        if (!res.ok) toast.error(res.error);
      }
      onFlushed();
    } finally {
      flushing.current = false;
    }
  }, [enabled, sessionId, exec, onFlushed]);

  useEffect(() => {
    if (!enabled) return;
    flush();
    window.addEventListener("online", flush);
    const i = setInterval(flush, 15_000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(i);
    };
  }, [enabled, flush]);

  const run = useCallback(
    async <T,>(op: OutboxOp, fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T> | "queued"> => {
      // Keep order: if something is already queued, queue behind it.
      if (enabled && read(sessionId).length) {
        write(sessionId, [...read(sessionId), { ...op, id: crypto.randomUUID(), at: Date.now() }]);
        flush();
        return "queued";
      }
      try {
        return await fn();
      } catch (e) {
        if (!enabled) return { ok: false, error: e instanceof Error ? e.message : "Error de conexión" };
        write(sessionId, [...read(sessionId), { ...op, id: crypto.randomUUID(), at: Date.now() }]);
        return "queued";
      }
    },
    [enabled, sessionId, flush],
  );

  return { run, flush };
}
