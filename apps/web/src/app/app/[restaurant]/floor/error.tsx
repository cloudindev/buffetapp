"use client";
import { PageError } from "@/components/backoffice/page-error";

export default function ErrorPage({ error, reset, retry }: { error: Error & { digest?: string }; reset: () => void; retry?: () => void }) {
  return <PageError title="Plano de sala" error={error} retry={retry ?? reset} />;
}
