import "server-only";
import React from "react";
import { Document, Page, View, Text, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { formatMoney } from "@/lib/money";
import { formatLocal } from "@/lib/time";
import type { CashierBill } from "@/server/services/cashier";

const mm = (v: number) => (v * 72) / 25.4;
const BRAND = "#FFB4AA";
const INK = "#17130B";
const MUTED = "#6b655b";

const s = StyleSheet.create({
  page: { paddingVertical: mm(8), paddingHorizontal: mm(7), fontFamily: "Helvetica", fontSize: 9, color: INK },
  center: { alignItems: "center" },
  name: { fontFamily: "Times-Bold", fontSize: 16, textAlign: "center" },
  small: { fontSize: 7.5, color: MUTED, textAlign: "center" },
  rule: { height: 0.8, backgroundColor: BRAND, marginVertical: mm(3) },
  dashed: { borderBottomWidth: 0.6, borderBottomColor: "#cfc8ba", borderStyle: "dashed", marginVertical: mm(2) },
  title: { fontFamily: "Helvetica-Bold", fontSize: 11, textAlign: "center", letterSpacing: 1 },
  meta: { flexDirection: "row", justifyContent: "space-between", marginTop: mm(1) },
  section: { fontFamily: "Helvetica-Bold", fontSize: 7.5, color: MUTED, marginTop: mm(2), marginBottom: mm(1), textTransform: "uppercase" },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: mm(0.8) },
  label: { flex: 1, paddingRight: mm(2) },
  qty: { width: mm(9), textAlign: "right", paddingRight: mm(2) },
  amount: { width: mm(18), textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "space-between", marginTop: mm(1) },
  totalText: { fontFamily: "Helvetica-Bold", fontSize: 13 },
  foot: { marginTop: mm(4), fontSize: 7.5, color: MUTED, textAlign: "center" },
});

const KIND_TITLE: Record<string, string> = { GUESTS: "Menú", SUPPLEMENT: "Suplementos", A_LA_CARTE: "Bebidas y carta", EXTRA: "Otros cargos" };
const METHOD: Record<string, string> = { CASH: "Efectivo", CARD: "Tarjeta", OTHER: "Otro" };

/** Pre-bill (not a fiscal invoice) on an 80 mm-wide page, sized to its content. */
export async function renderBillPdf(opts: { bill: CashierBill; restaurant: { name: string; address: string | null; timezone: string }; printedAt: Date }) {
  const { bill: b, restaurant } = opts;
  const money = (c: number) => formatMoney(c);
  const kinds = ["GUESTS", "SUPPLEMENT", "A_LA_CARTE", "EXTRA"] as const;
  const lineCount = b.bill.lines.length + b.bill.discounts.length + b.payments.length;
  const height = mm(120) + lineCount * mm(5);
  const paid = b.status === "PAID";
  const doc = (
    <Document title={`Cuenta mesa ${b.tableCode} · ${restaurant.name}`} author={restaurant.name}>
      <Page size={[mm(80), height]} style={s.page}>
        <View style={s.center}>
          <Text style={s.name}>{restaurant.name}</Text>
          {restaurant.address ? <Text style={s.small}>{restaurant.address}</Text> : null}
        </View>
        <View style={s.rule} />
        <Text style={s.title}>{paid ? "TICKET" : "PRE-CUENTA"}</Text>
        <View style={s.meta}>
          <Text>Mesa {b.tableCode}</Text>
          <Text>{formatLocal(opts.printedAt, restaurant.timezone, "es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</Text>
        </View>
        <View style={s.meta}>
          <Text>
            {b.guests.adults} adultos{b.guests.children ? ` · ${b.guests.children} niños` : ""}
            {b.guests.infants ? ` · ${b.guests.infants} bebés` : ""}
          </Text>
          <Text>Ref. {b.shortCode}</Text>
        </View>
        <View style={s.dashed} />
        {kinds.map((k) => {
          const lines = b.bill.lines.filter((l) => l.kind === k);
          if (!lines.length) return null;
          return (
            <View key={k}>
              <Text style={s.section}>{KIND_TITLE[k]}</Text>
              {lines.map((l, i) => (
                <View key={i} style={s.row} wrap={false}>
                  <Text style={s.qty}>{l.qty}×</Text>
                  <Text style={s.label}>
                    {l.label}
                    {l.qty > 1 ? `  (${money(l.unitPrice)})` : ""}
                  </Text>
                  <Text style={s.amount}>{money(l.total)}</Text>
                </View>
              ))}
            </View>
          );
        })}
        <View style={s.dashed} />
        <View style={s.row}>
          <Text style={s.label}>Subtotal</Text>
          <Text style={s.amount}>{money(b.bill.subtotal)}</Text>
        </View>
        {b.bill.discounts.map((d) => (
          <View key={d.id} style={s.row}>
            <Text style={s.label}>{d.label}</Text>
            <Text style={s.amount}>-{money(d.amount)}</Text>
          </View>
        ))}
        <View style={s.total}>
          <Text style={s.totalText}>TOTAL</Text>
          <Text style={s.totalText}>{money(b.bill.total)}</Text>
        </View>
        <View style={[s.row, { marginTop: mm(1.5) }]}>
          <Text style={[s.label, { color: MUTED }]}>Base imponible</Text>
          <Text style={[s.amount, { color: MUTED }]}>{money(b.bill.vatBase)}</Text>
        </View>
        <View style={s.row}>
          <Text style={[s.label, { color: MUTED }]}>IVA {b.bill.vatRate}% (incluido)</Text>
          <Text style={[s.amount, { color: MUTED }]}>{money(b.bill.vatAmount)}</Text>
        </View>
        {b.payments.length ? (
          <View>
            <View style={s.dashed} />
            {b.payments.map((p) => (
              <View key={p.id} style={s.row}>
                <Text style={s.label}>Pagado · {METHOD[p.method] ?? p.method}</Text>
                <Text style={s.amount}>{money(p.amount)}</Text>
              </View>
            ))}
            <View style={s.row}>
              <Text style={s.label}>Pendiente</Text>
              <Text style={s.amount}>{money(b.bill.due)}</Text>
            </View>
          </View>
        ) : null}
        <View style={s.rule} />
        <Text style={s.foot}>{paid ? "¡Gracias por tu visita!" : "Documento no válido como factura. Pasa por caja para pagar."}</Text>
        <Text style={[s.foot, { marginTop: mm(1), fontSize: 6 }]}>Powered by BuffetApp</Text>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
