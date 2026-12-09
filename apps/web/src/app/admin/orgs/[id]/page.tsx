import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, ShieldAlert } from "lucide-react";
import { requirePlatformAdmin } from "@/server/context";
import { organizationDetail } from "@/server/services/platform";
import { AUDIT_LABELS } from "@/server/audit";
import { Badge } from "@/components/ui/badge";
import { monthlyTotal } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { ago, fmtDate, fmtDateTime } from "../../format";
import { OrgStatus } from "../../status-badge";
import { OrgActions } from "./org-actions";

const ROLE: Record<string, string> = { OWNER: "Propietario", ADMIN: "Administrador", MANAGER: "Encargado" };

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

export default async function PlatformOrgPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  const now = new Date();
  const o = await organizationDetail(id, now);
  if (!o) notFound();
  const stripeManaged = !!o.stripeSubscriptionId && o.subscriptionStatus !== "CANCELED";

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
          <ArrowLeft className="size-4" /> Organizaciones
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl" data-testid="admin-org-name">{o.name}</h1>
            <div className="mt-2"><OrgStatus o={o} now={now} /></div>
          </div>
          <OrgActions org={{ id: o.id, name: o.name, suspended: !!o.suspendedAt, stripeManaged }} />
        </div>
      </div>

      {o.suspendedAt && (
        <div className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm" data-testid="admin-suspended-banner">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-danger" />
          <div>
            <p className="font-medium text-danger">Suspendida desde el {fmtDateTime(o.suspendedAt)}</p>
            <p className="mt-0.5 text-muted">Motivo: {o.suspendedReason}</p>
          </div>
        </div>
      )}

      <section className="surface-card p-5" aria-label="Datos de la cuenta">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Slug">{o.slug}</Info>
          <Info label="Alta">{fmtDate(o.createdAt)}</Info>
          <Info label="Fin de la prueba">{fmtDate(o.trialEndsAt)}</Info>
          <Info label="Fin del periodo pagado">{fmtDate(o.currentPeriodEnd)}</Info>
          <Info label="Cuota mensual">{formatMoney(monthlyTotal(o.restaurants.length))} + IVA</Info>
          <Info label="Cliente Stripe">
            {o.stripeCustomerId ? (
              <a className="inline-flex items-center gap-1 text-accent" href={`https://dashboard.stripe.com/customers/${o.stripeCustomerId}`} target="_blank" rel="noreferrer">
                {o.stripeCustomerId} <ExternalLink className="size-3.5" />
              </a>
            ) : (
              "—"
            )}
          </Info>
          <Info label="Suscripción Stripe">{o.stripeSubscriptionId ?? "—"}</Info>
          <Info label="ID">{o.id}</Info>
        </dl>
      </section>

      <section className="space-y-3" aria-label="Restaurantes">
        <h2 className="font-display text-2xl">Restaurantes</h2>
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Restaurante</th>
                <th className="px-4 py-3 text-right font-medium">Mesas</th>
                <th className="px-4 py-3 text-right font-medium">Platos</th>
                <th className="px-4 py-3 text-right font-medium">Personal</th>
                <th className="px-4 py-3 text-right font-medium">Dispositivos</th>
                <th className="px-4 py-3 font-medium">Último dispositivo</th>
                <th className="px-4 py-3 text-right font-medium">Mesas 30 d</th>
                <th className="px-4 py-3 text-right font-medium">Rondas 30 d</th>
                <th className="px-4 py-3 font-medium">Última mesa</th>
              </tr>
            </thead>
            <tbody>
              {o.restaurants.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {r.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.logoUrl} alt="" className="size-8 rounded-lg object-cover" />
                      ) : (
                        <span className="size-8 rounded-lg bg-surface-3" />
                      )}
                      <div>
                        <a href={`/${r.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:text-accent">
                          {r.name} <ExternalLink className="size-3 text-subtle" />
                        </a>
                        <p className="text-xs text-subtle">{r.slug} · alta {fmtDate(r.createdAt)}{!r.active && " · inactivo"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="tabular px-4 py-3 text-right">{r.counts.tables}</td>
                  <td className="tabular px-4 py-3 text-right">{r.counts.products}</td>
                  <td className="tabular px-4 py-3 text-right">{r.counts.staff}</td>
                  <td className="tabular px-4 py-3 text-right">{r.counts.devices}</td>
                  <td className="px-4 py-3 text-muted">{ago(r.deviceLastSeenAt, now)}</td>
                  <td className="tabular px-4 py-3 text-right">{r.sessions30d}</td>
                  <td className="tabular px-4 py-3 text-right">{r.orders30d}</td>
                  <td className="px-4 py-3 text-muted">{ago(r.lastSessionAt, now)}</td>
                </tr>
              ))}
              {!o.restaurants.length && (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-muted">Sin restaurantes todavía.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" aria-label="Usuarios">
        <h2 className="font-display text-2xl">Usuarios del panel</h2>
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Rol</th>
                <th className="px-4 py-3 font-medium">2FA</th>
                <th className="px-4 py-3 font-medium">Último acceso</th>
                <th className="px-4 py-3 font-medium">Alta</th>
              </tr>
            </thead>
            <tbody>
              {o.members.map((m) => (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">{m.name}</td>
                  <td className="px-4 py-3"><a href={`mailto:${m.email}`} className="hover:text-accent">{m.email}</a></td>
                  <td className="px-4 py-3">{ROLE[m.role] ?? m.role}</td>
                  <td className="px-4 py-3">{m.twoFactorEnabled ? <Badge variant="success">Sí</Badge> : <span className="text-subtle">No</span>}</td>
                  <td className="px-4 py-3 text-muted">{ago(m.lastSeenAt, now)}</td>
                  <td className="px-4 py-3 text-muted">{fmtDate(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" aria-label="Historial de soporte">
        <h2 className="font-display text-2xl">Historial de soporte</h2>
        {o.auditLogs.length ? (
          <ul className="surface-card divide-y divide-border" data-testid="admin-history">
            {o.auditLogs.map((l) => {
              const d = (l.data ?? {}) as { days?: number; until?: string; reason?: string };
              return (
                <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 text-sm">
                  <span className="text-muted">{fmtDateTime(l.createdAt)}</span>
                  <span className="font-medium">{AUDIT_LABELS[l.action] ?? l.action}</span>
                  {d.days && d.until && <span className="text-muted">+{d.days} días, hasta el {fmtDate(new Date(d.until))}</span>}
                  {d.reason && <span className="text-muted">«{d.reason}»</span>}
                  <span className="ml-auto text-xs text-subtle">{l.actorName}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="surface-card p-5 text-sm text-muted">Sin acciones de soporte todavía.</p>
        )}
      </section>
    </div>
  );
}
