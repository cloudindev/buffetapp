"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { Copy, Download, KeyRound, Languages, LogOut, MonitorSmartphone, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff, Smartphone, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { SaveIndicator, useAct, useAutosave } from "@/components/backoffice/use-act";
import { initials } from "@/lib/utils";
import { AdminLocaleSwitcher } from "@/components/backoffice/admin-locale-switcher";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { setInitialPassword, updateProfile } from "./actions";

type AuthErr = { code?: string; message?: string; status?: number } | null | undefined;

/** Better Auth error codes with a translated message (`authErrors.<CODE>`). */
const AUTH_ERROR_CODES = ["INVALID_PASSWORD", "INVALID_CODE", "SESSION_NOT_FRESH", "PASSWORD_TOO_SHORT", "PASSWORD_TOO_LONG", "TOTP_ALREADY_ENABLED", "CREDENTIAL_ACCOUNT_NOT_FOUND"];

function useAuthMessage() {
  const t = useTranslations("admin.account");
  return (e: AuthErr, fallback: string) =>
    (e?.code && AUTH_ERROR_CODES.includes(e.code) ? t(`authErrors.${e.code}`) : null) || (e?.status === 429 ? t("authErrors.tooManyRequests") : null) || fallback;
}

const PROVIDER_KEYS = ["credential", "google"];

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
      <LanguageCard />
    </div>
  );
}

function LanguageCard() {
  const t = useTranslations("admin.account");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Languages className="size-4 text-accent" /> {t("language.title")}</CardTitle>
        <CardDescription>{t("language.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <AdminLocaleSwitcher />
      </CardContent>
    </Card>
  );
}

function ProfileCard({ user, providers, roleLabel }: { user: { name: string; email: string; createdAt: string }; providers: string[]; roleLabel: string | null }) {
  const t = useTranslations("admin.account");
  const locale = useLocale() as AdminLocale;
  const [name, setName] = useState(user.name);
  const { status, schedule, flush } = useAutosave((n: string) => updateProfile({ name: n }));
  const invalid = name.trim().length < 2;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><UserRound className="size-4 text-accent" /> {t("profile.title")}</CardTitle>
          <SaveIndicator status={status} />
        </div>
        <CardDescription>{t("profile.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-soft font-display text-xl text-accent">{initials(name || user.email)}</span>
          <div className="min-w-0">
            <div className="truncate font-medium">{name || "—"}</div>
            {roleLabel && <div className="truncate text-sm text-muted">{roleLabel}</div>}
          </div>
        </div>
        <Field label={t("profile.name")} htmlFor="acc-name" error={invalid ? t("errors.nameTooShort") : undefined}>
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
        <Field label={t("profile.email")} htmlFor="acc-email" hint={t("profile.emailHint")}>
          <Input id="acc-email" value={user.email} readOnly disabled />
        </Field>
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <span>{t("profile.signInWith")}</span>
          {providers.length ? providers.map((p) => <Badge key={p}>{PROVIDER_KEYS.includes(p) ? t(`profile.providers.${p}`) : p}</Badge>) : <Badge>{t("profile.providers.magicLink")}</Badge>}
          <span className="ml-auto">{t("profile.since", { date: new Date(user.createdAt).toLocaleDateString(ADMIN_INTL_LOCALE[locale], { month: "long", year: "numeric" }) })}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const t = useTranslations("admin.account");
  const authMessage = useAuthMessage();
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
          if (newPassword !== String(f.get("confirm"))) return setError(t("password.errors.mismatchNew"));
          if (newPassword.length < 8) return setError(t("password.errors.newTooShort"));
          if (newPassword === currentPassword) return setError(t("password.errors.sameAsCurrent"));
          setError(null);
          start(async () => {
            const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: revoke });
            if (error) return setError(authMessage(error, t("password.errors.failed")));
            form.reset();
            toast.success(revoke ? t("password.changedRevoked") : t("password.changed"));
          });
        }}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-accent" /> {t("password.title")}</CardTitle>
          <CardDescription>{t("password.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label={t("password.current")} htmlFor="pw-current">
            <Input id="pw-current" name="current" type="password" autoComplete="current-password" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("password.new")} htmlFor="pw-new">
              <Input id="pw-new" name="new" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
            <Field label={t("password.confirm")} htmlFor="pw-confirm">
              <Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
            </Field>
          </div>
          <SwitchField label={t("password.revoke")} description={t("password.revokeHint")} checked={revoke} onCheckedChange={setRevoke} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={pending}>{t("password.submit")}</Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function SetPasswordCard() {
  const t = useTranslations("admin.account");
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
          if (newPassword !== String(f.get("confirm"))) return setError(t("setPassword.errors.mismatch"));
          setError(null);
          act(setInitialPassword({ newPassword }), t("setPassword.created"), () => form.reset());
        }}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-accent" /> {t("setPassword.title")}</CardTitle>
          <CardDescription>{t("setPassword.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={t("setPassword.password")} htmlFor="sp-new">
            <Input id="sp-new" name="new" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label={t("setPassword.confirm")} htmlFor="sp-confirm">
            <Input id="sp-confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={pending}>{t("setPassword.title")}</Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ───────────────────────────── Two-factor (TOTP) ─────────────────────────────

type Setup = { qr: string; secret: string; backupCodes: string[] };

function TwoFactorCard({ enabled, hasPassword, privileged }: { enabled: boolean; hasPassword: boolean; privileged: boolean }) {
  const t = useTranslations("admin.account");
  const [dialog, setDialog] = useState<null | "enable" | "disable" | "codes">(null);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-accent" /> {t("twoFactor.title")}</CardTitle>
          {enabled ? <Badge variant="success"><ShieldCheck className="size-3" /> {t("twoFactor.on")}</Badge> : <Badge variant="outline">{t("twoFactor.off")}</Badge>}
        </div>
        <CardDescription>{t("twoFactor.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!enabled && privileged && (
          <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <p>
              <b className="text-text">{t("twoFactor.recommendedTitle")}</b> <span className="text-muted">{t("twoFactor.recommendedText")}</span>
            </p>
          </div>
        )}
        {!hasPassword && !enabled && <p className="text-sm text-muted">{t("twoFactor.needsPassword")}</p>}
        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <>
              <Button variant="secondary" onClick={() => setDialog("codes")}><RefreshCw /> {t("backupCodes.regenerate")}</Button>
              <Button variant="danger" onClick={() => setDialog("disable")}><ShieldOff /> {t("twoFactor.disable")}</Button>
            </>
          ) : (
            <Button onClick={() => setDialog("enable")} disabled={!hasPassword}><Smartphone /> {t("twoFactor.enable")}</Button>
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
  const t = useTranslations("admin.account");
  const tc = useTranslations("admin.common");
  const text = codes.join("\n");
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4">
      <div className="text-sm">
        <b>{t("backupCodes.title")}</b> <span className="text-muted">{t("backupCodes.hint")}</span>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-sm tabular sm:grid-cols-2" aria-label={t("backupCodes.aria")}>
        {codes.map((c) => (
          <li key={c} className="rounded-md bg-surface-3 px-2 py-1 text-center">{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(text); toast.success(t("backupCodes.copied")); }}>
          <Copy /> {tc("copy")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([`${t("backupCodes.fileHeader")}\n\n${text}\n`], { type: "text/plain" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = t("backupCodes.fileName");
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download /> {t("backupCodes.download")}
        </Button>
      </div>
    </div>
  );
}

function EnableDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("admin.account");
  const tc = useTranslations("admin.common");
  const authMessage = useAuthMessage();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const begin = (password: string) =>
    start(async () => {
      setError(null);
      const { data, error } = await authClient.twoFactor.enable({ password });
      if (error || !data || !("totpURI" in data) || !data.totpURI) return setError(authMessage(error, t("twoFactor.errors.startFailed")));
      const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 232, errorCorrectionLevel: "M", color: { dark: "#0B0B0E", light: "#F4F1EA" } });
      setSetup({ qr, secret: new URL(data.totpURI).searchParams.get("secret") ?? "", backupCodes: data.backupCodes ?? [] });
    });

  const verify = () =>
    start(async () => {
      setError(null);
      const { error } = await authClient.twoFactor.verifyTotp({ code });
      if (error) return setError(authMessage(error, t("twoFactor.errors.verifyFailed")));
      toast.success(t("twoFactor.enabledToast"));
      onClose();
      router.refresh();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-xl">
        {!setup ? (
          <form onSubmit={(e) => { e.preventDefault(); begin(String(new FormData(e.currentTarget).get("password"))); }}>
            <DialogHeader>
              <DialogTitle>{t("twoFactor.enable")}</DialogTitle>
              <DialogDescription>{t("twoFactor.enableDescription")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <Field label={t("fields.password")} htmlFor="tf-pass" error={error ?? undefined}>
                <Input id="tf-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
              <Button type="submit" loading={pending}>{t("twoFactor.continue")}</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); verify(); }}>
            <DialogHeader>
              <DialogTitle>{t("twoFactor.scanTitle")}</DialogTitle>
              <DialogDescription>{t("twoFactor.scanDescription")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qr} alt={t("twoFactor.qrAlt")} width={200} height={200} className="size-[200px] shrink-0 rounded-xl" data-testid="totp-qr" />
                <div className="flex min-w-0 flex-col gap-3 text-sm">
                  <p className="text-muted">{t("twoFactor.manualKey")}</p>
                  <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-2 pl-3">
                    <code className="min-w-0 flex-1 break-all font-mono text-xs" data-testid="totp-secret">{setup.secret}</code>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={t("twoFactor.copyKey")} onClick={() => { navigator.clipboard.writeText(setup.secret); toast.success(t("twoFactor.keyCopied")); }}><Copy /></Button>
                  </div>
                  <Field label={t("twoFactor.codeLabel")} htmlFor="tf-code" error={error ?? undefined}>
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
              <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
              <Button type="submit" loading={pending} disabled={code.length !== 6}>{t("twoFactor.verifyAndEnable")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DisableDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("admin.account");
  const tc = useTranslations("admin.common");
  const authMessage = useAuthMessage();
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
              if (error) return setError(authMessage(error, t("twoFactor.errors.disableFailed")));
              toast.success(t("twoFactor.disabledToast"));
              onClose();
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("twoFactor.disableTitle")}</DialogTitle>
            <DialogDescription>{t("twoFactor.disableDescription")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label={t("fields.password")} htmlFor="tfd-pass" error={error ?? undefined}>
              <Input id="tfd-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" variant="danger" loading={pending}><ShieldOff /> {t("twoFactor.disable")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegenerateCodesDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("admin.account");
  const tc = useTranslations("admin.common");
  const authMessage = useAuthMessage();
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
              if (error || !data) return setError(authMessage(error, t("backupCodes.errors.generateFailed")));
              setCodes(data.backupCodes);
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("backupCodes.regenerate")}</DialogTitle>
            <DialogDescription>{codes ? t("backupCodes.oldInvalid") : t("backupCodes.willInvalidate")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {codes ? (
              <BackupCodes codes={codes} />
            ) : (
              <Field label={t("fields.password")} htmlFor="tfc-pass" error={error ?? undefined}>
                <Input id="tfc-pass" name="password" type="password" autoComplete="current-password" required autoFocus />
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            {codes ? (
              <Button type="button" onClick={onClose}>{tc("done")}</Button>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
                <Button type="submit" loading={pending}><RefreshCw /> {t("backupCodes.generate")}</Button>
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
  const t = useTranslations("admin.account");
  const authMessage = useAuthMessage();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MonitorSmartphone className="size-4 text-accent" /> {t("sessions.title")}</CardTitle>
        <CardDescription>{t("sessions.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          loading={pending}
          onClick={() =>
            start(async () => {
              const { error } = await authClient.revokeOtherSessions();
              if (error) return void toast.error(authMessage(error, t("sessions.errors.revokeFailed")));
              toast.success(t("sessions.revoked"));
            })
          }
        >
          <MonitorSmartphone /> {t("sessions.revokeOthers")}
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
          <LogOut /> {t("sessions.signOut")}
        </Button>
      </CardContent>
    </Card>
  );
}
