"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useRealtime } from "@/realtime/use-realtime";

/** Backoffice-wide live notifications (printer problems, bills, waiter calls). */
export function LiveAlerts({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  useRealtime([`restaurant:${restaurantId}`], (e) => {
    if (e.type === "print.alert") toast.warning(e.message, { id: `print-${e.printerId}` });
    if (e.type === "printer.status" && e.online && e.pending === 0) toast.dismiss(`print-${e.printerId}`);
    if (e.type === "bill.requested") toast(`Mesa ${e.tableCode} pide la cuenta`);
    if (e.type === "product.updated" || e.type === "session.opened" || e.type === "session.closed") router.refresh();
  });
  return null;
}
