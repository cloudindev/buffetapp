"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
  const { pending, act } = useAct();
  const activeCount = tables.filter((t) => t.active).length;
  const groups = useMemo(() => {
    const g = new Map<string, Row[]>();
    for (const t of tables) g.set(t.zoneId ?? "none", [...(g.get(t.zoneId ?? "none") ?? []), t]);
    return [...zones.map((z) => ({ id: z.id, name: z.name, rows: g.get(z.id) ?? [] })), ...(g.get("none")?.length ? [{ id: "none", name: "Sin zona", rows: g.get("none")! }] : [])];
  }, [tables, zones]);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setDialog({ kind: "bulk" })}><Rows3 /> Alta masiva</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "new" })}><Plus /> Mesa</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "zones" })}><Layers /> Zonas</Button>
        <Button variant="secondary" onClick={() => setDialog({ kind: "pdf" })} disabled={!activeCount}><Download /> PDF de QR{selected.size ? ` (${selected.size})` : ""}</Button>
        {selected.size > 0 && (
          <Button variant="danger" loading={pending} onClick={() => { if (confirm(`¿Regenerar el QR de ${selected.size} mesas? Los QR impresos dejarán de funcionar.`)) act(rotateQr(restaurantId, [...selected]), (d) => `${d.rotated} QR regenerados. Imprime el PDF nuevo.`, () => setSelected(new Set())); }}>
            <RefreshCw /> Regenerar QR
          </Button>
        )}
        <span className="ml-auto text-sm text-muted tabular">{activeCount}{tableLimit ? ` / ${tableLimit}` : ""} mesas activas</span>
      </div>

      {tables.length === 0 ? (
        <EmptyState icon={<QrCode />} title="Aún no hay mesas" description="Crea de una vez las mesas de tu sala, por ejemplo C1 a C20. Se generan sus QR automáticamente." action={<Button onClick={() => setDialog({ kind: "bulk" })}><Rows3 /> Alta masiva</Button>} />
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <div className="mb-3 flex items-center gap-3">
              <h2 className="font-display text-xl">{g.name}</h2>
              <Badge>{g.rows.length}</Badge>
              <button className="text-xs text-subtle hover:text-text" onClick={() => setSelected((s) => { const n = new Set(s); const all = g.rows.every((r) => n.has(r.id)); g.rows.forEach((r) => (all ? n.delete(r.id) : n.add(r.id))); return n; })}>
                Seleccionar zona
              </button>
            </div>
            {g.rows.length === 0 ? (
              <p className="text-sm text-subtle">Sin mesas en esta zona.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {g.rows.map((t) => (
                  <Card key={t.id} className={cn("group relative flex flex-col gap-3 p-4 transition-colors", selected.has(t.id) && "border-accent/60 ring-1 ring-accent/40", !t.active && "opacity-50")}>
                    <div className="flex items-start justify-between">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={selected.has(t.id)} onChange={() => toggle(t.id)} aria-label={`Seleccionar ${t.code}`} />
                        <span className="font-display text-2xl">{t.code}</span>
                      </label>
                      <DropdownMenu>
                        <DropdownMenuTrigger className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={`Acciones ${t.code}`}><MoreHorizontal className="size-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "qr", row: t })}><QrCode /> Ver QR</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "nfc", row: t })}><Nfc /> Etiqueta NFC</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", row: t })}><Pencil /> Editar</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => { if (confirm(`¿Regenerar el QR de ${t.code}? El QR impreso dejará de funcionar.`)) act(rotateQr(restaurantId, [t.id]), "QR regenerado"); }}><RefreshCw /> Regenerar QR</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem danger onSelect={() => { if (confirm(`¿Eliminar la mesa ${t.code}?`)) act(deleteTable(restaurantId, t.id), (d) => (d.deactivated ? "La mesa tiene historial: se ha desactivado" : "Mesa eliminada")); }}><Trash2 /> Eliminar</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <button onClick={() => setDialog({ kind: "qr", row: t })} className="mx-auto size-24 rounded-lg bg-surface-2 p-1.5 [&_svg]:size-full" aria-label={`QR de ${t.code}`} dangerouslySetInnerHTML={{ __html: t.qrSvg }} />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge>{t.seats} pax</Badge>
                      {t.nfcMode !== "NONE" && <Badge variant="info"><Nfc className="size-3" /> {t.nfcMode === "SUN" ? "NFC SUN" : "NFC"}</Badge>}
                      {t.openStatus && <Badge variant={t.openStatus === "BILL_REQUESTED" ? "warning" : "success"}>{t.openStatus === "BILL_REQUESTED" ? "Cuenta" : "Abierta"}</Badge>}
                      {!t.active && <Badge variant="outline">Inactiva</Badge>}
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
            if (row) act(updateTable({ ...base, id: row.id, active }), "Mesa actualizada", onClose);
            else act(createTable(base), (d) => `Mesa ${d.code} creada`, onClose);
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? `Editar ${row.code}` : "Nueva mesa"}</DialogTitle>
            <DialogDescription>El código de mesa es el prefijo más el número (C + 4 = C4).</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid grid-cols-2 gap-4">
            <Field label="Prefijo" htmlFor="t-prefix"><Input id="t-prefix" name="prefix" defaultValue={row?.prefix ?? "C"} maxLength={3} className="uppercase" /></Field>
            <Field label="Número" htmlFor="t-number"><Input id="t-number" name="number" type="number" min={0} defaultValue={row?.number ?? ""} required /></Field>
            <Field label="Plazas" htmlFor="t-seats"><Input id="t-seats" name="seats" type="number" min={1} max={40} defaultValue={row?.seats ?? 4} /></Field>
            <Field label="Forma" htmlFor="t-shape">
              <NativeSelect id="t-shape" name="shape" defaultValue={row?.shape ?? "SQUARE"}><option value="SQUARE">Cuadrada</option><option value="ROUND">Redonda</option><option value="RECT">Rectangular</option></NativeSelect>
            </Field>
            <Field label="Zona" htmlFor="t-zone" className="col-span-2">
              <NativeSelect id="t-zone" name="zoneId" defaultValue={row?.zoneId ?? zones[0]?.id ?? ""}><option value="">Sin zona</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</NativeSelect>
            </Field>
            {row && <div className="col-span-2 flex items-center justify-between"><span className="text-sm">Mesa activa</span><Switch checked={active} onCheckedChange={setActive} /></div>}
          </DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" loading={pending}>Guardar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BulkDialog({ open, zones, restaurantId, onClose }: { open: boolean; zones: Zone[]; restaurantId: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const [prefix, setPrefix] = useState("C");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(20);
  const n = Math.max(0, to - from + 1);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act(bulkCreateTables({ restaurantId, prefix, from, to, seats: Number(f.get("seats")), zoneId: String(f.get("zoneId") || "") || null }), (d) => `${d.created} mesas creadas${d.skipped ? ` (${d.skipped} ya existían)` : ""}`, onClose); }}>
          <DialogHeader><DialogTitle>Alta masiva de mesas</DialogTitle><DialogDescription>Ejemplo: prefijo C, del 1 al 20 → C1, C2 … C20.</DialogDescription></DialogHeader>
          <DialogBody className="grid grid-cols-3 gap-4">
            <Field label="Prefijo" htmlFor="b-prefix"><Input id="b-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={3} /></Field>
            <Field label="Desde" htmlFor="b-from"><Input id="b-from" type="number" min={0} value={from} onChange={(e) => setFrom(Number(e.target.value))} /></Field>
            <Field label="Hasta" htmlFor="b-to"><Input id="b-to" type="number" min={0} value={to} onChange={(e) => setTo(Number(e.target.value))} /></Field>
            <Field label="Plazas" htmlFor="b-seats"><Input id="b-seats" name="seats" type="number" min={1} defaultValue={4} /></Field>
            <Field label="Zona" htmlFor="b-zone" className="col-span-2"><NativeSelect id="b-zone" name="zoneId" defaultValue={zones[0]?.id ?? ""}><option value="">Sin zona</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</NativeSelect></Field>
            <p className="col-span-3 rounded-xl bg-surface-2 p-3 text-sm text-muted">Se crearán <b className="text-text">{n}</b> mesas: {n > 0 ? `${prefix}${from}${n > 1 ? ` … ${prefix}${to}` : ""}` : "—"}</p>
          </DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" loading={pending} disabled={n <= 0}>Crear {n} mesas</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ZonesDialog({ open, zones, restaurantId, onClose }: { open: boolean; zones: Zone[]; restaurantId: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Zonas</DialogTitle><DialogDescription>Sala, terraza, reservado… Sirven para organizar el plano y los QR.</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col gap-2">
          {zones.map((z) => (
            <form key={z.id} className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(saveZone({ restaurantId, id: z.id, name: String(new FormData(e.currentTarget).get("name")) }), "Zona guardada"); }}>
              <Input name="name" defaultValue={z.name} aria-label="Nombre de zona" />
              <Button type="submit" variant="secondary" size="icon" aria-label="Guardar"><Pencil /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Eliminar" onClick={() => { if (confirm(`¿Eliminar la zona ${z.name}? Sus mesas quedarán sin zona.`)) act(deleteZone(restaurantId, z.id), "Zona eliminada"); }}><Trash2 /></Button>
            </form>
          ))}
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); act(saveZone({ restaurantId, name }), "Zona creada", () => setName("")); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva zona" aria-label="Nueva zona" />
            <Button type="submit" loading={pending} disabled={!name.trim()}><Plus /> Añadir</Button>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function PdfDialog({ open, slug, ids, onClose }: { open: boolean; slug: string; ids: string[]; onClose: () => void }) {
  const formats = [
    { id: "a4", title: "Pegatinas A4", text: "Varias por hoja (63 × 88 mm), para recortar." },
    { id: "a6", title: "Tent cards A6", text: "Una por página, con logo, para doblar o enmarcar." },
    { id: "5x5", title: "Pegatinas 5 × 5 cm", text: "Para el borde de la mesa o junto a la etiqueta NFC." },
  ];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Descargar QR imprimibles</DialogTitle><DialogDescription>{ids.length ? `${ids.length} mesas seleccionadas.` : "Todas las mesas activas."} Incluye «Mesa C4», el QR y «Escanea o acerca tu móvil».</DialogDescription></DialogHeader>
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
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>QR de la mesa {row.code}</DialogTitle><DialogDescription>Este QR no permite pedir por sí solo: la mesa debe estar abierta y se pide el PIN de la tablet.</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col items-center gap-4">
          <div className="size-56 rounded-2xl bg-surface-2 p-3 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: row.qrSvg }} />
          <div className="flex w-full items-center gap-2 rounded-xl bg-surface-2 p-2 pl-3 text-xs text-muted">
            <span className="flex-1 truncate font-mono">{row.qrUrl}</span>
            <Button size="icon-sm" variant="ghost" aria-label="Copiar URL" onClick={() => { navigator.clipboard.writeText(row.qrUrl); toast.success("URL copiada"); }}><Copy /></Button>
          </div>
          <p className="text-xs text-subtle">Generado el {new Date(row.qrRotatedAt).toLocaleDateString("es-ES")}</p>
        </DialogBody>
        <DialogFooter><Button variant="secondary" asChild><a href={`/app/${slug}/tables/pdf?format=a6&ids=${row.id}`} download><Download /> Tent card A6</a></Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NfcDialog({ row, restaurantId, nfcSunAllowed, template, onClose }: { row: Row; restaurantId: string; nfcSunAllowed: boolean; template: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const [mode, setMode] = useState<Row["nfcMode"]>(row.nfcMode);
  const [uid, setUid] = useState(row.nfcUid ?? "");
  const [keys, setKeys] = useState<{ metaKey: string; fileKey: string } | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Etiqueta NFC · Mesa {row.code}</DialogTitle><DialogDescription>Los móviles leen NFC de 13,56 MHz (NTAG). Las tarjetas RFID de 125 kHz no sirven.</DialogDescription></DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ["NONE", "Sin NFC", "Solo QR."],
              ["STATIC", "NFC estático", "NTAG213/215. URL fija como el QR: pide PIN."],
              ["SUN", "NFC seguro (SUN)", "NTAG 424 DNA. URL única en cada lectura: no pide PIN."],
            ] as const).map(([m, title, text]) => (
              <button key={m} type="button" disabled={m === "SUN" && !nfcSunAllowed} onClick={() => setMode(m)} className={cn("surface-card p-3 text-left transition-colors disabled:opacity-40", mode === m && "border-accent/60 ring-1 ring-accent/40")}>
                <span className="block text-sm font-medium">{title}</span>
                <span className="text-xs text-muted">{text}{m === "SUN" && !nfcSunAllowed ? " (plan Pro)" : ""}</span>
              </button>
            ))}
          </div>
          {mode !== "NONE" && (
            <Field label="UID de la etiqueta (opcional)" hint="14 caracteres hexadecimales, p. ej. 04DE5F1EACC040" htmlFor="nfc-uid">
              <Input id="nfc-uid" value={uid} onChange={(e) => setUid(e.target.value.toUpperCase())} maxLength={14} className="font-mono" />
            </Field>
          )}
          {mode === "STATIC" && (
            <div className="rounded-xl bg-surface-2 p-3 text-sm">
              <p className="mb-1 text-muted">Graba esta URL en la etiqueta con NXP TagWriter (Android) → «Escribir etiquetas» → «Nuevo conjunto de datos» → «Enlace»:</p>
              <code className="break-all text-xs">{row.qrUrl}</code>
            </div>
          )}
          {mode === "SUN" && !keys && (
            <p className="flex gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning"><Info className="mt-0.5 size-4 shrink-0" /> Al guardar se generan claves AES nuevas. Se muestran una sola vez; si ya habías grabado esta etiqueta, tendrás que volver a configurarla.</p>
          )}
          {keys && (
            <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent-soft p-4 text-sm">
              <p className="font-medium text-accent">Claves de la etiqueta (cópialas ahora, no se volverán a mostrar)</p>
              {([["Key 1 · SDM Meta Read", keys.metaKey], ["Key 2 · SDM File Read", keys.fileKey]] as const).map(([l, v]) => (
                <div key={l} className="flex items-center gap-2"><span className="w-44 shrink-0 text-muted">{l}</span><code className="flex-1 break-all font-mono text-xs">{v}</code><Button size="icon-sm" variant="ghost" aria-label="Copiar" onClick={() => navigator.clipboard.writeText(v)}><Copy /></Button></div>
              ))}
              <div className="flex items-start gap-2"><span className="w-44 shrink-0 text-muted">Plantilla URL NDEF</span><code className="flex-1 break-all font-mono text-xs">{template}</code></div>
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                <li>Abre NXP TagXplorer (PC con lector PC/SC) y lee la etiqueta NTAG 424 DNA.</li>
                <li>Escribe el NDEF con la plantilla de URL de arriba en el fichero 02.</li>
                <li>Activa SDM: espejo de UID y contador cifrados con Key 1, y MAC con Key 2. Fija PICCDataOffset en el inicio de «picc_data=» y SDMMACOffset = SDMMACInputOffset en el inicio de «cmac=».</li>
                <li>Cambia Key 1 y Key 2 por las de arriba y cambia la Key 0 (maestra) por una propia.</li>
                <li>Acerca un móvil: debe abrir la mesa sin pedir PIN si está abierta. Guía detallada en docs/NFC.md.</li>
              </ol>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{keys ? "Hecho" : "Cancelar"}</Button>
          {!keys && <Button loading={pending} onClick={() => act(configureNfc({ restaurantId, tableId: row.id, mode, uid: uid || null }), "Etiqueta guardada", (d) => (d.keys ? setKeys(d.keys) : onClose()))}>{mode === "SUN" ? "Generar claves y guardar" : "Guardar"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
