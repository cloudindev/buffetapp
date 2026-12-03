"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ExternalLink, Globe2, Info, LocateFixed, MapPin, Plus, Wifi, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { detectMyIp, saveSecurity } from "./actions";

type Form = { geoFenceEnabled: boolean; radius: string; lat: string; lng: string; ips: string[] };

const parseCoord = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const IP_RE = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:]+)(\/\d{1,3})?$/i;

/** Field errors as message keys under `admin.settings.security.errors`. */
function errorsOf(f: Form) {
  const e: Partial<Record<"radius" | "lat" | "lng", "radius" | "lat" | "lng" | "locationRequired">> = {};
  const r = Number(f.radius);
  if (!/^\d+$/.test(f.radius) || r < 25 || r > 5000) e.radius = "radius";
  const lat = parseCoord(f.lat);
  const lng = parseCoord(f.lng);
  if (Number.isNaN(lat) || (lat != null && Math.abs(lat) > 90)) e.lat = "lat";
  if (Number.isNaN(lng) || (lng != null && Math.abs(lng) > 180)) e.lng = "lng";
  if (f.geoFenceEnabled && !e.lat && !e.lng && (lat == null || lng == null)) e.lat = "locationRequired";
  return e;
}

export function SecurityTab({ r }: { r: RestaurantData }) {
  const t = useTranslations("admin.settings.security");
  const locale = useLocale() as AdminLocale;
  const [form, setForm] = useState<Form>({
    geoFenceEnabled: r.geoFenceEnabled,
    radius: String(r.geoFenceRadiusM),
    lat: r.lat == null ? "" : String(r.lat),
    lng: r.lng == null ? "" : String(r.lng),
    ips: r.allowedPublicIps,
  });
  const [newIp, setNewIp] = useState("");
  const [locating, setLocating] = useState(false);
  const [detecting, startDetect] = useTransition();
  const { status, schedule } = useAutosave((f: Form) =>
    saveSecurity({ restaurantId: r.id, geoFenceEnabled: f.geoFenceEnabled, geoFenceRadiusM: Number(f.radius), lat: parseCoord(f.lat), lng: parseCoord(f.lng), allowedPublicIps: f.ips }),
  );
  const errorKeys = errorsOf(form);
  const errors = Object.fromEntries(Object.entries(errorKeys).map(([k, v]) => [k, t(`errors.${v}`)])) as Partial<Record<keyof typeof errorKeys, string>>;
  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (Object.keys(errorsOf(next)).length === 0) schedule(next);
  };

  const locate = () => {
    if (!("geolocation" in navigator)) return void toast.error(t("toast.noGeo"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        update({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) });
        toast.success(t("toast.located", { m: String(Math.round(pos.coords.accuracy)) }));
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? t("toast.denied") : t("toast.locateFailed"));
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const addIp = (ip: string) => {
    const v = ip.trim();
    if (!IP_RE.test(v)) return void toast.error(t("toast.invalidIp"));
    if (form.ips.includes(v)) return void toast.info(t("toast.duplicate", { ip: v }));
    if (form.ips.length >= 20) return void toast.error(t("toast.max"));
    update({ ips: [...form.ips, v] });
    setNewIp("");
  };
  const addMine = () =>
    startDetect(async () => {
      const res = await detectMyIp(r.id);
      if (!res.ok) return void toast.error(res.error);
      if (form.ips.includes(res.data.ip)) return void toast.info(t("toast.mineDuplicate", { ip: res.data.ip }));
      update({ ips: [...form.ips, res.data.ip] });
      if (res.data.private) toast.warning(t("toast.privateIp", { ip: res.data.ip }));
      else toast.success(t("toast.added", { ip: res.data.ip }));
    });

  const lat = parseCoord(form.lat);
  const lng = parseCoord(form.lng);
  const hasCoords = lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng);

  return (
    <Section title={t("title")} description={t("description")} aside={<SaveIndicator status={status} />}>
      <div className="flex items-start gap-3 rounded-2xl border border-info/25 bg-info/10 p-4 text-sm text-info">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>{t.rich("intro", { b: (c) => <b>{c}</b> })}</p>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2"><MapPin className="size-4 text-accent" /> {t("geo.title")}</CardTitle>
            <CardDescription>{t("geo.description")}</CardDescription>
          </div>
          <Switch checked={form.geoFenceEnabled} onCheckedChange={(v) => update({ geoFenceEnabled: v })} aria-label={t("geo.toggle")} />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={t("geo.lat")} htmlFor="s-lat" error={errors.lat}>
            <Input id="s-lat" inputMode="decimal" value={form.lat} placeholder="43.3623" onChange={(e) => update({ lat: e.target.value })} className="tabular" aria-invalid={!!errors.lat} />
          </Field>
          <Field label={t("geo.lng")} htmlFor="s-lng" error={errors.lng}>
            <Input id="s-lng" inputMode="decimal" value={form.lng} placeholder="-5.8485" onChange={(e) => update({ lng: e.target.value })} className="tabular" aria-invalid={!!errors.lng} />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button variant="secondary" size="sm" onClick={locate} loading={locating}><LocateFixed /> {t("geo.useMine")}</Button>
            {hasCoords && (
              <Button variant="ghost" size="sm" asChild>
                <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`} target="_blank" rel="noreferrer"><ExternalLink /> {t("geo.map")}</a>
              </Button>
            )}
            <span className="text-xs text-subtle">{t("geo.onSite")}</span>
          </div>
          <Field label={t("geo.radius", { radius: /^\d+$/.test(form.radius) ? Number(form.radius).toLocaleString(ADMIN_INTL_LOCALE[locale]) : "—" })} htmlFor="s-radius" error={errors.radius} hint={t("geo.radiusHint")} className="sm:col-span-2">
            <div className="flex items-center gap-3">
              <input
                id="s-radius"
                type="range"
                min={25}
                max={1000}
                step={25}
                value={Math.min(1000, Number(form.radius) || 25)}
                onChange={(e) => update({ radius: e.target.value })}
                className="h-2 flex-1 cursor-pointer accent-[var(--accent)]"
                aria-label={t("geo.radiusSlider")}
              />
              <Input inputMode="numeric" value={form.radius} onChange={(e) => update({ radius: e.target.value.replace(/[^\d]/g, "") })} className="w-24 tabular text-right" aria-label={t("geo.radiusInput")} aria-invalid={!!errors.radius} />
            </div>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wifi className="size-4 text-accent" /> {t("ips.title")}</CardTitle>
          <CardDescription>{t("ips.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {form.ips.length === 0 ? (
            <EmptyState className="py-8" icon={<Globe2 />} title={t("ips.emptyTitle")} description={t("ips.emptyDescription")} />
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label={t("ips.listAria")}>
              {form.ips.map((ip) => (
                <li key={ip} className="flex items-center gap-1 rounded-full border border-border bg-surface-2 py-1 pl-3 pr-1 font-mono text-sm">
                  {ip}
                  <Button size="icon-sm" variant="ghost" aria-label={t("ips.removeAria", { ip })} onClick={() => update({ ips: form.ips.filter((x) => x !== ip) })}><X /></Button>
                </li>
              ))}
            </ul>
          )}
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); addIp(newIp); }}>
            <Input value={newIp} onChange={(e) => setNewIp(e.target.value)} placeholder={t("ips.placeholder")} aria-label={t("ips.newAria")} className="min-w-0 flex-1 font-mono sm:max-w-xs" />
            <Button type="submit" variant="secondary" disabled={!newIp.trim()}><Plus /> {t("ips.add")}</Button>
            <Button type="button" variant="ghost" onClick={addMine} loading={detecting}><Globe2 /> {t("ips.addMine")}</Button>
          </form>
        </CardContent>
      </Card>
    </Section>
  );
}
