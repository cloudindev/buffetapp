"use client";
import { useTranslations } from "next-intl";
import { PageError } from "@/components/backoffice/page-error";

export default function BuffetMenusError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("admin.buffetMenus");
  return <PageError title={t("meta.title")} error={error} retry={reset} />;
}
