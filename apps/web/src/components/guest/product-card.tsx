"use client";
import { useTranslations } from "next-intl";
import { Plus, AlertTriangle } from "lucide-react";
import { AllergenBadge, TagBadge, type AllergenCode, type TagCode } from "@/components/icons/allergen-icons";
import type { GuestProduct } from "@/server/services/catalog";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { BlurImage } from "./blur-image";

/** Price badge: never shows "€0" — included dishes say "Incluido", supplements "+2,50 €". */
export function PriceBadge({ p, className }: { p: GuestProduct; className?: string }) {
  const t = useTranslations("guest");
  const o = p.offer;
  if (!o || o.priceMode === "INCLUDED" || o.unitPrice <= 0) return <span className={cn("rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success", className)}>{t("included")}</span>;
  return (
    <span className={cn("tabular rounded-full px-2 py-0.5 text-xs font-semibold", o.priceMode === "SUPPLEMENT" ? "bg-accent-soft text-accent" : "bg-surface-3 text-text", className)}>
      {o.priceMode === "SUPPLEMENT" ? "+" : ""}
      {formatMoney(o.unitPrice)}
    </span>
  );
}

export function ProductCard({ p, inCart, flagged, onOpen, onAdd, compact, labels }: { p: GuestProduct; inCart: number; flagged: boolean; onOpen: () => void; onAdd: () => void; compact?: boolean; labels: Record<string, string> }) {
  const t = useTranslations("guest");
  const hasImg = !!(p.images?.card || p.imageUrl);
  return (
    <div className={cn("group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-surface", (p.soldOut || flagged) && "opacity-55")} data-testid="product-card" data-number={p.number ?? undefined}>
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left" aria-label={p.name}>
        {hasImg ? (
          <BlurImage src={p.images?.card ?? p.imageUrl} blurhash={p.blurhash} alt={p.name} className="aspect-[4/3] w-full" />
        ) : !compact ? (
          <div className="grid aspect-[4/3] w-full place-items-center bg-surface-2 font-display text-4xl text-subtle">{p.number ?? "·"}</div>
        ) : null}
        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <div className="flex items-start gap-2">
            {p.number != null && <span className="tabular rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-bold text-accent">{p.number}</span>}
            <p className="line-clamp-2 flex-1 text-[0.95rem] leading-snug font-medium">{p.name}</p>
          </div>
          {p.unitsLabel && <p className="text-xs text-muted">{p.unitsLabel}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
            <PriceBadge p={p} />
            {p.soldOut && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-medium text-danger">{t("soldOut")}</span>}
            {flagged && <AlertTriangle className="size-4 text-warning" aria-label={t("containsWarning")} />}
          </div>
          {(p.allergens.length > 0 || p.tags.length > 0) && (
            <div className="flex flex-wrap items-center gap-1">
              {p.allergens.slice(0, 6).map((a) => <AllergenBadge key={a} code={a as AllergenCode} label={labels[a] ?? a} size="sm" />)}
              {p.allergens.length > 6 && <span className="text-xs text-muted">+{p.allergens.length - 6}</span>}
              {p.tags.length > 0 && <span className="mx-0.5 h-3 w-px bg-border-strong" />}
              {p.tags.slice(0, 3).map((g) => <TagBadge key={g} code={g as TagCode} label={labels[g] ?? g} size="sm" />)}
            </div>
          )}
        </div>
      </button>
      <button
        type="button"
        onClick={onAdd}
        disabled={p.soldOut}
        aria-label={`${t("add")} ${p.name}`}
        data-testid="product-add"
        className="press absolute top-2 right-2 grid size-12 place-items-center rounded-full bg-accent text-accent-fg shadow-lg disabled:hidden"
      >
        {inCart > 0 ? <span className="tabular text-lg font-bold">{inCart}</span> : <Plus className="size-6" />}
      </button>
    </div>
  );
}
