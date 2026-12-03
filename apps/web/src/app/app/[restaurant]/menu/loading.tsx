import { Skeleton } from "@/components/ui/skeleton";
import { getMenuT } from "./menu-t";

export default async function Loading() {
  const t = await getMenuT();
  return (
    <div aria-busy="true" aria-label={t("page.loading")}>
      <Skeleton className="mb-2 h-10 w-40" />
      <Skeleton className="mb-6 h-4 w-full max-w-xl" />
      <div className="mb-5 flex flex-wrap gap-2">
        <Skeleton className="h-10 w-72 rounded-full" />
        <Skeleton className="h-10 w-80 rounded-full" />
        <Skeleton className="ml-auto h-10 w-32 rounded-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Skeleton className="h-[28rem] rounded-[14px]" />
        <div className="flex flex-col gap-6">
          {[0, 1].map((s) => (
            <div key={s} className="flex flex-col gap-2">
              <Skeleton className="h-8 w-56" />
              <div className="surface-card divide-y divide-border">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2">
                    <Skeleton className="aspect-[4/3] w-14 rounded-lg" />
                    <Skeleton className="h-4 w-8" />
                    <div className="flex flex-1 flex-col gap-1.5">
                      <Skeleton className="h-3.5 w-1/3" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                    <Skeleton className="h-9 w-28 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
