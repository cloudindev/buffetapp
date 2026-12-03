import { prisma } from "@/server/db";
import { getOrgCtx, getStaffCtx } from "@/server/context";
import { handler, json } from "@/server/http";
import { now } from "@/server/clock";
import { staffCan } from "@/lib/permissions";
import { cashierBill } from "@/server/services/cashier";
import { renderBillPdf } from "@/server/pdf/bill";

export const dynamic = "force-dynamic";

/**
 * Pre-bill / ticket PDF for a table session. Allowed for a staff PIN session with the
 * "cashier" permission, or a backoffice user with access to the restaurant.
 */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ sessionId: string }> }) => {
  const { sessionId } = await params;
  const session = await prisma.tableSession.findUnique({ where: { id: sessionId }, select: { restaurantId: true } });
  if (!session) return json({ error: "Mesa no encontrada" }, 404);
  const staff = await getStaffCtx({ touch: false });
  let allowed = !!staff && staff.restaurant.id === session.restaurantId && staffCan(staff.staff.role, "cashier", staff.staff.canDiscount);
  if (!allowed) {
    const org = await getOrgCtx();
    allowed = !!org && org.ctx.restaurantIds.includes(session.restaurantId);
  }
  if (!allowed) return json({ error: "No autorizado" }, staff ? 403 : 401);
  const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: session.restaurantId }, select: { name: true, address: true, timezone: true } });
  const bill = await cashierBill(session.restaurantId, sessionId);
  const pdf = await renderBillPdf({ bill, restaurant, printedAt: await now() });
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const name = `${bill.status === "PAID" ? "ticket" : "pre-cuenta"}-mesa-${bill.tableCode}-${bill.shortCode}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
});
