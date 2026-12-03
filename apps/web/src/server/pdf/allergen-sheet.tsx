import "server-only";
import React from "react";
import { Document, Page, View, Text, StyleSheet, Font, renderToBuffer } from "@react-pdf/renderer";

/**
 * Printable allergen chart ("ficha de alérgenos", Reg. (UE) 1169/2011 Annex II + RD 126/2015):
 * landscape A4, one row per product, an X under every allergen it contains. Built-in fonts only.
 */

// Never split words across lines ("Cac-ahuetes"): column headers are sized to fit whole words.
Font.registerHyphenationCallback((word) => [word]);

const INK = "#17130B";
const MUTED = "#5f5a52";
const LINE = "#d9d2c3";
const BRAND = "#FFB4AA";
const MARK_BG = "#F1E6CF";
const CAT_BG = "#F4F0E8";

const W_NUM = 30;
const W_NAME = 232;
const W_COL = 38;

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 40, paddingHorizontal: 24, fontFamily: "Helvetica", fontSize: 8, color: INK },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 10 },
  brand: { fontFamily: "Times-Bold", fontSize: 20 },
  title: { fontSize: 10, color: MUTED, marginTop: 2 },
  meta: { fontSize: 8, color: MUTED, textAlign: "right" },
  rule: { height: 1.2, backgroundColor: BRAND, marginBottom: 8 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE, minHeight: 15, alignItems: "stretch" },
  headRow: { flexDirection: "row", borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: INK, backgroundColor: "#ffffff" },
  num: { width: W_NUM, paddingHorizontal: 3, paddingVertical: 3.5, textAlign: "right", color: MUTED },
  name: { width: W_NAME, paddingHorizontal: 6, paddingVertical: 3.5, borderRightWidth: 0.5, borderRightColor: LINE },
  col: { width: W_COL, borderRightWidth: 0.5, borderRightColor: LINE, alignItems: "center", justifyContent: "center" },
  colHead: { width: W_COL, borderRightWidth: 0.5, borderRightColor: LINE, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 1.5, paddingVertical: 4 },
  colHeadText: { fontFamily: "Helvetica-Bold", fontSize: 6.2, textAlign: "center", lineHeight: 1.15 },
  mark: { fontFamily: "Helvetica-Bold", fontSize: 9 },
  cat: { flexDirection: "row", backgroundColor: CAT_BG, borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 3.5, paddingHorizontal: 6 },
  catText: { fontFamily: "Helvetica-Bold", fontSize: 8.5, textTransform: "uppercase", letterSpacing: 0.4 },
  footer: { position: "absolute", left: 24, right: 24, bottom: 16, flexDirection: "row", justifyContent: "space-between", fontSize: 6.8, color: MUTED },
  notes: { marginTop: 10, fontSize: 7, color: MUTED, lineHeight: 1.35 },
});

export type AllergenSheetInput = {
  restaurantName: string;
  dateLabel: string;
  scopeLabel: string | null;
  allergens: { code: string; name: string; short: string }[];
  categories: { name: string; products: { number: number | null; name: string; allergens: string[] }[] }[];
};

export async function renderAllergenSheet(opts: AllergenSheetInput) {
  const { allergens } = opts;
  const total = opts.categories.reduce((n, c) => n + c.products.length, 0);
  const doc = (
    <Document title={`Ficha de alérgenos · ${opts.restaurantName}`} author={opts.restaurantName} subject="Información sobre alérgenos (Reglamento UE 1169/2011)" language="es">
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.brand}>{opts.restaurantName}</Text>
            <Text style={s.title}>Información sobre alérgenos alimentarios{opts.scopeLabel ? ` · ${opts.scopeLabel}` : ""}</Text>
          </View>
          <View>
            <Text style={s.meta}>Actualizado el {opts.dateLabel}</Text>
            <Text style={s.meta}>{total} productos · X = contiene el alérgeno</Text>
          </View>
        </View>
        <View style={s.rule} />

        <View style={s.headRow} fixed>
          <View style={[s.num, { justifyContent: "flex-end" }]}>
            <Text style={s.colHeadText}>Nº</Text>
          </View>
          <View style={[s.name, { justifyContent: "flex-end" }]}>
            <Text style={[s.colHeadText, { textAlign: "left", fontSize: 7.5 }]}>Producto</Text>
          </View>
          {allergens.map((a) => (
            <View key={a.code} style={s.colHead}>
              <Text style={s.colHeadText}>{a.short}</Text>
            </View>
          ))}
        </View>

        {opts.categories.map((c) => (
          <View key={c.name}>
            <View style={s.cat} wrap={false} minPresenceAhead={30}>
              <Text style={s.catText}>{c.name}</Text>
            </View>
            {c.products.map((p, i) => (
              <View key={`${c.name}-${i}`} style={[s.row, i % 2 === 1 ? { backgroundColor: "#FBF9F5" } : {}]} wrap={false}>
                <Text style={s.num}>{p.number ?? ""}</Text>
                <Text style={s.name}>{p.name}</Text>
                {allergens.map((a) => {
                  const on = p.allergens.includes(a.code);
                  return (
                    <View key={a.code} style={[s.col, on ? { backgroundColor: MARK_BG } : {}]}>
                      {on ? <Text style={s.mark}>X</Text> : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ))}

        <View style={s.notes} wrap={false}>
          <Text>
            Gluten: cereales que contienen gluten (trigo, centeno, cebada, avena, espelta, kamut o sus variedades híbridas). Frutos de cáscara: almendras, avellanas, nueces, anacardos, pacanas, nueces de Brasil, pistachos y macadamias. Sulfitos: dióxido de azufre y sulfitos en concentraciones superiores a 10 mg/kg o 10 mg/l.
          </Text>
          <Text style={{ marginTop: 3 }}>
            Los platos se elaboran en una cocina donde se manipulan los 14 alérgenos, por lo que no puede descartarse la presencia de trazas. Si tiene alguna alergia o intolerancia, consulte a nuestro personal antes de pedir.
          </Text>
        </View>

        <View style={s.footer} fixed>
          <Text>Reglamento (UE) nº 1169/2011, anexo II · Real Decreto 126/2015 · {opts.restaurantName}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
