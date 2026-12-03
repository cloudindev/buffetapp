import Image from "next/image";
import Link from "next/link";
import {
  BellRing,
  ChefHat,
  Clock,
  CreditCard,
  Languages,
  LayoutGrid,
  Nfc,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Timer,
  TrendingUp,
  WheatOff,
  Check,
} from "lucide-react";
import { PLAN, TRIAL_DAYS } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { ContactForm } from "./contact-form";

const FEATURES = [
  { icon: Tablet, title: "Tablet en cada mesa", text: "La carta con fotos, alérgenos y pedido por número. Se activa sola cuando el camarero abre la mesa." },
  { icon: Smartphone, title: "El móvil de cada comensal", text: "Se unen por QR + PIN o acercando el móvil a la etiqueta NFC. Un carrito compartido en tiempo real." },
  { icon: Timer, title: "Rondas con reglas claras", text: "Platos por persona, minutos entre rondas, cuotas del menú del día. El comensal ve cuántos le quedan." },
  { icon: ChefHat, title: "Cocina en tiempo real", text: "Pantallas por estación, cronómetro con SLA y modo «agrupar por plato» para preparar en lote." },
  { icon: Printer, title: "Comandas impresas", text: "Cada ronda se imprime en la impresora de su estación. Cola con reintentos y sin duplicados." },
  { icon: CreditCard, title: "Caja y pre-cuenta", text: "Comensales × precio, suplementos y bebidas, descuentos con permiso y pre-cuenta de 80 mm." },
  { icon: ShieldCheck, title: "Antifraude de verdad", text: "Nadie pide si un camarero no ha abierto su mesa. PIN rotativo cada 10 minutos y NFC criptográfico." },
  { icon: WheatOff, title: "Alérgenos bien hechos", text: "Los 14 de la UE separados de las etiquetas. El comensal filtra lo que no puede tomar." },
  { icon: Clock, title: "Precios por franja", text: "Mediodía, noche, fin de semana, festivos y vísperas. El precio se congela al abrir la mesa." },
  { icon: TrendingUp, title: "Informes que se usan", text: "Ventas por servicio, platos más pedidos, desperdicio por comensal y rendimiento por camarero." },
  { icon: Languages, title: "Cuatro idiomas", text: "Español, inglés, francés y alemán, con la carta traducida plato a plato." },
  { icon: BellRing, title: "Llamar al camarero", text: "Avisos con sonido y vibración en la tablet del personal. Tiempo de respuesta medido." },
];

const STEPS = [
  { icon: LayoutGrid, title: "Configura tu sala", text: "Crea las mesas C1–C20 de una vez e imprime los QR en pegatinas o tent cards." },
  { icon: QrCode, title: "Carga la carta", text: "Fotos, números, alérgenos y traducciones. Importa desde CSV o empieza con la plantilla." },
  { icon: Nfc, title: "Empareja las tablets", text: "Abre /pair en la tablet y escribe el código de 6 caracteres. Modo kiosko a pantalla completa." },
  { icon: Sparkles, title: "Abre la primera mesa", text: "El camarero indica comensales y menú; la tablet de la mesa se enciende con la carta." },
];

const FAQ = [
  { q: "¿Necesito comprar tablets especiales?", a: "No. Cualquier tablet Android con Chrome sirve. Recomendamos Fully Kiosk Browser para bloquearla en modo kiosko, y te damos la guía paso a paso." },
  { q: "¿Los comensales pagan desde la app?", a: "No. Piden la cuenta desde la mesa y pagan en caja al salir, como siempre. BuffetApp genera la pre-cuenta y puede enviarla a tu TPV, que es quien emite la factura." },
  { q: "¿Qué pasa si alguien comparte la foto del QR?", a: "El QR por sí solo no permite pedir. Hace falta que un camarero haya abierto la mesa y el PIN de 4 dígitos que se ve en la tablet, que cambia cada 10 minutos. Con etiquetas NFC NTAG 424 DNA cada lectura es única e irrepetible." },
  { q: "¿Funciona si se cae el wifi?", a: "La tablet guarda la carta en caché y deja los envíos en cola para reintentarlos al volver la conexión. Las comandas también se encolan si la impresora no responde." },
  { q: "¿Cómo imprimo las comandas?", a: "Instala el BuffetApp Print Agent en un PC o una Raspberry Pi del local (sin abrir puertos) o usa una impresora Star CloudPRNT / Epson Server Direct Print." },
  { q: "¿Puedo cancelar cuando quiera?", a: `Sí. Tienes ${TRIAL_DAYS} días de prueba sin tarjeta y después pagas mes a mes (${formatMoney(PLAN.priceMonthly).replace(",00", "")} por restaurante), sin permanencia.` },
];

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        {/* Photo on the right, untouched except a fade on its left edge (under the copy) and bottom. On phones it sits above the copy. */}
        <div className="relative aspect-[16/10] w-full [mask-image:linear-gradient(to_bottom,transparent,black_30%)] md:absolute md:inset-y-0 md:right-0 md:-z-10 md:aspect-auto md:w-[62%] md:[mask-image:linear-gradient(to_right,transparent,black_38%),linear-gradient(to_top,transparent,black_22%)] md:[mask-composite:intersect]">
          <Image src="/marketing/hero-sushi.jpg" alt="Sushi de salmón con huevas, uramaki y nigiri" fill priority sizes="(min-width: 768px) 62vw, 100vw" className="object-cover object-[22%_center]" />
        </div>
        <div className="relative mx-auto flex max-w-6xl flex-col justify-center px-5 pt-4 pb-10 md:min-h-[78dvh] md:py-24">
          <h1 className="font-display text-[clamp(1.6rem,6vw,3.75rem)] leading-[1.1] whitespace-nowrap">
            <span className="block">Software gestión bufets</span>
            <span className="block text-accent">Pedidos directos a cocina</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            BuffetApp automatiza tu restaurante buffet con tablets en las mesas y el móvil de cada comensal. Pedidos por rondas con reglas claras, cocina en tiempo real, comandas impresas y caja.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/signup" className="press rounded-full bg-accent px-7 py-3.5 text-base font-semibold text-accent-fg">
              Pruébalo gratis
            </Link>
            <a href="#como-funciona" className="press rounded-full border border-border-strong px-7 py-3.5 text-base text-text hover:bg-surface-2">
              Ver cómo funciona
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="funciones" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">Todo lo que pasa en un buffet, en una sola app</h2>
        <p className="mt-4 text-muted lg:whitespace-nowrap">Pensado para la dirección, camareros, cocineros y encargados de buffets. Táctil, rápido y muy sencillo.</p>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="surface-card p-6 transition-colors hover:border-border-strong">
              <div className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
                <Icon className="size-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Photo band */}
      <section className="mx-auto grid max-w-6xl gap-4 px-5 md:grid-cols-2">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[14px] border border-border">
          <Image src="/marketing/nigiri.jpg" alt="Nigiris de salmón y atún" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-[14px] border border-border">
          <Image src="/marketing/tataki-salmon.jpg" alt="Tataki de salmón" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">En marcha en minutos</h2>
        <ol className="mt-12 grid gap-4 md:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="surface-card relative p-6">
              <span className="font-display tabular absolute right-5 top-4 text-3xl text-subtle/50">{i + 1}</span>
              <Icon className="size-6 text-accent" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
        <div className="surface-card mt-8 grid gap-6 p-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h3 className="font-display text-2xl">Solo pide quien está sentado</h3>
            <p className="mt-3 text-muted">
              El QR de la mesa se puede fotografiar y compartir, así que por sí solo no da acceso. La mesa la abre siempre un empleado. Para unirse con el móvil hace falta el PIN que se ve en la tablet (rota cada 10 minutos) o acercar el móvil a una etiqueta NFC NTAG 424 DNA, que genera una firma única en cada lectura.
            </p>
          </div>
          <ul className="flex flex-col gap-3 text-sm">
            {["Mesa cerrada = sin pedidos", "PIN de 4 dígitos rotativo", "5 intentos y 5 minutos de bloqueo", "Máximo comensales + 2 dispositivos", "El camarero ve y expulsa dispositivos", "Todo queda registrado"].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <Check className="size-4 text-success" /> {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="precios" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-center text-4xl md:text-5xl">Un único plan, todo incluido</h2>
        <p className="mt-3 text-center text-muted">{TRIAL_DAYS} días gratis. Sin permanencia. Precio sin IVA.</p>
        <div className="surface-card mx-auto mt-12 flex max-w-xl flex-col border-accent/50 p-8 ring-1 ring-accent/30 md:p-10" data-testid="pricing-plan">
          <h3 className="font-display text-2xl">{PLAN.name}</h3>
          <p className="mt-1 text-sm text-muted">{PLAN.tagline}</p>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display tabular text-6xl">{formatMoney(PLAN.priceMonthly).replace(",00", "")}</span>
            <span className="text-muted">/mes por restaurante</span>
          </div>
          <ul className="mt-8 grid gap-2.5 text-sm sm:grid-cols-2">
            {PLAN.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" /> {f}
              </li>
            ))}
          </ul>
          <Link href="/signup" className="press mt-10 rounded-full bg-accent px-5 py-3.5 text-center text-base font-semibold text-accent-fg">
            Pruébalo gratis
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">Preguntas frecuentes</h2>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg">
                {q}
                <span className="text-accent transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section id="contacto" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <div className="surface-card grid gap-10 p-8 md:grid-cols-2 md:p-12">
          <div>
            <h2 className="font-display text-4xl">¿Hablamos?</h2>
            <p className="mt-3 text-muted">Cuéntanos cuántas mesas y restaurantes tienes y te enseñamos BuffetApp con tu propia carta.</p>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}
