"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Copy, Grid2x2, Layers, MoreHorizontal, Plus, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAct } from "@/components/backoffice/use-act";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createMenu, deleteMenu, duplicateMenu, reorderMenus, updateMenu } from "./actions";
import { priceFrom } from "./lib";
import { GeneralTab } from "./menu-general";
import { RulesTab } from "./menu-rules";
import { PricesTab } from "./price-rules";
import { ProductMatrix } from "./product-matrix";
import { MENU_TYPE, type MenuDTO, type PageData } from "./types";

type View = "menus" | "matrix";
type Tab = "prices" | "general" | "rules";

export function BuffetMenusManager({ data, initial }: { data: PageData; initial: { menuId: string | null; view: View; tab: Tab } }) {
  const [view, setView] = useState<View>(initial.view);
  const [menuId, setMenuId] = useState<string | null>(initial.menuId);
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [drafts, setDrafts] = useState<Record<string, Partial<MenuDTO>>>({});
  const [creating, setCreating] = useState(false);
  const { pending, act } = useAct();

  const menus = data.menus.map((m) => ({ ...m, ...drafts[m.id] }));
  const selected = menus.find((m) => m.id === menuId) ?? menus[0] ?? null;

  // Keep the URL shareable (?menu=…&tab=…&view=…) without a navigation.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (view === "matrix") u.searchParams.set("view", "matrix");
    else u.searchParams.delete("view");
    if (selected) u.searchParams.set("menu", selected.id);
    else u.searchParams.delete("menu");
    if (tab !== "prices") u.searchParams.set("tab", tab);
    else u.searchParams.delete("tab");
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u);
  }, [view, selected, tab]);

  const move = (id: string, dir: -1 | 1) => {
    const ids = menus.map((m) => m.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    act(reorderMenus(data.restaurantId, ids));
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Vista" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1">
          {([["menus", "Menús y precios", "Menús", Layers], ["matrix", "Productos × menús", "Productos", Grid2x2]] as const).map(([v, label, short, Icon]) => (
            <button key={v} role="tab" aria-selected={view === v} aria-label={label} onClick={() => setView(v)} className={cn("press flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium", view === v ? "bg-surface-3 text-text" : "text-muted hover:text-text")}>
              <Icon className="size-4" /> <span className="hidden sm:inline">{label}</span><span className="sm:hidden">{short}</span>
            </button>
          ))}
        </div>
        <Button onClick={() => setCreating(true)}><Plus /> Nuevo menú</Button>
      </div>

      {view === "matrix" ? (
        <ProductMatrix data={data} />
      ) : menus.length === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="Aún no tienes menús de buffet"
          description="Crea tu primer menú, por ejemplo «Infinity · All you can eat», y define sus precios por franja (mediodía, noche, fin de semana, festivos)."
          action={<Button onClick={() => setCreating(true)}><Plus /> Crear menú</Button>}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <nav aria-label="Menús" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {menus.map((m, i) => {
              const from = priceFrom(m.priceRules);
              const active = selected?.id === m.id;
              return (
                <div key={m.id} className={cn("surface-card group relative flex items-stretch overflow-hidden transition-colors", active ? "border-accent/50 ring-1 ring-accent/30" : "hover:border-border-strong", !m.active && "opacity-60")}>
                  <span className="w-1.5 shrink-0" style={{ background: m.color ?? "var(--accent)" }} aria-hidden />
                  <button type="button" onClick={() => setMenuId(m.id)} aria-current={active ? "true" : undefined} className="min-w-0 flex-1 p-3 text-left">
                    <span className="block truncate font-medium">{m.name || "Sin nombre"}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <Badge variant="neutral">{MENU_TYPE[m.type].short}</Badge>
                      {!m.active && <Badge variant="outline">Inactivo</Badge>}
                      {m.priceRules.length === 0 ? (
                        <span className="text-warning">Sin precios</span>
                      ) : (
                        <span className="tabular">desde {formatMoney(from!, data.currency)}</span>
                      )}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 pr-1.5 opacity-100 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                    <button type="button" aria-label={`Mover ${m.name} antes`} title="Mover antes" disabled={i === 0 || pending} onClick={() => move(m.id, -1)} className="grid size-8 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-text disabled:opacity-30"><ChevronLeft className="size-4" /></button>
                    <button type="button" aria-label={`Mover ${m.name} después`} title="Mover después" disabled={i === menus.length - 1 || pending} onClick={() => move(m.id, 1)} className="grid size-8 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-text disabled:opacity-30"><ChevronRight className="size-4" /></button>
                  </div>
                </div>
              );
            })}
          </nav>

          {selected && (
            <div key={selected.id} className="flex min-w-0 flex-col gap-5 border-t border-border pt-6">
              <MenuHeader
                menu={selected}
                data={data}
                onSelect={setMenuId}
                onActiveSaved={() =>
                  setDrafts((x) => {
                    const rest = { ...x[selected.id] };
                    delete rest.active;
                    return { ...x, [selected.id]: rest };
                  })
                }
              />
              {selected.active && selected.priceRules.length === 0 && (
                <p className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
                  <AlertTriangle className="size-4 shrink-0" /> Este menú está activo pero no tiene franjas de precio: no se podrá abrir una mesa con él.
                </p>
              )}
              <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
                <TabsList className="max-w-full overflow-x-auto scrollbar-none">
                  <TabsTrigger value="prices" className="whitespace-nowrap">Precios y horarios</TabsTrigger>
                  <TabsTrigger value="general" className="whitespace-nowrap">General</TabsTrigger>
                  <TabsTrigger value="rules" className="whitespace-nowrap">Reglas y cupos</TabsTrigger>
                </TabsList>
                <TabsContent value="prices"><PricesTab menu={selected} data={data} /></TabsContent>
                <TabsContent value="general"><GeneralTab menu={selected} restaurantId={data.restaurantId} onDraft={(d) => setDrafts((x) => ({ ...x, [selected.id]: d }))} /></TabsContent>
                <TabsContent value="rules"><RulesTab menu={selected} data={data} /></TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      )}

      <NewMenuDialog open={creating} restaurantId={data.restaurantId} onClose={() => setCreating(false)} onCreated={(id) => { setMenuId(id); setView("menus"); setTab("prices"); }} />
    </div>
  );
}

function MenuHeader({ menu, data, onSelect, onActiveSaved }: { menu: MenuDTO; data: PageData; onSelect: (id: string) => void; onActiveSaved: () => void }) {
  const { pending, act } = useAct();
  const toggleActive = () =>
    act(
      updateMenu({ restaurantId: data.restaurantId, id: menu.id, name: menu.name, nameI18n: menu.nameI18n, type: menu.type, description: menu.description, includesDrinks: menu.includesDrinks, includesDessert: menu.includesDessert, excludeMixed: menu.excludeMixed, defaultMode: menu.defaultMode, color: menu.color, active: !menu.active }),
      menu.active ? "Menú desactivado" : "Menú activado",
      onActiveSaved,
    );
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="size-4 shrink-0 rounded-full" style={{ background: menu.color ?? "var(--accent)" }} aria-hidden />
        <div className="min-w-0">
          <h2 className="truncate font-display text-2xl">{menu.name}</h2>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span>{MENU_TYPE[menu.type].label}</span>
            <span aria-hidden>·</span>
            <span>{menu.includesDrinks ? "con bebida" : "sin bebida"}, {menu.includesDessert ? "con postre" : "sin postre"}</span>
            {menu.openSessionCount > 0 && (
              <>
                <span aria-hidden>·</span>
                <span className="text-success">{menu.openSessionCount} {menu.openSessionCount === 1 ? "mesa abierta" : "mesas abiertas"}</span>
              </>
            )}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={menu.active ? "success" : "outline"}>{menu.active ? <><Check className="size-3" /> Activo</> : "Inactivo"}</Badge>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon" aria-label="Acciones del menú" loading={pending}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => act(duplicateMenu(data.restaurantId, menu.id), (d) => `Creado «${d.name}» (inactivo)`, (d) => onSelect(d.id))}><Copy /> Duplicar</DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleActive}><Power /> {menu.active ? "Desactivar" : "Activar"}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              danger
              onSelect={() => {
                const msg = menu.sessionCount > 0 ? `«${menu.name}» tiene ${menu.sessionCount} mesas en el historial, así que se desactivará en lugar de eliminarse. ¿Continuar?` : `¿Eliminar «${menu.name}» con sus franjas de precio y ajustes de productos?`;
                if (confirm(msg)) act(deleteMenu(data.restaurantId, menu.id), (d) => (d.deactivated ? "El menú tiene historial: se ha desactivado" : "Menú eliminado"));
              }}
            >
              <Trash2 /> Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function NewMenuDialog({ open, restaurantId, onClose, onCreated }: { open: boolean; restaurantId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { pending, act } = useAct();
  const [name, setName] = useState("");
  const [type, setType] = useState<MenuDTO["type"]>("UNLIMITED_ROUNDS");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(createMenu({ restaurantId, name, type }), "Menú creado. Añade sus franjas de precio.", (d) => {
              onCreated(d.id);
              setName("");
              onClose();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Nuevo menú de buffet</DialogTitle>
            <DialogDescription>Después podrás definir sus precios, productos y reglas.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Nombre" htmlFor="nm-name">
              <Input id="nm-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Infinity · All you can eat" maxLength={80} required minLength={2} autoFocus />
            </Field>
            <div role="radiogroup" aria-label="Tipo de menú" className="grid gap-2">
              {(Object.keys(MENU_TYPE) as MenuDTO["type"][]).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)} className={cn("press flex items-start gap-3 rounded-xl border p-3 text-left", type === t ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-surface-2")}>
                  <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", type === t ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>{type === t && <Check className="size-3" />}</span>
                  <span>
                    <span className="block text-sm font-medium">{MENU_TYPE[t].label}</span>
                    <span className="block text-xs text-muted">{MENU_TYPE[t].description}</span>
                  </span>
                </button>
              ))}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={name.trim().length < 2}>Crear menú</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
