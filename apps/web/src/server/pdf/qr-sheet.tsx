import "server-only";
import React from "react";
import { Document, Page, View, Text, Image, StyleSheet, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { tableQrUrl } from "@/lib/urls";

export type QrFormat = "a4" | "a6" | "5x5";

const mm = (v: number) => (v * 72) / 25.4;
const BRAND = "#FFB4AA";

const s = StyleSheet.create({
  card: { borderWidth: 0.6, borderColor: "#d9d2c3", borderStyle: "dashed", alignItems: "center", justifyContent: "center", padding: mm(4) },
  brand: { fontFamily: "Times-Roman", fontSize: 11, color: "#3b3328", marginBottom: mm(2) },
  mesa: { fontFamily: "Times-Bold", fontSize: 26, color: "#17130B" },
  hint: { fontFamily: "Helvetica", fontSize: 8, color: "#5f5a52", marginTop: mm(2), textAlign: "center" },
  powered: { fontFamily: "Helvetica", fontSize: 5.5, color: "#a39a8a", marginTop: mm(1.5) },
  rule: { width: mm(18), height: 1, backgroundColor: BRAND, marginVertical: mm(1.5) },
});

type T = { code: string; qrToken: string };

async function qrPng(url: string) {
  return QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 600, color: { dark: "#17130B", light: "#FFFFFF" } });
}

function Card({ t, qr, restaurantName, logo, size }: { t: T; qr: string; restaurantName: string; logo: string | null; size: { w: number; h: number; qr: number; big: boolean } }) {
  return (
    <View style={[s.card, { width: size.w, height: size.h }]} wrap={false}>
      {logo ? <Image src={logo} style={{ height: size.big ? mm(12) : mm(5), marginBottom: mm(1.5), objectFit: "contain" }} /> : <Text style={[s.brand, { fontSize: size.big ? 16 : 7 }]}>{restaurantName}</Text>}
      <Text style={[s.mesa, { fontSize: size.big ? 44 : size.qr < mm(30) ? 11 : 24 }]}>Mesa {t.code}</Text>
      {size.big && <View style={s.rule} />}
      <Image src={qr} style={{ width: size.qr, height: size.qr }} />
      <Text style={[s.hint, { fontSize: size.big ? 13 : size.qr < mm(30) ? 5.5 : 8 }]}>Escanea o acerca tu móvil</Text>
      {size.big && <Text style={s.powered}>Powered by BuffetApp</Text>}
    </View>
  );
}

export async function renderQrSheet(opts: { tables: T[]; format: QrFormat; restaurantName: string; logoUrl: string | null }) {
  const qrs = await Promise.all(opts.tables.map((t) => qrPng(tableQrUrl(t.qrToken))));
  const logo = opts.logoUrl && /^https?:/.test(opts.logoUrl) ? opts.logoUrl : null;
  let doc: React.ReactElement<DocumentProps>;
  if (opts.format === "a6") {
    doc = (
      <Document title={`QR mesas · ${opts.restaurantName}`}>
        {opts.tables.map((t, i) => (
          <Page key={t.code} size="A6" style={{ padding: mm(6), alignItems: "center", justifyContent: "center" }}>
            <Card t={t} qr={qrs[i]} restaurantName={opts.restaurantName} logo={logo} size={{ w: mm(93), h: mm(133), qr: mm(62), big: true }} />
          </Page>
        ))}
      </Document>
    );
  } else {
    const five = opts.format === "5x5";
    const size = five ? { w: mm(50), h: mm(50), qr: mm(28), big: false } : { w: mm(63), h: mm(88), qr: mm(42), big: false };
    doc = (
      <Document title={`QR mesas · ${opts.restaurantName}`}>
        <Page size="A4" style={{ padding: mm(10), flexDirection: "row", flexWrap: "wrap", gap: mm(3), alignContent: "flex-start" }}>
          {opts.tables.map((t, i) => (
            <Card key={t.code} t={t} qr={qrs[i]} restaurantName={opts.restaurantName} logo={logo} size={size} />
          ))}
        </Page>
      </Document>
    );
  }
  return renderToBuffer(doc);
}
