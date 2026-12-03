import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("newRestaurant");
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6" aria-busy aria-label={t("loading")}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-full" />
      </div>
      <Skeleton className="h-[74px]" />
      <div className="surface-card flex flex-col gap-5 p-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10" />
          </div>
        ))}
        <Skeleton className="h-24" />
        <Skeleton className="h-12 rounded-full" />
      </div>
    </div>
  );
}
