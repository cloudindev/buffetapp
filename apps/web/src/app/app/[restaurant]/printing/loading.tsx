import { Skeleton } from "@/components/ui/skeleton";
import { getAdminT } from "@/i18n/admin";

export default async function Loading() {
  const t = await getAdminT("printing");
  return (
    <div aria-busy="true" aria-label={t("loading")}>
      <div className="mb-6 pl-12 md:pl-0">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      </div>
      <Skeleton className="mb-6 h-11 w-full max-w-lg rounded-full" />
      <Skeleton className="mb-3 h-6 w-40" />
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
      <Skeleton className="mb-3 h-6 w-40" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-52 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
