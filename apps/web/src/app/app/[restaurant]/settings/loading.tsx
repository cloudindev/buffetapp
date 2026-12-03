import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function SettingsLoading() {
  const t = await getAdminT("settings");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <div className="mb-6 flex flex-col gap-2 pl-12 md:pl-0">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <div className="flex gap-2 overflow-hidden lg:flex-col">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10 w-28 shrink-0 lg:w-full" />)}
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40" />
          <Skeleton className="h-36" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}
