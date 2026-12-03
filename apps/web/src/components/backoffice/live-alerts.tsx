"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { useRealtime } from "@/realtime/use-realtime";

/** Backoffice-wide live notifications (printer problems, bills, waiter calls). */
export function LiveAlerts({ restaurantId }: { restaurantId: string }) {
  const t = useTranslations("admin.shell");
  const router = useRouter();
  useRealtime([`restaurant:${restaurantId}`], (e) => {
    if (e.type === "print.alert") toast.warning(e.message, { id: `print-${e.printerId}` });
    if (e.type === "printer.status" && e.online && e.pending === 0) toast.dismiss(`print-${e.printerId}`);
    if (e.type === "bill.requested") toast(t("alerts.billRequested", { table: e.tableCode }));
    if (e.type === "product.updated" || e.type === "session.opened" || e.type === "session.closed") router.refresh();
  });
  return null;
}
