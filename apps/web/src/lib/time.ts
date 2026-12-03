/**
 * Timezone helpers built on Intl (no server-only deps, usable on client and in tests).
 * All business rules evaluate wall-clock time in the restaurant timezone.
 */

export type LocalParts = {
  /** YYYY-MM-DD in the target timezone */
  date: string;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** minutes since local midnight */
  minutes: number;
  hour: number;
  minute: number;
};

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(timeZone: string) {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function localParts(at: Date, timeZone: string): LocalParts {
  const parts = Object.fromEntries(dtf(timeZone).formatToParts(at).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAYS[parts.weekday as string],
    hour,
    minute,
    minutes: hour * 60 + minute,
  };
}

/** "HH:mm" → minutes since midnight. "24:00" allowed (= 1440). */
export function parseHHmm(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Invalid time "${s}"`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Invalid time "${s}"`);
  return h * 60 + min;
}

export function formatHHmm(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Adds days to a YYYY-MM-DD calendar date (pure calendar arithmetic, DST-safe). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Weekday (0=Sun) of a YYYY-MM-DD calendar date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Converts a wall-clock time in a timezone to a UTC Date.
 * Handles DST by iterating on the offset (two passes are enough for real zones).
 */
export function zonedToUtc(date: string, hhmm: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const mins = parseHHmm(hhmm);
  const wanted = Date.UTC(y, mo - 1, d, Math.floor(mins / 60), mins % 60);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(guess), timeZone);
    const [py, pm, pd] = p.date.split("-").map(Number);
    const asUtc = Date.UTC(py, pm - 1, pd, p.hour, p.minute);
    const diff = wanted - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export function formatLocal(at: Date, timeZone: string, locale = "es-ES", opts?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, { timeZone, ...(opts ?? { hour: "2-digit", minute: "2-digit" }) }).format(at);
}

export function formatCountdown(totalSeconds: number) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Service (lunch / dinner) bucket for reports. */
export function serviceOf(minutes: number): "LUNCH" | "DINNER" | "OTHER" {
  if (minutes >= 11 * 60 && minutes < 17 * 60 + 30) return "LUNCH";
  if (minutes >= 19 * 60 || minutes < 2 * 60) return "DINNER";
  return "OTHER";
}
