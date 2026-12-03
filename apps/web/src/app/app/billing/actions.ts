"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireOrgCtx, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { createCheckoutSession, createPortalSession, stripeEnabled } from "@/server/stripe";
import { planBlockers, planUsage } from "@/server/services/billing";
import { planById } from "@/lib/plans";

const planInput = z.enum(["STARTER", "PRO", "BUSINESS"]);

async function assertFits(organizationId: string, plan: z.infer<typeof planInput>) {
  const blockers = planBlockers(await planUsage(organizationId), plan);
  if (blockers.length) {
    throw new AppError(`No puedes pasar a ${planById(plan).name}: ${blockers.join(" ")} Reduce el uso antes de cambiar.`, "PLAN_LIMIT", 402);
  }
}

/** Stripe Checkout for a plan (or the Customer Portal when a subscription already exists). */
export async function startCheckout(plan: z.input<typeof planInput>) {
  return run(async () => {
    const p = planInput.parse(plan);
    const o = await requireOrgCtx("billing.manage");
    if (!stripeEnabled()) throw new AppError("Stripe no está configurado: usa el cambio de plan en modo demo", "STRIPE_DISABLED");
    await assertFits(o.organization.id, p);
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: o.organization.id } });
    // An existing live subscription is changed from the Customer Portal (prorations, invoices).
    if (org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED") return { url: await createPortalSession(org.id) };
    return { url: await createCheckoutSession(org.id, p, o.user.email) };
  });
}

export async function openPortal() {
  return run(async () => {
    const o = await requireOrgCtx("billing.manage");
    return { url: await createPortalSession(o.organization.id) };
  });
}

/**
 * Demo billing (no Stripe keys, docs/DECISIONS.md #11): the OWNER switches plan directly.
 * Limits are still enforced; subscription status and trial are left untouched.
 */
export async function switchPlanDemo(plan: z.input<typeof planInput>) {
  return run(async () => {
    const p = planInput.parse(plan);
    const o = await requireOrgCtx("billing.manage");
    if (stripeEnabled()) throw new AppError("Con Stripe activo, el plan se cambia desde el pago seguro", "STRIPE_ENABLED");
    const from = o.organization.plan;
    if (from === p) return { plan: p, changed: false };
    await assertFits(o.organization.id, p);
    await prisma.organization.update({ where: { id: o.organization.id }, data: { plan: p } });
    await audit(o.ctx, { action: "billing.plan_change", entity: "Organization", entityId: o.organization.id, data: { from, to: p, mode: "demo" } });
    revalidatePath("/app", "layout");
    return { plan: p, changed: true };
  });
}
