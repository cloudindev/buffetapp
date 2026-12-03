import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { now } from "@/server/clock";
import { AGENT_ONLINE_MS, isPrinterOnline, pendingByPrinter, shortCode } from "@/server/services/printing";
import { appUrl } from "@/lib/urls";
import { getAdminT } from "@/i18n/admin";
import type { Prisma } from "@/generated/prisma/client";
import { renderSampleTicket } from "./sample-ticket";
import { PrintingManager, type AgentRow, type PrinterRow, type RouteRow, type JobRow, type Tab } from "./printing-manager";

export async function generateMetadata() {
  const tr = await getAdminT("printing");
  return { title: tr("meta.title") };
}

const PAGE_SIZE = 20;
const TABS: Tab[] = ["printers", "routes", "tickets", "queue"];
const STATUSES = ["QUEUED", "SENT", "PRINTED", "FAILED"] as const;

type Search = { tab?: string; printer?: string; status?: string; page?: string };

export default async function PrintingPage({ params, searchParams }: { params: Promise<{ restaurant: string }>; searchParams: Promise<Search> }) {
  const { restaurant: slug } = await params;
  const sp = await searchParams;
  const r = await requireRestaurant(slug);
  const tr = await getAdminT("printing");
  const t = await now();
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "printers";

  const [agents, agentCodes, printers, pending, routes, stations, categories] = await Promise.all([
    r.rdb.printAgent.findMany({ where: { revokedAt: null }, orderBy: { createdAt: "asc" }, include: { _count: { select: { printers: true } } } }),
    r.rdb.pairingCode.findMany({ where: { target: "PRINT_AGENT", usedAt: null, expiresAt: { gt: t } }, orderBy: { createdAt: "desc" } }),
    r.rdb.printer.findMany({ orderBy: [{ active: "desc" }, { isDefault: "desc" }, { name: "asc" }], include: { printAgent: true } }),
    pendingByPrinter(r.restaurant.id),
    r.rdb.printRoute.findMany({ include: { printer: { select: { name: true } }, kdsStation: { select: { name: true } }, category: { select: { nameI18n: true } } } }),
    r.rdb.kdsStation.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    r.rdb.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, nameI18n: true, kind: true } }),
  ]);

  // ── Job queue (filters + pagination) ──
  const printerFilter = printers.some((p) => p.id === sp.printer) ? sp.printer! : null;
  const statusFilter = (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as (typeof STATUSES)[number]) : null;
  const where: Prisma.PrintJobWhereInput = { ...(printerFilter ? { printerId: printerFilter } : {}), ...(statusFilter ? { status: statusFilter } : {}) };
  const total = await r.rdb.printJob.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const [jobs, failedCount] = await Promise.all([
    r.rdb.printJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        printerId: true,
        docType: true,
        status: true,
        attempts: true,
        error: true,
        createdAt: true,
        printedAt: true,
        requestedByStaffId: true,
        reprintOfId: true,
        orderId: true,
        printer: { select: { name: true } },
        order: { select: { roundNumber: true, shortCode: true, session: { select: { table: { select: { code: true } } } } } },
        session: { select: { id: true, table: { select: { code: true } } } },
      },
    }),
    r.rdb.printJob.count({ where: { status: "FAILED" } }),
  ]);
  const staffIds = [...new Set(jobs.map((j) => j.requestedByStaffId).filter((x): x is string => !!x))];
  const staffNames = new Map((staffIds.length ? await r.rdb.staffMember.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } }) : []).map((s) => [s.id, s.name]));

  // ── Rows ──
  const agentRows: AgentRow[] = agents.map((a) => {
    const host = (a.hostInfo ?? {}) as { hostname?: string; platform?: string; arch?: string };
    const disc = (a.discovered ?? null) as { at?: string; printers?: { host: string; port: number; name?: string; source: string }[] } | null;
    return {
      id: a.id,
      name: a.name,
      online: a.status === "ONLINE" && !!a.lastSeenAt && t.getTime() - a.lastSeenAt.getTime() < AGENT_ONLINE_MS,
      lastSeenAt: a.lastSeenAt?.toISOString() ?? null,
      version: a.version,
      hostname: host.hostname ?? null,
      platform: [platformLabel(host.platform), host.arch].filter(Boolean).join(" · ") || null,
      printerCount: a._count.printers,
      discovered: disc?.printers ? { at: disc.at ?? null, printers: disc.printers.map((p) => ({ host: p.host, port: p.port, name: p.name ?? null, source: p.source })) } : null,
    };
  });
  const printerRows: PrinterRow[] = await Promise.all(
    printers.map(async (p) => ({
      id: p.id,
      name: p.name,
      connection: p.connection,
      printAgentId: p.printAgentId,
      agentName: p.printAgent && !p.printAgent.revokedAt ? p.printAgent.name : null,
      host: p.host,
      port: p.port,
      usbId: p.usbId,
      paperWidth: p.paperWidth === 58 ? 58 : 80,
      charset: (["CP858", "CP1252", "PC850"].includes(p.charset) ? p.charset : "CP858") as PrinterRow["charset"],
      copies: p.copies,
      cutPaper: p.cutPaper,
      beep: p.beep,
      largeNumbers: p.largeNumbers,
      active: p.active,
      isDefault: p.isDefault,
      lastSeenAt: p.lastSeenAt?.toISOString() ?? null,
      pollUrl: p.deviceKey ? `${appUrl()}/api/print/${p.connection === "EPSON_SDP" ? "epson-sdp" : "cloudprnt"}/${p.deviceKey}` : null,
      online: await isPrinterOnline(p),
      pending: pending[p.id] ?? 0,
    })),
  );
  const catName = (j: unknown) => {
    const m = (j ?? {}) as Record<string, string>;
    return m.es ?? Object.values(m)[0] ?? tr("fallback.category");
  };
  const routeRows: RouteRow[] = routes
    .filter((x): x is typeof x & { docType: RouteRow["docType"] } => x.docType !== "TEST")
    .map((x) => ({
      id: x.id,
      printerId: x.printerId,
      printerName: x.printer.name,
      docType: x.docType,
      kdsStationId: x.kdsStationId,
      stationName: x.kdsStation?.name ?? null,
      categoryId: x.categoryId,
      categoryName: x.category ? catName(x.category.nameI18n) : null,
    }))
    .sort((a, b) => a.docType.localeCompare(b.docType) || (a.stationName ?? a.categoryName ?? "").localeCompare(b.stationName ?? b.categoryName ?? ""));
  const jobRows: JobRow[] = jobs.map((j) => ({
    id: j.id,
    printerId: j.printerId,
    printerName: j.printer.name,
    docType: j.docType,
    status: j.status,
    attempts: j.attempts,
    error: j.error,
    createdAt: j.createdAt.toISOString(),
    printedAt: j.printedAt?.toISOString() ?? null,
    tableCode: j.order?.session.table.code ?? j.session?.table.code ?? null,
    roundNumber: j.order?.roundNumber ?? null,
    ref: j.order?.shortCode ?? (j.session ? shortCode(j.session.id) : null),
    requestedBy: j.requestedByStaffId ? (staffNames.get(j.requestedByStaffId) ?? tr("fallback.staff")) : null,
    isReprint: !!j.reprintOfId,
  }));

  // ── Ticket preview for the default (or first) printer ──
  const previewPrinter = printerRows.find((p) => p.active && p.isDefault) ?? printerRows.find((p) => p.active) ?? null;
  const preview = await renderSampleTicket(r.rdb, r.restaurant, {
    printerId: previewPrinter?.id ?? null,
    paperWidth: previewPrinter?.paperWidth ?? 80,
    charset: previewPrinter?.charset ?? "CP858",
    largeNumbers: previewPrinter?.largeNumbers ?? true,
  });

  return (
    <>
      <PageHeader
        title={tr("meta.title")}
        description={tr("header.description")}
      />
      <PrintingManager
        restaurantId={r.restaurant.id}
        timezone={r.restaurant.timezone}
        tab={tab}
        serverNow={t.getTime()}
        agents={agentRows}
        agentCodes={agentCodes.map((c) => ({ id: c.id, code: c.code, name: c.deviceName, expiresAt: c.expiresAt.toISOString() }))}
        printers={printerRows}
        routes={routeRows}
        stations={stations}
        categories={categories.map((c) => ({ id: c.id, name: catName(c.nameI18n), kind: c.kind }))}
        toggles={{ autoPrintRounds: r.settings.autoPrintRounds, printBillAtCashier: r.settings.printBillAtCashier, printWaiterDrinks: r.settings.printWaiterDrinks }}
        preview={{ printerId: previewPrinter?.id ?? null, text: preview.text, paperWidth: preview.paperWidth, charset: previewPrinter?.charset ?? "CP858", largeNumbers: previewPrinter?.largeNumbers ?? true }}
        queue={{ jobs: jobRows, total, page, pages, printerId: printerFilter, status: statusFilter, failedCount }}
      />
    </>
  );
}

function platformLabel(p?: string) {
  if (!p) return null;
  return ({ linux: "Linux", darwin: "macOS", win32: "Windows" } as Record<string, string>)[p] ?? p;
}
