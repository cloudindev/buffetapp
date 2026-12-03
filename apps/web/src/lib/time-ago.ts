const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

/** "hace 5 min", "hace 2 h", "ayer"… relative to `nowMs`. Pure: pass the clock in. */
export function timeAgo(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "Nunca";
  const diff = Math.round((new Date(iso).getTime() - nowMs) / 1000);
  const abs = Math.abs(diff);
  if (abs < 10) return "ahora mismo";
  if (abs < 60) return rtf.format(diff, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}

/** "en 28 min" / "caducado" for expiry countdowns. */
export function expiresIn(iso: string, nowMs: number): string {
  const s = Math.round((new Date(iso).getTime() - nowMs) / 1000);
  if (s <= 0) return "caducado";
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} días`;
}

/** Short "03/12 21:40" in the restaurant's time zone (stable between server and client render). */
export function formatDateTimeEs(iso: string | null | undefined, timeZone: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-ES", { timeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Absolute date for "older than a month" entries, also time-zone stable. */
export function formatDateEs(iso: string, timeZone: string) {
  return new Date(iso).toLocaleDateString("es-ES", { timeZone, day: "numeric", month: "short", year: "numeric" });
}
