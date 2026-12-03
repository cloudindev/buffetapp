"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AllergenBadge, TagBadge, type AllergenCode, type TagCode } from "@/components/icons/allergen-icons";
import type { GuestCatalog, GuestProduct } from "@/server/services/catalog";
import { BlurImage } from "./blur-image";
import { PriceBadge } from "./product-card";

export function ProductSheet({ p, catalog, flagged, mobile, notes, onClose, onAdd }: { p: GuestProduct | null; catalog: GuestCatalog; flagged: boolean; mobile: boolean; notes: boolean; onClose: () => void; onAdd: (p: GuestProduct, qty: number, note: string | null) => void }) {
  const t = useTranslations("guest");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const allergenName = (c: string) => catalog.allergens.find((a) => a.code === c)?.name ?? c;
  const tagName = (c: string) => catalog.tags.find((a) => a.code === c)?.name ?? c;
  return (
    <Dialog open={!!p} onOpenChange={(o) => { if (!o) { onClose(); setQty(1); setNote(""); } }}>
      <DialogContent
        side={mobile ? "bottom" : "center"}
        className={mobile ? "" : "max-w-xl"}
        aria-describedby={undefined}
        // Focus the sheet itself, not the note field: on phones and tablets that would pop up the keyboard
        // and scroll the dish photo away. The note is optional; diners tap it when they want it.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
        }}
      >
        {p && (
          <>
            <div className="flex-1 overflow-y-auto">
              {(p.images?.full || p.imageUrl) && <BlurImage src={p.images?.full ?? p.imageUrl} blurhash={p.blurhash} alt={p.name} className="aspect-[4/3] w-full" priority />}
              <div className="space-y-4 p-6">
                <div>
                  <div className="flex items-start gap-2 pr-10">
                    {p.number != null && <span className="tabular mt-1 rounded-md bg-surface-3 px-2 py-0.5 text-sm font-bold text-accent">{p.number}</span>}
                    <DialogTitle className="text-2xl">{p.name}</DialogTitle>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <PriceBadge p={p} className="text-sm" />
                    {p.unitsLabel && <span className="text-sm text-muted">{p.unitsLabel}</span>}
                    {p.countsForLimit ? (p.countsAsDishes > 1 && <span className="text-sm text-muted">{t("countsAs", { n: p.countsAsDishes })}</span>) : <span className="text-sm text-muted">{t("doesntCount")}</span>}
                  </div>
                </div>
                {p.description && <p className="text-muted">{p.description}</p>}
                <div>
                  <h3 className="mb-2 text-sm font-medium">{t("allergens")}</h3>
                  {flagged && <p className="mb-2 rounded-lg bg-warning/15 px-3 py-2 text-sm text-warning">⚠️ {t("containsWarning")}</p>}
                  {p.allergens.length ? (
                    <div className="flex flex-wrap gap-2">{p.allergens.map((a) => <AllergenBadge key={a} code={a as AllergenCode} label={allergenName(a)} showLabel />)}</div>
                  ) : (
                    <p className="text-sm text-muted">{t("noAllergens")}</p>
                  )}
                  {p.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{p.tags.map((g) => <TagBadge key={g} code={g as TagCode} label={tagName(g)} showLabel />)}</div>}
                  <p className="mt-3 text-xs text-subtle">{t("allergenDisclaimer")}</p>
                </div>
                {notes && (
                  <label className="block text-sm">
                    <span className="text-muted">{t("note")}</span>
                    <Input className="mt-1" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePlaceholder")} data-testid="sheet-note" />
                  </label>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-border p-4">
              <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
                <button type="button" aria-label="−" className="press grid size-12 place-items-center rounded-full" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="size-5" /></button>
                <span className="tabular w-8 text-center text-xl font-semibold">{qty}</span>
                <button type="button" aria-label="+" className="press grid size-12 place-items-center rounded-full" onClick={() => setQty((q) => Math.min(20, q + 1))}><Plus className="size-5" /></button>
              </div>
              <Button size="xl" className="flex-1" disabled={p.soldOut} data-testid="sheet-add" onClick={() => { onAdd(p, qty, note.trim() || null); setQty(1); setNote(""); onClose(); }}>
                {p.soldOut ? t("soldOut") : t("addN", { n: qty })}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
