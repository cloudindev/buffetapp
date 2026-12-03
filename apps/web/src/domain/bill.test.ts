import { describe, expect, it } from "vitest";
import { computeBill } from "./bill";

const session = {
  adults: 2,
  children: 1,
  infants: 1,
  adultPriceSnapshot: 2690,
  childPriceSnapshot: 1490,
  infantPriceSnapshot: 0,
  menuNameSnapshot: "Infinity",
  vatRateSnapshot: 10,
};
const item = (productId: string, qty: number, unitPrice: number, priceMode: "INCLUDED" | "SUPPLEMENT" | "A_LA_CARTE", status = "SERVED") => ({
  productId,
  productName: productId,
  productNumber: null,
  qty,
  unitPrice,
  priceMode,
  status,
});

describe("computeBill", () => {
  it("guests + supplement + 2 drinks (E2E scenario 7)", () => {
    const b = computeBill({
      session,
      items: [item("ura", 12, 0, "INCLUDED"), item("toro", 2, 350, "SUPPLEMENT"), item("coke", 2, 250, "A_LA_CARTE")],
      extras: [],
      discounts: [],
    });
    expect(b.guestsTotal).toBe(2 * 2690 + 1490);
    expect(b.supplementsTotal).toBe(700);
    expect(b.aLaCarteTotal).toBe(500);
    expect(b.total).toBe(6870 + 700 + 500);
    expect(b.lines.find((l) => l.label.endsWith("Bebé"))).toMatchObject({ qty: 1, total: 0 });
    expect(b.lines.some((l) => l.label === "ura")).toBe(false);
  });

  it("groups repeated products and skips cancelled items", () => {
    const b = computeBill({
      session: { ...session, children: 0, infants: 0 },
      items: [item("coke", 1, 250, "A_LA_CARTE"), item("coke", 2, 250, "A_LA_CARTE"), item("coke", 5, 250, "A_LA_CARTE", "CANCELLED")],
      extras: [],
      discounts: [],
    });
    expect(b.lines.filter((l) => l.kind === "A_LA_CARTE")).toEqual([{ kind: "A_LA_CARTE", label: "coke", qty: 3, unitPrice: 250, total: 750 }]);
  });

  it("extra charges, voided extras, percent and amount discounts, VAT included and payments", () => {
    const b = computeBill({
      session: { ...session, adults: 2, children: 0, infants: 0, adultPriceSnapshot: 2500 },
      items: [],
      extras: [
        { id: "e1", label: "Botella vino", amount: 1800, qty: 1 },
        { id: "e2", label: "Anulado", amount: 999, qty: 1, voidedAt: new Date() },
      ],
      discounts: [
        { id: "d1", type: "PERCENT", value: 10, reason: "Cliente habitual" },
        { id: "d2", type: "AMOUNT", value: 500, reason: "Cumpleaños" },
      ],
      payments: [{ amount: 3000, method: "CARD" }],
    });
    expect(b.subtotal).toBe(6800);
    expect(b.discounts.map((d) => d.amount)).toEqual([680, 500]);
    expect(b.total).toBe(5620);
    expect(b.vatBase + b.vatAmount).toBe(b.total);
    expect(b.vatBase).toBe(5109);
    expect(b.vatAmount).toBe(511);
    expect(b.paid).toBe(3000);
    expect(b.due).toBe(2620);
  });

  it("never goes below zero", () => {
    const b = computeBill({ session: { ...session, adults: 1, children: 0, infants: 0 }, items: [], extras: [], discounts: [{ id: "x", type: "AMOUNT", value: 999999, reason: "Invitación" }] });
    expect(b.total).toBe(0);
    expect(b.vatAmount).toBe(0);
  });

  it("respects a custom VAT rate", () => {
    const b = computeBill({ session: { ...session, vatRateSnapshot: 21, adults: 1, children: 0, infants: 0, adultPriceSnapshot: 1210 }, items: [], extras: [], discounts: [] });
    expect(b.vatBase).toBe(1000);
    expect(b.vatAmount).toBe(210);
  });
});
