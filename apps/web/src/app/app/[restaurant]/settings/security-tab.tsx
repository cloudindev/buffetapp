"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ExternalLink, Globe2, Info, LocateFixed, MapPin, Plus, Wifi, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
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

function errorsOf(f: Form) {
  const e: Partial<Record<"radius" | "lat" | "lng", string>> = {};
  const r = Number(f.radius);
  if (!/^\d+$/.test(f.radius) || r < 25 || r > 5000) e.radius = "Entre 25 y 5.000 m";
  const lat = parseCoord(f.lat);
  const lng = parseCoord(f.lng);
  if (Number.isNaN(lat) || (lat != null && Math.abs(lat) > 90)) e.lat = "Latitud no válida (−90 a 90)";
  if (Number.isNaN(lng) || (lng != null && Math.abs(lng) > 180)) e.lng = "Longitud no válida (−180 a 180)";
  if (f.geoFenceEnabled && !e.lat && !e.lng && (lat == null || lng == null)) e.lat = "Indica la ubicación del local para activar la geovalla";
  return e;
}

export function SecurityTab({ r }: { r: RestaurantData }) {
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
  const errors = errorsOf(form);
  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (Object.keys(errorsOf(next)).length === 0) schedule(next);
  };

  const locate = () => {
    if (!("geolocation" in navigator)) return void toast.error("Tu navegador no permite obtener la ubicación");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        update({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) });
        toast.success(`Ubicación obtenida (precisión ±${Math.round(pos.coords.accuracy)} m)`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Has denegado el permiso de ubicación. Actívalo en el navegador o escribe las coordenadas." : "No se pudo obtener la ubicación. Inténtalo de nuevo o escribe las coordenadas.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const addIp = (ip: string) => {
    const v = ip.trim();
    if (!IP_RE.test(v)) return void toast.error("Escribe una IP (p. ej. 83.45.120.7) o un rango CIDR (p. ej. 83.45.120.0/24)");
    if (form.ips.includes(v)) return void toast.info(`${v} ya está en la lista`);
    if (form.ips.length >= 20) return void toast.error("Máximo 20 IPs");
    update({ ips: [...form.ips, v] });
    setNewIp("");
  };
  const addMine = () =>
    startDetect(async () => {
      const res = await detectMyIp(r.id);
      if (!res.ok) return void toast.error(res.error);
      if (form.ips.includes(res.data.ip)) return void toast.info(`Tu IP actual (${res.data.ip}) ya está en la lista`);
      update({ ips: [...form.ips, res.data.ip] });
      if (res.data.private) toast.warning(`${res.data.ip} es una IP de red interna: solo servirá si el servidor está en tu misma red.`);
      else toast.success(`IP ${res.data.ip} añadida`);
    });

  const lat = parseCoord(form.lat);
  const lng = parseCoord(form.lng);
  const hasCoords = lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng);

  return (
    <Section title="Seguridad" description="Señales opcionales para comprobar que quien se une a una mesa desde su móvil está de verdad en el restaurante." aside={<SaveIndicator status={status} />}>
      <div className="flex items-start gap-3 rounded-2xl border border-info/25 bg-info/10 p-4 text-sm text-info">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          Ambas son <b>señales opcionales</b> que complementan el QR y el PIN de mesa que rota; no los sustituyen. Muchos clientes usan datos móviles o no conceden la ubicación, así que úsalas como apoyo y no como única barrera. Las tablets emparejadas del local no se ven afectadas.
        </p>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2"><MapPin className="size-4 text-accent" /> Geovalla</CardTitle>
            <CardDescription>Pide la ubicación del móvil al unirse y comprueba que está dentro del radio del local.</CardDescription>
          </div>
          <Switch checked={form.geoFenceEnabled} onCheckedChange={(v) => update({ geoFenceEnabled: v })} aria-label="Activar geovalla" />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Latitud" htmlFor="s-lat" error={errors.lat}>
            <Input id="s-lat" inputMode="decimal" value={form.lat} placeholder="43.3623" onChange={(e) => update({ lat: e.target.value })} className="tabular" aria-invalid={!!errors.lat} />
          </Field>
          <Field label="Longitud" htmlFor="s-lng" error={errors.lng}>
            <Input id="s-lng" inputMode="decimal" value={form.lng} placeholder="-5.8485" onChange={(e) => update({ lng: e.target.value })} className="tabular" aria-invalid={!!errors.lng} />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button variant="secondary" size="sm" onClick={locate} loading={locating}><LocateFixed /> Usar mi ubicación</Button>
            {hasCoords && (
              <Button variant="ghost" size="sm" asChild>
                <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`} target="_blank" rel="noreferrer"><ExternalLink /> Ver en el mapa</a>
              </Button>
            )}
            <span className="text-xs text-subtle">Hazlo desde el propio local para mayor precisión.</span>
          </div>
          <Field label={`Radio permitido: ${/^\d+$/.test(form.radius) ? Number(form.radius).toLocaleString("es-ES") : "—"} m`} htmlFor="s-radius" error={errors.radius} hint="El GPS en interiores puede desviarse 50–100 m: no uses radios muy pequeños." className="sm:col-span-2">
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
                aria-label="Radio de la geovalla en metros"
              />
              <Input inputMode="numeric" value={form.radius} onChange={(e) => update({ radius: e.target.value.replace(/[^\d]/g, "") })} className="w-24 tabular text-right" aria-label="Radio en metros" aria-invalid={!!errors.radius} />
            </div>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wifi className="size-4 text-accent" /> IPs públicas del local</CardTitle>
          <CardDescription>Si el móvil se conecta al wifi del restaurante, su IP pública coincide con la del local. Sirve como señal adicional de que el comensal está presente.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {form.ips.length === 0 ? (
            <EmptyState className="py-8" icon={<Globe2 />} title="Sin IPs configuradas" description="Conéctate al wifi del restaurante y pulsa «Añadir mi IP actual»." />
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="IPs permitidas">
              {form.ips.map((ip) => (
                <li key={ip} className="flex items-center gap-1 rounded-full border border-border bg-surface-2 py-1 pl-3 pr-1 font-mono text-sm">
                  {ip}
                  <Button size="icon-sm" variant="ghost" aria-label={`Quitar ${ip}`} onClick={() => update({ ips: form.ips.filter((x) => x !== ip) })}><X /></Button>
                </li>
              ))}
            </ul>
          )}
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); addIp(newIp); }}>
            <Input value={newIp} onChange={(e) => setNewIp(e.target.value)} placeholder="83.45.120.7 o 83.45.120.0/24" aria-label="Nueva IP" className="min-w-0 flex-1 font-mono sm:max-w-xs" />
            <Button type="submit" variant="secondary" disabled={!newIp.trim()}><Plus /> Añadir</Button>
            <Button type="button" variant="ghost" onClick={addMine} loading={detecting}><Globe2 /> Añadir mi IP actual</Button>
          </form>
        </CardContent>
      </Card>
    </Section>
  );
}
