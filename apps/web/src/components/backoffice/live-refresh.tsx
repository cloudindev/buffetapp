"use client";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useRealtime } from "@/realtime/use-realtime";

/** Re-renders the current server page (debounced) when restaurant events arrive. */
export function LiveRefresh({ restaurantId, types }: { restaurantId: string; types?: string[] }) {
  const router = useRouter();
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useRealtime([`restaurant:${restaurantId}`], (e) => {
    if (e.type === "ping" || e.type === "hello") return;
    if (types && !types.includes(e.type)) return;
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => router.refresh(), 600);
  });
  return null;
}
