import { describe, expect, it } from "vitest";
import { EscPos, encodeText, normalizeCharset, wrapText } from "./escpos";

const bytes = (b: EscPos) => Array.from(b.toBuffer());

/** Index of a byte subsequence, or -1. */
function indexOfSeq(haystack: number[], needle: number[]): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

describe("encodeText", () => {
  it("encodes Spanish characters in CP858", () => {
    const src = "áéíóúüñÑ¿¡€ºª";
    expect(encodeText(src, "CP858")).toEqual([
      0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0x81, 0xa4, 0xa5, 0xa8, 0xad, 0xd5, 0xa7, 0xa6,
    ]);
  });

  it("encodes Spanish characters in CP1252", () => {
    const src = "áéíóúüñÑ¿¡€ºª";
    expect(encodeText(src, "CP1252")).toEqual([
      0xe1, 0xe9, 0xed, 0xf3, 0xfa, 0xfc, 0xf1, 0xd1, 0xbf, 0xa1, 0x80, 0xba, 0xaa,
    ]);
  });

  it("PC850 has no euro sign and falls back to EUR; 0xD5 is dotless i", () => {
    expect(encodeText("€", "PC850")).toEqual([0x45, 0x55, 0x52]);
    expect(encodeText("ı", "PC850")).toEqual([0xd5]);
  });

  it("degrades unknown characters", () => {
    expect(encodeText("“ok”—…", "CP858")).toEqual(Array.from(Buffer.from('"ok"-...')));
    expect(encodeText("ŝ", "CP858")).toEqual([0x73]);
    expect(encodeText("😀", "CP858")).toEqual([0x3f]);
  });

  it("handles decomposed (NFD) input", () => {
    expect(encodeText("ñ", "CP858")).toEqual([0xa4]);
  });

  it("normalizes charset names", () => {
    expect(normalizeCharset("cp-858")).toBe("CP858");
    expect(normalizeCharset("windows-1252")).toBe("CP1252");
    expect(normalizeCharset("CP850")).toBe("PC850");
    expect(normalizeCharset(undefined)).toBe("CP858");
  });
});

describe("EscPos builder", () => {
  it("init emits ESC @ and the code page", () => {
    expect(bytes(new EscPos({ charset: "CP858" }).init())).toEqual([0x1b, 0x40, 0x1b, 0x74, 19]);
    expect(bytes(new EscPos({ charset: "CP1252" }).init())).toEqual([0x1b, 0x40, 0x1b, 0x74, 16]);
    expect(bytes(new EscPos({ charset: "PC850" }).init())).toEqual([0x1b, 0x40, 0x1b, 0x74, 2]);
  });

  it("emits style commands", () => {
    const b = new EscPos()
      .align("center")
      .bold()
      .underline(2)
      .size(2, 2)
      .size(1, 2)
      .beep(3, 2)
      .feed(4)
      .cut();
    // prettier-ignore
    expect(bytes(b)).toEqual([
      0x1b, 0x61, 1,
      0x1b, 0x45, 1,
      0x1b, 0x2d, 2,
      0x1d, 0x21, 0x11,
      0x1d, 0x21, 0x01,
      0x1b, 0x42, 3, 2,
      0x1b, 0x64, 4,
      0x1d, 0x56, 66, 0,
    ]);
  });

  it("encodes ñ and € inside a line in CP858", () => {
    const b = new EscPos({ charset: "CP858" }).init().line("Año 5€");
    const out = bytes(b);
    expect(indexOfSeq(out, [0x41, 0xa4, 0x6f, 0x20, 0x35, 0xd5, 0x0a])).toBeGreaterThan(0);
  });

  it("sizes rules to the paper width", () => {
    expect(new EscPos({ paperWidth: 58 }).rule().toText()).toBe("-".repeat(32) + "\n");
    expect(new EscPos({ paperWidth: 80 }).rule().toText()).toBe("-".repeat(48) + "\n");
    // Double width halves the columns.
    expect(new EscPos({ paperWidth: 80 }).size(2, 1).rule("=").toText()).toBe(
      "=".repeat(24) + "\n",
    );
  });

  it("justifies two-column lines", () => {
    const line58 = new EscPos({ paperWidth: 58 }).twoColumns("Total", "26,90 €").toText();
    expect(line58).toBe("Total" + " ".repeat(32 - 5 - 7) + "26,90 €\n");
    const line80 = new EscPos({ paperWidth: 80 }).twoColumns("Total", "26,90 €").toText();
    expect(line80.length - 1).toBe(48);
    const long = new EscPos({ paperWidth: 58 }).twoColumns("x".repeat(40), "1,00 €").toText();
    expect(long.trimEnd().length).toBe(32);
    expect(long.trimEnd().endsWith(" 1,00 €")).toBe(true);
  });

  it("renders alignment in the preview", () => {
    const t = new EscPos({ paperWidth: 58 })
      .align("center")
      .line("abcd")
      .align("right")
      .line("xy")
      .toText();
    expect(t).toBe(" ".repeat(14) + "abcd\n" + " ".repeat(30) + "xy\n");
  });

  it("produces base64 matching the buffer", () => {
    const b = new EscPos().init().line("Hola").cut();
    expect(Buffer.from(b.toBase64(), "base64")).toEqual(b.toBuffer());
  });

  it("wraps text", () => {
    expect(wrapText("Ura sake salmón con aguacate", 10)).toEqual([
      "Ura sake",
      "salmón con",
      "aguacate",
    ]);
    expect(wrapText("abcdefghijkl", 5)).toEqual(["abcde", "fghij", "kl"]);
  });
});
