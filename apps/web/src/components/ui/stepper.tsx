"use client";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Large touch stepper (≥56px targets) for guests counts and quantities. */
export function Stepper({ value, onChange, min = 0, max = 99, label, hint, size = "lg", className }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label?: React.ReactNode; hint?: React.ReactNode; size?: "md" | "lg"; className?: string }) {
  const btn = size === "lg" ? "size-14" : "size-10";
  const what = typeof label === "string" ? ` ${label.toLowerCase()}` : "";
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      {label && (
        <div className="flex flex-col">
          <span className="text-base font-medium">{label}</span>
          {hint && <span className="text-xs text-muted">{hint}</span>}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" aria-label={what ? `Quitar${what}` : "Menos"} className={cn("press grid place-items-center rounded-full border border-border bg-surface-2 text-text disabled:opacity-30", btn)} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          <Minus className="size-5" />
        </button>
        <span className={cn("tabular w-10 text-center font-semibold", size === "lg" ? "text-3xl" : "text-xl")} aria-live="polite">
          {value}
        </span>
        <button type="button" aria-label={what ? `Añadir${what}` : "Más"} className={cn("press grid place-items-center rounded-full bg-accent text-accent-fg disabled:opacity-30", btn)} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          <Plus className="size-5" />
        </button>
      </div>
    </div>
  );
}
