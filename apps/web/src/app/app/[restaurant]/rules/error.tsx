"use client";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

export default function RulesError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="No se pudieron cargar las reglas" description="Comprueba tu conexión e inténtalo de nuevo." action={<Button variant="secondary" onClick={reset}>Reintentar</Button>} />;
}
