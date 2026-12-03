import { redirect, notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/server/db";
import { getDevice, getGuest } from "@/server/context";
import { getActiveSessionForTable } from "@/server/services/sessions";
import { GuestShell } from "@/components/guest/guest-shell";
import { AutoRefresh, QrJoin } from "@/components/guest/join-form";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getTranslations("guest");
  return { title: t("joinPageTitle"), robots: { index: false } };
}

export default async function TableQrPage({ params }: { params: Promise<{ qrToken: string }> }) {
  const { qrToken } = await params;
  const t = await getTranslations("guest");
  const table = await prisma.table.findUnique({ where: { qrToken }, include: { restaurant: true } });
  if (!table || !table.active) notFound();
  // A paired staff tablet scanning with the browser goes to the staff app instead.
  const device = await getDevice();
  if (device?.type === "STAFF" && device.restaurantId === table.restaurantId) redirect("/staff");
  const session = await getActiveSessionForTable(table.id);
  const guest = await getGuest();
  if (session && guest && guest.sessionId === session.id && !guest.revokedAt) redirect(`/s/${session.id}`);
  const r = { name: table.restaurant.name, logoUrl: table.restaurant.logoUrl };
  if (!session || session.status !== "OPEN") {
    return (
      <GuestShell restaurant={r}>
        <AutoRefresh />
        <div className="my-auto space-y-4" data-testid="table-not-open">
          <p className="font-display text-6xl">{table.code}</p>
          <p className="text-lg text-muted">{session?.status === "BILL_REQUESTED" ? t("payAtCashier") : t("notOpen", { code: table.code })}</p>
        </div>
      </GuestShell>
    );
  }
  return (
    <GuestShell restaurant={r}>
      <div className="space-y-1">
        <p className="font-display text-5xl">{table.code}</p>
        <h1 className="text-xl font-medium">{t("joinTitle")}</h1>
        <p className="text-sm text-muted">{t("joinHint")}</p>
      </div>
      <QrJoin qrToken={qrToken} geoFence={table.restaurant.geoFenceEnabled} />
    </GuestShell>
  );
}
