import type Stripe from "stripe";
import { prisma } from "@/server/db";
import { getStripe, handleStripeEvent } from "@/server/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status });

/**
 * Stripe webhook (https://buffetapp.es/api/stripe/webhook). Verifies the signature against the raw
 * body and is idempotent: the event id is stored in StripeEvent BEFORE processing; a duplicate
 * delivery hits the unique key and is acknowledged without reprocessing. If processing fails the
 * row is removed and we answer 500 so Stripe retries.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripe = getStripe();
  if (!secret || !stripe) return json({ error: "Stripe webhook not configured" }, 503);

  const signature = req.headers.get("stripe-signature");
  if (!signature) return json({ error: "Missing Stripe-Signature header" }, 400);
  const raw = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret);
  } catch (e) {
    return json({ error: `Invalid signature: ${(e as Error).message}` }, 400);
  }

  try {
    await prisma.stripeEvent.create({ data: { id: event.id, type: event.type } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return json({ received: true, duplicate: true });
    throw e;
  }

  try {
    const result = await handleStripeEvent(event, stripe);
    return json({ received: true, result });
  } catch (e) {
    console.error("[stripe] webhook processing failed", event.id, event.type, e);
    await prisma.stripeEvent.delete({ where: { id: event.id } }).catch(() => {});
    return json({ error: "Processing failed" }, 500);
  }
}
