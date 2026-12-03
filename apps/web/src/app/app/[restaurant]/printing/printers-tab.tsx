"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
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
import { useNow } from "@/lib/use-now";
import { useRealtime } from "@/realtime/use-realtime";
import { cancelPairing, getPairingStatus } from "../devices/actions";
import { addDiscoveredPrinter, createAgentPairing, deletePrinter, discoverPrinters, regenerateDeviceKey, revokeAgent, savePrinter, setDefaultPrinter, testPrint } from "./actions";
import { CONNECTIONS, CodeBoxes, CopyLine, StatusDot, isCloud, useAct, useTimeFormat, type AgentRow, type Charset, type Connection, type PrinterRow } from "./shared";
import type { PrintingProps } from "./printing-manager";

type Props = PrintingProps & { discoveryListeners: RefObject<Set<(agentId: string) => void>> };

const CONN_ICON: Record<Connection, typeof Network> = { AGENT_NETWORK: Network, AGENT_USB: Usb, STAR_CLOUDPRNT: Cloud, EPSON_SDP: Cloud };

export function PrintersTab({ restaurantId, serverNow, agents, agentCodes, printers, discoveryListeners }: Props) {
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
  const { ago, expiresIn } = useTimeFormat();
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
      if (stopSearching(agentId)) toast.success(t("agents.discoveryDone"));
    };
    set.add(fn);
    return () => void set.delete(fn);
  }, [discoveryListeners, stopSearching, t]);

  const startDiscovery = (a: AgentRow) =>
    act(discoverPrinters(restaurantId, a.id), undefined, () => {
      searchingRef.current.add(a.id);
      setSearching((s) => ({ ...s, [a.id]: true }));
      toast.info(t("agents.discovering", { name: a.name }));
      setTimeout(() => {
        if (stopSearching(a.id)) toast.warning(t("agents.discoveryTimeout", { name: a.name }));
      }, 45_000);
    });

  const configured = new Set(printers.filter((p) => p.connection === "AGENT_NETWORK").map((p) => `${p.host}:${p.port}`));

  return (
    <div className="flex flex-col gap-10">
      {/* ───────── Print agents ───────── */}
      <section aria-labelledby="agents-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="agents-title" className="font-display text-2xl">{t("agents.title")}</h2>
            <p className="max-w-2xl text-sm text-muted">{t("agents.description")}</p>
          </div>
          <Button variant="secondary" onClick={() => setPairOpen(true)}><Link2 /> {t("agents.pair")}</Button>
        </div>

        {agentCodes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {agentCodes.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-full border border-dashed border-border-strong py-1 pl-4 pr-1 text-sm">
                <KeyRound className="size-4 text-accent" />
                <span className="font-mono tracking-widest">{c.code}</span>
                <span className="text-muted">{c.name}</span>
                <span className="text-xs text-subtle tabular">{t("agents.expiresIn", { time: expiresIn(c.expiresAt, nowMs) })}</span>
                <Button size="icon-sm" variant="ghost" aria-label={t("agents.cancelCodeAria", { code: c.code })} onClick={() => confirm(t("agents.cancelCodeConfirm", { code: c.code })) && act(cancelPairing(restaurantId, c.id), t("agents.codeCancelled"))}><X /></Button>
              </div>
            ))}
          </div>
        )}

        {agents.length === 0 ? (
          <EmptyState
            icon={<Server />}
            className="py-8"
            title={t("agents.emptyTitle")}
            description={t("agents.emptyDescription")}
            action={<Button onClick={() => setPairOpen(true)}><Link2 /> {t("agents.pair")}</Button>}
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
                      <span className={a.online ? "text-success" : "text-muted"}>{a.online ? t("online") : a.lastSeenAt ? t("agents.offlineSeen", { ago: ago(a.lastSeenAt, nowMs) }) : t("agents.neverConnected")}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {a.version && <Badge variant="outline">v{a.version}</Badge>}
                      {a.hostname && <Badge>{a.hostname}</Badge>}
                      {a.platform && <Badge>{a.platform}</Badge>}
                      <Badge>{t("agents.printerCount", { n: a.printerCount })}</Badge>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={t("actionsAria", { name: a.name })}><MoreHorizontal className="size-5" /></DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => startDiscovery(a)}><Radar /> {t("agents.discover")}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem danger onSelect={() => confirm(t("agents.revokeConfirm", { name: a.name })) && act(revokeAgent(restaurantId, a.id), (d) => t("agents.revoked", { name: d.name }))}><ShieldOff /> {t("agents.revoke")}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="border-t border-border p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{t("agents.networkPrinters")}</span>
                    <Button size="sm" variant="secondary" loading={!!searching[a.id]} disabled={pending} onClick={() => startDiscovery(a)}>
                      <Radar /> {searching[a.id] ? t("agents.searching") : t("agents.discover")}
                    </Button>
                  </div>
                  {!a.discovered ? (
                    <p className="text-sm text-subtle">{t("agents.discoverHint")}</p>
                  ) : a.discovered.printers.length === 0 ? (
                    <p className="text-sm text-subtle">{t("agents.noneFound", { ago: a.discovered.at ? ago(a.discovered.at, nowMs) : "" })}</p>
                  ) : (
                    <>
                      {a.discovered.at && <p className="mb-2 text-xs text-subtle">{t("agents.lastSearch", { ago: ago(a.discovered.at, nowMs) })}</p>}
                      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
                        {a.discovered.printers.map((p) => {
                          const added = configured.has(`${p.host}:${p.port}`);
                          return (
                            <li key={`${p.host}:${p.port}`} className="flex items-center gap-3 px-3 py-2">
                              <Network className="size-4 shrink-0 text-muted" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm">{p.name ?? t("agents.unnamedPrinter")}</span>
                                <span className="font-mono text-xs text-subtle">{p.host}:{p.port} · {p.source === "mdns" ? t("agents.sourceMdns") : t("agents.sourceScan")}</span>
                              </span>
                              {added ? (
                                <Badge variant="success"><Check className="size-3" /> {t("agents.added")}</Badge>
                              ) : (
                                <Button size="sm" disabled={pending} onClick={() => act(addDiscoveredPrinter({ restaurantId, agentId: a.id, host: p.host, port: p.port, name: p.name }), (d) => t("agents.printerAdded", { name: d.name }))}>
                                  <Plus /> {tc("add")}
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
            <h2 id="printers-title" className="font-display text-2xl">{t("printers.title")}</h2>
            <p className="text-sm text-muted">{t("printers.description")}</p>
          </div>
          <Button onClick={() => setPrinterDialog({ row: null })}><Plus /> {t("printers.add")}</Button>
        </div>
        {printers.length === 0 ? (
          <EmptyState icon={<Printer />} title={t("printers.emptyTitle")} description={t("printers.emptyDescription")} action={<Button onClick={() => setPrinterDialog({ row: null })}><Plus /> {t("printers.add")}</Button>} />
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
                        {p.isDefault && <Badge variant="accent"><Star className="size-3" /> {t("printers.default")}</Badge>}
                      </div>
                      <p className="flex items-center gap-2 text-sm">
                        {p.active ? (
                          <>
                            <StatusDot online={p.online} />
                            <span className={p.online ? "text-success" : "text-danger"}>{p.online ? t("online") : t("printers.offline")}</span>
                          </>
                        ) : (
                          <span className="text-muted">{t("printers.inactive")}</span>
                        )}
                        {p.pending > 0 && <Badge variant="warning">{t("printers.pending", { n: p.pending })}</Badge>}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={t("actionsAria", { name: p.name })}><MoreHorizontal className="size-5" /></DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => setPrinterDialog({ row: p })}><Pencil /> {tc("edit")}</DropdownMenuItem>
                        {!p.isDefault && p.active && <DropdownMenuItem onSelect={() => act(setDefaultPrinter(restaurantId, p.id), (d) => t("printers.madeDefault", { name: d.name }))}><Star /> {t("printers.makeDefault")}</DropdownMenuItem>}
                        {isCloud(p.connection) && <DropdownMenuItem onSelect={() => confirm(t("printers.regenerateConfirm")) && act(regenerateDeviceKey(restaurantId, p.id), t("printers.regenerated"))}><RefreshCw /> {t("printers.regenerate")}</DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem danger onSelect={() => confirm(t("printers.deleteConfirm", { name: p.name })) && act(deletePrinter(restaurantId, p.id), (d) => (d.deactivated ? t("printers.deactivated", { name: d.name }) : t("printers.deleted", { name: d.name })))}><Trash2 /> {tc("delete")}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex flex-1 flex-col gap-2 px-4 pb-4 text-sm">
                    <p className="flex items-center gap-2 text-muted"><Icon className="size-4 shrink-0" /> {t(`connection.${p.connection}`)}{!isCloud(p.connection) && <> · {p.agentName ? <span className="text-text">{p.agentName}</span> : <span className="text-warning">{t("printers.noAgent")}</span>}</>}</p>
                    {p.connection === "AGENT_NETWORK" && <p className="font-mono text-xs text-subtle">{p.host}:{p.port}</p>}
                    {p.connection === "AGENT_USB" && <p className="font-mono text-xs text-subtle">{p.usbId}</p>}
                    {p.pollUrl && <CopyLine value={p.pollUrl} label={t("copyPollUrl")} />}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge>{p.paperWidth} mm</Badge>
                      <Badge>{p.charset}</Badge>
                      {p.copies > 1 && <Badge>{t("printers.copies", { n: p.copies })}</Badge>}
                      {p.largeNumbers && <Badge>{t("largeNumbers")}</Badge>}
                      {p.beep && <Badge>{t("printers.beep")}</Badge>}
                      {!p.cutPaper && <Badge variant="outline">{t("printers.noCut")}</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 border-t border-border px-3 py-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!p.active || pending}
                      onClick={() =>
                        act(testPrint(restaurantId, p.id), undefined, (d) =>
                          toast.success(t("printers.testSent", { name: d.name }), { description: p.online ? t("printers.testSoon") : t("printers.testOffline"), action: { label: t("printers.viewQueue"), onClick: () => router.replace(`?tab=queue&printer=${p.id}`, { scroll: false }) } }),
                        )
                      }
                    >
                      <Printer /> {t("printers.testPrint")}
                    </Button>
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setPrinterDialog({ row: p })}><Pencil /> {tc("edit")}</Button>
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
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
  const { expiresIn } = useTimeFormat();
  const { pending, act } = useAct();
  const router = useRouter();
  const nowMs = useNow(serverNow, 1000);
  const [name, setName] = useState(() => t("pair.defaultName"));
  const [created, setCreated] = useState<null | { id: string; code: string; expiresAt: string; server: string }>(null);
  const [status, setStatus] = useState<"PENDING" | "USED" | "EXPIRED" | "CANCELLED">("PENDING");

  const check = useCallback(async () => {
    if (!created) return;
    const r = await getPairingStatus(restaurantId, created.id);
    if (r.ok && r.data.state !== "PENDING") {
      setStatus(r.data.state);
      if (r.data.state === "USED") {
        toast.success(t("pair.paired"));
        router.refresh();
      }
    }
  }, [created, restaurantId, router, t]);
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
              <DialogTitle>{t("pair.title")}</DialogTitle>
              <DialogDescription>{t("pair.description")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <Field label={t("pair.nameLabel")} htmlFor="ag-name" hint={t("pair.nameHint")}>
                <Input id="ag-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
              </Field>
              <ul className="grid gap-2 text-sm text-muted sm:grid-cols-3">
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">{t("pair.noPortsTitle")}</b>{t("pair.noPortsText")}</li>
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">{t("pair.nothingLostTitle")}</b>{t("pair.nothingLostText")}</li>
                <li className="rounded-xl bg-surface-2 p-3"><b className="block text-text">{t("pair.neverTwiceTitle")}</b>{t("pair.neverTwiceText")}</li>
              </ul>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
              <Button type="submit" loading={pending} disabled={!name.trim()}>{t("pair.generate")}</Button>
            </DialogFooter>
          </form>
        ) : status === "USED" ? (
          <>
            <DialogHeader><DialogTitle>{t("pair.doneTitle")}</DialogTitle><DialogDescription>{t.rich("pair.doneDescription", { code: (c) => <code className="font-mono text-text">{c}</code> })}</DialogDescription></DialogHeader>
            <DialogBody className="flex flex-col items-center gap-3 py-8">
              <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success"><Check className="size-8" /></span>
              <p className="max-w-sm text-center text-sm text-muted">{t("pair.doneText")}</p>
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>{tc("done")}</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("pair.codeTitle", { name })}</DialogTitle>
              <DialogDescription>{t("pair.codeDescription")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-3">
                <CodeBoxes code={created.code} dim={expired} />
                {expired ? (
                  <p className="flex items-center gap-2 text-sm text-danger"><TimerOff className="size-4" /> {t("pair.expired")}</p>
                ) : status === "CANCELLED" ? (
                  <p className="text-sm text-danger">{t("pair.cancelled")}</p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite">
                    <span className="size-3 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden />
                    {t.rich("pair.waiting", { time: expiresIn(created.expiresAt, nowMs), hl: (c) => <span className="tabular text-text">{c}</span> })}
                  </p>
                )}
              </div>
              <ol className="flex flex-col gap-3 text-sm">
                <li className="flex flex-col gap-1.5">
                  <span>{t.rich("pair.step1", { b: (c) => <b>{c}</b> })}</span>
                  <CopyLine value={`buffetapp-print-agent pair ${created.code} --server ${created.server}`} label={t("pair.copyPairCmd")} />
                </li>
                <li className="flex flex-col gap-1.5">
                  <span>{t.rich("pair.step2", { b: (c) => <b>{c}</b> })}</span>
                  <CopyLine value="buffetapp-print-agent run" label={t("pair.copyRunCmd")} />
                </li>
              </ol>
              <p className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-xs text-muted">
                <BookOpen className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>{t.rich("pair.docs", { b: (c) => <b className="text-text">{c}</b>, code: (c) => <code className="font-mono">{c}</code> })}</span>
              </p>
            </DialogBody>
            <DialogFooter>
              {expired || status === "CANCELLED" ? <Button onClick={generate} loading={pending}><Plus /> {t("pair.another")}</Button> : <Button variant="ghost" onClick={onClose}>{tc("close")}</Button>}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Printer form ─────────────────────────────

/** Tags used by the cloud printer setup steps. */
const rich = {
  mono: (c: React.ReactNode) => <code className="font-mono">{c}</code>,
  code: (c: React.ReactNode) => <code>{c}</code>,
  b: (c: React.ReactNode) => <b className="text-text">{c}</b>,
  i: (c: React.ReactNode) => <i>{c}</i>,
};

function PrinterDialog({ row, agents, restaurantId, onClose }: { row: PrinterRow | null; agents: AgentRow[]; restaurantId: string; onClose: () => void }) {
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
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
          <DialogHeader><DialogTitle>{t("cloud.title", { name: createdUrl.name })}</DialogTitle><DialogDescription>{t("cloud.description")}</DialogDescription></DialogHeader>
          <DialogBody className="flex flex-col gap-4 text-sm">
            <CopyLine value={createdUrl.url} label={t("copyPollUrl")} />
            {f.connection === "STAR_CLOUDPRNT" ? (
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                <li>{t.rich("cloud.star1", rich)}</li>
                <li>{t.rich("cloud.star2", rich)}</li>
                <li>{t("cloud.star3")}</li>
              </ol>
            ) : (
              <ol className="ml-4 list-decimal space-y-1 text-muted">
                <li>{t.rich("cloud.epson1", rich)}</li>
                <li>{t.rich("cloud.epson2", rich)}</li>
                <li>{t("cloud.epson3")}</li>
              </ol>
            )}
            <p className="text-xs text-subtle">{t("cloud.secret")}</p>
          </DialogBody>
          <DialogFooter><Button onClick={onClose}>{tc("done")}</Button></DialogFooter>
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
              row ? t("form.saved") : t("form.added"),
              (d) => {
                if (!row && d.pollUrl) setCreatedUrl({ name: d.name, url: d.pollUrl });
                else onClose();
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{row ? t("form.editTitle", { name: row.name }) : t("printers.add")}</DialogTitle>
            <DialogDescription>{t("form.description")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field label={tc("name")} htmlFor="pr-name"><Input id="pr-name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={t("form.namePlaceholder")} maxLength={40} required autoFocus /></Field>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("form.connection")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {CONNECTIONS.map((c) => {
                  const Icon = CONN_ICON[c];
                  return (
                    <button key={c} type="button" aria-pressed={f.connection === c} onClick={() => set("connection", c)} className={cn("surface-card flex items-center gap-3 p-3 text-left transition-colors", f.connection === c && "border-accent/60 ring-1 ring-accent/40")}>
                      <Icon className={cn("size-5 shrink-0", f.connection === c ? "text-accent" : "text-muted")} />
                      <span>
                        <span className="block text-sm font-medium">{t(`connection.${c}`)}</span>
                        <span className="block text-xs text-muted">{c === "AGENT_NETWORK" ? t("form.hintNetwork") : c === "AGENT_USB" ? t("form.hintUsb") : t("form.hintCloud")}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {agentConn && (
              <Field label={t("form.agent")} htmlFor="pr-agent" hint={agents.length ? undefined : t("form.noAgentsHint")}>
                <NativeSelect id="pr-agent" value={f.printAgentId} onChange={(e) => set("printAgentId", e.target.value)}>
                  <option value="">{t("form.unassigned")}</option>
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.online ? a.name : t("form.agentOffline", { name: a.name })}</option>)}
                </NativeSelect>
              </Field>
            )}
            {f.connection === "AGENT_NETWORK" && (
              <div className="grid grid-cols-[1fr_8rem] gap-3">
                <Field label={t("form.ip")} htmlFor="pr-host" hint={t("form.ipHint")}><Input id="pr-host" value={f.host} onChange={(e) => set("host", e.target.value.trim())} placeholder="192.168.1.50" className="font-mono" required inputMode="decimal" /></Field>
                <Field label={t("form.port")} htmlFor="pr-port"><Input id="pr-port" value={f.port} onChange={(e) => set("port", e.target.value.replace(/\D/g, ""))} className="font-mono" inputMode="numeric" required /></Field>
              </div>
            )}
            {f.connection === "AGENT_USB" && (
              <Field label={t("form.usb")} htmlFor="pr-usb" hint={t("form.usbHint")}>
                <Input id="pr-usb" value={f.usbId} onChange={(e) => set("usbId", e.target.value)} placeholder="/dev/usb/lp0" className="font-mono" required />
              </Field>
            )}
            {isCloud(f.connection) && (
              row?.pollUrl && row.connection === f.connection ? (
                <Field label={t("form.pollUrl")} hint={t("form.pollUrlHint")}><CopyLine value={row.pollUrl} label={t("copyPollUrl")} /></Field>
              ) : (
                <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{t("form.pollUrlInfo")}</p>
              )
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("paperWidth")}>
                <div className="flex gap-2" role="radiogroup" aria-label={t("paperWidth")}>
                  {([58, 80] as const).map((w) => (
                    <Button key={w} type="button" role="radio" aria-checked={f.paperWidth === w} variant={f.paperWidth === w ? "primary" : "secondary"} className="flex-1" onClick={() => set("paperWidth", w)}>{w} mm</Button>
                  ))}
                </div>
              </Field>
              <Field label={t("charset")} htmlFor="pr-charset" hint={t("form.charsetHint")}>
                <NativeSelect id="pr-charset" value={f.charset} onChange={(e) => set("charset", e.target.value as Charset)}>
                  <option value="CP858">{t("form.charsetCP858")}</option>
                  <option value="CP1252">{t("form.charsetCP1252")}</option>
                  <option value="PC850">{t("form.charsetPC850")}</option>
                </NativeSelect>
              </Field>
              <Field label={t("form.copies")} htmlFor="pr-copies"><Input id="pr-copies" type="number" min={1} max={5} value={f.copies} onChange={(e) => set("copies", e.target.value)} /></Field>
            </div>

            <div className="grid gap-x-6 sm:grid-cols-2">
              <SwitchField label={t("largeNumbers")} description={t("form.largeNumbersHint")} checked={f.largeNumbers} onCheckedChange={(v) => set("largeNumbers", v)} />
              <SwitchField label={t("form.cutPaper")} description={t("form.cutPaperHint")} checked={f.cutPaper} onCheckedChange={(v) => set("cutPaper", v)} />
              <SwitchField label={t("printers.beep")} description={t("form.beepHint")} checked={f.beep} onCheckedChange={(v) => set("beep", v)} />
              <SwitchField label={t("form.active")} checked={f.active} onCheckedChange={(v) => setF((s) => ({ ...s, active: v, isDefault: v ? s.isDefault : false }))} />
              <SwitchField label={t("printers.default")} description={t("form.defaultHint")} checked={f.isDefault} disabled={!f.active} onCheckedChange={(v) => set("isDefault", v)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={!f.name.trim()}>{row ? tc("save") : t("printers.add")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
