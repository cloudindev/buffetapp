/** All amounts are integer cents. */
export function formatMoney(cents: number, currency = "EUR", locale = "es-ES") {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}
/** "+2,50 €" */
export function formatSupplement(cents: number, currency = "EUR", locale = "es-ES") {
  return `+${formatMoney(cents, currency, locale)}`;
}
/** Parses "18,90" / "18.90" / "18" → 1890 */
export function parseMoney(input: string | number): number {
  if (typeof input === "number") return Math.round(input * 100);
  const s = input.trim().replace(/\s|€/g, "").replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${input}`);
  return Math.round(n * 100);
}
export function centsToInput(cents: number | null | undefined) {
  if (cents == null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}
