import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/server/db";
import { parseSettings } from "@/lib/settings";
import { GuestShell } from "@/components/guest/guest-shell";
import { CodeJoin } from "@/components/guest/join-form";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await prisma.restaurant.findUnique({ where: { slug }, select: { name: true } });
  return { title: r?.name ?? "BuffetApp", robots: { index: false } };
}

/** buffetapp.es/{restaurantSlug}: guests type their table code ("C4") and the PIN. */
export default async function RestaurantEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) notFound();
  const r = await prisma.restaurant.findUnique({ where: { slug } });
  if (!r) notFound();
  const t = await getTranslations("guest");
  const settings = parseSettings(r.settings);
  return (
    <GuestShell restaurant={{ name: r.name, logoUrl: r.logoUrl }}>
      <div className="space-y-1">
        <h1 className="font-display text-3xl">{t("enterCode")}</h1>
        <p className="text-sm text-muted">{t("enterCodeHint")}</p>
      </div>
      {settings.allowCodeEntry ? <CodeJoin slug={slug} geoFence={r.geoFenceEnabled} /> : <p className="text-muted">{t("joinHint")}</p>}
      <p className="text-xs text-subtle">{t("nfcHint")}</p>
    </GuestShell>
  );
}
