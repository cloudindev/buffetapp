"use client";
import { Fragment, useDeferredValue, useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FileDown, Search, ShieldCheck, WheatOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { AllergenBadge, type AllergenCode } from "@/components/icons/allergen-icons";
import { CategoryIcon } from "@/components/backoffice/category-icon";
import { cn } from "@/lib/utils";
import { setProductAllergen } from "./actions";

type Category = { id: string; name: string; icon: string | null; active: boolean };
type Product = { id: string; categoryId: string; number: number | null; name: string; allergens: string[]; active: boolean };
type Allergen = { code: string; name: string };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export function AllergenMatrix({ restaurantId, slug, categories, products, allergens }: { restaurantId: string; slug: string; categories: Category[]; products: Product[]; allergens: Allergen[] }) {
  const t = useTranslations("admin.allergens");
  const tc = useTranslations("admin.common");
  const [items, apply] = useOptimistic(products, (state: Product[], op: { id: string; allergens: string[] }) => state.map((p) => (p.id === op.id ? { ...p, allergens: op.allergens } : p)));
  const [, start] = useTransition();
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const q = norm(useDeferredValue(query));
  const [includeHidden, setIncludeHidden] = useState(false);
  const [edit, setEdit] = useState(false);

  const catActive = useMemo(() => new Map(categories.map((c) => [c.id, c.active])), [categories]);
  const groups = useMemo(() => {
    return categories
      .filter((c) => category === "all" || c.id === category)
      .map((c) => ({
        cat: c,
        rows: items.filter((p) => p.categoryId === c.id && (includeHidden || (p.active && c.active)) && (!q || (p.number != null && String(p.number) === q) || norm(p.name).includes(q))),
      }))
      .filter((g) => g.rows.length > 0);
  }, [categories, items, category, includeHidden, q]);

  const visible = groups.flatMap((g) => g.rows);
  const totals = allergens.map((a) => visible.filter((p) => p.allergens.includes(a.code)).length);
  const withoutAllergens = visible.filter((p) => p.allergens.length === 0).length;
  const visibleOnMenu = items.filter((p) => p.active && catActive.get(p.categoryId)).length;

  const pdfHref = `/app/${slug}/allergens/pdf?${new URLSearchParams({ ...(category !== "all" ? { category } : {}), ...(includeHidden ? { hidden: "1" } : {}) }).toString()}`;

  const toggle = (p: Product, code: string) => {
    const on = !p.allergens.includes(code);
    const next = on ? [...p.allergens, code] : p.allergens.filter((c) => c !== code);
    start(async () => {
      apply({ id: p.id, allergens: next });
      const r = await setProductAllergen({ restaurantId, productId: p.id, code: code as AllergenCode, on });
      if (!r.ok) toast.error(r.error);
    });
  };

  if (!products.length) {
    return <EmptyState icon={<WheatOff />} title={t("empty.title")} description={t("empty.description")} action={<Button asChild><Link href={`/app/${slug}/menu`}>{t("empty.goToMenu")}</Link></Button>} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <Input type="text" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("filter.searchPlaceholder")} aria-label={t("filter.searchAria")} className="pl-10 pr-9" />
          {query && (
            <button className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-subtle hover:bg-surface-3 hover:text-text" onClick={() => setQuery("")} aria-label={t("filter.clearSearch")}>
              <X className="size-4" />
            </button>
          )}
        </div>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("filter.categoryAria")} className="w-full sm:w-56">
          <option value="all">{t("filter.allCategories")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.active ? c.name : t("filter.hiddenCategory", { name: c.name })}
            </option>
          ))}
        </NativeSelect>
        <label className="flex h-10 items-center gap-2 rounded-full px-2 text-sm text-muted">
          <Switch checked={includeHidden} onCheckedChange={setIncludeHidden} aria-label={t("filter.includeHiddenAria")} /> {t("filter.includeHidden")}
        </label>
        <label className="flex h-10 items-center gap-2 rounded-full px-2 text-sm text-muted">
          <Switch checked={edit} onCheckedChange={setEdit} aria-label={t("filter.editInTable")} data-testid="edit-matrix" /> {t("filter.editInTable")}
        </label>
        <Button asChild className="ml-auto" data-testid="allergen-pdf">
          <a href={pdfHref} download>
            <FileDown /> {t("filter.pdf")}
          </a>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-subtle">
        <span className="tabular">{includeHidden ? t("stats.products", { count: visible.length }) : t("stats.productsVisible", { count: visible.length, total: visibleOnMenu })}</span>
        {withoutAllergens > 0 && <span className="tabular">{t("stats.withoutAllergens", { count: withoutAllergens })}</span>}
        {edit ? <span className="text-accent">{t("stats.editHint")}</span> : <span className="flex items-center gap-1"><ShieldCheck className="size-3.5" /> {t("stats.reviewHint")}</span>}
      </div>

      {groups.length === 0 ? (
        <EmptyState icon={<Search />} title={tc("noResults")} description={t("noResults.description")} action={<Button variant="secondary" onClick={() => { setQuery(""); setCategory("all"); }}>{t("noResults.clear")}</Button>} />
      ) : (
        <Card className="overflow-hidden">
          <div className="max-h-[calc(100dvh-15rem)] min-h-80 overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 top-0 z-30 w-12 border-b border-border bg-surface px-3 text-left text-[11px] font-medium uppercase tracking-wide text-subtle">{t("table.number")}</th>
                  <th scope="col" className="sticky left-12 top-0 z-30 min-w-56 border-b border-r border-border bg-surface px-3 text-left text-[11px] font-medium uppercase tracking-wide text-subtle">{t("table.product")}</th>
                  {allergens.map((a) => (
                    <th key={a.code} scope="col" className="sticky top-0 z-20 w-11 min-w-11 border-b border-border bg-surface px-0.5 pb-2 pt-3 align-bottom font-normal" title={a.name}>
                      <div className="flex flex-col items-center gap-2">
                        <span className="text-[11px] font-medium leading-tight text-muted [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">{t.has(`short.${a.code}`) ? t(`short.${a.code}`) : a.name}</span>
                        <AllergenBadge code={a.code as AllergenCode} label={a.name} size="md" />
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(({ cat, rows }) => (
                  <Fragment key={cat.id}>
                    <tr>
                      <th colSpan={2} scope="colgroup" className="sticky left-0 z-10 border-b border-border bg-surface-2 px-3 py-2 text-left">
                        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                          <CategoryIcon iconName={cat.icon} className="size-3.5 text-accent" /> {cat.name}
                          {!cat.active && <Badge variant="warning" className="normal-case">{t("table.hiddenCategory")}</Badge>}
                        </span>
                      </th>
                      <td colSpan={allergens.length} className="border-b border-border bg-surface-2" />
                    </tr>
                    {rows.map((p) => (
                      <tr key={p.id} className="group" data-testid="matrix-row">
                        <td className="sticky left-0 z-10 border-b border-border bg-surface px-3 py-1.5 font-display text-base text-muted tabular group-hover:bg-surface-2">{p.number ?? "—"}</td>
                        <th scope="row" className="sticky left-12 z-10 border-b border-r border-border bg-surface px-3 py-1.5 text-left font-normal group-hover:bg-surface-2">
                          <span className={cn("line-clamp-1", !p.active && "text-muted")}>{p.name}</span>
                          {!p.active && <span className="text-[10px] text-subtle">{t("table.hiddenProduct")}</span>}
                        </th>
                        {allergens.map((a) => {
                          const on = p.allergens.includes(a.code);
                          const cell = on ? <AllergenBadge code={a.code as AllergenCode} label={a.name} size="sm" /> : <span className="block size-1 rounded-full bg-border-strong" aria-hidden />;
                          return (
                            <td key={a.code} className={cn("border-b border-border p-0 text-center group-hover:bg-surface-2/60")}>
                              {edit ? (
                                <button type="button" onClick={() => toggle(p, a.code)} aria-pressed={on} aria-label={`${p.name}: ${a.name}`} className="grid h-9 w-full place-items-center hover:bg-surface-3">
                                  {cell}
                                </button>
                              ) : (
                                <span className="grid h-9 place-items-center" aria-label={on ? t("table.contains", { name: a.name }) : undefined}>
                                  {cell}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="sticky bottom-0 left-0 z-20 bg-surface-2" />
                  <th scope="row" className="sticky bottom-0 left-12 z-20 border-r border-border bg-surface-2 px-3 py-2 text-left text-xs font-medium text-muted">{t("table.totals")}</th>
                  {totals.map((n, i) => (
                    <td key={allergens[i].code} className={cn("sticky bottom-0 z-10 bg-surface-2 py-2 text-center text-xs font-semibold tabular", n ? "text-text" : "text-subtle")}>
                      {n}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
