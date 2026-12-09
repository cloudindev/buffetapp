import type { BadgeProps } from "./status-badge";

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
const dateTimeFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

export const fmtDate = (d: Date | null | undefined) => (d ? dateFmt.format(d) : "—");
export const fmtDateTime = (d: Date | null | undefined) => (d ? dateTimeFmt.format(d) : "—");

/** "hace 3 días", "hoy", "—" */
export function ago(d: Date | null | undefined, now = new Date()) {
  if (!d) return "—";
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} días`;
  const months = Math.floor(days / 30);
  return months < 12 ? `hace ${months} ${months === 1 ? "mes" : "meses"}` : `hace ${Math.floor(months / 12)} a`;
}

export const STATUS: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  TRIALING: { label: "Prueba", variant: "accent" },
  ACTIVE: { label: "Activa", variant: "success" },
  PAST_DUE: { label: "Impago", variant: "warning" },
  CANCELED: { label: "Cancelada", variant: "danger" },
  INCOMPLETE: { label: "Incompleta", variant: "warning" },
};
