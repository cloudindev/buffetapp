import "server-only";
import { createHmac } from "node:crypto";
import { prisma } from "../db";
import { parseSettings } from "@/lib/settings";
import { getBillForSession } from "./sessions";

/**
 * PosIntegration: BuffetApp does not issue fiscal invoices. When a session is paid, the bill is
 * sent to the restaurant POS (which invoices) via a signed webhook. Providers can be added by
 * implementing this interface.
 */
export interface PosIntegration {
  name: string;
  sendBill(payload: PosBillPayload): Promise<void>;
}

export type PosBillPayload = {
  event: "bill.paid";
  restaurant: { id: string; name: string };
  session: { id: string; table: string; openedAt: string; closedAt: string | null; guests: { adults: number; children: number; infants: number } };
  bill: Awaited<ReturnType<typeof getBillForSession>>["bill"];
  payments: { amount: number; method: string; paidAt: string }[];
};

export class WebhookPos implements PosIntegration {
  name = "webhook";
  constructor(private url: string, private secret: string) {}
  async sendBill(payload: PosBillPayload) {
    const body = JSON.stringify(payload);
    const sig = createHmac("sha256", this.secret || "unsigned").update(body).digest("hex");
    const res = await fetch(this.url, { method: "POST", headers: { "Content-Type": "application/json", "X-BuffetApp-Signature": `sha256=${sig}` }, body, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`POS webhook ${res.status}`);
  }
}

export async function buildPosPayload(sessionId: string): Promise<PosBillPayload> {
  const { session, bill } = await getBillForSession(sessionId);
  const [r, table] = await Promise.all([
    prisma.restaurant.findUniqueOrThrow({ where: { id: session.restaurantId } }),
    prisma.table.findUniqueOrThrow({ where: { id: session.tableId } }),
  ]);
  return {
    event: "bill.paid",
    restaurant: { id: r.id, name: r.name },
    session: { id: session.id, table: table.code, openedAt: session.openedAt.toISOString(), closedAt: session.closedAt?.toISOString() ?? null, guests: { adults: session.adults, children: session.children, infants: session.infants } },
    bill,
    payments: session.payments.map((p) => ({ amount: p.amount, method: p.method, paidAt: p.paidAt.toISOString() })),
  };
}

export async function notifyPos(sessionId: string) {
  const s = await prisma.tableSession.findUniqueOrThrow({ where: { id: sessionId }, include: { restaurant: true } });
  const settings = parseSettings(s.restaurant.settings);
  if (!settings.posWebhookUrl) return;
  await new WebhookPos(settings.posWebhookUrl, settings.posWebhookSecret).sendBill(await buildPosPayload(sessionId));
}
