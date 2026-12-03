"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, CircleAlert, ExternalLink, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAct } from "@/components/backoffice/use-act";
import { PLANS, type PlanId } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";
import { openPortal, startCheckout, switchPlanDemo } from "./actions";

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
  const { pending, go } = useStripeRedirect();
  return (
    <Button variant="secondary" loading={pending} onClick={() => go("portal", openPortal())}>
      <ExternalLink /> Pagos y facturas
    </Button>
  );
}

export function PlanCards({ current, mode, blockers, hasSubscription }: { current: PlanId; mode: "stripe" | "demo"; blockers: Record<PlanId, string[]>; hasSubscription: boolean }) {
  const { pending: demoPending, act } = useAct();
  const [demoTarget, setDemoTarget] = useState<PlanId | null>(null);
  const stripe = useStripeRedirect();
  const currentPrice = PLANS.find((p) => p.id === current)!.priceMonthly;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {PLANS.map((p) => {
        const isCurrent = p.id === current;
        const up = p.priceMonthly > currentPrice;
        const blocked = blockers[p.id] ?? [];
        const busy = (demoPending && demoTarget === p.id) || (stripe.pending && stripe.target === p.id);
        const label = isCurrent ? "Tu plan actual" : up ? `Mejorar a ${p.name}` : `Cambiar a ${p.name}`;
        const onClick = () => {
          if (mode === "stripe") return stripe.go(p.id, startCheckout(p.id));
          if (!up && !confirm(`¿Bajar al plan ${p.name}? Perderás las funciones que no incluye.`)) return;
          setDemoTarget(p.id);
          act(switchPlanDemo(p.id), `Plan cambiado a ${p.name}`, () => setDemoTarget(null));
        };
        return (
          <div
            key={p.id}
            data-testid={`plan-${p.id}`}
            className={cn(
              "surface-card relative flex flex-col gap-4 p-5",
              isCurrent && "border-accent/60 ring-1 ring-accent/40",
              !isCurrent && p.highlighted && "border-border-strong",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl">{p.name}</h3>
              {isCurrent ? <Badge variant="solid"><Check className="size-3" /> Actual</Badge> : p.highlighted ? <Badge variant="accent"><Sparkles className="size-3" /> Más elegido</Badge> : null}
            </div>
            <div>
              <span className="font-display text-4xl tabular">{formatMoney(p.priceMonthly).replace(",00", "")}</span>
              <span className="text-sm text-muted"> /mes + IVA</span>
            </div>
            <p className="text-sm text-muted">{p.tagline}</p>
            <ul className="flex flex-1 flex-col gap-2 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}</li>
              ))}
            </ul>
            {!isCurrent && blocked.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/10 p-3 text-xs text-warning" role="note">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <div className="flex flex-col gap-1">
                  {blocked.map((b) => <span key={b}>{b}</span>)}
                </div>
              </div>
            )}
            <Button
              variant={isCurrent ? "secondary" : up ? "primary" : "outline"}
              disabled={isCurrent || blocked.length > 0 || demoPending || stripe.pending}
              loading={busy}
              onClick={onClick}
              aria-label={isCurrent ? `${p.name}: tu plan actual` : label}
            >
              {!isCurrent && (up ? <ArrowUp /> : <ArrowDown />)}
              {label}
            </Button>
            {!isCurrent && mode === "stripe" && hasSubscription && <p className="-mt-2 text-center text-xs text-subtle">Se abrirá el portal de Stripe con el prorrateo.</p>}
          </div>
        );
      })}
    </div>
  );
}
