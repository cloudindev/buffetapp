"use server";
import { prisma } from "@/server/db";
import { requireOrgCtx, AppError } from "@/server/context";
import { run } from "@/server/action";
import { getAdminT } from "@/i18n/admin";
import { createCheckoutSession, createPortalSession, stripeEnabled } from "@/server/stripe";

/** Stripe Checkout for the plan (or the Customer Portal when a subscription already exists). */
export async function startCheckout() {
  return run(async () => {
    const o = await requireOrgCtx("billing.manage");
    if (!stripeEnabled()) {
      const t = await getAdminT("billing");
      throw new AppError(t("actions.stripeDisabled"), "STRIPE_DISABLED");
    }
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: o.organization.id } });
    // An existing live subscription is managed from the Customer Portal (card, invoices, cancel).
    if (org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED") return { url: await createPortalSession(org.id) };
    return { url: await createCheckoutSession(org.id, o.user.email) };
  });
}

export async function openPortal() {
  return run(async () => {
    const o = await requireOrgCtx("billing.manage");
    return { url: await createPortalSession(o.organization.id) };
  });
}
