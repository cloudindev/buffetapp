import "server-only";
import Stripe from "stripe";
import { prisma } from "./db";
import { audit } from "./audit";
import { AppError } from "./context";
import { PLAN, type PlanId } from "@/lib/plans";
import type { SubscriptionStatus } from "@/generated/prisma/client";

/**
 * Stripe Billing for the SaaS subscription (see docs/BILLING.md).
 * Single all-inclusive plan billed per restaurant (DECISIONS #29): one recurring price, and the
 * subscription quantity follows the number of restaurants.
 * Everything is optional: without STRIPE_SECRET_KEY + the price id the app runs in "demo billing"
 * mode (docs/DECISIONS.md #11).
 */

const appUrl = () => (process.env.APP_URL ?? "http://localhost:3100").replace(/\/$/, "");

let client: Stripe | null | undefined;

/** Lazy Stripe client; null when STRIPE_SECRET_KEY is not configured. */
export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  client = key ? new Stripe(key, { appInfo: { name: "BuffetApp", url: "https://buffetapp.es" }, maxNetworkRetries: 2 }) : null;
  return client;
}

/** The recurring per-restaurant price (STRIPE_PRICE; STRIPE_PRICE_PRO is accepted for older setups). */
export function priceId(): string | null {
  return process.env.STRIPE_PRICE || process.env.STRIPE_PRICE_PRO || null;
}

export function stripeConfig() {
  return { secretKey: !!process.env.STRIPE_SECRET_KEY, webhookSecret: !!process.env.STRIPE_WEBHOOK_SECRET, price: !!priceId() };
}

/** Stripe checkout is usable: secret key and price id are configured. */
export function stripeEnabled() {
  const c = stripeConfig();
  return c.secretKey && c.price;
}

function requireStripe(): Stripe {
  const s = stripeEnabled() ? getStripe() : null;
  if (!s) throw new AppError("La facturación con Stripe no está configurada", "STRIPE_DISABLED", 503);
  return s;
}

export function mapSubscriptionStatus(s: Stripe.Subscription.Status): SubscriptionStatus {
  switch (s) {
    case "trialing":
      return "TRIALING";
    case "active":
      return "ACTIVE";
    case "past_due":
    case "unpaid":
      return "PAST_DUE";
    case "canceled":
    case "incomplete_expired":
      return "CANCELED";
    default:
      return "INCOMPLETE"; // incomplete, paused
  }
}

/** Whole days of trial left (0 when not trialing or already expired). */
export function trialDaysLeft(org: { subscriptionStatus: string; trialEndsAt: Date | null }, now = Date.now()) {
  if (org.subscriptionStatus !== "TRIALING" || !org.trialEndsAt) return 0;
  return Math.max(0, Math.ceil((org.trialEndsAt.getTime() - now) / 86400_000));
}

async function ensureCustomer(stripe: Stripe, orgId: string, email: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const customer = await stripe.customers.create(
    { name: org.name, email, metadata: { organizationId: org.id } },
    { idempotencyKey: `customer-${org.id}` },
  );
  // Only set it if nobody else did in the meantime (double click / two tabs).
  const { count } = await prisma.organization.updateMany({ where: { id: org.id, stripeCustomerId: null }, data: { stripeCustomerId: customer.id } });
  if (count === 0) {
    const again = await prisma.organization.findUniqueOrThrow({ where: { id: org.id } });
    return again.stripeCustomerId!;
  }
  return customer.id;
}

const restaurantCount = async (orgId: string) => Math.max(1, await prisma.restaurant.count({ where: { organizationId: orgId } }));

/** Checkout Session for the plan, one unit per restaurant. Keeps the remaining in-app trial days. Returns the URL. */
export async function createCheckoutSession(orgId: string, email: string): Promise<string> {
  const stripe = requireStripe();
  const price = priceId()!;
  const plan = PLAN.id;
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
  const customer = await ensureCustomer(stripe, org.id, email);
  const trialDays = trialDaysLeft(org);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: org.id,
    line_items: [{ price, quantity: await restaurantCount(org.id) }],
    metadata: { organizationId: org.id, plan },
    subscription_data: {
      metadata: { organizationId: org.id, plan },
      ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
    },
    allow_promotion_codes: true,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    customer_update: { address: "auto", name: "auto" },
    ...(process.env.STRIPE_AUTOMATIC_TAX === "true" ? { automatic_tax: { enabled: true } } : {}),
    locale: "es",
    success_url: `${appUrl()}/app/billing?status=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/app/billing?status=cancelled`,
  });
  if (!session.url) throw new AppError("Stripe no devolvió la página de pago", "STRIPE_ERROR", 502);
  return session.url;
}

/**
 * Keeps the subscription quantity equal to the number of restaurants (called after a restaurant is
 * created or deleted). Prorated by Stripe. Never throws: a failure is logged and audited, and the
 * next call (or the billing page) fixes it.
 */
export async function syncRestaurantQuantity(orgId: string): Promise<void> {
  const stripe = stripeEnabled() ? getStripe() : null;
  if (!stripe) return;
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org?.stripeSubscriptionId || org.subscriptionStatus === "CANCELED") return;
  try {
    const sub = await stripe.subscriptions.retrieve(org.stripeSubscriptionId);
    const item = sub.items.data[0];
    const quantity = await restaurantCount(org.id);
    if (!item || item.quantity === quantity) return;
    await stripe.subscriptions.update(sub.id, { items: [{ id: item.id, quantity }], proration_behavior: "create_prorations" });
    await audit(
      { organizationId: org.id, actor: { type: "system", id: "system", name: "Stripe" } },
      { action: "billing.quantity_sync", entity: "Organization", entityId: org.id, data: { subscription: sub.id, from: item.quantity, to: quantity } },
    );
  } catch (e) {
    console.error("[stripe] quantity sync failed", e);
    await audit(
      { organizationId: org.id, actor: { type: "system", id: "system", name: "Stripe" } },
      { action: "billing.quantity_sync_failed", entity: "Organization", entityId: org.id, data: { error: e instanceof Error ? e.message : String(e) } },
    ).catch(() => {});
  }
}

/** Customer Portal (change card, invoices, cancel). Returns the URL. */
export async function createPortalSession(orgId: string): Promise<string> {
  const stripe = requireStripe();
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
  if (!org.stripeCustomerId) throw new AppError("Aún no tienes una suscripción en Stripe. Actívala primero.", "NO_CUSTOMER");
  const session = await stripe.billingPortal.sessions.create({ customer: org.stripeCustomerId, return_url: `${appUrl()}/app/billing`, locale: "es" });
  return session.url;
}

// ───────────────────────────── Webhook handling ─────────────────────────────

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));

function periodEndOf(sub: Stripe.Subscription): Date | null {
  // Since API 2025-03-31 the period lives on each subscription item.
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const ts = item?.current_period_end ?? legacy;
  return ts ? new Date(ts * 1000) : null;
}

async function findOrgFor(sub: Stripe.Subscription, hint?: string | null) {
  const customerId = idOf(sub.customer);
  const candidates = [hint, sub.metadata?.organizationId].filter((x): x is string => !!x);
  for (const id of candidates) {
    const org = await prisma.organization.findUnique({ where: { id } });
    if (org) return org;
  }
  return (
    (await prisma.organization.findUnique({ where: { stripeSubscriptionId: sub.id } })) ??
    (customerId ? await prisma.organization.findUnique({ where: { stripeCustomerId: customerId } }) : null)
  );
}

/** Mirrors a Stripe subscription onto the Organization (plan, status, ids, period end). */
export async function syncSubscription(sub: Stripe.Subscription, orgHint?: string | null) {
  const org = await findOrgFor(sub, orgHint);
  if (!org) return { matched: false as const };
  const status = mapSubscriptionStatus(sub.status);
  const ended = status === "CANCELED";
  const customerId = idOf(sub.customer);
  // A newer subscription may already be linked: ignore events of an old, ended one.
  if (ended && org.stripeSubscriptionId && org.stripeSubscriptionId !== sub.id) return { matched: true as const, ignored: true };
  const data = {
    plan: PLAN.id as PlanId,
    subscriptionStatus: status,
    stripeSubscriptionId: ended ? null : sub.id,
    stripeCustomerId: org.stripeCustomerId ?? customerId,
    currentPeriodEnd: ended ? null : periodEndOf(sub),
    ...(status === "TRIALING" && sub.trial_end ? { trialEndsAt: new Date(sub.trial_end * 1000) } : {}),
  };
  await prisma.organization.update({ where: { id: org.id }, data });
  await audit(
    { organizationId: org.id, actor: { type: "system", id: "system", name: "Stripe" } },
    { action: "billing.subscription_sync", entity: "Organization", entityId: org.id, data: { subscription: sub.id, stripeStatus: sub.status, status, plan: data.plan } },
  );
  return { matched: true as const, organizationId: org.id, plan: data.plan, status };
}

export const HANDLED_EVENTS = ["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"] as const;

/** Applies a verified Stripe event. Throws on transient errors so Stripe retries. */
export async function handleStripeEvent(event: Stripe.Event, stripe: Stripe | null = getStripe()) {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      if (s.mode !== "subscription") return { skipped: "not a subscription checkout" };
      const orgId = s.client_reference_id ?? s.metadata?.organizationId ?? null;
      const customerId = idOf(s.customer);
      if (orgId && customerId) {
        await prisma.organization.updateMany({ where: { id: orgId, stripeCustomerId: null }, data: { stripeCustomerId: customerId } });
      }
      const subId = idOf(s.subscription);
      if (!subId) return { skipped: "no subscription" };
      const sub = typeof s.subscription === "object" && s.subscription ? s.subscription : await stripe!.subscriptions.retrieve(subId);
      return syncSubscription(sub, orgId);
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return syncSubscription(event.data.object);
    default:
      return { skipped: `unhandled ${event.type}` };
  }
}
