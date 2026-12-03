import "server-only";
import { prisma } from "../db";
import { now } from "../clock";
import { publishMany } from "../realtime";
import { kitchenTicket, billTicket, testTicket, type TicketPrinterSettings, type KitchenTicketItem } from "../printing/templates";
import type { Printer, PrintDocType, PrintJob } from "@/generated/prisma/client";
import { getBillForSession } from "./sessions";
import { parseSettings } from "@/lib/settings";

/**
 * Print queue. A PrintJob is created per (order, printer) with a unique dedupe key so a round is
 * never printed twice by a retry. Delivery:
 *  - AGENT_*: pushed to the paired Print Agent over SSE; agent ACKs PRINTED/FAILED; retried with backoff.
 *  - STAR_CLOUDPRNT / EPSON_SDP: the printer polls our endpoint and fetches the job.
 */

export const AGENT_ONLINE_MS = 45_000;
export const SENT_ACK_TIMEOUT_MS = 60_000;
export const MAX_ATTEMPTS = 20;

export function backoffMs(attempts: number) {
  return Math.min(5 * 60_000, 2_000 * 2 ** Math.max(0, attempts - 1));
}

export function printerSettings(p: Pick<Printer, "paperWidth" | "charset" | "copies" | "cutPaper" | "beep" | "largeNumbers">): TicketPrinterSettings {
  return { paperWidth: p.paperWidth === 58 ? 58 : 80, charset: p.charset, copies: p.copies, cutPaper: p.cutPaper, beep: p.beep, largeNumbers: p.largeNumbers };
}

export function shortCode(id: string) {
  return id.slice(-5).toUpperCase();
}

export async function isPrinterOnline(p: Printer & { printAgent?: { lastSeenAt: Date | null; status: string } | null }) {
  const t = (await now()).getTime();
  if (p.connection === "AGENT_NETWORK" || p.connection === "AGENT_USB") {
    const a = p.printAgent ?? (p.printAgentId ? await prisma.printAgent.findUnique({ where: { id: p.printAgentId } }) : null);
    return !!a && a.status === "ONLINE" && !!a.lastSeenAt && t - a.lastSeenAt.getTime() < AGENT_ONLINE_MS;
  }
  return !!p.lastSeenAt && t - p.lastSeenAt.getTime() < AGENT_ONLINE_MS;
}

async function notifyQueued(printer: Printer) {
  if (printer.printAgentId) await publishMany([[`agent:${printer.printAgentId}`, { type: "agent.job", jobId: "" }]]);
  if (!(await isPrinterOnline(printer))) {
    const pending = await prisma.printJob.count({ where: { printerId: printer.id, status: { in: ["QUEUED", "SENT"] } } });
    await publishMany([
      [
        `restaurant:${printer.restaurantId}`,
        { type: "print.alert", printerId: printer.id, printerName: printer.name, pending, message: `Impresora ${printer.name} sin conexión, ${pending} ${pending === 1 ? "comanda pendiente" : "comandas pendientes"}` },
      ],
    ]);
  }
}

async function createJob(data: { restaurantId: string; printer: Printer; docType: PrintDocType; dedupeKey: string; payload: { escpos: string; text: string }; orderId?: string; sessionId?: string; requestedByStaffId?: string | null; reprintOfId?: string | null }) {
  try {
    const job = await prisma.printJob.create({
      data: {
        restaurantId: data.restaurantId,
        printerId: data.printer.id,
        docType: data.docType,
        dedupeKey: data.dedupeKey,
        payload: data.payload,
        orderId: data.orderId,
        sessionId: data.sessionId,
        requestedByStaffId: data.requestedByStaffId ?? null,
        reprintOfId: data.reprintOfId ?? null,
        nextAttemptAt: await now(),
      },
    });
    await notifyQueued(data.printer);
    return job;
  } catch (e) {
    // Unique violation on dedupeKey → already enqueued: idempotent.
    if ((e as { code?: string }).code === "P2002") return prisma.printJob.findUniqueOrThrow({ where: { dedupeKey: data.dedupeKey } });
    throw e;
  }
}

type RouteItem = KitchenTicketItem & { kdsStationId: string | null; categoryId: string | null };

/** Splits a round into tickets per printer according to the restaurant's print routes. */
export async function resolveRoutes(restaurantId: string, items: RouteItem[], docType: "KITCHEN_TICKET" | "DRINKS") {
  const [routes, printers] = await Promise.all([
    prisma.printRoute.findMany({ where: { restaurantId, docType: { in: docType === "DRINKS" ? ["DRINKS", "KITCHEN_TICKET"] : ["KITCHEN_TICKET"] } }, include: { printer: true, kdsStation: true } }),
    prisma.printer.findMany({ where: { restaurantId, active: true } }),
  ]);
  const active = routes.filter((r) => r.printer.active);
  // Prefer DRINKS routes for drinks docs
  active.sort((a, b) => (a.docType === docType ? -1 : 0) - (b.docType === docType ? -1 : 0));
  const def = printers.find((p) => p.isDefault) ?? null;
  const groups = new Map<string, { printer: Printer; stationName: string | null; items: RouteItem[] }>();
  for (const it of items) {
    const route =
      // Most specific first: category route → KDS station route → default printer
      active.find((r) => r.categoryId && r.categoryId === it.categoryId) ??
      active.find((r) => r.kdsStationId && r.kdsStationId === it.kdsStationId) ??
      null;
    const printer = route?.printer ?? def;
    if (!printer) continue;
    const g = groups.get(printer.id) ?? { printer, stationName: route?.kdsStation?.name ?? null, items: [] };
    g.items.push(it);
    groups.set(printer.id, g);
  }
  return [...groups.values()];
}

/** Enqueues the kitchen tickets of a round (one per routed printer). */
export async function enqueueOrder(orderId: string, opts: { force?: boolean } = {}) {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: true, session: { include: { table: true, restaurant: true, openedBy: true } } },
  });
  const r = order.session.restaurant;
  const settings = parseSettings(r.settings);
  const byStaff = !!order.sentByStaffId;
  if (!opts.force && (byStaff ? !settings.printWaiterDrinks : !settings.autoPrintRounds)) return [];
  const docType = byStaff ? "DRINKS" : "KITCHEN_TICKET";
  const items: RouteItem[] = order.items
    .filter((i) => i.status !== "CANCELLED")
    .map((i) => ({ number: i.productNumber, name: i.productName, qty: i.qty, note: i.note, kdsStationId: i.kdsStationId, categoryId: i.categoryId }));
  const groups = await resolveRoutes(r.id, items, docType);
  const jobs: PrintJob[] = [];
  for (const g of groups) {
    const payload = kitchenTicket(
      {
        restaurantName: r.name,
        tableCode: order.session.table.code,
        roundNumber: order.roundNumber,
        sentAt: order.sentAt,
        timezone: r.timezone,
        guests: { adults: order.session.adults, children: order.session.children, infants: order.session.infants },
        menuName: byStaff ? `${order.session.menuNameSnapshot} · Camarero` : order.session.menuNameSnapshot,
        openedByName: order.session.openedBy?.name ?? null,
        stationName: g.stationName,
        shortCode: order.shortCode,
        items: g.items.map(({ number, name, qty, note }) => ({ number, name, qty, note })),
      },
      printerSettings(g.printer),
    );
    jobs.push(
      await createJob({ restaurantId: r.id, printer: g.printer, docType, dedupeKey: `order:${order.id}:printer:${g.printer.id}`, payload, orderId: order.id, sessionId: order.sessionId }),
    );
  }
  return jobs;
}

export async function enqueueBill(sessionId: string, staffId: string | null, opts: { reprint?: boolean } = {}) {
  const { session, bill } = await getBillForSession(sessionId);
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: session.restaurantId } });
  const table = await prisma.table.findUniqueOrThrow({ where: { id: session.tableId } });
  const route = await prisma.printRoute.findFirst({ where: { restaurantId: r.id, docType: "BILL" }, include: { printer: true } });
  const printer = route?.printer ?? (await prisma.printer.findFirst({ where: { restaurantId: r.id, active: true, isDefault: true } }));
  if (!printer) return null;
  const payload = billTicket(
    {
      restaurantName: r.name,
      address: r.address,
      tableCode: table.code,
      printedAt: await now(),
      timezone: r.timezone,
      guests: { adults: session.adults, children: session.children, infants: session.infants },
      lines: bill.lines.map((l) => ({ label: l.label, qty: l.qty, amountCents: l.total })),
      subtotalCents: bill.subtotal,
      discounts: bill.discounts.map((d) => ({ label: d.label, amountCents: d.amount })),
      totalCents: bill.total,
      vat: [{ ratePct: bill.vatRate, baseCents: bill.vatBase, taxCents: bill.vatAmount }],
      vatRatePct: bill.vatRate,
      shortCode: shortCode(session.id),
      thanksMessage: "¡Gracias por tu visita!",
      reprint: opts.reprint,
    },
    printerSettings(printer),
  );
  const n = await prisma.printJob.count({ where: { sessionId, docType: "BILL" } });
  return createJob({ restaurantId: r.id, printer, docType: "BILL", dedupeKey: `bill:${sessionId}:${n + 1}`, payload, sessionId, requestedByStaffId: staffId });
}

export async function enqueueTest(printerId: string, requestedBy: string | null) {
  const printer = await prisma.printer.findUniqueOrThrow({ where: { id: printerId }, include: { restaurant: true } });
  const payload = testTicket(printer.name, printer.restaurant.name, printer.paperWidth === 58 ? 58 : 80, printer.charset);
  return createJob({ restaurantId: printer.restaurantId, printer, docType: "TEST", dedupeKey: `test:${printer.id}:${Date.now()}`, payload, requestedByStaffId: requestedBy });
}

/** Reprint: a NEW job (with reprint banner for kitchen tickets), traced to who requested it. */
export async function reprintJob(jobId: string, requestedByStaffId: string | null) {
  const job = await prisma.printJob.findUniqueOrThrow({ where: { id: jobId }, include: { printer: true } });
  let payload = job.payload as { escpos: string; text: string };
  if (job.orderId && (job.docType === "KITCHEN_TICKET" || job.docType === "DRINKS")) {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: job.orderId }, include: { items: true, session: { include: { table: true, restaurant: true, openedBy: true } } } });
    const groups = await resolveRoutes(order.session.restaurantId, order.items.filter((i) => i.status !== "CANCELLED").map((i) => ({ number: i.productNumber, name: i.productName, qty: i.qty, note: i.note, kdsStationId: i.kdsStationId, categoryId: i.categoryId })), job.docType);
    const g = groups.find((x) => x.printer.id === job.printerId) ?? groups[0];
    if (g) {
      payload = kitchenTicket(
        {
          restaurantName: order.session.restaurant.name,
          tableCode: order.session.table.code,
          roundNumber: order.roundNumber,
          sentAt: order.sentAt,
          timezone: order.session.restaurant.timezone,
          guests: { adults: order.session.adults, children: order.session.children, infants: order.session.infants },
          menuName: order.session.menuNameSnapshot,
          openedByName: order.session.openedBy?.name ?? null,
          stationName: g.stationName,
          shortCode: order.shortCode,
          items: g.items,
          reprint: true,
        },
        printerSettings(job.printer),
      );
    }
  }
  const n = await prisma.printJob.count({ where: { reprintOfId: job.id } });
  return createJob({
    restaurantId: job.restaurantId,
    printer: job.printer,
    docType: job.docType,
    dedupeKey: `reprint:${job.id}:${n + 1}`,
    payload,
    orderId: job.orderId ?? undefined,
    sessionId: job.sessionId ?? undefined,
    requestedByStaffId,
    reprintOfId: job.id,
  });
}

// ───────────────────────────── Agent delivery ─────────────────────────────

/** Jobs due for an agent: QUEUED whose backoff elapsed, or SENT without ACK for too long. */
export async function dueJobsForAgent(agentId: string) {
  const t = await now();
  return prisma.printJob.findMany({
    where: {
      printer: { printAgentId: agentId, active: true, connection: { in: ["AGENT_NETWORK", "AGENT_USB"] } },
      OR: [
        { status: "QUEUED", nextAttemptAt: { lte: t } },
        { status: "SENT", sentAt: { lt: new Date(t.getTime() - SENT_ACK_TIMEOUT_MS) } },
      ],
      attempts: { lt: MAX_ATTEMPTS },
    },
    include: { printer: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
}

export async function markSent(jobIds: string[]) {
  if (!jobIds.length) return;
  const t = await now();
  await prisma.printJob.updateMany({ where: { id: { in: jobIds } }, data: { status: "SENT", sentAt: t, attempts: { increment: 1 } } });
}

export async function ackJob(jobId: string, status: "PRINTED" | "FAILED", error?: string | null) {
  const job = await prisma.printJob.findUnique({ where: { id: jobId }, include: { printer: true } });
  if (!job) return null;
  const t = await now();
  if (job.status === "PRINTED") return job; // idempotent ACK
  if (status === "PRINTED") {
    const updated = await prisma.printJob.update({ where: { id: jobId }, data: { status: "PRINTED", printedAt: t, error: null } });
    await publishPrinterStatus(job.printer);
    return updated;
  }
  const attempts = job.attempts;
  const final = attempts >= MAX_ATTEMPTS;
  const updated = await prisma.printJob.update({
    where: { id: jobId },
    data: { status: final ? "FAILED" : "QUEUED", error: (error ?? "Error de impresión").slice(0, 500), nextAttemptAt: new Date(t.getTime() + backoffMs(attempts)) },
  });
  const pending = await prisma.printJob.count({ where: { printerId: job.printerId, status: { in: ["QUEUED", "SENT"] } } });
  await publishMany([
    [`restaurant:${job.restaurantId}`, { type: "print.alert", printerId: job.printerId, printerName: job.printer.name, pending, message: `Impresora ${job.printer.name}: ${error ?? "error"}. ${pending} pendientes, reintentando.` }],
  ]);
  return updated;
}

export async function publishPrinterStatus(printer: Printer) {
  const pending = await prisma.printJob.count({ where: { printerId: printer.id, status: { in: ["QUEUED", "SENT"] } } });
  await publishMany([[`restaurant:${printer.restaurantId}`, { type: "printer.status", printerId: printer.id, online: await isPrinterOnline(printer), pending, name: printer.name }]]);
}

export async function agentPresence(agentId: string, online: boolean, info?: { version?: string; hostInfo?: unknown }) {
  const t = await now();
  const agent = await prisma.printAgent.update({
    where: { id: agentId },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: { status: online ? "ONLINE" : "OFFLINE", lastSeenAt: t, ...(info?.version ? { version: info.version } : {}), ...(info?.hostInfo ? { hostInfo: info.hostInfo as any } : {}) },
    include: { printers: true },
  });
  for (const p of agent.printers) await publishPrinterStatus(p);
  return agent;
}

// ───────────────────────────── Cloud printers (polling) ─────────────────────────────

/** Next job for a polling printer (Star CloudPRNT / Epson SDP). */
export async function nextCloudJob(printerId: string) {
  const t = await now();
  return prisma.printJob.findFirst({
    where: {
      printerId,
      attempts: { lt: MAX_ATTEMPTS },
      OR: [
        { status: "QUEUED", nextAttemptAt: { lte: t } },
        { status: "SENT", sentAt: { lt: new Date(t.getTime() - SENT_ACK_TIMEOUT_MS) } },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function touchPrinter(printerId: string) {
  await prisma.printer.update({ where: { id: printerId }, data: { lastSeenAt: await now() } });
}

/** Star Document Markup rendering from the plain-text preview. */
export function toStarMarkup(text: string, cut = true) {
  const esc = (s: string) => s.replace(/\[/g, "\\[");
  return text.split("\n").map(esc).join("\n") + (cut ? "\n[cut: feed; partial]" : "");
}

/** Epson ePOS-Print XML for Server Direct Print. */
export function toEposXml(jobId: string, text: string, cut = true) {
  const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<?xml version="1.0" encoding="utf-8"?>
<PrintRequestInfo Version="2.00">
  <ePOSPrint>
    <Parameter>
      <devid>local_printer</devid>
      <timeout>10000</timeout>
      <printjobid>${x(jobId)}</printjobid>
    </Parameter>
    <PrintData>
      <epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">
        <text lang="es"/>
        <text>${x(text)}&#10;</text>
        ${cut ? '<cut type="feed"/>' : ""}
      </epos-print>
    </PrintData>
  </ePOSPrint>
</PrintRequestInfo>`;
}

export async function pendingByPrinter(restaurantId: string) {
  const rows = await prisma.printJob.groupBy({ by: ["printerId"], where: { restaurantId, status: { in: ["QUEUED", "SENT"] } }, _count: true });
  return Object.fromEntries(rows.map((r) => [r.printerId, r._count]));
}
