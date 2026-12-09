import { BrandMark, PoweredBy } from "@/components/brand";

/** Branded centered layout for guest entry screens. */
export function GuestShell({ restaurant, children }: { restaurant: { name: string; logoUrl: string | null } | null; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-6 py-10">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center gap-8 text-center">
        {restaurant?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={restaurant.logoUrl} alt={restaurant.name} className="h-16 w-auto rounded-2xl object-contain" />
        ) : restaurant ? (
          <p className="font-display text-2xl">{restaurant.name}</p>
        ) : (
          <BrandMark />
        )}
        {children}
      </div>
      <PoweredBy />
    </main>
  );
}
