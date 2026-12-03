import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/server/db";
import { getGuest } from "@/server/context";
import { sessionState } from "@/server/services/sessions";
import { getGuestCatalog } from "@/server/services/catalog";
import { GuestApp } from "@/components/guest/guest-app";
import { GuestShell } from "@/components/guest/guest-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carta", robots: { index: false } };

export default async function GuestSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const t = await getTranslations("guest");
  const guest = await getGuest();
  // Tables merged by the waiter move devices to the surviving session.
  if (guest && guest.sessionId !== sessionId) redirect(`/s/${guest.sessionId}`);
  const session = guest ? await prisma.tableSession.findUnique({ where: { id: sessionId }, include: { restaurant: true } }) : null;
  if (!guest || !session) {
    return (
      <GuestShell restaurant={null}>
        <div className="my-auto space-y-3" data-testid="not-joined">
          <p className="text-5xl">🔒</p>
          <p className="text-lg">{t("joinHint")}</p>
        </div>
      </GuestShell>
    );
  }
  const locale = await getLocale();
  const [state, catalog] = await Promise.all([sessionState(sessionId, { viewerDeviceId: guest.revokedAt ? null : guest.id }), getGuestCatalog(session.restaurantId, session.menuId, locale)]);
  const me = guest.revokedAt ? null : { id: guest.id, kind: "GUEST" as const, emoji: guest.emoji, nickname: guest.nickname };
  return <GuestApp sessionId={sessionId} restaurantId={session.restaurantId} mode="mobile" locales={session.restaurant.locales} initialState={{ ...state, me }} initialCatalog={catalog} />;
}
