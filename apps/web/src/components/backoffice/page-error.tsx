"use client";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/backoffice/page-header";

/** Shared body for backoffice `error.tsx` boundaries. */
export function PageError({ title, error, retry }: { title: string; error: unknown; retry: () => void }) {
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  return (
    <>
      <PageHeader title={title} />
      <ErrorState
        title="No hemos podido cargar esta página"
        description={<>Puede ser un problema de conexión con el servidor. Vuelve a intentarlo; si persiste, contacta con soporte{digest ? <> indicando el código <code className="font-mono">{digest}</code></> : null}.</>}
        action={<Button variant="secondary" onClick={retry}><RotateCcw /> Reintentar</Button>}
      />
    </>
  );
}
