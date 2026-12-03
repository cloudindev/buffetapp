import "server-only";
import React from "react";
import { Document, Page, View, Text, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { formatMoney } from "@/lib/money";
import type { ReportData } from "../services/reports";

/** One-document summary of the reports page (A4 portrait, built-in fonts, print friendly). */

const INK = "#17130B";
const MUTED = "#5f5a52";
const LINE = "#d9d2c3";
const BRAND = "#FFB4AA";
const SOFT = "#F4F0E8";
const GOOD = "#1f7a4d";
const BAD = "#b23b3b";

const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 44, paddingHorizontal: 32, fontFamily: "Helvetica", fontSize: 8.5, color: INK },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 8 },
  brand: { fontFamily: "Times-Bold", fontSize: 20 },
  title: { fontSize: 10, color: MUTED, marginTop: 2 },
  meta: { fontSize: 8, color: MUTED, textAlign: "right" },
  rule: { height: 1.2, backgroundColor: BRAND, marginBottom: 12 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 6, marginTop: 4 },
  kpis: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginBottom: 8 },
  kpi: { width: "25%", paddingHorizontal: 4, marginBottom: 8 },
  kpiBox: { backgroundColor: SOFT, borderRadius: 4, padding: 7 },
  kpiLabel: { fontSize: 7, color: MUTED },
  kpiValue: { fontFamily: "Helvetica-Bold", fontSize: 13, marginTop: 2 },
  kpiPrev: { fontSize: 6.8, color: MUTED, marginTop: 2 },
  cols: { flexDirection: "row", marginHorizontal: -8 },
  col: { flex: 1, paddingHorizontal: 8 },
  table: { marginBottom: 12 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 3 },
  th: { flexDirection: "row", borderBottomWidth: 0.8, borderBottomColor: INK, paddingVertical: 3 },
  thText: { fontFamily: "Helvetica-Bold", fontSize: 7.2 },
  total: { flexDirection: "row", borderTopWidth: 0.8, borderTopColor: INK, paddingVertical: 3 },
  footer: { position: "absolute", left: 32, right: 32, bottom: 18, flexDirection: "row", justifyContent: "space-between", fontSize: 6.8, color: MUTED },
  note: { fontSize: 7, color: MUTED, marginBottom: 8, lineHeight: 1.35 },
});

const money = (c: number) => formatMoney(c);
const int = (n: number) => new Intl.NumberFormat("es-ES").format(n);
const dec = (n: number, d = 1) => new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
function dur(sec: number | null) {
  if (sec == null) return "-";
  const t = Math.round(sec);
  if (t < 60) return `${t} s`;
  const m = Math.floor(t / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}
function pct(cur: number | null, prev: number | null) {
  if (cur == null || prev == null) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return (cur - prev) / Math.abs(prev);
}
const day = (d: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${d}T12:00:00Z`));

type ColDef = { label: string; w: number; right?: boolean };

function Table({ cols, rows, totals }: { cols: ColDef[]; rows: (string | number)[][]; totals?: (string | number)[] }) {
  return (
    <View style={s.table}>
      <View style={s.th} wrap={false}>
        {cols.map((c) => (
          <Text key={c.label} style={[s.thText, { width: `${c.w}%`, textAlign: c.right ? "right" : "left" }]}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.length === 0 ? (
        <Text style={[s.note, { marginTop: 4 }]}>Sin datos en este periodo.</Text>
      ) : (
        rows.map((r, i) => (
          <View key={i} style={s.tr} wrap={false}>
            {cols.map((c, j) => (
              <Text key={c.label} style={{ width: `${c.w}%`, textAlign: c.right ? "right" : "left" }}>
                {String(r[j])}
              </Text>
            ))}
          </View>
        ))
      )}
      {totals && (
        <View style={s.total} wrap={false}>
          {cols.map((c, j) => (
            <Text key={c.label} style={{ width: `${c.w}%`, textAlign: c.right ? "right" : "left", fontFamily: "Helvetica-Bold" }}>
              {String(totals[j])}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function Kpi({ label, value, prevValue, d, better = "up" }: { label: string; value: string; prevValue: string; d: number | null; better?: "up" | "down" | "none" }) {
  const good = d == null || d === 0 || better === "none" ? null : (d > 0) === (better === "up");
  return (
    <View style={s.kpi} wrap={false}>
      <View style={s.kpiBox}>
        <Text style={s.kpiLabel}>{label}</Text>
        <Text style={s.kpiValue}>{value}</Text>
        <Text style={s.kpiPrev}>
          Anterior: {prevValue}
          {d != null ? (
            <Text style={{ color: good == null ? MUTED : good ? GOOD : BAD }}>
              {"  "}
              {d > 0 ? "+" : d < 0 ? "-" : ""}
              {dec(Math.abs(d) * 100, 1)} %
            </Text>
          ) : null}
        </Text>
      </View>
    </View>
  );
}

export type ReportPdfInput = { restaurantName: string; periodLabel: string; previousLabel: string; generatedLabel: string; report: ReportData; previous: ReportData };

export async function renderReportSummary({ restaurantName, periodLabel, previousLabel, generatedLabel, report: r, previous: p }: ReportPdfInput) {
  const a = r.summary;
  const b = p.summary;
  const kpis: React.ComponentProps<typeof Kpi>[] = [
    { label: "Facturación", value: money(a.revenue), prevValue: money(b.revenue), d: pct(a.revenue, b.revenue) },
    { label: "Mesas cobradas", value: int(a.sessionsPaid), prevValue: int(b.sessionsPaid), d: pct(a.sessionsPaid, b.sessionsPaid) },
    { label: "Comensales", value: int(a.guests), prevValue: int(b.guests), d: pct(a.guests, b.guests) },
    { label: "Ticket medio por comensal", value: money(a.avgTicketGuest), prevValue: money(b.avgTicketGuest), d: pct(a.avgTicketGuest, b.avgTicketGuest) },
    { label: "Platos por comensal", value: dec(a.dishesPerGuest), prevValue: dec(b.dishesPerGuest), d: pct(a.dishesPerGuest, b.dishesPerGuest), better: "none" },
    { label: "Preparación media", value: dur(a.avgPrepSec), prevValue: dur(b.avgPrepSec), d: pct(a.avgPrepSec, b.avgPrepSec), better: "down" },
    { label: "Duración media de mesa", value: dur(a.avgSessionMin == null ? null : a.avgSessionMin * 60), prevValue: dur(b.avgSessionMin == null ? null : b.avgSessionMin * 60), d: pct(a.avgSessionMin, b.avgSessionMin), better: "none" },
    { label: "Respuesta a llamadas", value: dur(a.avgCallResponseSec), prevValue: dur(b.avgCallResponseSec), d: pct(a.avgCallResponseSec, b.avgCallResponseSec), better: "down" },
  ];
  const breakdown: (string | number)[][] = [
    ["Menús de buffet", money(a.menuRevenue)],
    ["Suplementos", money(a.supplements)],
    ["Bebidas", money(a.drinks)],
    ["Otros a la carta", money(a.otherALaCarte)],
    ["Cargos extra", money(a.extras)],
    ["Descuentos", `-${money(a.discounts)}`],
  ];
  const staff = r.staff.filter((x) => x.tablesOpened || x.callsResolved || x.tablesClosed || x.discounts || x.cancelledUnits);

  const doc = (
    <Document title={`Informe · ${restaurantName} · ${periodLabel}`} author={restaurantName} subject="Resumen de informes" language="es">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.brand}>{restaurantName}</Text>
            <Text style={s.title}>Resumen de informes · {periodLabel}</Text>
          </View>
          <View>
            <Text style={s.meta}>Comparado con {previousLabel}</Text>
            <Text style={s.meta}>Generado el {generatedLabel}</Text>
          </View>
        </View>
        <View style={s.rule} />
        <Text style={s.note}>
          Ventas calculadas sobre mesas cobradas abiertas en el periodo (día de servicio de 05:00 a 05:00). Mesas anuladas: {a.sessionsCancelled}. Mesas aún abiertas (no incluidas): {a.sessionsOpen}. Importes con IVA incluido ({money(a.vat)} de IVA).
        </Text>

        <View style={s.kpis}>
          {kpis.map((k) => (
            <Kpi key={k.label} {...k} />
          ))}
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h2}>Desglose de ventas</Text>
            <Table cols={[{ label: "Concepto", w: 60 }, { label: "Importe", w: 40, right: true }]} rows={breakdown} totals={["Total", money(a.revenue)]} />
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Métodos de pago</Text>
            <Table cols={[{ label: "Método", w: 44 }, { label: "Cobros", w: 22, right: true }, { label: "Importe", w: 34, right: true }]} rows={r.payments.map((x) => [x.label, int(x.count), money(x.amount)])} totals={["Total cobrado", int(r.payments.reduce((n, x) => n + x.count, 0)), money(a.paid)]} />
          </View>
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h2}>Por servicio</Text>
            <Table
              cols={[{ label: "Servicio", w: 34 }, { label: "Mesas", w: 16, right: true }, { label: "Comens.", w: 18, right: true }, { label: "Facturación", w: 32, right: true }]}
              rows={r.services.filter((x) => x.sessions || x.key !== "OTHER").map((x) => [x.label, int(x.sessions), int(x.guests), money(x.revenue)])}
            />
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Comensales</Text>
            <Table
              cols={[{ label: "Tipo", w: 60 }, { label: "Total", w: 40, right: true }]}
              rows={[
                ["Adultos", int(a.adults)],
                ["Niños", int(a.children)],
                ["Bebés", int(a.infants)],
              ]}
              totals={["Total", int(a.guests)]}
            />
          </View>
        </View>

        <Text style={s.h2}>Por menú</Text>
        <Table
          cols={[{ label: "Menú", w: 34 }, { label: "Mesas", w: 11, right: true }, { label: "Comensales", w: 14, right: true }, { label: "Platos/com.", w: 13, right: true }, { label: "Ticket/com.", w: 13, right: true }, { label: "Facturación", w: 15, right: true }]}
          rows={r.menus.map((x) => [x.name, int(x.sessions), int(x.guests), dec(x.dishesPerGuest), money(x.avgTicketGuest), money(x.revenue)])}
        />

        <Text style={s.h2} break={r.days.length > 14}>
          Ventas por día
        </Text>
        <Table
          cols={[{ label: "Día", w: 22 }, { label: "Mesas", w: 10, right: true }, { label: "Comensales", w: 14, right: true }, { label: "Mediodía", w: 18, right: true }, { label: "Noche", w: 18, right: true }, { label: "Total", w: 18, right: true }]}
          rows={r.days.map((x) => [day(x.date), int(x.sessions), int(x.guests), money(x.lunch), money(x.dinner), money(x.revenue)])}
          totals={["Total", int(a.sessionsPaid), int(a.guests), money(r.days.reduce((n, x) => n + x.lunch, 0)), money(r.days.reduce((n, x) => n + x.dinner, 0)), money(a.revenue)]}
        />

        <View style={s.cols} wrap={false}>
          <View style={s.col}>
            <Text style={s.h2}>Más pedidos</Text>
            <Table cols={[{ label: "Producto", w: 70 }, { label: "Uds.", w: 30, right: true }]} rows={r.products.filter((x) => x.kind !== "Bebida").slice(0, 10).map((x) => [x.name, int(x.qty)])} />
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Cocina por estación</Text>
            <Table cols={[{ label: "Estación", w: 46 }, { label: "Uds.", w: 18, right: true }, { label: "Prep. media", w: 36, right: true }]} rows={r.stations.map((x) => [x.name, int(x.units), dur(x.avgPrepSec)])} />
          </View>
        </View>

        <Text style={s.h2}>Personal</Text>
        <Table
          cols={[{ label: "Empleado", w: 22 }, { label: "Mesas", w: 9, right: true }, { label: "Comens.", w: 10, right: true }, { label: "Facturación", w: 15, right: true }, { label: "Llamadas", w: 10, right: true }, { label: "Respuesta", w: 12, right: true }, { label: "Anulac.", w: 9, right: true }, { label: "Descuentos", w: 13, right: true }]}
          rows={staff.map((x) => [x.name, int(x.tablesOpened), int(x.guests), money(x.revenue), int(x.callsResolved), dur(x.avgResponseSec), int(x.cancelledUnits), x.discounts ? `${x.discounts} · ${money(x.discountAmount)}` : "0"])}
        />

        <View style={s.footer} fixed>
          <Text>
            {restaurantName} · {periodLabel} · BuffetApp
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
