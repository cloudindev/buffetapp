"use server";
import { z } from "zod";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { sessionTimeline } from "@/server/services/reports";

/** Audit timeline of a table session, for the per-waiter report drill-down. */
export async function loadSessionTimeline(input: { restaurantId: string; sessionId: string }) {
  return run(async () => {
    const d = z.object({ restaurantId: z.string().min(1), sessionId: z.string().min(1).max(64) }).parse(input);
    const r = await restaurantAction(d.restaurantId, "reports.view");
    const s = await r.rdb.tableSession.findFirst({ where: { id: d.sessionId }, select: { id: true } });
    if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND", 404);
    return sessionTimeline(r.rdb, s.id);
  });
}
