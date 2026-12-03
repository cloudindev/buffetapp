"use client";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="No se pudieron cargar los ajustes" description="Comprueba tu conexión e inténtalo de nuevo." action={<Button variant="secondary" onClick={reset}>Reintentar</Button>} />;
}
