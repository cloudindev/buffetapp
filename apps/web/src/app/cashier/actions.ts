"use server";
import { z } from "zod";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, requireStaff } from "@/server/context";
import { cashierBill, cashierOverview } from "@/server/services/cashier";
import { paySession, reopenSession } from "@/server/services/sessions";
import { addDiscount, addExtraCharge, removeDiscount, resolveWaiterCall, voidExtraCharge } from "@/server/services/orders";
import { enqueueBill } from "@/server/services/printing";
import { staffCan } from "@/lib/permissions";

const id = z.string().min(1).max(64);

/** Cashier screen + discount permission (managers, or staff with "canDiscount"). */
async function cashierWithDiscount() {
  const s = await requireStaff("cashier");
  if (!staffCan(s.staff.role, "discount", s.staff.canDiscount)) throw new AppError("No tienes permiso para aplicar descuentos", "FORBIDDEN", 403);
  return s;
}

/** Guards that the session belongs to the logged-in staff member's restaurant. */
async function ownSession(restaurantId: string, sessionId: string) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId }, select: { id: true, status: true } });
  if (!s) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
  return s;
}

export async function loadCashierOverview() {
  return run(async () => {
    const s = await requireStaff("cashier");
    return cashierOverview(s.restaurant.id);
  });
}

export async function loadCashierBill(input: { sessionId: string }) {
  return run(async () => {
    const sessionId = id.parse(input.sessionId);
    const s = await requireStaff("cashier");
    return cashierBill(s.restaurant.id, sessionId);
  });
}

const discountInput = z
  .object({
    sessionId: id,
    type: z.enum(["PERCENT", "AMOUNT"]),
    /** PERCENT: whole percent (1–100). AMOUNT: cents. */
    value: z.number().int("Valor no válido").positive("El descuento debe ser mayor que cero"),
    reason: z.string().trim().min(2, "Indica el motivo del descuento").max(120),
  })
  .refine((d) => d.type !== "PERCENT" || d.value <= 100, { message: "El porcentaje no puede superar el 100 %", path: ["value"] });

export async function addCashierDiscount(input: z.input<typeof discountInput>) {
  return run(async () => {
    const d = discountInput.parse(input);
    const s = await cashierWithDiscount();
    await ownSession(s.restaurant.id, d.sessionId);
    await addDiscount(s.ctx, d.sessionId, { type: d.type, value: d.value, reason: d.reason });
  });
}

export async function removeCashierDiscount(input: { sessionId: string; discountId: string }) {
  return run(async () => {
    const d = z.object({ sessionId: id, discountId: id }).parse(input);
    const s = await cashierWithDiscount();
    await ownSession(s.restaurant.id, d.sessionId);
    await removeDiscount(s.ctx, d.sessionId, d.discountId);
  });
}

const extraInput = z.object({
  sessionId: id,
  label: z.string().trim().min(2, "Escribe un concepto").max(80),
  /** cents */
  amount: z.number().int().min(1, "El importe debe ser mayor que cero").max(1_000_000, "Importe demasiado alto"),
  qty: z.number().int().min(1).max(99),
});

export async function addCashierExtra(input: z.input<typeof extraInput>) {
  return run(async () => {
    const d = extraInput.parse(input);
    const s = await requireStaff("cashier");
    await ownSession(s.restaurant.id, d.sessionId);
    await addExtraCharge(s.ctx, d.sessionId, { label: d.label, amount: d.amount, qty: d.qty });
  });
}

export async function voidCashierExtra(input: { sessionId: string; chargeId: string }) {
  return run(async () => {
    const d = z.object({ sessionId: id, chargeId: id }).parse(input);
    const s = await requireStaff("cashier");
    const own = await ownSession(s.restaurant.id, d.sessionId);
    if (own.status === "PAID" || own.status === "CANCELLED") throw new AppError("La mesa está cerrada", "CLOSED");
    await voidExtraCharge(s.ctx, d.sessionId, d.chargeId);
  });
}

/** Sends the pre-bill (or the ticket of a paid table) to the BILL printer route / default printer. */
export async function printCashierBill(input: { sessionId: string }) {
  return run(async () => {
    const sessionId = id.parse(input.sessionId);
    const s = await requireStaff("cashier");
    const own = await ownSession(s.restaurant.id, sessionId);
    const prior = await prisma.printJob.count({ where: { sessionId, docType: "BILL" } });
    const job = await enqueueBill(sessionId, s.staff.id, { reprint: prior > 0 && own.status === "PAID" });
    if (!job) throw new AppError("No hay ninguna impresora de tickets configurada. Revisa Impresión en el panel.", "NO_PRINTER");
    const printer = await prisma.printer.findUnique({ where: { id: job.printerId }, select: { name: true } });
    return { printer: printer?.name ?? "impresora" };
  });
}

const payInput = z.object({
  sessionId: id,
  method: z.enum(["CASH", "CARD", "OTHER"]),
  /** Expected amount due shown to the cashier (cents) — rejects the charge if the bill changed meanwhile. */
  expectedDue: z.number().int().min(0),
  /** Cash handed over by the guest (cents), only for CASH. */
  tendered: z.number().int().min(0).max(10_000_000).optional(),
});

export async function chargeSession(input: z.input<typeof payInput>) {
  return run(async () => {
    const d = payInput.parse(input);
    const s = await requireStaff("cashier");
    await ownSession(s.restaurant.id, d.sessionId);
    const current = await cashierBill(s.restaurant.id, d.sessionId);
    if (current.bill.due !== d.expectedDue) throw new AppError("La cuenta ha cambiado mientras cobrabas. Revisa el nuevo total.", "BILL_CHANGED", 409);
    if (d.method === "CASH" && d.tendered != null && d.tendered < current.bill.due) throw new AppError("El importe entregado es menor que el total", "NOT_ENOUGH");
    const r = await paySession(s.ctx, d.sessionId, { method: d.method, amount: current.bill.due });
    let printer: string | null = null;
    let printError: string | null = null;
    if (s.restaurant.settings.printBillAtCashier) {
      try {
        const job = await enqueueBill(d.sessionId, s.staff.id);
        if (job) printer = (await prisma.printer.findUnique({ where: { id: job.printerId }, select: { name: true } }))?.name ?? "impresora";
        else printError = "No hay impresora de tickets configurada";
      } catch (e) {
        console.error("[cashier] print bill failed", e);
        printError = "No se pudo enviar el ticket a la impresora";
      }
    }
    return {
      sessionId: d.sessionId,
      tableCode: current.tableCode,
      method: d.method,
      total: r.bill.total,
      charged: current.bill.due,
      tendered: d.method === "CASH" ? (d.tendered ?? current.bill.due) : null,
      change: d.method === "CASH" && d.tendered != null ? d.tendered - current.bill.due : 0,
      printer,
      printError,
    };
  });
}

export async function reopenCashierSession(input: { sessionId: string }) {
  return run(async () => {
    const sessionId = id.parse(input.sessionId);
    const s = await requireStaff("cashier");
    await ownSession(s.restaurant.id, sessionId);
    await reopenSession(s.ctx, sessionId);
  });
}

export async function resolveCashierCall(input: { callId: string }) {
  return run(async () => {
    const callId = id.parse(input.callId);
    const s = await requireStaff("calls");
    await resolveWaiterCall(s.ctx, callId);
  });
}
