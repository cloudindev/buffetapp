import type { RestaurantSettings } from "@/lib/settings";
import type { Locale } from "@/i18n/config";

export const TAB_IDS = ["brand", "hours", "fiscal", "locales", "operation", "security", "integrations", "danger"] as const;
export type TabId = (typeof TAB_IDS)[number];

export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type OpeningHours = Record<Day, [string, string][]>;

export type RestaurantData = {
  id: string;
  slug: string;
  name: string;
  address: string;
  logoUrl: string | null;
  coverUrl: string | null;
  brandColor: string | null;
  openingHours: OpeningHours;
  vatRate: number;
  currency: string;
  locales: Locale[];
  geoFenceEnabled: boolean;
  geoFenceRadiusM: number;
  lat: number | null;
  lng: number | null;
  allowedPublicIps: string[];
  settings: RestaurantSettings;
};

/** Section wrapper used by every tab: title, description and the autosave indicator. */
export function Section({ title, description, aside, children }: { title: string; description?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
