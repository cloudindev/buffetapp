"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, KeyRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GoogleButton } from "../google-button";

export function LoginForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email: String(f.get("email")), password: String(f.get("password")) });
    setLoading(false);
    if (error) return setError(error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD" ? "Email o contraseña incorrectos" : error.message ?? "No se pudo entrar");
    router.push(next);
    router.refresh();
  }

  async function onMagic(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const { error } = await authClient.signIn.magicLink({ email: String(f.get("email")), callbackURL: next });
    setLoading(false);
    if (error) return setError(error.message ?? "No se pudo enviar el enlace");
    setSent(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl">Bienvenido de nuevo</h1>
        <p className="mt-2 text-muted">Entra en el panel de tu restaurante.</p>
      </div>
      {googleEnabled && <GoogleButton next={next} />}
      <Tabs defaultValue="password">
        <TabsList className="w-full">
          <TabsTrigger value="password" className="flex-1">
            <KeyRound className="mr-1.5 inline size-4" /> Contraseña
          </TabsTrigger>
          <TabsTrigger value="magic" className="flex-1">
            <Mail className="mr-1.5 inline size-4" /> Enlace por email
          </TabsTrigger>
        </TabsList>
        <TabsContent value="password">
          <form onSubmit={onPassword} className="flex flex-col gap-4">
            <Field label="Email" htmlFor="email">
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Contraseña" htmlFor="password">
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </Field>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button type="submit" size="lg" loading={loading}>
              Entrar
            </Button>
          </form>
        </TabsContent>
        <TabsContent value="magic">
          {sent ? (
            <p role="status" className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success">
              Te hemos enviado un enlace de acceso. Revisa tu correo (caduca en 15 minutos).
            </p>
          ) : (
            <form onSubmit={onMagic} className="flex flex-col gap-4">
              <Field label="Email" htmlFor="m-email">
                <Input id="m-email" name="email" type="email" autoComplete="email" required />
              </Field>
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <Button type="submit" size="lg" loading={loading}>
                Enviarme un enlace
              </Button>
            </form>
          )}
        </TabsContent>
      </Tabs>
      <p className="text-sm text-muted">
        ¿Aún no tienes cuenta?{" "}
        <Link href="/signup" className="text-accent hover:underline">
          Prueba gratis 14 días
        </Link>
      </p>
    </div>
  );
}
