/**
 * Tiny ESC/POS helpers for the agent itself: the `test-print` ticket and the
 * text preview of the fake printer. Real tickets are rendered by the server.
 */

/** Upper half (0x80–0xFF) of CP858 (PC850 with € at 0xD5). */
const CP858_HIGH =
  "ÇüéâäàåçêëèïîìÄÅ" +
  "ÉæÆôöòûùÿÖÜø£Ø×ƒ" +
  "áíóúñÑªº¿®¬½¼¡«»" +
  "░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐" +
  "└┴┬├─┼ãÃ╚╔╩╦╠═╬¤" +
  "ðÐÊËÈ€ÍÎÏ┘┌█▄¦Ì▀" +
  "ÓßÔÒõÕµþÞÚÛÙýÝ¯´" +
  "\u00AD±‗¾¶§÷¸°¨·¹³²■\u00A0";

const CP858_ENCODE = new Map<string, number>(Array.from(CP858_HIGH).map((ch, i) => [ch, 0x80 + i]));

export function encodeCp858(text: string): Buffer {
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (c === 0x0a || (c >= 0x20 && c < 0x7f)) out.push(c);
    else out.push(CP858_ENCODE.get(ch) ?? 0x3f);
  }
  return Buffer.from(out);
}

const ESC = 0x1b;
const GS = 0x1d;

export function buildTestTicket(opts: {
  host: string;
  port: number;
  paperWidth?: 58 | 80;
  date?: Date;
}): Buffer {
  const cols = opts.paperWidth === 58 ? 32 : 48;
  const parts: Buffer[] = [];
  const raw = (...b: number[]) => parts.push(Buffer.from(b));
  const line = (s = "") => parts.push(encodeCp858(s + "\n"));
  raw(ESC, 0x40); // init
  raw(ESC, 0x74, 19); // CP858
  raw(ESC, 0x61, 1); // center
  raw(ESC, 0x45, 1, GS, 0x21, 0x11); // bold, 2x2
  line("PRUEBA");
  raw(GS, 0x21, 0x00, ESC, 0x45, 0);
  line("BuffetApp Print Agent");
  line(`${opts.host}:${opts.port}`);
  line((opts.date ?? new Date()).toLocaleString("es-ES"));
  raw(ESC, 0x61, 0); // left
  line("-".repeat(cols));
  line("Acentos: á é í ó ú ü Ñ ñ");
  line("Signos: ¿? ¡! º ª 26,90 €");
  line("-".repeat(cols));
  line(`Papel ${opts.paperWidth ?? 80} mm (${cols} col)`);
  raw(ESC, 0x64, 3); // feed 3
  raw(GS, 0x56, 66, 0); // cut
  return Buffer.concat(parts);
}

/** Argument byte counts for common ESC commands (default 1). */
const ESC_ARGS: Record<number, number> = {
  0x40: 0, // @ init
  0x3c: 0, // < return home
  0x42: 2, // B beep n t
  0x70: 3, // p drawer pulse
  0x24: 2, // $ absolute position
  0x5c: 2, // \ relative position
  0x44: -1, // D tab stops, NUL-terminated
};

/** Argument byte counts for common GS commands (default 1). */
const GS_ARGS: Record<number, number> = {
  0x4c: 2, // L left margin
  0x57: 2, // W print area width
  0x24: 2, // $ vertical position
};

/**
 * Best-effort text rendering of an ESC/POS byte stream: strips commands,
 * decodes CP858/PC850 or CP1252 text depending on `ESC t n`, marks cuts.
 */
export function previewEscPos(data: Uint8Array): string {
  const cp1252 = new TextDecoder("windows-1252");
  let codePage = 19;
  let out = "";
  let i = 0;
  while (i < data.length) {
    const b = data[i]!;
    if (b === ESC) {
      const cmd = data[i + 1];
      if (cmd === undefined) break;
      if (cmd === 0x74) codePage = data[i + 2] ?? codePage;
      const n = ESC_ARGS[cmd] ?? 1;
      if (n === -1) {
        i += 2;
        while (i < data.length && data[i] !== 0) i++;
        i++;
      } else i += 2 + n;
      continue;
    }
    if (b === GS) {
      const cmd = data[i + 1];
      if (cmd === undefined) break;
      if (cmd === 0x56) {
        // GS V m [n]
        const m = data[i + 2] ?? 0;
        i += m >= 65 ? 4 : 3;
        out += "\n--------- corte ---------\n";
        continue;
      }
      if (cmd === 0x28) {
        // GS ( fn pL pH data
        const len = (data[i + 3] ?? 0) + (data[i + 4] ?? 0) * 256;
        i += 5 + len;
        continue;
      }
      if (cmd === 0x76 && data[i + 2] === 0x30) {
        // GS v 0 m xL xH yL yH raster
        const x = (data[i + 4] ?? 0) + (data[i + 5] ?? 0) * 256;
        const y = (data[i + 6] ?? 0) + (data[i + 7] ?? 0) * 256;
        i += 8 + x * y;
        out += "[imagen]\n";
        continue;
      }
      i += 2 + (GS_ARGS[cmd] ?? 1);
      continue;
    }
    if (b === 0x0a) out += "\n";
    else if (b >= 0x20 && b < 0x7f) out += String.fromCharCode(b);
    else if (b >= 0x80) {
      if (codePage === 16) out += cp1252.decode(Uint8Array.of(b));
      else if (codePage === 2 && b === 0xd5) out += "ı";
      else out += CP858_HIGH[b - 0x80] ?? "?";
    }
    i++;
  }
  return out;
}
