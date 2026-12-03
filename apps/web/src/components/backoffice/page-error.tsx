"use client";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/backoffice/page-header";

/** Shared body for backoffice `error.tsx` boundaries. */
export function PageError({ title, error, retry }: { title: string; error: unknown; retry: () => void }) {
  const t = useTranslations("admin.shell");
  const tc = useTranslations("admin.common");
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  return (
    <>
      <PageHeader title={title} />
      <ErrorState
        title={t("pageError.title")}
        description={digest ? t.rich("pageError.descriptionWithCode", { digest, code: (c) => <code className="font-mono">{c}</code> }) : t("pageError.description")}
        action={<Button variant="secondary" onClick={retry}><RotateCcw /> {tc("retry")}</Button>}
      />
    </>
  );
}
