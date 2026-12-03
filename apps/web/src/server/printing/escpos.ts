/**
 * Minimal, dependency-free ESC/POS command builder.
 *
 * Produces the raw byte stream sent to thermal printers (through the print
 * agent, Epson SDP or as fallback for Star CloudPRNT) and, in parallel, a
 * plain-text rendering of the same document for on-screen previews.
 *
 * Text is encoded with hand-written code page tables (CP858 / PC850 / CP1252)
 * so Spanish characters (á é í ó ú ü ñ Ñ ¿ ¡ € º ª) print correctly.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export type PaperWidth = 58 | 80;
export type Align = "left" | "center" | "right";
export type CharsetName = "CP858" | "PC850" | "CP1252";

/** Columns per line at font A (12x24) for each paper width. */
export const PAPER_COLUMNS: Record<PaperWidth, number> = { 58: 32, 80: 48 };

/** `ESC t n` code page numbers (Epson numbering, followed by most clones). */
export const CODE_PAGE_NUMBERS: Record<CharsetName, number> = {
  PC850: 2,
  CP1252: 16,
  CP858: 19,
};

// ───────────────────────────── Code page tables ─────────────────────────────

/** Upper half (0x80–0xFF) of IBM PC850. */
const PC850_HIGH =
  "ÇüéâäàåçêëèïîìÄÅ" +
  "ÉæÆôöòûùÿÖÜø£Ø×ƒ" +
  "áíóúñÑªº¿®¬½¼¡«»" +
  "░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐" +
  "└┴┬├─┼ãÃ╚╔╩╦╠═╬¤" +
  "ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀" +
  "ÓßÔÒõÕµþÞÚÛÙýÝ¯´" +
  "­±‗¾¶§÷¸°¨·¹³²■ ";

/** CP858 is PC850 with the euro sign replacing the dotless i at 0xD5. */
const CP858_HIGH = PC850_HIGH.slice(0, 0x55) + "€" + PC850_HIGH.slice(0x56);

/** Windows-1252 0x80–0x9F (undefined positions as U+FFFF); 0xA0–0xFF = Latin-1. */
const CP1252_80_9F = "€￿‚ƒ„…†‡ˆ‰Š‹Œ￿Ž￿" + "￿‘’“”•–—˜™š›œ￿žŸ";

function buildTable(high: string): Map<string, number> {
  const map = new Map<string, number>();
  Array.from(high).forEach((ch, i) => {
    if (ch !== "￿") map.set(ch, 0x80 + i);
  });
  return map;
}

function buildCp1252(): Map<string, number> {
  const map = buildTable(CP1252_80_9F);
  for (let b = 0xa0; b <= 0xff; b++) map.set(String.fromCharCode(b), b);
  return map;
}

const TABLES: Record<CharsetName, Map<string, number>> = {
  PC850: buildTable(PC850_HIGH),
  CP858: buildTable(CP858_HIGH),
  CP1252: buildCp1252(),
};

/** Typographic characters that no supported code page has, mapped to ASCII. */
const ASCII_FALLBACK: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": ",",
  "“": '"',
  "”": '"',
  "„": '"',
  "–": "-",
  "—": "-",
  "…": "...",
  "•": "*",
  "€": "EUR",
  " ": " ",
  " ": " ",
  " ": " ",
  "\t": " ",
};

/** Normalises user input like "cp-858", "pc850", "windows-1252" to a supported charset. */
export function normalizeCharset(charset: string | null | undefined): CharsetName {
  const c = (charset ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c === "CP1252" || c === "WINDOWS1252" || c === "WPC1252" || c === "WIN1252") {
    return "CP1252";
  }
  if (c === "PC850" || c === "CP850" || c === "IBM850") return "PC850";
  return "CP858";
}

/** Encodes a string into single-byte code page bytes; unknown chars degrade gracefully. */
export function encodeText(text: string, charset: CharsetName): number[] {
  const table = TABLES[charset];
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x20 && code < 0x7f) {
      out.push(code);
      continue;
    }
    if (code === 0x0a) {
      out.push(LF);
      continue;
    }
    const mapped = table.get(ch);
    if (mapped !== undefined) {
      out.push(mapped);
      continue;
    }
    const fallback = ASCII_FALLBACK[ch];
    if (fallback !== undefined) {
      for (const f of fallback) out.push(f.charCodeAt(0));
      continue;
    }
    // Strip diacritics (e.g. "ŝ" → "s"), otherwise "?".
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    let pushed = false;
    for (const b of base) {
      const bc = b.codePointAt(0)!;
      if (bc >= 0x20 && bc < 0x7f) {
        out.push(bc);
        pushed = true;
      } else if (table.has(b)) {
        out.push(table.get(b)!);
        pushed = true;
      }
    }
    if (!pushed && code >= 0x20) out.push(0x3f);
  }
  return out;
}

// ───────────────────────────── Text helpers ─────────────────────────────

/** Visible width of a string (code points; all supported glyphs are single-width). */
export function textWidth(s: string): number {
  return Array.from(s).length;
}

function truncate(s: string, width: number): string {
  const chars = Array.from(s);
  return chars.length <= width ? s : chars.slice(0, Math.max(0, width)).join("");
}

/** Word-wraps text to `width` columns, hard-splitting words longer than a line. */
export function wrapText(text: string, width: number): string[] {
  const w = Math.max(1, width);
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let rest = word;
      while (textWidth(rest) > w) {
        if (current) {
          lines.push(current);
          current = "";
        }
        const chars = Array.from(rest);
        lines.push(chars.slice(0, w).join(""));
        rest = chars.slice(w).join("");
      }
      if (!rest) continue;
      if (!current) current = rest;
      else if (textWidth(current) + 1 + textWidth(rest) <= w) current += " " + rest;
      else {
        lines.push(current);
        current = rest;
      }
    }
    lines.push(current);
  }
  return lines;
}

// ───────────────────────────── Builder ─────────────────────────────

export interface EscPosOptions {
  paperWidth?: PaperWidth;
  charset?: string;
}

/**
 * Fluent ESC/POS builder.
 *
 * ```ts
 * const b = new EscPos({ paperWidth: 80, charset: "CP858" })
 *   .init().align("center").size(2, 2).line("MESA C4").size(1, 1).cut();
 * b.toBase64(); b.toText();
 * ```
 */
export class EscPos {
  readonly paperWidth: PaperWidth;
  readonly columns: number;
  private charsetName: CharsetName;
  private bytes: number[] = [];

  // Preview state
  private previewLines: string[] = [];
  private currentLine = "";
  /** Visible width consumed on the current line, in font-A columns. */
  private currentCols = 0;
  private alignment: Align = "left";
  private widthMul = 1;

  constructor(options: EscPosOptions = {}) {
    this.paperWidth = options.paperWidth === 58 ? 58 : 80;
    this.columns = PAPER_COLUMNS[this.paperWidth];
    this.charsetName = normalizeCharset(options.charset);
  }

  get charset(): CharsetName {
    return this.charsetName;
  }

  /** Characters per line at the current character width. */
  get lineWidth(): number {
    return Math.floor(this.columns / this.widthMul);
  }

  /** Appends raw bytes (not reflected in the preview). */
  raw(bytes: ArrayLike<number>): this {
    for (let i = 0; i < bytes.length; i++) this.bytes.push(bytes[i]! & 0xff);
    return this;
  }

  /** `ESC @` (reset) followed by the code page selection. */
  init(): this {
    this.raw([ESC, 0x40]);
    this.alignment = "left";
    this.widthMul = 1;
    return this.codePage(this.charsetName);
  }

  /** `ESC t n` — selects the character code table used for bytes ≥ 0x80. */
  codePage(charset: string): this {
    this.charsetName = normalizeCharset(charset);
    return this.raw([ESC, 0x74, CODE_PAGE_NUMBERS[this.charsetName]]);
  }

  /** `ESC a n` */
  align(align: Align): this {
    this.alignment = align;
    return this.raw([ESC, 0x61, align === "left" ? 0 : align === "center" ? 1 : 2]);
  }

  /** `ESC E n` */
  bold(on = true): this {
    return this.raw([ESC, 0x45, on ? 1 : 0]);
  }

  /** `ESC - n` (0 = off, 1 = thin, 2 = thick). */
  underline(mode: boolean | 0 | 1 | 2 = true): this {
    const n = mode === true ? 1 : mode === false ? 0 : mode;
    return this.raw([ESC, 0x2d, n]);
  }

  /** `GS ! n` — character width/height multipliers (1–8). */
  size(width = 1, height = 1): this {
    const w = Math.min(8, Math.max(1, Math.round(width)));
    const h = Math.min(8, Math.max(1, Math.round(height)));
    this.widthMul = w;
    return this.raw([GS, 0x21, ((w - 1) << 4) | (h - 1)]);
  }

  doubleSize(on = true): this {
    return on ? this.size(2, 2) : this.size(1, 1);
  }

  /**
   * Writes text without a line break. `preview` optionally overrides what the
   * plain-text preview shows (e.g. to keep columns aligned when mixing sizes).
   */
  text(s: string, preview?: string): this {
    const clean = s.replace(/\r\n?/g, "\n");
    if (preview !== undefined && !clean.includes("\n")) {
      this.raw(encodeText(clean, this.charsetName));
      this.currentLine += preview;
      this.currentCols += textWidth(preview) * this.widthMul;
      return this;
    }
    const parts = clean.split("\n");
    parts.forEach((part, i) => {
      if (i > 0) this.newline();
      if (!part) return;
      this.raw(encodeText(part, this.charsetName));
      this.currentLine += part;
      this.currentCols += textWidth(part) * this.widthMul;
    });
    return this;
  }

  /** Writes text followed by LF. */
  line(s = "", preview?: string): this {
    return this.text(s, preview).newline();
  }

  /** Writes text word-wrapped to the current line width, with an optional hanging indent. */
  wrapped(s: string, indent = ""): this {
    // Leading spaces on the first line are kept (wrapText collapses whitespace).
    const lead = /^ */.exec(s)![0];
    const first = this.lineWidth - lead.length;
    const rest = this.lineWidth - textWidth(indent);
    const [head = "", ...tail] = wrapText(s.slice(lead.length), Math.max(1, first));
    this.line(lead + head);
    const remaining = tail.join(" ");
    if (remaining) wrapText(remaining, Math.max(1, rest)).forEach((l) => this.line(indent + l));
    return this;
  }

  /** `ESC d n` — prints the buffer and feeds n lines. */
  feed(lines = 1): this {
    const n = Math.min(255, Math.max(0, Math.round(lines)));
    // With pending text, `ESC d n` prints that line and the first feed ends it.
    let blank = n;
    if (this.currentLine) {
      this.flushPreviewLine();
      blank = Math.max(0, n - 1);
    }
    this.raw([ESC, 0x64, n]);
    for (let i = 0; i < blank; i++) this.previewLines.push("");
    return this;
  }

  /** Full-width horizontal rule at the current character width. */
  rule(char = "-"): this {
    return this.line(char.repeat(this.lineWidth));
  }

  /**
   * Left text left-aligned and right text right-aligned on the same line.
   * The left part is truncated if both don't fit.
   */
  twoColumns(left: string, right: string, width = this.lineWidth): this {
    const rw = textWidth(right);
    const maxLeft = Math.max(0, width - rw - 1);
    const l = truncate(left, maxLeft);
    const gap = Math.max(1, width - textWidth(l) - rw);
    return this.line(l + " ".repeat(gap) + right);
  }

  /** `ESC B n t` — beeps n times for t × 50 ms (supported by most Epson-compatible printers). */
  beep(times = 2, duration = 3): this {
    const n = Math.min(9, Math.max(1, Math.round(times)));
    const t = Math.min(9, Math.max(1, Math.round(duration)));
    return this.raw([ESC, 0x42, n, t]);
  }

  /** `GS V 66 0` — feeds to the cutter position and performs a partial cut. */
  cut(): this {
    if (this.currentLine) this.newline();
    this.raw([GS, 0x56, 66, 0]);
    this.previewLines.push("✂" + "-".repeat(this.columns - 1));
    return this;
  }

  toBuffer(): Buffer {
    return Buffer.from(this.bytes);
  }

  toBase64(): string {
    return this.toBuffer().toString("base64");
  }

  /** Plain-text preview, approximating alignment at the paper's column count. */
  toText(): string {
    const lines = [...this.previewLines];
    if (this.currentLine) lines.push(this.renderPreviewLine());
    return lines.join("\n").replace(/\s+$/, "") + "\n";
  }

  private newline(): this {
    this.bytes.push(LF);
    this.flushPreviewLine();
    return this;
  }

  private flushPreviewLine(): void {
    this.previewLines.push(this.renderPreviewLine());
    this.currentLine = "";
    this.currentCols = 0;
  }

  private renderPreviewLine(): string {
    const free = Math.max(0, this.columns - this.currentCols);
    const pad =
      this.alignment === "center" ? Math.floor(free / 2) : this.alignment === "right" ? free : 0;
    return (" ".repeat(pad) + this.currentLine).replace(/\s+$/, "");
  }
}
