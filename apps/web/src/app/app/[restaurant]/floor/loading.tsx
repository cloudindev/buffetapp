import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("floor");
  return (
    <div aria-busy="true" aria-label={t("loadingAria")}>
      <div className="mb-6 pl-12 md:pl-0">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      </div>
      <div className="mb-4 flex gap-3">
        <Skeleton className="h-10 w-60 rounded-full" />
        <Skeleton className="h-10 w-48 rounded-full" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-[520px] rounded-2xl" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    </div>
  );
}
