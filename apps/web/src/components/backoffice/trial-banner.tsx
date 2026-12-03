import Link from "next/link";

function daysUntil(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - new Date().getTime()) / 86400_000));
}

export function TrialBanner({ org, canBill }: { org: { status: string; trialEndsAt: string | null }; canBill: boolean }) {
  if (org.status === "ACTIVE") return null;
  if (org.status === "TRIALING" && org.trialEndsAt) {
    const days = daysUntil(org.trialEndsAt);
    return (
      <div className="flex items-center justify-center gap-3 border-b border-accent/20 bg-accent-soft px-4 py-2 text-center text-sm text-accent">
        <span>Periodo de prueba: te quedan {days} {days === 1 ? "día" : "días"}.</span>
        {canBill && <Link href="/app/billing" className="font-medium underline underline-offset-4">Elegir plan</Link>}
      </div>
    );
  }
  if (org.status === "PAST_DUE" || org.status === "CANCELED" || org.status === "INCOMPLETE") {
    return (
      <div className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-center text-sm text-danger">
        Hay un problema con tu suscripción. {canBill && <Link href="/app/billing" className="font-medium underline">Revisar facturación</Link>}
      </div>
    );
  }
  return null;
}
