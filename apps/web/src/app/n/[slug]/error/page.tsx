import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/server/db";
import { GuestShell } from "@/components/guest/guest-shell";
import { Button } from "@/components/ui/button";

export const metadata = { title: "NFC", robots: { index: false } };

export default async function NfcErrorPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ reason?: string; table?: string }> }) {
  const { slug } = await params;
  const { reason, table } = await searchParams;
  const t = await getTranslations("guest");
  const r = await prisma.restaurant.findUnique({ where: { slug }, select: { name: true, logoUrl: true } });
  const msg = reason === "REPLAY" ? t("retryNfc") : reason === "NOT_OPEN" && table ? t("notOpen", { code: table }) : reason === "MAX_DEVICES" ? "Esta mesa ya tiene el máximo de dispositivos conectados. Pide ayuda al camarero." : reason === "IP_NOT_ALLOWED" ? "Conéctate al wifi del restaurante para unirte a la mesa." : t("invalidNfc");
  return (
    <GuestShell restaurant={r}>
      <div className="my-auto space-y-6" data-testid="nfc-error" data-reason={reason}>
        <p className="text-5xl">📶</p>
        <p className="text-lg">{msg}</p>
        <p className="text-xs text-subtle">{t("nfcHint")}</p>
        {r && <Button asChild variant="secondary" size="lg"><Link href={`/${slug}`}>{t("enterCode")}</Link></Button>}
      </div>
    </GuestShell>
  );
}
