import { describe, expect, it } from "vitest";
import {
  billTicket,
  formatCents,
  formatGuests,
  formatTime,
  kitchenTicket,
  testTicket,
  type KitchenTicketData,
  type TicketPrinterSettings,
} from "./templates";

const CUT = [0x1d, 0x56, 66, 0];
const INIT_CP858 = [0x1b, 0x40, 0x1b, 0x74, 19];

function decode(b64: string): number[] {
  return Array.from(Buffer.from(b64, "base64"));
}

function countSeq(haystack: number[], needle: number[]): number {
  let count = 0;
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    count++;
  }
  return count;
}

const printer: TicketPrinterSettings = {
  paperWidth: 80,
  charset: "CP858",
  copies: 1,
  cutPaper: true,
  beep: false,
  largeNumbers: true,
};

const kitchenData: KitchenTicketData = {
  restaurantName: "Sushi Kaze",
  tableCode: "C4",
  roundNumber: 3,
  // 2026-12-03 20:35 UTC → 21:35 in Madrid (CET)
  sentAt: new Date("2026-12-03T20:35:00Z"),
  timezone: "Europe/Madrid",
  guests: { adults: 2, children: 1, infants: 0 },
  menuName: "Cena fin de semana",
  openedByName: "Laura",
  stationName: "Cocina fría",
  shortCode: "K7F2",
  items: [
    { number: 91, name: "Ura sake salmón", qty: 2, note: "sin sésamo" },
    { number: null, name: "Edamame", qty: 1 },
  ],
};

describe("formatting helpers", () => {
  it("formats cents in Spanish", () => {
    expect(formatCents(2690)).toBe("26,90 €");
    expect(formatCents(5)).toBe("0,05 €");
    expect(formatCents(123450)).toBe("1.234,50 €");
    expect(formatCents(-500)).toBe("-5,00 €");
  });

  it("formats guests", () => {
    expect(formatGuests({ adults: 2, children: 1, infants: 0 })).toBe("2 ad · 1 niño");
    expect(formatGuests({ adults: 4, children: 2, infants: 1 })).toBe("4 ad · 2 niños · 1 bebé");
  });

  it("formats time in the restaurant timezone", () => {
    expect(formatTime(new Date("2026-07-01T10:05:00Z"), "Europe/Madrid")).toBe("12:05");
    expect(formatTime(new Date("2026-07-01T10:05:00Z"), "Atlantic/Canary")).toBe("11:05");
  });
});

describe("kitchenTicket", () => {
  it("renders the expected preview content", () => {
    const { text } = kitchenTicket(kitchenData, printer);
    expect(text).toContain("Sushi Kaze");
    expect(text).toContain("MESA C4");
    expect(text).toMatch(/Ronda 3 +21:35/);
    expect(text).toContain("2 ad · 1 niño");
    expect(text).toContain("Menú: Cena fin de semana");
    expect(text).toContain("Abrió: Laura");
    expect(text).toContain("Estación: Cocina fría");
    expect(text).toContain("2 x 91  Ura sake salmón");
    expect(text).toContain("  > sin sésamo");
    expect(text).toContain("1 x Edamame");
    expect(text).toContain("#K7F2");
    expect(text).not.toContain("REIMPRESIÓN");
  });

  it("starts with init + CP858 and ends with a cut", () => {
    const out = decode(kitchenTicket(kitchenData, printer).escpos);
    expect(out.slice(0, 5)).toEqual(INIT_CP858);
    expect(out.slice(-4)).toEqual(CUT);
  });

  it("prints MESA in 2x2 and dish numbers large", () => {
    const out = decode(kitchenTicket(kitchenData, printer).escpos);
    const mesa = Array.from(Buffer.from("MESA C4", "latin1"));
    expect(countSeq(out, [0x1d, 0x21, 0x11, ...mesa])).toBe(1);
    const prefix = Array.from(Buffer.from("2 x 91", "latin1"));
    expect(countSeq(out, [0x1d, 0x21, 0x11, ...prefix])).toBe(1);

    const small = decode(kitchenTicket(kitchenData, { ...printer, largeNumbers: false }).escpos);
    expect(countSeq(small, [0x1d, 0x21, 0x11, ...prefix])).toBe(0);
  });

  it("encodes accents in CP858 bytes", () => {
    const out = decode(kitchenTicket(kitchenData, printer).escpos);
    // "salmón" → ó = 0xA2; "sésamo" → é = 0x82; "niño" → ñ = 0xA4
    expect(countSeq(out, [0x73, 0x61, 0x6c, 0x6d, 0xa2, 0x6e])).toBe(1);
    expect(countSeq(out, [0x73, 0x82, 0x73, 0x61, 0x6d, 0x6f])).toBe(1);
    expect(countSeq(out, [0x6e, 0x69, 0xa4, 0x6f])).toBe(1);
  });

  it("repeats copies with a cut between them", () => {
    const out = decode(kitchenTicket(kitchenData, { ...printer, copies: 3 }).escpos);
    expect(countSeq(out, CUT)).toBe(3);
    expect(countSeq(out, INIT_CP858)).toBe(3);
    const single = kitchenTicket(kitchenData, { ...printer, copies: 3 }).text;
    expect(single.match(/MESA C4/g)?.length).toBe(1);
  });

  it("does not cut when the printer has no cutter", () => {
    const out = decode(kitchenTicket(kitchenData, { ...printer, cutPaper: false }).escpos);
    expect(countSeq(out, CUT)).toBe(0);
  });

  it("beeps once when enabled", () => {
    const out = decode(kitchenTicket(kitchenData, { ...printer, beep: true, copies: 2 }).escpos);
    expect(countSeq(out, [0x1b, 0x42])).toBe(1);
  });

  it("shows the reprint banner", () => {
    const { text, escpos } = kitchenTicket({ ...kitchenData, reprint: true }, printer);
    expect(text).toContain("*** REIMPRESIÓN ***");
    // Ó in CP858 is 0xE0
    const banner = Array.from(Buffer.from("REIMPRESI", "latin1")).concat([0xe0, 0x4e]);
    expect(countSeq(decode(escpos), banner)).toBeGreaterThanOrEqual(1);
  });

  it("respects 58 vs 80 mm widths", () => {
    const t58 = kitchenTicket(kitchenData, { ...printer, paperWidth: 58 }).text;
    const t80 = kitchenTicket(kitchenData, printer).text;
    expect(t58).toContain("=".repeat(32) + "\n");
    expect(t58).not.toContain("=".repeat(33));
    expect(t80).toContain("=".repeat(48) + "\n");
    for (const line of t58.split("\n")) expect(Array.from(line).length).toBeLessThanOrEqual(32);
    for (const line of t80.split("\n")) expect(Array.from(line).length).toBeLessThanOrEqual(48);
  });

  it("wraps long dish names with a hanging indent", () => {
    const { text } = kitchenTicket(
      {
        ...kitchenData,
        items: [{ number: 12, name: "Gyozas de pollo y verduras al vapor con salsa", qty: 10 }],
      },
      { ...printer, paperWidth: 58 },
    );
    const lines = text.split("\n");
    const i = lines.findIndex((l) => l.startsWith("10 x 12  "));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(lines[i + 1]).toMatch(/^ {9}\S/);
  });
});

describe("billTicket", () => {
  const bill = {
    restaurantName: "Sushi Kaze",
    taxId: "B12345678",
    tableCode: "C4",
    printedAt: new Date("2026-12-03T21:40:00Z"),
    timezone: "Europe/Madrid",
    guests: { adults: 2, children: 1, infants: 0 },
    lines: [
      { label: "Menú adulto cena", qty: 2, amountCents: 5380 },
      { label: "Menú infantil", qty: 1, amountCents: 1290 },
      { label: "Agua", qty: 2, amountCents: 400 },
    ],
    discounts: [{ label: "Descuento cumpleaños", amountCents: 500 }],
    shortCode: "K7F2",
  };

  it("renders lines, totals, VAT and legal notice", () => {
    const { text } = billTicket(bill, printer);
    expect(text).toContain("PRE-CUENTA");
    expect(text).toContain("03/12/2026 22:40");
    expect(text).toMatch(/2 x Menú adulto cena +53,80 €/);
    expect(text).toMatch(/Subtotal +70,70 €/);
    expect(text).toMatch(/Descuento cumpleaños +-5,00 €/);
    expect(text).toMatch(/TOTAL +65,70 €/);
    expect(text).toContain("IVA incluido:");
    // 6570 / 1.10 = 5972.7 → base 59,73 €, cuota 5,97 €
    expect(text).toMatch(/10% s\/ 59,73 € +5,97 €/);
    expect(text).toContain("Documento no válido como factura");
    expect(text).toContain("¡Gracias por su visita!");
    expect(text).toContain("NIF: B12345678");
  });

  it("uses an explicit VAT breakdown and custom thanks", () => {
    const { text } = billTicket(
      {
        ...bill,
        vat: [
          { ratePct: 10, baseCents: 5000, taxCents: 500 },
          { ratePct: 21, baseCents: 900, taxCents: 189 },
        ],
        thanksMessage: "¡Vuelve pronto!",
      },
      { ...printer, paperWidth: 58 },
    );
    expect(text).toMatch(/21% s\/ 9,00 € +1,89 €/);
    expect(text).toContain("¡Vuelve pronto!");
    for (const line of text.split("\n")) expect(Array.from(line).length).toBeLessThanOrEqual(32);
  });

  it("encodes € as 0xD5 in CP858 and 0x80 in CP1252", () => {
    const cp858 = decode(billTicket(bill, printer).escpos);
    expect(countSeq(cp858, [0x2c, 0x38, 0x30, 0x20, 0xd5])).toBeGreaterThanOrEqual(1);
    const cp1252 = decode(billTicket(bill, { ...printer, charset: "CP1252" }).escpos);
    expect(cp1252.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 16]);
    expect(countSeq(cp1252, [0x2c, 0x38, 0x30, 0x20, 0x80])).toBeGreaterThanOrEqual(1);
  });
});

describe("testTicket", () => {
  it("showcases accents and both rulers", () => {
    const { text, escpos } = testTicket("Cocina", "Sushi Kaze", 58, "CP858");
    expect(text).toContain("PRUEBA");
    expect(text).toContain("Eñe: ñandú, España, año");
    expect(text).toContain("26,90 €");
    expect(text).toContain("12345678901234567890123456789012");
    expect(text).toContain("Papel: 58 mm (32 columnas)");
    const out = decode(escpos);
    expect(out.slice(0, 5)).toEqual(INIT_CP858);
    expect(out.slice(-4)).toEqual(CUT);
    expect(countSeq(out, [0xa4])).toBeGreaterThan(0);
    expect(countSeq(out, [0xd5])).toBeGreaterThan(0);
  });

  it("uses CP1252 code page when requested", () => {
    const out = decode(testTicket("Barra", "Sushi Kaze", 80, "CP1252").escpos);
    expect(out.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 16]);
    expect(countSeq(out, [0xf1])).toBeGreaterThan(0);
  });
});
