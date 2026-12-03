"use server";
import { z } from "zod";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, requireStaff } from "@/server/context";
import { now } from "@/server/clock";
import { kdsBoard, setItemsStatus } from "@/server/services/orders";

export type KdsOrder = Awaited<ReturnType<typeof kdsBoard>>[number];

const stationId = z.string().min(1).max(64).nullable();

/**
 * Board for a station (null = all). Orders whose visible items are all served/cancelled are
 * dropped (they may still be open because of other stations' dishes).
 */
export async function loadKdsBoard(input: { stationId: string | null }) {
  return run(async () => {
    const st = stationId.parse(input.stationId);
    const s = await requireStaff("kds");
    if (st) {
      const ok = await prisma.kdsStation.findFirst({ where: { id: st, restaurantId: s.restaurant.id }, select: { id: true } });
      if (!ok) throw new AppError("Estación no encontrada", "NOT_FOUND", 404);
    }
    const [orders, t] = await Promise.all([kdsBoard(s.restaurant.id, st), now()]);
    return {
      serverNow: t.toISOString(),
      orders: orders.filter((o) => o.items.some((i) => i.status !== "SERVED" && i.status !== "CANCELLED")),
    };
  });
}

const statusInput = z.object({
  itemIds: z.array(z.string().min(1).max(64)).min(1).max(500),
  status: z.enum(["PENDING", "PREPARING", "READY", "SERVED"]),
});

export async function setKdsItemsStatus(input: z.input<typeof statusInput>) {
  return run(async () => {
    const d = statusInput.parse(input);
    const s = await requireStaff("kds");
    await setItemsStatus(s.ctx, d.itemIds, d.status);
  });
}

/** Keeps the kitchen PIN session alive (kitchen screens stay logged in all service). */
export async function kdsKeepAlive() {
  return run(async () => {
    const s = await requireStaff("kds");
    return { name: s.staff.name };
  });
}
