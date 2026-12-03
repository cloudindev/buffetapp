import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("holidays");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <Skeleton className="mb-2 h-10 w-44" />
      <Skeleton className="mb-6 h-4 w-full max-w-xl" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <div className="flex gap-2">
            <Skeleton className="h-10 w-52 rounded-full" />
            <Skeleton className="ml-auto h-10 w-44 rounded-full" />
            <Skeleton className="h-10 w-40 rounded-full" />
          </div>
          <div className="surface-card divide-y divide-border">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3">
                <Skeleton className="h-12 w-12" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-72 rounded-[14px]" />
          <Skeleton className="h-40 rounded-[14px]" />
        </div>
      </div>
    </div>
  );
}
