"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

export default function RulesError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("admin.rules");
  const tc = useTranslations("admin.common");
  return <ErrorState title={t("error.title")} description={t("error.description")} action={<Button variant="secondary" onClick={reset}>{tc("retry")}</Button>} />;
}
