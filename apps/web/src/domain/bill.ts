/**
 * Bill computation. All amounts in cents. Prices include VAT (Spanish hospitality, 10% default);
 * the bill shows the VAT included breakdown. This is a PRE-BILL, not a fiscal invoice.
 */

export type BillSessionInput = {
  adults: number;
  children: number;
  infants: number;
  adultPriceSnapshot: number;
  childPriceSnapshot: number;
  infantPriceSnapshot: number;
  menuNameSnapshot: string;
  vatRateSnapshot: number;
};

export type BillOrderItem = {
  productId: string;
  productName: string;
  productNumber: number | null;
  qty: number;
  unitPrice: number;
  priceMode: "INCLUDED" | "SUPPLEMENT" | "A_LA_CARTE";
  status: string;
};

export type BillExtra = { id: string; label: string; amount: number; qty: number; voidedAt?: Date | null };
export type BillDiscount = { id: string; type: "PERCENT" | "AMOUNT"; value: number; reason: string };
export type BillPayment = { amount: number; method: string };

export type BillLine = {
  kind: "GUESTS" | "SUPPLEMENT" | "A_LA_CARTE" | "EXTRA";
  label: string;
  qty: number;
  unitPrice: number;
  total: number;
};

export type Bill = {
  lines: BillLine[];
  guestsTotal: number;
  supplementsTotal: number;
  aLaCarteTotal: number;
  extrasTotal: number;
  subtotal: number;
  discounts: { id: string; label: string; amount: number }[];
  discountTotal: number;
  total: number;
  vatRate: number;
  vatBase: number;
  vatAmount: number;
  paid: number;
  due: number;
};

export function computeBill(input: {
  session: BillSessionInput;
  items: BillOrderItem[];
  extras: BillExtra[];
  discounts: BillDiscount[];
  payments?: BillPayment[];
}): Bill {
  const { session } = input;
  const lines: BillLine[] = [];
  const menu = session.menuNameSnapshot;

  const guestRows: [string, number, number][] = [
    [`${menu} · Adulto`, session.adults, session.adultPriceSnapshot],
    [`${menu} · Infantil`, session.children, session.childPriceSnapshot],
    [`${menu} · Bebé`, session.infants, session.infantPriceSnapshot],
  ];
  let guestsTotal = 0;
  for (const [label, qty, unit] of guestRows) {
    if (qty <= 0) continue;
    if (unit === 0 && label.endsWith("Bebé")) {
      lines.push({ kind: "GUESTS", label, qty, unitPrice: 0, total: 0 });
      continue;
    }
    const total = qty * unit;
    guestsTotal += total;
    lines.push({ kind: "GUESTS", label, qty, unitPrice: unit, total });
  }

  // Group paid items by product + unit price
  const groups = new Map<string, BillLine>();
  for (const it of input.items) {
    if (it.status === "CANCELLED" || it.priceMode === "INCLUDED" || it.unitPrice === 0) continue;
    const kind = it.priceMode === "SUPPLEMENT" ? "SUPPLEMENT" : "A_LA_CARTE";
    const key = `${kind}:${it.productId}:${it.unitPrice}`;
    const label = it.productNumber != null ? `${it.productNumber} · ${it.productName}` : it.productName;
    const g = groups.get(key);
    if (g) {
      g.qty += it.qty;
      g.total += it.qty * it.unitPrice;
    } else {
      groups.set(key, { kind, label, qty: it.qty, unitPrice: it.unitPrice, total: it.qty * it.unitPrice });
    }
  }
  const supp = [...groups.values()].filter((l) => l.kind === "SUPPLEMENT");
  const alc = [...groups.values()].filter((l) => l.kind === "A_LA_CARTE");
  lines.push(...supp, ...alc);
  const supplementsTotal = supp.reduce((s, l) => s + l.total, 0);
  const aLaCarteTotal = alc.reduce((s, l) => s + l.total, 0);

  let extrasTotal = 0;
  for (const e of input.extras) {
    if (e.voidedAt) continue;
    const total = e.amount * e.qty;
    extrasTotal += total;
    lines.push({ kind: "EXTRA", label: e.label, qty: e.qty, unitPrice: e.amount, total });
  }

  const subtotal = guestsTotal + supplementsTotal + aLaCarteTotal + extrasTotal;

  // Discounts apply sequentially; percent over the running amount, never below zero.
  let running = subtotal;
  const discounts: Bill["discounts"] = [];
  for (const d of input.discounts) {
    const amount =
      d.type === "PERCENT" ? Math.round((running * Math.min(100, Math.max(0, d.value))) / 100) : Math.min(running, Math.max(0, d.value));
    running -= amount;
    discounts.push({
      id: d.id,
      label: d.type === "PERCENT" ? `Descuento ${d.value}% · ${d.reason}` : `Descuento · ${d.reason}`,
      amount,
    });
  }
  const discountTotal = subtotal - running;
  const total = running;
  const vatRate = session.vatRateSnapshot;
  const vatBase = Math.round((total * 100) / (100 + vatRate));
  const vatAmount = total - vatBase;
  const paid = (input.payments ?? []).reduce((s, p) => s + p.amount, 0);

  return {
    lines,
    guestsTotal,
    supplementsTotal,
    aLaCarteTotal,
    extrasTotal,
    subtotal,
    discounts,
    discountTotal,
    total,
    vatRate,
    vatBase,
    vatAmount,
    paid,
    due: Math.max(0, total - paid),
  };
}
