"use client";
import { useState } from "react";
import { ArrowRight, ChefHat, CupSoda, Info, Pencil, Plus, Printer, ReceiptText, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { deleteRoute, saveRoute } from "./actions";
import { useAct, type Opt, type PrinterRow, type RouteRow } from "./shared";
import type { PrintingProps } from "./printing-manager";

type RouteDoc = RouteRow["docType"];
type Scope = "station" | "category" | "all";

const GROUPS: { doc: RouteDoc; title: string; text: string; icon: typeof ChefHat }[] = [
  { doc: "KITCHEN_TICKET", title: "Comandas de cocina", text: "Las rondas que piden las mesas.", icon: ChefHat },
  { doc: "DRINKS", title: "Bebidas del camarero", text: "Lo que el camarero añade desde su tablet. Si no hay ruta de bebidas, se usan las de comanda.", icon: CupSoda },
  { doc: "BILL", title: "Pre-cuentas", text: "Una sola impresora, normalmente la de caja.", icon: ReceiptText },
];

export function RoutesTab({ restaurantId, routes, printers, stations, categories }: PrintingProps) {
  const { pending, act } = useAct();
  const [dialog, setDialog] = useState<null | { doc: RouteDoc; row: RouteRow | null }>(null);
  const active = printers.filter((p) => p.active);
  const def = active.find((p) => p.isDefault) ?? null;

  if (printers.length === 0)
    return <EmptyState icon={<Printer />} title="Primero, una impresora" description="Las rutas deciden a qué impresora va cada plato. Añade al menos una impresora en la pestaña «Impresoras»." />;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-5">
        {GROUPS.map((g) => {
          const rows = routes.filter((r) => r.docType === g.doc);
          const Icon = g.icon;
          const full = g.doc === "BILL" && rows.length > 0;
          return (
            <Card key={g.doc} className="flex min-w-0 flex-col" data-testid={`routes-${g.doc}`}>
              <div className="flex flex-wrap items-start gap-3 p-5 pb-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl">{g.title}</h2>
                  <p className="text-sm text-muted">{g.text}</p>
                </div>
                {!full && <Button size="sm" variant="secondary" onClick={() => setDialog({ doc: g.doc, row: null })}><Plus /> Añadir ruta</Button>}
              </div>
              <ul className="flex flex-col divide-y divide-border border-t border-border">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      {r.stationName ? (
                        <Badge variant="info"><ChefHat className="size-3" /> Estación</Badge>
                      ) : r.categoryName ? (
                        <Badge variant="accent"><Tag className="size-3" /> Categoría</Badge>
                      ) : (
                        <Badge>Todo</Badge>
                      )}
                      <span className="font-medium">{r.stationName ?? r.categoryName ?? (g.doc === "BILL" ? "Todas las pre-cuentas" : "—")}</span>
                      <ArrowRight className="size-4 shrink-0 text-subtle" />
                      <span className="flex items-center gap-1.5"><Printer className="size-4 shrink-0 text-muted" />{r.printerName}</span>
                    </span>
                    <span className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label="Editar ruta" onClick={() => setDialog({ doc: g.doc, row: r })}><Pencil /></Button>
                      <Button size="icon" variant="ghost" aria-label="Eliminar ruta" disabled={pending} onClick={() => confirm("¿Eliminar esta ruta? Esos platos irán a la impresora predeterminada.") && act(deleteRoute(restaurantId, r.id), "Ruta eliminada")}><Trash2 /></Button>
                    </span>
                  </li>
                ))}
                <li className="flex items-center gap-2 px-5 py-3 text-sm text-subtle">
                  <span className="size-1.5 rounded-full bg-subtle" aria-hidden />
                  {g.doc === "BILL"
                    ? rows.length ? "Esta ruta recibe todas las pre-cuentas." : `Sin ruta: las pre-cuentas van a la predeterminada${def ? ` («${def.name}»)` : ""}.`
                    : `Todo lo demás → ${def ? `«${def.name}» (predeterminada)` : "sin impresora predeterminada: no se imprime"}`}
                </li>
              </ul>
            </Card>
          );
        })}
      </div>

      <aside className="surface-card h-fit p-5 xl:sticky xl:top-6">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg"><Info className="size-5 text-accent" /> Cómo se reparte una ronda</h2>
        <ol className="flex flex-col gap-3 text-sm text-muted">
          <li><b className="text-text">Un ticket por impresora.</b> Una ronda se divide: cada impresora recibe un único ticket con sus platos y el nombre de la estación en la cabecera.</li>
          <li><b className="text-text">Cada plato busca su ruta:</b> primero por su categoría de la carta (la más específica) y, si no hay, por su estación de cocina (KDS).</li>
          <li><b className="text-text">Sin ruta → predeterminada.</b> Los platos sin ruta van a la impresora predeterminada{def ? <> (<span className="text-text">{def.name}</span>)</> : null}.</li>
          <li><b className="text-text">Nunca dos veces.</b> Si la petición se repite, la ronda no se vuelve a imprimir. Para otra copia usa «Reimprimir» en la cola.</li>
        </ol>
      </aside>

      {dialog && <RouteDialog key={dialog.row?.id ?? dialog.doc} doc={dialog.doc} row={dialog.row} restaurantId={restaurantId} printers={active.length ? active : printers} stations={stations} categories={categories} onClose={() => setDialog(null)} />}
    </div>
  );
}

function RouteDialog({ doc, row, restaurantId, printers, stations, categories, onClose }: { doc: RouteDoc; row: RouteRow | null; restaurantId: string; printers: PrinterRow[]; stations: Opt[]; categories: (Opt & { kind: string })[]; onClose: () => void }) {
  const { pending, act } = useAct();
  const [scope, setScope] = useState<Scope>(doc === "BILL" ? "all" : row?.categoryId ? "category" : "station");
  const [stationId, setStationId] = useState(row?.kdsStationId ?? stations[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(row?.categoryId ?? (doc === "DRINKS" ? categories.find((c) => c.kind === "DRINK")?.id : undefined) ?? categories[0]?.id ?? "");
  const [printerId, setPrinterId] = useState(row?.printerId ?? printers.find((p) => !p.isDefault)?.id ?? printers[0]?.id ?? "");
  const title = GROUPS.find((g) => g.doc === doc)!.title;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            act(saveRoute({ restaurantId, id: row?.id, docType: doc, scope, printerId, kdsStationId: scope === "station" ? stationId : null, categoryId: scope === "category" ? categoryId : null }), row ? "Ruta actualizada" : "Ruta añadida", onClose);
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? "Editar ruta" : "Nueva ruta"}</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {doc !== "BILL" && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Qué platos</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ["station", "Por estación", "Plancha, sushi, barra…"],
                    ["category", "Por categoría", "Bebidas, postres…"],
                  ] as const).map(([s, t, d]) => (
                    <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)} className={cn("surface-card p-3 text-left transition-colors", scope === s && "border-accent/60 ring-1 ring-accent/40")}>
                      <span className="block text-sm font-medium">{t}</span>
                      <span className="block text-xs text-muted">{d}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {scope === "station" && (
              <Field label="Estación de cocina" htmlFor="rt-station" hint={stations.length ? undefined : "No hay estaciones: créalas en la Carta."}>
                <NativeSelect id="rt-station" value={stationId} onChange={(e) => setStationId(e.target.value)} required>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
              </Field>
            )}
            {scope === "category" && (
              <Field label="Categoría" htmlFor="rt-cat">
                <NativeSelect id="rt-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </Field>
            )}
            <Field label="Impresora" htmlFor="rt-printer">
              <NativeSelect id="rt-printer" value={printerId} onChange={(e) => setPrinterId(e.target.value)} required>
                {printers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.isDefault ? " (predeterminada)" : ""}</option>)}
              </NativeSelect>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={!printerId || (scope === "station" && !stationId) || (scope === "category" && !categoryId)}>Guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
