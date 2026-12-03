import "server-only";
import { prisma } from "../db";
import { now } from "../clock";
import { AppError } from "../context";
import { computeBill } from "@/domain/bill";
import { getBillForSession } from "./sessions";
import { shortCode } from "./printing";

/**
 * Read models for the cashier screen (/cashier). Mutations reuse the audited services in
 * sessions.ts / orders.ts / printing.ts.
 */

export type CashierSessionRow = {
  id: string;
  tableCode: string;
  status: "OPEN" | "BILL_REQUESTED";
  menuName: string;
  guests: { adults: number; children: number; infants: number };
  openedAt: string;
  billRequestedAt: string | null;
  total: number;
  due: number;
  rounds: number;
};

export type CashierCall = { id: string; sessionId: string; tableCode: string; createdAt: string; status: string };

/** Active sessions (BILL_REQUESTED first, oldest request first; then OPEN by opening time) + pending BILL calls. */
export async function cashierOverview(restaurantId: string) {
  const [sessions, calls, t] = await Promise.all([
    prisma.tableSession.findMany({
      where: { restaurantId, status: { in: ["OPEN", "BILL_REQUESTED"] } },
      include: { table: true, orders: { include: { items: true } }, extraCharges: true, discounts: true, payments: true },
      orderBy: { openedAt: "asc" },
      take: 300,
    }),
    prisma.waiterCall.findMany({
      where: { restaurantId, reason: "BILL", status: { not: "RESOLVED" }, session: { status: { in: ["OPEN", "BILL_REQUESTED"] } } },
      include: { session: { include: { table: true } } },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    now(),
  ]);
  const rows: CashierSessionRow[] = sessions.map((s) => {
    const bill = computeBill({
      session: s,
      items: s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items)),
      extras: s.extraCharges,
      discounts: s.discounts,
      payments: s.payments,
    });
    return {
      id: s.id,
      tableCode: s.table.code,
      status: s.status as "OPEN" | "BILL_REQUESTED",
      menuName: s.menuNameSnapshot,
      guests: { adults: s.adults, children: s.children, infants: s.infants },
      openedAt: s.openedAt.toISOString(),
      billRequestedAt: s.billRequestedAt?.toISOString() ?? null,
      total: bill.total,
      due: bill.due,
      rounds: s.orders.filter((o) => o.status !== "CANCELLED").length,
    };
  });
  rows.sort((a, b) => {
    if (a.status !== b.status) return a.status === "BILL_REQUESTED" ? -1 : 1;
    const ka = a.billRequestedAt ?? a.openedAt;
    const kb = b.billRequestedAt ?? b.openedAt;
    return ka.localeCompare(kb);
  });
  return {
    serverNow: t.toISOString(),
    sessions: rows,
    calls: calls.map<CashierCall>((c) => ({ id: c.id, sessionId: c.sessionId, tableCode: c.session.table.code, createdAt: c.createdAt.toISOString(), status: c.status })),
  };
}

export type CashierOverview = Awaited<ReturnType<typeof cashierOverview>>;

/** Full bill detail for one session of the restaurant (any status, so paid tickets can be reprinted). */
export async function cashierBill(restaurantId: string, sessionId: string) {
  const owner = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId }, select: { id: true } });
  if (!owner) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
  const { session, bill } = await getBillForSession(sessionId);
  const [table, openedBy, staff] = await Promise.all([
    prisma.table.findUniqueOrThrow({ where: { id: session.tableId }, select: { code: true } }),
    session.openedByStaffId ? prisma.staffMember.findUnique({ where: { id: session.openedByStaffId }, select: { name: true } }) : null,
    prisma.staffMember.findMany({
      where: { id: { in: [...new Set([...session.extraCharges, ...session.discounts, ...session.payments].map((x) => x.staffId).filter((x): x is string => !!x))] } },
      select: { id: true, name: true },
    }),
  ]);
  const staffName = new Map(staff.map((s) => [s.id, s.name]));
  const discountsSorted = [...session.discounts].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const discountMeta = new Map(discountsSorted.map((d) => [d.id, d]));
  return {
    id: session.id,
    shortCode: shortCode(session.id),
    tableCode: table.code,
    status: session.status,
    menuName: session.menuNameSnapshot,
    priceLabel: session.priceLabelSnapshot,
    guests: { adults: session.adults, children: session.children, infants: session.infants },
    openedAt: session.openedAt.toISOString(),
    billRequestedAt: session.billRequestedAt?.toISOString() ?? null,
    closedAt: session.closedAt?.toISOString() ?? null,
    openedBy: openedBy?.name ?? null,
    rounds: session.orders.filter((o) => o.status !== "CANCELLED").length,
    bill,
    extras: [...session.extraCharges]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((e) => ({ id: e.id, label: e.label, amount: e.amount, qty: e.qty, voided: !!e.voidedAt, by: e.staffId ? (staffName.get(e.staffId) ?? null) : null })),
    discounts: bill.discounts.map((d) => {
      const m = discountMeta.get(d.id);
      return { id: d.id, label: d.label, amount: d.amount, type: m?.type ?? "AMOUNT", value: m?.value ?? 0, reason: m?.reason ?? "", by: m?.staffId ? (staffName.get(m.staffId) ?? null) : null };
    }),
    payments: session.payments.map((p) => ({ id: p.id, amount: p.amount, method: p.method, paidAt: p.paidAt.toISOString(), by: p.staffId ? (staffName.get(p.staffId) ?? null) : null })),
  };
}

export type CashierBill = Awaited<ReturnType<typeof cashierBill>>;
