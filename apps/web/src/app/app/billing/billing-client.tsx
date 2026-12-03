"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CreditCard, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { openPortal, startCheckout } from "./actions";

/** Redirects the browser to a Stripe-hosted page returned by a server action. */
function useStripeRedirect() {
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const go = (key: string, p: Promise<ActionResult<{ url: string }>>) => {
    setTarget(key);
    start(async () => {
      const r = await p;
      if (!r.ok) {
        setTarget(null);
        return void toast.error(r.error);
      }
      window.location.assign(r.data.url);
    });
  };
  return { pending, target, go };
}

export function PortalButton() {
  const t = useTranslations("admin.billing");
  const { pending, go } = useStripeRedirect();
  return (
    <Button variant="secondary" loading={pending} onClick={() => go("portal", openPortal())}>
      <ExternalLink /> {t("portal")}
    </Button>
  );
}

export function SubscribeButton() {
  const t = useTranslations("admin.billing");
  const { pending, go } = useStripeRedirect();
  return (
    <Button loading={pending} onClick={() => go("checkout", startCheckout())} data-testid="billing-subscribe">
      <CreditCard /> {t("subscribe")}
    </Button>
  );
}
