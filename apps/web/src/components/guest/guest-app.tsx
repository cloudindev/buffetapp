"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, ChevronUp, Filter, Globe, Hash, History, Info, KeyRound, Minus, Plus, Receipt, Search, Trash2, UtensilsCrossed, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { AllergenBadge, type AllergenCode } from "@/components/icons/allergen-icons";
import { useRealtime } from "@/realtime/use-realtime";
import { chime } from "@/components/ops/sound";
import { LOCALE_FLAGS, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { formatMoney } from "@/lib/money";
import { formatCountdown } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { GuestCatalog, GuestProduct } from "@/server/services/catalog";
import { guestCallWaiter, guestCart, guestCatalog, guestRequestBill, guestSendRound, guestState, setLocale, type GuestStateData } from "@/server/actions/guest";
import { ProductCard } from "./product-card";
import { BlurImage } from "./blur-image";
import { ProductSheet } from "./product-sheet";
import { LandscapeGuard } from "./landscape-guard";
import { NumberPad } from "./numpad";
import { ProgressRing } from "./progress-ring";
import { useOutbox } from "./outbox";
import { CategoryIcon } from "@/components/backoffice/category-icon";

type View = "menu" | "rounds" | "bill";
const STATUS_STYLE: Record<string, string> = { PENDING: "bg-surface-3 text-muted", PREPARING: "bg-info/15 text-info", READY: "bg-accent-soft text-accent", SERVED: "bg-success/15 text-success", CANCELLED: "bg-danger/15 text-danger line-through" };

export type GuestAppProps = {
  sessionId: string;
  restaurantId: string;
  mode: "kiosk" | "mobile";
  locales: string[];
  initialState: GuestStateData;
  initialCatalog: GuestCatalog;
  /** Kiosk: called when the session ends (paid/cancelled) to return to the waiting screen. */
  onEnded?: () => void;
  /** Kiosk: rendered in the header (logo with long-press exit). */
  brandSlot?: React.ReactNode;
  idleSeconds?: number;
};

export function GuestApp({ sessionId, restaurantId, mode, locales, initialState, initialCatalog, onEnded, brandSlot, idleSeconds }: GuestAppProps) {
  const t = useTranslations("guest");
  const locale = useLocale();
  const router = useRouter();
  const kiosk = mode === "kiosk";
  const [state, setState] = useState<GuestStateData>(initialState);
  const [catalog, setCatalog] = useState<GuestCatalog>(initialCatalog);
  const [offset, setOffset] = useState(() => new Date(initialState.serverTime).getTime() - Date.now());
  const [view, setView] = useState<View>("menu");
  const [activeCat, setActiveCat] = useState<string | null>(initialCatalog.categories[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<GuestProduct | null>(null);
  const [numpad, setNumpad] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [hideExcluded, setHideExcluded] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [sending, startSend] = useTransition();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const sections = useRef<Record<string, HTMLElement | null>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  /** Cart writes in flight: server snapshots are ignored meanwhile so they don't undo the optimistic cart. */
  const pending = useRef(0);
  const [flash, setFlash] = useState<{ productId: string; key: number } | null>(null);

  // ── data ────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const r = await guestState({ sessionId });
    if (r.ok && pending.current === 0) {
      setState(r.data);
      setOffset(new Date(r.data.serverTime).getTime() - Date.now());
    }
  }, [sessionId]);
  const loadCatalog = useCallback(async (loc = locale) => {
    const r = await guestCatalog({ sessionId, locale: loc });
    if (r.ok) setCatalog(r.data);
  }, [sessionId, locale]);

  const status = useRealtime(
    [`session:${sessionId}`, `menu:${restaurantId}`],
    (e) => {
      if (e.type === "ping" || e.type === "hello") return;
      if (e.type === "menu.changed") {
        // Menu or restaurant settings (e.g. order by number) changed in the panel.
        loadCatalog();
        return void load();
      }
      if (e.type === "order.updated") chime("order");
      load();
    },
    { onSync: () => { load(); loadCatalog(); } },
  );

  const outbox = useOutbox(sessionId, kiosk, load);

  // countdown ticker
  useEffect(() => {
    const i = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  const secondsLeft = state.round.nextRoundAt ? Math.max(0, Math.ceil((new Date(state.round.nextRoundAt).getTime() - (nowMs + offset)) / 1000)) : 0;
  const prevLeft = useRef(secondsLeft);
  useEffect(() => {
    if (prevLeft.current > 0 && secondsLeft === 0) load();
    prevLeft.current = secondsLeft;
  }, [secondsLeft, load]);

  // kiosk: back to the top of the menu after inactivity
  useEffect(() => {
    if (!kiosk || !idleSeconds) return;
    let last = Date.now();
    const mark = () => (last = Date.now());
    window.addEventListener("pointerdown", mark, { passive: true });
    const i = setInterval(() => {
      if (Date.now() - last > idleSeconds * 1000) {
        last = Date.now();
        setSheet(null);
        setNumpad(false);
        setFilterOpen(false);
        setCallOpen(false);
        setBillOpen(false);
        setQuery("");
        setView("menu");
        scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
    }, 5000);
    return () => {
      clearInterval(i);
      window.removeEventListener("pointerdown", mark);
    };
  }, [kiosk, idleSeconds]);

  const ended = state.session.status === "PAID" || state.session.status === "CANCELLED" || !state.me;
  useEffect(() => {
    if (ended && onEnded) {
      const tm = setTimeout(onEnded, 6000);
      return () => clearTimeout(tm);
    }
  }, [ended, onEnded]);

  // ── derived ─────────────────────────────────────────────────────────────
  const labels = useMemo(() => Object.fromEntries([...catalog.allergens, ...catalog.tags].map((x) => [x.code, x.name])), [catalog]);
  const byNumber = useMemo(() => new Map(Object.values(catalog.products).filter((p) => p.number != null).map((p) => [p.number!, p])), [catalog]);
  const inCart = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of state.cart) m[c.productId] = (m[c.productId] ?? 0) + c.qty;
    return m;
  }, [state.cart]);
  const flagged = useCallback((p: GuestProduct) => excluded.length > 0 && p.allergens.some((a) => excluded.includes(a)), [excluded]);
  const q = query.trim().toLowerCase();
  const visibleCats = useMemo(
    () =>
      catalog.categories
        .map((c) => ({ ...c, products: c.productIds.map((id) => catalog.products[id]).filter((p) => p && !(hideExcluded && flagged(p)) && (!q || p.name.toLowerCase().includes(q) || String(p.number ?? "") === q || p.description.toLowerCase().includes(q))) }))
        .filter((c) => c.products.length > 0),
    [catalog, q, hideExcluded, flagged],
  );
  const cartItems = state.cart.reduce((s, c) => s + c.qty, 0);
  const r = state.round;
  const bill = state.session.status === "BILL_REQUESTED";
  const limitExceeded = r.dishLimit != null && r.dishesInCart > r.dishLimit;
  const quotaExceeded = r.quotas.some((x) => x.used + x.inCart > x.quota);
  const blocked = secondsLeft > 0 || r.waitingService || (state.rules.maxRounds != null && r.countingRoundsSent >= state.rules.maxRounds);
  const canSend = cartItems > 0 && !limitExceeded && !quotaExceeded && !blocked && state.session.status === "OPEN";

  // scroll-spy: the active category is the last one whose title has passed the top third of the
  // list; at the very end of the list, the last category (short ones never get that high).
  useEffect(() => {
    const root = scroller.current;
    if (!root || view !== "menu") return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const ids = visibleCats.map((c) => c.id);
      if (!ids.length) return;
      const atEnd = root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.3;
      let current = ids[0]!;
      for (const id of ids) if ((sections.current[id]?.getBoundingClientRect().top ?? Infinity) <= line) current = id;
      setActiveCat(atEnd ? ids.at(-1)! : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [visibleCats, view]);

  // Keep the active category visible in the side rail (tablet) and the chip bar (phone) while the
  // dishes scroll, with the next category peeking, so the rail follows the list.
  useEffect(() => {
    if (!activeCat) return;
    for (const [box, vertical] of [[rail.current, true], [chips.current, false]] as const) {
      const el = box?.querySelector<HTMLElement>(`[data-cat-btn="${CSS.escape(activeCat)}"]`);
      if (!box || !el || !box.offsetParent) continue;
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const [start, end, bStart, bEnd, size] = vertical ? [r.top, r.bottom, b.top, b.bottom, r.height] : [r.left, r.right, b.left, b.right, r.width];
      const delta = start < bStart + size ? start - bStart - size : end > bEnd - size ? end - bEnd + size : 0;
      if (delta) box.scrollBy({ [vertical ? "top" : "left"]: delta, behavior: "smooth" });
    }
  }, [activeCat]);

  const jumpTo = (id: string) => {
    setActiveCat(id);
    sections.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ── actions ─────────────────────────────────────────────────────────────
  /** Runs a cart write and reloads the real state once no other write is in flight. */
  const cartWrite = async (write: () => Promise<"queued" | { ok: boolean; error?: string }>) => {
    pending.current++;
    let queued = false;
    try {
      const res = await write();
      if (res === "queued") {
        queued = true;
        toast(t("queued"), { icon: "📶" });
      } else if (!res.ok) toast.error(res.error);
    } finally {
      pending.current--;
      if (pending.current === 0 && !queued) load();
    }
  };
  // Added dishes show up in the table order at once (with a flash), the server confirms behind.
  const add = async (p: GuestProduct, qty = 1, note: string | null = null) => {
    if (p.soldOut) return;
    setState((s) => optimisticAdd(s, p, qty, note?.trim() || null));
    setFlash((f) => ({ productId: p.id, key: (f?.key ?? 0) + 1 }));
    navigator.vibrate?.(20);
    await cartWrite(() => outbox.run({ kind: "cart", op: { op: "add", productId: p.id, qty, note } }, () => guestCart(sessionId, { op: "add", productId: p.id, qty, note })));
  };
  const setQty = async (cartItemId: string, qty: number) => {
    if (cartItemId.startsWith("tmp-")) return; // not saved yet
    setState((s) => optimisticQty(s, catalog, cartItemId, qty));
    await cartWrite(() => guestCart(sessionId, { op: "qty", cartItemId, qty }));
  };
  useEffect(() => {
    if (!flash) return;
    const tm = setTimeout(() => setFlash(null), 1200);
    return () => clearTimeout(tm);
  }, [flash]);
  const send = () =>
    startSend(async () => {
      const res = await outbox.run({ kind: "send" }, () => guestSendRound({ sessionId }));
      if (res === "queued") return void toast(t("queued"), { icon: "📶" });
      if (!res.ok) {
        toast.error(res.error, { duration: 6000 });
        load();
        return;
      }
      chime("order");
      toast.success(t("sent", { n: res.data.roundNumber }));
      setCartOpen(false);
      load();
    });
  const call = async (reason: "HELP" | "DRINKS" | "OTHER") => {
    const res = await guestCallWaiter({ sessionId, reason });
    setCallOpen(false);
    if (res.ok) toast.success(t("callSent"));
    else toast.error(res.error);
  };
  const requestBill = async () => {
    const res = await guestRequestBill({ sessionId });
    setBillOpen(false);
    if (!res.ok) toast.error(res.error);
    load();
  };
  const changeLocale = async (l: string) => {
    await setLocale(l);
    await loadCatalog(l);
    router.refresh();
  };

  // ── end states ──────────────────────────────────────────────────────────
  if (ended || bill) {
    return <EndScreen state={state} bill={bill && !ended} kiosk={kiosk} onCall={() => call("HELP")} />;
  }

  const cartPanel = (
    <CartPanel state={state} catalog={catalog} flash={flash} canSend={canSend} sending={sending} blocked={blocked} secondsLeft={secondsLeft} limitExceeded={limitExceeded} quotaExceeded={quotaExceeded} onQty={setQty} onSend={send} onClear={async () => { await guestCart(sessionId, { op: "clear" }); load(); }} />
  );

  return (
    <div className={cn("flex h-dvh flex-col overflow-hidden", kiosk && "kiosk-mode")}>
      <LandscapeGuard />
      {/* ── header ─────────────────────────────────────────────── */}
      <header className="z-20 flex items-center gap-3 border-b border-border bg-surface/95 px-3 py-2 backdrop-blur md:px-5 md:py-3">
        {brandSlot ??
          (state.restaurant.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={state.restaurant.logoUrl} alt={state.restaurant.name} className="size-11 shrink-0 rounded-xl object-cover" data-testid="guest-logo" draggable={false} />
          ))}
        <div className="min-w-0">
          <p className="font-display text-2xl leading-none md:text-3xl" data-testid="guest-table">{state.session.tableCode}</p>
          <p className="mt-0.5 truncate text-xs text-muted">{state.session.menuName} · {t("guests", { n: state.session.adults + state.session.children + state.session.infants })}</p>
        </div>
        <div className="ml-auto flex items-center gap-2 md:gap-4">
          {r.dishLimit != null ? (
            <ProgressRing value={r.dishesInCart} max={r.dishLimit} danger={limitExceeded} size={kiosk ? 64 : 52}>
              <span className="tabular text-sm font-bold" data-testid="round-progress">{r.dishesInCart}/{r.dishLimit}</span>
            </ProgressRing>
          ) : (
            r.quotas[0] && (
              <ProgressRing value={r.quotas[0].used + r.quotas[0].inCart} max={r.quotas[0].quota} danger={quotaExceeded} size={kiosk ? 64 : 52}>
                <span className="tabular text-sm font-bold">{r.quotas[0].used + r.quotas[0].inCart}/{r.quotas[0].quota}</span>
              </ProgressRing>
            )
          )}
          <div className="hidden min-w-28 sm:block">
            <p className="text-xs text-muted">{t("round", { n: r.roundNumber })}</p>
            {secondsLeft > 0 ? (
              <p className="tabular font-semibold text-warning" data-testid="round-countdown">{formatCountdown(secondsLeft)}</p>
            ) : r.waitingService ? (
              <p className="text-xs text-warning">{t("waitingService")}</p>
            ) : (
              <p className="text-sm font-medium text-success">{t("canOrder")}</p>
            )}
          </div>
          {status !== "open" && <WifiOff className="size-5 text-warning" aria-label={t("offline")} />}
          {kiosk && state.pin && (
            <Button variant="secondary" size={kiosk ? "lg" : "md"} onClick={() => setPinOpen(true)} data-testid="kiosk-pin-button">
              <KeyRound />
              <span className="tabular font-mono tracking-widest">{state.pin.pin}</span>
            </Button>
          )}
          <LocaleMenu locales={locales} current={locale} onChange={changeLocale} />
          <Button variant="secondary" size={kiosk ? "lg" : "icon"} onClick={() => setCallOpen(true)} aria-label={t("callWaiter")} data-testid="call-waiter">
            <Bell />
            {kiosk && <span className="hidden lg:inline">{t("callWaiter")}</span>}
          </Button>
        </div>
      </header>
      {/* mobile countdown strip */}
      <div className={cn("flex items-center justify-between border-b border-border px-3 py-1.5 text-sm sm:hidden", secondsLeft > 0 ? "bg-warning/10 text-warning" : "text-success")}>
        <span>{t("round", { n: r.roundNumber })}</span>
        <span className="tabular font-medium">{secondsLeft > 0 ? t("nextRoundIn", { time: formatCountdown(secondsLeft) }) : r.waitingService ? t("waitingService") : t("canOrder")}</span>
      </div>

      <div className={cn("flex min-h-0 flex-1", kiosk ? "" : "lg:grid lg:grid-cols-[200px_1fr_360px] lg:grid-rows-[minmax(0,1fr)]")}>
        {/* ── category rail (tablet) ─────────────────────────── */}
        <nav ref={rail} className={cn("hidden shrink-0 flex-col gap-1 overflow-y-auto border-r border-border p-3 scrollbar-none", kiosk ? "flex w-52" : "lg:flex")} aria-label="Categorías">
          {view === "menu" &&
            visibleCats.map((c) => (
              <button key={c.id} type="button" data-cat-btn={c.id} onClick={() => jumpTo(c.id)} className={cn("press flex items-center gap-2 rounded-xl px-3 py-3 text-left text-[0.95rem]", activeCat === c.id ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-2")}>
                <CategoryIcon iconName={c.icon} className="size-5 shrink-0" />
                <span className="line-clamp-2">{c.name}</span>
              </button>
            ))}
          <div className="mt-auto space-y-1 pt-3">
            <SideTab active={view === "rounds"} onClick={() => setView(view === "rounds" ? "menu" : "rounds")} icon={<History />} label={`${t("history")} (${state.orders.length})`} />
            <SideTab active={view === "bill"} onClick={() => setView(view === "bill" ? "menu" : "bill")} icon={<Receipt />} label={t("bill")} />
          </div>
        </nav>

        {/* ── main column ────────────────────────────────────── */}
        <div className="flex min-w-0 flex-1 flex-col">
          {view === "menu" && (
            <div className="flex items-center gap-2 border-b border-border px-3 py-2 md:px-4">
              <div className="relative flex-1">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input className="h-11 pl-9" placeholder={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} inputMode="search" data-testid="guest-search" />
                {query && <button type="button" aria-label={t("close")} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted" onClick={() => setQuery("")}><X className="size-4" /></button>}
              </div>
              {state.restaurant.orderByNumber && <Button variant="secondary" size="lg" onClick={() => setNumpad(true)} data-testid="open-numpad"><Hash />{kiosk && <span className="hidden md:inline">{t("byNumber")}</span>}</Button>}
              <Button variant={excluded.length ? "primary" : "secondary"} size="lg" onClick={() => setFilterOpen(true)} aria-label={t("allergenFilter")}><Filter />{excluded.length > 0 && <span className="tabular">{excluded.length}</span>}</Button>
            </div>
          )}
          {/* mobile category chips */}
          {view === "menu" && !kiosk && (
            <div ref={chips} className="flex gap-2 overflow-x-auto border-b border-border px-3 py-2 scrollbar-none lg:hidden">
              {visibleCats.map((c) => (
                <button key={c.id} type="button" data-cat-btn={c.id} onClick={() => jumpTo(c.id)} className={cn("press h-9 shrink-0 rounded-full px-3 text-sm", activeCat === c.id ? "bg-text text-bg" : "bg-surface-2 text-muted")}>
                  <CategoryIcon iconName={c.icon} className="mr-1 inline size-4 align-[-2px]" />{c.name}
                </button>
              ))}
            </div>
          )}
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-28 md:px-4 lg:pb-6">
            {view === "menu" && (
              <>
                {state.rules.wastePolicyText && !q && <p className="mb-4 flex gap-2 rounded-xl bg-surface-2 p-3 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0 text-accent" />{state.rules.wastePolicyText}</p>}
                {visibleCats.map((c) => (
                  <section key={c.id} data-cat={c.id} ref={(el) => { sections.current[c.id] = el; }} className="mb-8 scroll-mt-2">
                    <h2 className="mb-3 flex items-center gap-2 font-display text-xl md:text-2xl"><CategoryIcon iconName={c.icon} className="size-5 text-accent" />{c.name}</h2>
                    <div className={cn("grid gap-3", kiosk ? "grid-cols-3" : "grid-cols-2 md:grid-cols-3")}>
                      {c.products.map((p) => (
                        <ProductCard key={p.id} p={p} labels={labels} inCart={inCart[p.id] ?? 0} flagged={flagged(p)} onOpen={() => setSheet(p)} onAdd={() => add(p)} compact={c.kind !== "FOOD"} />
                      ))}
                    </div>
                  </section>
                ))}
                {visibleCats.length === 0 && <p className="py-16 text-center text-muted">—</p>}
              </>
            )}
            {view === "rounds" && <Rounds state={state} />}
            {view === "bill" && <BillView state={state} onRequest={() => setBillOpen(true)} />}
          </div>
        </div>

        {/* ── cart panel (tablet) ────────────────────────────── */}
        <aside className={cn("hidden w-[360px] shrink-0 flex-col border-l border-border bg-surface", kiosk ? "flex" : "lg:flex")}>{cartPanel}</aside>
      </div>

      {/* ── mobile bottom bar + sheet ───────────────────────────── */}
      {!kiosk && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <Button variant={view === "rounds" ? "primary" : "secondary"} size="icon-lg" aria-label={t("history")} onClick={() => setView(view === "rounds" ? "menu" : "rounds")}><History /></Button>
            <Button variant={view === "bill" ? "primary" : "secondary"} size="icon-lg" aria-label={t("bill")} onClick={() => setView(view === "bill" ? "menu" : "bill")}><Receipt /></Button>
            <Button size="xl" className="min-w-0 flex-1 justify-between px-5" onClick={() => setCartOpen(true)} data-testid="open-cart">
              <span className="flex min-w-0 items-center gap-2"><ChevronUp /><span className="truncate">{t("cart")}</span></span>
              <span key={flash?.key} className={cn("tabular rounded-full bg-accent-fg/15 px-2.5 py-0.5", flash && "animate-cart-pop")}>{cartItems}</span>
            </Button>
          </div>
        </div>
      )}
      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent side="bottom" className="h-[85dvh]" aria-describedby={undefined}>
          <DialogTitle className="sr-only">{t("cart")}</DialogTitle>
          {cartPanel}
        </DialogContent>
      </Dialog>

      <ProductSheet p={sheet} catalog={catalog} flagged={!!sheet && flagged(sheet)} mobile={!kiosk} notes={state.restaurant.dishNotes} onClose={() => setSheet(null)} onAdd={(p, qty, note) => add(p, qty, note)} />

      <Dialog open={numpad} onOpenChange={setNumpad}>
        <DialogContent side={kiosk ? "center" : "bottom"} className="max-w-md" aria-describedby={undefined}>
          <div className="p-5">
            <DialogTitle className="mb-4">{t("byNumber")}</DialogTitle>
            <NumberPad byNumber={byNumber} onAdd={(p, qty) => add(p, qty)} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
        <DialogContent side={kiosk ? "center" : "bottom"} aria-describedby={undefined}>
          <div className="space-y-4 overflow-y-auto p-6">
            <DialogTitle>{t("allergenFilter")}</DialogTitle>
            <p className="text-sm text-muted">{t("allergenFilterHint")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {catalog.allergens.map((a) => {
                const on = excluded.includes(a.code);
                return (
                  <button key={a.code} type="button" onClick={() => setExcluded((x) => (on ? x.filter((c) => c !== a.code) : [...x, a.code]))} className={cn("press flex items-center gap-2 rounded-xl border-2 p-2.5 text-left text-sm", on ? "border-danger bg-danger/10" : "border-border bg-surface-2")} aria-pressed={on}>
                    <AllergenBadge code={a.code as AllergenCode} label={a.name} />
                    <span className="line-clamp-2">{a.name}</span>
                  </button>
                );
              })}
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 p-3 text-sm">
              {t("allergenHide")}
              <Switch checked={hideExcluded} onCheckedChange={setHideExcluded} />
            </label>
            <p className="text-xs text-subtle">{t("allergenDisclaimer")}</p>
            <Button size="lg" className="w-full" onClick={() => setFilterOpen(false)}>{t("confirm")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={callOpen} onOpenChange={setCallOpen}>
        <DialogContent side={kiosk ? "center" : "bottom"} aria-describedby={undefined}>
          <div className="space-y-3 p-6">
            <DialogTitle>{t("callWaiter")}</DialogTitle>
            <Button size="xl" variant="secondary" className="w-full" onClick={() => call("HELP")} data-testid="call-help">🙋 {t("callHelp")}</Button>
            <Button size="xl" variant="secondary" className="w-full" onClick={() => call("DRINKS")}>🥤 {t("callDrinks")}</Button>
            <Button size="xl" variant="secondary" className="w-full" onClick={() => call("OTHER")}>💬 {t("callOther")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={billOpen} onOpenChange={setBillOpen}>
        <DialogContent aria-describedby={undefined}>
          <div className="space-y-4 p-6">
            <DialogTitle>{t("requestBill")}</DialogTitle>
            <BillLines state={state} />
            <p className="text-sm text-muted">{t("billConfirm")}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="lg" className="flex-1" onClick={() => setBillOpen(false)}>{t("cancel")}</Button>
              <Button size="lg" className="flex-1" onClick={requestBill} data-testid="confirm-bill">{t("confirm")}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent aria-describedby={undefined}>
          <div className="space-y-4 p-8 text-center">
            <DialogTitle>{t("pin")}</DialogTitle>
            <p className="font-mono text-7xl tracking-[0.3em] tabular" data-testid="kiosk-pin">{state.pin?.pin}</p>
            <p className="text-muted">{t("pinHint")}</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SideTab({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("press flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left text-sm [&_svg]:size-4", active ? "bg-text text-bg" : "bg-surface-2 text-muted")}>
      {icon}
      {label}
    </button>
  );
}

function LocaleMenu({ locales, current, onChange }: { locales: string[]; current: string; onChange: (l: string) => void }) {
  const [open, setOpen] = useState(false);
  if (locales.length < 2) return null;
  return (
    <div className="relative">
      <Button variant="secondary" size="icon" aria-label="Idioma / Language" onClick={() => setOpen((o) => !o)}>
        <span className="text-lg">{LOCALE_FLAGS[current as Locale] ?? <Globe />}</span>
      </Button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-40 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl">
          {locales.map((l) => (
            <button key={l} type="button" className={cn("flex w-full items-center gap-2 px-3 py-3 text-left text-sm hover:bg-surface-2", l === current && "text-accent")} onClick={() => { setOpen(false); onChange(l); }}>
              <span>{LOCALE_FLAGS[l as Locale]}</span>
              {LOCALE_NAMES[l as Locale] ?? l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type CartLine = GuestStateData["cart"][number];

function optimisticAdd(s: GuestStateData, p: GuestProduct, qty: number, note: string | null): GuestStateData {
  // Same merge rule as the server: my line of the same product and note grows.
  const i = s.cart.findIndex((c) => c.mine && c.productId === p.id && (c.note ?? null) === note);
  const line: CartLine = { id: `tmp-${p.id}-${Date.now()}`, productId: p.id, qty, note, mine: true, addedBy: s.me ? { id: s.me.id, nickname: s.me.nickname, emoji: s.me.emoji, kind: s.me.kind } : null };
  const cart = i >= 0 ? s.cart.map((c, j) => (j === i ? { ...c, qty: c.qty + qty } : c)) : [...s.cart, line];
  return { ...s, cart, round: { ...s.round, dishesInCart: s.round.dishesInCart + (p.countsForLimit ? p.countsAsDishes * qty : 0) } };
}

function optimisticQty(s: GuestStateData, catalog: GuestCatalog, cartItemId: string, qty: number): GuestStateData {
  const c = s.cart.find((x) => x.id === cartItemId);
  if (!c) return s;
  const p = catalog.products[c.productId];
  const cart = qty <= 0 ? s.cart.filter((x) => x.id !== cartItemId) : s.cart.map((x) => (x.id === cartItemId ? { ...x, qty } : x));
  return { ...s, cart, round: { ...s.round, dishesInCart: s.round.dishesInCart + (p?.countsForLimit ? p.countsAsDishes * (Math.max(0, qty) - c.qty) : 0) } };
}

function CartPanel({ state, catalog, flash, canSend, sending, blocked, secondsLeft, limitExceeded, quotaExceeded, onQty, onSend, onClear }: { state: GuestStateData; catalog: GuestCatalog; flash: { productId: string; key: number } | null; canSend: boolean; sending: boolean; blocked: boolean; secondsLeft: number; limitExceeded: boolean; quotaExceeded: boolean; onQty: (id: string, qty: number) => void; onSend: () => void; onClear: () => void }) {
  const t = useTranslations("guest");
  const r = state.round;
  const dishes = r.dishesInCart;
  const items = state.cart.reduce((s, c) => s + c.qty, 0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (flash) list.current?.querySelector("[data-flash]")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [flash]);
  const extra = state.cart.reduce((s, c) => {
    const o = catalog.products[c.productId]?.offer;
    return s + (o && o.priceMode !== "INCLUDED" ? o.unitPrice * c.qty : 0);
  }, 0);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="font-display text-xl">{t("cart")}</h2>
        {items > 0 && <Button variant="ghost" size="sm" onClick={onClear}><Trash2 className="size-4" />{t("clear")}</Button>}
      </div>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-5" data-testid="cart">
        {state.cart.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted"><UtensilsCrossed className="size-8 text-subtle" />{t("cartEmpty")}</div>
        ) : (
          <ul className="divide-y divide-border">
            {state.cart.map((c) => {
              const p = catalog.products[c.productId];
              const img = p?.images?.thumb ?? p?.images?.card ?? p?.imageUrl;
              const flashing = !!flash && c.mine && c.productId === flash.productId;
              return (
                // My lines keep their key while the temporary id becomes the real one (no second flash).
                <li key={c.mine ? `mine:${c.productId}:${c.note ?? ""}` : c.id} className="relative -mx-2 flex items-center gap-3 rounded-xl px-2 py-3" data-testid="cart-line" data-flash={flashing || undefined}>
                  {flashing && <span key={flash.key} className="pointer-events-none absolute inset-0 rounded-xl animate-cart-flash" aria-hidden />}
                  <div className="relative shrink-0" title={c.addedBy?.nickname ?? ""}>
                    {img ? (
                      <BlurImage src={img} blurhash={p?.blurhash} alt="" className="size-12 rounded-lg" />
                    ) : (
                      <span className="grid size-12 place-items-center rounded-lg bg-surface-2 text-xl">{c.addedBy?.emoji ?? "•"}</span>
                    )}
                    {img && c.addedBy?.emoji && <span className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full bg-surface text-sm shadow">{c.addedBy.emoji}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p?.number != null && <b className="mr-1 text-accent">{p.number}</b>}{p?.name ?? "—"}</p>
                    <p className="truncate text-xs text-muted">{c.mine ? t("you") : c.addedBy?.nickname}{c.note ? ` · “${c.note}”` : ""}{p?.offer && p.offer.priceMode !== "INCLUDED" ? ` · ${formatMoney(p.offer.unitPrice * c.qty)}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="−" className="press grid size-9 place-items-center rounded-full bg-surface-2" onClick={() => onQty(c.id, c.qty - 1)}><Minus className="size-4" /></button>
                    <span className="tabular w-6 text-center font-semibold">{c.qty}</span>
                    <button type="button" aria-label="+" className="press grid size-9 place-items-center rounded-full bg-surface-2" onClick={() => onQty(c.id, c.qty + 1)}><Plus className="size-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="space-y-2 border-t border-border p-4">
        {r.quotas.map((q) => (
          <p key={q.key} className={cn("flex justify-between text-sm", q.used + q.inCart > q.quota ? "text-danger" : "text-muted")}>
            <span>{q.label}</span>
            <span className="tabular">{q.used + q.inCart} / {q.quota}</span>
          </p>
        ))}
        {r.dishLimit != null && (
          <p className={cn("flex justify-between text-sm", limitExceeded ? "font-medium text-danger" : "text-muted")}>
            <span>{t("dishesOf", { n: dishes, max: r.dishLimit })}</span>
            {limitExceeded && <span>−{dishes - r.dishLimit}</span>}
          </p>
        )}
        {extra > 0 && <p className="flex justify-between text-sm text-muted"><span>+</span><span className="tabular">{formatMoney(extra)}</span></p>}
        {blocked && secondsLeft > 0 && <p className="rounded-lg bg-warning/10 px-3 py-2 text-center text-sm text-warning" data-testid="cart-countdown">{t("nextRoundIn", { time: formatCountdown(secondsLeft) })}</p>}
        {(limitExceeded || quotaExceeded) && <p className="rounded-lg bg-danger/10 px-3 py-2 text-center text-sm text-danger" role="alert">{t("rejected")}: {limitExceeded ? t("rulesLimit", { n: state.rules.maxDishesPerPersonPerRound ?? 0 }) : r.quotas.filter((q) => q.used + q.inCart > q.quota).map((q) => t("quota", { label: q.label, n: q.used + q.inCart, max: q.quota })).join(" · ")}</p>}
        <Button size="xl" className="w-full" disabled={!canSend} loading={sending} onClick={onSend} data-testid="send-round">
          {dishes > 0 ? t("sendRound", { n: r.roundNumber, dishes: t("dishes", { n: dishes }) }) : t("sendItems", { items: t("items", { n: items }) })}
        </Button>
      </div>
    </div>
  );
}

function Rounds({ state }: { state: GuestStateData }) {
  const t = useTranslations("guest");
  if (!state.orders.length) return <p className="py-16 text-center text-muted">{t("noRounds")}</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {[...state.orders].reverse().map((o) => (
        <div key={o.id} className="surface-card p-4" data-testid="guest-round">
          <p className="mb-2 flex items-center justify-between font-medium">
            {t("round", { n: o.roundNumber })}
            <span className="text-xs text-muted">{new Date(o.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          </p>
          <ul className="space-y-2">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-sm">
                <span className="tabular w-8 font-semibold">{i.qty}×</span>
                <span className="min-w-0 flex-1 truncate">{i.number != null && <b className="mr-1 text-accent">{i.number}</b>}{i.name}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLE[i.status])} data-testid="item-status" data-status={i.status}>{t(`st_${i.status}` as "st_PENDING")}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function BillLines({ state }: { state: GuestStateData }) {
  const t = useTranslations("guest");
  return (
    <div className="space-y-1 text-sm">
      {state.bill.lines.map((l, i) => (
        <p key={i} className="flex justify-between gap-3"><span className="text-muted">{l.qty} × {l.label}</span><span className="tabular">{formatMoney(l.total)}</span></p>
      ))}
      {state.bill.discounts.map((d) => (
        <p key={d.id} className="flex justify-between gap-3 text-success"><span>{d.label}</span><span className="tabular">−{formatMoney(d.amount)}</span></p>
      ))}
      <p className="flex justify-between border-t border-border pt-2 text-lg font-semibold"><span>{t("total")}</span><span className="tabular" data-testid="bill-total">{formatMoney(state.bill.total)}</span></p>
      <p className="text-xs text-subtle">{t("provisional")}</p>
    </div>
  );
}

function BillView({ state, onRequest }: { state: GuestStateData; onRequest: () => void }) {
  const t = useTranslations("guest");
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="surface-card p-5"><BillLines state={state} /></div>
      <Button size="xl" className="w-full" onClick={onRequest} data-testid="request-bill"><Receipt />{t("requestBill")}</Button>
    </div>
  );
}

function EndScreen({ state, bill, kiosk, onCall }: { state: GuestStateData; bill: boolean; kiosk: boolean; onCall: () => void }) {
  const t = useTranslations("guest");
  return (
    <main className={cn("grid min-h-dvh place-items-center px-6 py-10", kiosk && "kiosk-mode")} data-testid={bill ? "bill-requested-screen" : "ended-screen"}>
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <span className="text-6xl">{bill ? "🧾" : "🙏"}</span>
        <h1 className="font-display text-4xl">{bill ? t("payAtCashier") : t("thanks")}</h1>
        {!state.me && !bill && <p className="text-muted">{t("revoked")}</p>}
        {bill && <div className="surface-card w-full p-5 text-left"><BillLines state={state} /></div>}
        {bill && <Button variant="secondary" size="lg" onClick={onCall}><Bell />{t("callWaiter")}</Button>}
        <p className="text-sm text-subtle">{state.restaurant.name}</p>
      </div>
    </main>
  );
}
