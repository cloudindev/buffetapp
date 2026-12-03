"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { Download, Layers, MoreHorizontal, Nfc, Pencil, Plus, QrCode, RefreshCw, Rows3, Trash2, Copy, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { bulkCreateTables, configureNfc, createTable, deleteTable, deleteZone, rotateQr, saveZone, updateTable } from "./actions";

type Row = {
  id: string; code: string; prefix: string; number: number; seats: number; zoneId: string | null; shape: "SQUARE" | "ROUND" | "RECT"; active: boolean;
  qrUrl: string; qrSvg: string; qrRotatedAt: string; nfcMode: "NONE" | "STATIC" | "SUN"; nfcUid: string | null; openStatus: string | null;
};
type Zone = { id: string; name: string };

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(p: Promise<ActionResult<T>>, ok?: string | ((d: T) => string), after?: (d: T) => void) =>
    start(async () => {
      const r = await p;
      if (!r.ok) return void toast.error(r.error);
      if (ok) toast.success(typeof ok === "function" ? ok(r.data) : ok);
      after?.(r.data);
      router.refresh();
    });
  return { pending, act };
}

export function TablesManager({ restaurantId, slug, zones, tables, tableLimit, nfcSunAllowed, nfcTemplate }: { restaurantId: string; slug: string; zones: Zone[]; tables: Row[]; tableLimit: number | null; nfcSunAllowed: boolean; nfcTemplate: string }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<null | { kind: "new" } | { kind: "bulk" } | { kind: "edit"; row: Row } | { kind: "qr"; row: Row } | { kind: "nfc"; row: Row } | { kind: "zones" } | { kind: "pdf" }>(null);
  const tr = useTranslations("admin.tables");
  const tc = useTranslations("admin.common");
  const { pending, act } = useAct();
  const activeCount = tables.filter((t) => t.active).length;
  const groups = useMemo(() => {
    const g = new Map<string, Row[]>();
    for (const t of tables) g.set(t.zoneId ?? "none", [...(g.get(t.zoneId ?? "none") ?? []), t]);
    return [...zones.map((z) => ({ id: z.id, name: z.name, rows: g.get(z.id) ?? [] })), ...(g.get("none")?.length ? [{ id: "none", name: tr("noZone"), rows: g.get("none")! }] : [])];
  }, [tables, zones, tr]);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setDialog({ kind: "bulk" })}><Rows3 /> {tr("toolbar.bulk")}</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "new" })}><Plus /> {tr("toolbar.table")}</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "zones" })}><Layers /> {tr("toolbar.zones")}</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "pdf" })} disabled={!activeCount}><Download /> {selected.size ? tr("toolbar.pdfCount", { n: selected.size }) : tr("toolbar.pdf")}</Button>
        {selected.size > 0 && (
          <Button variant="danger" loading={pending} onClick={() => { if (confirm(tr("toolbar.rotateConfirm", { n: selected.size }))) act(rotateQr(restaurantId, [...selected]), (d) => tr("toolbar.rotated", { n: d.rotated }), () => setSelected(new Set())); }}>
            <RefreshCw /> {tr("toolbar.rotate")}
          </Button>
        )}
        <span className="ml-auto text-sm text-muted tabular">{tableLimit ? tr("toolbar.activeCountLimit", { n: activeCount, limit: tableLimit }) : tr("toolbar.activeCount", { n: activeCount })}</span>
      </div>

      {tables.length === 0 ? (
        <EmptyState icon={<QrCode />} title={tr("empty.title")} description={tr("empty.description")} action={<Button onClick={() => setDialog({ kind: "bulk" })}><Rows3 /> {tr("toolbar.bulk")}</Button>} />
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <div className="mb-3 flex items-center gap-3">
              <h2 className="font-display text-xl">{g.name}</h2>
              <Badge>{g.rows.length}</Badge>
              <button className="text-xs text-subtle hover:text-text" onClick={() => setSelected((s) => { const n = new Set(s); const all = g.rows.every((r) => n.has(r.id)); g.rows.forEach((r) => (all ? n.delete(r.id) : n.add(r.id))); return n; })}>
                {tr("grid.selectZone")}
              </button>
            </div>
            {g.rows.length === 0 ? (
              <p className="text-sm text-subtle">{tr("grid.zoneEmpty")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {g.rows.map((t) => (
                  <Card key={t.id} className={cn("group relative flex flex-col gap-3 p-4 transition-colors", selected.has(t.id) && "border-accent/60 ring-1 ring-accent/40", !t.active && "opacity-50")}>
                    <div className="flex items-start justify-between">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={selected.has(t.id)} onChange={() => toggle(t.id)} aria-label={tr("grid.selectTable", { code: t.code })} />
                        <span className="font-display text-2xl">{t.code}</span>
                      </label>
                      <DropdownMenu>
                        <DropdownMenuTrigger className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={tr("grid.actions", { code: t.code })}><MoreHorizontal className="size-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "qr", row: t })}><QrCode /> {tr("grid.viewQr")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "nfc", row: t })}><Nfc /> {tr("grid.nfcTag")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", row: t })}><Pencil /> {tc("edit")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => { if (confirm(tr("grid.rotateConfirm", { code: t.code }))) act(rotateQr(restaurantId, [t.id]), tr("grid.rotated")); }}><RefreshCw /> {tr("toolbar.rotate")}</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem danger onSelect={() => { if (confirm(tr("grid.deleteConfirm", { code: t.code }))) act(deleteTable(restaurantId, t.id), (d) => (d.deactivated ? tr("grid.deactivated") : tr("grid.deleted"))); }}><Trash2 /> {tc("delete")}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <button onClick={() => setDialog({ kind: "qr", row: t })} className="mx-auto size-24 rounded-lg bg-surface-2 p-1.5 [&_svg]:size-full" aria-label={tr("grid.qrAria", { code: t.code })} dangerouslySetInnerHTML={{ __html: t.qrSvg }} />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge>{tr("grid.pax", { n: t.seats })}</Badge>
                      {t.nfcMode !== "NONE" && <Badge variant="info"><Nfc className="size-3" /> {t.nfcMode === "SUN" ? "NFC SUN" : "NFC"}</Badge>}
                      {t.openStatus && <Badge variant={t.openStatus === "BILL_REQUESTED" ? "warning" : "success"}>{t.openStatus === "BILL_REQUESTED" ? tr("grid.bill") : tr("grid.open")}</Badge>}
                      {!t.active && <Badge variant="outline">{tr("grid.inactive")}</Badge>}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        ))
      )}

      <TableDialog open={dialog?.kind === "new" || dialog?.kind === "edit"} row={dialog?.kind === "edit" ? dialog.row : null} zones={zones} restaurantId={restaurantId} onClose={() => setDialog(null)} />
      <BulkDialog open={dialog?.kind === "bulk"} zones={zones} restaurantId={restaurantId} onClose={() => setDialog(null)} />
      <ZonesDialog open={dialog?.kind === "zones"} zones={zones} restaurantId={restaurantId} onClose={() => setDialog(null)} />
      <PdfDialog open={dialog?.kind === "pdf"} slug={slug} ids={[...selected]} onClose={() => setDialog(null)} />
      {dialog?.kind === "qr" && <QrDialog row={dialog.row} slug={slug} onClose={() => setDialog(null)} />}
      {dialog?.kind === "nfc" && <NfcDialog row={dialog.row} restaurantId={restaurantId} nfcSunAllowed={nfcSunAllowed} template={nfcTemplate} onClose={() => setDialog(null)} />}
    </div>
  );
}

function TableDialog({ open, row, zones, restaurantId, onClose }: { open: boolean; row: Row | null; zones: Zone[]; restaurantId: string; onClose: () => void }) {
  const tr = useTranslations("admin.tables");
  const tc = useTranslations("admin.common");
  const { pending, act } = useAct();
  const [active, setActive] = useState(row?.active ?? true);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent key={row?.id ?? "new"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            const base = { restaurantId, prefix: f.prefix, number: Number(f.number), seats: Number(f.seats), zoneId: f.zoneId || null, shape: f.shape as Row["shape"] };
            if (row) act(updateTable({ ...base, id: row.id, active }), tr("tableDialog.updated"), onClose);
            else act(createTable(base), (d) => tr("tableDialog.created", { code: d.code }), onClose);
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? tr("tableDialog.editTitle", { code: row.code }) : tr("tableDialog.newTitle")}</DialogTitle>
            <DialogDescription>{tr("tableDialog.description")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid grid-cols-2 gap-4">
            <Field label={tr("tableDialog.prefix")} htmlFor="t-prefix"><Input id="t-prefix" name="prefix" defaultValue={row?.prefix ?? "C"} maxLength={3} className="uppercase" /></Field>
            <Field label={tr("tableDialog.number")} htmlFor="t-number"><Input id="t-number" name="number" type="number" min={0} defaultValue={row?.number ?? ""} required /></Field>
            <Field label={tr("tableDialog.seats")} htmlFor="t-seats"><Input id="t-seats" name="seats" type="number" min={1} max={40} defaultValue={row?.seats ?? 4} /></Field>
            <Field label={tr("tableDialog.shape")} htmlFor="t-shape">
              <NativeSelect id="t-shape" name="shape" defaultValue={row?.shape ?? "SQUARE"}><option value="SQUARE">{tr("shapes.SQUARE")}</option><option value="ROUND">{tr("shapes.ROUND")}</option><option value="RECT">{tr("shapes.RECT")}</option></NativeSelect>
            </Field>
            <Field label={tr("tableDialog.zone")} htmlFor="t-zone" className="col-span-2">
              <NativeSelect id="t-zone" name="zoneId" defaultValue={row?.zoneId ?? zones[0]?.id ?? ""}><option value="">{tr("noZone")}</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</NativeSelect>
            </Field>
            {row && <div className="col-span-2 flex items-center justify-between"><span className="text-sm">{tr("tableDialog.active")}</span><Switch checked={active} onCheckedChange={setActive} /></div>}
          </DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button type="submit" loading={pending}>{tc("save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BulkDialog({ open, zones, restaurantId, onClose }: { open: boolean; zones: Zone[]; restaurantId: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const tr = useTranslations("admin.tables");
  const tc = useTranslations("admin.common");
  const [prefix, setPrefix] = useState("C");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(20);
  const n = Math.max(0, to - from + 1);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act(bulkCreateTables({ restaurantId, prefix, from, to, seats: Number(f.get("seats")), zoneId: String(f.get("zoneId") || "") || null }), (d) => (d.skipped ? tr("bulk.createdSkipped", { created: d.created, skipped: d.skipped }) : tr("bulk.created", { created: d.created })), onClose); }}>
          <DialogHeader><DialogTitle>{tr("bulk.title")}</DialogTitle><DialogDescription>{tr("bulk.description")}</DialogDescription></DialogHeader>
          <DialogBody className="grid grid-cols-3 gap-4">
            <Field label={tr("tableDialog.prefix")} htmlFor="b-prefix"><Input id="b-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={3} /></Field>
            <Field label={tr("bulk.from")} htmlFor="b-from"><Input id="b-from" type="number" min={0} value={from} onChange={(e) => setFrom(Number(e.target.value))} /></Field>
            <Field label={tr("bulk.to")} htmlFor="b-to"><Input id="b-to" type="number" min={0} value={to} onChange={(e) => setTo(Number(e.target.value))} /></Field>
            <Field label={tr("tableDialog.seats")} htmlFor="b-seats"><Input id="b-seats" name="seats" type="number" min={1} defaultValue={4} /></Field>
            <Field label={tr("tableDialog.zone")} htmlFor="b-zone" className="col-span-2"><NativeSelect id="b-zone" name="zoneId" defaultValue={zones[0]?.id ?? ""}><option value="">{tr("noZone")}</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</NativeSelect></Field>
            <p className="col-span-3 rounded-xl bg-surface-2 p-3 text-sm text-muted">{tr.rich("bulk.preview", { n, range: n > 0 ? `${prefix}${from}${n > 1 ? ` … ${prefix}${to}` : ""}` : "—", b: (c) => <b className="text-text">{c}</b> })}</p>
          </DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button type="submit" loading={pending} disabled={n <= 0}>{tr("bulk.submit", { n })}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ZonesDialog({ open, zones, restaurantId, onClose }: { open: boolean; zones: Zone[]; restaurantId: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const tr = useTranslations("admin.tables");
  const tc = useTranslations("admin.common");
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{tr("zones.title")}</DialogTitle><DialogDescription>{tr("zones.description")}</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col gap-2">
          {zones.map((z) => (
            <form key={z.id} className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(saveZone({ restaurantId, id: z.id, name: String(new FormData(e.currentTarget).get("name")) }), tr("zones.saved")); }}>
              <Input name="name" defaultValue={z.name} aria-label={tr("zones.nameAria")} />
              <Button type="submit" variant="secondary" size="icon" aria-label={tc("save")}><Pencil /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label={tc("delete")} onClick={() => { if (confirm(tr("zones.deleteConfirm", { name: z.name }))) act(deleteZone(restaurantId, z.id), tr("zones.deleted")); }}><Trash2 /></Button>
            </form>
          ))}
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); act(saveZone({ restaurantId, name }), tr("zones.created"), () => setName("")); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("zones.new")} aria-label={tr("zones.new")} />
            <Button type="submit" loading={pending} disabled={!name.trim()}><Plus /> {tc("add")}</Button>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function PdfDialog({ open, slug, ids, onClose }: { open: boolean; slug: string; ids: string[]; onClose: () => void }) {
  const tr = useTranslations("admin.tables");
  const formats = [
    { id: "a4", title: tr("pdf.a4Title"), text: tr("pdf.a4Text") },
    { id: "a6", title: tr("pdf.a6Title"), text: tr("pdf.a6Text") },
    { id: "5x5", title: tr("pdf.5x5Title"), text: tr("pdf.5x5Text") },
  ];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{tr("pdf.title")}</DialogTitle><DialogDescription>{ids.length ? tr("pdf.selected", { n: ids.length }) : tr("pdf.all")} {tr("pdf.includes")}</DialogDescription></DialogHeader>
        <DialogBody className="grid gap-3">
          {formats.map((f) => (
            <a key={f.id} href={`/app/${slug}/tables/pdf?format=${f.id}${ids.length ? `&ids=${ids.join(",")}` : ""}`} className="surface-card flex items-center gap-4 p-4 hover:border-accent/50" download data-testid={`pdf-${f.id}`}>
              <Download className="size-5 text-accent" />
              <span><span className="block font-medium">{f.title}</span><span className="text-sm text-muted">{f.text}</span></span>
            </a>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function QrDialog({ row, slug, onClose }: { row: Row; slug: string; onClose: () => void }) {
  const tr = useTranslations("admin.tables");
  const intl = ADMIN_INTL_LOCALE[useLocale() as AdminLocale];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{tr("qr.title", { code: row.code })}</DialogTitle><DialogDescription>{tr("qr.description")}</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col items-center gap-4">
          <div className="size-56 rounded-2xl bg-surface-2 p-3 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: row.qrSvg }} />
          <div className="flex w-full items-center gap-2 rounded-xl bg-surface-2 p-2 pl-3 text-xs text-muted">
            <span className="flex-1 truncate font-mono">{row.qrUrl}</span>
            <Button size="icon-sm" variant="ghost" aria-label={tr("qr.copyUrl")} onClick={() => { navigator.clipboard.writeText(row.qrUrl); toast.success(tr("qr.urlCopied")); }}><Copy /></Button>
          </div>
          <p className="text-xs text-subtle">{tr("qr.generatedOn", { date: new Date(row.qrRotatedAt).toLocaleDateString(intl) })}</p>
        </DialogBody>
        <DialogFooter><Button variant="secondary" asChild><a href={`/app/${slug}/tables/pdf?format=a6&ids=${row.id}`} download><Download /> {tr("qr.tentCard")}</a></Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NfcDialog({ row, restaurantId, nfcSunAllowed, template, onClose }: { row: Row; restaurantId: string; nfcSunAllowed: boolean; template: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const [mode, setMode] = useState<Row["nfcMode"]>(row.nfcMode);
  const [uid, setUid] = useState(row.nfcUid ?? "");
  const [keys, setKeys] = useState<{ metaKey: string; fileKey: string } | null>(null);
  const tr = useTranslations("admin.tables");
  const tc = useTranslations("admin.common");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{tr("nfc.title", { code: row.code })}</DialogTitle><DialogDescription>{tr("nfc.description")}</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ["NONE", tr("nfc.noneTitle"), tr("nfc.noneText")],
              ["STATIC", tr("nfc.staticTitle"), tr("nfc.staticText")],
              ["SUN", tr("nfc.sunTitle"), tr("nfc.sunText")],
            ] as const).map(([m, title, text]) => (
              <button key={m} type="button" disabled={m === "SUN" && !nfcSunAllowed} onClick={() => setMode(m)} className={cn("surface-card p-3 text-left transition-colors disabled:opacity-40", mode === m && "border-accent/60 ring-1 ring-accent/40")}>
                <span className="block text-sm font-medium">{title}</span>
                <span className="text-xs text-muted">{text}{m === "SUN" && !nfcSunAllowed ? ` ${tr("nfc.proPlan")}` : ""}</span>
              </button>
            ))}
          </div>
          {mode !== "NONE" && (
            <Field label={tr("nfc.uid")} hint={tr("nfc.uidHint")} htmlFor="nfc-uid">
              <Input id="nfc-uid" value={uid} onChange={(e) => setUid(e.target.value.toUpperCase())} maxLength={14} className="font-mono" />
            </Field>
          )}
          {mode === "STATIC" && (
            <div className="rounded-xl bg-surface-2 p-3 text-sm">
              <p className="mb-1 text-muted">{tr("nfc.staticHelp")}</p>
              <code className="break-all text-xs">{row.qrUrl}</code>
            </div>
          )}
          {mode === "SUN" && !keys && (
            <p className="flex gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning"><Info className="mt-0.5 size-4 shrink-0" /> {tr("nfc.sunWarning")}</p>
          )}
          {keys && (
            <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent-soft p-4 text-sm">
              <p className="font-medium text-accent">{tr("nfc.keysTitle")}</p>
              {([["Key 1 · SDM Meta Read", keys.metaKey], ["Key 2 · SDM File Read", keys.fileKey]] as const).map(([l, v]) => (
                <div key={l} className="flex items-center gap-2"><span className="w-44 shrink-0 text-muted">{l}</span><code className="flex-1 break-all font-mono text-xs">{v}</code><Button size="icon-sm" variant="ghost" aria-label={tc("copy")} onClick={() => navigator.clipboard.writeText(v)}><Copy /></Button></div>
              ))}
              <div className="flex items-start gap-2"><span className="w-44 shrink-0 text-muted">{tr("nfc.template")}</span><code className="flex-1 break-all font-mono text-xs">{template}</code></div>
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                {(["step1", "step2", "step3", "step4", "step5"] as const).map((k) => (
                  <li key={k}>{tr(`nfc.${k}`)}</li>
                ))}
              </ol>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{keys ? tc("done") : tc("cancel")}</Button>
          {!keys && <Button loading={pending} onClick={() => act(configureNfc({ restaurantId, tableId: row.id, mode, uid: uid || null }), tr("nfc.saved"), (d) => (d.keys ? setKeys(d.keys) : onClose()))}>{mode === "SUN" ? tr("nfc.generate") : tc("save")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
