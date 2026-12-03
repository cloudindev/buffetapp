"use client";
import { useEffect, useState } from "react";

/**
 * A ticking clock aligned with the server clock. Starts at `serverNowMs` (so SSR and hydration
 * render the same text) and then advances with the browser clock, keeping the server offset.
 */
export function useNow(serverNowMs: number, intervalMs = 1000) {
  const [state, setState] = useState({ now: serverNowMs, offset: null as number | null });
  useEffect(() => {
    const id = setInterval(() => {
      setState((s) => {
        const offset = s.offset ?? serverNowMs - Date.now();
        return { now: Date.now() + offset, offset };
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [serverNowMs, intervalMs]);
  return state.now;
}
