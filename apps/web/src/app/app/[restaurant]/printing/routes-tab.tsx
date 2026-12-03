"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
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

const GROUPS: { doc: RouteDoc; key: "kitchen" | "drinks" | "bill"; icon: typeof ChefHat }[] = [
  { doc: "KITCHEN_TICKET", key: "kitchen", icon: ChefHat },
  { doc: "DRINKS", key: "drinks", icon: CupSoda },
  { doc: "BILL", key: "bill", icon: ReceiptText },
];

export function RoutesTab({ restaurantId, routes, printers, stations, categories }: PrintingProps) {
  const t = useTranslations("admin.printing");
  const { pending, act } = useAct();
  const [dialog, setDialog] = useState<null | { doc: RouteDoc; row: RouteRow | null }>(null);
  const active = printers.filter((p) => p.active);
  const def = active.find((p) => p.isDefault) ?? null;

  if (printers.length === 0)
    return <EmptyState icon={<Printer />} title={t("routes.emptyTitle")} description={t("routes.emptyDescription")} />;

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
                  <h2 className="font-display text-xl">{t(`routes.${g.key}Title`)}</h2>
                  <p className="text-sm text-muted">{t(`routes.${g.key}Text`)}</p>
                </div>
                {!full && <Button size="sm" variant="secondary" onClick={() => setDialog({ doc: g.doc, row: null })}><Plus /> {t("routes.add")}</Button>}
              </div>
              <ul className="flex flex-col divide-y divide-border border-t border-border">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      {r.stationName ? (
                        <Badge variant="info"><ChefHat className="size-3" /> {t("routes.station")}</Badge>
                      ) : r.categoryName ? (
                        <Badge variant="accent"><Tag className="size-3" /> {t("routes.category")}</Badge>
                      ) : (
                        <Badge>{t("routes.all")}</Badge>
                      )}
                      <span className="font-medium">{r.stationName ?? r.categoryName ?? (g.doc === "BILL" ? t("routes.allBills") : "—")}</span>
                      <ArrowRight className="size-4 shrink-0 text-subtle" />
                      <span className="flex items-center gap-1.5"><Printer className="size-4 shrink-0 text-muted" />{r.printerName}</span>
                    </span>
                    <span className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label={t("routes.edit")} onClick={() => setDialog({ doc: g.doc, row: r })}><Pencil /></Button>
                      <Button size="icon" variant="ghost" aria-label={t("routes.deleteAria")} disabled={pending} onClick={() => confirm(t("routes.deleteConfirm")) && act(deleteRoute(restaurantId, r.id), t("routes.deleted"))}><Trash2 /></Button>
                    </span>
                  </li>
                ))}
                <li className="flex items-center gap-2 px-5 py-3 text-sm text-subtle">
                  <span className="size-1.5 rounded-full bg-subtle" aria-hidden />
                  {g.doc === "BILL"
                    ? rows.length ? t("routes.billRouted") : def ? t("routes.billDefaultNamed", { name: def.name }) : t("routes.billDefault")
                    : def ? t("routes.restDefault", { name: def.name }) : t("routes.restNone")}
                </li>
              </ul>
            </Card>
          );
        })}
      </div>

      <aside className="surface-card h-fit p-5 xl:sticky xl:top-6">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg"><Info className="size-5 text-accent" /> {t("routes.howTitle")}</h2>
        <ol className="flex flex-col gap-3 text-sm text-muted">
          <li>{t.rich("routes.how1", { b })}</li>
          <li>{t.rich("routes.how2", { b })}</li>
          <li>{def ? t.rich("routes.how3Named", { b, name: def.name, hl: (c) => <span className="text-text">{c}</span> }) : t.rich("routes.how3", { b })}</li>
          <li>{t.rich("routes.how4", { b })}</li>
        </ol>
      </aside>

      {dialog && <RouteDialog key={dialog.row?.id ?? dialog.doc} doc={dialog.doc} row={dialog.row} restaurantId={restaurantId} printers={active.length ? active : printers} stations={stations} categories={categories} onClose={() => setDialog(null)} />}
    </div>
  );
}

const b = (c: React.ReactNode) => <b className="text-text">{c}</b>;

function RouteDialog({ doc, row, restaurantId, printers, stations, categories, onClose }: { doc: RouteDoc; row: RouteRow | null; restaurantId: string; printers: PrinterRow[]; stations: Opt[]; categories: (Opt & { kind: string })[]; onClose: () => void }) {
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
  const { pending, act } = useAct();
  const [scope, setScope] = useState<Scope>(doc === "BILL" ? "all" : row?.categoryId ? "category" : "station");
  const [stationId, setStationId] = useState(row?.kdsStationId ?? stations[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(row?.categoryId ?? (doc === "DRINKS" ? categories.find((c) => c.kind === "DRINK")?.id : undefined) ?? categories[0]?.id ?? "");
  const [printerId, setPrinterId] = useState(row?.printerId ?? printers.find((p) => !p.isDefault)?.id ?? printers[0]?.id ?? "");
  const title = t(`routes.${GROUPS.find((g) => g.doc === doc)!.key}Title`);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            act(saveRoute({ restaurantId, id: row?.id, docType: doc, scope, printerId, kdsStationId: scope === "station" ? stationId : null, categoryId: scope === "category" ? categoryId : null }), row ? t("routes.updated") : t("routes.added"), onClose);
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? t("routes.edit") : t("routes.new")}</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {doc !== "BILL" && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">{t("routes.which")}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ["station", t("routes.byStation"), t("routes.byStationHint")],
                    ["category", t("routes.byCategory"), t("routes.byCategoryHint")],
                  ] as const).map(([s, label, d]) => (
                    <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)} className={cn("surface-card p-3 text-left transition-colors", scope === s && "border-accent/60 ring-1 ring-accent/40")}>
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted">{d}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {scope === "station" && (
              <Field label={t("routes.stationLabel")} htmlFor="rt-station" hint={stations.length ? undefined : t("routes.noStations")}>
                <NativeSelect id="rt-station" value={stationId} onChange={(e) => setStationId(e.target.value)} required>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
              </Field>
            )}
            {scope === "category" && (
              <Field label={t("routes.category")} htmlFor="rt-cat">
                <NativeSelect id="rt-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </Field>
            )}
            <Field label={t("printer")} htmlFor="rt-printer">
              <NativeSelect id="rt-printer" value={printerId} onChange={(e) => setPrinterId(e.target.value)} required>
                {printers.map((p) => <option key={p.id} value={p.id}>{p.isDefault ? t("routes.printerDefault", { name: p.name }) : p.name}</option>)}
              </NativeSelect>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={!printerId || (scope === "station" && !stationId) || (scope === "category" && !categoryId)}>{tc("save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
