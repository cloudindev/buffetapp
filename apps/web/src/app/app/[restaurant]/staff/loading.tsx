import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("staff");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <div className="mb-6 pl-12 md:pl-0">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      </div>
      <div className="mb-6 flex gap-3">
        <Skeleton className="h-10 w-44 rounded-full" />
        <Skeleton className="h-10 w-56 rounded-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="surface-card flex flex-col gap-4 p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-12 rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="mt-2 h-5 w-24 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-16" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
