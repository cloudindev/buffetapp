"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Copy, Download, KeyRound, LogOut, MonitorSmartphone, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff, Smartphone, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { SaveIndicator, useAct, useAutosave } from "@/components/backoffice/use-act";
import { initials } from "@/lib/utils";
import { setInitialPassword, updateProfile } from "./actions";

type AuthErr = { code?: string; message?: string; status?: number } | null | undefined;

const AUTH_ERRORS: Record<string, string> = {
  INVALID_PASSWORD: "La contraseña no es correcta",
  INVALID_CODE: "Código incorrecto. Comprueba que la hora del móvil es correcta y usa el código actual.",
  SESSION_NOT_FRESH: "Por seguridad, cierra sesión y vuelve a entrar antes de cambiar esto.",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 8 caracteres",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga",
  TOTP_ALREADY_ENABLED: "La verificación en dos pasos ya está activada",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Tu cuenta no tiene contraseña",
};
const authMessage = (e: AuthErr, fallback: string) => (e?.code && AUTH_ERRORS[e.code]) || (e?.status === 429 ? "Demasiados intentos. Espera un minuto." : null) || fallback;

const PROVIDER_LABEL: Record<string, string> = { credential: "Email y contraseña", google: "Google" };

export function AccountForms({
  user,
  hasPassword,
  providers,
  twoFactorEnabled,
  role,
  roleLabel,
}: {
  user: { name: string; email: string; createdAt: string };
  hasPassword: boolean;
  providers: string[];
  twoFactorEnabled: boolean;
  role: "OWNER" | "ADMIN" | "MANAGER" | null;
  roleLabel: string | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfileCard user={user} providers={providers} roleLabel={roleLabel} />
        {hasPassword ? <PasswordCard /> : <SetPasswordCard />}
      </div>
      <TwoFactorCard enabled={twoFactorEnabled} hasPassword={hasPassword} privileged={role === "OWNER" || role === "ADMIN"} />
      <SessionsCard />
    </div>
  );
}

function ProfileCard({ user, providers, roleLabel }: { user: { name: string; email: string; createdAt: string }; providers: string[]; roleLabel: string | null }) {
  const [name, setName] = useState(user.name);
  const { status, schedule, flush } = useAutosave((n: string) => updateProfile({ name: n }));
  const invalid = name.trim().length < 2;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><UserRound className="size-4 text-accent" /> Perfil</CardTitle>
          <SaveIndicator status={status} />
        </div>
        <CardDescription>Tu nombre aparece en el registro de actividad y en el menú del panel.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-soft font-display text-xl text-accent">{initials(name || user.email)}</span>
          <div className="min-w-0">
            <div className="truncate font-medium">{name || "—"}</div>
            {roleLabel && <div className="truncate text-sm text-muted">{roleLabel}</div>}
          </div>
        </div>
        <Field label="Nombre" htmlFor="acc-name" error={invalid ? "El nombre debe tener al menos 2 caracteres" : undefined}>
          <Input
            id="acc-name"
            value={name}
            maxLength={80}
            autoComplete="name"
            aria-invalid={invalid}
            onChange={(e) => {
              setName(e.target.value);
              if (e.target.value.trim().length >= 2) schedule(e.target.value);
            }}
            onBlur={flush}
          />
        </Field>
        <Field label="Email" htmlFor="acc-email" hint="Para cambiar el email de acceso escribe a soporte@buffetapp.es.">
          <Input id="acc-email" value={user.email} readOnly disabled />
        </Field>
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <span>Accedes con:</span>
          {providers.length ? providers.map((p) => <Badge key={p}>{PROVIDER_LABEL[p] ?? p}</Badge>) : <Badge>Enlace por email</Badge>}
          <span className="ml-auto">Desde {new Date(user.createdAt).toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const [pending, start] = useTransition();
  const [revoke, setRevoke] = useState(true);
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const currentPassword = String(f.get("current"));
          const newPassword = String(f.get("new"));
          if (newPassword !== String(f.get("confirm"))) return setError("Las contraseñas nuevas no coinciden");
          if (newPassword.length < 8) return setError("La nueva contraseña debe tener al menos 8 caracteres");
          if (newPassword === currentPassword) return setError("La nueva contraseña debe ser distinta de la actual");
          setError(null);
          start(async () => {
            const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: revoke });
            if (error) return setError(authMessage(error, "No se pudo cambiar la contraseña"));
            form.reset();
            toast.success(revoke ? "Contraseña cambiada. Se han cerrado tus otras sesiones." : "Contraseña cambiada");
          });
        }}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-accent" /> Contraseña</CardTitle>
          <CardDescription>Usa al menos 8 caracteres. Mejor una frase que solo tú recuerdes.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="Contraseña actual" htmlFor="pw-current">
            <Input id="pw-current" name="current" type="password" autoComplete="current-password" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nueva contraseña" htmlFor="pw-new">
              <Input id="pw-new" name="new" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
            <Field label="Repite la nueva" htmlFor="pw-confirm">
              <Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
          </div>
          <SwitchField label="Cerrar sesión en los demás dispositivos" description="Recomendado si crees que alguien conoce tu contraseña." checked={revoke} onCheckedChange={setRevoke} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={pending}>Cambiar contraseña</Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function SetPasswordCard() {
  const { pending, act } = useAct();
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const newPassword = String(f.get("new"));
          if (newPassword !== String(f.get("confirm"))) return setError("Las contraseñas no coinciden");
          setError(null);
          act(setInitialPassword({ newPassword }), "Contraseña creada", () => form.reset());
        }}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-accent" /> Crear contraseña</CardTitle>
          <CardDescription>Ahora entras con Google o con un enlace por email. Crea una contraseña para poder entrar también con ella y activar la verificación en dos pasos.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Contraseña" htmlFor="sp-new">
            <Input id="sp-new" name="new" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label="Repítela" htmlFor="sp-confirm">
            <Input id="sp-confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={pending}>Crear contraseña</Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ───────────────────────────── Two-factor (TOTP) ─────────────────────────────

type Setup = { qr: string; secret: string; backupCodes: string[] };

function TwoFactorCard({ enabled, hasPassword, privileged }: { enabled: boolean; hasPassword: boolean; privileged: boolean }) {
  const [dialog, setDialog] = useState<null | "enable" | "disable" | "codes">(null);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-accent" /> Verificación en dos pasos (2FA)</CardTitle>
          {enabled ? <Badge variant="success"><ShieldCheck className="size-3" /> Activada</Badge> : <Badge variant="outline">Desactivada</Badge>}
        </div>
        <CardDescription>Además de la contraseña, al entrar te pediremos un código de 6 dígitos de una app como Google Authenticator, 1Password o Authy.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!enabled && privileged && (
          <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <p>
              <b className="text-text">Recomendado para tu rol.</b> <span className="text-muted">Como propietario o administrador puedes cambiar precios, ver la caja y gestionar la facturación. Activa la verificación en dos pasos para que nadie pueda entrar solo con tu contraseña.</span>
            </p>
          </div>
        )}
        {!hasPassword && !enabled && <p className="text-sm text-muted">Para activarla, primero crea una contraseña.</p>}
        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <>
              <Button variant="secondary" onClick={() => setDialog("codes")}><RefreshCw /> Nuevos códigos de respaldo</Button>
              <Button variant="danger" onClick={() => setDialog("disable")}><ShieldOff /> Desactivar</Button>
            </>
          ) : (
            <Button onClick={() => setDialog("enable")} disabled={!hasPassword}><Smartphone /> Activar verificación en dos pasos</Button>
          )}
        </div>
      </CardContent>
      {dialog === "enable" && <EnableDialog onClose={() => setDialog(null)} />}
      {dialog === "disable" && <DisableDialog onClose={() => setDialog(null)} />}
      {dialog === "codes" && <RegenerateCodesDialog onClose={() => setDialog(null)} />}
    </Card>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4">
      <div className="text-sm">
        <b>Códigos de respaldo.</b> <span className="text-muted">Guárdalos en un lugar seguro: cada uno sirve una vez si pierdes el móvil.</span>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-sm tabular sm:grid-cols-2" aria-label="Códigos de respaldo">
        {codes.map((c) => (
          <li key={c} className="rounded-md bg-surface-3 px-2 py-1 text-center">{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(text); toast.success("Códigos copiados"); }}>
          <Copy /> Copiar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([`BuffetApp · códigos de respaldo 2FA\n\n${text}\n`], { type: "text/plain" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "buffetapp-codigos-respaldo.txt";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download /> Descargar .txt
        </Button>
      </div>
    </div>
  );
}

function EnableDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const begin = (password: string) =>
    start(async () => {
      setError(null);
      const { data, error } = await authClient.twoFactor.enable({ password });
      if (error || !data || !("totpURI" in data) || !data.totpURI) return setError(authMessage(error, "No se pudo iniciar la activación"));
      const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 232, errorCorrectionLevel: "M", color: { dark: "#0B0B0E", light: "#F4F1EA" } });
      setSetup({ qr, secret: new URL(data.totpURI).searchParams.get("secret") ?? "", backupCodes: data.backupCodes ?? [] });
    });

  const verify = () =>
    start(async () => {
      setError(null);
      const { error } = await authClient.twoFactor.verifyTotp({ code });
      if (error) return setError(authMessage(error, "No se pudo verificar el código"));
      toast.success("Verificación en dos pasos activada");
      onClose();
      router.refresh();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-xl">
        {!setup ? (
          <form onSubmit={(e) => { e.preventDefault(); begin(String(new FormData(e.currentTarget).get("password"))); }}>
            <DialogHeader>
              <DialogTitle>Activar verificación en dos pasos</DialogTitle>
              <DialogDescription>Confirma tu contraseña para empezar. Necesitarás el móvil con una app de autenticación.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <Field label="Contraseña" htmlFor="tf-pass" error={error ?? undefined}>
                <Input id="tf-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" loading={pending}>Continuar</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); verify(); }}>
            <DialogHeader>
              <DialogTitle>Escanea el código QR</DialogTitle>
              <DialogDescription>Abre tu app de autenticación, añade una cuenta y escanea el código. Después escribe el código de 6 dígitos que aparece.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qr} alt="Código QR para la app de autenticación" width={200} height={200} className="size-[200px] shrink-0 rounded-xl" data-testid="totp-qr" />
                <div className="flex min-w-0 flex-col gap-3 text-sm">
                  <p className="text-muted">¿No puedes escanearlo? Introduce esta clave manualmente (tipo «basada en tiempo»):</p>
                  <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-2 pl-3">
                    <code className="min-w-0 flex-1 break-all font-mono text-xs" data-testid="totp-secret">{setup.secret}</code>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label="Copiar clave" onClick={() => { navigator.clipboard.writeText(setup.secret); toast.success("Clave copiada"); }}><Copy /></Button>
                  </div>
                  <Field label="Código de 6 dígitos" htmlFor="tf-code" error={error ?? undefined}>
                    <Input
                      id="tf-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="123456"
                      className="h-12 text-center font-mono text-xl tracking-[0.4em]"
                      autoFocus
                    />
                  </Field>
                </div>
              </div>
              {setup.backupCodes.length > 0 && <BackupCodes codes={setup.backupCodes} />}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" loading={pending} disabled={code.length !== 6}>Verificar y activar</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DisableDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const password = String(new FormData(e.currentTarget).get("password"));
            start(async () => {
              const { error } = await authClient.twoFactor.disable({ password });
              if (error) return setError(authMessage(error, "No se pudo desactivar"));
              toast.success("Verificación en dos pasos desactivada");
              onClose();
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Desactivar verificación en dos pasos</DialogTitle>
            <DialogDescription>Tu cuenta quedará protegida solo por la contraseña. Confírmala para continuar.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Contraseña" htmlFor="tfd-pass" error={error ?? undefined}>
              <Input id="tfd-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="danger" loading={pending}><ShieldOff /> Desactivar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegenerateCodesDialog({ onClose }: { onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const password = String(new FormData(e.currentTarget).get("password"));
            start(async () => {
              const { data, error } = await authClient.twoFactor.generateBackupCodes({ password });
              if (error || !data) return setError(authMessage(error, "No se pudieron generar los códigos"));
              setCodes(data.backupCodes);
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Nuevos códigos de respaldo</DialogTitle>
            <DialogDescription>{codes ? "Los códigos anteriores ya no funcionan." : "Se invalidarán los códigos anteriores. Confirma tu contraseña."}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {codes ? (
              <BackupCodes codes={codes} />
            ) : (
              <Field label="Contraseña" htmlFor="tfc-pass" error={error ?? undefined}>
                <Input id="tfc-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            {codes ? (
              <Button type="button" onClick={onClose}>Hecho</Button>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
                <Button type="submit" loading={pending}><RefreshCw /> Generar</Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Sessions ─────────────────────────────

function SessionsCard() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MonitorSmartphone className="size-4 text-accent" /> Sesiones</CardTitle>
        <CardDescription>¿Has entrado desde un ordenador compartido o has perdido el móvil? Cierra las demás sesiones.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          loading={pending}
          onClick={() =>
            start(async () => {
              const { error } = await authClient.revokeOtherSessions();
              if (error) return void toast.error(authMessage(error, "No se pudieron cerrar las sesiones"));
              toast.success("Se han cerrado las demás sesiones");
            })
          }
        >
          <MonitorSmartphone /> Cerrar las demás sesiones
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            start(async () => {
              await authClient.signOut();
              router.push("/login");
              router.refresh();
            })
          }
        >
          <LogOut /> Cerrar sesión
        </Button>
      </CardContent>
    </Card>
  );
}
