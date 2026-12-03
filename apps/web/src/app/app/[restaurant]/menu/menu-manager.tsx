"use client";
import { useDeferredValue, useId, useMemo, useOptimistic, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookOpen, Copy, Download, Eye, EyeOff, FileSpreadsheet, GripVertical, ImageOff, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, X, Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AllergenBadge, type AllergenCode } from "@/components/icons/allergen-icons";
import { CategoryIcon } from "@/components/backoffice/category-icon";
import { useAct } from "@/components/backoffice/use-act";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";
import { clearSoldOut, deleteCategory, deleteProduct, duplicateProduct, reorderCategories, reorderProducts, setProductActive, setSoldOut } from "./actions";
import { ProductEditor } from "./product-editor";
import { CategoryDialog } from "./category-dialog";
import { CsvImportDialog, downloadCsv } from "./csv-dialog";
import { productsToCsvRows } from "./csv";
import { KIND_LABELS, type CategoryRow, type CodeLabel, type ProductRow, type StationRow } from "./types";

type DialogState = null | { kind: "product"; product: ProductRow | null; categoryId: string | null } | { kind: "category"; category: CategoryRow | null } | { kind: "csv" };
type Status = "all" | "active" | "hidden" | "soldout";
type ProductOp = { type: "patch"; id: string; patch: Partial<ProductRow> } | { type: "reorder"; ids: string[] };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const COLS = "grid-cols-[minmax(0,1fr)_auto_32px] sm:grid-cols-[20px_56px_minmax(0,1fr)_auto_32px] md:grid-cols-[20px_56px_40px_minmax(0,1fr)_72px_auto_32px] xl:grid-cols-[20px_56px_40px_minmax(0,1fr)_128px_72px_auto_32px]";

export function MenuManager({
  restaurantId,
  slug,
  categories,
  products,
  stations,
  allergens,
  tags,
}: {
  restaurantId: string;
  slug: string;
  categories: CategoryRow[];
  products: ProductRow[];
  stations: StationRow[];
  allergens: CodeLabel[];
  tags: CodeLabel[];
}) {
  const [items, applyProducts] = useOptimistic(products, (state: ProductRow[], op: ProductOp) => {
    if (op.type === "patch") return state.map((p) => (p.id === op.id ? { ...p, ...op.patch } : p));
    const order = new Map(op.ids.map((id, i) => [id, i]));
    return state.map((p) => (order.has(p.id) ? { ...p, sortOrder: order.get(p.id)! } : p));
  });
  const [cats, applyCats] = useOptimistic(categories, (state: CategoryRow[], ids: string[]) => {
    const byId = new Map(state.map((c) => [c.id, c]));
    return ids.map((id, i) => ({ ...byId.get(id)!, sortOrder: i })).filter((c) => c.id);
  });
  const [, startOptimistic] = useTransition();
  const { act } = useAct();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [selected, setSelected] = useState<string>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [status, setStatus] = useState<Status>("all");

  const allergenName = useMemo(() => new Map(allergens.map((a) => [a.code, a.name])), [allergens]);
  const stationById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);

  const optimistic = (apply: () => void, run: () => Promise<ActionResult<unknown>>, ok?: string) =>
    startOptimistic(async () => {
      apply();
      const r = await run();
      if (!r.ok) toast.error(r.error);
      else if (ok) toast.success(ok);
    });

  const byCat = useMemo(() => {
    const m = new Map<string, ProductRow[]>();
    for (const p of items) m.set(p.categoryId, [...(m.get(p.categoryId) ?? []), p]);
    for (const list of m.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || (a.number ?? 1e9) - (b.number ?? 1e9));
    return m;
  }, [items]);

  const q = norm(deferredQuery);
  const filtering = q.length > 0 || status !== "all";
  const matches = (p: ProductRow) => {
    if (status === "active" && !p.active) return false;
    if (status === "hidden" && p.active) return false;
    if (status === "soldout" && !p.soldOut) return false;
    if (!q) return true;
    if (p.number != null && /^\d+$/.test(q)) return String(p.number).startsWith(q);
    return norm(`${p.name.es} ${p.name.en} ${p.name.fr} ${p.name.de} ${p.name.zh} ${p.description.es}`).includes(q);
  };

  const sections = cats
    .filter((c) => selected === "all" || c.id === selected)
    .map((c) => ({ cat: c, rows: (byCat.get(c.id) ?? []).filter(matches) }))
    .filter((s) => !filtering || s.rows.length > 0);

  const soldOutCount = items.filter((p) => p.soldOut).length;
  const hiddenCount = items.filter((p) => !p.active).length;
  const shown = sections.reduce((n, s) => n + s.rows.length, 0);

  const toggleSoldOut = (p: ProductRow) =>
    optimistic(() => applyProducts({ type: "patch", id: p.id, patch: { soldOut: !p.soldOut } }), () => setSoldOut(restaurantId, p.id, !p.soldOut), !p.soldOut ? `«${p.name.es}» agotado` : `«${p.name.es}» disponible de nuevo`);
  const toggleActive = (p: ProductRow) =>
    optimistic(() => applyProducts({ type: "patch", id: p.id, patch: { active: !p.active } }), () => setProductActive(restaurantId, p.id, !p.active), p.active ? "Producto oculto de la carta" : "Producto visible en la carta");

  const exportCsv = () => {
    const rows = productsToCsvRows(items, cats);
    if (!rows.length) return void toast.error("No hay productos que exportar");
    downloadCsv(`carta-${slug}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast.success(`${rows.length} productos exportados`);
  };

  const newProduct = (categoryId?: string | null) => {
    if (!cats.length) return void toast.error("Crea primero una categoría");
    setDialog({ kind: "product", product: null, categoryId: categoryId ?? (selected !== "all" ? selected : null) });
  };

  if (!cats.length) {
    return (
      <>
        <EmptyState
          icon={<BookOpen />}
          title="Tu carta está vacía"
          description="Empieza creando categorías (Entrantes, Nigiri, Bebidas…) y añade sus productos, o importa tu carta completa desde un CSV."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setDialog({ kind: "category", category: null })}><Plus /> Nueva categoría</Button>
              <Button variant="secondary" onClick={() => setDialog({ kind: "csv" })}><Upload /> Importar CSV</Button>
            </div>
          }
        />
        {dialog?.kind === "category" && <CategoryDialog restaurantId={restaurantId} category={dialog.category} stations={stations} onClose={() => setDialog(null)} />}
        {dialog?.kind === "csv" && <CsvImportDialog restaurantId={restaurantId} onClose={() => setDialog(null)} />}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o número" aria-label="Buscar productos" className="pl-10 pr-9" type="text" enterKeyHint="search" />
          {query && (
            <button className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-subtle hover:bg-surface-3 hover:text-text" onClick={() => setQuery("")} aria-label="Borrar búsqueda">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="scrollbar-none flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1" role="group" aria-label="Filtrar por estado">
          {(
            [
              ["all", "Todos", items.length],
              ["active", "Visibles", items.length - hiddenCount],
              ["hidden", "Ocultos", hiddenCount],
              ["soldout", "Agotados", soldOutCount],
            ] as const
          ).map(([k, l, n]) => (
            <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)} className={cn("press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-text", status === k && "bg-surface-3 text-text", k === "soldout" && n > 0 && status !== k && "text-danger")}>
              {l} <span className="text-xs tabular opacity-70">{n}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {soldOutCount > 0 && (
            <Button variant="ghost" size="sm" onClick={() => confirm(`¿Marcar los ${soldOutCount} productos agotados como disponibles?`) && act(clearSoldOut(restaurantId), (d) => `${d.cleared} productos disponibles de nuevo`)}>
              <RotateCcw /> Reponer agotados
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" data-testid="csv-menu"><FileSpreadsheet /> CSV</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={exportCsv} data-testid="csv-export"><Download /> Exportar carta</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog({ kind: "csv" })}><Upload /> Importar desde CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => newProduct()} data-testid="new-product"><Plus /> Producto</Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <CategorySidebar
          categories={cats}
          byCat={byCat}
          selected={selected}
          stationById={stationById}
          onSelect={setSelected}
          onNew={() => setDialog({ kind: "category", category: null })}
          onEdit={(c) => setDialog({ kind: "category", category: c })}
          onAddProduct={(c) => newProduct(c.id)}
          onDelete={(c) => {
            const n = byCat.get(c.id)?.length ?? 0;
            if (n > 0) return void toast.error(`«${c.name.es}» tiene ${n} productos. Muévelos o elimínalos antes de borrarla.`);
            if (confirm(`¿Eliminar la categoría «${c.name.es}»?`)) act(deleteCategory(restaurantId, c.id), "Categoría eliminada", () => selected === c.id && setSelected("all"));
          }}
          onReorder={(ids) => optimistic(() => applyCats(ids), () => reorderCategories(restaurantId, ids))}
        />

        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex items-center justify-between text-xs text-subtle">
            <span className="tabular">
              {shown} de {items.length} productos
            </span>
            {filtering ? <span>Quita los filtros para reordenar arrastrando</span> : <span className="hidden sm:inline">Arrastra <GripVertical className="inline size-3.5 align-[-2px]" /> para reordenar</span>}
          </div>

          {sections.length === 0 ? (
            <EmptyState icon={<Search />} title="Sin resultados" description="Ningún producto coincide con la búsqueda o el filtro." action={<Button variant="secondary" onClick={() => { setQuery(""); setStatus("all"); }}>Limpiar filtros</Button>} />
          ) : (
            sections.map(({ cat, rows }) => (
              <ProductSection
                key={cat.id}
                cat={cat}
                rows={rows}
                total={byCat.get(cat.id)?.length ?? 0}
                station={stationById.get(cat.kdsStationId ?? "")}
                dragEnabled={!filtering}
                allergenName={allergenName}
                onAdd={() => newProduct(cat.id)}
                onEdit={(p) => setDialog({ kind: "product", product: p, categoryId: p.categoryId })}
                onToggleSoldOut={toggleSoldOut}
                onToggleActive={toggleActive}
                onDuplicate={(p) => act(duplicateProduct(restaurantId, p.id), (d) => `Copia creada${d.number != null ? ` con el nº ${d.number}` : ""} (oculta hasta que la revises)`)}
                onDelete={(p) => confirm(`¿Eliminar «${p.name.es}»?`) && act(deleteProduct(restaurantId, p.id), (d) => (d.deactivated ? "Tiene pedidos en el historial: se ha ocultado en lugar de borrarlo" : "Producto eliminado"))}
                onReorder={(ids) => optimistic(() => applyProducts({ type: "reorder", ids }), () => reorderProducts(restaurantId, cat.id, ids))}
              />
            ))
          )}
        </div>
      </div>

      {dialog?.kind === "product" && (
        <ProductEditor
          key={dialog.product?.id ?? "new"}
          restaurantId={restaurantId}
          product={dialog.product}
          defaultCategoryId={dialog.categoryId}
          categories={cats}
          stations={stations}
          allergens={allergens}
          tags={tags}
          products={items}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "category" && <CategoryDialog restaurantId={restaurantId} category={dialog.category} stations={stations} onClose={() => setDialog(null)} />}
      {dialog?.kind === "csv" && <CsvImportDialog restaurantId={restaurantId} onClose={() => setDialog(null)} />}
    </div>
  );
}

// ───────────────────────────── Categories ─────────────────────────────

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function useDnd() {
  return useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
}

function CategorySidebar({
  categories,
  byCat,
  selected,
  stationById,
  onSelect,
  onNew,
  onEdit,
  onAddProduct,
  onDelete,
  onReorder,
}: {
  categories: CategoryRow[];
  byCat: Map<string, ProductRow[]>;
  selected: string;
  stationById: Map<string, StationRow>;
  onSelect: (id: string) => void;
  onNew: () => void;
  onEdit: (c: CategoryRow) => void;
  onAddProduct: (c: CategoryRow) => void;
  onDelete: (c: CategoryRow) => void;
  onReorder: (ids: string[]) => void;
}) {
  const sensors = useDnd();
  const dndId = useId();
  const total = [...byCat.values()].reduce((n, l) => n + l.length, 0);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = categories.map((c) => c.id);
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  return (
    <Card className="flex h-fit flex-col overflow-hidden lg:sticky lg:top-6">
      <div className="flex items-center justify-between border-b border-border py-2 pl-4 pr-2">
        <h2 className="text-sm font-semibold">Categorías</h2>
        <Button size="sm" variant="ghost" onClick={onNew} data-testid="new-category"><Plus /> Nueva</Button>
      </div>
      <nav aria-label="Categorías" className="flex max-h-72 flex-col overflow-y-auto p-1.5 lg:max-h-[calc(100dvh-12rem)]">
        <button onClick={() => onSelect("all")} aria-current={selected === "all" ? "true" : undefined} className={cn("flex h-10 shrink-0 items-center gap-3 rounded-lg pl-8 pr-3 text-left text-sm transition-colors hover:bg-surface-2", selected === "all" ? "bg-surface-2 font-medium text-text" : "text-muted")}>
          <BookOpen className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">Toda la carta</span>
          <span className="text-xs tabular text-subtle">{total}</span>
        </button>
        <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} modifiers={[verticalOnly]} onDragEnd={onDragEnd}>
          <SortableContext items={categories.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            {categories.map((c) => (
              <CategoryItem key={c.id} c={c} count={byCat.get(c.id)?.length ?? 0} soldOut={byCat.get(c.id)?.filter((p) => p.soldOut).length ?? 0} station={stationById.get(c.kdsStationId ?? "")} selected={selected === c.id} onSelect={() => onSelect(c.id)} onEdit={() => onEdit(c)} onAddProduct={() => onAddProduct(c)} onDelete={() => onDelete(c)} />
            ))}
          </SortableContext>
        </DndContext>
      </nav>
    </Card>
  );
}

function CategoryItem({ c, count, soldOut, station, selected, onSelect, onEdit, onAddProduct, onDelete }: { c: CategoryRow; count: number; soldOut: number; station?: StationRow; selected: boolean; onSelect: () => void; onEdit: () => void; onAddProduct: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("group relative flex h-10 shrink-0 items-center rounded-lg transition-colors hover:bg-surface-2", selected && "bg-surface-2", isDragging && "z-10 bg-surface-3 shadow-xl")}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="grid h-full w-7 shrink-0 cursor-grab touch-none place-items-center text-subtle opacity-40 transition-opacity hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing" aria-label={`Mover categoría ${c.name.es}`}>
        <GripVertical className="size-4" />
      </button>
      <button onClick={onSelect} aria-current={selected ? "true" : undefined} className={cn("flex h-full min-w-0 flex-1 items-center gap-2.5 pr-1 text-left text-sm", selected ? "font-medium text-text" : "text-muted hover:text-text", !c.active && "opacity-50")}>
        <CategoryIcon iconName={c.icon} className={cn("size-4 shrink-0", selected && "text-accent")} />
        <span className="min-w-0 flex-1 truncate">{c.name.es}</span>
        {station?.color && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: station.color }} title={station.name} aria-hidden />}
        {soldOut > 0 && <span className="text-[10px] font-semibold text-danger tabular" title={`${soldOut} agotados`}>{soldOut}</span>}
        <span className="w-6 text-right text-xs tabular text-subtle">{count}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="grid size-8 shrink-0 place-items-center rounded-md text-subtle opacity-0 transition-opacity hover:bg-surface-3 hover:text-text focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100" aria-label={`Acciones de ${c.name.es}`}>
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onEdit}><Pencil /> Editar categoría</DropdownMenuItem>
          <DropdownMenuItem onSelect={onAddProduct}><Plus /> Añadir producto</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem danger onSelect={onDelete}><Trash2 /> Eliminar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ───────────────────────────── Products ─────────────────────────────

type RowHandlers = {
  onEdit: (p: ProductRow) => void;
  onToggleSoldOut: (p: ProductRow) => void;
  onToggleActive: (p: ProductRow) => void;
  onDuplicate: (p: ProductRow) => void;
  onDelete: (p: ProductRow) => void;
};

function ProductSection({
  cat,
  rows,
  total,
  station,
  dragEnabled,
  allergenName,
  onAdd,
  onReorder,
  ...handlers
}: {
  cat: CategoryRow;
  rows: ProductRow[];
  total: number;
  station?: StationRow;
  dragEnabled: boolean;
  allergenName: Map<string, string>;
  onAdd: () => void;
  onReorder: (ids: string[]) => void;
} & RowHandlers) {
  const sensors = useDnd();
  const dndId = useId();
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = rows.map((r) => r.id);
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  return (
    <section aria-labelledby={`cat-${cat.id}`} className="[contain-intrinsic-size:auto_480px] [content-visibility:auto]">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-accent"><CategoryIcon iconName={cat.icon} className="size-4" /></span>
        <h2 id={`cat-${cat.id}`} className="font-display text-xl">{cat.name.es}</h2>
        <Badge>{rows.length === total ? total : `${rows.length} / ${total}`}</Badge>
        <span className="text-xs text-subtle">{KIND_LABELS[cat.kind]}</span>
        {station && (
          <span className="flex items-center gap-1.5 text-xs text-subtle">
            <span className="size-2 rounded-full" style={{ backgroundColor: station.color ?? "var(--text-subtle)" }} aria-hidden /> {station.name}
          </span>
        )}
        {!cat.active && <Badge variant="warning">Categoría oculta</Badge>}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onAdd}><Plus /> Añadir</Button>
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-8 text-center text-sm text-muted">
            Aún no hay productos en esta categoría.
            <Button size="sm" variant="secondary" onClick={onAdd}><Plus /> Añadir producto</Button>
          </div>
        ) : (
          <>
            <div className={cn("hidden items-center gap-3 border-b border-border px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-subtle md:grid", COLS)} aria-hidden>
              <span />
              <span>Foto</span>
              <span>Nº</span>
              <span>Producto</span>
              <span className="hidden xl:block">Alérgenos</span>
              <span className="text-right">Carta</span>
              <span className="text-center">Estado</span>
              <span />
            </div>
            <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} modifiers={[verticalOnly]} onDragEnd={onDragEnd}>
              <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy} disabled={!dragEnabled}>
                <ul className="divide-y divide-border">
                  {rows.map((p) => (
                    <ProductLine key={p.id} p={p} dragEnabled={dragEnabled} allergenName={allergenName} {...handlers} />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </>
        )}
      </Card>
    </section>
  );
}

function ProductLine({ p, dragEnabled, allergenName, onEdit, onToggleSoldOut, onToggleActive, onDuplicate, onDelete }: { p: ProductRow; dragEnabled: boolean; allergenName: Map<string, string> } & RowHandlers) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: p.id, disabled: !dragEnabled });
  const thumb = p.images?.thumb ?? p.imageUrl;
  const missing = (["en", "fr", "de", "zh"] as const).filter((l) => !p.name[l].trim());
  const shownAllergens = p.allergens.length > 5 ? p.allergens.slice(0, 4) : p.allergens;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group relative grid items-center gap-3 bg-surface px-3 py-2 transition-colors hover:bg-surface-2/50", COLS, isDragging && "z-10 bg-surface-2 shadow-2xl")}
      data-testid="product-row"
    >
      {dragEnabled ? (
        <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="hidden h-10 w-5 cursor-grab sm:grid touch-none place-items-center text-subtle opacity-40 transition-opacity hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing" aria-label={`Mover ${p.name.es}`}>
          <GripVertical className="size-4" />
        </button>
      ) : (
        <span className="hidden sm:block" />
      )}
      <button onClick={() => onEdit(p)} className={cn("relative hidden aspect-[4/3] w-14 overflow-hidden rounded-lg bg-surface-2 sm:block", !p.active && "opacity-50")} aria-label={`Editar ${p.name.es}`} tabIndex={-1}>
        {thumb ? <Image src={thumb} alt="" fill unoptimized loading="lazy" sizes="56px" className="object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-4 text-subtle" aria-hidden />}
      </button>
      <span className={cn("hidden font-display text-lg tabular text-muted md:block", !p.active && "opacity-50")}>{p.number ?? "—"}</span>
      <button onClick={() => onEdit(p)} className="flex min-w-0 flex-col items-start text-left focus-visible:outline-offset-4">
        <span className={cn("flex w-full min-w-0 items-center gap-2", !p.active && "opacity-50")}>
          {p.number != null && <span className="text-sm text-subtle tabular md:hidden">{p.number}</span>}
          <span className="truncate text-sm font-medium group-hover:text-accent">{p.name.es}</span>
        </span>
        <span className="flex w-full min-w-0 items-center gap-1.5 text-xs text-subtle">
          {!p.active && <Badge variant="outline" className="px-1.5 py-0 text-[10px]">Oculto</Badge>}
          {p.isMixed && <Badge className="px-1.5 py-0 text-[10px]">Mixto</Badge>}
          {p.countsAsDishes !== 1 && <Badge variant="accent" className="px-1.5 py-0 text-[10px]" title="Cuenta como platos para el límite por ronda">{p.countsAsDishes === 0 ? "No cuenta" : `×${p.countsAsDishes} platos`}</Badge>}
          {missing.length > 0 && <Badge variant="warning" className="px-1.5 py-0 text-[10px]" title={`Falta traducir: ${missing.join(", ").toUpperCase()}`}>Sin {missing.join("/").toUpperCase()}</Badge>}
          <span className="truncate">{[p.unitsLabel, p.description.es].filter(Boolean).join(" · ")}</span>
        </span>
      </button>
      <span className="hidden min-w-0 items-center gap-1 xl:flex" aria-label={p.allergens.length ? `Alérgenos: ${p.allergens.map((a) => allergenName.get(a) ?? a).join(", ")}` : "Sin alérgenos"}>
        {shownAllergens.map((a) => (
          <AllergenBadge key={a} code={a as AllergenCode} label={allergenName.get(a) ?? a} size="sm" />
        ))}
        {p.allergens.length > shownAllergens.length && <span className="text-xs text-subtle">+{p.allergens.length - shownAllergens.length}</span>}
        {p.allergens.length === 0 && <span className="text-xs text-subtle">—</span>}
      </span>
      <span className="hidden text-right text-sm tabular md:block">{p.aLaCartePrice != null ? formatMoney(p.aLaCartePrice) : <span className="text-subtle">—</span>}</span>
      <button
        onClick={() => onToggleSoldOut(p)}
        aria-pressed={p.soldOut}
        aria-label={p.soldOut ? `${p.name.es}: agotado. Pulsa para marcar disponible` : `${p.name.es}: disponible. Pulsa para marcar agotado`}
        className={cn(
          "press flex h-9 min-w-[6.5rem] items-center sm:min-w-[7.25rem] justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
          p.soldOut ? "border-danger/40 bg-danger/15 text-danger hover:bg-danger/25" : "border-border bg-surface-2 text-muted hover:border-danger/40 hover:text-danger",
        )}
        data-testid="soldout-toggle"
      >
        {p.soldOut ? <Ban className="size-3.5" /> : <span className="size-1.5 rounded-full bg-success" aria-hidden />}
        {p.soldOut ? "Agotado" : "Disponible"}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-text" aria-label={`Acciones de ${p.name.es}`}>
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => onEdit(p)}><Pencil /> Editar</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDuplicate(p)}><Copy /> Duplicar</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onToggleActive(p)}>{p.active ? <><EyeOff /> Ocultar de la carta</> : <><Eye /> Mostrar en la carta</>}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem danger onSelect={() => onDelete(p)}><Trash2 /> Eliminar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
