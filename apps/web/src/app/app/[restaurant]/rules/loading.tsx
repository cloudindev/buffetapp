import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function RulesLoading() {
  const t = await getAdminT("rules");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <div className="mb-6 flex flex-col gap-2 pl-12 md:pl-0">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-64" />
          <Skeleton className="h-72" />
          <Skeleton className="h-40" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-52" />
          <Skeleton className="h-80" />
        </div>
      </div>
    </div>
  );
}
