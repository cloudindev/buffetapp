import {
  countsForLimit,
  quotaApplies,
  resolveOffer,
  type MenuConfig,
  type PriceMode,
  type ProductInfo,
} from "./menu";

export type SessionStatus = "OPEN" | "BILL_REQUESTED" | "PAID" | "CANCELLED";

export type RoundSession = {
  status: SessionStatus;
  adults: number;
  children: number;
  infants: number;
  openedAt: Date;
};

export type PastOrder = {
  roundNumber: number;
  status: "SENT" | "IN_PROGRESS" | "SERVED" | "CANCELLED";
  sentAt: Date;
  servedAt: Date | null;
  items: {
    productId: string;
    qty: number;
    countsAsDishes: number;
    categoryId: string | null;
    categoryKind: ProductInfo["categoryKind"];
    status: "PENDING" | "PREPARING" | "READY" | "SERVED" | "CANCELLED";
  }[];
};

export type CartLine = { productId: string; qty: number; note?: string | null };

export type RoundError =
  | { code: "SESSION_NOT_OPEN" }
  | { code: "DEVICE_REVOKED" }
  | { code: "EMPTY_CART" }
  | { code: "INVALID_QTY"; productName: string }
  | { code: "UNKNOWN_PRODUCT"; productId: string }
  | { code: "SOLD_OUT"; productName: string }
  | { code: "NOT_AVAILABLE"; productName: string }
  | { code: "TOO_EARLY"; secondsLeft: number; nextRoundAt: string }
  | { code: "WAITING_SERVICE" }
  | { code: "ROUND_LIMIT"; limit: number; inCart: number; remaining: number }
  | { code: "PRODUCT_ROUND_LIMIT"; productName: string; max: number }
  | { code: "PRODUCT_SESSION_LIMIT"; productName: string; max: number; used: number }
  | { code: "MAX_ROUNDS"; maxRounds: number }
  | { code: "SESSION_EXPIRED"; maxMinutes: number }
  | { code: "QUOTA_EXCEEDED"; label: string; quota: number; used: number; remaining: number };

export type ResolvedLine = {
  productId: string;
  productName: string;
  productNumber: number | null;
  qty: number;
  note: string | null;
  priceMode: PriceMode;
  unitPrice: number;
  countsAsDishes: number;
  countsForLimit: boolean;
  categoryId: string;
  categoryKind: ProductInfo["categoryKind"];
};

export type RoundStatus = {
  /** Round number the next send will get */
  roundNumber: number;
  /** Persons that count for the limit */
  persons: number;
  /** Max counting dishes allowed this round (null = unlimited) */
  dishLimit: number | null;
  /** Counting dishes currently in cart */
  dishesInCart: number;
  /** Dishes still allowed in this round (null = unlimited) */
  remaining: number | null;
  /** When the next counting round is allowed (null = now) */
  nextRoundAt: Date | null;
  secondsLeft: number;
  waitingService: boolean;
  countingRoundsSent: number;
  quotas: { key: string; label: string; quota: number; used: number; inCart: number }[];
};

export type ValidateResult = {
  ok: boolean;
  errors: RoundError[];
  lines: ResolvedLine[];
  status: RoundStatus;
};

function isCountingOrder(o: PastOrder, menu: MenuConfig) {
  if (o.status === "CANCELLED") return false;
  return o.items.some(
    (i) =>
      i.status !== "CANCELLED" &&
      countsForLimit(menu, { categoryId: i.categoryId ?? "", categoryKind: i.categoryKind }) &&
      i.countsAsDishes > 0,
  );
}

export function countingPersons(menu: MenuConfig, s: Pick<RoundSession, "adults" | "children" | "infants">) {
  return (
    s.adults +
    (menu.rules.childrenCountForLimit ? s.children : 0) +
    (menu.rules.infantsCountForLimit ? s.infants : 0)
  );
}

/** Persons for FIXED_QUOTA quotas: everybody that pays a menu (adults + children). */
export function quotaPersons(s: Pick<RoundSession, "adults" | "children">) {
  return s.adults + s.children;
}

/**
 * Computes the live round status (limits, countdown) without a cart — used by the UI header.
 */
export function roundStatus(
  session: RoundSession,
  menu: MenuConfig,
  orders: PastOrder[],
  now: Date,
  cartDishes = 0,
  quotaInCart: Record<string, number> = {},
): RoundStatus {
  const persons = countingPersons(menu, session);
  const dishLimit =
    menu.type === "UNLIMITED_ROUNDS" && menu.rules.maxDishesPerPersonPerRound
      ? menu.rules.maxDishesPerPersonPerRound * persons
      : null;
  const countingOrders = orders.filter((o) => isCountingOrder(o, menu)).sort((a, b) => a.roundNumber - b.roundNumber);
  const last = countingOrders[countingOrders.length - 1];
  let nextRoundAt: Date | null = null;
  let waitingService = false;
  if (last && menu.rules.roundIntervalMinutes > 0) {
    if (menu.rules.intervalStartsOn === "SERVED") {
      if (!last.servedAt) waitingService = true;
      else nextRoundAt = new Date(last.servedAt.getTime() + menu.rules.roundIntervalMinutes * 60_000);
    } else {
      nextRoundAt = new Date(last.sentAt.getTime() + menu.rules.roundIntervalMinutes * 60_000);
    }
  }
  if (nextRoundAt && nextRoundAt.getTime() <= now.getTime()) nextRoundAt = null;
  const secondsLeft = nextRoundAt ? Math.ceil((nextRoundAt.getTime() - now.getTime()) / 1000) : 0;

  const qPersons = quotaPersons(session);
  const quotas = menu.rules.quotas.map((q) => {
    let used = 0;
    for (const o of orders) {
      if (o.status === "CANCELLED") continue;
      for (const i of o.items) {
        if (i.status === "CANCELLED") continue;
        if (quotaApplies(q, { categoryId: i.categoryId ?? "", categoryKind: i.categoryKind })) used += i.qty;
      }
    }
    return { key: q.key, label: q.label, quota: q.perPerson * qPersons, used, inCart: quotaInCart[q.key] ?? 0 };
  });

  const maxRound = orders.reduce((m, o) => Math.max(m, o.roundNumber), 0);
  return {
    roundNumber: maxRound + 1,
    persons,
    dishLimit,
    dishesInCart: cartDishes,
    remaining: dishLimit == null ? null : Math.max(0, dishLimit - cartDishes),
    nextRoundAt,
    secondsLeft,
    waitingService,
    countingRoundsSent: countingOrders.length,
    quotas,
  };
}

/**
 * Validates a round before sending it to the kitchen. Runs on the server (source of truth)
 * inside a transaction + per-session lock; the client runs it too for live hints.
 */
export function validateRound(input: {
  session: RoundSession;
  deviceRevoked?: boolean;
  menu: MenuConfig;
  products: Record<string, ProductInfo>;
  orders: PastOrder[];
  cart: CartLine[];
  now: Date;
}): ValidateResult {
  const { session, menu, products, orders, cart, now } = input;
  const errors: RoundError[] = [];
  const lines: ResolvedLine[] = [];

  if (session.status !== "OPEN") errors.push({ code: "SESSION_NOT_OPEN" });
  if (input.deviceRevoked) errors.push({ code: "DEVICE_REVOKED" });

  // Merge duplicate lines per product+note for limit computations
  const qtyByProduct = new Map<string, number>();
  for (const c of cart) {
    const p = products[c.productId];
    if (!p) {
      errors.push({ code: "UNKNOWN_PRODUCT", productId: c.productId });
      continue;
    }
    if (!Number.isInteger(c.qty) || c.qty <= 0 || c.qty > 99) {
      errors.push({ code: "INVALID_QTY", productName: p.name });
      continue;
    }
    const offer = resolveOffer(menu, p);
    if (!offer.available) {
      errors.push(
        offer.reason === "SOLD_OUT"
          ? { code: "SOLD_OUT", productName: p.name }
          : { code: "NOT_AVAILABLE", productName: p.name },
      );
      continue;
    }
    qtyByProduct.set(p.id, (qtyByProduct.get(p.id) ?? 0) + c.qty);
    lines.push({
      productId: p.id,
      productName: p.name,
      productNumber: p.number,
      qty: c.qty,
      note: c.note?.trim() || null,
      priceMode: offer.priceMode,
      unitPrice: offer.unitPrice,
      countsAsDishes: p.countsAsDishes,
      countsForLimit: countsForLimit(menu, p),
      categoryId: p.categoryId,
      categoryKind: p.categoryKind,
    });
  }
  if (cart.length === 0) errors.push({ code: "EMPTY_CART" });

  const cartDishes = lines.reduce((s, l) => s + (l.countsForLimit ? l.qty * l.countsAsDishes : 0), 0);
  const quotaInCart: Record<string, number> = {};
  for (const q of menu.rules.quotas) {
    quotaInCart[q.key] = lines.reduce((s, l) => s + (quotaApplies(q, l) ? l.qty : 0), 0);
  }
  const status = roundStatus(session, menu, orders, now, cartDishes, quotaInCart);

  // Session duration
  if (menu.rules.maxSessionMinutes && now.getTime() - session.openedAt.getTime() > menu.rules.maxSessionMinutes * 60_000) {
    errors.push({ code: "SESSION_EXPIRED", maxMinutes: menu.rules.maxSessionMinutes });
  }

  const hasCounting = cartDishes > 0;
  if (hasCounting) {
    // Interval between counting rounds (drinks-only rounds are never throttled)
    if (status.waitingService) errors.push({ code: "WAITING_SERVICE" });
    else if (status.nextRoundAt) {
      errors.push({ code: "TOO_EARLY", secondsLeft: status.secondsLeft, nextRoundAt: status.nextRoundAt.toISOString() });
    }
    if (menu.rules.maxRounds && status.countingRoundsSent >= menu.rules.maxRounds) {
      errors.push({ code: "MAX_ROUNDS", maxRounds: menu.rules.maxRounds });
    }
    if (status.dishLimit != null && cartDishes > status.dishLimit) {
      errors.push({
        code: "ROUND_LIMIT",
        limit: status.dishLimit,
        inCart: cartDishes,
        remaining: status.dishLimit - cartDishes,
      });
    }
  }

  // Per-product limits
  const persons = status.persons;
  const usedByProduct = new Map<string, number>();
  for (const o of orders) {
    if (o.status === "CANCELLED") continue;
    for (const i of o.items) {
      if (i.status === "CANCELLED") continue;
      usedByProduct.set(i.productId, (usedByProduct.get(i.productId) ?? 0) + i.qty);
    }
  }
  for (const [productId, qty] of qtyByProduct) {
    const mp = menu.products[productId];
    if (!mp) continue;
    const name = products[productId].name;
    if (mp.maxPerPersonPerRound != null && qty > mp.maxPerPersonPerRound * persons) {
      errors.push({ code: "PRODUCT_ROUND_LIMIT", productName: name, max: mp.maxPerPersonPerRound * persons });
    }
    if (mp.maxPerSession != null) {
      const used = usedByProduct.get(productId) ?? 0;
      if (used + qty > mp.maxPerSession) {
        errors.push({ code: "PRODUCT_SESSION_LIMIT", productName: name, max: mp.maxPerSession, used });
      }
    }
  }

  // Quotas (FIXED_QUOTA / TAKEAWAY, or any menu with quota groups)
  for (const q of status.quotas) {
    if (q.inCart > 0 && q.used + q.inCart > q.quota) {
      errors.push({
        code: "QUOTA_EXCEEDED",
        label: q.label,
        quota: q.quota,
        used: q.used,
        remaining: Math.max(0, q.quota - q.used),
      });
    }
  }

  return { ok: errors.length === 0, errors, lines, status };
}

/** Human-readable, actionable Spanish message for a round error (UI also has i18n keys). */
export function roundErrorMessage(e: RoundError): string {
  switch (e.code) {
    case "SESSION_NOT_OPEN":
      return "La mesa no está abierta para pedidos.";
    case "DEVICE_REVOKED":
      return "Este dispositivo ya no está conectado a la mesa.";
    case "EMPTY_CART":
      return "Añade algún plato antes de enviar la ronda.";
    case "INVALID_QTY":
      return `Cantidad no válida para ${e.productName}.`;
    case "UNKNOWN_PRODUCT":
      return "Hay un producto que ya no existe en la carta.";
    case "SOLD_OUT":
      return `${e.productName} está agotado. Quítalo del pedido.`;
    case "NOT_AVAILABLE":
      return `${e.productName} no está disponible en este menú.`;
    case "TOO_EARLY": {
      const m = Math.floor(e.secondsLeft / 60);
      const s = e.secondsLeft % 60;
      return `Próxima ronda en ${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.`;
    }
    case "WAITING_SERVICE":
      return "Podrás pedir la siguiente ronda cuando se sirva la anterior.";
    case "ROUND_LIMIT":
      return e.remaining < 0
        ? `Máximo ${e.limit} platos por ronda: quita ${-e.remaining} ${-e.remaining === 1 ? "plato" : "platos"}.`
        : `Puedes enviar ${e.remaining} ${e.remaining === 1 ? "plato más" : "platos más"} en esta ronda.`;
    case "PRODUCT_ROUND_LIMIT":
      return `${e.productName}: máximo ${e.max} por ronda.`;
    case "PRODUCT_SESSION_LIMIT":
      return `${e.productName}: máximo ${e.max} por mesa (ya pedidos ${e.used}).`;
    case "MAX_ROUNDS":
      return `Se ha alcanzado el máximo de ${e.maxRounds} rondas.`;
    case "SESSION_EXPIRED":
      return `El tiempo máximo de la mesa (${e.maxMinutes} min) ha terminado.`;
    case "QUOTA_EXCEEDED":
      return `${e.label || "Cupo"}: te quedan ${e.remaining} de ${e.quota}.`;
  }
}
