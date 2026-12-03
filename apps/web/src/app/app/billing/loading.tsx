import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("billing");
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label={t("loading")}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-20" />
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Skeleton className="h-72 rounded-[14px]" />
        <Skeleton className="h-72 rounded-[14px]" />
      </div>
      <Skeleton className="h-7 w-32" />
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-96 rounded-[14px]" />
        ))}
      </div>
    </div>
  );
}
