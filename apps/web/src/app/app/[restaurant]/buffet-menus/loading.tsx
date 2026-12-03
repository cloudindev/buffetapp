import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function BuffetMenusLoading() {
  const t = await getAdminT("buffetMenus");
  return (
    <div aria-busy="true" aria-label={t("page.loading")}>
      <div className="mb-6 flex flex-col gap-2 pl-12 md:pl-0">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <div className="mb-5 flex items-center justify-between">
        <Skeleton className="h-10 w-80 rounded-full" />
        <Skeleton className="h-10 w-36 rounded-full" />
      </div>
      <div className="flex flex-col gap-6">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[74px]" />
          ))}
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-12 w-80" />
          <Skeleton className="h-10 w-96 rounded-full" />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
              <Skeleton className="mt-4 h-96" />
            </div>
            <Skeleton className="h-[520px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
