import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("devices");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <div className="mb-6 pl-12 md:pl-0">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      </div>
      <Skeleton className="mb-6 h-10 w-52 rounded-full" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="surface-card flex flex-col gap-4 p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-xl" />
              <div className="flex-1">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="mt-2 h-4 w-24" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
