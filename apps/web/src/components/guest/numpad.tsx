"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Delete, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GuestProduct } from "@/server/services/catalog";
import { cn } from "@/lib/utils";

/** Quick order by menu number ("91 × 2"): buffets customers order by number. */
export function NumberPad({ byNumber, onAdd, className }: { byNumber: Map<number, GuestProduct>; onAdd: (p: GuestProduct, qty: number) => void; className?: string }) {
  const t = useTranslations("guest");
  const [num, setNum] = useState("");
  const [qty, setQty] = useState(1);
  const p = num ? byNumber.get(Number(num)) : undefined;
  const press = (d: string) => setNum((n) => (n + d).replace(/^0+/, "").slice(0, 4));
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex min-h-24 flex-col items-center justify-center rounded-2xl bg-surface-2 p-3 text-center">
        <p className="tabular font-display text-5xl" data-testid="numpad-display">{num || "—"}</p>
        <p className={cn("mt-1 line-clamp-1 text-sm", p ? "text-text" : "text-muted")}>
          {num ? (p ? `${p.name}${p.soldOut ? ` · ${t("soldOut")}` : ""}` : t("numberNotFound", { n: num })) : t("byNumber")}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="press h-16 rounded-2xl bg-surface-2 text-2xl font-medium tabular hover:bg-surface-3">{d}</button>
        ))}
        <button type="button" onClick={() => { setNum(""); setQty(1); }} className="press h-16 rounded-2xl bg-surface-2 text-sm text-muted">C</button>
        <button type="button" onClick={() => press("0")} className="press h-16 rounded-2xl bg-surface-2 text-2xl font-medium tabular">0</button>
        <button type="button" aria-label="Borrar" onClick={() => setNum((n) => n.slice(0, -1))} className="press grid h-16 place-items-center rounded-2xl bg-surface-2"><Delete className="size-6" /></button>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-full bg-surface-2 p-1">
          <button type="button" aria-label="−" className="press grid size-12 place-items-center rounded-full" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="size-5" /></button>
          <span className="tabular w-8 text-center text-xl font-semibold">×{qty}</span>
          <button type="button" aria-label="+" className="press grid size-12 place-items-center rounded-full" onClick={() => setQty((q) => Math.min(20, q + 1))}><Plus className="size-5" /></button>
        </div>
        <Button size="xl" className="flex-1" disabled={!p || p.soldOut} data-testid="numpad-add" onClick={() => { if (p) { onAdd(p, qty); setNum(""); setQty(1); } }}>
          {t("add")}
        </Button>
      </div>
    </div>
  );
}
