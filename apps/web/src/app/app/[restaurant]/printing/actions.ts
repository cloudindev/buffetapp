"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { now } from "@/server/clock";
import { randomToken } from "@/server/crypto";
import { prisma } from "@/server/db";
import { publishMany } from "@/server/realtime";
import { enqueueTest, reprintJob, AGENT_ONLINE_MS } from "@/server/services/printing";
import { createPairingCode } from "@/server/services/pairing-codes";
import { restaurantSettingsSchema } from "@/lib/settings";
import { appUrl } from "@/lib/urls";
import { getAdminT, type AdminT } from "@/i18n/admin";
import { renderSampleTicket } from "./sample-ticket";

const path = (slug: string) => `/app/${slug}/printing`;

// ───────────────────────────── Print agents ─────────────────────────────

export async function createAgentPairing(input: { restaurantId: string; name: string }) {
  return run(async () => {
    const t = await getAdminT("printing");
    const d = z.object({ restaurantId: z.string(), name: z.string().trim().min(1, t("errors.agentNameRequired")).max(60) }).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const pc = await createPairingCode(r.rdb, { restaurantId: d.restaurantId, target: "PRINT_AGENT", deviceName: d.name });
    revalidatePath(path(r.restaurant.slug));
    return { id: pc.id, code: pc.code, expiresAt: pc.expiresAt.toISOString(), server: appUrl() };
  });
}

/** Asks the agent to scan the LAN; results arrive via /api/print-agent/discovery (device.updated). */
export async function discoverPrinters(restaurantId: string, agentId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const agent = await r.rdb.printAgent.findFirstOrThrow({ where: { id: agentId, revokedAt: null } });
    const t = await now();
    const online = agent.status === "ONLINE" && !!agent.lastSeenAt && t.getTime() - agent.lastSeenAt.getTime() < AGENT_ONLINE_MS;
    if (!online) throw new AppError((await getAdminT("printing"))("errors.agentOffline", { name: agent.name }), "AGENT_OFFLINE");
    await publishMany([[`agent:${agent.id}`, { type: "agent.discover" }]]);
    return { requestedAt: t.toISOString() };
  });
}

/** Revokes the agent's token and frees its printers so the next paired agent adopts them. */
export async function revokeAgent(restaurantId: string, agentId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const agent = await r.rdb.printAgent.findFirstOrThrow({ where: { id: agentId } });
    if (agent.revokedAt) return { name: agent.name };
    await r.rdb.printAgent.update({ where: { id: agent.id }, data: { revokedAt: await now(), status: "OFFLINE" } });
    await r.rdb.printer.updateMany({ where: { printAgentId: agent.id }, data: { printAgentId: null } });
    await audit(r.rctx, { action: "device.revoke", entity: "PrintAgent", entityId: agent.id, restaurantId, data: { name: agent.name } });
    revalidatePath(path(r.restaurant.slug));
    return { name: agent.name };
  });
}

// ───────────────────────────── Printers ─────────────────────────────

const connection = z.enum(["AGENT_NETWORK", "AGENT_USB", "STAR_CLOUDPRNT", "EPSON_SDP"]);
const isCloud = (c: z.infer<typeof connection>) => c === "STAR_CLOUDPRNT" || c === "EPSON_SDP";
const newDeviceKey = () => randomToken(18); // 24 chars base64url

const makePrinterInput = (t: AdminT) =>
  z
    .object({
      restaurantId: z.string(),
      id: z.string().optional(),
      name: z.string().trim().min(1, t("errors.nameRequired")).max(40),
      connection,
      printAgentId: z.string().nullable().optional().transform((v) => v || null),
      host: z.string().trim().max(100).regex(/^[A-Za-z0-9.\-:]*$/, t("errors.invalidHost")).nullable().optional().transform((v) => v || null),
      port: z.coerce.number().int().min(1, t("errors.invalidPort")).max(65535, t("errors.invalidPort")).default(9100),
      usbId: z.string().trim().max(120).nullable().optional().transform((v) => v || null),
      paperWidth: z.union([z.literal(58), z.literal(80)]),
      charset: z.enum(["CP858", "CP1252", "PC850"]),
      copies: z.coerce.number().int().min(1, t("errors.minCopies")).max(5, t("errors.maxCopies")),
      cutPaper: z.boolean(),
      beep: z.boolean(),
      largeNumbers: z.boolean(),
      active: z.boolean(),
      isDefault: z.boolean(),
    })
    .superRefine((d, ctx) => {
      if (d.connection === "AGENT_NETWORK" && !d.host) ctx.addIssue({ code: "custom", path: ["host"], message: t("errors.hostRequired") });
      if (d.connection === "AGENT_USB" && !d.usbId) ctx.addIssue({ code: "custom", path: ["usbId"], message: t("errors.usbRequired") });
    });

export async function savePrinter(input: z.input<ReturnType<typeof makePrinterInput>>) {
  return run(async () => {
    const d = makePrinterInput(await getAdminT("printing")).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const agentConn = !isCloud(d.connection);
    if (agentConn && d.printAgentId) await r.rdb.printAgent.findFirstOrThrow({ where: { id: d.printAgentId, revokedAt: null }, select: { id: true } });
    const existing = d.id ? await r.rdb.printer.findFirstOrThrow({ where: { id: d.id } }) : null;
    const activeCount = await r.rdb.printer.count({ where: { active: true, ...(d.id ? { id: { not: d.id } } : {}) } });
    const isDefault = d.active && (d.isDefault || activeCount === 0);
    const data = {
      name: d.name,
      connection: d.connection,
      printAgentId: agentConn ? d.printAgentId : null,
      host: d.connection === "AGENT_NETWORK" ? d.host : null,
      port: d.connection === "AGENT_NETWORK" ? d.port : 9100,
      usbId: d.connection === "AGENT_USB" ? d.usbId : null,
      deviceKey: isCloud(d.connection) ? (existing?.deviceKey ?? newDeviceKey()) : null,
      paperWidth: d.paperWidth,
      charset: d.charset,
      copies: d.copies,
      cutPaper: d.cutPaper,
      beep: d.beep,
      largeNumbers: d.largeNumbers,
      active: d.active,
      isDefault,
    };
    const printer = await prisma.$transaction(async (tx) => {
      if (isDefault) await tx.printer.updateMany({ where: { restaurantId: d.restaurantId, isDefault: true, ...(d.id ? { id: { not: d.id } } : {}) }, data: { isDefault: false } });
      return existing ? tx.printer.update({ where: { id: existing.id }, data }) : tx.printer.create({ data: { restaurantId: d.restaurantId, ...data } });
    });
    revalidatePath(path(r.restaurant.slug));
    const pollUrl = printer.deviceKey ? `${appUrl()}/api/print/${printer.connection === "EPSON_SDP" ? "epson-sdp" : "cloudprnt"}/${printer.deviceKey}` : null;
    return { id: printer.id, name: printer.name, pollUrl, created: !existing };
  });
}

export async function regenerateDeviceKey(restaurantId: string, printerId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.printer.findFirstOrThrow({ where: { id: printerId } });
    if (p.connection !== "STAR_CLOUDPRNT" && p.connection !== "EPSON_SDP") throw new AppError((await getAdminT("printing"))("errors.onlyCloudKey"), "BAD_CONNECTION");
    await r.rdb.printer.update({ where: { id: p.id }, data: { deviceKey: newDeviceKey(), lastSeenAt: null } });
    revalidatePath(path(r.restaurant.slug));
  });
}

export async function setDefaultPrinter(restaurantId: string, printerId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.printer.findFirstOrThrow({ where: { id: printerId } });
    if (!p.active) throw new AppError((await getAdminT("printing"))("errors.activateFirst"), "INACTIVE");
    await prisma.$transaction([
      prisma.printer.updateMany({ where: { restaurantId, isDefault: true, id: { not: p.id } }, data: { isDefault: false } }),
      prisma.printer.update({ where: { id: p.id }, data: { isDefault: true } }),
    ]);
    revalidatePath(path(r.restaurant.slug));
    return { name: p.name };
  });
}

/** Printers with job history are deactivated instead (the history would be lost). */
export async function deletePrinter(restaurantId: string, printerId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.printer.findFirstOrThrow({ where: { id: printerId } });
    const jobs = await r.rdb.printJob.count({ where: { printerId: p.id } });
    if (jobs > 0) {
      await r.rdb.printer.update({ where: { id: p.id }, data: { active: false, isDefault: false } });
    } else {
      await r.rdb.printer.delete({ where: { id: p.id } });
    }
    revalidatePath(path(r.restaurant.slug));
    return { name: p.name, deactivated: jobs > 0 };
  });
}

export async function addDiscoveredPrinter(input: { restaurantId: string; agentId: string; host: string; port: number; name?: string | null }) {
  return run(async () => {
    const d = z
      .object({ restaurantId: z.string(), agentId: z.string(), host: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9.\-:]+$/), port: z.number().int().min(1).max(65535), name: z.string().trim().max(120).nullable().optional() })
      .parse(input);
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.printAgent.findFirstOrThrow({ where: { id: d.agentId, revokedAt: null }, select: { id: true } });
    const dup = await r.rdb.printer.findFirst({ where: { connection: "AGENT_NETWORK", host: d.host, port: d.port }, select: { name: true } });
    const t = await getAdminT("printing");
    if (dup) throw new AppError(t("errors.duplicatePrinter", { name: dup.name }), "DUPLICATE");
    const hasDefault = (await r.rdb.printer.count({ where: { active: true, isDefault: true } })) > 0;
    const p = await r.rdb.printer.create({
      data: { restaurantId: d.restaurantId, name: (d.name || t("errors.discoveredName", { host: d.host })).slice(0, 40), connection: "AGENT_NETWORK", printAgentId: d.agentId, host: d.host, port: d.port, isDefault: !hasDefault },
    });
    revalidatePath(path(r.restaurant.slug));
    return { id: p.id, name: p.name };
  });
}

export async function testPrint(restaurantId: string, printerId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.printer.findFirstOrThrow({ where: { id: printerId } });
    const job = await enqueueTest(p.id, null);
    await audit(r.rctx, { action: "print.test", entity: "PrintJob", entityId: job.id, restaurantId, data: { printer: p.name } });
    revalidatePath(path(r.restaurant.slug));
    return { jobId: job.id, name: p.name };
  });
}

export async function reprint(restaurantId: string, jobId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const job = await r.rdb.printJob.findFirstOrThrow({ where: { id: jobId }, include: { printer: { select: { name: true } } } });
    const copy = await reprintJob(job.id, null);
    await audit(r.rctx, { action: "print.reprint", entity: "PrintJob", entityId: copy.id, restaurantId, sessionId: job.sessionId, data: { of: job.id, docType: job.docType, printer: job.printer.name } });
    revalidatePath(path(r.restaurant.slug));
    return { jobId: copy.id };
  });
}

// ───────────────────────────── Routes ─────────────────────────────

const makeRouteInput = (t: AdminT) =>
  z
    .object({
      restaurantId: z.string(),
      id: z.string().optional(),
      printerId: z.string().min(1, t("errors.choosePrinter")),
      docType: z.enum(["KITCHEN_TICKET", "DRINKS", "BILL"]),
      scope: z.enum(["station", "category", "all"]),
      kdsStationId: z.string().nullable().optional(),
      categoryId: z.string().nullable().optional(),
    })
    .superRefine((d, ctx) => {
      if (d.docType !== "BILL" && d.scope === "all") ctx.addIssue({ code: "custom", path: ["scope"], message: t("errors.routeScopeAll") });
      if (d.scope === "station" && !d.kdsStationId) ctx.addIssue({ code: "custom", path: ["kdsStationId"], message: t("errors.chooseStation") });
      if (d.scope === "category" && !d.categoryId) ctx.addIssue({ code: "custom", path: ["categoryId"], message: t("errors.chooseCategory") });
    });

export async function saveRoute(input: z.input<ReturnType<typeof makeRouteInput>>) {
  return run(async () => {
    const t = await getAdminT("printing");
    const d = makeRouteInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.printer.findFirstOrThrow({ where: { id: d.printerId }, select: { id: true } });
    const scope = d.docType === "BILL" ? "all" : d.scope;
    const kdsStationId = scope === "station" ? d.kdsStationId! : null;
    const categoryId = scope === "category" ? d.categoryId! : null;
    if (kdsStationId) await r.rdb.kdsStation.findFirstOrThrow({ where: { id: kdsStationId }, select: { id: true } });
    if (categoryId) await r.rdb.category.findFirstOrThrow({ where: { id: categoryId }, select: { id: true } });
    const clash = await r.rdb.printRoute.findFirst({ where: { docType: d.docType, kdsStationId, categoryId, ...(d.id ? { id: { not: d.id } } : {}) }, include: { printer: { select: { name: true } } } });
    if (clash) throw new AppError(t("errors.duplicateRoute", { name: clash.printer.name }), "DUPLICATE");
    const data = { printerId: d.printerId, docType: d.docType, kdsStationId, categoryId };
    if (d.id) {
      await r.rdb.printRoute.findFirstOrThrow({ where: { id: d.id }, select: { id: true } });
      await r.rdb.printRoute.update({ where: { id: d.id }, data });
    } else {
      await r.rdb.printRoute.create({ data: { restaurantId: d.restaurantId, ...data } });
    }
    revalidatePath(path(r.restaurant.slug));
  });
}

export async function deleteRoute(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const res = await r.rdb.printRoute.deleteMany({ where: { id } });
    if (!res.count) throw new AppError((await getAdminT("printing"))("errors.routeNotFound"), "NOT_FOUND");
    revalidatePath(path(r.restaurant.slug));
  });
}

// ───────────────────────────── Settings & preview ─────────────────────────────

const toggleKey = z.enum(["autoPrintRounds", "printBillAtCashier", "printWaiterDrinks"]);

export async function setPrintToggle(input: { restaurantId: string; key: z.infer<typeof toggleKey>; value: boolean }) {
  return run(async () => {
    const d = z.object({ restaurantId: z.string(), key: toggleKey, value: z.boolean() }).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const raw = r.restaurant.settings && typeof r.restaurant.settings === "object" && !Array.isArray(r.restaurant.settings) ? (r.restaurant.settings as Record<string, unknown>) : {};
    const settings = restaurantSettingsSchema.parse({ ...raw, [d.key]: d.value });
    await r.rdb.restaurant.update({ where: { id: d.restaurantId }, data: { settings } });
    revalidatePath(path(r.restaurant.slug));
  });
}

const previewInput = z.object({
  restaurantId: z.string(),
  printerId: z.string().nullable().optional(),
  paperWidth: z.union([z.literal(58), z.literal(80)]),
  charset: z.enum(["CP858", "CP1252", "PC850"]),
  largeNumbers: z.boolean(),
});

export async function previewTicket(input: z.input<typeof previewInput>) {
  return run(async () => {
    const d = previewInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    return renderSampleTicket(r.rdb, r.restaurant, { printerId: d.printerId ?? null, paperWidth: d.paperWidth, charset: d.charset, largeNumbers: d.largeNumbers });
  });
}
