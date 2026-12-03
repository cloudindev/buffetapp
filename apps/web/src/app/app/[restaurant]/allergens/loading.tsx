import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("allergens");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <Skeleton className="mb-2 h-10 w-48" />
      <Skeleton className="mb-6 h-4 w-full max-w-xl" />
      <div className="mb-4 flex gap-2">
        <Skeleton className="h-10 w-64 rounded-full" />
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="ml-auto h-10 w-44 rounded-full" />
      </div>
      <div className="surface-card overflow-hidden">
        <Skeleton className="h-28 rounded-none" />
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-t border-border px-4 py-2.5">
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-4 w-48" />
            <div className="ml-auto flex gap-3">
              {Array.from({ length: 14 }, (_, j) => (
                <Skeleton key={j} className="size-5 rounded-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
