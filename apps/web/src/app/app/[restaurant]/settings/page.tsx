import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { LOCALES, type Locale } from "@/i18n/config";
import { getAdminT } from "@/i18n/admin";
import { SettingsTabs } from "./settings-tabs";
import { TAB_IDS, type OpeningHours, type RestaurantData, type TabId } from "./shared";

export async function generateMetadata() {
  const t = await getAdminT("settings");
  return { title: t("meta.title") };
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function parseHours(json: unknown): OpeningHours {
  const src = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const ok = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "string" && /^\d{2}:\d{2}$/.test(x));
  return Object.fromEntries(DAYS.map((d) => [d, Array.isArray(src[d]) ? (src[d] as unknown[]).filter(ok) : []])) as OpeningHours;
}

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ restaurant: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ restaurant: slug }, { tab }] = await Promise.all([params, searchParams]);
  const [r, t] = await Promise.all([requireRestaurant(slug), getAdminT("settings")]);
  const x = r.restaurant;
  const data: RestaurantData = {
    id: x.id,
    slug: x.slug,
    name: x.name,
    address: x.address ?? "",
    logoUrl: x.logoUrl,
    coverUrl: x.coverUrl,
    brandColor: x.brandColor,
    openingHours: parseHours(x.openingHours),
    vatRate: x.vatRate,
    currency: x.currency,
    locales: x.locales.filter((l): l is Locale => (LOCALES as readonly string[]).includes(l)),
    geoFenceEnabled: x.geoFenceEnabled,
    geoFenceRadiusM: x.geoFenceRadiusM,
    lat: x.lat,
    lng: x.lng,
    allowedPublicIps: x.allowedPublicIps,
    settings: r.settings,
  };
  const initialTab: TabId = (TAB_IDS as readonly string[]).includes(tab ?? "") ? (tab as TabId) : "brand";
  return (
    <>
      <PageHeader title={t("header.title")} description={t("header.description")} />
      <SettingsTabs restaurant={data} initialTab={initialTab} canDelete={r.role === "OWNER" || r.role === "ADMIN"} />
    </>
  );
}
