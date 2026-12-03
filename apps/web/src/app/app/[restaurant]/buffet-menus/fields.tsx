"use client";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { centsToInput, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { TIME_RE } from "./types";

function parseCents(s: string): number | null {
  if (!s.trim()) return null;
  try {
    const c = parseMoney(s);
    return c >= 0 ? c : null;
  } catch {
    return null;
  }
}

export function currencySymbol(currency: string) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
}

type Base = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type">;

/** Euro amount input (integer cents in/out). Accepts "18,90", "18.90" or "18". */
export function MoneyInput({ value, onChange, currency = "EUR", allowEmpty, className, ...props }: Base & { value: number | null; onChange: (cents: number | null) => void; currency?: string; allowEmpty?: boolean }) {
  const [text, setText] = useState(centsToInput(value));
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    if (parseCents(text) !== value) setText(centsToInput(value));
  }
  const parsed = parseCents(text);
  const invalid = text.trim() ? parsed == null : !allowEmpty;
  return (
    <div className={cn("relative", className)}>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={invalid || undefined}
        className="tabular pr-8 text-right"
        onChange={(e) => {
          setText(e.target.value);
          const c = parseCents(e.target.value);
          if (c != null) onChange(c);
          else if (!e.target.value.trim() && allowEmpty) onChange(null);
        }}
        onBlur={(e) => {
          if (parsed != null) setText(centsToInput(parsed));
          props.onBlur?.(e);
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">{currencySymbol(currency)}</span>
    </div>
  );
}

function normalizeTime(s: string): string | null {
  const t = s.trim().replace(/[.h]/, ":");
  let m = /^(\d{1,2}):?(\d{2})$/.exec(t);
  if (!m && /^\d{1,2}$/.test(t)) m = [t, t, "00"] as unknown as RegExpExecArray;
  if (!m) return null;
  const out = `${m[1]!.padStart(2, "0")}:${m[2]}`;
  return TIME_RE.test(out) ? out : null;
}

/** 24h "HH:mm" text input (native time inputs show AM/PM in some browser locales). */
export function TimeInput({ value, onChange, className, ...props }: Base & { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    if (normalizeTime(text) !== value) setText(value);
  }
  const valid = normalizeTime(text) != null;
  return (
    <Input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:mm"
      maxLength={5}
      value={text}
      aria-invalid={!valid || undefined}
      className={cn("tabular text-center", className)}
      onChange={(e) => {
        setText(e.target.value);
        const n = normalizeTime(e.target.value);
        if (n && e.target.value.length >= 4) onChange(n);
      }}
      onBlur={(e) => {
        const n = normalizeTime(text);
        if (n) {
          setText(n);
          if (n !== value) onChange(n);
        }
        props.onBlur?.(e);
      }}
    />
  );
}

/** Integer input where empty means null. */
export function IntInput({ value, onChange, min = 0, max = 999, className, ...props }: Base & { value: number | null; onChange: (v: number | null) => void; min?: number; max?: number }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    const cur = text.trim() === "" ? null : Number(text);
    if (cur !== value) setText(value == null ? "" : String(value));
  }
  const n = text.trim() === "" ? null : Number(text);
  const invalid = n != null && (!Number.isInteger(n) || n < min || n > max);
  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      value={text}
      aria-invalid={invalid || undefined}
      className={cn("tabular", className)}
      onChange={(e) => {
        setText(e.target.value);
        const v = e.target.value.trim() === "" ? null : Number(e.target.value);
        if (v == null || (Number.isInteger(v) && v >= min && v <= max)) onChange(v);
      }}
    />
  );
}
