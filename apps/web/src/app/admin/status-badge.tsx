import { Badge } from "@/components/ui/badge";
import { STATUS, fmtDate } from "./format";

export type BadgeProps = React.ComponentProps<typeof Badge>;

/** Subscription status (+ trial end / suspended) of an organization. */
export function OrgStatus({ o, now = new Date() }: { o: { subscriptionStatus: string; trialEndsAt: Date | null; suspendedAt: Date | null }; now?: Date }) {
  const s = STATUS[o.subscriptionStatus] ?? { label: o.subscriptionStatus, variant: "neutral" as const };
  const trialExpired = o.subscriptionStatus === "TRIALING" && o.trialEndsAt && o.trialEndsAt < now;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {o.suspendedAt && <Badge variant="danger">Suspendida</Badge>}
      <Badge variant={trialExpired ? "danger" : s.variant}>{trialExpired ? "Prueba caducada" : s.label}</Badge>
      {o.subscriptionStatus === "TRIALING" && o.trialEndsAt && !trialExpired && <span className="text-xs text-subtle">hasta {fmtDate(o.trialEndsAt)}</span>}
    </span>
  );
}
