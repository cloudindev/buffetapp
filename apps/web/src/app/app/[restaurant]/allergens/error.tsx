"use client";
import { useTranslations } from "next-intl";
import { PageError } from "@/components/backoffice/page-error";

export default function ErrorPage({ error, reset, retry }: { error: Error & { digest?: string }; reset: () => void; retry?: () => void }) {
  const t = useTranslations("admin.allergens");
  return <PageError title={t("meta.title")} error={error} retry={retry ?? reset} />;
}
