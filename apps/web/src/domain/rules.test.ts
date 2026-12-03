import { describe, expect, it } from "vitest";
import { effectiveRules, resolveOffer, describeRules, type MenuConfig, type ProductInfo } from "./menu";
import { validateRound, roundStatus, roundErrorMessage, type PastOrder } from "./rules";
import { INFINITY_RULES } from "./fixtures";

const P = (id: string, over: Partial<ProductInfo> = {}): ProductInfo => ({
  id,
  number: Number(id.replace(/\D/g, "")) || null,
  name: `Plato ${id}`,
  categoryId: "cat-food",
  categoryKind: "FOOD",
  countsAsDishes: 1,
  aLaCartePrice: null,
  isMixed: false,
  soldOut: false,
  active: true,
  ...over,
});

const products: Record<string, ProductInfo> = {
  p91: P("p91", { name: "Ura sake" }),
  p193: P("p193", { name: "Nigiri salmón" }),
  p200: P("p200", { name: "Nigiri de toro" }),
  p180: P("p180", { name: "Ostra" }),
  p341: P("p341", { name: "Tempura" }),
  combo: P("combo", { name: "Barco mixto", isMixed: true, countsAsDishes: 2 }),
  soldout: P("soldout", { name: "Gyozas", soldOut: true }),
  inactive: P("inactive", { active: false }),
  coke: P("coke", { name: "Coca-Cola", categoryId: "cat-drinks", categoryKind: "DRINK", aLaCartePrice: 250 }),
  coffee: P("coffee", { name: "Café solo", categoryId: "cat-coffee", categoryKind: "DRINK", aLaCartePrice: 150 }),
  mochi: P("mochi", { name: "Mochi", categoryId: "cat-dessert", categoryKind: "DESSERT", aLaCartePrice: 450 }),
};

function infinityMenu(over: Partial<MenuConfig> = {}): MenuConfig {
  return {
    id: "infinity",
    type: "UNLIMITED_ROUNDS",
    includesDrinks: false,
    includesDessert: false,
    excludeMixed: false,
    defaultMode: "INCLUDED",
    products: {
      p200: { mode: "SUPPLEMENT", supplementPrice: 350, maxPerPersonPerRound: null, maxPerSession: null },
      p180: { mode: "SUPPLEMENT", supplementPrice: 200, maxPerPersonPerRound: 1, maxPerSession: 6 },
    },
    categories: {},
    rules: effectiveRules(INFINITY_RULES, null),
    ...over,
  };
}

const session = (over = {}) => ({ status: "OPEN" as const, adults: 2, children: 1, infants: 0, openedAt: new Date("2026-12-05T20:00:00Z"), ...over });
const T0 = new Date("2026-12-05T20:05:00Z");
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
const order = (round: number, sentAt: Date, items: [string, number][], extra: Partial<PastOrder> = {}): PastOrder => ({
  roundNumber: round,
  status: "SENT",
  sentAt,
  servedAt: null,
  items: items.map(([id, qty]) => ({ productId: id, qty, countsAsDishes: products[id].countsAsDishes, categoryId: products[id].categoryId, categoryKind: products[id].categoryKind, status: "PENDING" })),
  ...extra,
});

describe("resolveOffer", () => {
  const m = infinityMenu();
  it("food is included, never priced at 0 as à la carte", () => {
    expect(resolveOffer(m, products.p91)).toEqual({ available: true, priceMode: "INCLUDED", unitPrice: 0 });
  });
  it("supplements carry their price", () => {
    expect(resolveOffer(m, products.p200)).toEqual({ available: true, priceMode: "SUPPLEMENT", unitPrice: 350 });
  });
  it("drinks and desserts are à la carte when not included", () => {
    expect(resolveOffer(m, products.coke)).toEqual({ available: true, priceMode: "A_LA_CARTE", unitPrice: 250 });
    expect(resolveOffer(m, products.mochi)).toMatchObject({ priceMode: "A_LA_CARTE", unitPrice: 450 });
    expect(resolveOffer(infinityMenu({ includesDrinks: true }), products.coke)).toMatchObject({ priceMode: "INCLUDED" });
  });
  it("sold out / inactive / excluded mixed / not available", () => {
    expect(resolveOffer(m, products.soldout)).toMatchObject({ available: false, reason: "SOLD_OUT" });
    expect(resolveOffer(m, products.inactive)).toMatchObject({ available: false, reason: "INACTIVE" });
    expect(resolveOffer(infinityMenu({ excludeMixed: true }), products.combo)).toMatchObject({ available: false });
    expect(resolveOffer(infinityMenu({ categories: { "cat-food": { mode: "NOT_AVAILABLE", quotaPerPerson: null, countsForLimit: null } } }), products.p91)).toMatchObject({ available: false, reason: "NOT_IN_MENU" });
  });
});

describe("validateRound — Infinity (4 dishes/person, 8 min)", () => {
  const menu = infinityMenu();
  const run = (cart: [string, number][], orders: PastOrder[] = [], now = T0, s = session()) =>
    validateRound({ session: s, menu, products, orders, cart: cart.map(([productId, qty]) => ({ productId, qty })), now });

  it("2 adults + 1 child → limit 12", () => {
    const r = run([["p91", 12]]);
    expect(r.ok).toBe(true);
    expect(r.status.dishLimit).toBe(12);
    expect(r.status.roundNumber).toBe(1);
  });

  it("13 dishes → ROUND_LIMIT with actionable message", () => {
    const r = run([["p91", 8], ["p193", 5]]);
    expect(r.ok).toBe(false);
    const e = r.errors.find((x) => x.code === "ROUND_LIMIT")!;
    expect(e).toMatchObject({ limit: 12, inCart: 13, remaining: -1 });
    expect(roundErrorMessage(e)).toBe("Máximo 12 platos por ronda: quita 1 plato.");
  });

  it("drinks and desserts do not count for the limit", () => {
    const r = run([["p91", 12], ["coke", 3], ["mochi", 2]]);
    expect(r.ok).toBe(true);
    expect(r.status.dishesInCart).toBe(12);
  });

  it("countsAsDishes weights mixed platters", () => {
    const r = run([["combo", 6], ["p91", 1]]);
    expect(r.errors[0]).toMatchObject({ code: "ROUND_LIMIT", inCart: 13 });
  });

  it("children may not count when configured; infants never by default", () => {
    const m2 = infinityMenu({ rules: effectiveRules(INFINITY_RULES, { childrenCountForLimit: false }) });
    const r = validateRound({ session: session({ infants: 2 }), menu: m2, products, orders: [], cart: [{ productId: "p91", qty: 9 }], now: T0 });
    expect(r.status.dishLimit).toBe(8);
    expect(r.ok).toBe(false);
  });

  it("enforces 8 minutes between rounds counted from sending", () => {
    const prev = [order(1, T0, [["p91", 12]])];
    const early = run([["p193", 2]], prev, min(4.8));
    expect(early.ok).toBe(false);
    const e = early.errors.find((x) => x.code === "TOO_EARLY")!;
    expect(e).toMatchObject({ secondsLeft: 192 });
    expect(roundErrorMessage(e)).toBe("Próxima ronda en 03:12.");
    expect(run([["p193", 2]], prev, min(8)).ok).toBe(true);
    expect(run([["p193", 2]], prev, min(8)).status.roundNumber).toBe(2);
  });

  it("drinks-only rounds are never throttled and do not reset the interval", () => {
    const prev = [order(1, T0, [["p91", 4]]), order(2, min(6), [["coke", 2]])];
    expect(run([["coke", 1]], prev, min(1)).ok).toBe(true);
    expect(run([["p91", 1]], prev, min(8)).ok).toBe(true);
  });

  it("interval from SERVED waits for service", () => {
    const m2 = infinityMenu({ rules: effectiveRules(INFINITY_RULES, { intervalStartsOn: "SERVED" }) });
    const prev = [order(1, T0, [["p91", 4]])];
    const r = validateRound({ session: session(), menu: m2, products, orders: prev, cart: [{ productId: "p91", qty: 1 }], now: min(20) });
    expect(r.errors.map((e) => e.code)).toContain("WAITING_SERVICE");
    const served = [order(1, T0, [["p91", 4]], { servedAt: min(10), status: "SERVED" })];
    expect(validateRound({ session: session(), menu: m2, products, orders: served, cart: [{ productId: "p91", qty: 1 }], now: min(17) }).errors[0]).toMatchObject({ code: "TOO_EARLY", secondsLeft: 60 });
    expect(validateRound({ session: session(), menu: m2, products, orders: served, cart: [{ productId: "p91", qty: 1 }], now: min(18) }).ok).toBe(true);
  });

  it("cancelled rounds do not count for the interval", () => {
    const prev = [order(1, T0, [["p91", 4]], { status: "CANCELLED" })];
    expect(run([["p91", 1]], prev, min(1)).ok).toBe(true);
  });

  it("product per-round and per-session limits", () => {
    const r = run([["p180", 4]]);
    expect(r.errors[0]).toMatchObject({ code: "PRODUCT_ROUND_LIMIT", max: 3 });
    const prev = [order(1, T0, [["p180", 3]]), order(2, min(8), [["p180", 2]])];
    const r2 = run([["p180", 2]], prev, min(20));
    expect(r2.errors[0]).toMatchObject({ code: "PRODUCT_SESSION_LIMIT", max: 6, used: 5 });
  });

  it("max rounds and max session duration", () => {
    const m2 = infinityMenu({ rules: effectiveRules(INFINITY_RULES, { maxRounds: 2, maxSessionMinutes: 90 }) });
    const prev = [order(1, T0, [["p91", 1]]), order(2, min(10), [["p91", 1]])];
    const r = validateRound({ session: session(), menu: m2, products, orders: prev, cart: [{ productId: "p91", qty: 1 }], now: min(30) });
    expect(r.errors.map((e) => e.code)).toContain("MAX_ROUNDS");
    const r2 = validateRound({ session: session(), menu: m2, products, orders: [], cart: [{ productId: "p91", qty: 1 }], now: min(120) });
    expect(r2.errors.map((e) => e.code)).toContain("SESSION_EXPIRED");
  });

  it("rejects sold-out, unknown, invalid qty, empty cart, closed session, revoked device", () => {
    expect(run([["soldout", 1]]).errors[0]).toMatchObject({ code: "SOLD_OUT" });
    expect(run([["nope", 1]]).errors[0]).toMatchObject({ code: "UNKNOWN_PRODUCT" });
    expect(run([["p91", 0]]).errors[0]).toMatchObject({ code: "INVALID_QTY" });
    expect(run([["p91", 1.5]]).errors[0]).toMatchObject({ code: "INVALID_QTY" });
    expect(run([]).errors[0]).toMatchObject({ code: "EMPTY_CART" });
    expect(run([["p91", 1]], [], T0, session({ status: "BILL_REQUESTED" })).errors[0]).toMatchObject({ code: "SESSION_NOT_OPEN" });
    expect(validateRound({ session: session(), deviceRevoked: true, menu, products, orders: [], cart: [{ productId: "p91", qty: 1 }], now: T0 }).errors[0]).toMatchObject({ code: "DEVICE_REVOKED" });
  });

  it("resolves line prices (supplement + à la carte)", () => {
    const r = run([["p200", 2], ["coke", 2], ["p91", 1]]);
    expect(r.lines.map((l) => [l.productId, l.priceMode, l.unitPrice])).toEqual([
      ["p200", "SUPPLEMENT", 350],
      ["coke", "A_LA_CARTE", 250],
      ["p91", "INCLUDED", 0],
    ]);
  });

  it("roundStatus reports remaining dishes and countdown", () => {
    const s = roundStatus(session(), menu, [order(1, T0, [["p91", 3]])], min(5), 3);
    expect(s).toMatchObject({ dishLimit: 12, remaining: 9, secondsLeft: 180, roundNumber: 2 });
  });
});

describe("validateRound — FIXED_QUOTA (Menú del día: 4 platos + 1 bebida + café)", () => {
  const menu: MenuConfig = {
    id: "dia",
    type: "FIXED_QUOTA",
    includesDrinks: true,
    includesDessert: false,
    excludeMixed: true,
    defaultMode: "INCLUDED",
    products: {},
    categories: {},
    rules: effectiveRules(INFINITY_RULES, {
      maxDishesPerPersonPerRound: null,
      roundIntervalMinutes: 0,
      extra: {
        quotas: [
          { key: "dishes", label: "Platos", perPerson: 4, kinds: ["FOOD"] },
          { key: "drink", label: "Bebida", perPerson: 1, categoryIds: ["cat-drinks"] },
          { key: "coffee", label: "Café", perPerson: 1, categoryIds: ["cat-coffee"] },
        ],
      },
    }),
  };
  const s = session({ adults: 2, children: 0 });
  const v = (cart: [string, number][], orders: PastOrder[] = []) =>
    validateRound({ session: s, menu, products, orders, cart: cart.map(([productId, qty]) => ({ productId, qty })), now: T0 });

  it("allows up to the quota, across rounds, with drinks included", () => {
    const r = v([["p91", 5], ["coke", 2], ["coffee", 2]]);
    expect(r.ok).toBe(true);
    expect(r.lines.find((l) => l.productId === "coke")?.priceMode).toBe("INCLUDED");
    expect(v([["p91", 3]], [order(1, T0, [["p91", 5]])]).ok).toBe(true);
  });
  it("rejects exceeding the quota with remaining count", () => {
    const r = v([["p91", 4]], [order(1, T0, [["p91", 5]])]);
    expect(r.errors[0]).toMatchObject({ code: "QUOTA_EXCEEDED", label: "Platos", quota: 8, used: 5, remaining: 3 });
    expect(roundErrorMessage(r.errors[0])).toBe("Platos: te quedan 3 de 8.");
    expect(v([["coke", 3]]).errors[0]).toMatchObject({ code: "QUOTA_EXCEEDED", label: "Bebida" });
  });
  it("no dish limit or interval in FIXED_QUOTA", () => {
    expect(v([["p91", 8]]).status.dishLimit).toBeNull();
  });
  it("excludes mixed platters", () => {
    expect(v([["combo", 1]]).errors[0]).toMatchObject({ code: "NOT_AVAILABLE" });
  });
});

describe("validateRound — TAKEAWAY (7 platos variados, sin mixtos)", () => {
  const menu: MenuConfig = {
    id: "tk",
    type: "TAKEAWAY",
    includesDrinks: false,
    includesDessert: false,
    excludeMixed: true,
    defaultMode: "INCLUDED",
    products: {},
    categories: {},
    rules: effectiveRules(INFINITY_RULES, { roundIntervalMinutes: 0, extra: { quotas: [{ key: "dishes", label: "Platos", perPerson: 7, kinds: ["FOOD"] }] } }),
  };
  it("allows exactly 7 dishes for one takeaway", () => {
    const s = session({ adults: 1, children: 0 });
    expect(validateRound({ session: s, menu, products, orders: [], cart: [{ productId: "p91", qty: 7 }], now: T0 }).ok).toBe(true);
    expect(validateRound({ session: s, menu, products, orders: [], cart: [{ productId: "p91", qty: 8 }], now: T0 }).ok).toBe(false);
    expect(validateRound({ session: s, menu, products, orders: [], cart: [{ productId: "combo", qty: 1 }], now: T0 }).ok).toBe(false);
  });
});

describe("effectiveRules inheritance & describeRules", () => {
  it("menu values override restaurant values, nulls inherit", () => {
    const r = effectiveRules({ ...INFINITY_RULES, maxRounds: null, maxSessionMinutes: 120 }, { roundIntervalMinutes: 10, maxSessionMinutes: null });
    expect(r.roundIntervalMinutes).toBe(10);
    expect(r.maxSessionMinutes).toBe(120);
    expect(r.maxDishesPerPersonPerRound).toBe(4);
  });
  it("an empty waste notice on a menu hides the general one; null inherits it", () => {
    const general = { ...INFINITY_RULES, wastePolicyText: "Pide lo que vayas a comer." };
    expect(effectiveRules(general, { wastePolicyText: "" }).wastePolicyText).toBe("");
    expect(effectiveRules(general, { wastePolicyText: null }).wastePolicyText).toBe("Pide lo que vayas a comer.");
  });
  it("produces a natural language preview", () => {
    expect(describeRules(effectiveRules(INFINITY_RULES, null))).toBe(
      "Máx. 4 platos por persona cada 8 minutos; el tiempo cuenta desde el envío; las bebidas y los postres no cuentan.",
    );
  });
});
