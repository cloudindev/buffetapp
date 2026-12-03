"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export default function TwoFactorPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "");
    setLoading(true);
    const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice: true });
    setLoading(false);
    if (error) return setError("Código incorrecto");
    router.push("/app");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl">Verificación en dos pasos</h1>
        <p className="mt-2 text-muted">Introduce el código de 6 dígitos de tu app de autenticación.</p>
      </div>
      <Field label="Código" htmlFor="code" error={error}>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus className="tabular text-center text-2xl tracking-[0.4em]" />
      </Field>
      <Button type="submit" size="lg" loading={loading}>
        Verificar
      </Button>
    </form>
  );
}
