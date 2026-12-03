import { requireRestaurant } from "@/server/context";
import { Sidebar } from "@/components/backoffice/sidebar";
import { LiveAlerts } from "@/components/backoffice/live-alerts";
import { CommandPalette } from "@/components/backoffice/command-palette";
import { TrialBanner } from "@/components/backoffice/trial-banner";
import { AdminIntlProvider } from "@/components/backoffice/admin-intl";

export default async function RestaurantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  return (
    <AdminIntlProvider>
    <div className="flex min-h-dvh">
      <Sidebar
        current={{ slug: r.restaurant.slug, name: r.restaurant.name }}
        restaurants={r.restaurants}
        org={{ name: r.organization.name, plan: r.organization.plan }}
        orgs={r.memberships}
        user={r.user}
        role={r.role}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TrialBanner org={{ status: r.organization.subscriptionStatus, trialEndsAt: r.organization.trialEndsAt?.toISOString() ?? null }} canBill={r.role === "OWNER"} />
        <main className="flex-1 px-5 py-6 md:px-8 md:py-8">{children}</main>
      </div>
      <LiveAlerts restaurantId={r.restaurant.id} />
      <CommandPalette slug={r.restaurant.slug} restaurants={r.restaurants} />
    </div>
    </AdminIntlProvider>
  );
}
