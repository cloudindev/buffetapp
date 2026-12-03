import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { can } from "@/lib/permissions";
import { buildReport, resolveRange } from "@/server/services/reports";
import { renderReportSummary } from "@/server/pdf/report-summary";
import { getAdminT } from "@/i18n/admin";
import { rangeLabel } from "../format";

/** GET ?preset=7d | ?preset=custom&from=YYYY-MM-DD&to=YYYY-MM-DD → A4 PDF summary of the reports. */
export async function GET(req: Request, { params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  if (!can(r.role, "reports.view")) return new Response((await getAdminT("reports"))("pdfForbidden"), { status: 403 });
  const url = new URL(req.url);
  const tz = r.restaurant.timezone;
  const t = await now();
  const { current, previous } = resolveRange({ preset: url.searchParams.get("preset"), from: url.searchParams.get("from"), to: url.searchParams.get("to") }, tz, t);
  const [report, prev] = await Promise.all([buildReport(r.rdb, r.restaurant.id, tz, current), buildReport(r.rdb, r.restaurant.id, tz, previous)]);
  const pdf = await renderReportSummary({
    restaurantName: r.restaurant.name,
    periodLabel: rangeLabel(current.from, current.to),
    previousLabel: rangeLabel(previous.from, previous.to),
    generatedLabel: new Intl.DateTimeFormat("es-ES", { timeZone: tz, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(t),
    report,
    previous: prev,
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="informe-${r.restaurant.slug}-${current.from}_${current.to}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
