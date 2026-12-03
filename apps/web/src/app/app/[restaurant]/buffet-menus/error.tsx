"use client";
import { PageError } from "@/components/backoffice/page-error";

export default function BuffetMenusError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PageError title="Menús de buffet" error={error} retry={reset} />;
}
