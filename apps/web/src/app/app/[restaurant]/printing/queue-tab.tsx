"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Inbox, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { reprint } from "./actions";
import { JOB_STATUSES, STATUS_VARIANT, useAct, useTimeFormat } from "./shared";
import type { PrintingProps } from "./printing-manager";

export function QueueTab({ restaurantId, timezone, serverNow, printers, queue }: PrintingProps) {
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
  const { ago, dateTime } = useTimeFormat();
  const router = useRouter();
  const pathname = usePathname();
  const nowMs = useNow(serverNow, 15_000);
  const { act } = useAct();
  const [busy, setBusy] = useState<string | null>(null);

  const href = (o: { printer?: string | null; status?: string | null; page?: number }) => {
    const q = new URLSearchParams({ tab: "queue" });
    const printer = o.printer !== undefined ? o.printer : queue.printerId;
    const status = o.status !== undefined ? o.status : queue.status;
    if (printer) q.set("printer", printer);
    if (status) q.set("status", status);
    if (o.page && o.page > 1) q.set("page", String(o.page));
    return `${pathname}?${q}`;
  };
  const go = (o: Parameters<typeof href>[0]) => router.replace(href(o), { scroll: false });
  const from = queue.total ? (queue.page - 1) * 20 + 1 : 0;
  const to = Math.min(queue.total, from + queue.jobs.length - 1);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <Printer className="size-4" /> <span className="sr-only">{t("printer")}</span>
          <NativeSelect value={queue.printerId ?? ""} onChange={(e) => go({ printer: e.target.value || null, page: 1 })} className="w-48" aria-label={t("queue.filterPrinter")}>
            <option value="">{t("queue.allPrinters")}</option>
            {printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </NativeSelect>
        </label>
        <NativeSelect value={queue.status ?? ""} onChange={(e) => go({ status: e.target.value || null, page: 1 })} className="w-44" aria-label={t("queue.filterStatus")}>
          <option value="">{t("queue.allStatuses")}</option>
          {JOB_STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </NativeSelect>
        {(queue.printerId || queue.status) && <Button variant="ghost" size="sm" onClick={() => go({ printer: null, status: null, page: 1 })}>{t("queue.clearFilters")}</Button>}
        <span className="ml-auto text-sm text-muted tabular">{queue.total ? t("queue.range", { from: String(from), to: String(to), total: String(queue.total) }) : t("queue.zero")}</span>
      </div>

      {queue.jobs.length === 0 ? (
        <EmptyState
          icon={<Inbox />}
          title={queue.printerId || queue.status ? t("queue.filteredTitle") : t("queue.emptyTitle")}
          description={queue.printerId || queue.status ? t("queue.filteredText") : t("queue.emptyText")}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm" data-testid="jobs-table">
              <thead className="border-b border-border text-left text-xs text-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.created")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.document")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.tableRound")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("printer")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.statusCol")}</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">{t("queue.attempts")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.requestedBy")}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t("queue.printed")}</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">{tc("actions")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {queue.jobs.map((j) => (
                  <tr key={j.id} className="align-top hover:bg-surface-2/50" data-status={j.status}>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="block tabular">{dateTime(j.createdAt, timezone)}</span>
                      <span className="text-xs text-subtle">{ago(j.createdAt, nowMs)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                        {t(`doc.${j.docType}`)}
                        {j.isReprint && <Badge variant="outline">{t("queue.reprinted")}</Badge>}
                      </span>
                      {j.ref && <span className="font-mono text-xs text-subtle">#{j.ref}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {j.tableCode ? (
                        <>
                          <span className="font-medium">{t("queue.table", { code: j.tableCode })}</span>
                          {j.roundNumber != null && <span className="text-muted"> · {t("queue.round", { n: String(j.roundNumber) })}</span>}
                        </>
                      ) : (
                        <span className="text-subtle">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{j.printerName}</td>
                    <td className="max-w-64 px-4 py-3">
                      <Badge variant={STATUS_VARIANT[j.status]}>{t(`status.${j.status}`)}</Badge>
                      {j.error && <p className={cn("mt-1 line-clamp-2 text-xs", j.status === "FAILED" ? "text-danger" : "text-warning")} title={j.error}>{j.error}</p>}
                    </td>
                    <td className="px-4 py-3 text-right tabular">{j.attempts}</td>
                    <td className="px-4 py-3">{j.requestedBy ?? <span className="text-muted">{t("queue.system")}</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular">{j.printedAt ? dateTime(j.printedAt, timezone) : <span className="text-subtle">—</span>}</td>
                    <td className="px-4 py-2 text-right">
                      <Tooltip content={t("queue.reprintTooltip")}>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy === j.id}
                          disabled={!!busy}
                          onClick={() => {
                            setBusy(j.id);
                            act(reprint(restaurantId, j.id), t("queue.reprintQueued"), () => setBusy(null), () => setBusy(null));
                          }}
                        >
                          <RotateCcw /> {t("queue.reprint")}
                        </Button>
                      </Tooltip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {queue.pages > 1 && (
            <nav className="flex items-center justify-between gap-3 border-t border-border px-4 py-3" aria-label={t("queue.pagination")}>
              <Button variant="secondary" size="sm" asChild={queue.page > 1} disabled={queue.page <= 1}>
                {queue.page > 1 ? <Link href={href({ page: queue.page - 1 })} scroll={false}><ChevronLeft /> {tc("previous")}</Link> : <span><ChevronLeft /> {tc("previous")}</span>}
              </Button>
              <span className="text-sm text-muted tabular">{t("queue.page", { page: String(queue.page), pages: String(queue.pages) })}</span>
              <Button variant="secondary" size="sm" asChild={queue.page < queue.pages} disabled={queue.page >= queue.pages}>
                {queue.page < queue.pages ? <Link href={href({ page: queue.page + 1 })} scroll={false}>{tc("next")} <ChevronRight /></Link> : <span>{tc("next")} <ChevronRight /></span>}
              </Button>
            </nav>
          )}
        </Card>
      )}
    </div>
  );
}
