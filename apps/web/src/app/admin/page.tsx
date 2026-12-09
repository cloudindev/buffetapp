import Link from "next/link";
import { Search } from "lucide-react";
import { requirePlatformAdmin } from "@/server/context";
import { listOrganizations, platformOverview, ORG_STATUSES, type OrgFilter } from "@/server/services/platform";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STATUS, ago, fmtDate } from "./format";
import { OrgStatus } from "./status-badge";

const FILTERS: { id: OrgFilter; label: string }[] = [
  { id: "all", label: "Todas" },
  ...ORG_STATUSES.map((s) => ({ id: s, label: STATUS[s].label })),
  { id: "trialExpired", label: "Prueba caducada" },
  { id: "suspended", label: "Suspendidas" },
];

function Stat({ label, value, hint, testId }: { label: string; value: React.ReactNode; hint?: React.ReactNode; testId?: string }) {
  return (
    <div className="surface-card p-4" data-testid={testId}>
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular mt-1 font-display text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-subtle">{hint}</p>}
    </div>
  );
}

export default async function PlatformAdminHome({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  await requirePlatformAdmin();
  const { q = "", f } = await searchParams;
  const filter = (FILTERS.some((x) => x.id === f) ? f : "all") as OrgFilter;
  const now = new Date();
  const [ov, orgs] = await Promise.all([platformOverview(now), listOrganizations({ q, filter }, now)]);
  const href = (p: { q?: string; f?: string }) => {
    const sp = new URLSearchParams();
    const qq = p.q ?? q;
    const ff = p.f ?? filter;
    if (qq) sp.set("q", qq);
    if (ff && ff !== "all") sp.set("f", ff);
    const s = sp.toString();
    return s ? `/admin?${s}` : "/admin";
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl">Plataforma</h1>
        <p className="mt-1 text-sm text-muted">Todas las organizaciones de BuffetApp. Actividad de los últimos 30 días.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" aria-label="Resumen">
        <Stat label="Organizaciones" value={ov.organizations} hint={`${ov.newOrgs30d} nuevas en 30 días`} testId="stat-orgs" />
        <Stat label="Restaurantes" value={ov.restaurants} />
        <Stat label="De pago" value={ov.status.ACTIVE} hint={`${ov.status.PAST_DUE} con impago`} />
        <Stat label="En prueba" value={ov.status.TRIALING} hint={`${ov.trialsEndingSoon} acaban en 7 días · ${ov.trialsExpired} caducadas`} />
        <Stat label="Ingresos/mes (est.)" value={formatMoney(ov.mrr).replace(",00", "")} hint="Sin IVA, cuentas activas" />
        <Stat label="Suspendidas" value={ov.suspended} />
        <Stat label="Mesas abiertas" value={ov.sessions30d} hint="30 días" />
        <Stat label="Comensales" value={ov.diners30d} hint="30 días" />
        <Stat label="Rondas enviadas" value={ov.orders30d} hint="30 días" />
      </section>

      <section className="space-y-4" aria-label="Organizaciones">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-2xl">Organizaciones</h2>
          <form action="/admin" className="ml-auto flex w-full max-w-sm items-center gap-2 sm:w-auto">
            {filter !== "all" && <input type="hidden" name="f" value={filter} />}
            <label className="flex h-10 flex-1 items-center gap-2 rounded-full border border-border bg-surface-2 px-3.5 text-sm focus-within:border-border-strong sm:w-72">
              <Search className="size-4 text-subtle" aria-hidden />
              <input name="q" defaultValue={q} placeholder="Nombre, restaurante o email" className="w-full bg-transparent outline-none placeholder:text-subtle" aria-label="Buscar organizaciones" data-testid="admin-search" />
            </label>
          </form>
        </div>
        <nav aria-label="Filtrar por estado" className="scrollbar-none flex gap-1 overflow-x-auto">
          {FILTERS.map((x) => (
            <Link key={x.id} href={href({ f: x.id })} aria-current={filter === x.id ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm", filter === x.id ? "bg-surface-3 text-text" : "text-muted hover:text-text")}>
              {x.label}
            </Link>
          ))}
        </nav>

        {orgs.length ? (
          <div className="surface-card overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm" data-testid="admin-orgs">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-border">
                  <th className="px-4 py-3 font-medium">Organización</th>
                  <th className="px-4 py-3 font-medium">Propietario</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Restaurantes</th>
                  <th className="px-4 py-3 text-right font-medium">Mesas 30 d</th>
                  <th className="px-4 py-3 text-right font-medium">Rondas 30 d</th>
                  <th className="px-4 py-3 font-medium">Última mesa</th>
                  <th className="px-4 py-3 font-medium">Alta</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id} className="border-b border-border last:border-0 hover:bg-surface-2/60" data-testid="admin-org-row">
                    <td className="px-4 py-3">
                      <Link href={`/admin/orgs/${o.id}`} className="font-medium text-text hover:text-accent">{o.name}</Link>
                      <p className="text-xs text-subtle">{o.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      {o.owner ? (
                        <>
                          <p>{o.owner.name}</p>
                          <p className="text-xs text-subtle">{o.owner.email}</p>
                        </>
                      ) : (
                        <span className="text-subtle">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3"><OrgStatus o={o} now={now} /></td>
                    <td className="px-4 py-3 text-muted">{o.restaurants.map((r) => r.name).join(", ") || "—"}</td>
                    <td className="tabular px-4 py-3 text-right">{o.sessions30d}</td>
                    <td className="tabular px-4 py-3 text-right">{o.orders30d}</td>
                    <td className="px-4 py-3 text-muted">{ago(o.lastSessionAt, now)}</td>
                    <td className="px-4 py-3 text-muted">{fmtDate(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="surface-card p-8 text-center text-muted">No hay organizaciones con ese filtro.</p>
        )}
        {orgs.length === 200 && <p className="text-xs text-subtle">Se muestran las 200 más recientes. Usa el buscador para encontrar otras.</p>}
      </section>
    </div>
  );
}
