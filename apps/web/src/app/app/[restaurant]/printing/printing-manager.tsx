"use client";
import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Printer, Route, ListOrdered, ReceiptText, Server } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRealtime } from "@/realtime/use-realtime";
import { cn } from "@/lib/utils";
import { type AgentRow, type PrinterRow, type RouteRow, type JobRow, type Tab, type Opt, type Charset, type JobStatus } from "./shared";
import { PrintersTab } from "./printers-tab";
import { RoutesTab } from "./routes-tab";
import { TicketsTab } from "./tickets-tab";
import { QueueTab } from "./queue-tab";

export type { AgentRow, PrinterRow, RouteRow, JobRow, Tab };

export type PrintingProps = {
  restaurantId: string;
  timezone: string;
  tab: Tab;
  serverNow: number;
  agents: AgentRow[];
  agentCodes: { id: string; code: string; name: string; expiresAt: string }[];
  printers: PrinterRow[];
  routes: RouteRow[];
  stations: Opt[];
  categories: (Opt & { kind: string })[];
  toggles: { autoPrintRounds: boolean; printBillAtCashier: boolean; printWaiterDrinks: boolean };
  preview: { printerId: string | null; text: string; paperWidth: 58 | 80; charset: Charset; largeNumbers: boolean };
  queue: { jobs: JobRow[]; total: number; page: number; pages: number; printerId: string | null; status: JobStatus | null; failedCount: number };
};

export function PrintingManager(props: PrintingProps) {
  const { restaurantId, tab, agents, printers, queue } = props;
  const t = useTranslations("admin.printing");
  const router = useRouter();
  const pathname = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Coalesces bursts of realtime events into one refresh. */
  const refreshSoon = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      router.refresh();
    }, 800);
  }, [router]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const discoveryListeners = useRef(new Set<(agentId: string) => void>());
  useRealtime(
    [`restaurant:${restaurantId}`],
    (e) => {
      if (e.type === "printer.status" || e.type === "print.alert") refreshSoon();
      if (e.type === "device.updated") {
        discoveryListeners.current.forEach((fn) => fn(e.deviceId));
        refreshSoon();
      }
    },
    { onSync: refreshSoon },
  );
  // Agent / cloud printer presence goes stale without events: re-check every 30 s.
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(id);
  }, [router]);

  const activePrinters = printers.filter((p) => p.active);
  const onlinePrinters = activePrinters.filter((p) => p.online).length;
  const pendingTotal = printers.reduce((s, p) => s + p.pending, 0);
  const hasDefault = activePrinters.some((p) => p.isDefault);
  const onlineAgents = agents.filter((a) => a.online).length;

  const setTab = (v: string) => router.replace(`${pathname}?tab=${v}`, { scroll: false });

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Server />} label={t("stats.agentsOnline")} value={agents.length ? `${onlineAgents} / ${agents.length}` : "—"} tone={agents.length && onlineAgents < agents.length ? "warn" : undefined} />
        <Stat icon={<Printer />} label={t("stats.printersOnline")} value={activePrinters.length ? `${onlinePrinters} / ${activePrinters.length}` : "—"} tone={activePrinters.length && onlinePrinters < activePrinters.length ? "warn" : undefined} />
        <Stat icon={<ListOrdered />} label={t("stats.pendingJobs")} value={String(pendingTotal)} tone={pendingTotal ? "warn" : undefined} href={pendingTotal ? `${pathname}?tab=queue&status=QUEUED` : undefined} />
        <Stat icon={<AlertTriangle />} label={t("stats.failed")} value={String(queue.failedCount)} tone={queue.failedCount ? "danger" : undefined} href={queue.failedCount ? `${pathname}?tab=queue&status=FAILED` : undefined} />
      </div>

      {activePrinters.length > 0 && !hasDefault && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {t("noDefault")}
        </p>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList aria-label={t("tabs.aria")}>
            <TabsTrigger value="printers" className="flex items-center gap-2"><Printer className="size-4" /> {t("tabs.printers")}</TabsTrigger>
            <TabsTrigger value="routes" className="flex items-center gap-2"><Route className="size-4" /> {t("tabs.routes")}</TabsTrigger>
            <TabsTrigger value="tickets" className="flex items-center gap-2"><ReceiptText className="size-4" /> {t("tabs.tickets")}</TabsTrigger>
            <TabsTrigger value="queue" className="flex items-center gap-2">
              <ListOrdered className="size-4" /> {t("tabs.queue")}
              {pendingTotal > 0 && <span className="rounded-full bg-warning/20 px-1.5 text-xs text-warning tabular">{pendingTotal}</span>}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="printers">
          <PrintersTab {...props} discoveryListeners={discoveryListeners} />
        </TabsContent>
        <TabsContent value="routes">
          <RoutesTab {...props} />
        </TabsContent>
        <TabsContent value="tickets">
          <TicketsTab {...props} />
        </TabsContent>
        <TabsContent value="queue">
          <QueueTab {...props} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ icon, label, value, tone, href }: { icon: React.ReactNode; label: string; value: string; tone?: "warn" | "danger"; href?: string }) {
  const body = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted [&_svg]:size-5", tone === "warn" && "bg-warning/15 text-warning", tone === "danger" && "bg-danger/15 text-danger")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight text-subtle">{label}</span>
        <span className="block text-xl font-semibold tabular">{value}</span>
      </span>
    </>
  );
  return href ? (
    <Link href={href} scroll={false} className="surface-card press flex items-center gap-3 p-3.5 hover:border-border-strong">{body}</Link>
  ) : (
    <div className="surface-card flex items-center gap-3 p-3.5">{body}</div>
  );
}
