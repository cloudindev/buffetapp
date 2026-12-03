import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("account");
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label={t("loading")}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="surface-card flex flex-col gap-4 p-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ))}
      </div>
      <div className="surface-card flex flex-col gap-4 p-5">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-10 w-40 rounded-full" />
      </div>
    </div>
  );
}
