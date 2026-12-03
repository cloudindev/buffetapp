/**
 * Ticket templates. Pure functions: data in, `{ escpos (base64), text }` out.
 * `text` is a plain-text preview of a single copy.
 */
import { EscPos, textWidth, wrapText, normalizeCharset, type PaperWidth } from "./escpos";

export interface RenderedTicket {
  /** ESC/POS bytes, base64-encoded (all copies included). */
  escpos: string;
  /** Plain-text preview of one copy. */
  text: string;
}

export interface TicketPrinterSettings {
  paperWidth: 58 | 80;
  charset: string;
  copies: number;
  cutPaper: boolean;
  beep: boolean;
  largeNumbers: boolean;
}

export interface Guests {
  adults: number;
  children: number;
  infants: number;
}

export interface KitchenTicketItem {
  number: number | null;
  name: string;
  qty: number;
  note?: string | null;
}

export interface KitchenTicketData {
  restaurantName: string;
  tableCode: string;
  roundNumber: number;
  sentAt: Date;
  timezone: string;
  guests: Guests;
  menuName: string;
  openedByName?: string | null;
  stationName?: string | null;
  shortCode: string;
  items: KitchenTicketItem[];
  reprint?: boolean;
}

export interface BillLine {
  label: string;
  qty: number;
  /** Line total in cents (VAT included). */
  amountCents: number;
}

export interface BillDiscount {
  label: string;
  /** Positive amount in cents that is subtracted from the subtotal. */
  amountCents: number;
}

export interface BillVatRow {
  ratePct: number;
  baseCents: number;
  taxCents: number;
}

export interface BillTicketData {
  restaurantName: string;
  legalName?: string | null;
  taxId?: string | null;
  address?: string | null;
  tableCode: string;
  printedAt: Date;
  timezone: string;
  guests?: Guests | null;
  lines: BillLine[];
  /** Defaults to the sum of `lines`. */
  subtotalCents?: number;
  discounts?: BillDiscount[];
  /** Defaults to subtotal − discounts. */
  totalCents?: number;
  /** VAT-included breakdown. If omitted, a single row at `vatRatePct` is derived from the total. */
  vat?: BillVatRow[];
  /** Default 10 (Spanish hospitality rate). */
  vatRatePct?: number;
  shortCode?: string | null;
  thanksMessage?: string | null;
  reprint?: boolean;
}

// ───────────────────────────── Formatting helpers ─────────────────────────────

/** Formats cents as Spanish currency: 2690 → "26,90 €", 123450 → "1.234,50 €". */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const euros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (abs % 100).toString().padStart(2, "0");
  return `${sign}${euros},${dec} €`;
}

function formatRate(pct: number): string {
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1).replace(".", ",")}%`;
}

/** Local time "HH:mm" in the given IANA timezone. */
export function formatTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).format(date);
}

/** Local "dd/mm/yyyy HH:mm" in the given IANA timezone. */
export function formatDateTime(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).formatToParts(date);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/** "2 ad · 1 niño · 1 bebé" (zero children/infants omitted). */
export function formatGuests(g: Guests): string {
  const parts = [`${g.adults} ad`];
  if (g.children > 0) parts.push(`${g.children} ${g.children === 1 ? "niño" : "niños"}`);
  if (g.infants > 0) parts.push(`${g.infants} ${g.infants === 1 ? "bebé" : "bebés"}`);
  return parts.join(" · ");
}

function paper(width: number): PaperWidth {
  return width === 58 ? 58 : 80;
}

function copiesOf(n: number): number {
  return Math.min(10, Math.max(1, Math.floor(Number.isFinite(n) ? n : 1)));
}

/**
 * Renders `copies` copies into one byte stream (cut — or a blank gap when the
 * printer has no cutter — between them) and a single-copy text preview.
 */
function render(
  printer: Pick<TicketPrinterSettings, "paperWidth" | "charset" | "copies" | "cutPaper" | "beep">,
  body: (b: EscPos) => void,
): RenderedTicket {
  const opts = { paperWidth: paper(printer.paperWidth), charset: printer.charset };
  const b = new EscPos(opts);
  const copies = copiesOf(printer.copies);
  for (let i = 0; i < copies; i++) {
    b.init();
    if (i === 0 && printer.beep) b.beep(2, 3);
    body(b);
    if (printer.cutPaper) b.feed(1).cut();
    else b.feed(5);
  }
  const preview = new EscPos(opts).init();
  body(preview);
  return { escpos: b.toBase64(), text: preview.toText() };
}

/** Left label (wrapped) with a right-aligned amount on its first line. */
function labelAmount(b: EscPos, label: string, amount: string, indent = "   "): void {
  const width = b.lineWidth;
  const leftWidth = Math.max(8, width - textWidth(amount) - 1);
  const lines = wrapText(label, leftWidth);
  b.twoColumns(lines[0] ?? "", amount);
  for (const extra of lines.slice(1)) {
    for (const l of wrapText(extra, width - indent.length)) b.line(indent + l);
  }
}

// ───────────────────────────── Kitchen ticket ─────────────────────────────

export function kitchenTicket(
  data: KitchenTicketData,
  printer: TicketPrinterSettings,
): RenderedTicket {
  return render(printer, (b) => {
    if (data.reprint) {
      b.align("center").bold(true).size(1, 2).line("*** REIMPRESIÓN ***").size(1, 1).bold(false);
    }
    b.align("center").bold(true).wrapped(data.restaurantName).bold(false);
    b.bold(true).size(2, 2).wrapped(`MESA ${data.tableCode}`).bold(false).size(1, 1);
    b.align("left").size(1, 2).bold(true);
    b.twoColumns(`Ronda ${data.roundNumber}`, formatTime(data.sentAt, data.timezone));
    b.bold(false).size(1, 1);
    b.line(formatGuests(data.guests));
    if (data.menuName) b.wrapped(`Menú: ${data.menuName}`, "  ");
    if (data.openedByName) b.wrapped(`Abrió: ${data.openedByName}`, "  ");
    if (data.stationName) b.wrapped(`Estación: ${data.stationName}`, "  ");
    b.rule("=");

    let units = 0;
    for (const item of data.items) {
      units += item.qty;
      const prefix = item.number != null ? `${item.qty} x ${item.number}` : `${item.qty} x`;
      const gap = item.number != null ? "  " : " ";
      if (printer.largeNumbers) {
        // Quantity + dish number at 2×2, name at double height.
        const prefixCols = textWidth(prefix) * 2;
        const nameWidth = b.columns - prefixCols - gap.length;
        b.bold(true).size(2, 2).text(prefix).size(1, 2);
        if (nameWidth >= 8) {
          const lines = wrapText(item.name, nameWidth);
          b.line(gap + (lines[0] ?? ""));
          const bytesIndent = " ".repeat(prefixCols + gap.length);
          const previewIndent = " ".repeat(textWidth(prefix) + gap.length);
          for (const l of lines.slice(1)) b.line(bytesIndent + l, previewIndent + l);
        } else {
          b.line();
          b.wrapped("    " + item.name, "    ");
        }
        b.size(1, 1).bold(false);
      } else {
        const indent = " ".repeat(textWidth(prefix) + gap.length);
        const lines = wrapText(item.name, b.columns - indent.length);
        b.bold(true)
          .text(prefix)
          .bold(false)
          .line(gap + (lines[0] ?? ""));
        for (const l of lines.slice(1)) b.line(indent + l);
      }
      if (item.note && item.note.trim()) {
        b.bold(true).wrapped(`  > ${item.note.trim()}`, "    ").bold(false);
      }
    }

    b.rule("=");
    b.twoColumns(`${units} ${units === 1 ? "ud." : "uds."}`, `#${data.shortCode}`);
    if (data.reprint) b.align("center").line("*** REIMPRESIÓN ***").align("left");
  });
}

// ───────────────────────────── Pre-bill ─────────────────────────────

/** Pre-bill ("pre-cuenta"). NOT a fiscal invoice. */
export function billTicket(data: BillTicketData, printer: TicketPrinterSettings): RenderedTicket {
  const subtotal = data.subtotalCents ?? data.lines.reduce((s, l) => s + l.amountCents, 0);
  const discounts = data.discounts ?? [];
  const total =
    data.totalCents ?? subtotal - discounts.reduce((s, d) => s + Math.abs(d.amountCents), 0);
  const vat: BillVatRow[] =
    data.vat ??
    (() => {
      const rate = data.vatRatePct ?? 10;
      const base = Math.round(total / (1 + rate / 100));
      return [{ ratePct: rate, baseCents: base, taxCents: total - base }];
    })();

  return render(printer, (b) => {
    if (data.reprint) b.align("center").bold(true).line("*** COPIA ***").bold(false);
    b.align("center").bold(true).size(1, 2).wrapped(data.restaurantName).size(1, 1).bold(false);
    if (data.legalName) b.wrapped(data.legalName);
    if (data.taxId) b.line(`NIF: ${data.taxId}`);
    if (data.address) b.wrapped(data.address);
    b.feed(1);
    b.bold(true).size(2, 2).line("PRE-CUENTA").size(1, 1).bold(false);
    b.align("left");
    b.twoColumns(`Mesa ${data.tableCode}`, formatDateTime(data.printedAt, data.timezone));
    if (data.guests) b.line(`Comensales: ${formatGuests(data.guests)}`);
    b.rule();

    for (const line of data.lines) {
      labelAmount(b, `${line.qty} x ${line.label}`, formatCents(line.amountCents));
    }
    b.rule();
    b.twoColumns("Subtotal", formatCents(subtotal));
    for (const d of discounts) labelAmount(b, d.label, formatCents(-Math.abs(d.amountCents)));
    b.bold(true).size(1, 2).twoColumns("TOTAL", formatCents(total)).size(1, 1).bold(false);
    b.feed(1);
    b.line("IVA incluido:");
    for (const row of vat) {
      b.twoColumns(
        `  ${formatRate(row.ratePct)} s/ ${formatCents(row.baseCents)}`,
        formatCents(row.taxCents),
      );
    }
    b.rule();
    b.align("center").bold(true).line("Documento no válido como factura").bold(false);
    b.wrapped(data.thanksMessage?.trim() || "¡Gracias por su visita!");
    if (data.shortCode) b.line(`Ref. ${data.shortCode}`);
    b.align("left");
  });
}

// ───────────────────────────── Test ticket ─────────────────────────────

export function testTicket(
  printerName: string,
  restaurantName: string,
  paperWidth: 58 | 80,
  charset: string,
): RenderedTicket {
  const cs = normalizeCharset(charset);
  return render({ paperWidth, charset: cs, copies: 1, cutPaper: true, beep: false }, (b) => {
    b.align("center").bold(true).size(2, 2).line("PRUEBA").size(1, 2).line("de impresión");
    b.size(1, 1).bold(false).wrapped(restaurantName).wrapped(printerName);
    b.align("left").rule("=");
    b.line(`Papel: ${b.paperWidth} mm (${b.columns} columnas)`);
    b.line(`Juego de caracteres: ${cs}`);
    b.rule();
    b.line("Acentos: á é í ó ú ü");
    b.line("Mayúsculas: Á É Í Ó Ú Ü Ñ");
    b.line("Eñe: ñandú, España, año");
    b.line("Signos: ¿Qué tal? ¡Hola! º ª");
    b.twoColumns("Precio:", formatCents(2690));
    b.rule();
    b.line("Regla 58 mm (32 col):");
    b.line("12345678901234567890123456789012");
    b.line("Regla 80 mm (48 col):");
    b.line("123456789012345678901234567890123456789012345678");
    b.line("(Si la regla de 48 se parte en dos líneas, el");
    b.line(" papel es de 58 mm.)");
    b.rule();
    b.size(1, 1).line("Tamaño normal");
    b.bold(true).line("Negrita").bold(false);
    b.underline(true).line("Subrayado").underline(false);
    b.size(1, 2).line("Doble alto");
    b.size(2, 1).line("Doble ancho");
    b.size(2, 2).line("Doble 2x2");
    b.size(1, 1).rule();
    b.twoColumns("Izquierda", "Derecha");
    b.align("center").line("Centrado").align("right").line("Derecha").align("left");
  });
}
