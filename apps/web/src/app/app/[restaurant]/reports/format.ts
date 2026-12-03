import Papa from "papaparse";
import { formatMoney } from "@/lib/money";

/** Intl tag used when no panel locale is given (Spanish, the panel default). */
const DEFAULT_INTL = "es-ES";

const nf = (d: number, intl = DEFAULT_INTL) => new Intl.NumberFormat(intl, { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtInt = (n: number, intl?: string) => nf(0, intl).format(n);
export const fmtDec = (n: number, d = 1, intl?: string) => nf(d, intl).format(n);
export const fmtMoney = (cents: number) => formatMoney(cents);

/** 75 → "1 min 15 s", 4000 → "1 h 07 min" */
export function fmtDuration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 && m < 10 ? `${m} min ${s % 60} s` : `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}
export const fmtMinutes = (min: number | null | undefined) => (min == null ? "—" : fmtDuration(min * 60));

/** "2026-12-03" → "jue 3 dic" (es-ES) */
export function dayLabel(date: string, withWeekday = true, intl = DEFAULT_INTL) {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat(intl, { timeZone: "UTC", ...(withWeekday ? { weekday: "short" } : {}), day: "numeric", month: "short" }).format(d);
}

export function rangeLabel(from: string, to: string, intl = DEFAULT_INTL) {
  if (from === to) return dayLabel(from, true, intl);
  const y = (d: string) => d.slice(0, 4);
  const f = new Intl.DateTimeFormat(intl, { timeZone: "UTC", day: "numeric", month: "short", ...(y(from) !== y(to) ? { year: "numeric" } : {}) });
  const t = new Intl.DateTimeFormat(intl, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  return `${f.format(new Date(`${from}T12:00:00Z`))} – ${t.format(new Date(`${to}T12:00:00Z`))}`;
}

/** Short weekday names, Monday first, capitalised ("Lun", "Mar"… in es-ES). */
export function weekdaysShort(intl = DEFAULT_INTL) {
  const f = new Intl.DateTimeFormat(intl, { timeZone: "UTC", weekday: "short" });
  // 2024-01-01 was a Monday
  return Array.from({ length: 7 }, (_, i) => {
    const s = f.format(new Date(Date.UTC(2024, 0, 1 + i, 12)));
    return s.charAt(0).toLocaleUpperCase(intl) + s.slice(1);
  });
}

/** Formatters bound to a panel Intl tag (see ADMIN_INTL_LOCALE). */
export function formatters(intl = DEFAULT_INTL) {
  return {
    intl,
    fmtInt: (n: number) => fmtInt(n, intl),
    fmtDec: (n: number, d = 1) => fmtDec(n, d, intl),
    dayLabel: (date: string, withWeekday = true) => dayLabel(date, withWeekday, intl),
    rangeLabel: (from: string, to: string) => rangeLabel(from, to, intl),
  };
}
export type Formatters = ReturnType<typeof formatters>;

/** Relative change; null when there is no baseline. */
export function delta(cur: number | null | undefined, prev: number | null | undefined) {
  if (cur == null || prev == null) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return (cur - prev) / Math.abs(prev);
}

// ───────────── CSV (Spanish Excel friendly: ";" separator, decimal comma, UTF-8 BOM)

export type CsvValue = string | number | null | undefined;

export const csvMoney = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
export const csvDec = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? "" : n.toFixed(d).replace(".", ","));

export function downloadCsv(filename: string, header: string[], rows: CsvValue[][]) {
  const csv = Papa.unparse({ fields: header, data: rows.map((r) => r.map((v) => (v == null ? "" : v))) }, { delimiter: ";" });
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
