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
import type { Metadata } from "next";
import { getAdminLocale, getAdminT } from "@/i18n/admin";
import { ADMIN_INTL_LOCALE } from "@/i18n/admin-config";
import { FEATURE_KEYS } from "@/lib/plan-features";

const FEATURES = [
  { key: "tablet", icon: Tablet },
  { key: "phone", icon: Smartphone },
  { key: "rounds", icon: Timer },
  { key: "kitchen", icon: ChefHat },
  { key: "printing", icon: Printer },
  { key: "cashier", icon: CreditCard },
  { key: "antifraud", icon: ShieldCheck },
  { key: "allergens", icon: WheatOff },
  { key: "pricing", icon: Clock },
  { key: "reports", icon: TrendingUp },
  { key: "languages", icon: Languages },
  { key: "callWaiter", icon: BellRing },
];

const STEPS = [
  { key: "floor", icon: LayoutGrid },
  { key: "menu", icon: QrCode },
  { key: "pair", icon: Nfc },
  { key: "open", icon: Sparkles },
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getAdminT("marketing");
  return { title: { absolute: t("meta.title") }, description: t("meta.description") };
}

export default async function LandingPage() {
  const [t, tb, locale] = await Promise.all([getAdminT("marketing"), getAdminT("billing"), getAdminLocale()]);
  const price = formatMoney(PLAN.priceMonthly, "EUR", ADMIN_INTL_LOCALE[locale]).replace(/[,.]00(?=\D|$)/, "");
  const faq = t.raw("faq.items") as { q: string; a: string }[];
  const fill = (s: string) => s.replace("{days}", String(TRIAL_DAYS)).replace("{price}", price);
  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        {/* Photo on the right, untouched except a fade on its left edge (under the copy) and bottom. On phones it sits above the copy. */}
        <div className="relative aspect-[16/10] w-full [mask-image:linear-gradient(to_bottom,transparent,black_30%)] md:absolute md:inset-y-0 md:right-0 md:-z-10 md:aspect-auto md:w-[62%] md:[mask-image:linear-gradient(to_right,transparent,black_38%),linear-gradient(to_top,transparent,black_22%)] md:[mask-composite:intersect]">
          <Image src="/marketing/hero-sushi.jpg" alt={t("hero.imageAlt")} fill priority sizes="(min-width: 768px) 62vw, 100vw" className="object-cover object-[22%_center]" />
        </div>
        <div className="relative mx-auto flex max-w-6xl flex-col justify-center px-5 pt-4 pb-10 md:min-h-[78dvh] md:py-24">
          <h1 className="font-display text-[clamp(1.6rem,6vw,3.75rem)] leading-[1.1] whitespace-nowrap">
            <span className="block">{t("hero.title1")}</span>
            <span className="block text-accent">{t("hero.title2")}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            {t("hero.subtitle")}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/signup" className="press rounded-full bg-accent px-7 py-3.5 text-base font-semibold text-accent-fg">
              {t("hero.cta")}
            </Link>
            <a href="#como-funciona" className="press rounded-full border border-border-strong px-7 py-3.5 text-base text-text hover:bg-surface-2">
              {t("hero.secondary")}
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="funciones" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">{t("features.title")}</h2>
        <p className="mt-4 text-muted lg:whitespace-nowrap">{t("features.subtitle")}</p>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ key, icon: Icon }) => (
            <div key={key} className="surface-card p-6 transition-colors hover:border-border-strong">
              <div className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
                <Icon className="size-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{t(`features.items.${key}.title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(`features.items.${key}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Photo band */}
      <section className="mx-auto grid max-w-6xl gap-4 px-5 md:grid-cols-2">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[14px] border border-border">
          <Image src="/marketing/nigiri.jpg" alt={t("photos.nigiri")} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-[14px] border border-border">
          <Image src="/marketing/tataki-salmon.jpg" alt={t("photos.tataki")} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">{t("steps.title")}</h2>
        <ol className="mt-12 grid gap-4 md:grid-cols-4">
          {STEPS.map(({ key, icon: Icon }, i) => (
            <li key={key} className="surface-card relative p-6">
              <span className="font-display tabular absolute right-5 top-4 text-3xl text-subtle/50">{i + 1}</span>
              <Icon className="size-6 text-accent" />
              <h3 className="mt-4 font-semibold">{t(`steps.items.${key}.title`)}</h3>
              <p className="mt-1.5 text-sm text-muted">{t(`steps.items.${key}.text`)}</p>
            </li>
          ))}
        </ol>
        <div className="surface-card mt-8 grid gap-6 p-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h3 className="font-display text-2xl">{t("security.title")}</h3>
            <p className="mt-3 text-muted">
              {t("security.text")}
            </p>
          </div>
          <ul className="flex flex-col gap-3 text-sm">
            {(t.raw("security.points") as string[]).map((p) => (
              <li key={p} className="flex items-center gap-2.5">
                <Check className="size-4 text-success" /> {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="precios" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-center text-4xl md:text-5xl">{t("pricing.title")}</h2>
        <p className="mt-3 text-center text-muted">{t("pricing.subtitle", { days: TRIAL_DAYS })}</p>
        <div className="surface-card mx-auto mt-12 flex max-w-xl flex-col border-accent/50 p-8 ring-1 ring-accent/30 md:p-10" data-testid="pricing-plan">
          <h3 className="font-display text-2xl">{PLAN.name}</h3>
          <p className="mt-1 text-sm text-muted">{tb("plan.tagline")}</p>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display tabular text-6xl">{price}</span>
            <span className="text-muted">{t("pricing.perMonth")}</span>
          </div>
          <ul className="mt-8 grid gap-2.5 text-sm sm:grid-cols-2">
            {PLAN.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" /> {FEATURE_KEYS[f] ? tb(`plan.features.${FEATURE_KEYS[f]}`) : f}
              </li>
            ))}
          </ul>
          <Link href="/signup" className="press mt-10 rounded-full bg-accent px-5 py-3.5 text-center text-base font-semibold text-accent-fg">
            {t("pricing.cta")}
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-20">
        <h2 className="font-display text-4xl md:text-5xl">{t("faq.title")}</h2>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {faq.map(({ q, a }) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg">
                {q}
                <span className="text-accent transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-muted">{fill(a)}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section id="contacto" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <div className="surface-card grid gap-10 p-8 md:grid-cols-2 md:p-12">
          <div>
            <h2 className="font-display text-4xl">{t("contact.title")}</h2>
            <p className="mt-3 text-muted">{t("contact.text")}</p>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}
