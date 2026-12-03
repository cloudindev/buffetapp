"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Grid2x2, Search, SlidersHorizontal, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { CategoryIcon } from "@/components/backoffice/category-icon";
import type { MenuConfig, MenuProductMode } from "@/domain/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";
import { setCategoryRule, setMenuProduct } from "./actions";
import { IntInput, MoneyInput } from "./fields";
import { buildMenuConfig, offerView, productInfo, resolveOffer, type OfferView } from "./lib";
import { KIND_LABEL, MODE_LABEL, type CategoryDTO, type CategoryRuleDTO, type MenuDTO, type MenuProductDTO, type PageData, type ProductDTO } from "./types";

const TONE: Record<OfferView["tone"], string> = {
  included: "text-success",
  supplement: "text-accent font-medium",
  carta: "text-info",
  off: "text-subtle line-through decoration-subtle/50",
  warn: "text-warning",
};

type Editing = { kind: "product"; menuId: string; productId: string } | { kind: "category"; menuId: string; categoryId: string } | null;

/** Product × menu matrix: effective offer per product (resolveOffer), editable per product and per category. */
export function ProductMatrix({ data }: { data: PageData }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [prodOv, setProdOv] = useState<Record<string, MenuProductDTO | null>>({});
  const [catOv, setCatOv] = useState<Record<string, CategoryRuleDTO | null>>({});
  const [editing, setEditing] = useState<Editing>(null);

  // Menus with optimistic overlays applied.
  const menus = useMemo(
    () =>
      data.menus.map((m) => {
        const products = new Map(m.products.map((p) => [p.productId, p]));
        const cats = new Map(m.categoryRules.map((c) => [c.categoryId, c]));
        for (const [k, v] of Object.entries(prodOv)) {
          const [mid, pid] = k.split(":");
          if (mid !== m.id) continue;
          if (v) products.set(pid!, v);
          else products.delete(pid!);
        }
        for (const [k, v] of Object.entries(catOv)) {
          const [mid, cid] = k.split(":");
          if (mid !== m.id) continue;
          if (v) cats.set(cid!, v);
          else cats.delete(cid!);
        }
        return { ...m, products: [...products.values()], categoryRules: [...cats.values()] };
      }),
    [data.menus, prodOv, catOv],
  );
  const configs = useMemo(() => Object.fromEntries(menus.map((m) => [m.id, buildMenuConfig(m, data.restaurantRules, data.categories)])), [menus, data.restaurantRules, data.categories]);
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.categories
      .filter((c) => cat === "all" || c.id === cat)
      .map((c) => {
        let products = data.products.filter((p) => p.categoryId === c.id);
        if (needle) products = products.filter((p) => p.name.toLowerCase().includes(needle) || String(p.number ?? "") === needle);
        if (onlyCustom) {
          const catCustom = menus.some((m) => m.categoryRules.some((r) => r.categoryId === c.id));
          if (!catCustom) products = products.filter((p) => menus.some((m) => m.products.some((x) => x.productId === p.id)));
        }
        return { cat: c, products };
      })
      .filter((g) => g.products.length > 0 || (!needle && !onlyCustom && cat !== "all"));
  }, [data.categories, data.products, q, cat, onlyCustom, menus]);

  const totals = useMemo(
    () =>
      Object.fromEntries(
        menus.map((m) => {
          const t = { included: 0, supplement: 0, carta: 0, off: 0 };
          for (const p of data.products) {
            const o = resolveOffer(configs[m.id]!, productInfo(p, catById.get(p.categoryId)), { ignoreSoldOut: true });
            if (!o.available) t.off++;
            else if (o.priceMode === "INCLUDED") t.included++;
            else if (o.priceMode === "SUPPLEMENT") t.supplement++;
            else t.carta++;
          }
          return [m.id, t];
        }),
      ),
    [menus, configs, data.products, catById],
  );

  function commit<T>(p: Promise<ActionResult<T>>, revert: () => void, ok: string) {
    start(async () => {
      const r = await p;
      if (!r.ok) {
        revert();
        toast.error(r.error);
        return;
      }
      toast.success(ok);
      router.refresh();
    });
  }

  if (data.menus.length === 0) {
    return <EmptyState icon={<Grid2x2 />} title="Primero crea un menú" description="La matriz muestra cómo se ofrece cada producto de la carta en cada menú de buffet." />;
  }
  if (data.products.length === 0) {
    return <EmptyState icon={<Grid2x2 />} title="La carta está vacía" description="Añade productos en Carta y aquí podrás decidir si están incluidos, con suplemento o no disponibles en cada menú." />;
  }

  const editMenu = editing ? menus.find((m) => m.id === editing.menuId) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto o número" aria-label="Buscar producto" className="pl-9" />
        </div>
        <NativeSelect value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoría" className="w-auto min-w-44">
          <option value="all">Todas las categorías</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </NativeSelect>
        <Button variant={onlyCustom ? "secondary" : "ghost"} aria-pressed={onlyCustom} onClick={() => setOnlyCustom((v) => !v)}>
          <SlidersHorizontal /> Solo con ajustes
        </Button>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted sm:ml-auto">
          <span className="text-success">Incluido</span>
          <span className="text-accent">+ Suplemento</span>
          <span className="text-info">Precio carta</span>
          <span className="text-subtle line-through">No disponible</span>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="max-h-[calc(100dvh-16rem)] overflow-auto">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 top-0 z-30 w-44 min-w-44 border-b border-border bg-surface px-4 py-3 text-left font-medium text-muted sm:w-auto sm:min-w-64">Producto</th>
                {menus.map((m) => (
                  <th key={m.id} scope="col" className="sticky top-0 z-20 min-w-44 border-b border-l border-border bg-surface px-3 py-3 text-left font-normal">
                    <span className="flex items-center gap-2 font-medium text-text">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: m.color ?? "var(--accent)" }} aria-hidden />
                      <span className="truncate">{m.name}</span>
                    </span>
                    <span
                      className="mt-1 flex items-center gap-2 whitespace-nowrap text-[11px] tabular"
                      title={`${totals[m.id]!.included} incluidos, ${totals[m.id]!.supplement} con suplemento, ${totals[m.id]!.carta} a precio de carta, ${totals[m.id]!.off} no disponibles`}
                    >
                      <span className="text-success">{totals[m.id]!.included}</span>
                      <span className="text-accent">+{totals[m.id]!.supplement}</span>
                      <span className="text-info">{totals[m.id]!.carta}</span>
                      <span className="text-subtle line-through">{totals[m.id]!.off}</span>
                      {!m.active && <Badge variant="outline" className="px-1.5 py-0 text-[10px]">Inactivo</Badge>}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={menus.length + 1} className="p-10 text-center text-sm text-muted">Ningún producto coincide con el filtro.</td>
                </tr>
              </tbody>
            ) : (
              groups.map(({ cat: c, products }) => {
                const isCollapsed = collapsed.has(c.id);
                return (
                  <tbody key={c.id}>
                    <tr className="bg-surface-2">
                      <th scope="rowgroup" className="sticky left-0 z-10 max-w-44 border-b border-border bg-surface-2 px-4 py-2 text-left sm:max-w-none">
                        <button
                          type="button"
                          className="flex items-center gap-2"
                          aria-expanded={!isCollapsed}
                          onClick={() => setCollapsed((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
                        >
                          <ChevronDown className={cn("size-4 text-subtle transition-transform", isCollapsed && "-rotate-90")} />
                          <CategoryIcon iconName={c.icon} className="size-4 text-accent" />
                          <span className="font-medium">{c.name}</span>
                          <span className="hidden text-xs font-normal text-subtle sm:inline">{KIND_LABEL[c.kind]} · {products.length}</span>
                          {!c.active && <Badge variant="outline">Inactiva</Badge>}
                        </button>
                      </th>
                      {menus.map((m) => (
                        <td key={m.id} className="border-b border-l border-border px-2 py-1.5">
                          <CategoryCell rule={m.categoryRules.find((r) => r.categoryId === c.id)} menu={m} cat={c} onClick={() => setEditing({ kind: "category", menuId: m.id, categoryId: c.id })} />
                        </td>
                      ))}
                    </tr>
                    {!isCollapsed &&
                      products.map((p) => {
                        const info = productInfo(p, c);
                        return (
                          <tr key={p.id} className="group">
                            <th scope="row" className="sticky left-0 z-10 max-w-44 border-b border-border bg-surface px-4 py-2 text-left font-normal group-hover:bg-surface-2 sm:max-w-none">
                              <span className="flex min-w-0 items-center gap-2">
                                {p.number != null && <span className="w-8 shrink-0 text-xs text-subtle tabular">{p.number}</span>}
                                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                                {p.isMixed && <Badge variant="outline" className="hidden shrink-0 sm:inline-flex">Combinado</Badge>}
                                {!p.active && <Badge variant="outline" className="shrink-0">Inactivo</Badge>}
                                {p.aLaCartePrice != null && <span className="hidden shrink-0 text-xs text-subtle tabular sm:inline">{formatMoney(p.aLaCartePrice, data.currency)}</span>}
                              </span>
                            </th>
                            {menus.map((m) => {
                              const cfg = configs[m.id]!;
                              const ov = m.products.find((x) => x.productId === p.id);
                              const view = offerView(resolveOffer(cfg, info, { ignoreSoldOut: true }), cfg, info, data.currency);
                              const limits = [ov?.maxPerPersonPerRound ? `${ov.maxPerPersonPerRound}/pers./ronda` : null, ov?.maxPerSession ? `${ov.maxPerSession}/mesa` : null].filter(Boolean).join(" · ");
                              return (
                                <td key={m.id} className="border-b border-l border-border p-0 group-hover:bg-surface-2/60">
                                  <button
                                    type="button"
                                    onClick={() => setEditing({ kind: "product", menuId: m.id, productId: p.id })}
                                    title={`${view.title}${ov ? " · ajuste propio del producto" : ""}`}
                                    aria-label={`${p.name} en ${m.name}: ${view.text}. Editar`}
                                    className="flex h-full min-h-11 w-full items-center gap-1.5 px-3 py-2 text-left hover:bg-surface-3/60 focus-visible:bg-surface-3/60"
                                  >
                                    <span className={cn("truncate tabular", TONE[view.tone])}>{view.text}</span>
                                    {limits && <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-muted"><Timer className="size-3" />{limits}</span>}
                                    {ov && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-accent" aria-hidden title="Ajuste propio" />}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                  </tbody>
                );
              })
            )}
          </table>
        </div>
      </div>
      <p className="text-xs text-subtle">El punto dorado indica un ajuste propio del producto; si no, sigue la regla de su categoría o lo que incluye el menú. Pulsa una celda para cambiarla o la fila de categoría para aplicarlo a toda la categoría.</p>

      {editing?.kind === "product" && editMenu && (
        <ProductDialog
          key={`${editing.menuId}:${editing.productId}`}
          menu={editMenu}
          config={configs[editMenu.id]!}
          product={data.products.find((p) => p.id === editing.productId)!}
          category={catById.get(data.products.find((p) => p.id === editing.productId)!.categoryId)}
          currency={data.currency}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            const key = `${editing.menuId}:${editing.productId}`;
            const had = Object.prototype.hasOwnProperty.call(prodOv, key);
            const prev = prodOv[key];
            setProdOv((o) => ({ ...o, [key]: next }));
            setEditing(null);
            commit(
              setMenuProduct({ restaurantId: data.restaurantId, menuId: editing.menuId, productId: editing.productId, mode: next?.mode ?? null, supplementPrice: next?.supplementPrice ?? null, maxPerPersonPerRound: next?.maxPerPersonPerRound ?? null, maxPerSession: next?.maxPerSession ?? null }),
              () => setProdOv((o) => { const n = { ...o }; if (had) n[key] = prev!; else delete n[key]; return n; }),
              "Producto actualizado",
            );
          }}
        />
      )}
      {editing?.kind === "category" && editMenu && (
        <CategoryDialog
          key={`${editing.menuId}:${editing.categoryId}`}
          menu={editMenu}
          category={catById.get(editing.categoryId)!}
          productIds={data.products.filter((p) => p.categoryId === editing.categoryId).map((p) => p.id)}
          onClose={() => setEditing(null)}
          onSave={(rule, apply) => {
            const key = `${editing.menuId}:${editing.categoryId}`;
            const snapshotP = prodOv;
            const snapshotC = catOv;
            setCatOv((o) => ({ ...o, [key]: rule }));
            if (apply) {
              const ids = new Set(data.products.filter((p) => p.categoryId === editing.categoryId).map((p) => p.id));
              setProdOv((o) => {
                const n = { ...o };
                for (const x of editMenu.products.filter((x) => ids.has(x.productId))) {
                  const k = `${editing.menuId}:${x.productId}`;
                  const keep = (x.maxPerPersonPerRound != null || x.maxPerSession != null) && rule && rule.mode !== "NOT_AVAILABLE";
                  n[k] = keep ? { ...x, mode: rule!.mode, supplementPrice: rule!.mode === "SUPPLEMENT" ? x.supplementPrice : null } : null;
                }
                return n;
              });
            }
            setEditing(null);
            commit(
              setCategoryRule({ restaurantId: data.restaurantId, menuId: editing.menuId, categoryId: editing.categoryId, mode: rule?.mode ?? null, quotaPerPerson: rule?.quotaPerPerson ?? null, countsForLimit: rule?.countsForLimit ?? null, applyToProducts: apply }),
              () => {
                setProdOv(snapshotP);
                setCatOv(snapshotC);
              },
              "Categoría actualizada",
            );
          }}
        />
      )}
    </div>
  );
}

function CategoryCell({ rule, menu, cat, onClick }: { rule: CategoryRuleDTO | undefined; menu: MenuDTO; cat: CategoryDTO; onClick: () => void }) {
  const fallback = cat.kind === "DRINK" ? (menu.includesDrinks ? "Incluida (menú)" : "Precio carta (menú)") : cat.kind === "DESSERT" ? (menu.includesDessert ? "Incluido (menú)" : "Precio carta (menú)") : `${MODE_LABEL[menu.defaultMode]} (menú)`;
  return (
    <button type="button" onClick={onClick} aria-label={`Ajustes de ${cat.name} en ${menu.name}`} className="flex w-full flex-wrap items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-surface-3">
      {rule ? <Badge variant="accent">Toda: {MODE_LABEL[rule.mode].toLowerCase()}</Badge> : <span className="text-subtle">{fallback}</span>}
      {rule?.quotaPerPerson != null && <Badge variant="info">{rule.quotaPerPerson}/persona</Badge>}
      {rule?.countsForLimit != null && <Badge variant="neutral">{rule.countsForLimit ? "cuenta" : "no cuenta"}</Badge>}
      <SlidersHorizontal className="ml-auto size-3.5 text-subtle" aria-hidden />
    </button>
  );
}

type ModeChoice = "INHERIT" | MenuProductMode;

function ModeRadio({ value, onChange, options, name }: { value: ModeChoice; onChange: (v: ModeChoice) => void; options: { v: ModeChoice; label: string; hint?: string }[]; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid gap-2">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn("press flex items-start gap-3 rounded-xl border p-3 text-left", value === o.v ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-surface-2")}
        >
          <span className={cn("mt-0.5 size-4 shrink-0 rounded-full border-2", value === o.v ? "border-accent bg-accent shadow-[inset_0_0_0_2px_var(--surface)]" : "border-border-strong")} />
          <span>
            <span className="block text-sm font-medium">{o.label}</span>
            {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function ProductDialog({ menu, config, product, category, currency, onClose, onSave }: { menu: MenuDTO; config: MenuConfig; product: ProductDTO; category: CategoryDTO | undefined; currency: string; onClose: () => void; onSave: (v: MenuProductDTO | null) => void }) {
  const ov = menu.products.find((x) => x.productId === product.id);
  const [mode, setMode] = useState<ModeChoice>(ov?.mode ?? "INHERIT");
  const [price, setPrice] = useState<number | null>(ov?.supplementPrice ?? null);
  const [perRound, setPerRound] = useState<number | null>(ov?.maxPerPersonPerRound ?? null);
  const [perSession, setPerSession] = useState<number | null>(ov?.maxPerSession ?? null);
  const info = productInfo(product, category);
  const inheritCfg: MenuConfig = { ...config, products: Object.fromEntries(Object.entries(config.products).filter(([k]) => k !== product.id)) };
  const inherited = offerView(resolveOffer(inheritCfg, info, { ignoreSoldOut: true }), inheritCfg, info, currency);
  const supplementMissing = mode === "SUPPLEMENT" && price == null && product.aLaCartePrice == null;
  const canLimit = mode !== "INHERIT" && mode !== "NOT_AVAILABLE";
  const mixedExcluded = menu.excludeMixed && product.isMixed;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (supplementMissing) return;
            onSave(mode === "INHERIT" ? null : { productId: product.id, mode, supplementPrice: mode === "SUPPLEMENT" ? price : null, maxPerPersonPerRound: canLimit ? perRound : null, maxPerSession: canLimit ? perSession : null });
          }}
        >
          <DialogHeader>
            <DialogTitle>{product.number != null ? `${product.number} · ` : ""}{product.name}</DialogTitle>
            <DialogDescription>
              En <span className="text-text">{menu.name}</span>
              {product.aLaCartePrice != null ? <> · precio de carta {formatMoney(product.aLaCartePrice, currency)}</> : " · sin precio de carta"}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {mixedExcluded && <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">Es un combinado y este menú excluye combinados: no se ofrecerá aunque lo marques.</p>}
            <ModeRadio
              name="Cómo se ofrece"
              value={mode}
              onChange={setMode}
              options={[
                { v: "INHERIT", label: `Según categoría o menú: ${inherited.text}`, hint: "Sin ajuste propio." },
                { v: "INCLUDED", label: "Incluido", hint: "Entra en el precio del menú." },
                { v: "SUPPLEMENT", label: "Con suplemento", hint: "Se cobra aparte un importe fijo." },
                { v: "NOT_AVAILABLE", label: "No disponible", hint: "No aparece en este menú." },
              ]}
            />
            {mode === "SUPPLEMENT" && (
              <Field label="Importe del suplemento" htmlFor="pd-price" hint={product.aLaCartePrice != null ? `Vacío = precio de carta (${formatMoney(product.aLaCartePrice, currency)})` : undefined} error={supplementMissing ? "El producto no tiene precio de carta: indica el suplemento" : undefined}>
                <MoneyInput id="pd-price" value={price} onChange={setPrice} currency={currency} allowEmpty placeholder={product.aLaCartePrice != null ? (product.aLaCartePrice / 100).toFixed(2).replace(".", ",") : "0,00"} />
              </Field>
            )}
            {canLimit && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Máx. por persona y ronda" htmlFor="pd-round" hint="Vacío = sin límite">
                  <IntInput id="pd-round" value={perRound} min={1} max={99} onChange={setPerRound} />
                </Field>
                <Field label="Máx. por mesa (sesión)" htmlFor="pd-session" hint="Vacío = sin límite">
                  <IntInput id="pd-session" value={perSession} min={1} max={999} onChange={setPerSession} />
                </Field>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={supplementMissing}>Guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CategoryDialog({ menu, category, productIds, onClose, onSave }: { menu: MenuDTO; category: CategoryDTO; productIds: string[]; onClose: () => void; onSave: (rule: CategoryRuleDTO | null, applyToProducts: boolean) => void }) {
  const rule = menu.categoryRules.find((r) => r.categoryId === category.id);
  const [mode, setMode] = useState<ModeChoice>(rule?.mode ?? "INHERIT");
  const [quota, setQuota] = useState<number | null>(rule?.quotaPerPerson ?? null);
  const [counts, setCounts] = useState<"INHERIT" | "YES" | "NO">(rule?.countsForLimit == null ? "INHERIT" : rule.countsForLimit ? "YES" : "NO");
  const overrides = menu.products.filter((p) => productIds.includes(p.productId)).length;
  const [apply, setApply] = useState(true);
  const included = category.kind === "DRINK" ? menu.includesDrinks : category.kind === "DESSERT" ? menu.includesDessert : true;
  const inheritLabel = category.kind === "FOOD" ? MODE_LABEL[menu.defaultMode] : included ? "Incluido" : "Precio carta";
  const needsMode = mode === "INHERIT" && !included && (quota != null || counts !== "INHERIT");
  const countsValue = counts === "INHERIT" ? null : counts === "YES";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (needsMode) return;
            const empty = mode === "INHERIT" && quota == null && countsValue == null;
            onSave(empty ? null : { categoryId: category.id, mode: mode === "INHERIT" ? (category.kind === "FOOD" ? menu.defaultMode : "INCLUDED") : mode, quotaPerPerson: quota || null, countsForLimit: countsValue }, apply && overrides > 0);
          }}
        >
          <DialogHeader>
            <DialogTitle>Toda la categoría: {category.name}</DialogTitle>
            <DialogDescription>En <span className="text-text">{menu.name}</span> · {productIds.length} productos ({KIND_LABEL[category.kind].toLowerCase()})</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <ModeRadio
              name="Cómo se ofrece la categoría"
              value={mode}
              onChange={setMode}
              options={[
                { v: "INHERIT", label: `Según el menú: ${inheritLabel}`, hint: "Sin regla de categoría." },
                { v: "INCLUDED", label: "Toda incluida" },
                { v: "SUPPLEMENT", label: "Toda con suplemento", hint: "Cada producto se cobra a su precio de carta, salvo que tenga suplemento propio." },
                { v: "NOT_AVAILABLE", label: "Toda no disponible" },
              ]}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cupo por persona" htmlFor="cd-quota" hint="Vacío = sin cupo. Ej.: 1 café por persona.">
                <IntInput id="cd-quota" value={quota} min={0} max={99} onChange={setQuota} />
              </Field>
              <Field label="Cuenta para el límite por ronda" htmlFor="cd-counts">
                <NativeSelect id="cd-counts" value={counts} onChange={(e) => setCounts(e.target.value as typeof counts)}>
                  <option value="INHERIT">Según las reglas</option>
                  <option value="YES">Sí cuenta</option>
                  <option value="NO">No cuenta</option>
                </NativeSelect>
              </Field>
            </div>
            {needsMode && <p className="text-sm text-warning">Para fijar cupo o límite en una categoría que se cobra a precio de carta, elige cómo se ofrece.</p>}
            {overrides > 0 && (
              <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={apply} onChange={(e) => setApply(e.target.checked)} />
                <span>
                  <span className="font-medium">Aplicar a toda la categoría</span>
                  <span className="block text-xs text-muted">{overrides} {overrides === 1 ? "producto tiene" : "productos tienen"} un ajuste propio en este menú. Se quitará para que sigan a la categoría (los límites por producto se conservan).</span>
                </span>
              </label>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={needsMode}>Aplicar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
