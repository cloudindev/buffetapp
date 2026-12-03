import { requireRestaurant } from "@/server/context";
import { renderQrSheet, type QrFormat } from "@/server/pdf/qr-sheet";

export async function GET(req: Request, { params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const url = new URL(req.url);
  const format = (["a4", "a6", "5x5"].includes(url.searchParams.get("format") ?? "") ? url.searchParams.get("format") : "a4") as QrFormat;
  const ids = url.searchParams.get("ids")?.split(",").filter(Boolean);
  const tables = await r.rdb.table.findMany({ where: { active: true, ...(ids?.length ? { id: { in: ids } } : {}) }, orderBy: [{ prefix: "asc" }, { number: "asc" }] });
  const pdf = await renderQrSheet({ tables, format, restaurantName: r.restaurant.name, logoUrl: r.restaurant.logoUrl });
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="qr-mesas-${r.restaurant.slug}-${format}.pdf"` },
  });
}
