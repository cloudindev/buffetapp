"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("admin.settings.error");
  const tc = useTranslations("admin.common");
  return <ErrorState title={t("title")} description={t("description")} action={<Button variant="secondary" onClick={reset}>{tc("retry")}</Button>} />;
}
