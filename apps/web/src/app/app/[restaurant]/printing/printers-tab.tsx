"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, Check, Cloud, KeyRound, Link2, MoreHorizontal, Network, Pencil, Plus, Printer, Radar, RefreshCw, Server, ShieldOff, Star, TimerOff, Trash2, Usb, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { expiresIn, timeAgo } from "@/lib/time-ago";
import { useNow } from "@/lib/use-now";
import { useRealtime } from "@/realtime/use-realtime";
import { cancelPairing, getPairingStatus } from "../devices/actions";
import { addDiscoveredPrinter, createAgentPairing, deletePrinter, discoverPrinters, regenerateDeviceKey, revokeAgent, savePrinter, setDefaultPrinter, testPrint } from "./actions";
import { CONNECTION_LABEL, CodeBoxes, CopyLine, StatusDot, isCloud, useAct, type AgentRow, type Charset, type Connection, type PrinterRow } from "./shared";
import type { PrintingProps } from "./printing-manager";

type Props = PrintingProps & { discoveryListeners: RefObject<Set<(agentId: string) => void>> };

const CONN_ICON: Record<Connection, typeof Network> = { AGENT_NETWORK: Network, AGENT_USB: Usb, STAR_CLOUDPRNT: Cloud, EPSON_SDP: Cloud };

export function PrintersTab({ restaurantId, serverNow, agents, agentCodes, printers, discoveryListeners }: Props) {
  const nowMs = useNow(serverNow, 1000);
  const { pending, act } = useAct();
  const router = useRouter();
  const [pairOpen, setPairOpen] = useState(false);
  const [printerDialog, setPrinterDialog] = useState<null | { row: PrinterRow | null }>(null);
  const [searching, setSearching] = useState<Record<string, true>>({});

  // Discovery results arrive as `device.updated` for the agent id.
  const searchingRef = useRef(new Set<string>());
  const stopSearching = useCallback((agentId: string) => {
    if (!searchingRef.current.delete(agentId)) return false;
    setSearching((s) => {
      const n = { ...s };
      delete n[agentId];
      return n;
    });
    return true;
  }, []);
  useEffect(() => {
    const set = discoveryListeners.current;
    const fn = (agentId: string) => {
      if (stopSearching(agentId)) toast.success("Búsqueda terminada");
    };
    set.add(fn);
    return () => void set.delete(fn);
  }, [discoveryListeners, stopSearching]);

  const startDiscovery = (a: AgentRow) =>
    act(discoverPrinters(restaurantId, a.id), undefined, () => {
      searchingRef.current.add(a.id);
      setSearching((s) => ({ ...s, [a.id]: true }));
      toast.info(`Buscando impresoras desde «${a.name}»… tarda unos segundos.`);
      setTimeout(() => {
        if (stopSearching(a.id)) toast.warning(`«${a.name}» no ha enviado resultados. Comprueba que el agente está actualizado.`);
      }, 45_000);
    });

  const configured = new Set(printers.filter((p) => p.connection === "AGENT_NETWORK").map((p) => `${p.host}:${p.port}`));

  return (
    <div className="flex flex-col gap-10">
      {/* ───────── Print agents ───────── */}
      <section aria-labelledby="agents-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="agents-title" className="font-display text-2xl">Print Agents</h2>
            <p className="max-w-2xl text-sm text-muted">Un pequeño programa en un equipo del restaurante (PC de caja, mini PC o Raspberry Pi) que recibe los tickets por una conexión saliente y los envía a las impresoras de red o USB. No hay que abrir puertos.</p>
          </div>
          <Button variant="secondary" onClick={() => setPairOpen(true)}><Link2 /> Emparejar agente</Button>
        </div>

        {agentCodes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {agentCodes.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-full border border-dashed border-border-strong py-1 pl-4 pr-1 text-sm">
                <KeyRound className="size-4 text-accent" />
                <span className="font-mono tracking-widest">{c.code}</span>
                <span className="text-muted">{c.name}</span>
                <span className="text-xs text-subtle tabular">caduca en {expiresIn(c.expiresAt, nowMs)}</span>
                <Button size="icon-sm" variant="ghost" aria-label={`Cancelar código ${c.code}`} onClick={() => confirm(`¿Cancelar el código ${c.code}?`) && act(cancelPairing(restaurantId, c.id), "Código cancelado")}><X /></Button>
              </div>
            ))}
          </div>
        )}

        {agents.length === 0 ? (
          <EmptyState
            icon={<Server />}
            className="py-8"
            title="Sin agentes emparejados"
            description="Lo necesitas para impresoras de red (IP:9100) o USB. Si solo usas Star CloudPRNT o Epson Server Direct Print, no hace falta."
            action={<Button onClick={() => setPairOpen(true)}><Link2 /> Emparejar agente</Button>}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {agents.map((a) => (
              <Card key={a.id} className="flex min-w-0 flex-col" data-testid={`agent-${a.name}`}>
                <div className="flex items-start gap-3 p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted"><Server className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium">{a.name}</h3>
                    <p className="flex items-center gap-2 text-sm">
                      <StatusDot online={a.online} />
                      <span className={a.online ? "text-success" : "text-muted"}>{a.online ? "En línea" : a.lastSeenAt ? `Desconectado · visto ${timeAgo(a.lastSeenAt, nowMs)}` : "Nunca conectado"}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {a.version && <Badge variant="outline">v{a.version}</Badge>}
                      {a.hostname && <Badge>{a.hostname}</Badge>}
                      {a.platform && <Badge>{a.platform}</Badge>}
                      <Badge>{a.printerCount} {a.printerCount === 1 ? "impresora" : "impresoras"}</Badge>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={`Acciones de ${a.name}`}><MoreHorizontal className="size-5" /></DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => startDiscovery(a)}><Radar /> Buscar impresoras</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem danger onSelect={() => confirm(`¿Revocar el agente «${a.name}»? Dejará de imprimir y sus impresoras pasarán al próximo agente que emparejes.`) && act(revokeAgent(restaurantId, a.id), (d) => `Agente «${d.name}» revocado`)}><ShieldOff /> Revocar</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="border-t border-border p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">Impresoras en su red</span>
                    <Button size="sm" variant="secondary" loading={!!searching[a.id]} disabled={pending} onClick={() => startDiscovery(a)}>
                      <Radar /> {searching[a.id] ? "Buscando…" : "Buscar impresoras"}
                    </Button>
                  </div>
                  {!a.discovered ? (
                    <p className="text-sm text-subtle">Pulsa «Buscar impresoras» con el agente en línea: escanea el puerto 9100 de su red y los anuncios mDNS.</p>
                  ) : a.discovered.printers.length === 0 ? (
                    <p className="text-sm text-subtle">No se encontró ninguna impresora {a.discovered.at ? timeAgo(a.discovered.at, nowMs) : ""}. Comprueba que están encendidas y en la misma red.</p>
                  ) : (
                    <>
                      {a.discovered.at && <p className="mb-2 text-xs text-subtle">Última búsqueda {timeAgo(a.discovered.at, nowMs)}</p>}
                      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
                        {a.discovered.printers.map((p) => {
                          const added = configured.has(`${p.host}:${p.port}`);
                          return (
                            <li key={`${p.host}:${p.port}`} className="flex items-center gap-3 px-3 py-2">
                              <Network className="size-4 shrink-0 text-muted" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm">{p.name ?? "Impresora sin nombre"}</span>
                                <span className="font-mono text-xs text-subtle">{p.host}:{p.port} · {p.source === "mdns" ? "mDNS" : "escaneo"}</span>
                              </span>
                              {added ? (
                                <Badge variant="success"><Check className="size-3" /> Añadida</Badge>
                              ) : (
                                <Button size="sm" disabled={pending} onClick={() => act(addDiscoveredPrinter({ restaurantId, agentId: a.id, host: p.host, port: p.port, name: p.name }), (d) => `Impresora «${d.name}» añadida`)}>
                                  <Plus /> Añadir
                                </Button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ───────── Printers ───────── */}
      <section aria-labelledby="printers-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="printers-title" className="font-display text-2xl">Impresoras</h2>
            <p className="text-sm text-muted">La predeterminada recibe todo lo que no tenga una ruta propia.</p>
          </div>
          <Button onClick={() => setPrinterDialog({ row: null })}><Plus /> Añadir impresora</Button>
        </div>
        {printers.length === 0 ? (
          <EmptyState icon={<Printer />} title="Aún no hay impresoras" description="Añade la impresora de cocina y, si quieres, la de barra y caja. Puedes buscarlas automáticamente desde un agente." action={<Button onClick={() => setPrinterDialog({ row: null })}><Plus /> Añadir impresora</Button>} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {printers.map((p) => {
              const Icon = CONN_ICON[p.connection];
              return (
                <Card key={p.id} className={cn("flex min-w-0 flex-col", !p.active && "opacity-60")} data-testid={`printer-${p.name}`}>
                  <div className="flex items-start gap-3 p-4">
                    <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
                      <Printer className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-medium">{p.name}</h3>
                        {p.isDefault && <Badge variant="accent"><Star className="size-3" /> Predeterminada</Badge>}
                      </div>
                      <p className="flex items-center gap-2 text-sm">
                        {p.active ? (
                          <>
                            <StatusDot online={p.online} />
                            <span className={p.online ? "text-success" : "text-danger"}>{p.online ? "En línea" : "Sin conexión"}</span>
                          </>
                        ) : (
                          <span className="text-muted">Desactivada</span>
                        )}
                        {p.pending > 0 && <Badge variant="warning">{p.pending} {p.pending === 1 ? "pendiente" : "pendientes"}</Badge>}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={`Acciones de ${p.name}`}><MoreHorizontal className="size-5" /></DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => setPrinterDialog({ row: p })}><Pencil /> Editar</DropdownMenuItem>
                        {!p.isDefault && p.active && <DropdownMenuItem onSelect={() => act(setDefaultPrinter(restaurantId, p.id), (d) => `«${d.name}» es ahora la predeterminada`)}><Star /> Hacer predeterminada</DropdownMenuItem>}
                        {isCloud(p.connection) && <DropdownMenuItem onSelect={() => confirm("¿Regenerar la clave? Tendrás que pegar la URL nueva en la impresora.") && act(regenerateDeviceKey(restaurantId, p.id), "Clave regenerada: actualiza la URL en la impresora")}><RefreshCw /> Regenerar clave</DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem danger onSelect={() => confirm(`¿Eliminar «${p.name}»? Sus rutas también se eliminarán.`) && act(deletePrinter(restaurantId, p.id), (d) => (d.deactivated ? `«${d.name}» tiene historial: se ha desactivado` : `«${d.name}» eliminada`))}><Trash2 /> Eliminar</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex flex-1 flex-col gap-2 px-4 pb-4 text-sm">
                    <p className="flex items-center gap-2 text-muted"><Icon className="size-4 shrink-0" /> {CONNECTION_LABEL[p.connection]}{!isCloud(p.connection) && <> · {p.agentName ? <span className="text-text">{p.agentName}</span> : <span className="text-warning">sin agente</span>}</>}</p>
                    {p.connection === "AGENT_NETWORK" && <p className="font-mono text-xs text-subtle">{p.host}:{p.port}</p>}
                    {p.connection === "AGENT_USB" && <p className="font-mono text-xs text-subtle">{p.usbId}</p>}
                    {p.pollUrl && <CopyLine value={p.pollUrl} label="Copiar URL de sondeo" />}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge>{p.paperWidth} mm</Badge>
                      <Badge>{p.charset}</Badge>
                      {p.copies > 1 && <Badge>{p.copies} copias</Badge>}
                      {p.largeNumbers && <Badge>Números grandes</Badge>}
                      {p.beep && <Badge>Pitido</Badge>}
                      {!p.cutPaper && <Badge variant="outline">Sin corte</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 border-t border-border px-3 py-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!p.active || pending}
                      onClick={() =>
                        act(testPrint(restaurantId, p.id), undefined, (d) =>
                          toast.success(`Prueba enviada a «${d.name}»`, { description: p.online ? "Debería salir en unos segundos." : "La impresora está sin conexión: se imprimirá al volver.", action: { label: "Ver cola", onClick: () => router.replace(`?tab=queue&printer=${p.id}`, { scroll: false }) } }),
                        )
                      }
                    >
                      <Printer /> Imprimir prueba
                    </Button>
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setPrinterDialog({ row: p })}><Pencil /> Editar</Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {pairOpen && <PairAgentDialog restaurantId={restaurantId} serverNow={serverNow} onClose={() => setPairOpen(false)} />}
      {printerDialog && <PrinterDialog key={printerDialog.row?.id ?? "new"} row={printerDialog.row} agents={agents} restaurantId={restaurantId} onClose={() => setPrinterDialog(null)} />}
    </div>
  );
}

// ───────────────────────────── Pair agent ─────────────────────────────

function PairAgentDialog({ restaurantId, serverNow, onClose }: { restaurantId: string; serverNow: number; onClose: () => void }) {
  const { pending, act } = useAct();
  const router = useRouter();
  const nowMs = useNow(serverNow, 1000);
  const [name, setName] = useState("PC cocina");
  const [created, setCreated] = useState<null | { id: string; code: string; expiresAt: string; server: string }>(null);
  const [status, setStatus] = useState<"PENDING" | "USED" | "EXPIRED" | "CANCELLED">("PENDING");

  const check = useCallback(async () => {
    if (!created) return;
    const r = await getPairingStatus(restaurantId, created.id);
    if (r.ok && r.data.state !== "PENDING") {
      setStatus(r.data.state);
      if (r.data.state === "USED") {
        toast.success("Agente emparejado");
        router.refresh();
      }
    }
  }, [created, restaurantId, router]);
  useEffect(() => {
    if (!created || status !== "PENDING") return;
    const id = setInterval(check, 3000);
    return () => clearInterval(id);
  }, [created, status, check]);
  useRealtime([`restaurant:${restaurantId}`], (e) => e.type === "printer.status" && void check(), { enabled: !!created && status === "PENDING" });

  const expired = status === "EXPIRED" || (!!created && status === "PENDING" && new Date(created.expiresAt).getTime() <= nowMs);
  const generate = () => act(createAgentPairing({ restaurantId, name }), undefined, (d) => { setStatus("PENDING"); setCreated(d); });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl">
        {!created ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); generate(); }}>
            <DialogHeader>
              <DialogTitle>Emparejar Print Agent</DialogTitle>
              <DialogDescription>Instálalo en un equipo que esté encendido durante el servicio y en la misma red que las impresoras.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <Field label="Nombre del equipo" htmlFor="ag-name" hint="Para reconocerlo en la lista, p. ej. «PC caja» o «Raspberry cocina».">
                <Input id="ag-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
              </Field>
              <ul className="grid gap-2 text-sm text-muted sm:grid-cols-3">
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">Sin abrir puertos</b>El agente se conecta hacia fuera por HTTPS, como un navegador.</li>
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">Nada se pierde</b>Si se apaga, al volver imprime todo lo pendiente.</li>
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">Nunca dos veces</b>Cada ronda tiene una clave única: los reintentos no duplican tickets.</li>
              </ul>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" loading={pending} disabled={!name.trim()}>Generar código</Button>
            </DialogFooter>
          </form>
        ) : status === "USED" ? (
          <>
            <DialogHeader><DialogTitle>¡Agente emparejado!</DialogTitle><DialogDescription>Arráncalo con <code className="font-mono text-text">buffetapp-print-agent run</code> y aparecerá «En línea».</DialogDescription></DialogHeader>
            <DialogBody className="flex flex-col items-center gap-3 py-8">
              <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success"><Check className="size-8" /></span>
              <p className="max-w-sm text-center text-sm text-muted">Las impresoras de red o USB sin agente se le asignan automáticamente. Usa «Buscar impresoras» para encontrar las de su red.</p>
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>Hecho</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Código para «{name}»</DialogTitle>
              <DialogDescription>De un solo uso. Ejecuta estos comandos en el equipo del restaurante.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-3">
                <CodeBoxes code={created.code} dim={expired} />
                {expired ? (
                  <p className="flex items-center gap-2 text-sm text-danger"><TimerOff className="size-4" /> El código ha caducado</p>
                ) : status === "CANCELLED" ? (
                  <p className="text-sm text-danger">El código se ha cancelado</p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite">
                    <span className="size-3 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden />
                    Esperando al agente… caduca en <span className="tabular text-text">{expiresIn(created.expiresAt, nowMs)}</span>
                  </p>
                )}
              </div>
              <ol className="flex flex-col gap-3 text-sm">
                <li className="flex flex-col gap-1.5">
                  <span><b>1.</b> Empareja el equipo:</span>
                  <CopyLine value={`buffetapp-print-agent pair ${created.code} --server ${created.server}`} label="Copiar comando de emparejado" />
                </li>
                <li className="flex flex-col gap-1.5">
                  <span><b>2.</b> Arráncalo (o instálalo como servicio para que arranque solo):</span>
                  <CopyLine value="buffetapp-print-agent run" label="Copiar comando run" />
                </li>
              </ol>
              <p className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-xs text-muted">
                <BookOpen className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>Binarios para Linux, macOS, Windows y Raspberry Pi (Docker), instalación como servicio y uso con USB: guía <b className="text-text">docs/PRINTING.md</b> (secciones 2 y 3). El agente guarda su credencial en <code className="font-mono">~/.buffetapp-agent/config.json</code>.</span>
              </p>
            </DialogBody>
            <DialogFooter>
              {expired || status === "CANCELLED" ? <Button onClick={generate} loading={pending}><Plus /> Generar otro código</Button> : <Button variant="ghost" onClick={onClose}>Cerrar</Button>}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Printer form ─────────────────────────────

function PrinterDialog({ row, agents, restaurantId, onClose }: { row: PrinterRow | null; agents: AgentRow[]; restaurantId: string; onClose: () => void }) {
  const { pending, act } = useAct();
  const [f, setF] = useState({
    name: row?.name ?? "",
    connection: (row?.connection ?? "AGENT_NETWORK") as Connection,
    printAgentId: row?.printAgentId ?? (agents.length === 1 ? agents[0].id : ""),
    host: row?.host ?? "",
    port: String(row?.port ?? 9100),
    usbId: row?.usbId ?? "",
    paperWidth: (row?.paperWidth ?? 80) as 58 | 80,
    charset: (row?.charset ?? "CP858") as Charset,
    copies: String(row?.copies ?? 1),
    cutPaper: row?.cutPaper ?? true,
    beep: row?.beep ?? false,
    largeNumbers: row?.largeNumbers ?? true,
    active: row?.active ?? true,
    isDefault: row?.isDefault ?? false,
  });
  const [createdUrl, setCreatedUrl] = useState<null | { name: string; url: string }>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const agentConn = !isCloud(f.connection);

  if (createdUrl)
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Configura «{createdUrl.name}»</DialogTitle><DialogDescription>Pega esta URL en la web de configuración de la impresora.</DialogDescription></DialogHeader>
          <DialogBody className="flex flex-col gap-4 text-sm">
            <CopyLine value={createdUrl.url} label="Copiar URL de sondeo" />
            {f.connection === "STAR_CLOUDPRNT" ? (
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                <li>Abre <code className="font-mono">http://IP-de-la-impresora/</code> (usuario <code>root</code>, contraseña <code>public</code>).</li>
                <li>En <b className="text-text">CloudPRNT</b>: activa el servicio, pega la URL en <i>Server URL</i> y pon <i>Polling time</i> 5 s.</li>
                <li>Guarda y reinicia. Configura fecha y hora (SNTP) para que el HTTPS funcione.</li>
              </ol>
            ) : (
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                <li>Abre <code className="font-mono">http://IP-de-la-impresora/</code> (usuario <code>epson</code>, contraseña: nº de serie).</li>
                <li>En <b className="text-text">TM-Intelligent → Server Direct Print</b>: activa, pega la URL en <i>URL 1</i> e <i>Interval</i> 5 s.</li>
                <li>Envía y reinicia. Configura fecha y hora (SNTP) para que el HTTPS funcione.</li>
              </ol>
            )}
            <p className="text-xs text-subtle">La clave de la URL es secreta. Si se filtra, regénerala desde el menú de la impresora.</p>
          </DialogBody>
          <DialogFooter><Button onClick={onClose}>Hecho</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              savePrinter({ restaurantId, id: row?.id, ...f, port: Number(f.port), copies: Number(f.copies), printAgentId: f.printAgentId || null }),
              row ? "Impresora guardada" : "Impresora añadida",
              (d) => {
                if (!row && d.pollUrl) setCreatedUrl({ name: d.name, url: d.pollUrl });
                else onClose();
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? `Editar «${row.name}»` : "Añadir impresora"}</DialogTitle>
            <DialogDescription>Impresoras térmicas ESC/POS de 58 u 80 mm.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field label="Nombre" htmlFor="pr-name"><Input id="pr-name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Cocina, Barra, Caja…" maxLength={40} required autoFocus /></Field>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Conexión</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(CONNECTION_LABEL) as Connection[]).map((c) => {
                  const Icon = CONN_ICON[c];
                  return (
                    <button key={c} type="button" aria-pressed={f.connection === c} onClick={() => set("connection", c)} className={cn("surface-card flex items-center gap-3 p-3 text-left transition-colors", f.connection === c && "border-accent/60 ring-1 ring-accent/40")}>
                      <Icon className={cn("size-5 shrink-0", f.connection === c ? "text-accent" : "text-muted")} />
                      <span>
                        <span className="block text-sm font-medium">{CONNECTION_LABEL[c]}</span>
                        <span className="block text-xs text-muted">{c === "AGENT_NETWORK" ? "IP y puerto 9100 en la red local" : c === "AGENT_USB" ? "Conectada por USB al equipo del agente" : "La impresora consulta la nube, sin agente"}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {agentConn && (
              <Field label="Print Agent" htmlFor="pr-agent" hint={agents.length ? undefined : "Aún no hay agentes: la impresora se asignará al primero que emparejes."}>
                <NativeSelect id="pr-agent" value={f.printAgentId} onChange={(e) => set("printAgentId", e.target.value)}>
                  <option value="">Sin asignar (la adoptará el próximo agente)</option>
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.online ? "" : " (desconectado)"}</option>)}
                </NativeSelect>
              </Field>
            )}
            {f.connection === "AGENT_NETWORK" && (
              <div className="grid grid-cols-[1fr_8rem] gap-3">
                <Field label="IP" htmlFor="pr-host" hint="Reserva la IP en el router (DHCP estático)."><Input id="pr-host" value={f.host} onChange={(e) => set("host", e.target.value.trim())} placeholder="192.168.1.50" className="font-mono" required inputMode="decimal" /></Field>
                <Field label="Puerto" htmlFor="pr-port"><Input id="pr-port" value={f.port} onChange={(e) => set("port", e.target.value.replace(/\D/g, ""))} className="font-mono" inputMode="numeric" required /></Field>
              </div>
            )}
            {f.connection === "AGENT_USB" && (
              <Field label="Dispositivo USB" htmlFor="pr-usb" hint="Linux: /dev/usb/lp0 o lp0. macOS/Linux con CUPS: cups:NOMBRE_COLA. Windows: nombre de la impresora.">
                <Input id="pr-usb" value={f.usbId} onChange={(e) => set("usbId", e.target.value)} placeholder="/dev/usb/lp0" className="font-mono" required />
              </Field>
            )}
            {isCloud(f.connection) && (
              row?.pollUrl && row.connection === f.connection ? (
                <Field label="URL de sondeo" hint="Pégala en la configuración de la impresora."><CopyLine value={row.pollUrl} label="Copiar URL de sondeo" /></Field>
              ) : (
                <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Al guardar se genera una URL secreta con su clave de dispositivo para pegarla en la impresora.</p>
              )
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Ancho de papel">
                <div className="flex gap-2" role="radiogroup" aria-label="Ancho de papel">
                  {([58, 80] as const).map((w) => (
                    <Button key={w} type="button" role="radio" aria-checked={f.paperWidth === w} variant={f.paperWidth === w ? "primary" : "secondary"} className="flex-1" onClick={() => set("paperWidth", w)}>{w} mm</Button>
                  ))}
                </div>
              </Field>
              <Field label="Caracteres" htmlFor="pr-charset" hint="CP858 si dudas.">
                <NativeSelect id="pr-charset" value={f.charset} onChange={(e) => set("charset", e.target.value as Charset)}>
                  <option value="CP858">CP858 · con €</option>
                  <option value="CP1252">CP1252 · Windows</option>
                  <option value="PC850">PC850 · antiguas</option>
                </NativeSelect>
              </Field>
              <Field label="Copias" htmlFor="pr-copies"><Input id="pr-copies" type="number" min={1} max={5} value={f.copies} onChange={(e) => set("copies", e.target.value)} /></Field>
            </div>

            <div className="grid gap-x-6 sm:grid-cols-2">
              <SwitchField label="Números grandes" description="Cantidad y nº de plato a doble tamaño." checked={f.largeNumbers} onCheckedChange={(v) => set("largeNumbers", v)} />
              <SwitchField label="Cortar papel" description="Corte automático al final." checked={f.cutPaper} onCheckedChange={(v) => set("cutPaper", v)} />
              <SwitchField label="Pitido" description="Avisa en cocina al llegar un ticket." checked={f.beep} onCheckedChange={(v) => set("beep", v)} />
              <SwitchField label="Activa" checked={f.active} onCheckedChange={(v) => setF((s) => ({ ...s, active: v, isDefault: v ? s.isDefault : false }))} />
              <SwitchField label="Predeterminada" description="Recibe lo que no tiene ruta. Solo puede haber una." checked={f.isDefault} disabled={!f.active} onCheckedChange={(v) => set("isDefault", v)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={!f.name.trim()}>{row ? "Guardar" : "Añadir impresora"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
